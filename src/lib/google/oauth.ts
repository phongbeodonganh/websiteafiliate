import 'server-only';

import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { google } from 'googleapis';
import { UserModel } from '@/lib/db/models';
import { decryptCredential, encryptCredential } from '@/lib/integrations/credentials';
import { changed, credential, IntegrationError, IntegrationModel, readIntegration, unlocked, withIntegrationOperation, type IntegrationRecord, type OAuthFlow } from '@/lib/integrations/store';
import { googleRedirectUri, readGoogleConfiguration, type GoogleService } from './config';
import { GoogleAuthorizationError, googleError, googleRequest, googleScopes, hasScope, readGoogle, type GoogleScope } from './provider';

const accountKind = 'google-account';
export const flowTtlSeconds = 600;
export const flowCookie = 'google-insights-flow';
const hash = (value: string) => createHash('sha256').update(value).digest('base64url');
const random = () => randomBytes(32).toString('base64url');
const tokenSet = (value = '') => value.split(/\s+/).filter(Boolean);

function clientFor(account: IntegrationRecord, redirectUri?: string) {
  const secret = credential(account, 'clientSecret');
  if (!secret || !account.config.clientId) throw new GoogleAuthorizationError('client');
  return new google.auth.OAuth2({
    clientId: account.config.clientId, clientSecret: secret, redirectUri,
    transporterOptions: { ...googleRequest, retryConfig: { retry: 0 } },
  });
}

export async function startGoogleOAuth(
  account: IntegrationRecord | null, site: URL | null, adminId: string, purpose: OAuthFlow['purpose'],
  services: GoogleService[], renewConsent = false,
) {
  const redirectUri = googleRedirectUri(site);
  if (!redirectUri) throw new IntegrationError('Set a valid HTTPS canonical website URL before connecting Google.');
  if (!account || account.config.method !== 'oauth') throw new GoogleAuthorizationError('disconnected');
  const client = clientFor(account, redirectUri);
  const required: GoogleScope[] = purpose === 'connect' ? services : [purpose];
  const scopes = ['openid', 'email', ...required.map((scope) => googleScopes[scope])];
  const state = random();
  const browser = random();
  const verifier = random();
  const url = new URL(client.generateAuthUrl({
    access_type: 'offline', include_granted_scopes: true, scope: scopes, state,
    ...(!account.grant || account.grant.revoked || renewConsent ? { prompt: 'consent' } : {}),
    ...(account.grant?.email && purpose !== 'connect' ? { login_hint: account.grant.email } : {}),
  }));
  url.searchParams.set('code_challenge', hash(verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('nonce', state);
  const oauthFlow: OAuthFlow = {
    stateHash: hash(state), browserHash: hash(browser), adminId,
    verifier: encryptCredential(accountKind, 'codeVerifier', verifier), redirectUri,
    scopes: required, purpose, expiresAt: new Date(Date.now() + flowTtlSeconds * 1000),
  };
  const result = await IntegrationModel.updateOne({ _id: accountKind, revision: account.revision, ...unlocked() }, { $set: { oauthFlow } }).exec();
  if (!result.matchedCount) throw changed();
  return { url: url.href, browser, secure: site?.protocol === 'https:' };
}

export async function completeGoogleOAuth(params: URLSearchParams, browser: string, redirectUri: string) {
  const state = params.get('state') ?? '';
  if (!/^[\w-]{43}$/.test(state) || !/^[\w-]{43}$/.test(browser)) return 'state';
  const account = await IntegrationModel.findOneAndUpdate({
    _id: accountKind, 'config.method': 'oauth', 'oauthFlow.stateHash': hash(state), 'oauthFlow.browserHash': hash(browser),
    'oauthFlow.expiresAt': { $gt: new Date() }, 'oauthFlow.redirectUri': redirectUri,
  }, { $unset: { oauthFlow: '' } }, { returnDocument: 'before' }).select('+credentials +grant +oauthFlow').lean().exec();
  const flow = account?.oauthFlow;
  if (!account || !flow || !await UserModel.exists({ _id: flow.adminId, role: 'admin', status: 'active' })) return 'state';
  if (params.has('error')) return params.get('error') === 'access_denied' ? 'denied' : 'failed';
  const code = params.get('code');
  if (!code || code.length > 2048) return 'state';

  try {
    const client = clientFor(account, redirectUri);
    const codeVerifier = decryptCredential(accountKind, 'codeVerifier', flow.verifier);
    const { tokens } = await client.getToken({ code, codeVerifier, redirect_uri: redirectUri });
    if (!tokens.id_token || !tokens.access_token || !tokens.expiry_date) return 'failed';
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: account.config.clientId });
    const profile = ticket.getPayload();
    if (!profile?.sub || !profile.email || !profile.email_verified || profile.nonce !== state) return 'identity';
    const sameAccount = account.grant?.subject === profile.sub;
    const scopes = tokenSet(tokens.scope);
    if (flow.purpose !== 'connect' && !sameAccount) return 'identity';
    const granted = flow.scopes.filter((scope) => hasScope(scopes, scope as GoogleScope));
    if (!granted.length || (granted.length < flow.scopes.length && (account.grant || flow.purpose !== 'connect'))) return 'scope';
    const refreshToken = tokens.refresh_token || (sameAccount && !account.grant?.revoked ? credential(account, 'refreshToken') : '');
    if (!refreshToken) return 'offline';
    const now = new Date();
    const result = await IntegrationModel.updateOne({ _id: accountKind, revision: account.revision, ...unlocked() }, {
      $set: {
        revision: randomUUID(),
        'credentials.refreshToken': encryptCredential(accountKind, 'refreshToken', refreshToken),
        'credentials.accessToken': encryptCredential(accountKind, 'accessToken', tokens.access_token),
        grant: {
          subject: profile.sub, email: profile.email, scopes,
          connectedAt: sameAccount ? account.grant?.connectedAt ?? now : now,
          lastConnectedAt: now, accessExpiresAt: new Date(tokens.expiry_date),
        },
      },
      $unset: { oauthFlow: '' },
    }).exec();
    return result.matchedCount ? flow.purpose : 'changed';
  } catch (error) {
    const reason = googleError(error, 'Google authorization');
    return reason instanceof GoogleAuthorizationError ? reason.reason : 'failed';
  }
}

