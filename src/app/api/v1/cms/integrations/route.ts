import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { UserModel } from '@/lib/db/models';
import { integrationKinds, isIntegrationKind } from '@/lib/integrations/fields';
import { runGoogleAction } from '@/lib/integrations/google-actions';
import { integrationActions, runResendAction, type IntegrationAction } from '@/lib/integrations/resend-actions';
import { IntegrationError, integrationView, readIntegration, saveIntegration, withIntegrationOperation } from '@/lib/integrations/store';

function respond(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function requireAdmin(req: Request) {
  const user = await getAuthUser(req);
  if (!user) throw new IntegrationError('Sign in to manage integrations.', 401);
  // Check the current role because existing sessions carry a role claim.
  if (!await UserModel.exists({ _id: String(user.userId), role: 'admin', status: 'active' })) {
    throw new IntegrationError('Only administrators can manage integrations.', 403);
  }
}

function failure(error: unknown) {
  if (error instanceof IntegrationError) return respond({ status: 'error', message: error.message }, error.status);
  return respond({ status: 'error', message: 'Could not complete the integration action. Try again.' }, 500);
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const data = await Promise.all(integrationKinds.map(async (kind) => integrationView(await readIntegration(kind, true), kind)));
    return respond({ status: 'success', data });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin(req);
    const body = await req.json().catch(() => null);
    if (!body || !isIntegrationKind(body.kind) || !(body.revision === null || typeof body.revision === 'string')) {
      throw new IntegrationError('Invalid integration request.');
    }
    const { kind, revision } = body;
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
