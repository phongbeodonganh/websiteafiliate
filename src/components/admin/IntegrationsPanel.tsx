'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent } from 'react';
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import { Info, Mail, RefreshCw } from 'lucide-react';
import { cmsFetch, type CmsFetchResult } from '@/lib/cms-fetch';
import { isDomain, isMailbox, propertyUrl, senderDomain } from '@/lib/integrations/fields';
import type { DnsChange } from '@/lib/integrations/dns';
import type { IntegrationAction } from '@/lib/integrations/resend-actions';
import type { integrationView } from '@/lib/integrations/store';
import { actionHelp, fieldHelp, type IntegrationHelp } from './integration-help';
import GoogleInsightsPanel from './GoogleInsightsPanel';

type View = ReturnType<typeof integrationView>;
type Preview = { changes: DnsChange[]; approval: string };
type Action = IntegrationAction | 'save';
type Toast = (type: 'success' | 'error', message: string) => void;

const endpoint = '/api/v1/cms/integrations';
const inputStyle = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus-visible:outline-2 focus-visible:outline-amber-400';
const buttonStyle = 'rounded-lg border border-slate-700 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-amber-400 disabled:cursor-not-allowed disabled:opacity-40';
const primaryStyle = buttonStyle + ' border-amber-400/30 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20';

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
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-amber-400/10 hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-amber-400 aria-expanded:text-amber-300">
        <Info size={15} aria-hidden />
      </button>
      <div ref={panel} id={id} popover="auto" lang="vi"
        className="invisible fixed inset-auto m-0 max-h-[calc(100dvh-1.5rem)] w-[22rem] max-w-[calc(100vw-1.5rem)] overflow-auto rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm leading-relaxed text-slate-200 shadow-xl shadow-black/40"
        onToggle={(event) => {
          const isOpen = event.newState === 'open';
          if (!isOpen) event.currentTarget.style.visibility = 'hidden';
          setOpen(isOpen);
        }}>
        <p lang="en" className="mb-1 font-semibold text-amber-200">{label}</p>
        <p>{help.text}</p>
        {help.link && <a href={help.link.href} target="_blank" rel="noreferrer"
          className="mt-2 inline-block text-amber-300 underline underline-offset-4 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-amber-400">
          {help.link.label}
        </a>}
      </div>
    </>
  );
}

function FieldLabel({ htmlFor, label, help, optional }: { htmlFor: string; label: string; help: IntegrationHelp; optional?: boolean }) {
  return (
    <div className="flex items-center gap-1 text-sm font-medium text-slate-200">
      <label htmlFor={htmlFor}>{label}</label>
      <InfoButton label={label} help={help} />
      {optional && <span aria-hidden className="text-xs font-normal text-slate-400">Optional</span>}
    </div>
  );
}

function InfoAction({ label, help, children, ...button }: ComponentProps<'button'> & { label: string; help: IntegrationHelp }) {
  return (
    <div className="inline-flex items-center gap-0.5">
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
    <div>
      <FieldLabel htmlFor={id} label={label} help={help} optional={optional} />
      <input
        id={id}
        name={name}
        className={inputStyle}
        type={secret ? 'password' : 'text'}
        autoComplete={secret ? 'new-password' : 'off'}
        spellCheck={false}
        defaultValue={secret ? undefined : value}
        required={required && !stored}
        placeholder={stored ? 'Saved. Enter a new value to replace it.' : placeholder}
      />
    </div>
  );
}

