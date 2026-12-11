'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BarChart3, Globe, Link2 } from 'lucide-react';
import { cmsFetch } from '@/lib/cms-fetch';
import type { GoogleService } from '@/lib/google/config';
import type { AnalyticsStream, SearchProperty } from '@/lib/google/discovery';
import type { googleSettingsView } from '@/lib/google/settings';
import { searchDnsRecord } from '@/lib/integrations/fields';
import { CloudflareDependency, ZoneChoice, type CloudflareView } from './CloudflareDependency';
import { DnsRecords, type DnsPreviewData } from './IntegrationDnsRecords';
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
  dnsPreview?: DnsPreviewData;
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

function ServiceAccountField({ name, stored, help }: { name: string; stored?: boolean; help: ReactNode }) {
  const [value, setValue] = useState('');
  const [message, setMessage] = useState('');
  const id = useId();
  return <div className="space-y-2">
    <div className={styles.fieldLabel}><label htmlFor={id}>Service Account JSON or Base64</label>{help}</div>
    <input id={id} name={name} className={input} type="password" autoComplete="new-password" spellCheck={false}
      value={value} placeholder={stored ? 'Credential saved' : undefined} onChange={(event) => setValue(event.target.value)} />
    <label className={`${styles.muted} block text-sm`}>Upload JSON key
      <input type="file" accept=".json,application/json" className="mt-1 block w-full text-xs" onChange={async (event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (!file) return;
        if (file.size > 24_000) { setMessage('Choose a JSON key smaller than 24 KB.'); return; }
        try { setValue((await file.text()).replace(/[\r\n]/g, '')); setMessage('Ready to save.'); }
        catch { setMessage('Could not read that file.'); }
      }} />
    </label>
    {message && <p role="status" className={`${styles.muted} text-sm`}>{message}</p>}
  </div>;
}

function Section({ title, icon, children, help, setup }: { title: string; icon: ReactNode; children: ReactNode; help: ReactNode; setup?: ReactNode }) {
  const id = useId();
  return <section aria-labelledby={id} className={styles.formRow}>
    <div className="flex flex-wrap items-center gap-1 self-start">
      <h4 id={id} className="flex items-center gap-2 text-sm"><span className={`${styles.accent} shrink-0`} aria-hidden>{icon}</span>{title}</h4>{help}
      {setup}
    </div>
    <div className="min-w-0 space-y-2">{children}</div>
  </section>;
}

