import { createAnalyticsReport, createSearchReport } from '@/lib/google/auth';
import { cloudflareAccess, cloudflareZone, writeCloudflarePreview } from './cloudflare';
import { dnsPreviewHash, previewDns } from './dns';
import { searchDnsRecord } from './fields';
import type { IntegrationAction, UpdateIntegration } from './resend-actions';
import { IntegrationError, requireFields, type IntegrationRecord } from './store';

async function googleDns(record: IntegrationRecord) {
  const dns = searchDnsRecord(record.config);
  if (!dns) throw new IntegrationError('Save a DNS verification record first.');
  const access = await cloudflareAccess(record);
  if (!access) throw new IntegrationError('Configure Cloudflare first.');
  const zone = await cloudflareZone(access, dns.name, record.config.zoneId);
  const changes = await previewDns(access.token, [{ zone, records: [dns] }]);
  return { ...access, changes };
}

async function validateGoogle(record: IntegrationRecord) {
  if (record._id === 'analytics') {
    if (record.config.propertyId || record.credentials?.serviceAccount) {
      requireFields(record, ['propertyId'], ['serviceAccount']);
      const { client, property } = createAnalyticsReport(record);
      try {
        await client.properties.runReport({
          property, requestBody: { dateRanges: [{ startDate: 'yesterday', endDate: 'yesterday' }], metrics: [{ name: 'screenPageViews' }], limit: '1' },
        }, { timeout: 10_000, retry: false });
      } catch {
        throw new IntegrationError('Google Analytics denied access or could not be reached. Verify the property ID, API and service-account access.');
      }
    } else {
      requireFields(record, ['measurementId'], []);
    }
    return;
  }

  requireFields(record, ['propertyType', 'property', 'method'], []);
  if (!record.config.token && !record.credentials?.serviceAccount) {
    throw new IntegrationError('Enter a verification token or a service account for an existing Search Console property.');
  }
  const dns = record.config.method === 'dns' && record.config.token ? await googleDns(record) : null;
  if (record.credentials?.serviceAccount) {
    const { client, siteUrl } = createSearchReport(record);
    try {
      const { data } = await client.sites.get({ siteUrl }, { timeout: 10_000, retry: false });
      if (!data.permissionLevel || data.permissionLevel === 'siteUnverifiedUser') throw new Error();
    } catch {
      throw new IntegrationError('Search Console access could not be verified. Check the property, API and service-account access.');
    }
  }
  return dns;
}

export async function runGoogleAction(
  record: IntegrationRecord, action: Exclude<IntegrationAction, 'disable'>, update: UpdateIntegration, approval: string,
) {
  const dns = record._id === 'search-console' && record.config.method === 'dns' && Boolean(record.config.token);
  if (action === 'preview' || action === 'provision') {
    if (!dns) throw new IntegrationError('DNS provisioning applies to Search Console Domain properties with a verification token.');
    if (record.validation !== 'valid') throw new IntegrationError('Validate the configuration before provisioning DNS.');
    const access = await googleDns(record);
    const { changes, version } = access;
    if (action === 'preview') {
      const hash = dnsPreviewHash(record, changes, version);
      await update({ provisioning: 'preview', previewHash: hash, lastError: '' });
      return { changes, approval: hash };
    }
    await writeCloudflarePreview(access, record, changes, approval);
    await update({ provisioning: 'ready', previewHash: '', lastError: '' });
    return;
  }

  const currentDns = await validateGoogle(record);
  const installed = currentDns?.changes.every((change) => change.action === 'keep');
  if (action === 'enable' && dns && !installed) {
    throw new IntegrationError('Apply the Google TXT record in Cloudflare before enabling this configuration.');
  }
  await update({
    validation: 'valid', lastValidatedAt: new Date(), lastError: '',
    provisioning: dns ? (installed ? 'ready' : 'pending') : 'ready',
  });
}
