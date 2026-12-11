import { createHash } from 'node:crypto';
import { IntegrationError, addCreatedRecord, renewIntegrationOperation, type IntegrationRecord } from './store';

export interface DnsRecord {
  name: string;
  type: 'MX' | 'TXT' | 'CNAME' | 'CAA';
  content: string;
  priority?: number;
  data?: { flags: number; tag: string; value: string };
}
interface ExistingRecord {
  id: string;
  name: string;
  type: string;
  content: string;
  priority?: number;
  proxied?: boolean;
  comment?: string;
  data?: DnsRecord['data'];
}
export interface Zone { id: string; name: string; status: string; name_servers?: string[] }
export interface DnsChange extends DnsRecord {
  zoneId: string;
  action: 'add' | 'keep' | 'conflict';
}

export async function providerRequest<T>(provider: 'Cloudflare' | 'Resend', token: string, path: string, init: RequestInit = {}) {
  const base = provider === 'Cloudflare' ? 'https://api.cloudflare.com/client/v4' : 'https://api.resend.com';
  let response: Response;
  try {
    response = await fetch(base + path, {
      ...init,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...init.headers },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new IntegrationError(provider + ' could not be reached. Try the action again.', 502);
  }
  if (!response.ok) {
    if (provider === 'Cloudflare' && response.status === 401) {
      throw new IntegrationError('Cloudflare authentication failed. Replace the API token in Integrations.');
    }
    if (response.status === 401 || response.status === 403) {
      if (provider === 'Cloudflare') throw new IntegrationError('Cloudflare denied access. Give the token Zone Read and DNS Edit permissions for this zone.');
      throw new IntegrationError(provider + ' denied access. Check the credential and its permissions.');
    }
    if (response.status === 429) throw new IntegrationError(provider + ' rate limit reached. Try again shortly.', 429);
    throw new IntegrationError(provider + ' rejected the request. Check the provider dashboard and retry.', 502);
  }
  return response.json().catch(() => {
    throw new IntegrationError(provider + ' returned an invalid response. Try again.', 502);
  }) as Promise<T>;
}

async function cloudflare<T>(token: string, path: string, init?: RequestInit) {
  const payload = await providerRequest<{ success: boolean; result: T; result_info?: { total_pages?: number } }>('Cloudflare', token, path, init);
  if (!payload.success) throw new IntegrationError('Cloudflare rejected the request. Check zone permissions and the DNS record.');
  return payload;
}

const host = (value: string) => value.toLowerCase().replace(/\.$/, '');
const belongsTo = (name: string, parent: string) => name === parent || name.endsWith('.' + parent);

export async function resolveZone(token: string, domain: string, zoneId?: string) {
  if (zoneId) {
    const { result } = await cloudflare<Zone>(token, '/zones/' + encodeURIComponent(zoneId));
    if (result.status === 'active' && belongsTo(domain, host(result.name))) return result;
    throw new IntegrationError('The Cloudflare Zone ID must identify an active zone covering ' + domain + '.');
  }
  const labels = domain.split('.');
  for (let index = 0; index < labels.length - 1; index++) {
    const name = labels.slice(index).join('.');
    const { result } = await cloudflare<Zone[]>(token, '/zones?' + new URLSearchParams({ name, status: 'active' }));
    const zones = result.filter((zone) => host(zone.name) === name && zone.status === 'active');
    if (zones.length === 1) return zones[0];
    if (zones.length > 1) break;
  }
  throw new IntegrationError('Could not choose an active Cloudflare zone for ' + domain + '. Check Zone Read access or select a zone manually.');
}

export async function listCloudflareZones(token: string) {
  const zones: Zone[] = [];
  for (let page = 1; page <= 10; page++) {
    const { result, result_info } = await cloudflare<Zone[]>(token, '/zones?' + new URLSearchParams({
      status: 'active', page: String(page), per_page: '50',
    }));
    zones.push(...result.filter((zone) => zone.status === 'active'));
    if (page >= (result_info?.total_pages ?? (result.length < 50 ? page : page + 1))) return zones;
  }
  throw new IntegrationError('Too many accessible Cloudflare zones. Scope the token to the zones this website uses.');
}

export async function testCloudflareToken(token: string) {
  const { result } = await cloudflare<{ status: string }>(token, '/user/tokens/verify');
  if (result?.status !== 'active') throw new IntegrationError('The Cloudflare API token is inactive. Replace it in Cloudflare settings.');
}

async function recordsAt(token: string, zoneId: string, name: string) {
  const records: ExistingRecord[] = [];
  for (let page = 1; page <= 10; page++) {
    const params = new URLSearchParams({ 'name.exact': name, per_page: '100', page: String(page) });
    const response = await cloudflare<ExistingRecord[]>(token, '/zones/' + encodeURIComponent(zoneId) + '/dns_records?' + params);
    records.push(...response.result.filter((record) => host(record.name) === name));
    if (page >= (response.result_info?.total_pages ?? (response.result.length < 100 ? page : page + 1))) return records;
  }
  throw new IntegrationError('Too many matching Cloudflare DNS records to compare safely.');
}

function textContent(value: string) {
  const text = value.trim();
  const chunks = text.match(/"(?:[^"\\]|\\.)*"/g);
  if (!chunks || chunks.join('').replace(/\s/g, '') !== text.replace(/\s/g, '')) return text;
  return chunks.map((chunk) => {
    try { return JSON.parse(chunk) as string; } catch { return chunk.slice(1, -1); }
  }).join('');
}
const normalizedContent = (type: string, value: string) => type === 'TXT' ? textContent(value) : host(value);

