import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { Webhook } from 'svix';
import { GET, POST } from '@/app/api/v1/cms/integrations/route';
import { POST as googleSettings } from '@/app/api/v1/cms/integrations/google/route';
import { GET as insights } from '@/app/api/v1/cms/insights/route';
import { POST as resendWebhook } from '@/app/api/v1/webhooks/resend/route';
import RootLayout from '@/app/layout';
import { signToken } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db/mongodb';
import { SettingModel, SubscriberModel, UserModel } from '@/lib/db/models';
import { sendEmailWithResend } from '@/lib/email/resend';
import { migrateLegacyIntegrations } from '@/lib/integrations/migration';
import { credential, IntegrationModel, readIntegration, saveIntegration } from '@/lib/integrations/store';
import type { IntegrationKind } from '@/lib/integrations/fields';

const google = vi.hoisted(() => ({
  report: vi.fn<(params: { property: string }) => Promise<{ data: { rows: [] } }>>().mockResolvedValue({ data: { rows: [] } }),
  site: vi.fn(async () => ({ data: { permissionLevel: 'siteFullUser' } })),
  search: vi.fn<(params: { siteUrl: string }) => Promise<{ data: { rows: [] } }>>().mockResolvedValue({ data: { rows: [] } }),
}));
vi.mock('googleapis', () => ({
  google: {
    auth: { JWT: class {} },
    analyticsdata: () => ({ properties: { runReport: google.report } }),
    searchconsole: () => ({ sites: { get: google.site }, searchanalytics: { query: google.search } }),
  },
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'example.test', 'x-nonce': 'test-nonce' }) }));

const endpoint = 'http://localhost/api/v1/cms/integrations';
const zone = '1'.repeat(32);
const sendingZone = '2'.repeat(32);
const rotationToken = 'mock-rotated-cloudflare';
const webhookSecret = 'whsec_' + Buffer.from('mock-signing-secret-for-integration-test').toString('base64');
const resendValues = {
  sendingDomain: 'example.test', receivingDomain: 'inbound.example.test',
  from: 'Insider <hi@example.test>', webhookOrigin: 'https://example.test',
};
const resendCredentials = { apiKey: 'mock-resend-credential', cloudflareToken: 'mock-cloudflare-credential' };
const accountKey = JSON.stringify({
  client_email: 'reader@example.test',
  private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
});

async function user(role: 'admin' | 'editor', claim = role) {
  const created = await UserModel.create({ username: role, role, status: 'active', password_hash: 'fixture' });
  return signToken({ userId: created._id.toString(), username: created.username, role: claim });
}

