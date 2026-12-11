'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import { Cloud, Info, Mail, RefreshCw } from 'lucide-react';
import { cmsFetch, type CmsFetchResult } from '@/lib/cms-fetch';
import { isDomain, isMailbox, propertyUrl, senderDomain } from '@/lib/integrations/fields';
import type { IntegrationAction } from '@/lib/integrations/resend-actions';
import type { integrationView } from '@/lib/integrations/store';
import { actionHelp, fieldHelp, type IntegrationHelp } from './integration-help';
import GoogleInsightsPanel from './GoogleInsightsPanel';
import { CanonicalSettingsLink, GoogleHelpButton } from './GoogleSetupHelp';
import { CloudflareDependency, ZoneChoice, type CloudflareView } from './CloudflareDependency';
import { DnsRecords, type DnsPreviewData } from './IntegrationDnsRecords';
import styles from './IntegrationsPanel.module.css';

type View = ReturnType<typeof integrationView>;
type Action = IntegrationAction | 'save';
type Toast = (type: 'success' | 'error', message: string) => void;

const endpoint = '/api/v1/cms/integrations';

const actionMessages: Record<Action, string> = {
  save: 'Configuration saved.',
  validate: 'Validation finished.',
  preview: 'DNS preview is ready.',
  provision: 'Provisioning request completed.',
  check: 'Verification status refreshed.',
  enable: 'Integration enabled.',
  disable: 'Integration disabled.',
};

function request<T>(method: 'GET' | 'POST', body?: unknown, signal?: AbortSignal) {
  return cmsFetch<T>(endpoint, { method, token: localStorage.getItem('token'), body, signal, useServerMessage: true });
}

function InfoButton({ label, help }: { label: string; help: IntegrationHelp }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const reference = trigger.current;
    const floating = panel.current;
    if (!open || !reference || !floating) return;

    return autoUpdate(reference, floating, () => {
      void computePosition(reference, floating, {
        strategy: 'fixed',
        placement: 'bottom-start',
        middleware: [offset(8), flip(), shift({ padding: 12, crossAxis: true })],
      }).then(({ x, y }) => {
        if (!floating.matches(':popover-open')) return;
        Object.assign(floating.style, { left: x + 'px', top: y + 'px', visibility: 'visible' });
      });
    });
  }, [open]);

  return (
    <>
      <button ref={trigger} type="button" popoverTarget={id} aria-expanded={open} aria-controls={id} aria-label={'Thông tin về ' + label} lang="vi"
        className={styles.info}>
        <Info size={15} aria-hidden />
      </button>
      <div ref={panel} id={id} popover="auto" lang="vi"
        className={`${styles.popover} text-sm leading-relaxed`}
        onToggle={(event) => {
          const isOpen = event.newState === 'open';
          if (!isOpen) event.currentTarget.style.visibility = 'hidden';
          setOpen(isOpen);
        }}>
        <p lang="en" className="mb-1 font-semibold">{label}</p>
        <p>{help.text}</p>
        {help.link && <a href={help.link.href} target="_blank" rel="noreferrer"
          className={`${styles.link} mt-2 inline-block`}>
          {help.link.label}
        </a>}
      </div>
    </>
  );
}

function FieldLabel({ htmlFor, label, help, optional }: { htmlFor: string; label: string; help: IntegrationHelp; optional?: boolean }) {
  return (
    <div className={styles.fieldLabel}>
      <label htmlFor={htmlFor}>{label}</label>
      <InfoButton label={label} help={help} />
      {optional && <span aria-hidden className={`${styles.muted} text-xs`}>Optional</span>}
    </div>
  );
}

function InfoAction({ label, help, children, ...button }: ComponentProps<'button'> & { label: string; help: IntegrationHelp }) {
  return (
    <div className={styles.actionPair}>
      <button {...button}>{children ?? label}</button>
      <InfoButton label={label} help={help} />
    </div>
  );
}

