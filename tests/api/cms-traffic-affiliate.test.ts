import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import { GET as listDomains, POST as addDomain } from '@/app/api/v1/cms/traffic/domains/route';
import { GET as getDomain } from '@/app/api/v1/cms/traffic/domains/[id]/route';
import { POST as scanPolicy } from '@/app/api/v1/cms/traffic/domains/[id]/affiliate/route';
import { signToken } from '@/lib/auth';
import { SettingModel, TrafficDomainModel, UserModel } from '@/lib/db/models';
import { connectToDatabase } from '@/lib/db/mongodb';
import { _resetForTests } from '@/lib/rateLimit';
import { clearAllTrafficCaches } from '@/lib/traffic/caches';
import { trafficFixture } from '../lib/traffic/fixture';

const DOMAIN = 'partner-demo.com';
const TERMS = `https://${DOMAIN}/affiliate/terms`;
const NETWORK = 'https://partner-network.com/merchant/program';
const KEY = 'gemini-affiliate-fixture-key';
const EXCERPTS = {
  program: 'Join our affiliate program for marketing software.',
  commission: 'Earn 25 percent recurring commission.',
  minPay: 'US partners receive USD 50 minimum payouts.',
  euMinPay: 'EU partners receive EUR 40 minimum payouts.',
  category: 'Our marketing software serves small businesses.',
  paymentMethod: 'US affiliates get paid by bank transfer.',
  otherPaymentMethod: 'For US affiliates, PayPal is the sole payment method.',
  paidTraffic: 'Paid search is allowed with prior approval.',
  brandBidding: 'Bidding on our brand name is prohibited.',
};

let adminToken: string;
let provider: ReturnType<typeof vi.fn>;

function envelope(value: unknown, metadata: Record<string, unknown> = {}) {
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] }, finishReason: 'STOP', ...metadata }] });
}

function discoveryResponse(urls = [TERMS, NETWORK]) {
  return envelope({ urls }, {
    urlContextMetadata: { urlMetadata: [{
      retrievedUrl: `https://${DOMAIN}/`, urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS',
    }] },
  });
}

function retrievalResponse(status = 'URL_RETRIEVAL_STATUS_SUCCESS') {
  return envelope({
    sources: [
      { url: TERMS, excerpt: Object.values(EXCERPTS).slice(0, 3).concat(Object.values(EXCERPTS).slice(4)).join('\n') },
      { url: NETWORK, excerpt: EXCERPTS.euMinPay },
    ],
  }, {
    urlContextMetadata: { urlMetadata: [TERMS, NETWORK].map((retrievedUrl) => ({ retrievedUrl, urlRetrievalStatus: status })) },
  });
}

function claim(summary: string, quote: string, scope: string | null = null, url = TERMS) {
  return { summary, quote, scope, url };
}

function fixturePolicy() {
  return {
    program: { status: 'yes', claims: [claim('Có thể đăng ký chương trình', EXCERPTS.program)] },
    commission: { status: 'verified', claims: [claim('25% định kỳ', EXCERPTS.commission)] },
    minPay: { status: 'verified', claims: [
      { ...claim('Ngưỡng thanh toán tại Mỹ', EXCERPTS.minPay, 'Mỹ'), amount: 50, currency: 'USD' },
      { ...claim('Ngưỡng thanh toán tại Châu Âu', EXCERPTS.euMinPay, 'EU', NETWORK), amount: 40, currency: 'EUR' },
    ] },
    category: { status: 'verified', claims: [claim('Phần mềm tiếp thị', EXCERPTS.category)] },
    paymentMethod: { status: 'conflicting', claims: [
      claim('Chuyển khoản', EXCERPTS.paymentMethod, 'Mỹ'),
      claim('Chỉ PayPal', EXCERPTS.otherPaymentMethod, 'Mỹ'),
    ] },
    paidTraffic: { status: 'verified', claims: [claim('Cần phê duyệt trước', EXCERPTS.paidTraffic)] },
    brandBidding: { status: 'verified', claims: [claim('Cấm đấu thầu từ khóa thương hiệu', EXCERPTS.brandBidding)] },
    keyTerms: { status: 'unknown', claims: [] },
  };
}

