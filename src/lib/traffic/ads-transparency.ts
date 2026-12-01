import { createCachedStore } from "@/lib/traffic/cached-store";
import { getAdsCacheDays } from "@/lib/traffic/config";
import {
  adsAdvertiserKey,
  groupAdvertisers,
  summarizeAdvertisers,
  warnIfCreativeOrderUnexpected,
} from "@/lib/traffic/ads-insights";
import type { AdsCreative, AdsResponse } from "@/types/traffic";

const SERPAPI_BASE_URL = "https://serpapi.com/search.json";

// Đúng 1 lượt SerpApi cho mỗi domain: num=100, KHÔNG phân trang
// (next_page_token), KHÔNG ad_details, KHÔNG get_advertiser. Với
// advertiser_id thì tham số text bị bỏ qua nên không thể đếm creative theo
// domain cho từng advertiser — do đó không gọi lại theo từng advertiser.
const MAX_CREATIVES = 100;
const NO_RESULTS = /hasn't returned any results/i;
const QUOTA_EXHAUSTED = /run out of searches|out of searches/i;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TIMESTAMP_SECONDS = 8_640_000_000_000;
const THUMBNAIL_PATH = /^\/(?:archive\/)?simgad\/[a-z0-9_-]+\/?$/i;
const DETAILS_PATH = /^\/advertiser\/[a-z0-9_-]+\/creative\/[a-z0-9_-]+\/?$/i;

export class AdsApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AdsApiError";
  }
}

interface SerpApiCreative {
  advertiser_id?: unknown;
  advertiser?: unknown;
  ad_creative_id?: unknown;
  format?: unknown;
  target_domain?: unknown;
  image?: unknown;
  details_link?: unknown;
  first_shown?: unknown;
  last_shown?: unknown;
}

interface SerpApiResponse {
  error?: unknown;
  search_metadata?: { created_at?: string };
  search_information?: {
    total_results?: number;
  };
  ad_creatives?: SerpApiCreative[];
}

function vietnameseError(status: number): string {
  if (status === 401 || status === 403) return "SERPAPI_KEY không hợp lệ hoặc đã hết hạn.";
  if (status === 429) return "SerpApi đang giới hạn lượt gọi hoặc đã hết quota.";
  return "Không thể lấy dữ liệu quảng cáo lúc này.";
}

function failure(status: number, apiMessage?: string): AdsApiError {
  if (status === 429 || (apiMessage && QUOTA_EXHAUSTED.test(apiMessage))) {
    return new AdsApiError(429, "insufficient_credits", vietnameseError(429));
  }
  const mapped = [401, 403, 429].includes(status) ? status : 502;
  return new AdsApiError(mapped, "serpapi_error", vietnameseError(status));
}

function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text && text.length <= maxLength ? text : undefined;
}

function positiveTimestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= MAX_TIMESTAMP_SECONDS
    ? value
    : null;
}

function trustedUrl(value: unknown, host: string, path: RegExp): string | undefined {
  const text = cleanText(value, 2_048);
  if (!text?.startsWith("https://")) return undefined;
  try {
    const url = new URL(text);
    if (url.hostname === host && !url.username && !url.password && !url.port && path.test(url.pathname)) {
      return url.href;
    }
  } catch {
    return undefined;
  }
}

function toSample(raw: SerpApiCreative): AdsCreative {
  return {
    advertiser_id: cleanText(raw.advertiser_id, 128) ?? "",
    advertiser: cleanText(raw.advertiser, 512) ?? "",
    ad_creative_id: cleanText(raw.ad_creative_id, 128),
    format: cleanText(raw.format, 40)?.toLowerCase(),
    target_domain: cleanText(raw.target_domain, 253),
    first_shown: positiveTimestamp(raw.first_shown),
    last_shown: positiveTimestamp(raw.last_shown),
    thumbnail: trustedUrl(raw.image, "tpc.googlesyndication.com", THUMBNAIL_PATH),
    details_link: trustedUrl(raw.details_link, "adstransparency.google.com", DETAILS_PATH),
  };
}

