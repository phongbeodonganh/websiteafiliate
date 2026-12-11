import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/v1/cms/integrations/google/route';
import { GET as callback } from '@/app/api/v1/integrations/google/callback/route';
import { GET as reports } from '@/app/api/v1/cms/insights/route';
import { signToken } from '@/lib/auth';
import { SettingModel, UserModel } from '@/lib/db/models';
import { connectToDatabase } from '@/lib/db/mongodb';
import { publicIntegrations } from '@/lib/integrations/public';
import { credential, IntegrationModel, readIntegration, saveIntegration } from '@/lib/integrations/store';
import { googleScopes } from '@/lib/google/provider';
import { hasVerificationMeta, isPublicVerificationAddress } from '@/lib/google/public-verification';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(), exchange: vi.fn(), refresh: vi.fn(), info: vi.fn(),
  accounts: vi.fn(), streams: vi.fn(), sites: vi.fn(), site: vi.fn(), add: vi.fn(),
  ga: vi.fn(), gsc: vi.fn(), getToken: vi.fn(), insert: vi.fn(), ns: vi.fn(), txt: vi.fn(), cname: vi.fn(), lookup: vi.fn(),
  nonce: '', email: 'owner@example.test', subject: 'mock-subject',
}));

vi.mock('googleapis', () => ({
  google: {
    auth: {
      JWT: class {},
      OAuth2: class {
        token: { access_token?: string } = {};
        setCredentials(token: typeof this.token) { this.token = token; }
        generateAuthUrl(options: Record<string, string | boolean | string[]>) {
          mocks.authorize(options);
          const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
          for (const [key, value] of Object.entries(options)) url.searchParams.set(key, Array.isArray(value) ? value.join(' ') : String(value));
          return url.href;
        }
        getToken(options: unknown) { return mocks.exchange(options); }
        verifyIdToken() { return { getPayload: () => ({ email: mocks.email, sub: mocks.subject, email_verified: true, nonce: mocks.nonce }) }; }
        refreshAccessToken() { return mocks.refresh(this.token); }
        getAccessToken() { return { token: this.token.access_token }; }
        getTokenInfo(token: string) { return mocks.info(token); }
      },
    },
    analyticsadmin: () => ({ accountSummaries: { list: mocks.accounts }, properties: { dataStreams: { list: mocks.streams } } }),
    analyticsdata: () => ({ properties: { runReport: mocks.ga } }),
    searchconsole: () => ({ sites: { list: mocks.sites, get: mocks.site, add: mocks.add }, searchanalytics: { query: mocks.gsc } }),
    siteVerification: () => ({ webResource: { getToken: mocks.getToken, insert: mocks.insert } }),
  },
}));
vi.mock('node:dns/promises', () => ({ Resolver: class {
  resolveNs(name: string) { return mocks.ns(name); }
  resolveTxt(name: string) { return mocks.txt(name); }
  resolveCname(name: string) { return mocks.cname(name); }
}, lookup: mocks.lookup }));

const site = 'https://www.example.test';
const endpoint = site + '/api/v1/cms/integrations/google';
const callbackUrl = site + '/api/v1/integrations/google/callback';
const clientId = 'mock-client.apps.googleusercontent.com';
const clientSecret = 'mock-client-secret';
const refreshToken = 'mock-refresh-token';
const accessToken = 'mock-access-token';
const searchDomain = 'sc-domain:example.test';
const baseScopes = [googleScopes.analytics, googleScopes['search-console']];
const dnsValue = 'google-site-verification=fixture-value';
const testServiceAccount = {
  type: 'service_account', client_email: 'reader@example.test',
  private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};

async function user(role: 'admin' | 'editor' = 'admin') {
  const record = await UserModel.create({ username: role, role, status: 'active', password_hash: 'fixture' });
  return { id: record.id, token: signToken({ userId: record.id, username: role, role }) };
}