function Field({ name, label, value, secret, stored, required, optional, placeholder, help }: {
  name: string;
  label: string;
  value?: string;
  secret?: boolean;
  stored?: boolean;
  required?: boolean;
  optional?: boolean;
  placeholder?: string;
  help: IntegrationHelp;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <FieldLabel htmlFor={id} label={label} help={help} optional={optional} />
      <input
        id={id}
        name={name}
        className={styles.input}
        type={secret ? 'password' : 'text'}
        autoComplete={secret ? 'new-password' : 'off'}
        spellCheck={false}
        defaultValue={secret ? undefined : value}
        required={required && !stored}
        placeholder={stored ? 'Saved. Type a new value.' : placeholder}
      />
    </div>
  );
}

function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.formRow}>
      <h4 id={id} className="text-sm leading-8">{title}</h4>
      <div className={`${styles.fieldGrid} ${styles.emailFields}`}>{children}</div>
    </section>
  );
}

function DnsPreview({ preview, onConfirm, help }: { preview: DnsPreviewData; onConfirm: () => void; help: IntegrationHelp }) {
  const conflicts = preview.changes.some(({ action }) => action === 'conflict');
  return <div className={styles.notice + ' space-y-3'}>
    <h4 className="text-sm font-semibold">{preview.manual ? 'DNS records to add manually' : 'DNS change preview'}</h4>
    <DnsRecords records={preview.changes} showAction={!preview.manual} />
    {conflicts
      ? <p className={styles.error + ' text-sm'}>Review the conflicting records in Cloudflare. Generate a new preview after resolving them.</p>
      : <InfoAction type="button" className={styles.primary} label={preview.manual ? 'I added the records. Verify in Resend' : 'Confirm and provision'} help={help} onClick={onConfirm} />}
  </div>;
}

function validateInput(config: Record<string, string>, credentials: Record<string, string>, view: View) {
  const has = (name: string) => Boolean(credentials[name] || view.credentials[name]);
  if (!isDomain(config.sendingDomain)) return 'Enter a valid sending domain.';
  if (config.receivingDomain && !isDomain(config.receivingDomain)) return 'Enter a valid receiving domain or leave it blank.';
  if (senderDomain(config.from) !== config.sendingDomain.toLowerCase()) return 'Use a sender email address on the sending domain.';
  if (config.webhookOrigin && !propertyUrl(config.webhookOrigin, true)) return 'Enter the public HTTPS site origin for the webhook.';
  if (!has('apiKey')) return 'Enter the Resend API key.';
  if (config.replyTo && !isMailbox(config.replyTo)) return 'Enter a valid reply-to email address.';
}

