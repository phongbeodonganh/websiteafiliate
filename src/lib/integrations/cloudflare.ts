import 'server-only';

import { createHash } from 'node:crypto';
import { Resolver } from 'node:dns/promises';
import { googleDomain, googleSiteSettings, trustedGoogleSite } from '@/lib/google/config';
import { applyDnsPreview, listCloudflareZones, previewDns, resolveZone, testCloudflareToken, type DnsChange } from './dns';
import { changed, credential, IntegrationError, integrationView, IntegrationModel, readIntegration, saveIntegration, withIntegrationOperation, type IntegrationRecord } from './store';

const legacyKinds = ['resend', 'search-console'] as const;
const resolver = new Resolver({ timeout: 1800, tries: 1 });
type Source = typeof legacyKinds[number] | 'environment';
export const cloudflareSources = [...legacyKinds, 'environment'] as const;

async function cloudflareState() {
  const [central, ...legacy] = await Promise.all([
    readIntegration('cloudflare', true), ...legacyKinds.map((kind) => readIntegration(kind, true)),
  ]);
  if (central) return { central, candidates: [] };
  const candidates = legacy.flatMap((record) => record?.credentials?.cloudflareToken
    ? [{ source: record._id as Source, token: credential(record, 'cloudflareToken'), zoneId: record.config.zoneId }] : []);
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (token) candidates.push({ source: 'environment', token, zoneId: process.env.CLOUDFLARE_ZONE_ID?.trim() ?? '' });
  return { central, candidates };
}

export async function cloudflareSettings() {
  const [{ central, candidates }, settings] = await Promise.all([cloudflareState(), googleSiteSettings()]);
  const defaultDomain = googleDomain(trustedGoogleSite(settings?.canonicalUrl || process.env.NEXT_PUBLIC_SITE_URL));
  const conflict = new Set(candidates.map(({ token }) => token)).size > 1;
  return {
    ...integrationView(central, 'cloudflare'),
    defaultDomain, conflict: conflict ? candidates.map(({ source }) => source) : [],
    configured: central ? Boolean(central.credentials?.apiToken) && central.enabled : candidates.length > 0 && !conflict,
    connected: Boolean(central?.enabled && central.validation === 'valid' && central.cloudflareCheck),
    zone: central?.cloudflareCheck?.zone ?? null,
    permissions: central?.cloudflareCheck?.permissions ?? [],
    lastSuccessfulTest: central?.cloudflareCheck?.checkedAt ?? null,
    legacy: !central && candidates.length > 0,
    legacySources: candidates.map(({ source }) => source),
  };
}

export async function cloudflareAccess(record?: IntegrationRecord, required = true) {
  const { central, candidates } = await cloudflareState();
  if (central) {
    if (central.enabled && central.credentials?.apiToken) {
      return { token: credential(central, 'apiToken'), version: central.revision, central: true };
    }
  } else {
    // Keep existing provider-specific behavior while the administrator resolves a conflict.
    const candidate = candidates.find(({ source }) => source === record?._id)
      ?? (record?._id === 'search-console' ? candidates.find(({ source }) => source === 'resend') : undefined)
      ?? candidates.find(({ source }) => source === 'environment')
      ?? (new Set(candidates.map(({ token }) => token)).size === 1 ? candidates[0] : undefined);
    if (candidate) return {
      token: candidate.token, zoneId: candidate.zoneId,
      version: createHash('sha256').update(candidate.token).digest('hex'), central: false,
    };
  }
  if (!required) return null;
  throw new IntegrationError('Configure Cloudflare in Integrations or add the DNS records manually.');
}