function req(token: string, body?: object, url = endpoint) {
  return new Request(url, {
    method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
}

async function read(token: string) {
  return (await (await GET(req(token))).json()).data;
}

async function action(token: string, body: object, status = 200) {
  const response = await POST(req(token, body));
  const json = await response.json();
  expect(response.status, JSON.stringify(json)).toBe(status);
  return { ...json, response };
}

async function start(token: string, options = {}) {
  const { data, response } = await action(token, { action: 'connect', ...options });
  const url = new URL(data.url);
  const state = url.searchParams.get('state');
  const cookie = response.headers.get('set-cookie')?.split(';')[0] ?? '';
  mocks.nonce = state ?? '';
  return { url, cookie, state };
}

function finish({ state, cookie }: Awaited<ReturnType<typeof start>>, query = 'code=fixture', trusted = site) {
  const url = new URL(new URL(callbackUrl).pathname, trusted);
  url.search = query + '&state=' + state;
  return callback(new NextRequest(url, { headers: { Cookie: cookie } }));
}

const outcome = (response: Response) => new URL(response.headers.get('location')!).searchParams.get('google');

function exchange(scopes: string[] = baseScopes, replacement: string | null = refreshToken) {
  mocks.exchange.mockResolvedValue({ tokens: {
    access_token: accessToken, refresh_token: replacement, expiry_date: Date.now() + 3_600_000, scope: scopes.join(' '), id_token: 'mock-id-token',
  } });
}

async function connect(token: string, alreadySaved = false) {
  if (!alreadySaved) await action(token, { action: 'save-account', revision: null, method: 'oauth', clientId, clientSecret });
  const flow = await start(token);
  expect(outcome(await finish(flow))).toBe('connect');
  return flow;
}

function cfMock(existing: string[] = [], failureAfterWrite = false) {
  const zone = '4'.repeat(32);
  const records = existing.map((content, index) => ({ id: 'existing-' + index, name: 'example.test', type: 'TXT', content }));
  const writes = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    const request = new URL(url);
    expect(request.hostname).toBe('api.cloudflare.com');
    expect(new Headers(options.headers).get('authorization')).toBe('Bearer mock-cloudflare-token');
    if (request.pathname.endsWith('/zones')) {
      return Response.json({ success: true, result: request.searchParams.get('name') === 'example.test' ? [{ id: zone, name: 'example.test', status: 'active', name_servers: ['a.ns.example.test'] }] : [] });
    }
    expect(request.pathname).toContain('/zones/' + zone + '/dns_records');
    if (options.method === 'POST') {
      const record = { id: 'created', ...JSON.parse(String(options.body)) };
      writes(record);
      records.push(record);
      if (failureAfterWrite && writes.mock.calls.length === 1) return Response.json({}, { status: 500 });
      return Response.json({ success: true, result: record });
    }
    return Response.json({ success: true, result: records });
  }));
  return { records, writes };
}

async function cloudflareCredential() {
  await saveIntegration('resend', null, {}, { cloudflareToken: 'mock-cloudflare-token' });
}