function assertGrant(account: IntegrationRecord | null, scope: GoogleScope): asserts account is IntegrationRecord {
  if (!account?.grant || !account.credentials?.refreshToken) throw new GoogleAuthorizationError('disconnected');
  if (account.grant.revoked) throw new GoogleAuthorizationError('revoked');
  if (!hasScope(account.grant.scopes, scope)) throw new GoogleAuthorizationError('scope');
}

function cachedToken(account: IntegrationRecord) {
  return (account.grant?.accessExpiresAt.getTime() ?? 0) > Date.now() + 60_000 ? credential(account, 'accessToken') : '';
}

const refreshes = new Map<string, Promise<string>>();

async function refresh(account: IntegrationRecord, scope: GoogleScope) {
  for (let attempt = 0; attempt < 18; attempt++) {
    const current = await readIntegration(accountKind, true);
    if (current?.revision !== account.revision) throw changed();
    assertGrant(current, scope);
    const cached = cachedToken(current);
    if (cached) return cached;
    if (!current.operation || current.operation.expiresAt <= new Date()) {
      try {
        return await withIntegrationOperation(accountKind, account.revision, async (locked, update) => {
          assertGrant(locked, scope);
          const fresh = cachedToken(locked);
          if (fresh) return fresh;
          const client = clientFor(locked);
          client.setCredentials({ refresh_token: credential(locked, 'refreshToken') });
          try {
            const { credentials: tokens } = await readGoogle(() => client.refreshAccessToken(), 'Google authorization');
            if (!tokens.access_token || !tokens.expiry_date || !locked.grant) throw new IntegrationError('Google returned an incomplete token response.', 502);
            const scopes = tokens.scope ? tokenSet(tokens.scope) : locked.grant.scopes;
            await update({
              credentials: {
                ...locked.credentials,
                accessToken: encryptCredential(accountKind, 'accessToken', tokens.access_token),
                ...(tokens.refresh_token ? { refreshToken: encryptCredential(accountKind, 'refreshToken', tokens.refresh_token) } : {}),
              },
              grant: { ...locked.grant, scopes, lastConnectedAt: new Date(), accessExpiresAt: new Date(tokens.expiry_date) },
            });
            return tokens.access_token;
          } catch (error) {
            if (error instanceof GoogleAuthorizationError && error.reason === 'revoked' && locked.grant) {
              await update({ grant: { ...locked.grant, revoked: true }, revision: randomUUID() });
            }
            throw error;
          }
        });
      } catch (error) {
        if (!(error instanceof IntegrationError) || error.status !== 409) throw error;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw changed();
}

export async function googleOAuthClient(account: IntegrationRecord | null, scope: GoogleScope) {
  assertGrant(account, scope);
  let token = cachedToken(account);
  if (!token) {
    let pending = refreshes.get(account.revision);
    if (!pending) {
      pending = refresh(account, scope).finally(() => refreshes.delete(account.revision));
      refreshes.set(account.revision, pending);
    }
    token = await pending;
    const current = await readIntegration(accountKind, true);
    if (current?.revision !== account.revision) throw changed();
    assertGrant(current, scope);
  }
  // Use the short-lived access token only. All refreshes go through the shared lock.
  const client = new google.auth.OAuth2({ transporterOptions: googleRequest });
  client.setCredentials({ access_token: token });
  return client;
}

export async function testGoogleAccount(account: IntegrationRecord | null) {
  const scope = hasScope(account?.grant?.scopes, 'analytics') ? 'analytics' : 'search-console';
  assertGrant(account, scope);
  async function test(current: IntegrationRecord) {
    const client = await googleOAuthClient(current, scope);
    const { token } = await client.getAccessToken();
    if (!token) throw new GoogleAuthorizationError('revoked');
    const info = await readGoogle(() => client.getTokenInfo(token), 'Google authorization');
    if (!hasScope(info.scopes, scope)) throw new GoogleAuthorizationError('scope');
  }
  try {
    await test(account);
  } catch (error) {
    if (!(error instanceof GoogleAuthorizationError) || error.reason !== 'revoked' || !cachedToken(account)) throw error;
    await IntegrationModel.updateOne({
      _id: accountKind, revision: account.revision, 'credentials.accessToken': account.credentials?.accessToken, ...unlocked(),
    }, { $set: { 'grant.accessExpiresAt': new Date(0) } }).exec();
    const latest = await readIntegration(accountKind, true);
    assertGrant(latest, scope);
    await test(latest);
  }
}

export async function disconnectGoogle(account: IntegrationRecord | null) {
  if (!account) return;
  const result = await IntegrationModel.updateOne({ _id: accountKind, revision: account.revision, ...unlocked() }, {
    $set: { revision: randomUUID() },
    $unset: { grant: '', oauthFlow: '', 'credentials.refreshToken': '', 'credentials.accessToken': '' },
  }).exec();
  if (!result.matchedCount) throw changed();
}

export async function callbackDestination() {
  const { site } = await readGoogleConfiguration(false);
  return { site, redirectUri: googleRedirectUri(site) };
}
