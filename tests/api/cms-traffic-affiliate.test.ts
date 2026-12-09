import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import { GET as listDomains } from '@/app/api/v1/cms/traffic/domains/route';
import { GET as getDomain } from '@/app/api/v1/cms/traffic/domains/[id]/route';
import { POST as scanPolicy } from '@/app/api/v1/cms/traffic/domains/[id]/affiliate/route';
import { signToken } from '@/lib/auth';
import { SettingModel, TrafficDomainModel, UserModel } from '@/lib/db/models';
import { connectToDatabase } from '@/lib/db/mongodb';
import { _resetForTests } from '@/lib/rateLimit';
import { trafficFixture } from '../lib/traffic/fixture';

const DOMAIN = 'partner-demo.com';
const TERMS = 'https://partner-demo.com/affiliate';
const NETWORK = 'https://support.partnerstack.com/payouts';
const DIRECTORY = 'https://affidex.cc/tool/partner-demo';
const ENV_KEY = 'serp-env-fixture';
const DB_KEY = 'serp-db-fixture';
let adminToken: string;
let provider: ReturnType<typeof vi.fn>;

function report() {
  return {
    program: { status: 'yes', claims: [{ url: TERMS, summary: 'Có chương trình', quote: 'Join our Affiliate Program.' }] },
    commission: { status: 'verified', claims: [{ url: TERMS, summary: '20% mỗi đơn' }] },
    minPay: { status: 'verified', claims: [{ url: NETWORK, summary: 'Ngưỡng rút tiền', scope: 'Theo PartnerStack', amount: 5, currency: 'USD' }] },
    paymentMethod: { status: 'verified', claims: [{ url: NETWORK, summary: 'Có hai phương thức nhận hoa hồng', tags: ['PayPal', 'Stripe'], scope: 'Theo PartnerStack' }] },
    category: { status: 'verified', claims: [{ url: DIRECTORY, summary: 'Phần mềm tiếp thị', tags: ['SaaS', 'Tiếp thị', 'saas'] }] },
    paidTraffic: { status: 'unknown', claims: [] },
    brandBidding: { status: 'verified', claims: [{ url: TERMS, summary: 'Cấm brand bidding' }] },
    keyTerms: { status: 'verified', claims: [{ url: TERMS, summary: 'Cookie 30 ngày' }] },
  };
}

function response(policy: Record<string, unknown> = report(), markdown = false) {
  const content = JSON.stringify(policy);
  return Response.json({
    search_metadata: { status: 'Success' },
    references: [{ index: 0, link: TERMS + '#section' }, { index: 1, link: NETWORK }],
    text_blocks: [
      { type: 'paragraph', snippet: 'Dưới đây là kết quả.' },
      ...(!markdown ? [{ type: 'code_block', language: 'json', code: content }] : []),
    ],
    ...(markdown ? { reconstructed_markdown: 'Giới thiệu\n\n\x60\x60\x60json\n' + content + '\n\x60\x60\x60\n\nNguồn' } : {}),
  });
}

async function userToken(role: 'admin' | 'editor') {
  const user = await UserModel.create({ username: role + '-affiliate-fixture', password_hash: 'fixture-only', status: 'active', role });
  return signToken({ userId: user._id.toString(), username: user.username, role });
}

function request(path = '', method = 'GET', token = adminToken) {
  return new Request('http://localhost/api/v1/cms/traffic/domains' + path, {
    method, headers: token ? { Authorization: 'Bearer ' + token } : {},
  });
}

function scan(id: string, token = adminToken) {
  return scanPolicy(request('/' + id + '/affiliate', 'POST', token), { params: Promise.resolve({ id }) });
}

async function seedDomain() {
  const row = await TrafficDomainModel.create({ domain: DOMAIN, report: trafficFixture, lastFetchedAt: new Date() });
  return row._id.toString();
}