beforeEach(async () => {
  vi.resetAllMocks();
  vi.stubEnv('INTEGRATIONS_MASTER_KEY', '46'.repeat(32));
  vi.stubEnv('APP_BASE_URL', '');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://other.example.test');
  vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_JSON', '');
  vi.stubEnv('GA4_PROPERTY_ID', '');
  vi.stubEnv('GSC_SITE_URL', '');
  vi.stubEnv('CLOUDFLARE_API_TOKEN', '');
  vi.stubEnv('CLOUDFLARE_ZONE_ID', '');
  mocks.subject = 'mock-subject';
  mocks.email = 'owner@example.test';
  exchange();
  mocks.ga.mockResolvedValue({ data: { rows: [] } });
  mocks.gsc.mockResolvedValue({ data: { rows: [] } });
  mocks.info.mockResolvedValue({ scopes: baseScopes });
  mocks.accounts.mockResolvedValue({ data: {} });
  mocks.sites.mockResolvedValue({ data: {} });
  mocks.site.mockResolvedValue({ data: { permissionLevel: 'siteUnverifiedUser' } });
  mocks.getToken.mockResolvedValue({ data: { token: dnsValue } });
  mocks.insert.mockResolvedValue({ data: { id: 'dns-verified' } });
  mocks.ns.mockResolvedValue(['a.ns.example.test']);
  mocks.txt.mockResolvedValue([]);
  await connectToDatabase();
  await SettingModel.create({ canonicalUrl: site });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('shared Google OAuth', () => {
  it('restricts settings to current administrators and uses the canonical callback with offline access and S256 PKCE', async () => {
    expect((await GET(req(''))).status).toBe(401);
    const editor = await user('editor');
    expect((await GET(req(editor.token))).status).toBe(403);
    const admin = await user();
    expect((await read(admin.token)).account).toMatchObject({ method: 'oauth', redirectUri: callbackUrl });
    const flow = await connect(admin.token);
    expect(flow.url.searchParams.get('redirect_uri')).toBe((await read(admin.token)).account.redirectUri);
    expect(flow.url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(flow.url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/);
    expect(flow.url.searchParams.get('nonce')).toBe(flow.state);
    expect(mocks.authorize).toHaveBeenCalledWith(expect.objectContaining({ access_type: 'offline', include_granted_scopes: true, prompt: 'consent', scope: ['openid', 'email', ...baseScopes] }));
    expect(mocks.exchange).toHaveBeenCalledWith(expect.objectContaining({ codeVerifier: expect.any(String), redirect_uri: callbackUrl }));
    const saved = await readIntegration('google-account', true);
    expect(saved?.credentials?.accessToken).toMatch(/^v1\./);
    expect(saved?.credentials?.refreshToken).toMatch(/^v1\./);
    expect(saved?.credentials?.clientSecret).toMatch(/^v1\./);
    expect(credential(saved!, 'refreshToken')).toBe(refreshToken);
    const view = JSON.stringify(await read(admin.token));
    for (const privateValue of [clientSecret, refreshToken, accessToken, flow.state]) expect(view).not.toContain(privateValue);
    expect((await read(admin.token)).account).toMatchObject({ status: 'connected', email: mocks.email, analytics: true, search: true });
  });

  it.each(['http://localhost:3000', 'https://admin.example.test'])('uses the trusted deployment at %s independently of the canonical website', async (base) => {
    vi.stubEnv('APP_BASE_URL', base + '/');
    await SettingModel.updateOne({}, { $set: { site_title: 'Configured Website' } });
    const { token } = await user();
    await action(token, { action: 'save-account', revision: null, method: 'oauth', clientId, clientSecret });
    const settings = await read(token);
    const redirect = base + '/api/v1/integrations/google/callback';
    expect(settings.website).toEqual({ name: 'Configured Website', canonicalUrl: site + '/', applicationBaseUrl: base, baseUrlError: null });
    expect(settings.search.domain).toBe('example.test');
    expect(settings.account.redirectUri).toBe(redirect);

    const request = req(token, { action: 'connect' }, base + '/api/v1/cms/integrations/google');
    request.headers.set('origin', base);
    request.headers.set('host', 'ignored.example.test');
    request.headers.set('x-forwarded-host', 'ignored.example.test');
    const response = await POST(request);
    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie.includes('Secure')).toBe(base.startsWith('https:'));
    const url = new URL((await response.json()).data.url);
    expect(url.searchParams.get('redirect_uri')).toBe(redirect);
    const state = url.searchParams.get('state');
    mocks.nonce = state ?? '';
    const completed = await finish({ url, state, cookie: cookie.split(';')[0] }, 'code=fixture', base);
    expect(completed.headers.get('location')).toBe(base + '/admin?tab=integrations&google=connect');
    expect(mocks.exchange).toHaveBeenCalledWith(expect.objectContaining({ redirect_uri: redirect }));

    const wrongOrigin = req(token, { action: 'connect' });
    wrongOrigin.headers.set('origin', site);
    expect((await POST(wrongOrigin)).status).toBe(400);
  });

  it('requires local deployment configuration without repurposing the public SEO URL', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const { token } = await user();
    const settings = await read(token);
    expect(settings.website).toMatchObject({ canonicalUrl: site + '/', applicationBaseUrl: '', baseUrlError: 'missing' });
    expect(settings.account.redirectUri).toBe('');
    await action(token, { action: 'connect' }, 400);
  });

  it('does not use request headers or invalid origins to populate a callback', async () => {
    const { token } = await user();
    await SettingModel.updateOne({}, { $set: { canonicalUrl: 'invalid-site' } });
    const request = req(token);
    request.headers.set('x-forwarded-host', 'ignored.example.test');
    expect((await (await GET(request)).json()).data).toMatchObject({ website: { canonicalUrl: '', baseUrlError: 'missing' }, account: { redirectUri: '' } });
    vi.stubEnv('APP_BASE_URL', 'https://admin.example.test/wrong/..');
    expect((await read(token)).website).toMatchObject({ applicationBaseUrl: '', baseUrlError: 'invalid' });
    await action(token, { action: 'connect' }, 400);
  });

  it('shows allowlisted OAuth failures without exposing provider error details', async () => {
    const { token } = await user();
    await action(token, { action: 'save-account', revision: null, method: 'oauth', clientId, clientSecret });
    for (const [error, expected] of [['client_user_mismatch', 'client-user'], ['redirect_uri_mismatch', 'redirect'], ['invalid_client', 'client'], ['invalid_grant', 'revoked'], ['unknown-sensitive-value', 'failed']]) {
      const response = await finish(await start(token), 'error=' + error + '&error_description=secret-provider-description');
      expect(outcome(response)).toBe(expected);
      expect(response.headers.get('location')).not.toContain('secret-provider-description');
    }
  });

  it('requires the browser cookie, expires state, rejects replay and keeps working grants after denial', async () => {
    const { token } = await user();
    await action(token, { action: 'save-account', revision: null, method: 'oauth', clientId, clientSecret });
    const first = await start(token);
    expect(outcome(await finish({ ...first, cookie: '' }))).toBe('state');
    expect(outcome(await finish({ ...first, state: 'a'.repeat(43) }, 'code=fixture&next=https://attacker.test'))).toBe('state');
    await IntegrationModel.updateOne({ _id: 'google-account' }, { $set: { 'oauthFlow.expiresAt': new Date(0) } });
    expect(outcome(await finish(first))).toBe('state');
    const second = await connect(token, true);
    expect(outcome(await finish(second))).toBe('state');
    const third = await start(token);
    expect(outcome(await finish(third, 'error=access_denied'))).toBe('denied');
    expect(outcome(await finish(third))).toBe('state');
    expect((await read(token)).account.status).toBe('connected');
    expect(mocks.exchange).toHaveBeenCalledTimes(1);
  });

  it('preserves a refresh token for the same identity, detects reduced scopes and prevents replacement with a different identity without offline access', async () => {
    const { token } = await user();
    await connect(token);
    exchange(baseScopes, null);
    const flow = await start(token);
    expect(mocks.authorize.mock.lastCall?.[0]).not.toHaveProperty('prompt');
    expect(outcome(await finish(flow))).toBe('connect');
    expect(credential((await readIntegration('google-account', true))!, 'refreshToken')).toBe(refreshToken);
    exchange([googleScopes.analytics], null);
    expect(outcome(await finish(await start(token)))).toBe('scope');
    expect((await read(token)).account.search).toBe(true);
    exchange(baseScopes, null);
    mocks.subject = 'different-account';
    expect(outcome(await finish(await start(token)))).toBe('offline');
    expect((await read(token)).account.status).toBe('connected');
  });

  it('accepts initial consent for one service and clears the old grant when the OAuth secret rotates', async () => {
    const { token } = await user();
    exchange([googleScopes.analytics]);
    await connect(token);
    const initial = await read(token);
    expect(initial.account).toMatchObject({ status: 'connected', analytics: true, search: false });
    await action(token, { action: 'discover', service: 'search-console' }, 403);
    const extra = await start(token, { service: 'search-console' });
    expect(extra.url.searchParams.get('scope')).toBe('openid email ' + googleScopes['search-console']);
    exchange(baseScopes, null);
    expect(outcome(await finish(extra))).toBe('connect');
    await action(token, { action: 'save-account', revision: (await read(token)).account.revision, method: 'oauth', clientId, clientSecret: 'mock-rotated-client-secret' });
    expect((await read(token)).account).toMatchObject({ status: 'disconnected', hasClientSecret: true });
    const record = await readIntegration('google-account', true);
    expect(record?.credentials?.refreshToken).toBeUndefined();
    expect(credential(record!, 'clientSecret')).toBe('mock-rotated-client-secret');
  });

  it('refreshes concurrent requests once and signals reconnect on a revoked refresh token', async () => {
    const { token } = await user();
    await connect(token);
    const expire = () => IntegrationModel.updateOne({ _id: 'google-account' }, { $set: { 'grant.accessExpiresAt': new Date(0) } });
    await expire();
    mocks.refresh.mockResolvedValue({ credentials: { access_token: 'mock-refreshed-access', expiry_date: Date.now() + 3_600_000 } });
    await Promise.all([action(token, { action: 'test', service: 'account' }), action(token, { action: 'test', service: 'account' })]);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(credential((await readIntegration('google-account', true))!, 'refreshToken')).toBe(refreshToken);
    await expire();
    mocks.refresh.mockRejectedValue({ response: { status: 400, data: { error: 'invalid_grant' } } });
    expect((await action(token, { action: 'test', service: 'account' }, 403)).message).toContain('Testing mode');
    expect((await read(token)).account.status).toBe('reconnect');
    await action(token, { action: 'test', service: 'account' }, 403);
    expect(mocks.refresh).toHaveBeenCalledTimes(2);
  });

  it('preserves legacy environments and tracking, keeps the encrypted Service Account across method switches, and clears only OAuth grants on disconnect', async () => {
    const { token } = await user();
    vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_JSON', Buffer.from(JSON.stringify(testServiceAccount)).toString('base64'));
    vi.stubEnv('GA4_PROPERTY_ID', '123');
    vi.stubEnv('GSC_SITE_URL', searchDomain);
    await SettingModel.updateOne({}, { $set: { googleAnalyticsId: 'G-FIXTURE01', googleSiteVerification: 'fixture-meta' } });
    expect((await read(token)).account.method).toBe('service-account');
    expect((await (await reports(req(token, undefined, site + '/api/v1/cms/insights'))).json()).reports).toEqual({ analytics: true, searchConsole: true });
    expect(await publicIntegrations('www.example.test')).toEqual({ measurementId: 'G-FIXTURE01', verification: 'fixture-meta' });
    await action(token, { action: 'save-service', service: 'analytics', revision: null, config: { propertyId: '456' }, serviceAccount: process.env.GOOGLE_SERVICE_ACCOUNT_JSON });
    await connect(token);
    const active = await read(token);
    await action(token, { action: 'save-account', revision: active.account.revision, method: 'service-account', clientId });
    expect((await read(token)).analytics.hasServiceAccount).toBe(true);
    const service = await read(token);
    await action(token, { action: 'save-account', revision: service.account.revision, method: 'oauth', clientId });
    await action(token, { action: 'disconnect' }, 400);
    await action(token, { action: 'disconnect', confirm: true });
    expect((await read(token)).account).toMatchObject({ status: 'disconnected', hasClientSecret: true });
    expect(await publicIntegrations('www.example.test')).toEqual({ measurementId: 'G-FIXTURE01', verification: 'fixture-meta' });
    expect((await readIntegration('analytics', true))?.credentials?.serviceAccount).toMatch(/^v1\./);
    expect(mocks.ga.mock.calls[0][0].property).toBe('properties/123');
  });
});

function stream(propertyId: string, id: string, url: string, measurementId = 'G-FIXTURE01') {
  return { name: 'properties/' + propertyId + '/dataStreams/' + id, displayName: 'Website ' + id, type: 'WEB_DATA_STREAM', webStreamData: { defaultUri: url, measurementId } };
}

describe('credential-free Google setup', () => {
  it('derives a Domain reporting property and detects a manual TXT record without Google authorization', async () => {
    const { token } = await user();
    const body = { action: 'save-service', service: 'search-console', revision: null, verificationEnabled: true };
    const config = { propertyType: 'domain', property: 'example.test', method: 'dns', dnsName: '@', token: dnsValue };
    const { data: { settings: { search } } } = await action(token, { ...body, config });
    expect(search).toMatchObject({ siteUrl: searchDomain, reportingEnabled: false, verificationEnabled: true });
    const check = { action: 'check-record', revision: search.revision };
    expect((await action(token, check)).data.settings.search.verificationCheck.status).toBe('awaiting');
    mocks.txt.mockResolvedValue([['google-site-verification=', 'fixture-value']]);
    expect((await action(token, check)).data.settings.search.verificationCheck.status).toBe('detected');
    expect(mocks.txt).toHaveBeenCalledWith('example.test');
    expect(mocks.site).not.toHaveBeenCalled();
    expect(mocks.authorize).not.toHaveBeenCalled();
    await action(token, { ...body, revision: search.revision, config: { ...config, dnsName: 'private.other.test.' } }, 400);
    await action(token, { ...body, revision: search.revision, config: { ...config, method: 'meta' } }, 400);
  });

  it('preserves an exact prefix, publishes a single parsed meta token, and rejects private HTML destinations', async () => {
    const { token } = await user();
    const prefix = 'https://www.example.test/News/%7eListings/';
    const body = { action: 'save-service', service: 'search-console', revision: null, verificationEnabled: true };
    const config = { propertyType: 'url-prefix', property: prefix, method: 'meta', token: '<meta content="fixture-value" name="google-site-verification" />' };
    await action(token, { ...body, config: { ...config, token: config.token + '<script>alert(1)</script>' } }, 400);
    const { data: { settings: { search } } } = await action(token, { ...body, config });
    expect(search.siteUrl).toBe(prefix);
    expect(search.config.token).toBe('fixture-value');
    expect((await publicIntegrations('www.example.test')).verification).toBe('fixture-value');
    mocks.lookup.mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }]);
    expect((await action(token, { action: 'check-record', revision: search.revision }, 400)).message).toContain('public IP addresses');
    expect((await read(token)).search.verificationCheck.status).toBe('error');
    expect(hasVerificationMeta('<html><head><!-- <meta name="google-site-verification" content="fixture-value"> --><title>Site</title></head><body><meta name="google-site-verification" content="fixture-value"></body></html>', 'fixture-value')).toBe(false);
    expect(hasVerificationMeta('<!doctype html><html><head><script src="/test.js"></script><meta content="fixture-value" name="google-site-verification"></head></html>', 'fixture-value')).toBe(true);
    expect(['::1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1', '169.254.169.254', '100.100.100.200'].every((ip) => !isPublicVerificationAddress(ip))).toBe(true);
    expect(isPublicVerificationAddress('2606:4700::1111')).toBe(true);
  });

  it('detects Google CNAME verification for an exact URL Prefix property', async () => {
    const { token } = await user();
    const { data: { settings: { search } } } = await action(token, {
      action: 'save-service', service: 'search-console', revision: null, verificationEnabled: true,
      config: { propertyType: 'url-prefix', property: site + '/news/', method: 'dns',
        dnsType: 'CNAME', dnsName: 'verification', token: 'gv-fixture.dv.googlehosted.com.' },
    });
    mocks.cname.mockResolvedValueOnce(['gv-fixture.dv.googlehosted.com']);
    expect((await action(token, { action: 'check-record', revision: search.revision })).data.settings.search.verificationCheck.status).toBe('detected');
    expect(mocks.cname).toHaveBeenCalledWith('verification.www.example.test');
  });

  it('shares one encrypted Service Account for independent reporting tests', async () => {
    const { token } = await user();
    const json = testServiceAccount;
    const serviceAccount = Buffer.from(JSON.stringify(json)).toString('base64');
    const save = { action: 'save-account', revision: null, method: 'service-account', clientId: '' };
    await action(token, { ...save, serviceAccount: JSON.stringify({ ...json, type: 'authorized_user' }) }, 400);
    await action(token, { ...save, serviceAccount: JSON.stringify({ ...json, private_key: '-----BEGIN PRIVATE KEY-----\ninvalid\n-----END PRIVATE KEY-----' }) }, 400);
    const { data: { settings } } = await action(token, { ...save, serviceAccount });
    expect(settings.account.serviceAccountEmail).toBe(json.client_email);
    expect(JSON.stringify(settings)).not.toContain('BEGIN PRIVATE KEY');
    expect(JSON.stringify(settings)).not.toContain(serviceAccount);
    expect((await readIntegration('google-account', true))?.credentials?.serviceAccount).toMatch(/^v1\./);
    await action(token, { action: 'save-service', service: 'analytics', revision: null, config: { propertyId: '100' }, reportingEnabled: true });
    const search = await action(token, { action: 'save-service', service: 'search-console', revision: null,
      config: { propertyType: 'domain', property: 'example.test', method: 'dns', token: dnsValue }, verificationEnabled: true, reportingEnabled: true });
    await action(token, { action: 'test', service: 'analytics' });
    await action(token, { action: 'test', service: 'search-console' });
    expect(mocks.ga.mock.lastCall?.[0].property).toBe('properties/100');
    expect(mocks.gsc.mock.lastCall?.[0].siteUrl).toBe(searchDomain);
    const saved = await action(token, { action: 'save-service', service: 'search-console', revision: search.data.settings.search.revision,
      config: { property: 'another.test' } });
    expect(saved.data.settings.search.siteUrl).toBe(searchDomain);
    const disabled = await action(token, { action: 'save-service', service: 'search-console', revision: saved.data.settings.search.revision,
      config: {}, reportingEnabled: false });
    expect(disabled.data.settings.search).toMatchObject({ verificationEnabled: true, reportingEnabled: false });
    expect((await readIntegration('analytics', true))?.credentials?.serviceAccount).toBeUndefined();
    expect((await readIntegration('search-console', true))?.credentials?.serviceAccount).toBeUndefined();
  });
});

