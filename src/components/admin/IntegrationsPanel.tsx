'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import { Info, Mail, RefreshCw } from 'lucide-react';
import { cmsFetch, type CmsFetchResult } from '@/lib/cms-fetch';
import { isDomain, isMailbox, propertyUrl, senderDomain } from '@/lib/integrations/fields';
import type { DnsChange } from '@/lib/integrations/dns';
import type { IntegrationAction } from '@/lib/integrations/resend-actions';
import type { integrationView } from '@/lib/integrations/store';
import { actionHelp, fieldHelp, type IntegrationHelp } from './integration-help';
import GoogleInsightsPanel from './GoogleInsightsPanel';
import styles from './IntegrationsPanel.module.css';

type View = ReturnType<typeof integrationView>;
type Preview = { changes: DnsChange[]; approval: string };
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
  return cmsFetch<T>(endpoint, { method, token: localStorage.getItem('token'), body, signal });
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

function DnsPreview({ preview, onConfirm, help }: { preview: Preview; onConfirm: () => void; help: IntegrationHelp }) {
  const conflicts = preview.changes.some(({ action }) => action === 'conflict');
  return (
    <div className={`${styles.notice} space-y-3`}>
      <h4 className="text-sm font-semibold">DNS change preview</h4>
      <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="DNS records">
        <table className={`${styles.previewTable} w-full text-left text-xs`}>
          <thead className={styles.muted}>
            <tr>{['Action', 'Type', 'DNS name', 'Value', 'Priority'].map((label) => <th key={label}>{label}</th>)}</tr>
          </thead>
          <tbody>
            {preview.changes.map((change, index) => (
              <tr key={change.zoneId + change.name + change.type + index}>
                <td className={`font-medium capitalize ${change.action === 'conflict' ? styles.error : styles.accent}`}>{change.action}</td>
                <td>{change.type}</td>
                <td className={`${styles.dnsName} font-mono`}>{change.name}</td>
                <td className={`${styles.dnsValue} font-mono`}>{change.content}</td>
                <td>{change.priority ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {conflicts
        ? <p className={`${styles.error} text-sm`}>Review the conflicting records in Cloudflare. Generate a new preview after resolving them.</p>
        : <InfoAction type="button" className={styles.primary} label="Confirm and provision" help={help} onClick={onConfirm} />}
    </div>
  );
}

function validateInput(config: Record<string, string>, credentials: Record<string, string>, view: View) {
  const has = (name: string) => Boolean(credentials[name] || view.credentials[name]);
  const cloudflareOnly = has('cloudflareToken') && !has('apiKey')
    && !config.sendingDomain && !config.receivingDomain && !config.from && !config.webhookOrigin && !credentials.webhookSecret;
  if (cloudflareOnly) return;
  if (!isDomain(config.sendingDomain)) return 'Enter a valid sending domain.';
  if (config.receivingDomain && !isDomain(config.receivingDomain)) return 'Enter a valid receiving domain or leave it blank.';
  if (senderDomain(config.from) !== config.sendingDomain.toLowerCase()) return 'Use a sender email address on the sending domain.';
  if (config.webhookOrigin && !propertyUrl(config.webhookOrigin, true)) return 'Enter the public HTTPS site origin for the webhook.';
  if (!has('apiKey') || !has('cloudflareToken')) return 'Enter both the Resend API key and Cloudflare API token.';
  if (config.replyTo && !isMailbox(config.replyTo)) return 'Enter a valid reply-to email address.';
}

function EmailSettings({ view, onSaved, onToast, refresh }: {
  view: View;
  onSaved: (view: View) => void;
  onToast: Toast;
  refresh: () => Promise<void>;
}) {
  const { config, credentials, enabled, revision } = view;
  const kind = 'resend';
  const [preview, setPreview] = useState<Preview | null>(null);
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
    const result = await request<{ integration: View; preview?: Preview }>('POST', { kind, revision, action, ...payload });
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
            <Mail size={17} className={`${styles.accent} shrink-0`} aria-hidden /> Resend and Cloudflare
          </h3>
          <p className={`${styles.muted} mt-1 text-sm`}>Manage Insider email and the Cloudflare connection shared by Search Console.</p>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm" aria-live="polite">
          <span className={failed ? styles.error : enabled ? styles.success : styles.muted}>{status}</span>
          {view.lastValidatedAt && <p className={`${styles.muted} text-xs`}>Last validated {new Date(view.lastValidatedAt).toLocaleString()}</p>}
        </div>
      </header>
      <form onSubmit={save} onChange={() => { setDirty(true); setPreview(null); setError(''); }}>
        <fieldset disabled={Boolean(pending) || view.busy} className="min-w-0">
          <FieldGroup title="Credentials">
            <Field name="secret.apiKey" label="Resend API key" help={fieldHelp.resendKey} secret stored={hasSecret('apiKey')} />
            <Field name="secret.cloudflareToken" label="Cloudflare API token" help={fieldHelp.cloudflareToken} secret stored={hasSecret('cloudflareToken')} required />
            <Field name="zoneId" label="Cloudflare Zone ID" help={fieldHelp.zoneId} value={value('zoneId')} optional />
            {!hasSecret('apiKey') && <p className={`${styles.muted} col-span-full text-sm`}>For Search Console DNS verification, you can save just the Cloudflare token. Use a token with Zone Read and DNS Edit for your domain.</p>}
          </FieldGroup>
          <FieldGroup title="Email settings">
            <Field name="sendingDomain" label="Sending domain" help={fieldHelp.sendingDomain} value={value('sendingDomain')} placeholder="example.com" />
            <Field name="receivingDomain" label="Receiving domain" help={fieldHelp.receivingDomain} value={value('receivingDomain')} placeholder="inbound.example.com" optional />
            <Field name="from" label="Sender identity" help={fieldHelp.sender} value={value('from')} placeholder="Insider <insider@example.com>" />
            <Field name="replyTo" label="Reply-to email" help={fieldHelp.replyTo} value={value('replyTo')} placeholder="support@example.com" optional />
            <Field name="siteName" label="Email display name" help={fieldHelp.siteName} value={value('siteName')} optional />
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
        <p className={`${styles.muted} text-sm`}>Manage email, site verification, and Google Analytics.</p>
        {loadError && <p role="alert" className={`${styles.error} text-sm`}>{loadError}</p>}
        {!items && !loadError && <p role="status" className={`${styles.muted} text-sm`}>Loading integrations…</p>}
      </header>
      <GoogleInsightsPanel onToast={onToast} />
      {items?.filter((view) => view.kind === 'resend').map((view) => <EmailSettings key={view.kind + ':' + view.revision} view={view} onSaved={update} refresh={load} onToast={onToast} />)}
    </div>
  );
}