function uniqueCreatives(rows: readonly AdsCreative[]): AdsCreative[] {
  const seen = new Set<string>();
  return rows.filter((creative) => {
    if (!creative.ad_creative_id) return true;
    const advertiser = adsAdvertiserKey(creative.advertiser_id, creative.advertiser);
    const key = JSON.stringify([advertiser, creative.ad_creative_id]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function warnIfSampleTruncated(creatives: AdsCreative[]): void {
  if (process.env.NODE_ENV === "production") return;
  if (creatives.length < MAX_CREATIVES) {
    console.warn(
      `[ads-transparency] nhận ${creatives.length}/${MAX_CREATIVES} creative — ít hơn num yêu cầu (giới hạn thực tế của num), cần báo lại.`,
    );
  }
}

export interface GetAdsOptions {
  /** Mã region SerpApi (vd 2840 = US) — hệ thống chưa có cấu hình thị trường nên không truyền. */
  region?: string | null;
  /** Bỏ qua cache và gọi lại SerpApi (nút "Làm mới" — tốn 1 lượt). */
  noCache?: boolean;
  fetchImpl?: typeof fetch;
}

async function fetchAdsFromSerpApi(
  domain: string,
  apiKey: string,
  region: string | null,
  noCache: boolean,
  fetchImpl: typeof fetch,
): Promise<AdsResponse> {
  const params: Record<string, string> = {
    engine: "google_ads_transparency_center",
    text: domain,
    num: String(MAX_CREATIVES),
  };
  if (region) params.region = region;
  if (noCache) params.no_cache = "true";

  const query = new URLSearchParams({ ...params, api_key: apiKey });

  let response: Response;
  try {
    response = await fetchImpl(`${SERPAPI_BASE_URL}?${query}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
  } catch {
    throw new AdsApiError(502, "network_error", "Không thể kết nối đến SerpApi.");
  }

  let body: SerpApiResponse | null = null;
  try {
    body = (await response.json()) as SerpApiResponse;
  } catch {
    body = null;
  }

  const apiMessage = typeof body?.error === "string" ? body.error : undefined;
  const noResults = apiMessage != null && NO_RESULTS.test(apiMessage);
  if (!noResults && (!response.ok || !body || typeof body !== "object" || body.error
    || (body.ad_creatives != null && !Array.isArray(body.ad_creatives)))) {
    throw failure(response.status, apiMessage);
  }

  const createdAt = body?.search_metadata?.created_at;
  const providerTime = typeof createdAt === "string" ? Date.parse(createdAt) : NaN;
  const sampled_at = Math.floor((Number.isFinite(providerTime) ? providerTime : Date.now()) / 1000);
  const rawCreatives = noResults ? [] : body?.ad_creatives ?? [];
  const received = rawCreatives.slice(0, MAX_CREATIVES)
    .filter((creative) => creative && typeof creative === "object" && !Array.isArray(creative))
    .map(toSample);
  if (!noResults) {
    warnIfCreativeOrderUnexpected(received);
    warnIfSampleTruncated(received);
  }

  const creatives = uniqueCreatives(received);
  const advertisers = groupAdvertisers(creatives, domain, sampled_at);
  const total = body?.search_information?.total_results;

  return {
    domain,
    sampled_at,
    total_results: noResults ? 0 : typeof total === "number" && Number.isSafeInteger(total) && total >= 0 ? total : null,
    ...summarizeAdvertisers(advertisers, creatives.length),
    advertisers,
    creatives,
  };
}

// Cache phía hệ thống theo khóa "domain + region"; TTL 3–7 ngày (ADS_CACHE_DAYS).
const adsStore = createCachedStore<AdsResponse>({
  ttlMs: getAdsCacheDays(process.env.ADS_CACHE_DAYS) * DAY_MS,
  keepOnRefreshFailure: true,
});

export function getAds(
  domain: string,
  apiKey: string,
  options: GetAdsOptions = {},
): Promise<AdsResponse> {
  const { region = null, noCache = false, fetchImpl = fetch } = options;
  const key = `${domain}:${region ?? ""}`;
  const load = () => fetchAdsFromSerpApi(domain, apiKey, region, noCache, fetchImpl);
  // Lỗi ném ra từ load() không được ghi vào cache (CachedStore chỉ lưu .then).
  return noCache ? adsStore.refresh(key, load) : adsStore.get(key, load);
}

export function clearAdsCache(): void {
  adsStore.clear();
}