function SearchOwnership({ search, canonical, cloudflare, send, perform, help, onToast }: {
  search: Settings['search'];
  canonical: string;
  cloudflare?: CloudflareView;
  send: (body: object) => Promise<Result>;
  perform: (task: () => Promise<void>) => void;
  help: (guide: GuideId) => ReactNode;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const saved = search.config;
  const [type, setType] = useState(saved.propertyType || 'domain');
  const [method, setMethod] = useState(saved.method || (type === 'domain' ? 'dns' : 'meta'));
  const [recordType, setRecordType] = useState(saved.dnsType || 'TXT');
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState<DnsPreviewData>();
  const [message, setMessage] = useState('');
  const propertyTypeId = useId();
  const recordTypeId = useId();
  const dns = method === 'dns';
  const configured = search.verificationEnabled && !!saved.token;
  const record = configured ? searchDnsRecord(saved) : null;
  const status = search.ownershipVerified ? 'Ownership verified by Google.'
    : !configured ? 'Ownership verification is not configured.'
    : search.verificationCheck?.status === 'detected' ? 'Verification record detected. Finish verification in Google Search Console.'
      : search.verificationCheck?.status === 'awaiting' ? 'Awaiting verification. Check the record and finish in Google Search Console.'
        : search.verificationCheck?.status === 'error' ? 'Verification check failed. Check the URL or DNS configuration and retry.'
          : 'Verification configuration saved.';

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '').trim();
    void perform(async () => {
      await send({ action: 'save-service', service: 'search-console', revision: search.revision, verificationEnabled: true,
        config: { propertyType: type, method, property: value('property'), token: value('token'),
          dnsName: value('dnsName'), dnsType: dns ? recordType : '', zoneId: value('zoneId') } });
      setDirty(false);
      setMessage('');
      onToast('success', 'Ownership verification settings saved.');
    });
  }

  function run(action: 'check-record' | 'preview-record' | 'apply-record') {
    void perform(async () => {
      setMessage('');
      try {
        const result = await send({ action, revision: search.revision, approval: preview?.approval });
        setMessage(result.message ?? '');
        setPreview(result.dnsPreview);
      } catch (error) {
        if (action === 'apply-record') setPreview(undefined);
        if (action === 'check-record') setMessage('Verification check failed. Review the error above and try again.');
        throw error;
      }
    });
  }

  return <form className="space-y-3" onSubmit={save} onChange={() => { setDirty(true); setPreview(undefined); setMessage(''); }}>
    <div className={styles.fieldGrid}>
      <div className="space-y-1 text-sm">
        <div className={styles.fieldLabel}><label htmlFor={propertyTypeId}>Property type</label>{help('propertyType')}</div>
        <select id={propertyTypeId} className={input} value={type} onChange={(event) => {
          setType(event.target.value);
          setMethod(event.target.value === 'domain' ? 'dns' : 'meta');
        }}>
          <option value="domain">Domain Property</option><option value="url-prefix">URL Prefix Property</option>
        </select>
      </div>
      <Field key={type} name="property" label={type === 'domain' ? 'Domain name' : 'Exact URL prefix'}
        value={saved.propertyType === type ? saved.property : type === 'domain' ? search.domain : canonical}
        placeholder={type === 'domain' ? 'example.com' : 'https://www.example.com/'} help={help(type === 'domain' ? 'ownership' : 'urlPrefix')} />
      {type === 'url-prefix' && <label className="block space-y-1 text-sm">
        <span>Verification method</span>
        <select className={input} value={method} onChange={(event) => setMethod(event.target.value)}>
          <option value="meta">HTML meta tag (recommended)</option><option value="dns">DNS record</option>
        </select>
      </label>}
    </div>
    {dns ? <>
      <div className={styles.fieldGrid}>
        <div className="space-y-1 text-sm">
          <div className={styles.fieldLabel}><label htmlFor={recordTypeId}>DNS record type</label>{help('dnsRecord')}</div>
          <select id={recordTypeId} className={input} value={recordType} onChange={(event) => setRecordType(event.target.value)}>
            <option value="TXT">TXT</option><option value="CNAME">CNAME</option>
          </select>
        </div>
        <Field name="dnsName" label="DNS record name" placeholder="@" value={saved.dnsName || '@'} help={help('dnsRecord')} />
        <Field key={recordType} name="token" label="DNS record value" placeholder={recordType === 'TXT' ? 'google-site-verification=…' : 'gv-….dv.googlehosted.com'}
          value={saved.method === 'dns' && recordType === (saved.dnsType || 'TXT') ? recordType === 'TXT' && saved.token
            ? 'google-site-verification=' + saved.token : saved.token : ''} help={help('dnsRecord')} />
        {(cloudflare?.configured || saved.zoneId) && <ZoneChoice name="zoneId" label="Cloudflare zone" value={saved.zoneId} />}
      </div>
      <CloudflareDependency cloudflare={cloudflare} />
    </> : <Field name="token" label="HTML verification tag or token" value={saved.method === 'meta' ? saved.token : ''} help={help('urlPrefix')} />}
    <p className={styles.muted + ' text-sm'} role="status">{message || status}</p>
    <div className="flex flex-wrap gap-2">
      <button type="submit" className={primary}>Save ownership verification</button>
      <button type="button" className={button} disabled={!configured || dirty} onClick={() => run('check-record')}>Check verification record</button>
      {configured && saved.method === 'meta' && <button type="button" className={button} disabled={dirty} onClick={() => {
        if (!window.confirm('Stop publishing the HTML verification tag? Google may ask you to verify ownership again.')) return;
        void perform(async () => {
          await send({ action: 'save-service', service: 'search-console', revision: search.revision, config: {}, verificationEnabled: false });
          onToast('success', 'HTML verification tag unpublished.');
        });
      }}>Unpublish HTML tag</button>}
      {dns && cloudflare?.configured && <button type="button" className={button} disabled={!record || dirty} onClick={() => run('preview-record')}>Preview Cloudflare change</button>}
      <a className={button + ' ' + link} href="https://search.google.com/search-console/" target="_blank" rel="noreferrer">Open Google Search Console</a>
    </div>
    {record && !dirty && <details className={styles.disclosure} open={!cloudflare?.configured || undefined}>
      <summary>Add the DNS record manually {help('dnsRecord')}</summary>
      <DnsRecords records={[record]} />
    </details>}
    {preview && <div className={styles.notice + ' space-y-2'}>
      <h5 className="text-sm font-semibold">Cloudflare DNS change preview</h5>
      <DnsRecords records={preview.changes} showAction />
      {preview.changes.some(({ action }) => action === 'conflict')
        ? <p className={styles.error + ' text-sm'}>An existing DNS record conflicts. Review the zone and record name, then preview again.</p>
        : <button type="button" className={primary} onClick={() => run('apply-record')}>Confirm DNS change</button>}
    </div>}
  </form>;
}

