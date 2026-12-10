import 'server-only';

import { google } from 'googleapis';
import { isMeasurementId, searchPropertyId } from '@/lib/integrations/fields';
import { IntegrationError, type IntegrationRecord } from '@/lib/integrations/store';
import { googleOAuthClient } from './oauth';
import { googleRequest, readGoogle } from './provider';

export interface AnalyticsStream {
  id: string;
  propertyId: string;
  accountName: string;
  propertyName: string;
  streamName: string;
  url: string;
  measurementId: string;
}

export interface SearchProperty {
  siteUrl: string;
  permission: string;
}

async function pages<T>(load: (token?: string) => Promise<{ items?: T[]; next?: string | null }>) {
  const result: T[] = [];
  const tokens = new Set<string>();
  let token: string | undefined;
  do {
    const { items, next } = await load(token);
    result.push(...items ?? []);
    if (!next) return result;
    if (tokens.has(next) || tokens.size >= 100) throw new IntegrationError('Google returned too many result pages. Use manual configuration.', 502);
    tokens.add(next);
    token = next;
  } while (token);
  return result;
}

function matchesWebsite(value: string, site: URL) {
  try {
    const stream = new URL(value);
    return ['http:', 'https:'].includes(stream.protocol) && stream.hostname.replace(/^www\./, '') === site.hostname.replace(/^www\./, '');
  } catch {
    return false;
  }
}

export async function discoverAnalytics(account: IntegrationRecord | null, site: URL) {
  const auth = await googleOAuthClient(account, 'analytics');
  const client = google.analyticsadmin({ version: 'v1beta', auth });
  const accounts = await pages(async (pageToken) => {
    const { data } = await readGoogle(() => client.accountSummaries.list({ pageSize: 200, pageToken }, googleRequest), 'Google Analytics Admin');
    return { items: data.accountSummaries ?? [], next: data.nextPageToken };
  });
  const properties = new Map(accounts.flatMap((entry) => (entry.propertySummaries ?? []).flatMap((property) =>
    property.property && /^properties\/\d{1,20}$/.test(property.property)
      ? [[property.property, { propertyName: property.displayName ?? '', accountName: entry.displayName ?? '' }] as const] : [],
  )));
  const matches: AnalyticsStream[] = [];
  const entries = [...properties];
  for (let offset = 0; offset < entries.length; offset += 6) {
    const streams = await Promise.all(entries.slice(offset, offset + 6).map(async ([parent, names]) => {
      const dataStreams = await pages(async (pageToken) => {
        const { data } = await readGoogle(() => client.properties.dataStreams.list({ parent, pageToken, pageSize: 200 }, googleRequest), 'Google Analytics Admin');
        return { items: data.dataStreams ?? [], next: data.nextPageToken };
      });
      return dataStreams.flatMap((stream) => {
        const { defaultUri: url, measurementId } = stream.webStreamData ?? {};
        if (stream.type !== 'WEB_DATA_STREAM' || !stream.name || !url || !matchesWebsite(url, site)
          || !measurementId || !isMeasurementId(measurementId)) return [];
        return [{ id: stream.name, ...names, propertyId: parent.slice('properties/'.length), streamName: stream.displayName ?? '', url, measurementId }];
      });
    }));
    matches.push(...streams.flat());
  }
  return { streams: [...new Map(matches.map((stream) => [stream.id, stream])).values()], hasProperties: entries.length > 0 };
}

const reportPermissions = new Set(['siteOwner', 'siteFullUser', 'siteRestrictedUser']);
export const canReadSearch = (permission?: string | null) => reportPermissions.has(permission ?? '');

export function searchPropertyMatches(siteUrl: string, site: URL) {
  const property = searchPropertyId(siteUrl);
  if (!property) return false;
  if (property.startsWith('sc-domain:')) {
    const domain = property.slice('sc-domain:'.length);
    return site.hostname === domain || site.hostname.endsWith('.' + domain);
  }
  return site.href.startsWith(property);
}

export function matchingSearchProperties(entries: SearchProperty[], site: URL) {
  return [...new Map(entries.filter(({ siteUrl }) => searchPropertyMatches(siteUrl, site)).map((entry) => [entry.siteUrl, entry])).values()]
    .sort((a, b) => Number(b.siteUrl.startsWith('sc-domain:')) - Number(a.siteUrl.startsWith('sc-domain:')) || a.siteUrl.localeCompare(b.siteUrl));
}

export async function discoverSearch(account: IntegrationRecord | null, site: URL) {
  const auth = await googleOAuthClient(account, 'search-console');
  const client = google.searchconsole({ version: 'v1', auth });
  const { data } = await readGoogle(() => client.sites.list({}, googleRequest), 'Google Search Console');
  return matchingSearchProperties((data.siteEntry ?? []).map((entry) => ({ siteUrl: entry.siteUrl ?? '', permission: entry.permissionLevel ?? '' })), site);
}