describe('automatic discovery and reporting', () => {
  it('distinguishes a missing GA4 property from one with no matching web stream', async () => {
    const { token } = await user();
    await connect(token);
    let result = await action(token, { action: 'discover', service: 'analytics' });
    expect(result.data).toMatchObject({ streams: [], message: expect.stringContaining('No GA4 property') });
    mocks.accounts.mockResolvedValue({ data: { accountSummaries: [{ propertySummaries: [{ property: 'properties/123' }] }] } });
    mocks.streams.mockResolvedValue({ data: { dataStreams: [] } });
    result = await action(token, { action: 'discover', service: 'analytics' });
    expect(result.data).toMatchObject({ streams: [], message: expect.stringContaining('No GA4 web stream') });
  });
  it('keeps a legacy tracking-only configuration independent of reporting', async () => {
    const { token } = await user();
    await saveIntegration('analytics', null, { measurementId: 'G-FIXTURE01' }, {});
    await IntegrationModel.updateOne({ _id: 'analytics' }, { $set: { enabled: true } });
    const { analytics } = await read(token);
    expect(analytics).toMatchObject({ trackingEnabled: true, reportingEnabled: false });
    await action(token, { action: 'save-service', service: 'analytics', revision: analytics.revision, config: {}, trackingEnabled: false });
    expect((await publicIntegrations('www.example.test')).measurementId).toBe('');
  });

  it('pages through account summaries and web streams, selects a domain match, and explicitly enables tracking independently of reports', async () => {
    const { token } = await user();
    await connect(token);
    mocks.accounts.mockImplementation(({ pageToken }) => Promise.resolve({ data: pageToken
      ? { accountSummaries: [{ displayName: 'My account', propertySummaries: [{ property: 'properties/123', displayName: 'Website' }] }] }
      : { nextPageToken: 'more', accountSummaries: [{ propertySummaries: [{ property: 'properties/1' }] }] } }));
    mocks.streams.mockImplementation(({ parent, pageToken }) => Promise.resolve({ data: parent === 'properties/1'
      ? { dataStreams: [stream('1', '1', 'https://unrelated.test')] }
      : pageToken ? { dataStreams: [stream('123', '2', 'https://example.test')] } : { nextPageToken: 'next' } }));
    const found = await action(token, { action: 'discover', service: 'analytics' });
    expect(found.data.streams).toHaveLength(1);
    const { analytics } = found.data.settings;
    expect(analytics.config).toEqual({ propertyId: '123', measurementId: 'G-FIXTURE01' });
    expect(analytics.trackingEnabled).toBe(false);
    expect((await action(token, { action: 'test', service: 'analytics' })).data).toMatchObject({ hasData: false });
    expect(mocks.ga.mock.lastCall?.[0].requestBody.dimensionFilter).toEqual({ filter: { fieldName: 'hostName', inListFilter: { values: ['example.test', 'www.example.test'] } } });
    const saveTracking = { action: 'save-service', service: 'analytics', revision: analytics.revision, config: {}, trackingEnabled: true };
    await action(token, saveTracking, 400);
    await action(token, { ...saveTracking, confirmTracking: true });
    expect((await publicIntegrations('www.example.test')).measurementId).toBe('G-FIXTURE01');
    const current = await read(token);
    await action(token, { action: 'save-service', service: 'analytics', revision: current.analytics.revision, config: {}, reportingEnabled: false });
    expect((await publicIntegrations('www.example.test')).measurementId).toBe('G-FIXTURE01');
  });

  it('does not auto-select ambiguous streams or unrelated sites, and prefers an accessible Domain property', async () => {
    const { token } = await user();
    await connect(token);
    mocks.accounts.mockResolvedValue({ data: { accountSummaries: [{ propertySummaries: [{ property: 'properties/123' }] }] } });
    mocks.streams.mockResolvedValue({ data: { dataStreams: [stream('123', '1', site), stream('123', '2', site, 'G-FIXTURE02')] } });
    const available = await action(token, { action: 'discover', service: 'analytics' });
    expect(available.data.streams).toHaveLength(2);
    expect(available.data.settings.analytics.config.propertyId).toBe('');
    await action(token, { action: 'discover', service: 'analytics', selected: 'properties/123/dataStreams/2' });
    expect((await read(token)).analytics.config.measurementId).toBe('G-FIXTURE02');

    mocks.sites.mockResolvedValue({ data: { siteEntry: [
      { siteUrl: site + '/', permissionLevel: 'siteFullUser' }, { siteUrl: searchDomain, permissionLevel: 'siteOwner' },
      { siteUrl: 'sc-domain:other.test', permissionLevel: 'siteOwner' }, { siteUrl: site + '/foo/', permissionLevel: 'siteOwner' },
    ] } });
    const found = (await action(token, { action: 'discover', service: 'search-console' })).data;
    expect(found.properties).toHaveLength(2);
    expect(found.currentPermission).toBe('siteOwner');
    expect(found.settings.search.siteUrl).toBe(searchDomain);
    expect((await action(token, { action: 'preview-verification' })).data.message).toContain('already has');
    expect(mocks.getToken).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it('serves cached reports during transient failures and invalidates them when Google configuration changes', async () => {
    const { token } = await user();
    await connect(token);
    const save = { action: 'save-service', service: 'analytics', config: { propertyId: '123' }, reportingEnabled: true, revision: null };
    await action(token, save);
    const get = (query = '') => reports(req(token, undefined, site + '/api/v1/cms/insights' + query));
    expect((await (await get()).json()).reports.analytics).toBe(true);
    mocks.ga.mockRejectedValue({ response: { status: 503 } });
    expect(await (await get('?force=true')).json()).toMatchObject({ stale: true, configured: true });
    await action(token, { ...save, revision: (await read(token)).analytics.revision, config: { propertyId: '789' } });
    expect((await get()).status).toBe(502);
  });

  it('continues showing Search Console when GA4 denies reporting access', async () => {
    const { token } = await user();
    await connect(token);
    await action(token, { action: 'save-service', service: 'analytics', config: { propertyId: '123' }, reportingEnabled: true, revision: null });
    await action(token, { action: 'save-service', service: 'search-console', config: { reportingProperty: searchDomain }, reportingEnabled: true, revision: null });
    mocks.ga.mockRejectedValue({ response: { status: 403 } });
    const response = await reports(req(token, undefined, site + '/api/v1/cms/insights'));
    expect(await response.json()).toMatchObject({ warning: expect.stringContaining('Google Analytics Data'), reports: { analytics: false, searchConsole: true } });
    expect(mocks.ga).toHaveBeenCalledTimes(1);
  });
});

describe('Search Console DNS verification', () => {
  it('requests incremental permissions, binds approval to a verified-account workflow, waits for DNS, and registers only when needed', async () => {
    const { token } = await user();
    await connect(token);
    await cloudflareCredential();
    const cloudflare = cfMock(['existing TXT data', 'google-site-verification=other-owner']);
    expect((await action(token, { action: 'preview-verification' })).data.consent).toBe('verify');
    await action(token, { action: 'connect', purpose: 'register' }, 400);
    exchange([...baseScopes, googleScopes.verify], null);
    expect(outcome(await finish(await start(token, { purpose: 'verify' })))).toBe('verify');
    expect(mocks.authorize.mock.lastCall?.[0]).toMatchObject({ scope: ['openid', 'email', googleScopes.verify] });
    expect(mocks.authorize.mock.lastCall?.[0]).not.toHaveProperty('prompt');

    const { data } = await action(token, { action: 'preview-verification' });
    expect(mocks.getToken).toHaveBeenCalledWith({ requestBody: { site: { type: 'INET_DOMAIN', identifier: 'example.test' }, verificationMethod: 'DNS_TXT' } }, expect.anything());
    expect(data.preview.change).toMatchObject({ type: 'TXT', content: dnsValue, name: 'example.test' });
    const id = data.settings.search.verification.id;
    expect((await read(token)).search.verification.preview.approval).toBe(data.preview.approval);
    await action(token, { action: 'advance-verification', id }, 409);
    expect(cloudflare.writes).not.toHaveBeenCalled();
    expect((await action(token, { action: 'advance-verification', id, approval: data.preview.approval })).data.message).toContain('DNS is still updating');
    expect(cloudflare.writes).toHaveBeenCalledTimes(1);
    expect(mocks.insert).not.toHaveBeenCalled();
    mocks.txt.mockResolvedValue([[dnsValue]]);
    const pending = await action(token, { action: 'advance-verification', id });
    expect(pending.data.consent).toBe('register');
    expect(pending.data.settings.search.verification.stage).toBe('verified');
    expect(mocks.insert).toHaveBeenCalledWith({ verificationMethod: 'DNS_TXT', requestBody: { site: { type: 'INET_DOMAIN', identifier: 'example.test' } } }, expect.anything());
    expect(mocks.add).not.toHaveBeenCalled();
    exchange([...baseScopes, googleScopes.verify, googleScopes.register], null);
    expect(outcome(await finish(await start(token, { purpose: 'register' })))).toBe('register');
    mocks.add.mockImplementation(() => {
      mocks.site.mockResolvedValue({ data: { permissionLevel: 'siteOwner' } });
      return Promise.resolve({ data: '' });
    });
    expect((await action(token, { action: 'advance-verification', id })).data.settings.search).toMatchObject({ siteUrl: searchDomain, reportingEnabled: false, verification: { stage: 'connected' } });
    expect(mocks.add).toHaveBeenCalledWith({ siteUrl: searchDomain }, expect.anything());
    expect(mocks.gsc).toHaveBeenCalledTimes(1);
    expect(cloudflare.writes).toHaveBeenCalledTimes(1);
    expect(cloudflare.records.map((record) => record.content)).toContain('google-site-verification=other-owner');
  });

  it('reuses an identical manual TXT record, waits for Google’s manual verification, and keeps reporting read-only', async () => {
    const { token } = await user();
    await connect(token);
    await cloudflareCredential();
    const cloudflare = cfMock([JSON.stringify(dnsValue)]);
    mocks.txt.mockResolvedValue([[dnsValue]]);
    const { data } = await action(token, { action: 'preview-verification', token: dnsValue });
    expect(data.preview.change.action).toBe('keep');
    const id = data.settings.search.verification.id;
    expect((await action(token, { action: 'advance-verification', id, approval: data.preview.approval })).data.message).toContain('Click Verify');
    expect(cloudflare.writes).not.toHaveBeenCalled();
    expect((await readIntegration('search-console'))?.createdRecords).toContainEqual({ id: 'existing-0', zoneId: '4'.repeat(32) });
    mocks.sites.mockResolvedValue({ data: { siteEntry: [{ siteUrl: searchDomain, permissionLevel: 'siteOwner' }] } });
    expect((await action(token, { action: 'advance-verification', id })).data.settings.search.siteUrl).toBe(searchDomain);
    expect(mocks.getToken).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.add).not.toHaveBeenCalled();
    expect(mocks.authorize).toHaveBeenCalledTimes(1);
  });

  it('resumes an approved Cloudflare write after a failed response without adding another record', async () => {
    const { token } = await user();
    await connect(token);
    await cloudflareCredential();
    const cloudflare = cfMock([], true);
    const { data } = await action(token, { action: 'preview-verification', token: dnsValue });
    const id = data.settings.search.verification.id;
    await action(token, { action: 'advance-verification', id, approval: data.preview.approval }, 502);
    expect((await read(token)).search.verification.stage).toBe('approved');
    await action(token, { action: 'advance-verification', id });
    expect((await read(token)).search.verification.stage).toBe('dns-saved');
    expect(cloudflare.writes).toHaveBeenCalledTimes(1);
  });
});
