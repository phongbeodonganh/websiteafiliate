'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BarChart3, Globe, Link2 } from 'lucide-react';
import { cmsFetch } from '@/lib/cms-fetch';
import type { GoogleService } from '@/lib/google/config';
import type { AnalyticsStream, SearchProperty } from '@/lib/google/discovery';
import type { googleSettingsView } from '@/lib/google/settings';
import { CanonicalSettingsLink, GoogleCopyButton, GoogleHelpButton, type GoogleGuideValues } from './GoogleSetupHelp';
import { resources, type GuideId } from './google-setup-content';
import { callbackHelp, googleIssue, issues, type Issue } from './google-setup-troubleshooting';
import styles from './IntegrationsPanel.module.css';

type Settings = ReturnType<typeof googleSettingsView>;
type Purpose = 'connect' | 'verify' | 'register';
type Result = {
  settings: Settings;
  url?: string;
  message?: string;
  streams?: AnalyticsStream[];
  properties?: SearchProperty[];
  currentPermission?: string;
  consent?: 'verify' | 'register';
};

const endpoint = '/api/v1/cms/integrations/google';
const { input, button, primary, link } = styles;
const permissions: Record<string, string> = { siteOwner: 'Owner', siteFullUser: 'Full access', siteRestrictedUser: 'Restricted reporting access' };
const verificationStatus = {
  preview: 'Awaiting DNS approval', approved: 'DNS approved. Retry if the request was interrupted.',
  'dns-saved': 'TXT record saved. Waiting for verification.', verified: 'Ownership verified by Google', connected: 'Search Console reporting confirmed',
};
const callbackMessages: Record<string, string> = {
  connect: 'Google account connected.', verify: 'Google granted permission to verify ownership.', register: 'Google granted permission to add the property.',
  state: 'The Google sign-in expired or could not be verified. Start again from Integrations.', denied: 'Google access was declined or blocked. Check the account and app audience.',
  scope: 'Google did not grant the requested access. Reconnect and allow the permissions for this feature.',
  client: 'Google rejected the OAuth credentials. Check the Client ID and Secret.', redirect: 'Add the exact callback URL shown below in Google Cloud.',
  identity: 'Google could not verify the account. For DNS setup, choose the account already connected here.',
  offline: 'Google did not return offline access. Choose Reconnect and grant consent again.', changed: 'Google settings changed during sign-in. Reconnect to continue.',
  revoked: 'The Google authorization expired or was revoked. Reconnect and try again.', failed: 'Google sign-in could not be completed. Check the Google Cloud settings and try again.',
  'client-user': 'Personal mode only allows the Google account that created the application.',
};

function request<T>(body?: unknown, signal?: AbortSignal) {
  return cmsFetch<T>(endpoint, { method: body ? 'POST' : 'GET', body, signal, token: localStorage.getItem('token'), useServerMessage: true });
}

function Field({ label, name, value, placeholder, secret, help }: { label: string; name: string; value?: string; placeholder?: string; secret?: boolean; help?: ReactNode }) {
  const id = useId();
  return <div className="min-w-0">
    <div className={styles.fieldLabel}><label htmlFor={id}>{label}</label>{help}</div>
    <input id={id} className={input} name={name} defaultValue={value} placeholder={placeholder} type={secret ? 'password' : 'text'} autoComplete={secret ? 'new-password' : 'off'} spellCheck={false} />
  </div>;
}

