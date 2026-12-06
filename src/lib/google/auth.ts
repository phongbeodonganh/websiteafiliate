import { google } from 'googleapis';
import { credential, parseServiceAccount, type IntegrationRecord } from '@/lib/integrations/store';

const scopes = {
  analytics: 'https://www.googleapis.com/auth/analytics.readonly',
  'search-console': 'https://www.googleapis.com/auth/webmasters.readonly',
};

export function searchConsoleProperty(record: IntegrationRecord) {
  return record.config.reportingProperty || (record.config.propertyType === 'domain' ? 'sc-domain:' + record.config.property : record.config.property);
}

function getGoogleAuthClient(record: IntegrationRecord, scope: keyof typeof scopes) {
  const { client_email, private_key } = parseServiceAccount(credential(record, 'serviceAccount'));
  return new google.auth.JWT({ email: client_email, key: private_key, scopes: [scopes[scope]] });
}

export function createSearchReport(record: IntegrationRecord) {
  return {
    siteUrl: searchConsoleProperty(record),
    client: google.searchconsole({ version: 'v1', auth: getGoogleAuthClient(record, 'search-console') }),
  };
}

export function createAnalyticsReport(record: IntegrationRecord) {
  return {
    property: 'properties/' + record.config.propertyId,
    client: google.analyticsdata({ version: 'v1beta', auth: getGoogleAuthClient(record, 'analytics') }),
  };
}

export type SearchReport = ReturnType<typeof createSearchReport>;
export type AnalyticsReport = ReturnType<typeof createAnalyticsReport>;
