import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAdsCache, getAds } from '@/lib/traffic/ads-transparency';

const SAMPLED_AT = 1_700_000_000;
const IMAGE = 'https://tpc.googlesyndication.com/archive/simgad/1234';
const SOURCE = 'https://adstransparency.google.com/advertiser/AR1/creative/CR1?region=US';

function success(body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status: 200 });
}

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(SAMPLED_AT * 1000);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  clearAdsCache();
  vi.restoreAllMocks();
});

describe('Google Ads Transparency sample', () => {
  it('returns one normalized sample and caches it across repeated reads', async () => {
    const creative = {
      advertiser_id: 'AR1',
      advertiser: 'Example Inc.',
      ad_creative_id: ' CR1 ',
      format: 'TEXT',
      target_domain: 'example.com',
      first_shown: SAMPLED_AT - 20,
      last_shown: SAMPLED_AT - 10,
      image: IMAGE,
      details_link: SOURCE,
    };
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => success({
      search_information: { total_results: 1_200 },
      ad_creatives: [
        creative,
        creative,
        { ...creative, advertiser_id: 'AR2', advertiser: 'Outside Co.', format: 'video', image: undefined, details_link: undefined },
        { advertiser_id: 'AR2', advertiser: 'Outside Co.' },
        { advertiser_id: 'AR2', advertiser: 'Outside Co.' },
      ],
      serpapi_pagination: { next_page_token: 'unused' },
    }));
    const [data, simultaneous] = await Promise.all([
      getAds('example.com', 'test-key', { fetchImpl }),
      getAds('example.com', 'test-key', { fetchImpl }),
    ]);
    expect(simultaneous).toEqual(data);
    expect(await getAds('example.com', 'test-key', { fetchImpl })).toEqual(data);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const [requestUrl] = fetchImpl.mock.calls[0];
    const url = new URL(String(requestUrl));
    expect(url.origin).toBe('https://serpapi.com');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      api_key: 'test-key',
      engine: 'google_ads_transparency_center',
      text: 'example.com',
      num: '100',
    });
    expect(data).toMatchObject({
      sampled_at: SAMPLED_AT,
      total_results: 1_200,
      sample_size: 4,
      advertiser_total: 2,
      advertiser_active: 2,
      external_active: 1,
      advertisers: [
        { advertiser_id: 'AR1', creative_count: 1 },
        { advertiser_id: 'AR2', creative_count: 3 },
      ],
      creatives: [
        {
          advertiser_id: 'AR1',
          advertiser: 'Example Inc.',
          ad_creative_id: 'CR1',
          format: 'text',
          target_domain: 'example.com',
          first_shown: SAMPLED_AT - 20,
          last_shown: SAMPLED_AT - 10,
          thumbnail: IMAGE,
          details_link: SOURCE,
        },
        { advertiser_id: 'AR2', ad_creative_id: 'CR1' },
        { advertiser_id: 'AR2', first_shown: null, last_shown: null },
        { advertiser_id: 'AR2', first_shown: null, last_shown: null },
      ],
    });

    vi.mocked(Date.now).mockReturnValue((SAMPLED_AT + 100) * 1000);
    expect((await getAds('example.com', 'test-key', { fetchImpl })).sampled_at).toBe(SAMPLED_AT);
    expect((await getAds('example.com', 'test-key', { noCache: true, fetchImpl })).sampled_at).toBe(SAMPLED_AT + 100);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(new URL(String(fetchImpl.mock.calls[1][0])).searchParams.get('no_cache')).toBe('true');
  });

  it('uses the provider sample time and keeps the cached sample after refresh fails', async () => {
    const providerTime = SAMPLED_AT - 600;
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(success({
        search_metadata: { created_at: new Date(providerTime * 1000).toISOString() },
        ad_creatives: [{ advertiser: 'Example' }],
      }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }));
    const saved = await getAds('example.com', 'test-key', { fetchImpl });
    expect(saved.sampled_at).toBe(providerTime);
    await expect(getAds('example.com', 'test-key', { noCache: true, fetchImpl })).rejects.toMatchObject({ status: 502 });
    expect(await getAds('example.com', 'test-key', { fetchImpl })).toEqual(saved);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('omits JavaScript previews and URLs outside the trusted Google image and detail paths', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(success({
      ad_creatives: [
        {
          advertiser: 'Name only',
          format: 'video',
          image: 'https://tpc.googlesyndication.com/ads/preview/content.js',
          details_link: 'https://adstransparency.google.com.example/advertiser/AR1/creative/CR1',
          link: 'https://displayads-formats.googleusercontent.com/ads/preview/content.js',
          serpapi_details_link: 'https://serpapi.com/search.json?api_key=never-forward',
          first_shown: '1700000000',
        },
        {
          advertiser_id: 'AR2',
          image: 'https://tpc.googlesyndication.com.example/archive/simgad/1234',
          details_link: 'https://adstransparency.google.com@evil.example/advertiser/AR1/creative/CR1',
        },
        {
          advertiser_id: 'AR2',
          image: 'http://tpc.googlesyndication.com/archive/simgad/1234',
          details_link: 'https://adstransparency.google.com/url?target=https://evil.example',
        },
      ],
    }));
    const data = await getAds('example.com', 'test-key', { fetchImpl });
    const payload = JSON.parse(JSON.stringify(data));
    expect(payload.creatives).toEqual([
      { advertiser_id: '', advertiser: 'Name only', format: 'video', first_shown: null, last_shown: null },
      { advertiser_id: 'AR2', advertiser: '', first_shown: null, last_shown: null },
      { advertiser_id: 'AR2', advertiser: '', first_shown: null, last_shown: null },
    ]);
    expect(JSON.stringify(payload)).not.toContain('never-forward');
  });

  it('caches an empty domain and reports quota exhaustion without caching the failure', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Google hasn't returned any results for this query." }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Your account has run out of searches.' }), { status: 429 }))
      .mockResolvedValueOnce(success({ ad_creatives: [{ advertiser: 'Example' }] }));

    expect(await getAds('empty.example', 'test-key', { fetchImpl })).toMatchObject({
      sampled_at: SAMPLED_AT, total_results: 0, sample_size: 0, creatives: [], advertisers: [],
    });
    await getAds('empty.example', 'test-key', { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await expect(getAds('quota.example', 'test-key', { fetchImpl })).rejects.toMatchObject({
      status: 429, code: 'insufficient_credits',
    });
    expect((await getAds('quota.example', 'test-key', { fetchImpl })).sample_size).toBe(1);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
