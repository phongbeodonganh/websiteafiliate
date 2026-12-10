import 'server-only';

import { createAnalyticsReport, createSearchReport, searchConsoleProperty } from './auth';
import { googleDomain, googleRedirectUri, googleSwitches, hasServiceAccount, type GoogleService, type readGoogleConfiguration } from './config';
import { canReadSearch, discoverAnalytics, discoverSearch } from './discovery';
import { googleOAuthClient } from './oauth';
import { googleRequest, hasScope, readGoogle } from './provider';
import { IntegrationError, saveIntegration, type IntegrationRecord } from '@/lib/integrations/store';
import { dnsPreviewHash, type DnsChange } from '@/lib/integrations/dns';

export type GoogleConfiguration = Awaited<ReturnType<typeof readGoogleConfiguration>>;

export function googleSettingsView({ site, siteName, deployment, records, account, method }: GoogleConfiguration) {
  const { grant } = account ?? {};
  const service = (record: IntegrationRecord) => ({
    revision: record.revision || null, config: record.config, ...googleSwitches(record),
    hasServiceAccount: hasServiceAccount(record),
  });
  const domain = googleDomain(site);
  const search = records['search-console'];
  const progress = search.googleVerification;
  const change: DnsChange | null = progress?.stage === 'preview' ? {
    name: progress.domain, type: 'TXT', content: progress.token, zoneId: progress.zoneId, action: progress.dnsAction,
  } : null;
  const preview = change && search.previewHash === dnsPreviewHash(search, [change]) ? { change, approval: search.previewHash } : null;
  const verification = progress && progress.domain === domain && (progress.subject === grant?.subject || progress.mode === 'manual' && progress.subject === '')
    ? { id: progress.id, domain, mode: progress.mode, stage: progress.stage, preview } : null;
  return {
    website: { name: siteName, canonicalUrl: site?.href ?? '', applicationBaseUrl: deployment.base?.origin ?? '', baseUrlError: deployment.error },
    account: {
      method, revision: account?.revision ?? null, clientId: account?.config.clientId ?? '',
      hasClientSecret: Boolean(account?.credentials?.clientSecret), email: grant?.email ?? '',
      status: grant?.revoked ? 'reconnect' : grant ? 'connected' : 'disconnected',
      lastConnectedAt: grant?.lastConnectedAt.toISOString() ?? null,
      analytics: hasScope(grant?.scopes, 'analytics'), search: hasScope(grant?.scopes, 'search-console'),
      verification: hasScope(grant?.scopes, 'verify'), registration: hasScope(grant?.scopes, 'register'),
      redirectUri: googleRedirectUri(deployment.base),
    },
    analytics: service(records.analytics),
    search: { ...service(records['search-console']), siteUrl: searchConsoleProperty(records['search-console']), domain, verification },
  } as const;
}

export async function saveGoogleService(
  record: IntegrationRecord, revision: string | null, config: unknown, secret?: unknown,
  switches: Partial<ReturnType<typeof googleSwitches>> = {}, confirmTracking = false, clearKey = false,
) {
  if (config === null || typeof config !== 'object' || Array.isArray(config)) throw new IntegrationError('Invalid Google settings.');
  const before = googleSwitches(record);
  const after = { ...before, ...switches };
  const values = { ...record.config, ...config };
  if (record._id === 'analytics' && after.trackingEnabled && (!before.trackingEnabled || values.measurementId !== record.config.measurementId)
    && !confirmTracking) throw new IntegrationError('Confirm that you want to publish this GA4 tracking tag.');
  if (record._id === 'analytics' && after.trackingEnabled && !values.measurementId) {
    throw new IntegrationError('Select a web stream or enter a Measurement ID before enabling tracking.');
  }
  if (after.reportingEnabled && (record._id === 'analytics' ? !values.propertyId : !(values.reportingProperty || values.property))) {
    throw new IntegrationError('Select a Google property before enabling reporting.');
  }
  if (record._id === 'search-console' && after.verificationEnabled && values.method !== 'dns' && (!values.token || !values.property)) {
    throw new IntegrationError('Enter the URL prefix and HTML verification token before enabling verification.');
  }
  return saveIntegration(record._id, revision, values, secret === undefined ? {} : { serviceAccount: secret }, clearKey ? ['serviceAccount'] : [], after);
}

export async function saveGoogleAccount(config: GoogleConfiguration, revision: string | null, input: Record<string, unknown>) {
  if (typeof input.clientId !== 'string' || (input.clientId && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(input.clientId.trim()))) {
    throw new IntegrationError('Enter the Client ID for a Google OAuth Web application.');
  }
  if (input.method !== 'oauth' && input.method !== 'service-account') throw new IntegrationError('Choose a Google connection method.');
  if (input.clientSecret !== undefined && (typeof input.clientSecret !== 'string' || input.clientSecret.length > 512)) {
    throw new IntegrationError('Enter a valid Google OAuth Client Secret.');
  }
  return saveIntegration('google-account', revision, {
    clientId: input.clientId.trim() || config.account?.config.clientId || '', method: input.method,
  }, input.clientSecret ? { clientSecret: input.clientSecret } : {});
}

