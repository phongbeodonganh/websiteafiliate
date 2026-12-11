'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Info, X } from 'lucide-react';
import Link from 'next/link';
import {
  apiCards, canonicalSettingsHref, guides, oauthAddress, oauthCopy, resources, reviewed, scopeRows,
  type Guide, type GuideId, type GuideValue, type Language, type LocalText,
} from './google-setup-content';
import { issues, type Issue } from './google-setup-troubleshooting';

type Resource = keyof typeof resources;

export interface GoogleGuideValues {
  name?: string;
  canonical?: string;
  base?: string;
  redirect?: string;
  domain?: string;
  property?: string;
  measurement?: string;
  searchUrl?: string;
  baseError?: 'missing' | 'invalid' | null;
  gaReporting?: boolean;
  gaDiscovery?: boolean;
  search?: boolean;
}

const labels: Record<GuideValue, LocalText> = {
  name: ['Suggested app or client name', 'Tên ứng dụng hoặc client gợi ý'],
  canonical: ['Canonical Website URL', 'URL chính thức của website'],
  base: ['Application Base URL', 'URL gốc của ứng dụng'],
  redirect: ['Authorized redirect URI', 'URI chuyển hướng được phép'],
  domain: ['Domain (without the URL scheme)', 'Tên miền (bỏ giao thức URL)'],
  property: ['GA4 Property ID', 'GA4 Property ID'],
  measurement: ['GA4 Measurement ID', 'GA4 Measurement ID'],
  searchUrl: ['GSC Site URL', 'URL property Search Console'],
};

const featureLabels = {
  gaReporting: ['Required for GA4 reporting', 'Cần cho báo cáo GA4'],
  gaDiscovery: ['Required for GA4 discovery', 'Cần để tìm property GA4'],
  search: ['Required for Search Console', 'Cần cho Search Console'],
  verification: ['Optional for manual or existing verification', 'Có thể bỏ qua khi xác minh thủ công hoặc đã xác minh'],
} satisfies Record<string, LocalText>;

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500';
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 ' + focus;
const link = 'font-medium text-amber-800 underline decoration-amber-500/60 underline-offset-4 dark:text-amber-300 ' + focus;
const card = 'rounded-xl border border-slate-200 p-3 dark:border-slate-700';
const sectionHeading = 'font-semibold text-slate-950 dark:text-white';
const selectText = (language: Language, content: LocalText) => content[language === 'vi' ? 1 : 0];
const prerequisites: LocalText = ['What you need', 'Bạn cần chuẩn bị'];

function OfficialLink({ resource }: { resource: Resource }) {
  const [label, url] = resources[resource];
  return <a className={link} lang="en" href={url} target="_blank" rel="noreferrer">{label}</a>;
}

export function GoogleCopyButton({ value, label, language = 'en' }: { value: string; label: string; language?: Language }) {
  const [feedback, setFeedback] = useState<'copied' | 'error'>();
  const t = (copy: LocalText) => selectText(language, copy);
  return <span className="inline-flex shrink-0 items-center">
    <button type="button" aria-label={t(['Copy ', 'Sao chép ']) + label}
      className={'inline-flex size-8 items-center justify-center rounded-lg border border-slate-300 hover:bg-amber-400/15 dark:border-slate-700 ' + focus}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setFeedback('copied');
        } catch {
          setFeedback('error');
        }
      }}>
      {feedback === 'copied' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
    </button>
    <span role="status" className={feedback === 'error' ? 'ms-2 max-w-32 text-xs' : 'sr-only'}>
      {feedback === 'copied' ? t(['Copied to clipboard.', 'Đã sao chép.'])
        : feedback === 'error' ? t(['Select and copy the value manually.', 'Hãy chọn và sao chép giá trị thủ công.']) : ''}
    </span>
  </span>;
}

export function CanonicalSettingsLink({ language = 'en' }: { language?: Language }) {
  return <Link href={canonicalSettingsHref} className={link}>
    {selectText(language, ['Open Canonical Domain URL in Settings', 'Mở ô Canonical Domain URL trong Settings'])}
  </Link>;
}

const detailedGuides: Partial<Record<GuideId, GuideId>> = {
  property: 'analytics', measurement: 'analytics', propertyType: 'search', urlPrefix: 'search',
  ownership: 'search', dnsRecord: 'search', searchUrl: 'search', clientId: 'oauth', secret: 'oauth', redirect: 'oauth',
};

