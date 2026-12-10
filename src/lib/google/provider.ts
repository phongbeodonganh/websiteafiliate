import 'server-only';

import { IntegrationError } from '@/lib/integrations/store';
import { googleScopes } from './scopes';

export { googleScopes } from './scopes';

export type GoogleScope = keyof typeof googleScopes;

export function hasScope(scopes: string[] = [], scope: GoogleScope) {
  return scopes.includes(googleScopes[scope]) || (scope === 'search-console' && scopes.includes(googleScopes.register));
}

export class GoogleAuthorizationError extends IntegrationError {
  constructor(public readonly reason: 'disconnected' | 'revoked' | 'scope' | 'client' | 'redirect' | 'identity' | 'denied' | 'client-user') {
    const messages = {
      disconnected: 'Connect your Google account in Integrations.',
      revoked: 'Google authorization expired or was revoked. Reconnect your account. External apps in Testing mode typically expire after seven days.',
      scope: 'Google did not grant the required permission. Reconnect and allow access for this feature.',
      client: 'Google rejected these OAuth credentials. Check the Web application Client ID and Client Secret.',
      redirect: 'Add the exact callback URL shown in Integrations to your Google OAuth client’s authorized redirect URIs.',
      identity: 'Choose the same Google account to continue domain verification.',
      denied: 'Google access was declined or blocked. Check the account and the OAuth app audience.',
      'client-user': 'Personal mode only allows the Google account that created the application.',
    };
    super(messages[reason], 403);
  }
}

export function googleOAuthErrorReason(code: unknown) {
  switch (code) {
    case 'invalid_client': case 'unauthorized_client': return 'client';
    case 'redirect_uri_mismatch': return 'redirect';
    case 'invalid_grant': case 'invalid_token': return 'revoked';
    case 'access_denied': return 'denied';
    case 'client_user_mismatch': return 'client-user';
    case 'invalid_scope': case 'insufficient_scope': return 'scope';
    default: return undefined;
  }
}

function providerDetails(error: unknown) {
  const value = error as {
    code?: unknown;
    response?: { status?: number; data?: { error?: string | { status?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] } } };
  } | null;
  const info = value?.response?.data?.error;
  return {
    status: Number(value?.response?.status ?? value?.code ?? 0),
    reasons: typeof info === 'string' ? [info] : [info?.status, ...info?.errors?.map((item) => item.reason) ?? [], ...info?.details?.map((item) => item.reason) ?? []],
  };
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
export const googleRequest = { timeout: 8_000, retry: false };

export async function readGoogle<T>(request: () => Promise<T>, feature: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      const reason = googleError(error, feature);
      if (attempt === 2 || (reason.status !== 429 && reason.status !== 502)) throw reason;
      await pause(150 * 2 ** attempt + Math.random() * 100);
    }
  }
}

export function googleError(error: unknown, feature: string) {
  if (error instanceof IntegrationError) return error;
  const { status, reasons } = providerDetails(error);
  for (const code of reasons) {
    const reason = googleOAuthErrorReason(code);
    if (reason) return new GoogleAuthorizationError(reason);
  }
  if (status === 401) return new GoogleAuthorizationError('revoked');
  if (reasons.some((reason) => ['SERVICE_DISABLED', 'accessNotConfigured', 'API_DISABLED'].includes(reason ?? ''))) {
    return new IntegrationError('Enable the ' + feature + ' API in the Google Cloud project for this OAuth client.', 403);
  }
  if (reasons.some((reason) => ['ACCESS_TOKEN_SCOPE_INSUFFICIENT', 'insufficientPermissions'].includes(reason ?? ''))) {
    return new GoogleAuthorizationError('scope');
  }
  if (status === 429 || reasons.some((reason) => ['rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded', 'RESOURCE_EXHAUSTED'].includes(reason ?? ''))) {
    return new IntegrationError(feature + ' quota was reached. Try again shortly.', 429);
  }
  if (status === 403) return new IntegrationError('Google denied access. Check the account’s permissions for ' + feature + '.', 403);
  if (status === 404) return new IntegrationError(feature + ' could not find the configured property or stream.', 404);
  if (status === 400) return new IntegrationError('Google rejected the ' + feature + ' request. Check the configuration and retry.', 400);
  return new IntegrationError(feature + ' is temporarily unavailable. Try again shortly.', 502);
}