export default function GoogleInsightsPanel({ onToast, cloudflare }: {
  onToast: (type: 'success' | 'error', message: string) => void; cloudflare?: CloudflareView;
}) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean; issue?: Issue }>();
  const [busy, setBusy] = useState(false);
  const [streams, setStreams] = useState<AnalyticsStream[]>([]);
  const [properties, setProperties] = useState<SearchProperty[]>([]);
  const [permission, setPermission] = useState<string>();
  const [analyticsResult, setAnalyticsResult] = useState('');
  const [trackingResult, setTrackingResult] = useState('');
  const [searchResult, setSearchResult] = useState('');
  const [methodDraft, setMethodDraft] = useState<Settings['account']['method']>();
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
      const result = await send({ action: 'discover', service, selected });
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

  function save(event: FormEvent<HTMLFormElement>, area: 'account' | 'tracking' | GoogleService) {
    event.preventDefault();
    if (!settings) return;
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '').trim();
    const { account, analytics, search } = settings;
    void perform(async () => {
      if (area === 'account') {
        const clientId = value('clientId') || account.clientId;
        const clientSecret = value('clientSecret');
        if (account.status !== 'disconnected' && (clientId !== account.clientId || clientSecret)
          && !window.confirm('Changing the OAuth credentials clears this Google connection. Reconnect after saving. Continue?')) return;
        await send({ action: 'save-account', revision: account.revision, clientId, clientSecret, method: value('method'),
          serviceAccount: value('sharedKey'), clearSharedKey: fields.has('clearSharedKey') });
        setPermission(undefined);
        setProperties([]);
        setStreams([]);
      } else if (area === 'tracking') {
        const measurementId = value('measurementId');
        const trackingEnabled = fields.has('trackingEnabled');
        const confirmTracking = trackingEnabled && (!analytics.trackingEnabled || measurementId !== analytics.config.measurementId);
        if (confirmTracking && !window.confirm('Publish this Google Analytics tag on the public website?')) return;
        await send({ action: 'save-service', service: 'analytics', revision: analytics.revision,
          config: { measurementId }, trackingEnabled, confirmTracking });
        setTrackingResult('');
      } else {
        const ga = area === 'analytics';
        await send({ action: 'save-service', service: area, revision: ga ? analytics.revision : search.revision,
          config: ga ? { propertyId: value('propertyId') } : { reportingProperty: value('reportingProperty') },
          reportingEnabled: fields.has('reportingEnabled'), serviceAccount: value('serviceAccount'), clearKey: fields.has('clearKey') });
        if (ga) setAnalyticsResult('');
        else { setSearchResult(''); setPermission(undefined); }
      }
      onToast('success', 'Google settings saved.');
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
    const oauthFields = details.querySelector<HTMLDetailsElement>('details[data-oauth]');
    if (oauthFields) oauthFields.open = true;
    details.querySelector<HTMLInputElement>('input[name="clientId"]')?.focus();
  }
  function help(guide: GuideId, issue?: Issue, troubleshooting = false, setup = false) {
    return <GoogleHelpButton guide={guide} values={values} issue={issue} troubleshooting={troubleshooting} setup={setup} dialogClassName={styles.guideDialog}
      onCredentials={guide === 'oauth' && settings ? focusCredentials : undefined} />;
  }
  function problem(issue?: Issue) {
    return issue && help(issues[issue].guide, issue, true);
  }
  return <section aria-labelledby="google-insights-heading">
    <header className={`${styles.providerHeading} flex flex-wrap items-center justify-between gap-x-4 gap-y-1`}>
      <h3 id="google-insights-heading" className="text-base">Google Insights</h3>
    </header>
    {notice && <div role="group" aria-label="Google connection notification" className={`${styles.notice} ${notice.error ? styles.error : ''} mx-4 mt-3 space-y-2 text-sm sm:mx-6`}>
      <div className="flex flex-wrap items-center gap-1"><p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>{problem(notice.issue)}</div>
      {notice.issue === 'redirect' && values.redirect && <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 break-all text-xs">{values.redirect}</code><GoogleCopyButton value={values.redirect} label="authorized redirect URI" />
        <a className={link} href={resources.clients[1]} target="_blank" rel="noreferrer">{resources.clients[0]}</a>
      </div>}
    </div>}
    {!settings && !notice && <p role="status" className={`${styles.muted} px-4 py-3 text-sm sm:px-6`}>Loading Google settings…</p>}
    {account && analytics && search && <fieldset disabled={busy} className="min-w-0">
        <Section title="Google Analytics 4" icon={<BarChart3 size={17} />} help={help('analytics')} setup={help('analytics', undefined, false, true)}>
          <form key={analytics.config.measurementId + ':' + analytics.trackingEnabled} className="space-y-2" onSubmit={(event) => save(event, 'tracking')}>
            <div className={styles.fieldGrid}>
              <Field name="measurementId" label="GA4 Measurement ID" value={analytics.config.measurementId} placeholder="G-XXXXXXXXXX" help={help('measurement')} />
              <Toggle name="trackingEnabled" label="Enable website tracking" checked={analytics.trackingEnabled} />
            </div>
            <p className={styles.muted + ' text-sm'} role="status">{trackingResult || (analytics.trackingEnabled ? 'Tracking configuration saved. Check Realtime in Google Analytics to confirm collection.' : analytics.config.measurementId ? 'Tracking disabled.' : 'Tracking is not configured.')}</p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={primary}>Save tracking</button>
              <button type="button" className={button} disabled={!analytics.trackingEnabled} onClick={() => {
                void perform(async () => {
                  const result = await send({ action: 'check-tracking' });
                  setTrackingResult(result.message ?? '');
                }, 'analytics');
              }}>Check tracking tag</button>
              <a className={button + ' ' + link} href="https://analytics.google.com/" target="_blank" rel="noreferrer">Open Google Analytics</a>
            </div>
          </form>
          <details className={styles.disclosure + ' space-y-3 text-sm'} open={analytics.reportingEnabled || undefined}>
            <summary>Analytics Reporting (optional)</summary>
            <form key={analytics.config.propertyId + ':' + analytics.reportingEnabled + ':' + analytics.hasServiceAccountOverride} className="space-y-2" onSubmit={(event) => save(event, 'analytics')}>
              <Toggle name="reportingEnabled" label="Enable analytics reporting" checked={analytics.reportingEnabled} />
              <Field name="propertyId" label="GA4 Property ID" value={analytics.config.propertyId} help={help('property')} />
              {!oauth && <details className={styles.disclosure}><summary>Use a different Service Account for GA4</summary>
                <ServiceAccountField name="serviceAccount" stored={analytics.hasServiceAccountOverride} help={help('service')} />
                {analytics.hasServiceAccountOverride && <Toggle name="clearKey" label="Remove GA4 Service Account override" checked={false} />}
              </details>}
              <button type="submit" className={primary}>Save analytics reporting</button>
            </form>
          <div className={styles.serviceBody}>
            <div className="min-w-0 space-y-2">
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
          </details>
        </Section>
        <Section title="Google Search Console" icon={<Globe size={17} />} help={help('search')} setup={help('search', undefined, false, true)}>
          <SearchOwnership key={JSON.stringify([search.verificationEnabled, ...['propertyType', 'property', 'method', 'token', 'dnsName', 'dnsType', 'zoneId'].map((key) => search.config[key])])}
            search={search} canonical={settings?.website.canonicalUrl ?? ''} cloudflare={cloudflare} onToast={onToast}
            send={send} perform={(task) => perform(task, 'search-console')} help={help} />
          <details className={styles.disclosure + ' space-y-3 text-sm'} open={search.reportingEnabled || undefined}>
            <summary>Search Performance Reporting (optional)</summary>
            <form key={search.config.reportingProperty + ':' + search.reportingEnabled + ':' + search.hasServiceAccountOverride} className="space-y-2" onSubmit={(event) => save(event, 'search-console')}>
              <Toggle name="reportingEnabled" label="Enable search performance reporting" checked={search.reportingEnabled} />
              <Field name="reportingProperty" label="GSC Site URL override" placeholder={search.siteUrl} value={search.config.reportingProperty} help={help('searchUrl')} />
              {!oauth && <details className={styles.disclosure}><summary>Use a different Service Account for Search Console</summary>
                <ServiceAccountField name="serviceAccount" stored={search.hasServiceAccountOverride} help={help('service')} />
                {search.hasServiceAccountOverride && <Toggle name="clearKey" label="Remove Search Console Service Account override" checked={false} />}
              </details>}
              <button type="submit" className={primary}>Save search reporting</button>
            </form>
          <div className={styles.serviceBody}>
            <div className="min-w-0 space-y-2">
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
          </details>
        </Section>
        <Section title="Google Reporting Credentials (Advanced)" icon={<Link2 size={17} />} help={help('account')} setup={help('oauth')}>
          <details ref={credentials} className={styles.disclosure}>
          <summary>Reporting credentials</summary>
          <form className="space-y-3" onSubmit={(event) => save(event, 'account')}>
          <div key={account.revision ?? 'new'} className={styles.accountFields}>
            <div className="max-w-sm">
              <div className={styles.fieldLabel}><label htmlFor={methodId}>Connection method</label>{help('method')}</div>
              <select id={methodId} name="method" className={input} value={methodDraft ?? account.method} onChange={(event) => setMethodDraft(event.target.value as Settings['account']['method'])}>
                <option value="oauth">Google account (OAuth)</option><option value="service-account">Service Account</option>
              </select>
            </div>
            {(methodDraft ?? account.method) === 'oauth' && <details data-oauth className={`${styles.disclosure} ${styles.muted} space-y-2 text-sm`}>
              <summary>Google OAuth credentials</summary>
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
            </details>}
            {(methodDraft ?? account.method) === 'service-account' && <div className="space-y-3">
              <ServiceAccountField name="sharedKey" stored={!!account.serviceAccountEmail} help={help('service')} />
              {account.serviceAccountEmail && <>
                <div className="flex flex-wrap items-center gap-2 text-sm"><code className="break-all">{account.serviceAccountEmail}</code><GoogleCopyButton value={account.serviceAccountEmail} label="Service Account email" /></div>
                <Toggle name="clearSharedKey" label="Remove shared Service Account key" checked={false} />
              </>}
            </div>}
          </div>
          <button type="submit" className={primary}>Save reporting credentials</button>
          </form>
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
          </details>
        </Section>
    </fieldset>}
  </section>;
}
