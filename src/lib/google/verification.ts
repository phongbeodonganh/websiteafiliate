import 'server-only';

import { randomUUID } from 'node:crypto';
import { Resolver } from 'node:dns/promises';
import { google } from 'googleapis';
import { applyDnsPreview, dnsPreviewHash, previewDns, resolveZone, type DnsChange } from '@/lib/integrations/dns';
import { isVerificationToken } from '@/lib/integrations/fields';
import type { UpdateIntegration } from '@/lib/integrations/resend-actions';
import { credential, IntegrationError, readIntegration, withIntegrationOperation, type GoogleVerification, type IntegrationRecord } from '@/lib/integrations/store';
import { googleDomain } from './config';
import { canReadSearch, discoverSearch } from './discovery';
import { googleOAuthClient } from './oauth';
import { googleError, googleRequest, hasScope, readGoogle } from './provider';
import { saveGoogleService, testGoogleReporting, type GoogleConfiguration } from './settings';

const txtPrefix = 'google-site-verification=';
const resolver = new Resolver({ timeout: 1800, tries: 1 });

function tokenContent(value: string) {
  const token = value.trim();
  if (!token.startsWith(txtPrefix) || !isVerificationToken(token.slice(txtPrefix.length))) {
    throw new IntegrationError('Paste the complete TXT value Google provided, starting with google-site-verification=.');
  }
  return token;
}

async function cloudflare(record: IntegrationRecord, domain: string) {
  const resend = await readIntegration('resend', true);
  const saved = credential(record, 'cloudflareToken');
  const shared = resend && credential(resend, 'cloudflareToken');
  const token = saved || shared || process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!token) throw new IntegrationError('Save a Cloudflare API token in Resend and Cloudflare. Give it Zone Read and DNS Edit for this domain.');
  const sharedZone = shared ? resend?.config.zoneId : process.env.CLOUDFLARE_ZONE_ID?.trim();
  let zone;
  try {
    zone = await resolveZone(token, domain, saved ? record.config.zoneId : sharedZone);
  } catch (error) {
    if (saved || !sharedZone || !(error instanceof IntegrationError)
      || !error.message.includes('must identify an active zone covering')) throw error;
    zone = await resolveZone(token, domain);
  }
  if (zone.name_servers?.length) {
    const delegated = await resolver.resolveNs(zone.name).catch(() => []);
    if (!delegated.some((server) => zone.name_servers?.some((assigned) => assigned.toLowerCase() === server.replace(/\.$/, '').toLowerCase()))) {
      throw new IntegrationError('Public DNS does not point to the selected Cloudflare zone yet. Check the domain’s nameservers and retry.');
    }
  }
  return { token, zone };
}

async function txtVisible(domain: string, token: string) {
  try {
    return (await resolver.resolveTxt(domain)).some((chunks) => chunks.join('') === token);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'ENODATA' || code === 'ENOTFOUND' || code === 'ETIMEOUT') return false;
    throw new IntegrationError('Public DNS could not be reached. Retry verification shortly.', 502);
  }
}

async function existingProperty(config: GoogleConfiguration, domain: string) {
  if (config.method !== 'oauth' || !config.site) return '';
  const properties = (await discoverSearch(config.account, config.site)).filter((entry) => canReadSearch(entry.permission));
  return properties.find((entry) => entry.siteUrl === 'sc-domain:' + domain)?.siteUrl ?? properties[0]?.siteUrl ?? '';
}

async function automaticToken(config: GoogleConfiguration, domain: string) {
  const auth = await googleOAuthClient(config.account, 'verify');
  const api = google.siteVerification({ version: 'v1', auth });
  const { data } = await readGoogle(() => api.webResource.getToken({
    requestBody: { site: { type: 'INET_DOMAIN', identifier: domain }, verificationMethod: 'DNS_TXT' },
  }, googleRequest), 'Google Site Verification');
  return tokenContent(data.token ?? '');
}

function dnsChange(progress: GoogleVerification): DnsChange {
  return { name: progress.domain, type: 'TXT', content: progress.token, zoneId: progress.zoneId, action: progress.dnsAction };
}

