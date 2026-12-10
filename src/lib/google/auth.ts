import { google } from 'googleapis';
import { parseServiceAccount, type IntegrationRecord } from '@/lib/integrations/store';
import { serviceAccountKey } from './config';
import { googleScopes } from './provider';

export function searchConsoleProperty(record: IntegrationRecord) {
  return record.config.reportingProperty || (record.config.propertyType === 'domain' && record.config.property
    ? 'sc-domain:' + record.config.property : record.config.property ?? '');
}

function getGoogleAuthClient(record: IntegrationRecord, scope: 'analytics' | 'search-console') {
  const { client_email, private_key } = parseServiceAccount(serviceAccountKey(record));
  return new google.auth.JWT({ email: client_email, key: private_key, scopes: [googleScopes[scope]] });
}

type OAuthClient = InstanceType<typeof google.auth.OAuth2>;

export function createSearchReport(record: IntegrationRecord, auth?: OAuthClient) {
  return {
    siteUrl: searchConsoleProperty(record),
    client: google.searchconsole({ version: 'v1', auth: auth ?? getGoogleAuthClient(record, 'search-console') }),
  };
}

export function createAnalyticsReport(record: IntegrationRecord, auth?: OAuthClient) {
  return {
    property: 'properties/' + record.config.propertyId,
    client: google.analyticsdata({ version: 'v1beta', auth: auth ?? getGoogleAuthClient(record, 'analytics') }),
  };
}

export type SearchReport = ReturnType<typeof createSearchReport>;
export type AnalyticsReport = ReturnType<typeof createAnalyticsReport>;
