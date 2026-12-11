import { randomUUID } from 'node:crypto';
import { connectToDatabase } from '@/lib/db/mongodb';
import { SettingModel } from '@/lib/db/models';
import { normalizeSiteUrl } from '@/lib/seo';
import { encryptCredential } from './credentials';
import { propertyUrl, searchPropertyId, senderDomain, type IntegrationKind, type IntegrationValues } from './fields';
import { cleanConfig, cleanCredentials, credential, IntegrationError, IntegrationModel } from './store';

interface LegacyIntegration {
  kind: IntegrationKind;
  config: IntegrationValues;
  credentials: IntegrationValues;
}

export async function migrateLegacyIntegrations(env: Record<string, string | undefined>, apply: boolean) {
  await connectToDatabase();
  const settings = await SettingModel.findOne().select('googleAnalyticsId googleSiteVerification canonicalUrl').lean().exec();
  const get = (name: string) => env[name]?.trim() ?? '';
  const resendKey = get('RESEND_API');
  const cloudflareToken = get('CLOUDFLARE_API_TOKEN');
  const serviceAccount = get('GOOGLE_SERVICE_ACCOUNT_JSON');
  const reportProperty = get('GSC_SITE_URL');
  const propertyId = get('GA4_PROPERTY_ID');
  const verification = settings?.googleSiteVerification?.trim() ?? '';
  const measurementId = settings?.googleAnalyticsId?.trim() ?? '';
  const siteUrl = normalizeSiteUrl(settings?.canonicalUrl || get('NEXT_PUBLIC_SITE_URL'));
  const legacy: LegacyIntegration[] = [];

  if (resendKey) {
    const from = get('EMAIL_FROM') || 'AIDEALSUK Insider <insider@aidealsuk.com>';
    const webhookSecret = get('RESEND_WEBHOOK_SECRET');
    legacy.push({
      kind: 'resend',
      config: {
        from,
        replyTo: get('EMAIL_REPLY_TO') || 'support@aidealsuk.com',
        siteName: get('EMAIL_SITE_NAME') || 'AIDEALSUK',
        sendingDomain: senderDomain(from),
        receivingDomain: get('RESEND_RECEIVING_DOMAIN'),
        webhookOrigin: webhookSecret ? propertyUrl(new URL(siteUrl).origin, true) : '',
        zoneId: get('CLOUDFLARE_ZONE_ID'),
      },
      credentials: {
        apiKey: resendKey,
        webhookSecret,
      },
    });
  }

  if (cloudflareToken && !await IntegrationModel.exists({ _id: 'cloudflare' })) {
    const providers = await IntegrationModel.find({ _id: { $in: ['resend', 'search-console'] } }).select('+credentials').lean().exec();
    // The admin can choose among different legacy credentials without losing their current bindings.
    if (providers.every((record) => !record.credentials?.cloudflareToken || credential(record, 'cloudflareToken') === cloudflareToken)) {
      legacy.push({ kind: 'cloudflare', config: {}, credentials: { apiToken: cloudflareToken } });
    }
  }

  if (verification || (reportProperty && serviceAccount)) {
    const domain = !verification && reportProperty.startsWith('sc-domain:');
    let property = verification
      ? (reportProperty && !reportProperty.startsWith('sc-domain:') ? reportProperty : siteUrl)
      : reportProperty;
    if (domain) property = property.slice('sc-domain:'.length);
    legacy.push({
      kind: 'search-console',
      config: {
        propertyType: domain ? 'domain' : 'url-prefix',
        method: domain ? 'dns' : 'meta',
        property,
        token: verification,
        ...(reportProperty && serviceAccount ? { reportingProperty: searchPropertyId(reportProperty) || reportProperty } : {}),
      },
      credentials: reportProperty && serviceAccount ? { serviceAccount } : {},
    });
  }

  if (measurementId || (propertyId && serviceAccount)) {
    legacy.push({
      kind: 'analytics',
      config: { measurementId, ...(propertyId && serviceAccount ? { propertyId } : {}) },
      credentials: propertyId && serviceAccount ? { serviceAccount } : {},
    });
  }

  // Validate and encrypt every new row before writing any of them. Mongo's
  // unique identifier also prevents overwrite if import and setup race.
  const results: Array<{ kind: IntegrationKind; status: 'existing' | 'ready' | 'imported' }> = [];
  const pending = [];
  for (const { kind, config, credentials } of legacy) {
    if (await IntegrationModel.exists({ _id: kind })) {
      results.push({ kind, status: 'existing' });
      continue;
    }
    if (kind === 'resend' && !get('INSIDER_TOKEN_SECRET')) {
      throw new IntegrationError('Set INSIDER_TOKEN_SECRET to the previous Insider signing value to keep existing links valid.');
    }
    const values = cleanConfig(kind, config);
    const secrets = cleanCredentials(kind, credentials);
    const encrypted = Object.fromEntries(Object.entries(secrets).filter(([, value]) => Boolean(value))
      .map(([field, value]) => [field, encryptCredential(kind, field, value)]));
    pending.push({
      _id: kind, config: values, credentials: encrypted, enabled: true, revision: randomUUID(),
    });
  }

  for (const entry of pending) {
    if (!apply) {
      results.push({ kind: entry._id, status: 'ready' });
      continue;
    }
    try {
      await IntegrationModel.create(entry);
      results.push({ kind: entry._id, status: 'imported' });
    } catch (error) {
      if ((error as { code?: number })?.code !== 11000) throw error;
      results.push({ kind: entry._id, status: 'existing' });
    }
  }
  return results;
}