export function GoogleHelpButton({ guide, values, issue, onCredentials, troubleshooting = false, setup = false, dialogClassName }: {
  guide: GuideId;
  values: GoogleGuideValues;
  issue?: Issue;
  onCredentials?: () => void;
  troubleshooting?: boolean;
  setup?: boolean;
  dialogClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState(guide);
  const trigger = useRef<HTMLButtonElement>(null);
  const detailedGuide = detailedGuides[topic];
  const label = setup ? 'Setup Guide for ' + guides[guide].title[0] : troubleshooting
    ? 'Troubleshoot ' + (issue ? issues[issue].title[0] : guides[guide].title[0]) : 'Help with ' + guides[guide].title[0];
  return <>
    <button ref={trigger} type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} data-setup-guide={setup || undefined}
      className={(setup ? 'inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-md border px-2.5 text-xs ' : 'inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-amber-400/10 hover:text-amber-300 ') + focus}
      onClick={(event) => { event.preventDefault(); setTopic(guide); setOpen(true); }}>
      {setup ? 'Setup Guide' : <Info aria-hidden size={15} />}
    </button>
    {open && createPortal(
      <GuideDialog guide={topic} values={values} issue={topic === guide ? issue : undefined} className={dialogClassName}
        onFullGuide={detailedGuide ? () => setTopic(detailedGuide) : undefined} onClose={(focusCredentials) => {
        setOpen(false);
        if (focusCredentials && onCredentials) onCredentials();
        else trigger.current?.focus();
      }} canFocusCredentials={!!onCredentials} />, document.body,
    )}
  </>;
}

