import 'server-only';

import { SettingModel } from '@/lib/db/models';
import { connectToDatabase } from '@/lib/db/mongodb';
import { isDomain, isMeasurementId, isVerificationToken, searchPropertyId } from '@/lib/integrations/fields';
import { credential, readIntegration, type IntegrationRecord } from '@/lib/integrations/store';

export type GoogleService = 'analytics' | 'search-console';
export const googleCallbackPath = '/api/v1/integrations/google/callback';

export async function googleSiteSettings() {
  await connectToDatabase();
  return SettingModel.findOne().select('canonicalUrl googleAnalyticsId googleSiteVerification').lean().exec();
}

export function trustedGoogleSite(value = '') {
  try {
    const url = new URL(value.trim());
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash) return null;
    if (loopback && ['http:', 'https:'].includes(url.protocol)) return url;
    if (url.protocol === 'https:' && isDomain(url.hostname) && !url.port) return url;
  } catch { /* An administrator can correct the canonical URL in website settings. */ }
  return null;
}

export function googleRedirectUri(site: URL | null) {
  return site ? new URL(googleCallbackPath, site).href : '';
}

export function googleDomain(site: URL | null) {
  const domain = site?.hostname.replace(/^www\./, '') ?? '';
  return isDomain(domain) ? domain : '';
}

export async function readGoogleConfiguration(privateFields = true) {
  const [settings, analytics, search, account] = await Promise.all([
    googleSiteSettings(), readIntegration('analytics', privateFields), readIntegration('search-console', privateFields),
    privateFields ? readIntegration('google-account', true) : null,
  ]);
  const site = trustedGoogleSite(settings?.canonicalUrl?.trim() || process.env.NEXT_PUBLIC_SITE_URL);
  const method = account?.config.method === 'oauth' || account?.config.method === 'service-account'
    ? account.config.method
    : [analytics, search].some((row) => row && hasServiceAccount(row)) || Boolean(legacyKey()) ? 'service-account' : 'oauth';
  const records = {
    analytics: analytics ?? legacyRecord('analytics', site, settings?.googleAnalyticsId ?? ''),
    'search-console': search ?? legacyRecord('search-console', site, settings?.googleSiteVerification ?? ''),
  };
  return { site, records, account, method };
}

function legacyKey() {
  return process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() ?? '';
}

export function hasServiceAccount(record: IntegrationRecord) {
  return Boolean(record.credentials?.serviceAccount || (!record.ignoreLegacyKey && legacyKey()));
}

export function serviceAccountKey(record: IntegrationRecord) {
  return credential(record, 'serviceAccount') || (record.ignoreLegacyKey ? '' : legacyKey());
}

export function googleSwitches(record: IntegrationRecord) {
  const reportingProperty = record._id === 'analytics' ? record.config.propertyId : record.config.reportingProperty || record.config.property;
  return {
    reportingEnabled: record.reportingEnabled ?? Boolean(record.enabled && reportingProperty && hasServiceAccount(record)),
    trackingEnabled: record.trackingEnabled ?? (record.enabled && Boolean(record.config.measurementId)),
    verificationEnabled: record.verificationEnabled ?? (record.enabled && Boolean(record.config.token)),
  };
}

function legacyRecord(kind: GoogleService, site: URL | null, publicValue: string): IntegrationRecord {
  const propertyId = process.env.GA4_PROPERTY_ID?.trim() ?? '';
  const reportingProperty = searchPropertyId(process.env.GSC_SITE_URL?.trim() ?? '');
  const meta = (isVerificationToken(publicValue) && site && googleDomain(site)) ? publicValue : '';
  const config = kind === 'analytics' ? {
    propertyId: /^\d{1,20}$/.test(propertyId) ? propertyId : '',
    measurementId: isMeasurementId(publicValue) ? publicValue : '',
  } : {
    reportingProperty,
    ...(meta && site ? { token: meta, property: site.href, propertyType: 'url-prefix', method: 'meta' } : {}),
  };
  return {
    _id: kind, config: config as Record<string, string>, enabled: false, revision: '',
    reportingEnabled: Boolean(legacyKey() && (kind === 'analytics' ? config.propertyId : reportingProperty)),
    trackingEnabled: kind === 'analytics' && Boolean(config.measurementId),
    verificationEnabled: kind === 'search-console' && Boolean(meta),
    validation: 'unchecked', provisioning: 'idle', createdRecords: [], createdAt: new Date(0), updatedAt: new Date(0),
  };
}