function request(token = '', body?: object, url = endpoint) {
  return new Request(url, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function act(token: string, kind: IntegrationKind, revision: string | null, action: string, details = {}, status = 200) {
  const response = await POST(request(token, { kind, revision, action, ...details }));
  const json = await response.json();
  expect(response.status, JSON.stringify(json)).toBe(status);
  return json.data;
}

interface MockRecord { id: string; name: string; type: string; content: string; priority?: number }
interface MockDomain {
  id: string;
  name: string;
  capabilities: { sending?: string; receiving?: string };
  records: { name: string; type: string; value: string; status: string; record: string; priority?: number }[];
}

function providers() {
  const state = {
    dns: [] as MockRecord[],
    domains: [] as MockDomain[],
    webhook: false,
    webhookRequests: 0,
    writes: 0,
    attempts: 0,
    failAddAt: 0,
    lookups: [] as string[],
    sends: [] as Array<{ body: unknown; auth: string | null }>,
    denyCloudflare: false,
  };
  const fetcher = vi.fn(async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(input);
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    const method = init.method ?? 'GET';
    const auth = new Headers(init.headers).get('authorization');
    const cf = (result: unknown) => Response.json({ success: true, result });
    if (url.host === 'api.cloudflare.com') {
      if (state.denyCloudflare || ![resendCredentials.cloudflareToken, rotationToken].some((token) => auth === 'Bearer ' + token)) {
        return Response.json({}, { status: 403 });
      }
      if (url.pathname.endsWith('/user/tokens/verify')) return cf({ status: 'active' });
      if (url.pathname === '/client/v4/zones') {
        const name = url.searchParams.get('name') ?? '';
        state.lookups.push(name);
        return cf([
          { id: zone, name: 'example.test', status: 'active' }, { id: sendingZone, name: 'send.other.test', status: 'active' },
        ].filter((entry) => !name || entry.name === name));
      }
      if (url.pathname === '/client/v4/zones/' + zone || url.pathname === '/client/v4/zones/' + sendingZone) {
        return cf(url.pathname.endsWith(zone) ? { id: zone, name: 'example.test', status: 'active' }
          : { id: sendingZone, name: 'send.other.test', status: 'active' });
      }
      if (url.pathname === '/client/v4/zones/' + zone + '/dns_records' || url.pathname === '/client/v4/zones/' + sendingZone + '/dns_records') {
        if (method === 'GET') return cf(state.dns.filter((row) => row.name === url.searchParams.get('name.exact')));
        state.attempts++;
        if (state.failAddAt === state.attempts) return Response.json({}, { status: 500 });
        const record = { ...body, id: 'dns' + ++state.writes };
        state.dns.push(record);
        return cf(record);
      }
    }
    if (url.host === 'api.resend.com') {
      if (auth !== 'Bearer ' + resendCredentials.apiKey && auth !== 'Bearer mock-rotated-key') return Response.json({}, { status: 403 });
      if (url.pathname.startsWith('/webhooks')) state.webhookRequests++;
      if (url.pathname === '/domains') {
        if (method === 'GET') return Response.json({ data: state.domains, has_more: false });
        const domain: MockDomain = {
          id: 'domain-' + body.name, name: body.name, capabilities: body.capabilities,
          records: [
            ...(body.capabilities.sending === 'enabled'
              ? [{ record: 'DKIM', name: 'resend._domainkey', type: 'TXT', value: 'p=publicmockkey', status: 'pending' }] : []),
            ...(body.capabilities.receiving === 'enabled'
              ? [{ record: 'Receiving', name: '@', type: 'MX', value: 'inbound-smtp.example.test', status: 'pending', priority: 10 }] : []),
          ],
        };
        state.domains.push(domain);
        return Response.json(domain);
      }
      for (const domain of state.domains) {
        if (url.pathname === '/domains/' + domain.id) return Response.json(domain);
        if (url.pathname === '/domains/' + domain.id + '/verify') {
          for (const record of domain.records) record.status = 'verified';
          return Response.json({ id: domain.id });
        }
      }
      if (url.pathname === '/webhooks') {
        const hook = { id: 'webhook-1', endpoint: 'https://example.test/api/v1/webhooks/resend', events: ['email.opened'], status: 'enabled' };
        if (method === 'GET') return Response.json({ data: state.webhook ? [hook] : [], has_more: false });
        state.webhook = true;
        return Response.json({ ...hook, signing_secret: webhookSecret });
      }
      if (url.pathname === '/webhooks/webhook-1') return Response.json({ signing_secret: webhookSecret });
      if (url.pathname === '/emails') {
        state.sends.push({ body, auth });
        return Response.json({ id: 'sent-email' });
      }
    }
    throw new Error('Unexpected provider request: ' + url.pathname);
  });
  vi.stubGlobal('fetch', fetcher);
  return state;
}

beforeEach(async () => {
  vi.stubEnv('CLOUDFLARE_API_TOKEN', '');
  vi.stubEnv('CLOUDFLARE_ZONE_ID', '');
  vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_JSON', '');
  vi.stubEnv('INTEGRATIONS_MASTER_KEY', '2a'.repeat(32));
  google.report.mockClear();
  google.search.mockClear();
  await connectToDatabase();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('runtime integrations', () => {
  it('explains a missing encryption key and saves after the key is configured', async () => {
    vi.stubEnv('INTEGRATIONS_MASTER_KEY', '');
    const admin = await user('admin');
    const body = { kind: 'resend', action: 'save', revision: null, config: resendValues, credentials: resendCredentials };
    const failed = await POST(request(admin, body));
    expect(failed.status).toBe(503);
    expect((await failed.json()).message).toContain('INTEGRATIONS_MASTER_KEY');
    expect(await readIntegration('resend')).toBeNull();

    vi.stubEnv('INTEGRATIONS_MASTER_KEY', '2a'.repeat(32));
    const saved = await POST(request(admin, body));
    expect(saved.status).toBe(200);
    expect((await saved.json()).data.integration.credentials.apiKey).toBe(true);
  });

  it('starts disabled and rejects missing sessions, editors and stale administrator claims', async () => {
    expect((await GET(request())).status).toBe(401);
    const editor = await user('editor', 'admin');
    expect((await GET(request(editor))).status).toBe(403);
    expect((await POST(request(editor, { kind: 'resend' }))).status).toBe(403);
    const admin = await user('admin');
    const result = await (await GET(request(admin))).json();
    expect(result.data).toHaveLength(4);
    expect(result.data.every(({ revision, enabled }: { revision: string; enabled: boolean }) => !revision && !enabled)).toBe(true);
    await expect(sendEmailWithResend({ to: 'hi@example.test', subject: 'Test', html: 'Test', text: 'Test' })).rejects.toThrow('not configured');
  });

  it('encrypts saved credentials, keeps blank replacements, and rejects invalid and stale activation', async () => {
    const admin = await user('admin');
    const { integration } = await act(admin, 'resend', null, 'save', { config: resendValues, credentials: resendCredentials });
    expect(integration.credentials.apiKey).toBe(true);
    expect(JSON.stringify(integration)).not.toContain(resendCredentials.apiKey);
    const stored = await readIntegration('resend', true);
    expect(stored?.credentials?.apiKey).toMatch(/^v1\./);
    expect(credential(stored!, 'apiKey')).toBe(resendCredentials.apiKey);
    const view = await act(admin, 'resend', integration.revision, 'save', {
      config: { siteName: 'New Site' }, credentials: { apiKey: '' },
    });
    expect((await readIntegration('resend', true))?.credentials?.apiKey).toBe(stored?.credentials?.apiKey);
    await act(admin, 'resend', integration.revision, 'enable', {}, 409);
    await act(admin, 'analytics', null, 'save', { config: { measurementId: "G-';alert(1)" } }, 400);
    await act(admin, 'analytics', null, 'save', { config: {} });
    await act(admin, 'analytics', (await readIntegration('analytics'))!.revision, 'enable', {}, 400);
    providers();
    await act(admin, 'resend', view.integration.revision, 'save', { credentials: { apiKey: 'invalid-key' } });
    const changed = (await readIntegration('resend'))!;
    await act(admin, 'resend', changed.revision, 'validate', {}, 400);
    expect((await readIntegration('resend'))?.lastError).toContain('denied access');
  });

  it('discovers parent zones, detects MX conflicts and resumes safe provisioning after a partial failure', async () => {
    const admin = await user('admin');
    const mock = providers();
    const { integration } = await act(admin, 'resend', null, 'save', { config: resendValues, credentials: resendCredentials });
    const rev = integration.revision;
    await act(admin, 'resend', rev, 'validate');
    expect(mock.lookups).toContain('example.test');
    mock.dns.push({ id: 'existing', name: 'inbound.example.test', type: 'MX', content: 'legacy.example.test', priority: 10 });
    const first = await act(admin, 'resend', rev, 'preview');
    expect(first.preview.changes).toEqual(expect.arrayContaining([expect.objectContaining({ action: 'conflict', type: 'MX' })]));
    await act(admin, 'resend', rev, 'provision', { approval: first.preview.approval }, 400);
    expect(mock.writes).toBe(0);
    expect(mock.domains).toHaveLength(2);

    mock.dns.length = 0;
    await act(admin, 'resend', rev, 'provision', { approval: first.preview.approval }, 409);
    const second = await act(admin, 'resend', rev, 'preview');
    mock.failAddAt = 2;
    await act(admin, 'resend', rev, 'provision', { approval: second.preview.approval }, 502);
    expect(mock.writes).toBe(1);
    const retry = await act(admin, 'resend', rev, 'preview');
    expect(retry.preview.changes.map((item: { action: string }) => item.action).sort()).toEqual(['add', 'keep']);
    await act(admin, 'resend', rev, 'provision', { approval: retry.preview.approval });
    expect(mock.writes).toBe(2);
    expect(mock.domains).toHaveLength(2);
    expect((await readIntegration('resend'))?.createdRecords).toHaveLength(2);

    await act(admin, 'resend', rev, 'check');
    const enabled = await act(admin, 'resend', rev, 'enable');
    await expect(sendEmailWithResend({ to: 'hi@example.test', subject: 'Test', html: 'Test', text: 'Test' })).resolves.toEqual({ id: 'sent-email' });
    expect(mock.sends[0].body).toMatchObject({ from: resendValues.from });
    const repeat = await act(admin, 'resend', enabled.integration.revision, 'preview');
    await act(admin, 'resend', enabled.integration.revision, 'provision', { approval: repeat.preview.approval });
    expect(mock.writes).toBe(2);
    expect(mock.webhook).toBe(true);
    const rotated = await act(admin, 'resend', enabled.integration.revision, 'save', { credentials: { apiKey: 'mock-rotated-key' } });
    await act(admin, 'resend', rotated.integration.revision, 'validate');
    await act(admin, 'resend', rotated.integration.revision, 'check');
    const reenabled = await act(admin, 'resend', rotated.integration.revision, 'enable');
    await sendEmailWithResend({ to: 'hi@example.test', subject: 'Test', html: 'Test', text: 'Test' });
    expect(mock.sends[1].auth).toBe('Bearer mock-rotated-key');
    await act(admin, 'resend', reenabled.integration.revision, 'disable');
    await expect(sendEmailWithResend({ to: 'hi@example.test', subject: 'Test', html: 'Test', text: 'Test' })).rejects.toThrow('not configured');
  });

  it.each([
    { name: 'sending only', receiving: false, tracking: false },
    { name: 'sending and receiving without a webhook', receiving: true, tracking: false },
    { name: 'sending with a webhook and no receiving domain', receiving: false, tracking: true },
  ])('enables Resend for $name', async ({ receiving, tracking }) => {
    const admin = await user('admin');
    const mock = providers();
    const { integration } = await act(admin, 'resend', null, 'save', {
      config: {
        sendingDomain: resendValues.sendingDomain,
        from: resendValues.from,
        receivingDomain: receiving ? resendValues.receivingDomain : '',
        webhookOrigin: tracking ? resendValues.webhookOrigin : '',
      },
      credentials: resendCredentials,
    });
    const revision = integration.revision;
    await act(admin, 'resend', revision, 'validate');
    const { preview } = await act(admin, 'resend', revision, 'preview');
    expect(preview.changes.some((record: MockRecord) => record.name === resendValues.receivingDomain && record.type === 'MX')).toBe(receiving);
    await act(admin, 'resend', revision, 'provision', { approval: preview.approval });
    await act(admin, 'resend', revision, 'check');
    const enabled = await act(admin, 'resend', revision, 'enable');
    expect(enabled.integration.enabled).toBe(true);
    expect(mock.domains.some(({ capabilities }) => capabilities.receiving === 'enabled')).toBe(receiving);
    expect(mock.webhookRequests > 0).toBe(tracking);
    expect(enabled.integration.credentials.webhookSecret).toBe(tracking);
    await expect(sendEmailWithResend({ to: 'hi@example.test', subject: 'Test', html: 'Test', text: 'Test' })).resolves.toEqual({ id: 'sent-email' });
  });

  it('verifies signed open events, ignores duplicates and stops processing when the webhook origin is removed', async () => {
    await migrateLegacyIntegrations({
      RESEND_API: resendCredentials.apiKey, RESEND_WEBHOOK_SECRET: webhookSecret, INSIDER_TOKEN_SECRET: 'legacy-fixture',
    }, true);
    const subscriber = await SubscriberModel.create({ email: 'hi@example.test', last_email_id: 'new-email' });
    const hook = new Webhook(webhookSecret);
    function event(emailId: string, date: Date, valid = true) {
      const body = JSON.stringify({ type: 'email.opened', created_at: date, data: { email_id: emailId, to: [subscriber.email] } });
      return new Request('https://example.test/api/v1/webhooks/resend', {
        method: 'POST', body,
        headers: {
          'svix-id': 'event-1', 'svix-timestamp': String(Math.floor(date.getTime() / 1000)),
          'svix-signature': valid ? hook.sign('event-1', date, body) : 'v1,invalid',
        },
      });
    }
    const date = new Date();
    expect((await resendWebhook(event('new-email', date, false))).status).toBe(400);
    expect((await resendWebhook(event('old-email', date))).status).toBe(200);
    expect((await SubscriberModel.findById(subscriber._id))?.email_status).toBe('sent');
    expect((await resendWebhook(event('new-email', date))).status).toBe(200);
    expect((await resendWebhook(event('new-email', new Date(date.getTime() + 5000)))).status).toBe(200);
    expect((await SubscriberModel.findById(subscriber._id))?.opened_at).toEqual(date);

    const integration = (await readIntegration('resend'))!;
    await IntegrationModel.updateOne({ _id: integration._id }, { $set: { 'config.webhookOrigin': '' } });
    await SubscriberModel.updateOne({ _id: subscriber._id }, { $set: { email_status: 'sent' } });
    expect((await resendWebhook(event('new-email', date))).status).toBe(200);
    expect((await SubscriberModel.findById(subscriber._id))?.email_status).toBe('sent');
  });

  it('publishes the verification token in the HTML head and refreshes tags after enable or disable', async () => {
    const admin = await user('admin');
    const html = async () => renderToStaticMarkup(await RootLayout({ children: <main>Public website</main> }));
    expect(await html()).not.toContain('google-site-verification');
    const search = await act(admin, 'search-console', null, 'save', {
      config: { propertyType: 'url-prefix', property: 'https://example.test/', token: 'fixture-verification' },
    });
    const analytics = await act(admin, 'analytics', null, 'save', { config: { measurementId: 'G-ABCDEFG1' } });
    const enabled = await act(admin, 'search-console', search.integration.revision, 'enable');
    const tracking = await act(admin, 'analytics', analytics.integration.revision, 'enable');
    const rendered = await html();
    expect(rendered.split('</head>')[0]).toContain('<meta name="google-site-verification" content="fixture-verification"');
    expect(rendered.match(/data-measurement-id="G-ABCDEFG1"/g)).toHaveLength(1);
    expect(rendered).toContain('nonce="test-nonce"');
    await act(admin, 'search-console', enabled.integration.revision, 'disable');
    await act(admin, 'analytics', tracking.integration.revision, 'disable');
    const disabled = await html();
    expect(disabled).not.toContain('google-site-verification');
    expect(disabled).not.toContain('data-measurement-id');
  });

  it('queues one GA4 page view on initial load and each public route change, honoring privacy signals', () => {
    const script = readFileSync('public/google-analytics.js', 'utf8');
    const browser = (privacy = {}) => {
      const navigator = { globalPrivacyControl: false, doNotTrack: '0', ...privacy };
      const window = {
        location: new URL('https://example.test/?email=fixture@example.test#private-fragment'),
        siteAnalyticsPageView: () => {},
      };
      Object.defineProperty(window, 'siteAnalyticsPageView', { value: undefined, writable: true });
      const append = vi.fn();
      const document = {
        currentScript: { dataset: { measurementId: 'G-ABCDEFG1' }, nonce: 'test-nonce' },
        scripts: [], head: { append }, createElement: () => ({}),
      };
      const context = { window, document, navigator };
      runInNewContext(script, context);
      const events = () => ((window as typeof window & { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? [])
        .map((entry) => Array.from(entry)).filter(([command, event]) => command === 'event' && event === 'page_view');
      return { context, append, events, window, navigator };
    };
    const { window, append, context, events, navigator } = browser();
    window.siteAnalyticsPageView();
    runInNewContext(script, context);
    expect(append).toHaveBeenCalledTimes(1);
    expect(events()).toEqual([['event', 'page_view', { page_location: 'https://example.test/', page_referrer: '', page_title: '/', send_to: 'G-ABCDEFG1' }]]);
    window.location.pathname = '/latest';
    window.siteAnalyticsPageView();
    window.siteAnalyticsPageView();
    window.location.pathname = '/admin';
    window.siteAnalyticsPageView();
    navigator.globalPrivacyControl = true;
    window.location.pathname = '/about';
    window.siteAnalyticsPageView();
    expect(events().map(([, , params]) => params)).toMatchObject([{ page_title: '/' }, { page_title: '/latest' }]);
    const optedOut = browser({ doNotTrack: '1' });
    expect(optedOut.append).not.toHaveBeenCalled();
    expect(optedOut.events()).toEqual([]);
  });

  it('adds the Google TXT record alongside unrelated records only after confirmation', async () => {
    const admin = await user('admin');
    const mock = providers();
    mock.dns.push({ id: 'existing', name: 'example.test', type: 'TXT', content: '"v=spf1 -all"' });
    const { integration } = await act(admin, 'search-console', null, 'save', {
      config: { propertyType: 'domain', property: 'example.test', token: 'google-site-verification=fixture' },
      credentials: { cloudflareToken: resendCredentials.cloudflareToken },
    });
    await act(admin, 'search-console', integration.revision, 'validate');
    await act(admin, 'search-console', integration.revision, 'enable', {}, 400);
    const preview = await act(admin, 'search-console', integration.revision, 'preview');
    expect(mock.writes).toBe(0);
    await act(admin, 'search-console', integration.revision, 'provision', { approval: preview.preview.approval });
    expect(mock.dns).toHaveLength(2);
    expect(mock.dns[1].content).toContain('google-site-verification=fixture');
    await act(admin, 'search-console', integration.revision, 'enable');
  });

  it('reuses shared Cloudflare across different zones and invalidates an approval after rotation', async () => {
    const admin = await user('admin');
    const mock = providers();
    const { integration: cloudflare } = await act(admin, 'cloudflare', null, 'save', {
      credentials: { apiToken: resendCredentials.cloudflareToken },
    });
    await act(admin, 'cloudflare', cloudflare.revision, 'validate');
    const { integration: resend } = await act(admin, 'resend', null, 'save', {
      config: { sendingDomain: 'send.other.test', from: 'Insider <hi@send.other.test>' }, credentials: { apiKey: resendCredentials.apiKey },
    });
    await act(admin, 'resend', resend.revision, 'validate');
    const planned = await act(admin, 'resend', resend.revision, 'preview');
    expect(planned.preview.changes.every(({ zoneId }: { zoneId: string }) => zoneId === sendingZone)).toBe(true);
    const googleAction = async (body: object, status = 200) => {
      const response = await googleSettings(request(admin, body));
      const json = await response.json();
      expect(response.status, JSON.stringify(json)).toBe(status);
      return json.data;
    };
    const { settings: { search } } = await googleAction({
      action: 'save-service', service: 'search-console', revision: null, verificationEnabled: true,
      config: { propertyType: 'domain', property: 'example.test', method: 'dns', dnsType: 'CNAME',
        dnsName: 'proof', token: 'gv-fixture.dv.googlehosted.com' },
    });
    const verification = { revision: search.revision };
    const { dnsPreview } = await googleAction({ action: 'preview-record', ...verification });
    expect(dnsPreview.changes[0]).toMatchObject({ zoneId: zone, type: 'CNAME', action: 'add' });
    expect(mock.writes).toBe(0);
    await googleAction({ action: 'apply-record', ...verification }, 400);
    const rotated = await act(admin, 'cloudflare', cloudflare.revision, 'save', { credentials: { apiToken: rotationToken } });
    expect(rotated.integration.connected).toBe(false);
    await googleAction({ action: 'apply-record', ...verification, approval: dnsPreview.approval }, 409);
    await act(admin, 'resend', resend.revision, 'provision', { approval: planned.preview.approval }, 409);
    expect(mock.writes).toBe(0);
    const fresh = await googleAction({ action: 'preview-record', ...verification });
    await googleAction({ action: 'apply-record', ...verification, approval: fresh.dnsPreview.approval });
    const repeated = await googleAction({ action: 'preview-record', ...verification });
    expect(repeated.dnsPreview.changes[0].action).toBe('keep');
    await googleAction({ action: 'apply-record', ...verification, approval: repeated.dnsPreview.approval });
    expect(mock.writes).toBe(1);
    mock.denyCloudflare = true;
    await act(admin, 'cloudflare', rotated.integration.revision, 'validate', {}, 400);
    const views = (await (await GET(request(admin))).json()).data;
    const view = views.find(({ kind }: { kind: string }) => kind === 'cloudflare');
    expect(view.lastError).toContain('Zone Read and DNS Edit');
    expect(JSON.stringify(views)).not.toContain(rotationToken);
    expect((await readIntegration('cloudflare', true))?.credentials?.apiToken).toMatch(/^v1\./);
  });

  it('keeps different legacy tokens until explicit selection and consolidates identical tokens', async () => {
    const admin = await user('admin');
    providers();
    await saveIntegration('resend', null, {}, { cloudflareToken: resendCredentials.cloudflareToken });
    const search = await saveIntegration('search-console', null, {}, { cloudflareToken: rotationToken });
    const status = async () => (await (await GET(request(admin))).json()).data.find(({ kind }: { kind: string }) => kind === 'cloudflare');
    expect(await status()).toMatchObject({ configured: false, conflict: ['resend', 'search-console'] });
    expect(await readIntegration('cloudflare')).toBeNull();
    expect(credential((await readIntegration('search-console', true))!, 'cloudflareToken')).toBe(rotationToken);
    await saveIntegration('search-console', search!.revision, {}, { cloudflareToken: resendCredentials.cloudflareToken });
    const consolidated = await status();
    expect(consolidated).toMatchObject({ configured: true, connected: false, conflict: [] });
    expect(credential((await readIntegration('cloudflare', true))!, 'apiToken')).toBe(resendCredentials.cloudflareToken);
    await act(admin, 'cloudflare', consolidated.revision, 'validate');
    expect((await readIntegration('resend', true))?.credentials?.cloudflareToken).toBeUndefined();
    expect((await readIntegration('search-console', true))?.credentials?.cloudflareToken).toBeUndefined();
  });

  it('prepares Resend records for manual DNS without the shared Cloudflare token', async () => {
    const admin = await user('admin');
    const mock = providers();
    const { integration } = await act(admin, 'resend', null, 'save', {
      config: { ...resendValues, webhookOrigin: '', dnsMode: 'manual' }, credentials: { apiKey: resendCredentials.apiKey },
    });
    await act(admin, 'resend', integration.revision, 'validate');
    const { preview } = await act(admin, 'resend', integration.revision, 'preview');
    expect(preview.manual).toBe(true);
    expect(preview.changes.length).toBeGreaterThan(0);
    await act(admin, 'resend', integration.revision, 'provision', { approval: preview.approval });
    expect(mock.lookups).toEqual([]);
    expect(mock.writes).toBe(0);
  });

  it('keys Google reporting caches to configuration revisions and reports with GA4 independently', async () => {
    const admin = await user('admin');
    const read = async () => (await insights(request(admin, undefined, 'http://localhost/api/v1/cms/insights'))).json();
    const { integration } = await act(admin, 'analytics', null, 'save', {
      config: { propertyId: '123' }, credentials: { serviceAccount: accountKey },
    });
    const first = await act(admin, 'analytics', integration.revision, 'enable');
    google.report.mockClear();
    expect(await read()).toMatchObject({ configured: true, reports: { analytics: true, searchConsole: false } });
    expect(await read()).toHaveProperty('cachedAt');
    expect(google.report).toHaveBeenCalledTimes(1);

    const saved = await act(admin, 'analytics', first.integration.revision, 'save', { config: { propertyId: '456' } });
    expect(await read()).toMatchObject({ configured: false });
    await act(admin, 'analytics', saved.integration.revision, 'enable');
    await read();
    expect(google.report.mock.lastCall?.[0].property).toBe('properties/456');
  });

  it('previews an idempotent legacy import and preserves separate Search Console property and meta tag', async () => {
    await SettingModel.create({ canonicalUrl: 'https://example.test', googleSiteVerification: 'site-tag', googleAnalyticsId: 'G-ABCDEF123' });
    const env = {
      RESEND_API: resendCredentials.apiKey, INSIDER_TOKEN_SECRET: 'legacy-fixture',
      GOOGLE_SERVICE_ACCOUNT_JSON: accountKey, GA4_PROPERTY_ID: '123', GSC_SITE_URL: 'sc-domain:example.test',
    };
    const preview = await migrateLegacyIntegrations(env, false);
    expect(preview).toHaveLength(3);
    expect(preview.every((item) => item.status === 'ready')).toBe(true);
    expect(await readIntegration('resend')).toBeNull();
    expect((await migrateLegacyIntegrations(env, true)).every((item) => item.status === 'imported')).toBe(true);
    expect((await migrateLegacyIntegrations({ ...env, GA4_PROPERTY_ID: '456' }, true)).every((item) => item.status === 'existing')).toBe(true);
    expect((await readIntegration('analytics'))?.config.propertyId).toBe('123');
    expect((await readIntegration('resend'))?.config.webhookOrigin).toBe('');
    expect((await readIntegration('search-console'))?.config).toMatchObject({
      property: 'https://example.test/', method: 'meta', reportingProperty: 'sc-domain:example.test', token: 'site-tag',
    });
    const admin = await user('admin');
    const reporting = await (await insights(request(admin, undefined, 'http://localhost/api/v1/cms/insights'))).json();
    expect(reporting).toMatchObject({ configured: true, reports: { analytics: true, searchConsole: true } });
    expect(google.search.mock.calls).toHaveLength(4);
    expect(google.search.mock.calls.every(([call]) => call.siteUrl === 'sc-domain:example.test')).toBe(true);
  });
});
