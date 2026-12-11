import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireIntegrationAdmin } from '@/lib/integrations/admin';
import { checkCloudflare, cloudflareAccess, cloudflareSettings, cloudflareSources, consolidateCloudflare, removeVerifiedCloudflareDuplicates, saveCloudflare, selectCloudflareSource } from '@/lib/integrations/cloudflare';
import { listCloudflareZones } from '@/lib/integrations/dns';
import { integrationKinds, isIntegrationKind } from '@/lib/integrations/fields';
import { runGoogleAction } from '@/lib/integrations/google-actions';
import { integrationActions, runResendAction, type IntegrationAction } from '@/lib/integrations/resend-actions';
import { credential, IntegrationError, integrationView, readIntegration, saveIntegration, withIntegrationOperation } from '@/lib/integrations/store';
import { consumeRequest } from '@/lib/rateLimit';

function respond(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

function failure(error: unknown) {
  if (error instanceof IntegrationError) return respond({ status: 'error', message: error.message }, error.status);
  return respond({ status: 'error', message: 'Could not complete the integration action. Try again.' }, 500);
}

export async function GET(req: Request) {
  try {
    await requireIntegrationAdmin(req);
    await consolidateCloudflare();
    const data = await Promise.all(integrationKinds.map(async (kind) => kind === 'cloudflare'
      ? cloudflareSettings() : integrationView(await readIntegration(kind, true), kind)));
    return respond({ status: 'success', data });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireIntegrationAdmin(req);
    const body = await req.json().catch(() => null);
    if (!body || !isIntegrationKind(body.kind) || !(body.revision === null || typeof body.revision === 'string')) {
      throw new IntegrationError('Invalid integration request.');
    }
    const { kind, revision } = body;
    if (body.action !== 'save' && !consumeRequest('integrations:' + admin.userId, 60, 60_000).allowed) {
      throw new IntegrationError('Too many integration requests. Try again in a minute.', 429);
    }
    if (kind === 'cloudflare') {
      const { action } = body;
      if (action === 'save') {
        await saveCloudflare(revision, body.credentials?.apiToken);
      } else if (action === 'select-legacy') {
        const source = cloudflareSources.find((candidate) => candidate === body.source);
        if (!source || revision !== null) throw new IntegrationError('Choose a legacy Cloudflare credential.');
        const token = await selectCloudflareSource(source);
        const checked = await checkCloudflare(token, '');
        const saved = await saveCloudflare(null, token);
        if (saved) await withIntegrationOperation('cloudflare', saved.revision, async (_, update) => {
          await update({ cloudflareCheck: checked, validation: 'valid', lastValidatedAt: checked.checkedAt });
          await removeVerifiedCloudflareDuplicates(token);
        });
      } else if (action === 'zones') {
        const access = await cloudflareAccess();
        if (!access) throw new IntegrationError('Configure Cloudflare first.');
        const zones = await listCloudflareZones(access.token);
        return respond({ status: 'success', data: { zones: zones.map(({ name, id }) => ({ name, id })) } });
      } else if (action === 'validate' && revision) {
        const domain = (await cloudflareSettings()).defaultDomain;
        await withIntegrationOperation('cloudflare', revision, async (record, update) => {
          if (!record.enabled) throw new IntegrationError('Save the Cloudflare token to reconnect.');
          try {
            const token = credential(record, 'apiToken');
            const checked = await checkCloudflare(token, domain);
            await update({ cloudflareCheck: checked, validation: 'valid', lastValidatedAt: checked.checkedAt, lastError: '' });
            await removeVerifiedCloudflareDuplicates(token);
          } catch (error) {
            await update({ validation: 'error', lastError: error instanceof IntegrationError ? error.message : 'Cloudflare connection test failed.' });
            throw error;
          }
        });
      } else if (action === 'disable' && revision && body.confirm === true) {
        await withIntegrationOperation('cloudflare', revision, async (_, update) => {
          await update({ enabled: false, revision: randomUUID(), validation: 'unchecked', lastError: '' });
        });
      } else {
        throw new IntegrationError('Save a Cloudflare credential before running this action.');
      }
      return respond({ status: 'success', data: { integration: await cloudflareSettings() } });
    }
    if (body.action === 'save') {
      const record = await saveIntegration(kind, revision, body.config, body.credentials, body.clearCredentials);
      return respond({ status: 'success', data: { integration: integrationView(record, kind) } });
    }
    const action = integrationActions.find((value): value is IntegrationAction => value === body.action);
    if (!action || !revision) throw new IntegrationError('Save the configuration before running this action.');
    const approval = typeof body.approval === 'string' ? body.approval : '';
    const preview = await withIntegrationOperation(kind, revision, async (record, update) => {
      if (action === 'disable') {
        await update({ enabled: false, previewHash: '', revision: randomUUID() });
        return;
      }
      try {
        const run = kind === 'resend' ? runResendAction : runGoogleAction;
        const result = await run(record, action, update, approval);
        if (action === 'enable') await update({ enabled: true, revision: randomUUID(), previewHash: '' });
        return result;
      } catch (error) {
        await update({
          lastError: error instanceof IntegrationError ? error.message : 'The action failed. Check the configuration and try again.',
          ...(action === 'validate' ? { validation: 'error', lastValidatedAt: new Date() } : { provisioning: 'error' }),
        });
        throw error;
      }
    });
    const integration = integrationView(await readIntegration(kind, true), kind);
    return respond({ status: 'success', data: { integration, ...(preview ? { preview } : {}) } });
  } catch (error) {
    return failure(error);
  }
}