function Toggle({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return <label className={styles.toggle}>
    <input type="checkbox" name={name} defaultChecked={checked} />{label}
  </label>;
}

function Section({ title, icon, children, help }: { title: string; icon: ReactNode; children: ReactNode; help: ReactNode }) {
  const id = useId();
  return <section aria-labelledby={id} className={styles.formRow}>
    <div className="flex items-center gap-1 self-start">
      <h4 id={id} className="flex items-center gap-2 text-sm"><span className={`${styles.accent} shrink-0`} aria-hidden>{icon}</span>{title}</h4>{help}
    </div>
    <div className="min-w-0 space-y-2">{children}</div>
  </section>;
}

export default function GoogleInsightsPanel({ onToast }: { onToast: (type: 'success' | 'error', message: string) => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean; issue?: Issue }>();
  const [busy, setBusy] = useState(false);
  const [streams, setStreams] = useState<AnalyticsStream[]>([]);
  const [properties, setProperties] = useState<SearchProperty[]>([]);
  const [permission, setPermission] = useState<string>();
  const [analyticsResult, setAnalyticsResult] = useState('');
  const [searchResult, setSearchResult] = useState('');
  const [consent, setConsent] = useState<'verify' | 'register'>();
  const credentials = useRef<HTMLDetailsElement>(null);
  const methodId = useId();

  useEffect(() => {
    const controller = new AbortController();
    const location = new URL(window.location.href);
    const outcome = location.searchParams.get('google') ?? '';
    async function load() {
      setBusy(true);
      const initial = await request<Settings>(undefined, controller.signal);
      if (controller.signal.aborted) return;
      if (!initial.ok) {
        setNotice({ text: initial.message, error: true });
        setBusy(false);
        return;
      }
      setSettings(initial.data);
      if (outcome) {
        location.searchParams.delete('google');
        window.history.replaceState(null, '', location.href);
        setNotice({ text: Object.hasOwn(callbackMessages, outcome) ? callbackMessages[outcome] : callbackMessages.failed,
          error: !['connect', 'verify', 'register'].includes(outcome), issue: Object.hasOwn(callbackHelp, outcome) ? callbackHelp[outcome] : undefined });
      }
      const { account, search } = initial.data;
      const discovery = async (service: GoogleService) => request<Result>({ action: 'discover', service }, controller.signal);
      if (account.method === 'oauth' && account.status === 'connected') {
        let current = initial.data;
        if (account.analytics && (outcome === 'connect' || !initial.data.analytics.config.propertyId || !initial.data.analytics.config.measurementId)) {
          const result = await discovery('analytics');
          if (controller.signal.aborted) return;
          if (result.ok) {
            current = result.data.settings;
            setStreams(result.data.streams ?? []);
            setAnalyticsResult(result.data.message ?? '');
          } else setAnalyticsResult(result.message);
        }
        if (account.search) {
          const result = outcome === 'verify' ? await request<Result>({ action: 'preview-verification' }, controller.signal)
            : outcome === 'register' && search.verification ? await request<Result>({ action: 'advance-verification', id: search.verification.id }, controller.signal)
              : await discovery('search-console');
          if (controller.signal.aborted) return;
          if (result.ok) {
            current = result.data.settings;
            setProperties(result.data.properties ?? []);
            setPermission(result.data.currentPermission);
            setConsent(result.data.consent);
            setSearchResult(result.data.message ?? '');
          } else setSearchResult(result.message);
        }
        setSettings(current);
      }
      setBusy(false);
    }
    void load();
    return () => controller.abort();
  }, []);

  async function send(body: object) {
    const result = await request<Result>(body);
    if (!result.ok) throw new Error(result.message);
    if (result.data.settings) setSettings(result.data.settings);
    return result.data;
  }

  async function perform(task: () => Promise<void>, service?: GoogleService) {
    setBusy(true);
    setNotice(undefined);
    try { await task(); }
    catch (error) {
      const text = error instanceof Error ? error.message : 'Try the action again.';
      setNotice({ error: true, text, issue: googleIssue(text, service) });
    }
    finally { setBusy(false); }
  }

  function connect(purpose: Purpose, service?: GoogleService, renewConsent = false) {
    void perform(async () => {
      const result = await send({ action: 'connect', purpose, service, renewConsent });
      if (result.url) window.location.assign(result.url);
    }, service);
  }

  function discover(service: GoogleService, selected?: string) {
    void perform(async () => {
      const confirmTracking = service === 'analytics' && !!selected && !!settings?.analytics.trackingEnabled
        && window.confirm('Publish the selected stream’s Google Analytics tag on the public website?');
      if (service === 'analytics' && selected && settings?.analytics.trackingEnabled && !confirmTracking) return;
      const result = await send({ action: 'discover', service, selected, confirmTracking });
      if (service === 'analytics') {
        setStreams(result.streams ?? []);
        setAnalyticsResult(result.message ?? '');
      } else {
        setProperties(result.properties ?? []);
        setPermission(result.currentPermission);
        setSearchResult(result.message ?? '');
      }
    }, service);
  }

  function test(service: GoogleService | 'account') {
    void perform(async () => {
      try {
        const { message } = await send({ action: 'test', service });
        if (message) setResult(message);
      } catch (error) {
        if (service !== 'account' && error instanceof Error) setResult(error.message);
        const latest = await request<Settings>();
        if (latest.ok) setSettings(latest.data);
        throw error;
      }
    }, service === 'account' ? undefined : service);
    function setResult(text: string) {
      if (service === 'account') setNotice({ text });
      else if (service === 'analytics') setAnalyticsResult(text);
      else setSearchResult(text);
    }
  }

  function verification(body: object) {
    void perform(async () => {
      const result = await send(body);
      setConsent(result.consent);
      setSearchResult(result.message ?? '');
    }, 'search-console');
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '').trim();
    const { account, analytics, search } = settings;
    const measurementId = value('measurementId');
    const trackingEnabled = fields.has('trackingEnabled');
    const needsConfirmation = trackingEnabled && (!analytics.trackingEnabled || measurementId !== (analytics.config.measurementId ?? ''));
    if (needsConfirmation && !window.confirm('Publish this Google Analytics tag on the public website?')) return;
    const clientId = value('clientId');
    const clientSecret = value('clientSecret');
    const method = value('method');
    if (account.status !== 'disconnected' && (clientId !== account.clientId || clientSecret)
      && !window.confirm('Changing the OAuth credentials clears this Google connection. Reconnect after saving. Continue?')) return;
    const gaConfig = { measurementId, propertyId: value('propertyId') };
    const gscConfig = {
      reportingProperty: value('reportingProperty'),
      ...((search.config.method === 'meta' || value('htmlToken') || value('htmlProperty'))
        ? { propertyType: 'url-prefix', method: 'meta', property: value('htmlProperty'), token: value('htmlToken') } : {}),
    };
    const gaReport = fields.has('analyticsReporting');
    const gscReport = fields.has('searchReporting');
    const verificationEnabled = fields.has('htmlEnabled') || search.config.method === 'dns' && !gscConfig.method && search.verificationEnabled;
    const gaKey = value('analyticsKey');
    const gscKey = value('searchKey');
    void perform(async () => {
      if (clientId !== account.clientId || clientSecret || method !== account.method) {
        await send({ action: 'save-account', revision: account.revision, clientId, clientSecret, method });
        setPermission(undefined);
        setProperties([]);
        setStreams([]);
      }
      if (gaKey || fields.has('clearAnalyticsKey') || gaReport !== analytics.reportingEnabled || trackingEnabled !== analytics.trackingEnabled
        || Object.entries(gaConfig).some(([name, next]) => next !== (analytics.config[name] ?? ''))) {
        await send({ action: 'save-service', service: 'analytics', revision: analytics.revision, config: gaConfig,
          serviceAccount: gaKey, clearKey: fields.has('clearAnalyticsKey'), reportingEnabled: gaReport, trackingEnabled, confirmTracking: needsConfirmation });
        setAnalyticsResult('');
      }
      if (gscKey || fields.has('clearSearchKey') || gscReport !== search.reportingEnabled || verificationEnabled !== search.verificationEnabled
        || Object.entries(gscConfig).some(([name, next]) => next !== (search.config[name] ?? ''))) {
        await send({ action: 'save-service', service: 'search-console', revision: search.revision, config: gscConfig,
          serviceAccount: gscKey, clearKey: fields.has('clearSearchKey'), reportingEnabled: gscReport, verificationEnabled });
        setSearchResult('');
        setPermission(undefined);
      }
      onToast('success', 'Google Insights settings saved.');
    });
  }

  const { account, analytics, search } = settings ?? {};
  const oauth = account?.method === 'oauth';
  const connected = oauth && account?.status === 'connected';
  const progress = search?.verification;
  const dns = progress?.preview?.change;
  const available = properties.filter((property) => permissions[property.permission]);
  const values: GoogleGuideValues = {
    name: settings?.website.name || search?.domain,
    canonical: settings?.website.canonicalUrl,
    base: settings?.website.applicationBaseUrl,
    baseError: settings?.website.baseUrlError,
    redirect: account?.redirectUri,
    domain: search?.domain,
    property: analytics?.config.propertyId,
    measurement: analytics?.config.measurementId,
    searchUrl: search?.siteUrl,
    gaReporting: analytics?.reportingEnabled,
    gaDiscovery: account?.analytics,
    search: search?.reportingEnabled || account?.search,
  };
  function focusCredentials() {
    const details = credentials.current;
    if (!details) return;
    details.open = true;
    details.querySelector<HTMLInputElement>('input[name="clientId"]')?.focus();
  }
  function help(guide: GuideId, issue?: Issue, troubleshooting = false) {
    return <GoogleHelpButton guide={guide} values={values} issue={issue} troubleshooting={troubleshooting} dialogClassName={styles.guideDialog}
      onCredentials={guide === 'oauth' && settings ? focusCredentials : undefined} />;
  }
  function problem(issue?: Issue) {
    return issue && help(issues[issue].guide, issue, true);
  }
  return <section aria-labelledby="google-insights-heading">
    <header className={`${styles.providerHeading} flex flex-wrap items-center justify-between gap-x-4 gap-y-1`}>
      <h3 id="google-insights-heading" className="text-base">Google Insights</h3>
      <span className={`${connected ? styles.success : styles.muted} text-sm`}>{oauth ? connected ? 'Shared Google connection active' : 'Connect a Google account' : account ? 'Service Account mode' : ''}</span>
    </header>
    {notice && <div role="group" aria-label="Google connection notification" className={`${styles.notice} ${notice.error ? styles.error : ''} mx-4 mt-3 space-y-2 text-sm sm:mx-6`}>
      <div className="flex flex-wrap items-center gap-1"><p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>{problem(notice.issue)}</div>
      {notice.issue === 'redirect' && values.redirect && <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 break-all text-xs">{values.redirect}</code><GoogleCopyButton value={values.redirect} label="authorized redirect URI" />
        <a className={link} href={resources.clients[1]} target="_blank" rel="noreferrer">{resources.clients[0]}</a>
      </div>}
    </div>}
    {!settings && !notice && <p role="status" className={`${styles.muted} px-4 py-3 text-sm sm:px-6`}>Loading Google settings…</p>}
    {account && analytics && search && <form onSubmit={save}>
      <fieldset disabled={busy} className="min-w-0">
        <Section title="Google account" icon={<Link2 size={17} />} help={help('account')}>
          <div key={account.revision ?? 'new'} className={styles.accountFields}>
            <div className="max-w-sm">
              <div className={styles.fieldLabel}><label htmlFor={methodId}>Connection method</label>{help('method')}</div>
              <select id={methodId} name="method" className={input} defaultValue={account.method}>
                <option value="oauth">Google account (OAuth)</option><option value="service-account">Service Account</option>
              </select>
              <div className={`${styles.muted} flex items-center gap-1 text-sm`}>Service Account authentication {help('service')}</div>
            </div>
            <details ref={credentials} open={oauth && !account.hasClientSecret} className={`${styles.disclosure} ${styles.muted} space-y-2 text-sm`}>
              <summary>Google OAuth credentials {help('oauth')}</summary>
              <div className={styles.fieldGrid}>
                <Field label="Client ID" name="clientId" value={account.clientId} help={help('clientId')} />
                <Field label="Client Secret" name="clientSecret" secret placeholder={account.hasClientSecret ? 'Saved. Type a new value.' : undefined} help={help('secret')} />
              </div>
              <dl className="space-y-2">
                <div>
                  <dt className="flex items-center gap-1">Authorized redirect URI {help('redirect', values.baseError ? 'base' : undefined)}</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    {account.redirectUri ? <><code className="min-w-0 break-all text-xs">{account.redirectUri}</code><GoogleCopyButton key={account.redirectUri} value={account.redirectUri} label="authorized redirect URI" /></>
                      : <p>{values.baseError === 'invalid' ? 'APP_BASE_URL is invalid. Set it to the application origin.' : 'Set APP_BASE_URL for this deployment to generate the Google callback.'}</p>}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1">Canonical Website URL {help('canonical', !values.canonical ? 'canonical' : undefined)}</dt>
                  <dd>{values.canonical ? <code className="break-all text-xs">{values.canonical}</code> : <CanonicalSettingsLink />}</dd>
                </div>
              </dl>
            </details>
          </div>
          {oauth && <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className={`${styles.muted} min-w-0 space-y-1 text-sm [overflow-wrap:anywhere]`}>
              <div className="flex flex-wrap items-center gap-1"><p>{account.status === 'reconnect' ? 'Authorization expired. Reconnect your account.' : account.email || 'No Google account connected.'}</p>{account.status === 'reconnect' && problem('revoked')}</div>
              {account.lastConnectedAt && <p>Last successful connection {new Date(account.lastConnectedAt).toLocaleString()}</p>}
              {connected && <p>Reporting permissions {account.analytics && account.search ? 'GA4 and Search Console' : account.analytics ? 'GA4' : account.search ? 'Search Console' : 'Awaiting permission'}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${button} ${styles.accentButton}`} disabled={!account.hasClientSecret || !account.clientId || !account.redirectUri} onClick={() => connect('connect', undefined, !!account.email)}>{account.email ? 'Reconnect Google account' : 'Connect Google account'}</button>
              {account.email && <>
                <button type="button" className={button} onClick={() => test('account')}>Test account connection</button>
                <button type="button" className={button} onClick={() => {
                  if (window.confirm('Disconnect Google reporting for GA4 and Search Console? Your tracking tag and domain verification stay in place.')) {
                    void perform(async () => { await send({ action: 'disconnect', confirm: true }); setProperties([]); setStreams([]); setPermission(undefined); setConsent(undefined); setSearchResult(''); setAnalyticsResult(''); setNotice({ text: 'Google account disconnected.' }); });
                  }
                }}>Disconnect</button>
              </>}
            </div>
          </div>}
        </Section>
        <Section title="Google Analytics 4" icon={<BarChart3 size={17} />} help={help('analytics')}>
          <div className={styles.serviceBody}>
            <div className="min-w-0 space-y-2">
              <div key={analytics.revision ?? 'new'} className="space-y-1">
                <div className="flex flex-wrap gap-x-5">
                  <Toggle name="analyticsReporting" label="Enable reporting" checked={analytics.reportingEnabled} />
                  <Toggle name="trackingEnabled" label="Enable website tracking" checked={analytics.trackingEnabled} />
                </div>
                <p className={`${styles.muted} text-sm [overflow-wrap:anywhere]`}>{analytics.config.propertyId ? `Property ${analytics.config.propertyId}` : 'No reporting property selected'} · {analytics.config.measurementId || 'No Measurement ID'} · {analytics.trackingEnabled ? 'Tag enabled on the website' : 'Website tag unpublished'}</p>
                <details className={`${styles.disclosure} space-y-2 text-sm`}>
                  <summary>Advanced Analytics settings</summary>
                  <div className={styles.fieldGrid}>
                    <Field name="propertyId" label="GA4 Property ID" value={analytics.config.propertyId} help={help('property')} />
                    <Field name="measurementId" label="GA4 Measurement ID" value={analytics.config.measurementId} help={help('measurement')} />
                    <Field name="analyticsKey" label="Service Account JSON or Base64" secret placeholder={analytics.hasServiceAccount ? 'Credential available' : undefined} help={help('service')} />
                  </div>
                  {analytics.hasServiceAccount && <Toggle name="clearAnalyticsKey" label="Remove Service Account credential" checked={false} />}
                </details>
              </div>
              {streams.length > 0 && (streams.length > 1 || !streams.some((stream) => stream.propertyId === analytics.config.propertyId && stream.measurementId === analytics.config.measurementId)) && <label className="block space-y-1.5 text-sm">
                <span>Web data stream</span><select className={input} value={streams.find((stream) => stream.propertyId === analytics.config.propertyId && stream.measurementId === analytics.config.measurementId)?.id ?? ''} onChange={(event) => discover('analytics', event.target.value)}>
                  <option value="" disabled>Choose a stream for this website</option>{streams.map((stream) => <option key={stream.id} value={stream.id}>{[stream.accountName, stream.propertyName, stream.streamName || stream.url, stream.measurementId].filter(Boolean).join(' · ')}</option>)}
                </select>
              </label>}
              {analyticsResult && <div className={`${styles.muted} flex flex-wrap items-center gap-1 text-sm`}><p role="status">{analyticsResult}</p>{problem(googleIssue(analyticsResult, 'analytics'))}</div>}
            </div>
            <div className={styles.serviceActions}>
              {connected && (account.analytics ? <button type="button" className={button} onClick={() => discover('analytics')}>Refresh properties</button> : <button type="button" className={button} onClick={() => connect('connect', 'analytics')}>Allow GA4 access</button>)}
              <button type="button" className={button} disabled={!analytics.config.propertyId} onClick={() => test('analytics')}>Test Analytics connection</button>
              {connected && !analytics.config.propertyId && <a className={`${button} ${link}`} href="https://analytics.google.com/" target="_blank" rel="noreferrer">Open Google Analytics</a>}
            </div>
          </div>
        </Section>
        <Section title="Google Search Console" icon={<Globe size={17} />} help={help('search')}>
          <div className={styles.serviceBody}>
            <div className="min-w-0 space-y-2">
              <div key={search.revision ?? 'new'} className="space-y-1">
                <Toggle name="searchReporting" label="Enable reporting" checked={search.reportingEnabled} />
                <p className={`${styles.muted} text-sm [overflow-wrap:anywhere]`}>{search.domain || <CanonicalSettingsLink />} · {search.siteUrl || 'No reporting property selected'}{permission ? ` · ${permissions[permission]}` : permission === '' ? ' · Access not confirmed' : ''}</p>
                <details className={`${styles.disclosure} space-y-2 text-sm`}>
                  <summary>Advanced Search Console settings</summary>
                  <div className={styles.fieldGrid}>
                    <Field name="reportingProperty" label="GSC Site URL" value={search.config.reportingProperty} help={help('searchUrl')} />
                    <Field name="searchKey" label="Service Account JSON or Base64" secret placeholder={search.hasServiceAccount ? 'Credential available' : undefined} help={help('service')} />
                    <Field name="htmlProperty" label="HTML verification URL prefix" value={search.config.method === 'meta' ? search.config.property : ''} placeholder="https://example.com/" />
                    <Field name="htmlToken" label="HTML verification token" value={search.config.method === 'meta' ? search.config.token : ''} />
                  </div>
                  <Toggle name="htmlEnabled" label="Publish HTML verification tag" checked={search.config.method === 'meta' && search.verificationEnabled} />
                  {search.hasServiceAccount && <Toggle name="clearSearchKey" label="Remove Service Account credential" checked={false} />}
                  {(!oauth || connected && account.search) && !permission && <div className="space-y-2">
                    <p>Copy the complete TXT value from the manual verification option in <a className={link} href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Google Search Console</a>.</p>
                    <Field name="dnsToken" label="Manual DNS TXT value" value={search.config.method === 'dns' && search.config.token ? 'google-site-verification=' + search.config.token : ''} placeholder="google-site-verification=…" />
                    <button type="button" className={button} onClick={(event) => {
                      const form = event.currentTarget.form;
                      if (form) verification({ action: 'preview-verification', token: new FormData(form).get('dnsToken') });
                    }}>Preview manual TXT record</button>
                  </div>}
                </details>
              </div>
              {available.length > 0 && (available.length > 1 || !permission) && <label className="block space-y-1.5 text-sm">
                <span>Search Console property</span><select className={input} value={available.some((property) => property.siteUrl === search.siteUrl) ? search.siteUrl : ''} onChange={(event) => discover('search-console', event.target.value)}>
                  <option value="" disabled>Choose a property for this website</option>{available.map((property) => <option key={property.siteUrl} value={property.siteUrl}>{property.siteUrl}</option>)}
                </select>
              </label>}
              <div className={`${styles.muted} flex flex-wrap gap-x-4 text-sm`}>
                <span className="inline-flex items-center gap-1">Domain ownership verification {help('ownership')}</span>
                <span className="inline-flex items-center gap-1">Cloudflare DNS verification {help('cloudflare')}</span>
              </div>
              {searchResult && <div className={`${styles.muted} flex flex-wrap items-center gap-1 text-sm`}><p role="status">{searchResult}</p>{problem(googleIssue(searchResult, 'search-console'))}</div>}
              {progress && <div className={`${styles.muted} flex flex-wrap items-center gap-1 text-sm`}><p>{verificationStatus[progress.stage]}</p>{progress.stage === 'dns-saved' && problem('dns')}</div>}
              {permission === 'siteOwner' && <p className={`${styles.muted} text-sm`}>Google recognizes this account as a property owner.</p>}
              {dns && <div className={`${styles.notice} space-y-2 text-sm`}>
                <p className="font-semibold">Cloudflare TXT record for {dns.name}</p>
                <code className={`${styles.muted} block break-all text-xs`}>{dns.content}</code>
                {dns.action === 'conflict' ? <p className={styles.error}>A DNS record conflicts. Review it in Cloudflare, then prepare a fresh preview.</p> : <>
                  <p className={styles.muted}>{dns.action === 'keep' ? 'Cloudflare already has this record.' : 'Cloudflare will add this record.'} {progress?.mode === 'automatic' ? 'Google will check ownership and add the property if needed.' : 'After confirmation, finish verification in Google Search Console.'}</p>
                  <button type="button" className={primary} onClick={() => verification({ action: 'advance-verification', id: progress?.id, approval: progress?.preview?.approval })}>Confirm TXT record{progress?.mode === 'automatic' ? ' and verify' : ''}</button>
                </>}
              </div>}
            </div>
            <div className={styles.serviceActions}>
              {connected && (account.search ? <button type="button" className={button} onClick={() => discover('search-console')}>Refresh properties</button> : <button type="button" className={button} onClick={() => connect('connect', 'search-console')}>Allow Search Console access</button>)}
              <button type="button" className={button} disabled={!search.siteUrl} onClick={() => test('search-console')}>Test Search Console connection</button>
              {consent && <button type="button" className={primary} onClick={() => connect(consent)}>{consent === 'verify' ? 'Allow ownership verification' : 'Allow Search Console registration'}</button>}
              {connected && account.search && !permission && !available.length && (!dns || dns.action === 'conflict') && !consent && (!progress || progress.stage === 'preview' || progress.stage === 'approved' && progress.mode === 'automatic') && search.domain && <button type="button" className={primary} onClick={() => verification({ action: 'preview-verification' })}>{progress ? 'Review TXT record' : 'Verify & connect'}</button>}
              {progress && ['approved', 'dns-saved', 'verified'].includes(progress.stage) && <button type="button" className={button} onClick={() => verification({ action: 'advance-verification', id: progress.id })}>Retry verification</button>}
            </div>
          </div>
        </Section>
        <div className={styles.footer}>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className={primary}>Save all Google settings</button>
            {busy
              ? <span role="status" className={`${styles.muted} text-sm`}>Working…</span>
              : <p className={`${styles.muted} text-sm`}>Changes take effect after you save.</p>}
          </div>
        </div>
      </fieldset>
    </form>}
  </section>;
}
