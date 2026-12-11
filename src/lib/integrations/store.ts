import { createPrivateKey, randomUUID } from 'node:crypto';
import mongoose, { Schema } from 'mongoose';
import { connectToDatabase } from '@/lib/db/mongodb';
import { decryptCredential, encryptCredential } from './credentials';
import { integrationFields, isDomain, isMailbox, isMeasurementId, isVerificationToken, isZoneId, propertyUrl, searchDnsRecord, searchPropertyId, senderDomain, type IntegrationKind, type IntegrationValues } from './fields';

export type ProvisioningStatus = 'idle' | 'preview' | 'pending' | 'ready' | 'error';
export interface OAuthFlow {
  stateHash: string;
  browserHash: string;
  adminId: string;
  verifier: string;
  redirectUri: string;
  scopes: string[];
  expiresAt: Date;
  purpose: 'connect' | 'verify' | 'register';
}

export interface GoogleGrant {
  subject: string;
  email: string;
  scopes: string[];
  connectedAt: Date;
  lastConnectedAt: Date;
  accessExpiresAt: Date;
  revoked?: boolean;
}

export interface GoogleVerification {
  id: string;
  subject: string;
  domain: string;
  token: string;
  mode: 'automatic' | 'manual';
  stage: 'preview' | 'approved' | 'dns-saved' | 'verified' | 'connected';
  zoneId: string;
  dnsAction: 'add' | 'keep' | 'conflict';
  cloudflareVersion?: string;
  ownershipVerified?: boolean;
}

export interface IntegrationRecord {
  _id: IntegrationKind;
  enabled: boolean;
  config: IntegrationValues;
  credentials?: IntegrationValues;
  sharedServiceAccount?: string;
  reportingEnabled?: boolean;
  trackingEnabled?: boolean;
  verificationEnabled?: boolean;
  verificationCheck?: { status: 'awaiting' | 'detected' | 'verified' | 'error'; checkedAt: Date };
  cloudflareCheck?: { zone?: { id: string; name: string }; permissions: string[]; checkedAt: Date };
  ignoreLegacyKey?: boolean;
  grant?: GoogleGrant;
  oauthFlow?: OAuthFlow;
  googleVerification?: GoogleVerification;
  revision: string;
  validation: 'unchecked' | 'valid' | 'error';
  provisioning: ProvisioningStatus;
  lastValidatedAt?: Date | null;
  lastError?: string;
  previewHash?: string;
  createdRecords: Array<{ zoneId: string; id: string }>;
  operation?: { id: string; expiresAt: Date };
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<IntegrationRecord>({
  _id: { type: String, required: true },
  enabled: { type: Boolean, default: false },
  config: { type: Schema.Types.Mixed, default: {} },
  credentials: { type: Schema.Types.Mixed, default: {}, select: false },
  reportingEnabled: Boolean,
  trackingEnabled: Boolean,
  verificationEnabled: Boolean,
  verificationCheck: Schema.Types.Mixed,
  cloudflareCheck: Schema.Types.Mixed,
  ignoreLegacyKey: Boolean,
  grant: { type: Schema.Types.Mixed, select: false },
  oauthFlow: { type: Schema.Types.Mixed, select: false },
  googleVerification: { type: Schema.Types.Mixed, select: false },
  revision: { type: String, required: true },
  validation: { type: String, default: 'unchecked' },
  provisioning: { type: String, default: 'idle' },
  lastValidatedAt: Date,
  lastError: String,
  previewHash: { type: String, select: false },
  createdRecords: [{ _id: false, zoneId: String, id: String }],
  operation: { type: { _id: false, id: String, expiresAt: Date }, select: false },
}, { timestamps: true, minimize: false });

export const IntegrationModel = (mongoose.models.RuntimeIntegration as mongoose.Model<IntegrationRecord> | undefined)
  ?? mongoose.model<IntegrationRecord>('RuntimeIntegration', schema);

export class IntegrationError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
  }
}

export const changed = () => new IntegrationError('Configuration changed or another action is running. Reload and try again.', 409);

export async function readIntegration(kind: IntegrationKind, privateFields = false) {
  await connectToDatabase();
  const query = IntegrationModel.findById(kind);
  if (privateFields) query.select('+credentials +previewHash +operation +grant +oauthFlow +googleVerification');
  return query.lean().exec();
}

export async function readEnabledIntegration(kind: IntegrationKind, includeCredentials = false) {
  await connectToDatabase();
  const query = IntegrationModel.findOne({ _id: kind, enabled: true });
  if (includeCredentials) query.select('+credentials');
  return query.lean().exec();
}