export async function previewGoogleVerification(config: GoogleConfiguration, manualToken?: string) {
  const domain = googleDomain(config.site);
  if (!domain) throw new IntegrationError('Set a valid canonical domain in Website Configuration.');
  const mode = manualToken === undefined ? 'automatic' : 'manual';
  const existing = await existingProperty(config, domain);
  let record = config.records['search-console'];
  if (existing) {
    await testGoogleReporting(config, 'search-console', existing);
    if (existing !== (record.config.reportingProperty || record.config.property)) {
      await saveGoogleService(record, record.revision || null, { reportingProperty: existing });
    }
    return { message: 'This Google account already has Search Console reporting access.' };
  }
  if (mode === 'automatic' && config.method !== 'oauth') throw new IntegrationError('Connect a Google account for automatic verification, or use a manual TXT token.');
  if (mode === 'automatic' && !hasScope(config.account?.grant?.scopes, 'verify')) {
    return { consent: 'verify' as const, message: 'Continue with Google to grant permission to verify domain ownership.' };
  }
  if (!record.revision) {
    const saved = await saveGoogleService(record, null, {});
    if (!saved) throw new IntegrationError('Save the Search Console settings and try again.', 409);
    record = saved;
  }
  return withIntegrationOperation('search-console', record.revision, async (locked, update) => {
    const subject = config.method === 'oauth' ? config.account?.grant?.subject ?? '' : '';
    const previous = locked.googleVerification;
    const sameAttempt = previous?.subject === subject && previous.domain === domain && previous.mode === mode;
    if (mode === 'automatic' && sameAttempt && ['dns-saved', 'verified'].includes(previous.stage)) {
      return { message: 'A verification attempt is already in progress. Use Retry verification to continue.' };
    }
    const content = manualToken !== undefined ? tokenContent(manualToken)
      : sameAttempt && ['preview', 'approved'].includes(previous.stage) ? previous.token : await automaticToken(config, domain);
    const { token, zone } = await cloudflare(locked, domain);
    const [change] = await previewDns(token, [{ zone, records: [{ name: domain, type: 'TXT', content }] }]);
    const progress: GoogleVerification = {
      id: randomUUID(), subject, domain, token: content, mode, stage: 'preview', zoneId: zone.id, dnsAction: change.action,
    };
    const approval = dnsPreviewHash(locked, [change]);
    await update({ googleVerification: progress, previewHash: approval });
    return { preview: { change, approval }, message: 'Review the proposed Cloudflare TXT record.' };
  });
}

async function saveVerifiedProperty(
  config: GoogleConfiguration, record: IntegrationRecord, update: UpdateIntegration, progress: GoogleVerification, target: string,
) {
  const result = await testGoogleReporting(config, 'search-console', target);
  await update({
    googleVerification: { ...progress, stage: 'connected' }, config: { ...record.config, reportingProperty: target },
    revision: randomUUID(), previewHash: '',
  });
  return result;
}