function DnsPreview({ preview, onConfirm, help }: { preview: Preview; onConfirm: () => void; help: IntegrationHelp }) {
  const conflicts = preview.changes.some(({ action }) => action === 'conflict');
  return (
    <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-950/70 p-4">
      <h4 className="text-sm font-semibold text-white">DNS change preview</h4>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-300">
          <thead className="border-b border-slate-700 text-slate-400">
            <tr>{['Action', 'Type', 'DNS name', 'Value', 'Priority'].map((label) => <th className="p-2" key={label}>{label}</th>)}</tr>
          </thead>
          <tbody>
            {preview.changes.map((change, index) => (
              <tr key={change.zoneId + change.name + change.type + index} className="border-b border-slate-800 last:border-b-0">
                <td className={'p-2 font-semibold capitalize ' + (change.action === 'conflict' ? 'text-rose-300' : 'text-amber-200')}>{change.action}</td>
                <td className="p-2">{change.type}</td>
                <td className="p-2 font-mono">{change.name}</td>
                <td className="max-w-xs break-all p-2 font-mono">{change.content}</td>
                <td className="p-2">{change.priority ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {conflicts
        ? <p className="text-sm text-rose-300">Review the conflicting records in Cloudflare. Generate a new preview after resolving them.</p>
        : <InfoAction type="button" className={primaryStyle} label="Confirm and provision" help={help} onClick={onConfirm} />}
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

function IntegrationCard({ view, onSaved, onToast, refresh }: {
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
    <section aria-labelledby={kind + '-heading'} className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/50">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 p-5 sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-2.5 text-amber-300"><Mail size={19} aria-hidden /></span>
          <div>
            <h3 id={kind + '-heading'} className="text-lg font-bold text-white">Resend and Cloudflare</h3>
            <p className="text-sm text-slate-400">Manage Insider email and the Cloudflare connection shared by Search Console.</p>
          </div>
        </div>
        <div className="space-y-1 text-sm" aria-live="polite">
          <span className={'inline-block rounded-md border px-2 py-1 text-xs font-semibold ' + (failed ? 'border-rose-400/30 text-rose-300' : enabled ? 'border-emerald-400/30 text-emerald-300' : 'border-slate-700 text-slate-300')}>{status}</span>
          {view.lastValidatedAt && <p className="text-xs text-slate-400">Last validated {new Date(view.lastValidatedAt).toLocaleString()}</p>}
        </div>
      </header>
      <form className="p-5 sm:p-6" onSubmit={save} onChange={() => { setDirty(true); setPreview(null); setError(''); }}>
        <fieldset disabled={Boolean(pending) || view.busy} className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
              <Field name="secret.apiKey" label="Resend API key" help={fieldHelp.resendKey} secret stored={hasSecret('apiKey')} />
              <Field name="secret.cloudflareToken" label="Cloudflare API token" help={fieldHelp.cloudflareToken} secret stored={hasSecret('cloudflareToken')} required />
              <Field name="sendingDomain" label="Sending domain" help={fieldHelp.sendingDomain} value={value('sendingDomain')} placeholder="example.com" />
              <Field name="receivingDomain" label="Receiving domain" help={fieldHelp.receivingDomain} value={value('receivingDomain')} placeholder="inbound.example.com" optional />
              <Field name="from" label="Sender identity" help={fieldHelp.sender} value={value('from')} placeholder="Insider <insider@example.com>" />
              <Field name="replyTo" label="Reply-to email" help={fieldHelp.replyTo} value={value('replyTo')} placeholder="support@example.com" optional />
              <Field name="siteName" label="Email display name" help={fieldHelp.siteName} value={value('siteName')} optional />
              <Field name="zoneId" label="Cloudflare Zone ID" help={fieldHelp.zoneId} value={value('zoneId')} optional />
              <Field name="webhookOrigin" label="Webhook site origin" help={fieldHelp.webhookOrigin} value={value('webhookOrigin')} placeholder="https://example.com" optional />
              <Field name="secret.webhookSecret" label="Webhook signing secret" help={fieldHelp.webhookSecret} secret stored={hasSecret('webhookSecret')} optional />
          </div>
          {!hasSecret('apiKey') && <p className="text-sm text-slate-400">For Search Console DNS verification, you can save just the Cloudflare token. Use a token with Zone Read and DNS Edit for your domain.</p>}
          {view.lastError && <p role="alert" className="rounded-lg border border-rose-400/25 bg-rose-400/5 p-3 text-sm text-rose-200">{view.lastError}</p>}
          {error && error !== view.lastError && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          {preview && <DnsPreview preview={preview} help={actionHelp.provision.resend} onConfirm={() => void run('provision', { approval: preview.approval })} />}
          <div className="flex flex-wrap gap-2">
            <InfoAction type="submit" className={primaryStyle} label="Save configuration" help={actionHelp.save} disabled={!dirty} />
            <InfoAction type="button" className={buttonStyle} label="Validate" help={actionHelp.validate[kind]}
              disabled={!revision || dirty || !hasSecret('apiKey')} onClick={() => void run('validate')} />
              <InfoAction type="button" className={buttonStyle} label="Preview DNS changes" help={actionHelp.preview.resend}
                disabled={view.validation !== 'valid' || dirty} onClick={() => void run('preview')} />
              <InfoAction type="button" className={buttonStyle} label="Check verification" help={actionHelp.check.resend}
                disabled={!revision || dirty} onClick={() => void run('check')} />
            <InfoAction type="button" className={buttonStyle} label={enabled ? 'Disable' : 'Enable'} help={enabled ? actionHelp.disable : actionHelp.enable[kind]}
              disabled={!revision || (!enabled && (view.validation !== 'valid' || dirty))} onClick={() => void run(enabled ? 'disable' : 'enable')} />
          </div>
          {enabled && dirty && <p className="text-xs text-amber-300">Saving changes disables this integration until you enable the updated configuration.</p>}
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
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 className="mb-1 text-2xl font-bold text-white">Integrations</h2><p className="text-sm text-slate-400">Manage email, site verification, and Google Analytics.</p></div>
        <InfoAction type="button" className={buttonStyle + ' inline-flex items-center gap-2'} label="Refresh status" help={actionHelp.refresh} onClick={() => void load()}>
          <RefreshCw size={14} aria-hidden /> Refresh status
        </InfoAction>
      </div>
      {loadError && <p role="alert" className="text-sm text-rose-300">{loadError}</p>}
      {!items && !loadError && <p role="status" className="text-sm text-slate-400">Loading integrations…</p>}
      <GoogleInsightsPanel onToast={onToast} />
      {items?.filter((view) => view.kind === 'resend').map((view) => <IntegrationCard key={view.kind + ':' + view.revision} view={view} onSaved={update} refresh={load} onToast={onToast} />)}
    </div>
  );
}