function GuideDialog({ guide, values, issue, onClose, canFocusCredentials, className, onFullGuide }: {
  guide: GuideId;
  values: GoogleGuideValues;
  issue?: Issue;
  onClose: (focusCredentials: boolean) => void;
  canFocusCredentials: boolean;
  className?: string;
  onFullGuide?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const title = useId();
  const customFocus = useRef(false);
  const [language, setLanguage] = useState<Language>('en');
  const [mode, setMode] = useState<'personal' | 'external'>(issue === 'denied' ? 'external' : 'personal');
  const [selectedFeatures, setSelectedFeatures] = useState([
    ...(values.gaReporting ? ['gaReporting'] : []),
    ...(values.gaDiscovery ? ['gaDiscovery'] : []),
    ...(values.search ? ['search'] : []),
  ]);
  const t = (content: LocalText) => selectText(language, content);
  const selectedGuide: Guide = guides[guide];
  const showCanonicalHelp = ['canonical', 'redirect', 'analytics', 'search', 'ownership', 'cloudflare'].includes(guide);
  const contextualIssues = Object.entries(issues).filter(([key, item]) => key !== issue && (key !== 'base' || !values.baseError) && item.guide === guide);
  const personal = mode === 'personal';

  useEffect(() => {
    if (ref.current && !ref.current.open) {
      ref.current.showModal();
      closeButton.current?.focus();
    }
  }, []);

  function close(focusCredentials = false) {
    customFocus.current = focusCredentials;
    ref.current?.close();
  }

  function valuesBlock(keys: GuideValue[]) {
    const visible = keys.filter((key) => values[key]);
    if (!visible.length) return null;
    return <dl className="grid gap-2 text-sm">{visible.map((key) => {
      const value = values[key]!;
      const label = t(labels[key]);
      return <div key={key} className={'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 bg-slate-50 dark:bg-slate-950/60 ' + card}>
        <dt className="col-span-2 text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</dt>
        <dd className="col-span-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
          <code className="min-w-0 break-all text-xs">{value}</code>
          <GoogleCopyButton key={value} value={value} label={label} language={language} />
        </dd>
      </div>;
    })}</dl>;
  }

  function connectionAddresses() {
    return <>
      {values.baseError && issue !== 'base' && <div className={card}>
        <p className={sectionHeading}>{t(issues.base.title)}</p>
        <p>{values.baseError === 'invalid'
          ? t(['The current APP_BASE_URL is invalid, so the callback is unavailable.', 'APP_BASE_URL hiện không hợp lệ nên chưa có URI chuyển hướng.'])
          : t(['Set APP_BASE_URL to generate the callback for this deployment.', 'Hãy đặt APP_BASE_URL để tạo URI chuyển hướng cho bản triển khai này.'])}</p>
      </div>}
      <p>{t(oauthAddress.purpose)}</p>
      <p><strong>{t(prerequisites)}.</strong> {t(oauthAddress.requires)}</p>
      <ol className="list-decimal space-y-2 ps-5">{oauthAddress.steps.map((line) => <li key={line[0]}>{t(line)}</li>)}</ol>
      <p>{t(oauthAddress.canonical)}</p>
    </>;
  }

  function step(number: number, subject: LocalText, children: ReactNode) {
    return <section className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
      <h3 className={sectionHeading}>{number}. {t(subject)}</h3>
      {children}
    </section>;
  }

  const features = [
    { id: 'gaReporting', label: ['GA4 reporting', 'Báo cáo GA4'] },
    { id: 'gaDiscovery', label: ['Automatic GA4 discovery', 'Tự động tìm property GA4'] },
    { id: 'search', label: ['Google Search Console', 'Google Search Console'] },
    { id: 'verification', label: ['Automatic ownership verification', 'Tự động xác minh quyền sở hữu'] },
  ] as const;

  function isNeeded(feature: typeof apiCards[number]['feature']) {
    return selectedFeatures.includes(feature) || (feature === 'search' && selectedFeatures.includes('verification'));
  }

  const oauthGuide = <>
    {step(1, oauthAddress.title, <>
      {valuesBlock(['base', 'canonical'])}
      {connectionAddresses()}
      {!values.canonical && <CanonicalSettingsLink language={language} />}
    </>)}
    {step(2, oauthCopy.choose, <>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t(oauthCopy.choose)}</legend>
        {(['personal', 'external'] as const).map((option) => <label key={option}
          className={button + ' cursor-pointer has-checked:border-amber-500 has-checked:bg-amber-400/10'}>
          <input type="radio" name="google-setup-mode" checked={mode === option} onChange={() => setMode(option)} className="accent-amber-500" />
          {t(oauthCopy[option])}
        </label>)}
      </fieldset>
      {personal ? <>
        <p>{t(oauthCopy.personalIntro)}</p>
        <p>{t(oauthCopy.personalProject)}</p>
        <OfficialLink resource="personal" />
      </> : <>
        <p>{t(oauthCopy.externalIntro)}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-2"><OfficialLink resource="projects" /><OfficialLink resource="overview" /></div>
        {valuesBlock(['name', 'canonical', 'domain'])}
        <ol className="list-decimal space-y-2 ps-5">{oauthCopy.externalSteps.map((line) => <li key={line[0]}>{t(line)}</li>)}</ol>
      </>}
    </>)}
    {step(3, oauthCopy.credentials, <>
      <p>{t(personal ? oauthCopy.personalClient : oauthCopy.externalClient)}</p>
      <OfficialLink resource="clients" />
      {valuesBlock(['name', 'redirect'])}
      <p>{t(oauthCopy.origins)}</p>
    </>)}
    {step(4, oauthCopy.apis, <>
      <p>{t(oauthCopy.apisIntro)}</p>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
        <legend className="mb-2 font-medium">{t(['What do you want to set up?', 'Bạn muốn thiết lập gì?'])}</legend>
        {features.map(({ id, label }) => <label key={id} className="inline-flex items-center gap-2">
          <input type="checkbox" checked={selectedFeatures.includes(id)} className="accent-amber-500"
            onChange={(event) => setSelectedFeatures(event.target.checked ? [...selectedFeatures, id] : selectedFeatures.filter((value) => value !== id))} />
          {t(label)}
        </label>)}
      </fieldset>
      <ul className="grid gap-2 sm:grid-cols-2">
        {apiCards.map((api) => <li key={api.id} className={card}>
          <a className={link} href={'https://console.cloud.google.com/apis/library/' + api.id + '.googleapis.com'} target="_blank" rel="noreferrer">{api.title}</a>
          <p className="mt-1 text-xs font-semibold">{api.feature === 'verification' && isNeeded(api.feature)
            ? t(['Required for automatic verification', 'Cần để xác minh tự động']) : t(featureLabels[api.feature])}</p>
          <p className="text-xs text-slate-600 dark:text-slate-300">{isNeeded(api.feature)
            ? t(['Needed for the setup selected above.', 'Cần cho thiết lập đã chọn ở trên.'])
            : t(['Skip if you do not use this feature.', 'Bỏ qua nếu không dùng tính năng này.'])}</p>
          <p className="mt-1">{t(api.detail)}</p>
        </li>)}
      </ul>
      {!personal && <details className={card} open>
        <summary className={'cursor-pointer font-semibold ' + focus}>Data Access</summary>
        <p className="mt-2">{t(oauthCopy.dataAccess)}</p>
        <ul className="mt-2 space-y-2">{scopeRows.map(([scope, label]) => <li key={scope} className="space-y-1">
          <p className="text-xs">{t(label)}</p>
          <div className="flex flex-wrap items-center gap-2"><code className="min-w-0 break-all text-xs">{scope}</code><GoogleCopyButton value={scope} label={t(label)} language={language} /></div>
        </li>)}</ul>
      </details>}
    </>)}
    {step(5, oauthCopy.save, <>
      <p>{t(oauthCopy.saveBody)}</p>
      {canFocusCredentials && <button type="button" className={button} onClick={() => close(true)}>
        {t(['Go to Client ID', 'Đi đến Client ID'])}
      </button>}
    </>)}
    {step(6, oauthCopy.connect, <>
      <p>{t(oauthCopy.connectBody)}</p>
      {personal && <p>{t(oauthCopy.connectPersonal)}</p>}
    </>)}
  </>;

  return <dialog ref={ref} lang={language} aria-labelledby={title}
    className={`m-auto max-h-[calc(100dvh_-_1.5rem)] w-[calc(100%_-_1.5rem)] max-w-3xl overflow-auto overscroll-contain rounded-2xl border border-slate-300 bg-white text-slate-800 shadow-2xl backdrop:bg-black/65 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 ${className ?? ''}`}
    onClose={() => onClose(customFocus.current)}>
    <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
      <h2 id={title} className={'min-w-0 break-words text-base sm:text-lg ' + sectionHeading}>
        {t(selectedGuide.title)}
      </h2>
      <div className="flex items-center gap-2">
        <select aria-label={t(['Guide language', 'Ngôn ngữ hướng dẫn'])} value={language}
          onChange={(event) => setLanguage(event.target.value as Language)}
          className={'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 ' + focus}>
          <option value="en" lang="en">English</option><option value="vi" lang="vi">Tiếng Việt</option>
        </select>
        <button ref={closeButton} type="button" className={'inline-flex size-8 items-center justify-center rounded-lg hover:bg-amber-400/15 ' + focus}
          onClick={() => close()} aria-label={t(['Close guide', 'Đóng hướng dẫn'])}><X size={18} aria-hidden /></button>
      </div>
    </header>
    <div className="space-y-4 px-4 py-4 text-sm leading-relaxed sm:px-6">
      {issue && <section className={card + ' space-y-2 border-amber-500/50'} aria-label={t(['Help for this problem', 'Trợ giúp cho vấn đề này'])}>
        <h3 className={sectionHeading}>{t(issues[issue].title)}</h3>
        <p>{t(issues[issue].body)}</p>
        {issue === 'redirect' && <OfficialLink resource="clients" />}
      </section>}
      {selectedGuide.intro && <p>{t(selectedGuide.intro)}</p>}
      {onFullGuide && <button type="button" className={button} onClick={() => {
        onFullGuide();
        if (ref.current) ref.current.scrollTop = 0;
        closeButton.current?.focus();
      }}>{t(['Open full setup guide', 'Mở hướng dẫn đầy đủ'])}</button>}
      {selectedGuide.requires && <p><strong>{t(prerequisites)}.</strong> {t(selectedGuide.requires)}</p>}
      {selectedGuide.values && valuesBlock(selectedGuide.values)}
      {guide === 'redirect' && <>{!issue && <OfficialLink resource="clients" />}{connectionAddresses()}</>}
      {showCanonicalHelp && (guide === 'canonical' || !values.canonical) && <CanonicalSettingsLink language={language} />}
      {guide === 'oauth' && oauthGuide}
      {(selectedGuide.parts?.length ?? 0) > 2 && <nav aria-label={t(['Guide contents', 'Mục lục hướng dẫn'])}>
        <ul className="space-y-1">
          {selectedGuide.parts?.map((part, index) => <li key={part.title[0]}><button type="button" className="text-left underline underline-offset-2"
            onClick={() => {
              const section = document.getElementById(title + '-section-' + index);
              section?.focus({ preventScroll: true });
              section?.scrollIntoView({ block: 'start' });
            }}>{t(part.title)}</button></li>)}
        </ul>
      </nav>}
      {selectedGuide.parts?.map((part, index) => <section id={title + '-section-' + index} tabIndex={-1} className="scroll-mt-24 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800" key={part.title[0]}>
        <h3 className={sectionHeading}>{t(part.title)}</h3>
        {part.links?.map((resource) => <OfficialLink key={resource} resource={resource} />)}
        {part.values && valuesBlock(part.values)}
        <ol className="list-decimal space-y-2 ps-5">{part.steps.map((line) => <li key={line[0]}>{t(line)}</li>)}</ol>
      </section>)}
      {contextualIssues.length > 0 && <details className={card}>
        <summary className={'cursor-pointer font-semibold ' + focus}>{t(['Troubleshooting', 'Khắc phục sự cố'])}</summary>
        <dl className="mt-3 space-y-3">{contextualIssues.map(([key, item]) => <div key={key}>
          <dt className={sectionHeading}>{t(item.title)}</dt><dd>{t(item.body)}</dd>
        </div>)}</dl>
      </details>}
      <footer className="space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
        <p>{t(['Official documentation reviewed', 'Tài liệu chính thức đã kiểm tra'])} <time dateTime={reviewed}>{reviewed}</time></p>
        <p>{t(['Menu names are based on provider documentation. Signed-in screens can vary by account, permissions and language.', 'Tên mục theo tài liệu nhà cung cấp. Màn hình sau khi đăng nhập có thể khác tùy tài khoản, quyền và ngôn ngữ.'])}</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1">{selectedGuide.sources.map((resource) => <li key={resource}><OfficialLink resource={resource} /></li>)}</ul>
      </footer>
    </div>
  </dialog>;
}