async function finishVerification(config: GoogleConfiguration, record: IntegrationRecord, update: UpdateIntegration, progress: GoogleVerification) {
  const property = 'sc-domain:' + progress.domain;
  const existing = config.method === 'oauth' ? await existingProperty(config, progress.domain) : '';
  if (progress.mode === 'manual' && !existing) {
    return { message: 'The TXT record is visible. Click Verify in Google Search Console, then retry here.' };
  }
  let target = existing;
  if (!target || progress.stage === 'verified') {
    if (progress.stage !== 'verified') {
      const auth = await googleOAuthClient(config.account, 'verify');
      const api = google.siteVerification({ version: 'v1', auth });
      try {
        await api.webResource.insert({ verificationMethod: 'DNS_TXT', requestBody: { site: { type: 'INET_DOMAIN', identifier: progress.domain } } }, googleRequest);
      } catch (error) {
        const problem = googleError(error, 'Google Site Verification');
        if (problem.status !== 400) throw problem;
        throw new IntegrationError('Google could not verify the TXT record yet. Wait for DNS to propagate, then retry.');
      }
      progress.stage = 'verified';
      await update({ googleVerification: progress });
    }
    const auth = await googleOAuthClient(config.account, 'search-console');
    const api = google.searchconsole({ version: 'v1', auth });
    async function accessible() {
      try {
        const { data } = await readGoogle(() => api.sites.get({ siteUrl: property }, googleRequest), 'Google Search Console');
        return canReadSearch(data.permissionLevel);
      } catch (error) {
        if (error instanceof IntegrationError && [403, 404].includes(error.status)) {
          // A missing property can produce a 403 even when sites.list already succeeded.
          if (error.status === 404 || error.message.startsWith('Google denied access.')) return false;
        }
        throw error;
      }
    }
    if (!await accessible()) {
      if (!hasScope(config.account?.grant?.scopes, 'register')) {
        return { consent: 'register' as const, message: 'Google verified ownership. Continue with Google to allow Search Console to add this property.' };
      }
      const writeAuth = await googleOAuthClient(config.account, 'register');
      try {
        await google.searchconsole({ version: 'v1', auth: writeAuth }).sites.add({ siteUrl: property }, googleRequest);
      } catch (error) {
        throw googleError(error, 'Google Search Console');
      }
      if (!await accessible()) return { message: 'Google verified ownership and accepted the property. Wait for Search Console access, then retry.' };
    }
    target = property;
  }
  return saveVerifiedProperty(config, record, update, progress, target);
}

export async function advanceGoogleVerification(config: GoogleConfiguration, id: string, approval?: string) {
  const domain = googleDomain(config.site);
  const subject = config.method === 'oauth' ? config.account?.grant?.subject ?? '' : '';
  const record = config.records['search-console'];
  if (!record.revision) throw new IntegrationError('Prepare the TXT record first.');
  return withIntegrationOperation('search-console', record.revision, async (locked, update) => {
    const progress = locked.googleVerification;
    if (!progress || progress.id !== id || progress.domain !== domain || progress.subject !== subject) {
      throw new IntegrationError('This verification attempt is no longer current. Prepare a fresh TXT record.', 409);
    }
    if (progress.stage === 'connected') return { message: 'Search Console reporting access is already confirmed.' };
    if (progress.stage === 'preview' || progress.stage === 'approved') {
      const existing = await existingProperty(config, domain);
      if (existing) return saveVerifiedProperty(config, locked, update, progress, existing);
      const change = dnsChange(progress);
      const expected = dnsPreviewHash(locked, [change]);
      if (locked.previewHash !== expected || (progress.stage === 'preview' && approval !== expected)) {
        throw new IntegrationError('Review and confirm the current TXT record before writing to Cloudflare.', 409);
      }
      const { token, zone } = await cloudflare(locked, domain);
      if (zone.id !== change.zoneId) throw new IntegrationError('The Cloudflare zone changed. Prepare a fresh TXT record.', 409);
      if (change.action === 'conflict') throw new IntegrationError('Resolve the conflicting DNS record in Cloudflare, then prepare a new preview.');
      await update({ googleVerification: { ...progress, stage: 'approved' } });
      await applyDnsPreview(token, locked, [change], expected, true);
      progress.stage = 'dns-saved';
      await update({ googleVerification: progress, previewHash: '' });
    }
    if (progress.stage === 'dns-saved' && !await txtVisible(domain, progress.token)) {
      return { message: 'Cloudflare has the TXT record. Public DNS is still updating. Retry verification shortly.' };
    }
    return finishVerification(config, locked, update, progress);
  });
}

export async function authorizeVerificationStep(config: GoogleConfiguration, purpose: 'verify' | 'register') {
  const domain = googleDomain(config.site);
  if (!domain || !config.account?.grant || config.account.grant.revoked) {
    throw new IntegrationError('Connect a Google account and set the website’s canonical domain first.');
  }
  const progress = config.records['search-console'].googleVerification;
  if (purpose === 'register') {
    if (progress?.stage !== 'verified' || progress.subject !== config.account.grant.subject || progress.domain !== domain) {
      throw new IntegrationError('Verify domain ownership before adding the Search Console property.');
    }
  } else if (await existingProperty(config, domain)) {
    throw new IntegrationError('This Google account already has Search Console access. Refresh properties to connect it.');
  }
}