function queuePolicy(policy = fixturePolicy()) {
  provider.mockResolvedValueOnce(discoveryResponse());
  provider.mockResolvedValueOnce(retrievalResponse());
  provider.mockResolvedValueOnce(envelope(policy));
}

async function userToken(role: 'admin' | 'editor') {
  const user = await UserModel.create({ username: `${role}-affiliate-fixture`, password_hash: 'fixture-only', status: 'active', role });
  return signToken({ userId: user._id.toString(), username: user.username, role });
}

function request(path = '', method = 'GET', token = adminToken, body?: unknown) {
  return new Request(`http://localhost/api/v1/cms/traffic/domains${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body == null ? undefined : JSON.stringify(body),
  });
}

function scan(id: string, token = adminToken) {
  return scanPolicy(request(`/${id}/affiliate`, 'POST', token), { params: Promise.resolve({ id }) });
}

async function seedDomain() {
  const row = await TrafficDomainModel.create({ domain: DOMAIN, report: trafficFixture, lastFetchedAt: new Date() });
  return row._id.toString();
}

beforeEach(async () => {
  await connectToDatabase();
  _resetForTests();
  clearAllTrafficCaches();
  await Promise.all([UserModel.deleteMany({}), TrafficDomainModel.deleteMany({}), SettingModel.deleteMany({})]);
  adminToken = await userToken('admin');
  provider = vi.fn();
  vi.stubGlobal('fetch', provider);
  vi.stubEnv('GEMINI_API_KEY', KEY);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('POST /api/v1/cms/traffic/domains/[id]/affiliate', () => {
  it('adds a domain via TabAPI and saves a policy with sources and a list summary', async () => {
    await SettingModel.create({ traffic_tabapi_key: 'test-tabapi-secret' });
    provider.mockResolvedValueOnce(Response.json(trafficFixture));
    const add = await addDomain(request('', 'POST', adminToken, { domain: DOMAIN }));
    expect(add.status).toBe(200);
    const { data: { id } } = await add.json();
    queuePolicy();

    const response = await scan(id);
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.affiliatePolicy).toMatchObject({
      scannedAt: expect.any(String),
      version: 1,
      program: { status: 'yes', conflicting: false, claims: [{ source: { url: TERMS, quote: EXCERPTS.program } }] },
      commission: { status: 'verified' },
      paidTraffic: { status: 'verified' },
      brandBidding: { status: 'verified' },
      keyTerms: { status: 'unknown', claims: [] },
      minPay: { status: 'verified', claims: [
        { amount: 50, currency: 'USD', scope: 'Mỹ' },
        { amount: 40, currency: 'EUR', scope: 'EU', source: { url: NETWORK } },
      ] },
    });
    expect(Number.isNaN(Date.parse(data.affiliatePolicy.scannedAt))).toBe(false);
    expect(JSON.stringify(data)).not.toContain(KEY);

    const geminiCalls = provider.mock.calls.slice(1);
    expect(geminiCalls).toHaveLength(3);
    for (const [url, options] of geminiCalls) {
      expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent');
      expect(options.headers['x-goog-api-key']).toBe(KEY);
      expect(options.signal).toBeInstanceOf(AbortSignal);
      expect(options.body).not.toContain(KEY);
    }
    const [discovery, retrieval, extraction] = geminiCalls.map(([, options]) => JSON.parse(options.body));
    expect(discovery.tools).toEqual([{ urlContext: {} }]);
    expect(discovery.contents[0].parts[0].text).toContain(`https://${DOMAIN}/affiliate`);
    expect(retrieval.tools).toEqual([{ urlContext: {} }]);
    expect(extraction.tools).toBeUndefined();
    expect(extraction.generationConfig.responseJsonSchema.required).toContain('minPay');

    const detail = await getDomain(request(`/${id}`), { params: Promise.resolve({ id }) });
    const detailBody = await detail.json();
    expect(detailBody.data.affiliatePolicy).toEqual(data.affiliatePolicy);
    expect(detailBody.data.report).toMatchObject({ overview: trafficFixture.overview });
    const listBody = await (await listDomains(request())).json();
    expect(listBody.data).toHaveLength(1);
    expect(listBody.data[0]).not.toHaveProperty('affiliatePolicy');
    expect(listBody.data[0]).not.toHaveProperty('affiliateScanRevision');
    expect(listBody.data[0].affiliateSummary).toMatchObject({
      program: 'yes',
      category: { status: 'verified', text: ['Phần mềm tiếp thị'] },
      paymentMethod: { status: 'conflicting', text: ['Chuyển khoản (Mỹ)', 'Chỉ PayPal (Mỹ)'] },
    });
    expect(provider).toHaveBeenCalledTimes(4);
  });

  it('rejects unauthenticated callers, non-admins, and invalid or absent IDs before Gemini', async () => {
    const id = await seedDomain();
    const editorToken = await userToken('editor');
    expect((await scan(id, '')).status).toBe(401);
    expect((await scan(id, editorToken)).status).toBe(403);
    expect((await scan('invalid')).status).toBe(400);
    const missing = await scan(new Types.ObjectId().toString());
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe('domain_not_found');
    expect(provider).not.toHaveBeenCalled();
  });

  it('reports missing server key without reading any provider', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const response = await scan(await seedDomain());
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe('missing_api_key');
    expect(provider).not.toHaveBeenCalled();
  });

  it('keeps the last saved policy and traffic after a timeout or malformed extraction', async () => {
    const id = await seedDomain();
    queuePolicy();
    const baseline = await (await scan(id)).json();
    provider.mockRejectedValueOnce(new DOMException('Fixture timeout', 'TimeoutError'));
    const timeout = await scan(id);
    expect(timeout.status).toBe(504);
    expect((await timeout.json()).error.code).toBe('affiliate_timeout');
    provider.mockResolvedValueOnce(discoveryResponse()).mockResolvedValueOnce(retrievalResponse()).mockResolvedValueOnce(envelope({ program: 'yes' }));
    const invalid = await scan(id);
    expect(invalid.status).toBe(502);
    expect((await invalid.json()).error.code).toBe('affiliate_invalid_output');
    const stored = await TrafficDomainModel.findById(id).lean();
    expect(stored?.affiliatePolicy).toEqual(baseline.data.affiliatePolicy);
    expect(stored?.report).toMatchObject({ overview: trafficFixture.overview });
  });

  it('uses unknown for an empty search and preserves the last result when evidence is unavailable', async () => {
    const id = await seedDomain();
    provider.mockResolvedValueOnce(discoveryResponse([]));
    const empty = await (await scan(id)).json();
    expect(empty.data.affiliatePolicy.program).toEqual({ status: 'unknown', conflicting: false, claims: [] });
    expect(provider).toHaveBeenCalledTimes(1);
    queuePolicy();
    const saved = await (await scan(id)).json();
    provider.mockResolvedValueOnce(envelope({ urls: [TERMS] }));
    const ungrounded = await scan(id);
    expect(ungrounded.status).toBe(502);
    expect((await ungrounded.json()).error.code).toBe('affiliate_evidence_unavailable');
    provider.mockResolvedValueOnce(discoveryResponse()).mockResolvedValueOnce(retrievalResponse('URL_RETRIEVAL_STATUS_ERROR'));
    const unreadable = await scan(id);
    expect(unreadable.status).toBe(502);
    expect((await unreadable.json()).error.code).toBe('affiliate_evidence_unavailable');
    expect(provider).toHaveBeenCalledTimes(7);
    expect((await TrafficDomainModel.findById(id).lean())?.affiliatePolicy).toEqual(saved.data.affiliatePolicy);
  });

  it('drops invented or unsafe citations and leaves the corresponding fields unverified', async () => {
    const id = await seedDomain();
    const policy = fixturePolicy();
    policy.program = { status: 'yes', claims: [claim('Có chương trình', 'Invented sign-up terms', null, 'javascript:alert(1)')] };
    policy.category = { status: 'verified', claims: [claim('Phần mềm tiếp thị', 'A quote not present on the retrieved page')] };
    policy.paymentMethod.claims[1].url = 'https://another-domain.com/terms';
    queuePolicy(policy);
    const { data } = await (await scan(id)).json();
    expect(data.affiliatePolicy.program.status).toBe('unknown');
    expect(data.affiliatePolicy.category).toEqual({ status: 'unknown', claims: [] });
    expect(data.affiliatePolicy.paymentMethod).toEqual({ status: 'unknown', claims: [] });
    expect(data.affiliatePolicy.commission.status).toBe('verified');
  });

  it.each(['URL_RETRIEVAL_STATUS_ERROR', 'URL_RETRIEVAL_STATUS_SUCCESS'])(
    'keeps a saved policy when a source has no usable excerpt (%s)',
    async (status) => {
      const id = await seedDomain();
      queuePolicy();
      const saved = await (await scan(id)).json();
      const newSources = Array.from({ length: 6 }, (_, index) => `https://${DOMAIN}/partners/${index}`);
      provider.mockResolvedValueOnce(discoveryResponse(newSources));
      provider.mockResolvedValueOnce(envelope({ sources: [{ url: TERMS, excerpt: EXCERPTS.program }] }, {
        urlContextMetadata: { urlMetadata: [
          { retrievedUrl: TERMS, urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS' },
          { retrievedUrl: NETWORK, urlRetrievalStatus: status },
        ] },
      }));
      const response = await scan(id);
      expect(response.status).toBe(502);
      expect((await response.json()).error.code).toBe('affiliate_evidence_unavailable');
      const refreshedSources = JSON.parse(provider.mock.calls[4][1].body).contents[0].parts[0].text;
      expect(refreshedSources).toContain(TERMS);
      expect(refreshedSources).toContain(NETWORK);
      expect(refreshedSources).not.toContain(newSources[5]);
      expect(provider).toHaveBeenCalledTimes(5);
      expect((await TrafficDomainModel.findById(id).lean())?.affiliatePolicy).toEqual(saved.data.affiliatePolicy);
    },
  );

  it('records negative program evidence separately from an empty search', async () => {
    const id = await seedDomain();
    const quote = 'We do not offer an affiliate program.';
    provider.mockResolvedValueOnce(discoveryResponse());
    provider.mockResolvedValueOnce(envelope({ sources: [{ url: TERMS, excerpt: quote }] }, {
      urlContextMetadata: { urlMetadata: [{ retrievedUrl: TERMS, urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS' }] },
    }));
    const policy = fixturePolicy();
    policy.program = { status: 'no', claims: [claim('Không có chương trình affiliate', quote)] };
    provider.mockResolvedValueOnce(envelope(policy));
    const { data } = await (await scan(id)).json();
    expect(data.affiliatePolicy.program).toMatchObject({ status: 'no', claims: [{ source: { url: TERMS, quote } }] });
  });

  it('separates Gemini quota errors from the rate limit per caller', async () => {
    const id = await seedDomain();
    provider.mockResolvedValueOnce(Response.json({}, { status: 429 }));
    const upstream = await scan(id);
    expect(upstream.status).toBe(429);
    expect((await upstream.json()).error.code).toBe('affiliate_provider_quota');
    for (let index = 0; index < 3; index += 1) {
      provider.mockResolvedValueOnce(discoveryResponse([]));
      expect((await scan(id)).status).toBe(200);
    }
    const local = await scan(id);
    expect(local.status).toBe(429);
    expect(local.headers.get('Retry-After')).toMatch(/^\d+$/);
    expect((await local.json()).error.code).toBe('affiliate_rate_limit');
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

    provider.mockResolvedValueOnce(retrievalResponse()).mockResolvedValueOnce(envelope(fixturePolicy()));
    newer.resolve(discoveryResponse());
    const newerResponse = await pendingNew;
    expect(newerResponse.status).toBe(200);
    const saved = (await newerResponse.json()).data.affiliatePolicy;
    older.resolve(discoveryResponse([]));
    const stale = await pendingOld;
    expect(stale.status).toBe(409);
    expect((await stale.json()).error.code).toBe('affiliate_scan_superseded');
    expect((await TrafficDomainModel.findById(id).lean())?.affiliatePolicy).toEqual(saved);
  });
});
