import { NextResponse } from 'next/server';
import { requireIntegrationAdmin } from '@/lib/integrations/admin';
import { IntegrationError } from '@/lib/integrations/store';
import { googleCallbackPath, googleSwitches, readGoogleConfiguration, type GoogleService } from '@/lib/google/config';
import { disconnectGoogle, flowCookie, flowTtlSeconds, startGoogleOAuth, testGoogleAccount } from '@/lib/google/oauth';
import { googleSettingsView, refreshAnalytics, refreshSearch, saveGoogleAccount, saveGoogleService, testGoogleReporting } from '@/lib/google/settings';
import { advanceGoogleVerification, authorizeVerificationStep, previewGoogleVerification } from '@/lib/google/verification';
import { basicVerificationAction, checkTrackingTag } from '@/lib/google/public-verification';
import { consumeRequest } from '@/lib/rateLimit';

function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

function failure(error: unknown) {
  if (error instanceof IntegrationError) return response({ status: 'error', message: error.message }, error.status);
  return response({ status: 'error', message: 'Could not complete the Google action. Try again.' }, 500);
}

export async function GET(req: Request) {
  try {
    await requireIntegrationAdmin(req);
    return response({ status: 'success', data: googleSettingsView(await readGoogleConfiguration()) });
  } catch (error) {
    return failure(error);
  }
}

const services = ['analytics', 'search-console'] as const;
const serviceName = (value: unknown): value is GoogleService => services.some((service) => service === value);

export async function POST(req: Request) {
  try {
    const admin = await requireIntegrationAdmin(req);
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body.action !== 'string') throw new IntegrationError('Invalid Google action.');
    if (['check-tracking', 'check-record', 'preview-record', 'apply-record', 'preview-verification', 'advance-verification'].includes(body.action)
      && !consumeRequest('google-verification:' + admin.userId, 20, 60_000).allowed) {
      throw new IntegrationError('Too many verification requests. Try again in a minute.', 429);
    }
    const config = await readGoogleConfiguration();
    let details = {};
    if (body.action === 'connect') {
      const { base, error } = config.deployment;
      if (!base) throw new IntegrationError(error === 'invalid'
        ? 'APP_BASE_URL must be an HTTPS origin or a localhost origin, without a path, query, or credentials.'
        : 'Set APP_BASE_URL in your hosting environment to the application origin before connecting Google.');
      const origin = req.headers.get('origin');
      if (origin && base.origin !== origin) {
        throw new IntegrationError('Open Integrations from the configured application base URL before connecting Google.');
      }
      const purpose = body.purpose ?? 'connect';
      if (purpose !== 'connect' && purpose !== 'verify' && purpose !== 'register') throw new IntegrationError('Invalid Google connection request.');
      if (purpose === 'verify' || purpose === 'register') await authorizeVerificationStep(config, purpose);
      if (body.service !== undefined && !serviceName(body.service)) throw new IntegrationError('Choose a Google service.');
      const enabled = services.filter((service) => googleSwitches(config.records[service]).reportingEnabled);
      const requested = body.service ? [body.service as GoogleService] : enabled.length ? enabled : [...services];
      const flow = await startGoogleOAuth(config.account, base, String(admin.userId), purpose, requested, body.renewConsent === true);
      const result = response({ status: 'success', data: { url: flow.url } });
      result.cookies.set(flowCookie, flow.browser, {
        maxAge: flowTtlSeconds, httpOnly: true, secure: flow.secure, sameSite: 'lax', path: googleCallbackPath,
      });
      return result;
    } else if (body.action === 'disconnect') {
      if (body.confirm !== true) throw new IntegrationError('Confirm that you want to disconnect Google reporting.');
      await disconnectGoogle(config.account);
    } else if (body.action === 'save-account' || body.action === 'save-service') {
      if (body.revision !== null && typeof body.revision !== 'string') throw new IntegrationError('Invalid Google settings revision.');
      if (body.action === 'save-account') {
        await saveGoogleAccount(config, body.revision, body);
      } else {
        if (!serviceName(body.service)) throw new IntegrationError('Choose a Google service.');
        const switches: Parameters<typeof saveGoogleService>[4] = {};
        for (const key of (body.service === 'analytics' ? ['reportingEnabled', 'trackingEnabled'] : ['reportingEnabled', 'verificationEnabled']) as (keyof typeof switches)[]) {
          if (body[key] !== undefined) {
            if (typeof body[key] !== 'boolean') throw new IntegrationError('Invalid Google settings switch.');
            switches[key] = body[key];
          }
        }
        await saveGoogleService(config.records[body.service], body.revision, body.config, body.serviceAccount, switches, body.confirmTracking === true, body.clearKey === true);
      }
    } else if (body.action === 'discover' || body.action === 'test') {
      if (body.action === 'discover') {
        if (config.method !== 'oauth' || !serviceName(body.service)) throw new IntegrationError('Connect a personal Google account to discover properties.');
        const selected = typeof body.selected === 'string' ? body.selected : undefined;
        details = body.service === 'analytics' ? await refreshAnalytics(config, selected) : await refreshSearch(config, selected);
      } else if (body.service === 'account') {
        if (config.method !== 'oauth') throw new IntegrationError('Select a Google service to test Service Account reporting.');
        await testGoogleAccount(config.account);
        details = { message: 'Google confirmed this account’s authorization.' };
      } else {
        if (!serviceName(body.service)) throw new IntegrationError('Choose a Google service.');
        details = await testGoogleReporting(config, body.service);
      }
    } else if (body.action === 'check-tracking') {
      const record = config.records.analytics;
      if (!googleSwitches(record).trackingEnabled) throw new IntegrationError('Enable website tracking before checking the tag.');
      details = await checkTrackingTag(config.site, record.config.measurementId);
    } else if (body.action === 'check-record' || body.action === 'preview-record' || body.action === 'apply-record') {
      if (typeof body.revision !== 'string') throw new IntegrationError('Save the ownership verification configuration first.');
      details = await basicVerificationAction(body.revision, body.action, typeof body.approval === 'string' ? body.approval : '');
    } else if (body.action === 'preview-verification') {
      if (body.token !== undefined && (typeof body.token !== 'string' || body.token.length > 560)) throw new IntegrationError('Enter the TXT record from Google Search Console.');
      details = await previewGoogleVerification(config, body.token);
    } else if (body.action === 'advance-verification') {
      if (typeof body.id !== 'string') throw new IntegrationError('Prepare the TXT record first.');
      details = await advanceGoogleVerification(config, body.id, typeof body.approval === 'string' ? body.approval : undefined);
    } else {
      throw new IntegrationError('Invalid Google action.');
    }
    return response({ status: 'success', data: { ...details, settings: googleSettingsView(await readGoogleConfiguration()) } });
  } catch (error) {
    return failure(error);
  }
}
