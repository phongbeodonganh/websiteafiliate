import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { IntegrationKind } from './fields';

function masterKey() {
  const value = process.env.INTEGRATIONS_MASTER_KEY?.trim() ?? '';
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error('Set INTEGRATIONS_MASTER_KEY to a 32-byte hex key on the server.');
  }
  return Buffer.from(value, 'hex');
}

export function encryptCredential(kind: IntegrationKind, field: string, value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', masterKey(), iv);
  cipher.setAAD(Buffer.from('integration:v1:' + kind + ':' + field));
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
}

export function decryptCredential(kind: IntegrationKind, field: string, value: string) {
  const [version, iv, tag, encrypted, extra] = value.split('.');
  if (version !== 'v1' || !iv || !tag || !encrypted || extra !== undefined) {
    throw new Error('Stored integration credential is invalid.');
  }
  const decipher = createDecipheriv('aes-256-gcm', masterKey(), Buffer.from(iv, 'base64url'), { authTagLength: 16 });
  decipher.setAAD(Buffer.from('integration:v1:' + kind + ':' + field));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]).toString('utf8');
}
