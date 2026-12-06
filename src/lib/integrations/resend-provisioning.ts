import { createHash } from 'node:crypto';
import { encryptCredential } from './credentials';
import { previewDns, providerRequest, resolveZone, type DnsRecord } from './dns';
import { IntegrationError, credential, renewIntegrationOperation, requireFields, type IntegrationRecord } from './store';

export const resendWebhookPath = '/api/v1/webhooks/resend';

type Capability = 'sending' | 'receiving';
interface ResendDomain {
  id: string;
  name: string;
  status: string;
  capabilities: Partial<Record<Capability, 'enabled' | 'disabled'>>;
  records: Array<{ name: string; type: string; value: string; priority?: number; record: string; status: string }>;
}

interface ResendWebhook {
  id: string;
  endpoint: string;
  status: 'enabled' | 'disabled';
  events: string[] | null;
  signing_secret?: string;
}

export function resendAccess(record: IntegrationRecord) {
  requireFields(record, ['sendingDomain', 'from'], ['apiKey', 'cloudflareToken']);
  return {
    apiKey: credential(record, 'apiKey'),
    cloudflareToken: credential(record, 'cloudflareToken'),
  };
}

function resend<T>(key: string, path: string, method = 'GET', body?: unknown, idempotencyKey?: string) {
  return providerRequest<T>('Resend', key, path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
  });
}

async function list<T extends { id: string }>(key: string, resource: 'domains' | 'webhooks') {
  const entries: T[] = [];
  let cursor = '';
  for (let page = 0; page < 10; page++) {
    const params = new URLSearchParams({ limit: '100' });
    if (cursor) params.set('after', cursor);
    const { data, has_more } = await resend<{ data: T[]; has_more: boolean }>(key, '/' + resource + '?' + params);
    entries.push(...data);
    if (!has_more) return entries;
    const next = data.at(-1)?.id;
    if (!next || next === cursor) break;
    cursor = next;
  }
  throw new IntegrationError('Could not read all Resend resources. Check the account and try again.');
}

async function domainZones(record: IntegrationRecord, token: string) {
  const { sendingDomain, receivingDomain, zoneId } = record.config;
  const requirements = new Map<string, Capability[]>([[sendingDomain, ['sending']]]);
  if (receivingDomain) requirements.set(receivingDomain, [...requirements.get(receivingDomain) ?? [], 'receiving']);
  return Promise.all([...requirements].map(async ([name, capabilities]) => ({
    name, capabilities, zone: await resolveZone(token, name, zoneId),
  })));
}

export async function validateResend(record: IntegrationRecord) {
  const { apiKey, cloudflareToken } = resendAccess(record);
  const [zones] = await Promise.all([
    domainZones(record, cloudflareToken),
    list<ResendDomain>(apiKey, 'domains'),
    record.config.webhookOrigin ? list<ResendWebhook>(apiKey, 'webhooks') : undefined,
  ]);
  // Read the DNS endpoint to verify the token has access to DNS for each zone.
  await previewDns(cloudflareToken, zones.map(({ name, zone }) => ({
    zone,
    records: [{ name, type: 'TXT', content: '' }],
  })));
}

export function resendDnsRecord(domain: string, record: ResendDomain['records'][number]): DnsRecord {
  const raw = record.name.toLowerCase();
  const name = raw === '@' || raw === '' ? domain
    : raw === domain || raw.endsWith('.' + domain) || raw.endsWith('.') ? raw.replace(/\.$/, '') : raw + '.' + domain;
  if (!/^[a-z0-9_.-]+$/.test(name) || (name !== domain && !name.endsWith('.' + domain))) {
    throw new IntegrationError('Resend returned a DNS record outside the requested domain.');
  }
  if (record.type === 'MX' && typeof record.priority === 'number') {
    return { name, type: 'MX', content: record.value, priority: record.priority };
  }
  if (record.type === 'TXT' || record.type === 'CNAME') return { name, type: record.type, content: record.value };
  if (record.type === 'CAA') {
    const parts = /^(\d+)\s+([a-z]+)\s+"?([^"]+)"?$/.exec(record.value);
    if (parts) return { name, type: 'CAA', content: record.value, data: { flags: Number(parts[1]), tag: parts[2], value: parts[3] } };
  }
  throw new IntegrationError('Resend returned an unsupported required DNS record. Review the domain at Resend.');
}

function recordsFor(domain: ResendDomain, capabilities: Capability[]) {
  return domain.records.filter((record) => record.record.toLowerCase() === 'receiving'
    ? capabilities.includes('receiving') : capabilities.includes('sending'));
}