export function credential(record: Pick<IntegrationRecord, '_id' | 'credentials'>, field: string) {
  const value = record.credentials?.[field];
  if (!value) return '';
  try {
    return decryptCredential(record._id, field, value);
  } catch {
    throw new IntegrationError('Cannot unlock saved credentials. Set INTEGRATIONS_MASTER_KEY to the key originally used by this database.', 503);
  }
}

export function integrationView(record: IntegrationRecord | null, kind: IntegrationKind) {
  return {
    kind,
    config: record?.config ?? {},
    credentials: Object.fromEntries(integrationFields[kind].secrets.map((name) => [name, Boolean(record?.credentials?.[name])])),
    revision: record?.revision ?? null,
    enabled: record?.enabled ?? false,
    validation: record?.validation ?? 'unchecked',
    provisioning: record?.provisioning ?? 'idle',
    lastValidatedAt: record?.lastValidatedAt ?? null,
    lastError: record?.lastError ?? '',
    busy: Boolean(record?.operation && record.operation.expiresAt > new Date()),
  };
}

export function parseServiceAccount(value: string): { client_email: string; private_key: string } {
  try {
    const raw = value.startsWith('{') ? value : Buffer.from(value, 'base64').toString('utf8');
    const { type, client_email, private_key } = JSON.parse(raw);
    if ((type === undefined || type === 'service_account') && typeof client_email === 'string' && isMailbox(client_email)
      && typeof private_key === 'string' && /^-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----\s*$/.test(private_key)) {
      return { client_email, private_key };
    }
  } catch {
    // Avoid including parser errors or credential material in responses.
  }
  throw new IntegrationError('Enter a valid Google service account JSON key.');
}

function readFields(input: unknown, allowed: readonly string[], maxLength: number): IntegrationValues {
  if (input == null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) throw new IntegrationError('Invalid configuration fields.');
  return Object.fromEntries(Object.entries(input).map(([key, value]) => {
    if (!allowed.includes(key) || typeof value !== 'string' || value.length > maxLength) {
      throw new IntegrationError('Invalid configuration fields.');
    }
    return [key, value.trim()];
  }));
}