export async function cloudflareZone(access: NonNullable<Awaited<ReturnType<typeof cloudflareAccess>>>, domain: string, selected?: string) {
  let zone;
  try {
    zone = await resolveZone(access.token, domain, selected);
  } catch (error) {
    if (selected || !access.zoneId || !(error instanceof IntegrationError) || !error.message.startsWith('Could not choose')) throw error;
    zone = await resolveZone(access.token, domain, access.zoneId);
  }
  if (zone.name_servers?.length) {
    const nameservers = await resolver.resolveNs(zone.name).catch(() => []);
    const normalize = (value: string) => value.toLowerCase().replace(/\.$/, '');
    const assigned = new Set(zone.name_servers.map(normalize));
    if (!nameservers.some((server) => assigned.has(normalize(server)))) {
      throw new IntegrationError('The selected Cloudflare zone does not match public nameservers. Check DNS delegation or add the record manually.');
    }
  }
  return zone;
}

export async function checkCloudflare(token: string, domain: string) {
  await testCloudflareToken(token);
  const zones = await listCloudflareZones(token);
  if (!zones.length) throw new IntegrationError('No active zones are accessible. Grant Zone Read and scope the token to the required zones.');
  const matching = zones.filter(({ name }) => domain === name || domain.endsWith('.' + name));
  const zone = matching.length ? await resolveZone(token, domain) : zones[0];
  await previewDns(token, [{ zone, records: [{ name: zone.name, type: 'TXT', content: '' }] }]);
  // A read-only test cannot establish write access. Apply reports any missing DNS Edit permission.
  return { zone: { id: zone.id, name: zone.name }, permissions: ['Zone Read', 'DNS Read'], checkedAt: new Date() };
}

export async function writeCloudflarePreview(
  access: NonNullable<Awaited<ReturnType<typeof cloudflareAccess>>>, record: IntegrationRecord, changes: DnsChange[],
  approval: string, options: { rememberExisting?: boolean; binding?: string } = {},
) {
  const apply = () => applyDnsPreview(access.token, record, changes, approval, options.rememberExisting, options.binding ?? access.version);
  if (access.central) {
    // Serialize changes across providers and hold the token revision through the write.
    return withIntegrationOperation('cloudflare', access.version, apply);
  }
  const active = await cloudflareAccess(record);
  if (active?.central || active?.version !== access.version) throw changed();
  return apply();
}

export async function removeVerifiedCloudflareDuplicates(token: string) {
  for (const kind of legacyKinds) {
    const legacy = await readIntegration(kind, true);
    const encrypted = legacy?.credentials?.cloudflareToken;
    if (!legacy || !encrypted) continue;
    let matches = false;
    try { matches = credential(legacy, 'cloudflareToken') === token; }
    catch { continue; }
    if (matches) await IntegrationModel.updateOne({
      _id: kind, revision: legacy.revision, 'credentials.cloudflareToken': encrypted, operation: { $exists: false },
    }, { $unset: { 'credentials.cloudflareToken': '' } }).exec();
  }
}

export async function selectCloudflareSource(source: Source) {
  const { central, candidates } = await cloudflareState();
  if (central) throw changed();
  const candidate = candidates.find((entry) => entry.source === source);
  if (!candidate) throw new IntegrationError('That legacy Cloudflare credential is unavailable.');
  return candidate.token;
}

export async function consolidateCloudflare() {
  if (!/^[a-f0-9]{64}$/i.test(process.env.INTEGRATIONS_MASTER_KEY?.trim() ?? '')) return;
  const { central, candidates } = await cloudflareState();
  if (central || !candidates.length || new Set(candidates.map(({ token }) => token)).size !== 1) return;
  // Deployment-only secrets retain their live environment fallback until an admin saves them.
  if (candidates.every(({ source }) => source === 'environment')) return;
  try { await saveCloudflare(null, candidates[0].token); }
  catch (error) {
    if (!(error instanceof IntegrationError) || error.status !== 409) throw error;
  }
}

export async function saveCloudflare(revision: string | null, token: unknown) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{8,256}$/.test(token.trim())) {
    throw new IntegrationError('Enter a Cloudflare API token.');
  }
  return saveIntegration('cloudflare', revision, {}, { apiToken: token }, [], undefined, true);
}
