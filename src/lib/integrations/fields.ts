export const integrationKinds = ['resend', 'search-console', 'analytics', 'cloudflare'] as const;
export type DashboardIntegrationKind = typeof integrationKinds[number];
export type IntegrationKind = DashboardIntegrationKind | 'google-account';

export const integrationFields = {
  resend: {
    values: ['sendingDomain', 'receivingDomain', 'zoneId', 'sendingZoneId', 'receivingZoneId', 'dnsMode', 'from', 'replyTo', 'siteName', 'webhookOrigin'],
    secrets: ['apiKey', 'cloudflareToken', 'webhookSecret'],
  },
  'search-console': {
    values: ['propertyType', 'property', 'method', 'token', 'dnsType', 'dnsName', 'zoneId', 'reportingProperty'],
    secrets: ['cloudflareToken', 'serviceAccount'],
  },
  analytics: {
    values: ['measurementId', 'propertyId'],
    secrets: ['serviceAccount'],
  },
  'google-account': {
    values: ['clientId', 'method', 'serviceAccountEmail'],
    secrets: ['clientSecret', 'serviceAccount'],
  },
  cloudflare: {
    values: [],
    secrets: ['apiToken'],
  },
} as const;

export type IntegrationValues = Record<string, string>;

export function isIntegrationKind(value: unknown): value is DashboardIntegrationKind {
  return integrationKinds.some((kind) => kind === value);
}

export const isMeasurementId = (value: string) => /^G-[A-Z0-9]{6,20}$/.test(value);
export const isVerificationToken = (value: string) => /^[A-Za-z0-9_-]{1,512}$/.test(value);
export const isDomain = (value: string) => value.length <= 253
  && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(value);
export const isZoneId = (value: string) => /^[a-f0-9]{32}$/i.test(value);
export const isMailbox = (value: string) => /^[^\s<>@]+@[a-z0-9.-]+$/i.test(value)
  && isDomain(value.split('@')[1]?.toLowerCase() ?? '');

export function senderDomain(value: string) {
  const mailbox = /^(?:[^<>\r\n]+ <([^<>]+)>)$/.exec(value)?.[1] ?? value;
  return isMailbox(mailbox) ? mailbox.split('@')[1].toLowerCase() : '';
}

export function searchPropertyId(value: string) {
  if (!value.startsWith('sc-domain:')) return propertyUrl(value);
  const domain = value.slice('sc-domain:'.length).toLowerCase();
  return isDomain(domain) ? 'sc-domain:' + domain : '';
}

export function searchDnsRecord(config: IntegrationValues) {
  if (config.method !== 'dns' || !config.property || !config.token) return null;
  const domain = config.propertyType === 'domain' ? config.property : new URL(config.property).hostname;
  const rawName = (config.dnsName || '@').toLowerCase();
  const name = rawName === '@' ? domain
    : rawName === domain || rawName.endsWith('.' + domain) || rawName.endsWith('.') ? rawName.replace(/\.$/, '')
      : rawName + '.' + domain;
  if (name.length > 253 || name.split('.').some((label) => label.length > 63)
    || !(name === domain || name.endsWith('.' + domain))) return null;
  const type = config.dnsType === 'CNAME' ? 'CNAME' : 'TXT';
  const content = type === 'CNAME' ? config.token : 'google-site-verification=' + config.token;
  return { name, type, content } as const;
}

export function propertyUrl(value: string, originOnly = false) {
  try {
    const url = new URL(value);
    if (!/^https?:\/\//i.test(value) || !isDomain(url.hostname) || url.username || url.password
      || url.search || url.hash) return '';
    if (originOnly && (url.protocol !== 'https:' || url.pathname !== '/' || url.port)) return '';
    if (originOnly) return url.origin;
    if (/[\s\\\u0000-\u001f\u007f]/.test(value)) return '';
    return /^https?:\/\/[^/]+$/i.test(value) ? value + '/' : value;
  } catch {
    return '';
  }
}