function matches(required: DnsRecord, current: ExistingRecord) {
  if (required.type !== current.type) return false;
  if (required.type === 'CAA') {
    return required.data?.flags === current.data?.flags && required.data?.tag === current.data?.tag
      && required.data?.value === current.data?.value;
  }
  return normalizedContent(required.type, required.content) === normalizedContent(current.type, current.content)
    && (required.type !== 'MX' || required.priority === current.priority)
    && (required.type !== 'CNAME' || current.proxied !== true);
}

function conflicts(required: DnsRecord, current: ExistingRecord) {
  if (matches(required, current)) return false;
  if (required.type === 'CNAME' || current.type === 'CNAME') return true;
  if (required.type === 'MX') return current.type === 'MX';
  if (required.type !== 'TXT' || current.type !== 'TXT') return false;
  if (/(^|\.)_domainkey(\.|$)/i.test(required.name)) return true;
  return /^v=spf1(?:\s|$)/i.test(textContent(required.content)) && /^v=spf1(?:\s|$)/i.test(textContent(current.content));
}

export function classifyDnsChange(required: DnsRecord, current: ExistingRecord[]): DnsChange['action'] {
  if (current.some((record) => conflicts(required, record))) return 'conflict';
  return current.some((record) => matches(required, record)) ? 'keep' : 'add';
}

export async function previewDns(token: string, groups: { zone: Zone; records: DnsRecord[] }[]) {
  const changes: DnsChange[] = [];
  const inspected = new Map<string, ExistingRecord[]>();
  for (const { zone, records } of groups) {
    for (const record of records) {
      if (!belongsTo(record.name, host(zone.name))) throw new IntegrationError('A required DNS record is outside the selected Cloudflare zone.');
      const key = zone.id + ':' + record.name;
      if (!inspected.has(key)) inspected.set(key, await recordsAt(token, zone.id, record.name));
      const action = classifyDnsChange(record, inspected.get(key) ?? []);
      changes.push({ ...record, zoneId: zone.id, action });
    }
  }
  const unique = [...new Map(changes.map((change) => [JSON.stringify(change), change])).values()];
  for (const change of unique) {
    if (unique.some((other) => other !== change && other.zoneId === change.zoneId && other.name === change.name
      && conflicts(change, { ...other, id: '' }))) change.action = 'conflict';
  }
  return unique.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

export function dnsPreviewHash(record: IntegrationRecord, preview: DnsChange[], binding = '') {
  return createHash('sha256').update(JSON.stringify([record._id, record.revision, preview, binding])).digest('hex');
}

function recordMarker(kind: string, record: DnsRecord) {
  const key = JSON.stringify([kind, record.name, record.type, record.content, record.priority, record.data]);
  return 'Integration dashboard ' + createHash('sha256').update(key).digest('hex').slice(0, 24);
}

export async function applyDnsPreview(token: string, record: IntegrationRecord, preview: DnsChange[], approved: string, rememberExisting = false, binding = '') {
  if (record.previewHash !== approved || approved !== dnsPreviewHash(record, preview, binding)) {
    throw new IntegrationError('The DNS preview changed. Generate and review a fresh preview.', 409);
  }
  if (preview.some((item) => item.action === 'conflict')) {
    throw new IntegrationError('Resolve the conflicting records in Cloudflare, then generate a new preview.');
  }
  for (const { zoneId, action, ...dns } of preview) {
    const current = await recordsAt(token, zoneId, dns.name);
    const actual = classifyDnsChange(dns, current);
    const comment = recordMarker(record._id, dns);
    const managed = current.find((item) => (rememberExisting || item.comment === comment) && matches(dns, item));
    if (managed) await addCreatedRecord(record, zoneId, managed.id);
    if (actual === 'keep' && (action === 'add' || action === 'keep')) continue;
    if (actual !== 'add' || action !== 'add') {
      throw new IntegrationError('DNS changed during provisioning. Generate a new preview.', 409);
    }
    await renewIntegrationOperation(record);
    const { result } = await cloudflare<ExistingRecord>(token, '/zones/' + encodeURIComponent(zoneId) + '/dns_records', {
      method: 'POST',
      body: JSON.stringify({
        name: dns.name, type: dns.type, ttl: 1, comment,
        ...(dns.type === 'CAA' ? { data: dns.data } : {
          content: dns.type === 'TXT' ? JSON.stringify(textContent(dns.content)) : dns.content,
        }),
        ...(dns.type === 'CNAME' ? { proxied: false } : {}),
        ...(dns.type === 'MX' ? { priority: dns.priority } : {}),
      }),
    });
    await addCreatedRecord(record, zoneId, result.id);
  }
}