export async function resendDns(record: IntegrationRecord, prepare: boolean) {
  const { apiKey, cloudflareToken } = resendAccess(record);
  const [zones, existing] = await Promise.all([
    domainZones(record, cloudflareToken),
    list<ResendDomain>(apiKey, 'domains'),
  ]);
  const domains = [];
  for (const { name, capabilities, zone } of zones) {
    const existingId = existing.find((domain) => domain.name.toLowerCase() === name)?.id;
    const needed = Object.fromEntries(capabilities.map((capability) => [capability, 'enabled']));
    let domain: ResendDomain;
    if (!existingId) {
      if (!prepare) throw new IntegrationError('A Resend domain is missing. Generate a new DNS preview.', 409);
      await renewIntegrationOperation(record);
      domain = await resend<ResendDomain>(apiKey, '/domains', 'POST', {
        name, capabilities: { sending: 'disabled', receiving: 'disabled', ...needed },
      }, 'domain-' + createHash('sha256').update(name).digest('hex'));
    } else {
      const path = '/domains/' + encodeURIComponent(existingId);
      domain = await resend<ResendDomain>(apiKey, path);
      if (capabilities.some((capability) => domain.capabilities?.[capability] !== 'enabled')) {
        if (!prepare) throw new IntegrationError('Resend domain capabilities changed. Generate a new DNS preview.', 409);
        await renewIntegrationOperation(record);
        await resend(apiKey, path, 'PATCH', { capabilities: needed });
        domain = await resend<ResendDomain>(apiKey, path);
      }
    }
    const required = recordsFor(domain, capabilities);
    if (!required.length || (capabilities.includes('receiving') && !required.some((item) => item.record.toLowerCase() === 'receiving'))
      || (capabilities.includes('sending') && !required.some((item) => item.record.toLowerCase() === 'dkim'))) {
      throw new IntegrationError('Resend has not provided all required DNS records. Check the domain and try again.');
    }
    domains.push({ domain, zone, records: required.map((item) => resendDnsRecord(name, item)), required });
  }
  return { domains, changes: await previewDns(cloudflareToken, domains), apiKey, cloudflareToken };
}

export function resendDomainsVerified(domains: Awaited<ReturnType<typeof resendDns>>['domains']) {
  return domains.every(({ required }) => required.every(({ status }) => status === 'verified'));
}

export async function requestResendVerification(record: IntegrationRecord, apiKey: string, domains: Awaited<ReturnType<typeof resendDns>>['domains']) {
  for (const { domain, required } of domains) {
    if (required.some(({ status }) => status !== 'verified')) {
      await renewIntegrationOperation(record);
      await resend(apiKey, '/domains/' + encodeURIComponent(domain.id) + '/verify', 'POST');
    }
  }
}

export async function provisionResendWebhook(record: IntegrationRecord, apiKey: string, write: boolean) {
  const { webhookOrigin } = record.config;
  if (!webhookOrigin) return record.credentials;

  const endpoint = webhookOrigin + resendWebhookPath;
  const matching = (await list<ResendWebhook>(apiKey, 'webhooks')).filter((item) => item.endpoint === endpoint);
  if (matching.length > 1) throw new IntegrationError('Multiple Resend webhooks use this endpoint. Keep one in Resend, then retry.');
  const existing = matching[0];
  let secret: string | undefined;
  if (!existing && write) {
    await renewIntegrationOperation(record);
    const created = await resend<ResendWebhook>(apiKey, '/webhooks', 'POST', {
      endpoint, events: ['email.opened'],
    }, 'webhook-' + createHash('sha256').update(endpoint).digest('hex'));
    secret = created.signing_secret;
  } else if (existing) {
    const path = '/webhooks/' + encodeURIComponent(existing.id);
    if (existing.status !== 'enabled' || !existing.events?.includes('email.opened')) {
      if (!write) throw new IntegrationError('Enable the email.opened webhook in Resend or run provisioning again.');
      await renewIntegrationOperation(record);
      await resend(apiKey, path, 'PATCH', {
        status: 'enabled', events: [...new Set([...existing.events ?? [], 'email.opened'])],
      });
    }
    secret = (await resend<ResendWebhook>(apiKey, path)).signing_secret;
  }
  if (!secret || !/^whsec_[A-Za-z0-9+/=_-]{12,}$/.test(secret)) {
    throw new IntegrationError('Resend did not provide a webhook signing secret. Run provisioning or check the webhook in Resend.');
  }
  const previous = credential(record, 'webhookSecret');
  if (previous === secret) return record.credentials;
  return { ...record.credentials, webhookSecret: encryptCredential(record._id, 'webhookSecret', secret) };
}