export async function refreshAnalytics(config: GoogleConfiguration, select?: string, confirmTracking = false) {
  if (!config.site) throw new IntegrationError('Set the website’s canonical URL in Website Configuration.');
  const { streams, hasProperties } = await discoverAnalytics(config.account, config.site);
  const record = config.records.analytics;
  const current = streams.find((stream) => stream.propertyId === record.config.propertyId && stream.measurementId === record.config.measurementId);
  const candidate = select ? streams.find((stream) => stream.id === select)
    : streams.length === 1 && (!record.config.propertyId || record.config.propertyId === streams[0].propertyId)
      && (!record.config.measurementId || record.config.measurementId === streams[0].measurementId) ? streams[0] : undefined;
  if (select && !candidate) throw new IntegrationError('That GA4 web stream is unavailable. Refresh the property list.', 404);
  if (candidate && candidate !== current) {
    await saveGoogleService(record, record.revision || null, { propertyId: candidate.propertyId, measurementId: candidate.measurementId }, undefined, {}, confirmTracking);
  }
  return {
    streams,
    message: !hasProperties ? 'No GA4 property was found for this Google account. Check property access or create a property in Google Analytics.'
      : !streams.length ? 'No GA4 web stream matches this website. Create a web stream in Google Analytics or enter the IDs in Advanced settings.'
      : current || candidate ? 'GA4 web stream selected.'
        : record.config.propertyId && record.config.measurementId ? 'The configured IDs do not match a discovered stream. Choose the correct stream or check both IDs in Google Analytics.'
          : 'Choose a web stream for this website.',
  };
}

export async function refreshSearch(config: GoogleConfiguration, select?: string) {
  if (!config.site) throw new IntegrationError('Set the website’s canonical URL in Website Configuration.');
  const properties = await discoverSearch(config.account, config.site);
  const accessible = properties.filter((property) => canReadSearch(property.permission));
  const record = config.records['search-console'];
  const current = searchConsoleProperty(record);
  const domains = accessible.filter(({ siteUrl }) => siteUrl.startsWith('sc-domain:'));
  const preferred = domains.length === 1 ? domains[0] : accessible.length === 1 ? accessible[0] : undefined;
  const candidate = select ? accessible.find((property) => property.siteUrl === select) : !current ? preferred : undefined;
  if (select && !candidate) throw new IntegrationError('That Search Console property is unavailable or has insufficient access.', 404);
  if (candidate && candidate.siteUrl !== current) {
    await testGoogleReporting(config, 'search-console', candidate.siteUrl);
    await saveGoogleService(record, record.revision || null, { reportingProperty: candidate.siteUrl });
  }
  return {
    properties, currentPermission: accessible.find((property) => property.siteUrl === (candidate?.siteUrl ?? current))?.permission ?? '',
    message: accessible.length ? 'Search Console properties refreshed.' : 'Google found no accessible Search Console property for this website. Verify ownership or ask a property owner to grant access.',
  };
}

export async function testGoogleReporting(config: GoogleConfiguration, service: GoogleService, searchProperty?: string) {
  const record = config.records[service];
  const auth = config.method === 'oauth' ? await googleOAuthClient(config.account, service) : undefined;
  if (service === 'analytics') {
    if (!record.config.propertyId) throw new IntegrationError('Select a GA4 property or enter its numeric Property ID in Advanced settings.');
    const { client, property } = createAnalyticsReport(record, auth);
    const hostname = googleDomain(config.site);
    const hostFilter = hostname ? { filter: { fieldName: 'hostName', inListFilter: { values: [hostname, 'www.' + hostname] } } } : undefined;
    const { data } = await readGoogle(() => client.properties.runReport({
      property, requestBody: {
        dateRanges: [{ startDate: '28daysAgo', endDate: 'yesterday' }], metrics: [{ name: 'screenPageViews' }],
        dimensionFilter: hostFilter, limit: '1',
      },
    }, googleRequest), 'Google Analytics Data');
    const hasData = (data.rows ?? []).some((row) => Number(row.metricValues?.[0]?.value ?? 0) > 0);
    const source = hostname ? 'this website' : 'the property';
    return {
      hasData, message: hasData ? `GA4 reporting is accessible and returned page views for ${source}.`
        : `GA4 reporting is accessible. Google returned no page views for ${source} in the last 28 days.`,
    };
  }
  const { client, siteUrl } = createSearchReport(record, auth);
  const property = searchProperty ?? siteUrl;
  if (!property) throw new IntegrationError('Select a Search Console property or verify the website first.');
  const end = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
  const start = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const { data } = await readGoogle(() => client.searchanalytics.query({
    siteUrl: property, requestBody: { startDate: start, endDate: end, rowLimit: 1 },
  }, googleRequest), 'Google Search Console');
  const hasData = Boolean(data.rows?.length);
  return { hasData, message: hasData ? 'Search Console reporting is accessible and returned data.' : 'Search Console reporting is accessible. Google returned no data for the last 28 complete days.' };
}
