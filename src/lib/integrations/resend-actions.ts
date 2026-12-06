import { applyDnsPreview, dnsPreviewHash } from './dns';
import { provisionResendWebhook, requestResendVerification, resendDns, resendDomainsVerified, validateResend } from './resend-provisioning';
import { IntegrationError, type IntegrationRecord } from './store';

export const integrationActions = ['validate', 'preview', 'provision', 'check', 'enable', 'disable'] as const;
export type IntegrationAction = typeof integrationActions[number];
export type UpdateIntegration = (patch: Partial<IntegrationRecord>) => Promise<void>;

export async function runResendAction(
  record: IntegrationRecord, action: Exclude<IntegrationAction, 'disable'>, update: UpdateIntegration, approval: string,
) {
  if (action === 'validate') {
    await validateResend(record);
    await update({ validation: 'valid', lastValidatedAt: new Date(), lastError: '' });
    return;
  }

  if (action === 'preview' && record.validation !== 'valid') {
    throw new IntegrationError('Validate the credentials before generating a DNS preview.');
  }
  if (action === 'provision' && (!approval || approval !== record.previewHash)) {
    throw new IntegrationError('Review and confirm the current DNS preview before provisioning.', 409);
  }

  const { domains, changes, apiKey, cloudflareToken } = await resendDns(record, action === 'preview');
  if (action === 'preview') {
    const hash = dnsPreviewHash(record, changes);
    await update({ provisioning: 'preview', previewHash: hash, lastError: '' });
    return { changes, approval: hash };
  }

  if (action === 'provision') {
    await applyDnsPreview(cloudflareToken, record, changes, approval);
    const credentials = await provisionResendWebhook(record, apiKey, true);
    await update({ credentials, provisioning: 'pending', previewHash: '', lastError: '' });
    await requestResendVerification(record, apiKey, domains);
    if (resendDomainsVerified(domains)) await update({ provisioning: 'ready' });
    return;
  }

  if (changes.some(({ action: change }) => change !== 'keep') || !resendDomainsVerified(domains)) {
    if (action === 'enable') throw new IntegrationError('Apply the required DNS records and wait for Resend to verify the configured domains.');
    await update({ provisioning: 'pending', lastError: '' });
    return;
  }

  if (action === 'enable' && record.validation !== 'valid') {
    throw new IntegrationError('Validate the credentials before enabling Resend.');
  }
  const credentials = await provisionResendWebhook(record, apiKey, false);
  await update({ credentials, provisioning: 'ready', lastError: '', lastValidatedAt: new Date() });
}