export function cleanConfig(kind: IntegrationKind, config: IntegrationValues) {
  const values = readFields(config, integrationFields[kind].values, 2048);
  const requireFormat = (field: string, valid: boolean, message: string) => {
    if (values[field] && !valid) throw new IntegrationError(message);
  };
  requireFormat('zoneId', isZoneId(values.zoneId ?? ''), 'Enter a 32-character Cloudflare Zone ID.');
  if (values.zoneId) values.zoneId = values.zoneId.toLowerCase();
  if (kind === 'resend') {
    requireFormat('dnsMode', ['automatic', 'manual'].includes(values.dnsMode), 'Choose automatic or manual DNS.');
    for (const field of ['sendingZoneId', 'receivingZoneId']) {
      requireFormat(field, isZoneId(values[field] ?? ''), 'Enter a 32-character Cloudflare Zone ID.');
      if (values[field]) values[field] = values[field].toLowerCase();
    }
    for (const field of ['sendingDomain', 'receivingDomain']) {
      if (values[field]) values[field] = values[field].toLowerCase();
      requireFormat(field, isDomain(values[field] ?? ''), 'Enter a valid sending or receiving domain.');
    }
    requireFormat('from', Boolean(senderDomain(values.from ?? '')), 'Enter a valid sender email or name and email.');
    requireFormat('replyTo', isMailbox(values.replyTo ?? ''), 'Enter a valid reply-to email address.');
    if (values.sendingDomain && values.from && senderDomain(values.from) !== values.sendingDomain) {
      throw new IntegrationError('The sender address must use the sending domain.');
    }
    if (values.webhookOrigin) {
      const origin = propertyUrl(values.webhookOrigin, true);
      if (!origin) throw new IntegrationError('Enter the public HTTPS site origin for the webhook.');
      values.webhookOrigin = origin;
    }
  }
  if (kind === 'search-console') {
    requireFormat('propertyType', ['domain', 'url-prefix'].includes(values.propertyType), 'Select a Search Console property type.');
    requireFormat('method', ['dns', 'meta'].includes(values.method), 'Select a verification method.');
    if (values.propertyType === 'domain' && values.method === 'meta') {
      throw new IntegrationError('Use DNS verification for a Domain property.');
    }
    if (values.property) {
      values.property = values.propertyType === 'domain'
        ? values.property.toLowerCase().replace(/^sc-domain:/, '')
        : propertyUrl(values.property);
      if (!values.property || (values.propertyType === 'domain' && !isDomain(values.property))) {
        throw new IntegrationError('Enter a valid Search Console domain or URL prefix.');
      }
    }
    if (values.reportingProperty) {
      values.reportingProperty = searchPropertyId(values.reportingProperty);
      if (!values.reportingProperty) throw new IntegrationError('Enter a valid Search Console reporting property.');
    }
    if (values.method === 'dns') {
      const type = values.dnsType || 'TXT';
      if (!['TXT', 'CNAME'].includes(type)) throw new IntegrationError('Select TXT or CNAME.');
      if (values.dnsName && !/^@$|^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.?$/i.test(values.dnsName)) {
        throw new IntegrationError('Enter the DNS record name Google provided.');
      }
      if (values.token && type === 'TXT') values.token = values.token.replace(/^google-site-verification=/, '');
      requireFormat('token', type === 'TXT' ? isVerificationToken(values.token ?? '') : isDomain((values.token ?? '').replace(/\.$/, '')), 'Enter the DNS record value from Google.');
      if (values.property && values.token && !searchDnsRecord(values)) {
        throw new IntegrationError('The DNS record name must be within the property domain.');
      }
    } else {
      if (values.token?.startsWith('<')) {
        const match = /^<meta\s+(?:name\s*=\s*(["'])google-site-verification\1\s+content\s*=\s*(["'])([\w-]+)\2|content\s*=\s*(["'])([\w-]+)\4\s+name\s*=\s*(["'])google-site-verification\6)\s*\/?\s*>$/i.exec(values.token);
        values.token = match?.[3] ?? match?.[5] ?? '!';
      }
      requireFormat('token', isVerificationToken(values.token ?? ''), 'Paste the Google site verification meta tag or its content value.');
    }
  }
  if (kind === 'analytics') {
    requireFormat('measurementId', isMeasurementId(values.measurementId ?? ''), 'Enter a valid GA4 Measurement ID.');
    requireFormat('propertyId', /^\d{1,20}$/.test(values.propertyId ?? ''), 'Enter a numeric GA4 property ID.');
  }
  return values;
}

export function cleanCredentials(kind: IntegrationKind, input: unknown) {
  const values = readFields(input, integrationFields[kind].secrets, 24000);
  if (values.serviceAccount) {
    const account = parseServiceAccount(values.serviceAccount);
    try {
      if (createPrivateKey(account.private_key).asymmetricKeyType !== 'rsa') throw new Error();
    } catch {
      throw new IntegrationError('The Service Account JSON does not contain a valid RSA private key.');
    }
    values.serviceAccount = JSON.stringify(account);
  }
  if (values.webhookSecret && !/^whsec_[A-Za-z0-9+/=_-]{12,}$/.test(values.webhookSecret)) {
    throw new IntegrationError('Enter a valid Resend webhook signing secret.');
  }
  return values;
}

export function requireFields(record: IntegrationRecord, values: string[], secrets: string[]) {
  const missing = [...values.filter((field) => !record.config[field]), ...secrets.filter((field) => !record.credentials?.[field])];
  if (missing.length) throw new IntegrationError('Complete these fields: ' + missing.join(', ') + '.');
}

export function unlocked() {
  return { $or: [{ operation: { $exists: false } }, { 'operation.expiresAt': { $lte: new Date() } }] };
}

type GoogleOptions = Pick<IntegrationRecord, 'reportingEnabled' | 'trackingEnabled' | 'verificationEnabled'>;

export async function saveIntegration(
  kind: IntegrationKind, revision: string | null, config: unknown, secrets: unknown,
  clearCredentials: unknown = [], googleOptions?: GoogleOptions, enable = false,
) {
  const previous = await readIntegration(kind, true);
  if ((previous?.revision ?? null) !== revision) throw changed();
  const configPatch = readFields(config, integrationFields[kind].values, 2048);
  const merged = { ...previous?.config, ...configPatch };
  if (kind === 'search-console' && merged.propertyType) {
    if (!merged.method || (configPatch.propertyType && configPatch.propertyType !== previous?.config.propertyType && !configPatch.method)) {
      merged.method = merged.propertyType === 'domain' ? 'dns' : 'meta';
    }
  }
  const input = cleanConfig(kind, merged);
  const encrypted = { ...previous?.credentials };
  if (!Array.isArray(clearCredentials) || clearCredentials.some((field) => field !== 'serviceAccount' || !['analytics', 'search-console', 'google-account'].includes(kind))) {
    throw new IntegrationError('Invalid credentials to remove.');
  }
  for (const field of clearCredentials) delete encrypted[field];
  for (const [field, value] of Object.entries(cleanCredentials(kind, secrets))) {
    if (!value || clearCredentials.includes(field) || (previous && encrypted[field] && credential(previous, field) === value)) continue;
    try {
      encrypted[field] = encryptCredential(kind, field, value);
    } catch {
      throw new IntegrationError('Set INTEGRATIONS_MASTER_KEY on the server to a 64-character hex key before saving credentials.', 503);
    }
  }
  if (previous && JSON.stringify(input) === JSON.stringify(previous.config)
    && JSON.stringify(encrypted) === JSON.stringify(previous.credentials)
    && (!enable || previous.enabled)
    && Object.entries(googleOptions ?? {}).every(([key, value]) => previous[key as keyof GoogleOptions] === value)
    && (!clearCredentials.length || previous.ignoreLegacyKey)) return previous;

  const update = {
    config: input, credentials: encrypted, enabled: enable || (googleOptions ? previous?.enabled ?? false : false), revision: randomUUID(),
    ...googleOptions, ...(clearCredentials.length ? { ignoreLegacyKey: true } : {}),
    validation: 'unchecked' as const, provisioning: 'idle' as const, lastValidatedAt: null, lastError: '',
  };
  if (!previous) {
    try {
      await IntegrationModel.create({ _id: kind, ...update });
    } catch (error) {
      if ((error as { code?: number })?.code === 11000) throw changed();
      throw error;
    }
  } else {
    const resetGrant = kind === 'google-account' && (input.clientId !== previous.config.clientId || encrypted.clientSecret !== previous.credentials?.clientSecret);
    if (resetGrant) {
      delete encrypted.refreshToken;
      delete encrypted.accessToken;
    }
    const resetVerification = kind === 'search-console' && (
      ['propertyType', 'property', 'method', 'token', 'dnsType', 'dnsName'].some((name) => input[name] !== previous.config[name])
      || googleOptions?.verificationEnabled !== undefined
        && googleOptions.verificationEnabled !== (previous.verificationEnabled ?? (previous.enabled && Boolean(previous.config.token)))
    );
    const result = await IntegrationModel.updateOne(
      { _id: kind, revision, ...unlocked() },
      { $set: update, $unset: {
        previewHash: '', operation: '',
        ...(kind === 'cloudflare' ? { cloudflareCheck: '' } : {}),
        ...(resetVerification ? { verificationCheck: '', googleVerification: '' } : {}),
        ...(kind === 'google-account' ? { oauthFlow: '' } : {}), ...(resetGrant ? { grant: '' } : {}),
      } },
    ).exec();
    if (!result.matchedCount) throw changed();
  }
  return readIntegration(kind, true);
}

export async function withIntegrationOperation<T>(
  kind: IntegrationKind,
  revision: string,
  run: (record: IntegrationRecord, update: (patch: Partial<IntegrationRecord>) => Promise<void>) => Promise<T>,
) {
  await connectToDatabase();
  const id = randomUUID();
  const filter = { _id: kind, 'operation.id': id };
  const record = await IntegrationModel.findOneAndUpdate(
    { _id: kind, revision, ...unlocked() },
    { $set: { operation: { id, expiresAt: new Date(Date.now() + 300_000) } } },
    { returnDocument: 'after' },
  ).select('+credentials +previewHash +operation +grant +googleVerification').lean().exec();
  if (!record) throw changed();
  const update = async (patch: Partial<IntegrationRecord>) => {
    const result = await IntegrationModel.updateOne(filter, { $set: patch }).exec();
    if (!result.matchedCount) throw changed();
  };
  try {
    return await run(record, update);
  } finally {
    await IntegrationModel.updateOne(filter, { $unset: { operation: '' } }).exec();
  }
}

export async function renewIntegrationOperation(record: IntegrationRecord) {
  const now = new Date();
  const result = await IntegrationModel.updateOne(
    { _id: record._id, 'operation.id': record.operation?.id, 'operation.expiresAt': { $gt: now } },
    { $set: { 'operation.expiresAt': new Date(now.getTime() + 300_000) } },
  ).exec();
  if (!result.matchedCount) throw changed();
}

export async function addCreatedRecord(record: IntegrationRecord, zoneId: string, id: string) {
  const result = await IntegrationModel.updateOne(
    { _id: record._id, revision: record.revision, 'operation.id': record.operation?.id },
    { $addToSet: { createdRecords: { zoneId, id } } },
  ).exec();
  if (!result.matchedCount) throw changed();
}