beforeEach(async () => {
  await connectToDatabase();
  _resetForTests();
  await Promise.all([UserModel.deleteMany({}), TrafficDomainModel.deleteMany({}), SettingModel.deleteMany({})]);
  adminToken = await userToken('admin');
  provider = vi.fn();
  vi.stubGlobal('fetch', provider);
  vi.stubEnv('SERPAPI_KEY', ENV_KEY);
  vi.stubEnv('GEMINI_API_KEY', '');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('POST /api/v1/cms/traffic/domains/[id]/affiliate', () => {
  it('uses one google_gemini request and saves structured claims to detail and list', async () => {
    const id = await seedDomain();
    await SettingModel.create({ traffic_serpapi_key: DB_KEY });
    provider.mockResolvedValueOnce(response());

    const scanned = await scan(id);
    expect(scanned.status).toBe(200);
    const { data } = await scanned.json();
    expect(provider).toHaveBeenCalledTimes(1);
    const [requested, options] = provider.mock.calls[0];
    const url = new URL(requested);
    expect(url.origin).toBe('https://serpapi.com');
    expect(url.searchParams.get('engine')).toBe('google_gemini');
    expect(url.searchParams.get('api_key')).toBe(DB_KEY);
    expect(url.searchParams.get('q')).toContain(DOMAIN);
    expect(url.searchParams.get('q')).toContain('minPay');
    expect(options.redirect).toBe('error');
    expect(JSON.stringify(data)).not.toContain(DB_KEY);
    expect(data.affiliatePolicy).toMatchObject({
      provider: 'serpapi_gemini',
      program: { status: 'yes', claims: [{ source: { url: TERMS, serpApiReferenced: true } }] },
      minPay: { status: 'verified', claims: [{ amount: 5, currency: 'USD', source: { url: NETWORK, serpApiReferenced: true } }] },
      category: { status: 'verified', claims: [{ source: { url: DIRECTORY, serpApiReferenced: false } }] },
      paidTraffic: { status: 'unknown', claims: [] },
    });
    expect(data.affiliateSummary.paymentMethod.text).toEqual(['Có hai phương thức nhận hoa hồng (Theo PartnerStack)']);
    expect(data.affiliateSummary.paymentMethod.tags).toEqual(['PayPal', 'Stripe']);
    const detail = await getDomain(request('/' + id), { params: Promise.resolve({ id }) });
    const detailJson = await detail.json();
    expect(detailJson.data.report).toMatchObject({ overview: trafficFixture.overview });
    expect(detailJson.data.affiliatePolicy).toEqual(data.affiliatePolicy);
    const list = await (await listDomains(request())).json();
    expect(list.data[0].affiliateSummary.category.text).toEqual(['Phần mềm tiếp thị']);
    expect(list.data[0].affiliateSummary.category.tags).toEqual(['SaaS', 'Tiếp thị']);
    expect(list.data[0]).not.toHaveProperty('affiliatePolicy');
  });

  it('shows category and payout labels from older saved claims when the wording supports them', async () => {
    const id = await seedDomain();
    provider.mockResolvedValueOnce(response({
      ...report(),
      category: { status: 'verified', claims: [{ url: TERMS, summary: 'Dịch vụ VPN tập trung vào bảo vệ quyền riêng tư' }] },
      paymentMethod: { status: 'verified', claims: [
        { url: NETWORK, summary: 'Chương trình thanh toán hoa hồng qua PayPal và ACH.' },
        { url: TERMS, summary: 'Chương trình không hỗ trợ Stripe' },
      ] },
    }));
    expect((await scan(id)).status).toBe(200);

    const list = await (await listDomains(request())).json();
    expect(list.data[0].affiliateSummary.category.tags).toEqual(['VPN', 'Privacy']);
    expect(list.data[0].affiliateSummary.paymentMethod.tags).toEqual(['PayPal', 'ACH']);
  });

  it('uses the environment key and parses a fenced markdown fallback', async () => {
    const id = await seedDomain();
    provider.mockResolvedValueOnce(response(report(), true));
    const result = await scan(id);
    expect(result.status).toBe(200);
    expect(new URL(provider.mock.calls[0][0]).searchParams.get('api_key')).toBe(ENV_KEY);
    expect((await result.json()).data.affiliatePolicy.brandBidding.status).toBe('verified');
  });

  it('rejects unauthenticated callers, non-admins and missing targets before calling SerpApi', async () => {
    const id = await seedDomain();
    expect((await scan(id, '')).status).toBe(401);
    expect((await scan(id, await userToken('editor'))).status).toBe(403);
    expect((await scan('invalid')).status).toBe(400);
    expect((await scan(new Types.ObjectId().toString())).status).toBe(404);
    expect(provider).not.toHaveBeenCalled();
  });

  it('reports a missing SerpApi key without calling the provider', async () => {
    vi.stubEnv('SERPAPI_KEY', '');
    const result = await scan(await seedDomain());
    expect(result.status).toBe(503);
    expect((await result.json()).error.code).toBe('missing_serpapi_key');
    expect(provider).not.toHaveBeenCalled();
  });

  it('keeps the previous snapshot when the provider response has no structured report', async () => {
    const id = await seedDomain();
    provider.mockResolvedValueOnce(response()).mockResolvedValueOnce(Response.json({
      text_blocks: [{ type: 'paragraph', snippet: 'No JSON result' }],
    }));
    const baseline = (await (await scan(id)).json()).data.affiliatePolicy;
    const result = await scan(id);
    expect(result.status).toBe(502);
    expect((await result.json()).error.code).toBe('affiliate_invalid_output');
    expect((await TrafficDomainModel.findById(id).lean())?.affiliatePolicy).toEqual(baseline);
  });

  it('rejects unsafe source URLs and leaves fields without a source unverified', async () => {
    const id = await seedDomain();
    const value = report();
    value.category.claims[0].url = 'javascript:alert(1)';
    value.commission.claims[0].url = 'https://127.0.0.1/';
    provider.mockResolvedValueOnce(response(value));
    const { data } = await (await scan(id)).json();
    expect(data.affiliatePolicy.category).toEqual({ status: 'unknown', claims: [] });
    expect(data.affiliatePolicy.commission).toEqual({ status: 'unknown', claims: [] });
    expect(data.affiliatePolicy.paymentMethod.status).toBe('verified');
  });

  it('distinguishes rejected keys and provider quota from the local scan limit', async () => {
    const id = await seedDomain();
    provider.mockResolvedValueOnce(Response.json({ error: 'Invalid API key.' }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ error: 'out of searches' }, { status: 429 }))
      .mockResolvedValueOnce(response()).mockResolvedValueOnce(response());
    expect((await (await scan(id)).json()).error.code).toBe('affiliate_search_key_rejected');
    const quota = await scan(id);
    expect(quota.status).toBe(429);
    expect((await quota.json()).error.code).toBe('affiliate_provider_quota');
    expect((await scan(id)).status).toBe(200);
    expect((await scan(id)).status).toBe(200);
    const limited = await scan(id);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toMatch(/^\d+$/);
    expect((await limited.json()).error.code).toBe('affiliate_rate_limit');
    expect(provider).toHaveBeenCalledTimes(4);
  });

  it('caps concurrent calls and prevents a late scan from overwriting the newer revision', async () => {
    const id = await seedDomain();
    const older = Promise.withResolvers<Response>();
    const newer = Promise.withResolvers<Response>();
    provider.mockImplementationOnce(() => older.promise).mockImplementationOnce(() => newer.promise);
    const pendingOld = scan(id);
    await vi.waitFor(() => expect(provider).toHaveBeenCalledTimes(1));
    const pendingNew = scan(id);
    await vi.waitFor(() => expect(provider).toHaveBeenCalledTimes(2));
    const busy = await scan(id);
    expect(busy.status).toBe(429);
    expect((await busy.json()).error.code).toBe('affiliate_busy');

    newer.resolve(response());
    const newerResponse = await pendingNew;
    expect(newerResponse.status).toBe(200);
    const saved = (await newerResponse.json()).data.affiliatePolicy;
    older.resolve(response());
    const stale = await pendingOld;
    expect(stale.status).toBe(409);
    expect((await stale.json()).error.code).toBe('affiliate_scan_superseded');
    expect((await TrafficDomainModel.findById(id).lean())?.affiliatePolicy).toEqual(saved);
  });
});