function CloudflareSettings({ view, onSaved, onToast, refresh }: {
  view: CloudflareView; onSaved: (view: CloudflareView) => void; onToast: Toast; refresh: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const tokenForm = useRef<HTMLFormElement>(null);
  const sourceNames = { resend: 'Resend', 'search-console': 'Search Console', environment: 'Server environment' };
  const status = view.conflict.length ? 'Credential conflict' : view.validation === 'error' ? 'Connection test failed'
    : view.connected ? 'Connected' : view.configured ? 'Token available' : 'Disconnected';

  async function run(action: string, payload: object = {}) {
    setPending(true);
    setMessage('');
    const result = await request<{ integration: CloudflareView }>('POST', { kind: 'cloudflare', revision: view.revision, action, ...payload });
    if (result.ok) {
      onSaved(result.data.integration);
      tokenForm.current?.reset();
      onToast('success', action === 'validate' ? 'Cloudflare can read the zone and DNS records.' : 'Cloudflare settings updated.');
    } else {
      setMessage(result.message);
      await refresh();
    }
    setPending(false);
  }

  return <section id="cloudflare-settings" tabIndex={-1} aria-labelledby="cloudflare-heading">
    <header className={`${styles.providerHeading} flex flex-wrap items-center justify-between gap-2`}>
      <h3 id="cloudflare-heading" className="flex items-center gap-2 text-base"><Cloud size={17} className={styles.accent} aria-hidden /> Cloudflare</h3>
      <GoogleHelpButton guide="cloudflare" values={{ domain: view.defaultDomain }} setup dialogClassName={styles.guideDialog} />
    </header>
    <form ref={tokenForm} onSubmit={(event) => {
      event.preventDefault();
      const apiToken = String(new FormData(event.currentTarget).get('apiToken') ?? '').trim();
      void run('save', { credentials: { apiToken } });
    }}>
      <fieldset disabled={pending || view.busy} className="min-w-0">
        <FieldGroup title="Shared DNS credentials">
          <Field name="apiToken" label="Cloudflare API token" help={fieldHelp.cloudflareToken} secret stored={view.credentials.apiToken} />
          <div className={`${styles.muted} space-y-1 text-sm`}>
            <p role="status">{pending ? 'Working…' : status}</p>
            <p>{view.defaultDomain ? `Default domain ${view.defaultDomain}` : 'Set the default domain in Website Configuration.'}</p>
            {view.zone && <p className="break-words">Resolved zone {view.zone.name} · {view.zone.id}</p>}
            {view.permissions.length > 0 && <p>Confirmed permissions {view.permissions.join(', ')}. DNS Edit is checked when applying records.</p>}
            {view.lastSuccessfulTest && <p>Last successful test {new Date(view.lastSuccessfulTest).toLocaleString()}</p>}
          </div>
          {view.legacy && <div className={`${styles.notice} col-span-full space-y-2 text-sm`}>
            <p>{view.conflict.length
              ? 'Different Cloudflare credentials were found. Choose a credential for Resend and Search Console, or save a token that covers both. Each integration can use its previous credential until you make a choice.'
              : 'Use the existing deployment token for the shared Cloudflare connection.'}</p>
            <div className="flex flex-wrap gap-2">
              {view.legacySources.map((source) => <button key={source} type="button" className={styles.button}
                onClick={() => void run('select-legacy', { source })}>Use {sourceNames[source]} credential</button>)}
            </div>
          </div>}
        </FieldGroup>
        <div className={`${styles.footer} space-y-2`}>
          {(message || view.lastError) && <p role="alert" className={styles.error}>{message || view.lastError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={styles.primary}>{view.credentials.apiToken ? 'Replace API token' : 'Save API token'}</button>
            <button type="button" className={styles.button} disabled={!view.revision || !view.configured} onClick={() => void run('validate')}>Test Cloudflare connection</button>
            {view.revision && view.configured && <button type="button" className={styles.button} onClick={() => {
              if (window.confirm('Disconnect shared Cloudflare access for Resend and Search Console? Existing DNS records stay in place.')) {
                void run('disable', { confirm: true });
              }
            }}>Disconnect Cloudflare</button>}
          </div>
        </div>
      </fieldset>
    </form>
  </section>;
}

function EmailSettings({ view, onSaved, onToast, refresh, cloudflare }: {
  view: View;
  onSaved: (view: View) => void;
  onToast: Toast;
  refresh: () => Promise<void>;
  cloudflare?: CloudflareView;
}) {
  const { config, credentials, enabled, revision } = view;
  const kind = 'resend';
  const [preview, setPreview] = useState<DnsPreviewData | null>(null);
  const [pending, setPending] = useState<Action | null>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const failed = view.validation === 'error' || view.provisioning === 'error';
  const status = pending || view.busy ? (pending === 'validate' ? 'Validating' : 'Working')
    : failed ? 'Error'
      : enabled ? 'Active'
        : view.provisioning === 'pending' ? 'Pending verification'
          : revision ? 'Disabled' : 'Not configured';
  const value = (name: string) => config[name] || '';
  const hasSecret = (name: string) => Boolean(credentials[name]);
  async function run(action: Action, payload: object = {}) {
    setPending(action);
    setError('');
    const result = await request<{ integration: View; preview?: DnsPreviewData }>('POST', { kind, revision, action, ...payload });
    if (result.ok) {
      setDirty(false);
      setPreview(result.data.preview ?? null);
      onSaved(result.data.integration);
      onToast('success', actionMessages[action]);
    } else {
      setPreview(null);
      setError(result.status === 409 ? 'The action or preview changed. Review the current status and try again.' : result.message);
      onToast('error', result.message);
      await refresh();
    }
    setPending(null);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config: Record<string, string> = {};
    const credentials: Record<string, string> = {};
    for (const [name, entry] of new FormData(event.currentTarget)) {
      const value = String(entry).trim();
      if (name.startsWith('secret.')) credentials[name.slice(7)] = value;
      else config[name] = value;
    }
    const problem = validateInput(config, credentials, view);
    if (problem) {
      setError(problem);
      return;
    }
    void run('save', { config, credentials });
  }

  return (
    <section aria-labelledby={kind + '-heading'}>
      <header className={`${styles.providerHeading} flex flex-wrap items-center justify-between gap-x-4 gap-y-2`}>
        <div className="min-w-0">
          <h3 id={kind + '-heading'} className="flex items-center gap-2 text-base">
            <Mail size={17} className={`${styles.accent} shrink-0`} aria-hidden /> Resend
          </h3>
          <p className={`${styles.muted} mt-1 text-sm`}>Manage Insider email, sending domains, and webhooks.</p>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm" aria-live="polite">
          <span className={failed ? styles.error : enabled ? styles.success : styles.muted}>{status}</span>
          {view.lastValidatedAt && <p className={`${styles.muted} text-xs`}>Last validated {new Date(view.lastValidatedAt).toLocaleString()}</p>}
          <GoogleHelpButton guide="resend" values={{}} setup dialogClassName={styles.guideDialog} />
        </div>
      </header>
      <form onSubmit={save} onChange={() => { setDirty(true); setPreview(null); setError(''); }}>
        <fieldset disabled={Boolean(pending) || view.busy} className="min-w-0">
          <FieldGroup title="Credentials">
            <Field name="secret.apiKey" label="Resend API key" help={fieldHelp.resendKey} secret stored={hasSecret('apiKey')} />
          </FieldGroup>
          <FieldGroup title="Email settings">
            <Field name="sendingDomain" label="Sending domain" help={fieldHelp.sendingDomain} value={value('sendingDomain')} placeholder="example.com" />
            <Field name="receivingDomain" label="Receiving domain" help={fieldHelp.receivingDomain} value={value('receivingDomain')} placeholder="inbound.example.com" optional />
            <Field name="from" label="Sender identity" help={fieldHelp.sender} value={value('from')} placeholder="Insider <insider@example.com>" />
            <Field name="replyTo" label="Reply-to email" help={fieldHelp.replyTo} value={value('replyTo')} placeholder="support@example.com" optional />
            <Field name="siteName" label="Email display name" help={fieldHelp.siteName} value={value('siteName')} optional />
          </FieldGroup>
          <FieldGroup title="DNS">
            <div className="col-span-full"><CloudflareDependency cloudflare={cloudflare} /></div>
            <label className="space-y-1 text-sm">
              <span>DNS management</span>
              <select name="dnsMode" className={styles.input} defaultValue={value('dnsMode') || 'automatic'}>
                <option value="automatic">Use Cloudflare when connected</option>
                <option value="manual">Add DNS records manually</option>
              </select>
            </label>
            {(cloudflare?.configured || config.sendingZoneId || config.receivingZoneId) && <details className={styles.disclosure}>
              <summary>Choose Cloudflare zones</summary>
              <div className="space-y-3">
                <ZoneChoice name="sendingZoneId" label="Sending DNS zone" value={config.sendingZoneId} />
                <ZoneChoice name="receivingZoneId" label="Receiving DNS zone" value={config.receivingZoneId} />
              </div>
            </details>}
          </FieldGroup>
          <FieldGroup title="Webhook">
            <Field name="webhookOrigin" label="Webhook site origin" help={fieldHelp.webhookOrigin} value={value('webhookOrigin')} placeholder="https://example.com" optional />
            <Field name="secret.webhookSecret" label="Webhook signing secret" help={fieldHelp.webhookSecret} secret stored={hasSecret('webhookSecret')} optional />
          </FieldGroup>
          <div className={styles.footer}>
            <div className="min-w-0 space-y-3">
              {view.lastError && <p role="alert" className={`${styles.notice} ${styles.error} text-sm`}>{view.lastError}</p>}
              {error && error !== view.lastError && <p role="alert" className={`${styles.error} text-sm`}>{error}</p>}
              {preview && <DnsPreview preview={preview} help={actionHelp.provision.resend} onConfirm={() => void run('provision', { approval: preview.approval })} />}
              <div className="flex flex-wrap gap-2">
                <InfoAction type="submit" className={styles.primary} label="Save configuration" help={actionHelp.save} disabled={!dirty} />
                <InfoAction type="button" className={styles.button} label="Validate" help={actionHelp.validate[kind]}
                  disabled={!revision || dirty || !hasSecret('apiKey')} onClick={() => void run('validate')} />
                <InfoAction type="button" className={styles.button} label="Preview DNS changes" help={actionHelp.preview.resend}
                  disabled={view.validation !== 'valid' || dirty} onClick={() => void run('preview')} />
                <InfoAction type="button" className={styles.button} label="Check verification" help={actionHelp.check.resend}
                  disabled={!revision || dirty} onClick={() => void run('check')} />
                <InfoAction type="button" className={styles.button} label={enabled ? 'Disable' : 'Enable'} help={enabled ? actionHelp.disable : actionHelp.enable[kind]}
                  disabled={!revision || (!enabled && (view.validation !== 'valid' || dirty))} onClick={() => void run(enabled ? 'disable' : 'enable')} />
              </div>
              {enabled && dirty && <p className={`${styles.accent} text-sm`}>Saving changes disables this integration until you enable the updated configuration.</p>}
            </div>
          </div>
        </fieldset>
      </form>
    </section>
  );
}

export default function IntegrationsPanel({ onToast }: { onToast: Toast }) {
  const [items, setItems] = useState<View[] | null>(null);
  const cloudflare = items?.find((view): view is CloudflareView => view.kind === 'cloudflare' && 'configured' in view);
  const [loadError, setLoadError] = useState('');

  function updateList(result: CmsFetchResult<View[]>) {
    if (result.ok) {
      setItems(result.data);
      setLoadError('');
    } else {
      setLoadError(result.message);
    }
  }

  async function load() {
    updateList(await request<View[]>('GET'));
  }

  useEffect(() => {
    const controller = new AbortController();
    void request<View[]>('GET', undefined, controller.signal).then((result) => {
      if (!controller.signal.aborted) updateList(result);
    });
    return () => controller.abort();
  }, []);

  function update(next: View) {
    setItems((current) => current?.map((item) => item.kind === next.kind ? next : item) ?? null);
  }

  return (
    <div className={styles.panel}>
      <header className={`${styles.heading} grid gap-1`}>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h2 className="text-xl tracking-tight sm:text-2xl">Integrations</h2>
          <InfoAction type="button" className={styles.button} label="Refresh status" help={actionHelp.refresh} onClick={() => void load()}>
            <RefreshCw size={14} aria-hidden /> Refresh status
          </InfoAction>
        </div>
        <p className={`${styles.muted} text-sm`}>Manage website settings, DNS, email, site verification, and Google Analytics.</p>
        {loadError && <p role="alert" className={`${styles.error} text-sm`}>{loadError}</p>}
        {!items && !loadError && <p role="status" className={`${styles.muted} text-sm`}>Loading integrations…</p>}
      </header>
      <div className={`${styles.footer} flex flex-wrap items-center justify-between gap-2`}>
        <h3 className="text-sm font-semibold">Website Configuration</h3>
        <CanonicalSettingsLink />
      </div>
      {cloudflare && <CloudflareSettings view={cloudflare} onSaved={update} onToast={onToast} refresh={load} />}
      {items?.filter((view) => view.kind === 'resend').map((view) => <EmailSettings key={view.kind + ':' + view.revision} view={view} onSaved={update} refresh={load} onToast={onToast} cloudflare={cloudflare} />)}
      <GoogleInsightsPanel onToast={onToast} cloudflare={cloudflare} />
    </div>
  );
}
