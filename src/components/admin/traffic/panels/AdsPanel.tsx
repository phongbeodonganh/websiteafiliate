'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, LayoutGrid, List, Megaphone, RefreshCw, Search } from 'lucide-react';
import { dialog } from '@/lib/dialog';
import {
  adsAdvertiserKey,
  adsCreativeStatus,
  filterAdsCreatives,
  summarizeCreatives,
  type AdsCreativeFilters,
} from '@/lib/traffic/ads-insights';
import { formatDate, formatDateTime, formatNumber } from '@/lib/traffic/format';
import type { AdsCreative, AdsCreativeStatus, AdsResponse } from '@/types/traffic';
import { recordAdsInsight } from '../module-loads';
import { trafficFetch } from '../traffic-helpers';
import { PanelEmpty, PanelError, PanelLoading, PanelMissingKey } from './panel-shell';
import SerankingPanel from './SerankingPanel';

interface AdsPanelProps {
  domain: string;
  missingKey: boolean;
  missingSerankingKey?: boolean;
}

const EMPTY_FILTERS: AdsCreativeFilters = { search: '', format: '', status: '', from: '', to: '' };
const FORMAT_LABELS = new Map([['text', 'Văn bản'], ['image', 'Hình ảnh'], ['video', 'Video']]);
const STATUS_LABELS: Record<AdsCreativeStatus, string> = {
  active: 'Thấy trong 7 ngày',
  older: 'Thấy trước 7 ngày',
  unknown: 'Chưa rõ ngày hiển thị',
};

const controlClass = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-slate-200 focus-visible:outline-2 focus-visible:outline-amber-300';
const buttonClass = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm font-semibold text-slate-300 hover:border-amber-400/60 hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-amber-300 disabled:cursor-default disabled:opacity-60';

function epochDate(value: number | null): string {
  return value == null ? '—' : formatDate(new Date(value * 1_000).toISOString());
}

export default function AdsPanel({ domain, missingKey, missingSerankingKey = false }: AdsPanelProps) {
  return (
    <div className="space-y-5">
      {missingKey ? (
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
          <h2 className="font-semibold text-white">Google Ads Transparency</h2>
          <PanelMissingKey />
        </section>
      ) : (
        <GoogleAdsWorkspace key={domain} domain={domain} />
      )}
      <SerankingPanel key={`se-ranking:${domain}`} domain={domain} missingKey={missingSerankingKey} view="ads" />
    </div>
  );
}

function GoogleAdsWorkspace({ domain }: { domain: string }) {
  const lifetime = useRef<AbortController | null>(null);
  const confirmingRefresh = useRef(false);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState<{ code: string | null; message: string } | null>(null);
  const [data, setData] = useState<AdsResponse | null>(null);

  const load = useCallback(async (signal: AbortSignal, noCache = false) => {
    const query = new URLSearchParams({ domain });
    if (noCache) query.set('no_cache', 'true');
    const result = await trafficFetch<AdsResponse>('/api/v1/cms/traffic/ads?' + query.toString(), { signal });
    if (signal.aborted) return;
    if (!result.ok) {
      setError({ code: result.code, message: result.message });
    } else if (result.data?.domain !== domain) {
      setError({ code: null, message: 'Không thể tải mẫu quảng cáo cho tên miền này.' });
    } else {
      setData(result.data);
      recordAdsInsight(domain, result.data.external_active);
    }
    setPending(false);
  }, [domain]);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    // Let the cleanup for React's development effect replay cancel the first load.
    queueMicrotask(() => {
      if (!controller.signal.aborted) void load(controller.signal);
    });
    return () => {
      controller.abort();
      lifetime.current = null;
    };
  }, [load]);

  function reload(noCache: boolean) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || pending) return;
    setError(null);
    setPending(true);
    void load(signal, noCache);
  }

  async function refresh() {
    if (confirmingRefresh.current || pending) return;
    confirmingRefresh.current = true;
    try {
      const confirmed = await dialog.confirm(
        'Làm mới mẫu của tên miền này sẽ dùng 1 lượt SerpApi. Tiếp tục?',
        { title: 'Làm mới dữ liệu Ads', confirmLabel: 'Làm mới' },
      );
      if (confirmed) reload(true);
    } finally {
      confirmingRefresh.current = false;
    }
  }

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 sm:p-5">
        <div>
          <h2 className="font-semibold text-white">Google Ads Transparency</h2>
          <p className="mt-1 text-xs text-slate-400">
            {data
              ? 'Mẫu SerpApi lúc ' + formatDateTime(new Date(data.sampled_at * 1_000).toISOString())
              : 'Nguồn dữ liệu SerpApi'}
          </p>
        </div>
        {data && (
          <button type="button" onClick={() => void refresh()} disabled={pending} className={buttonClass}>
            <RefreshCw size={15} aria-hidden="true" className={pending ? 'motion-safe:animate-spin' : undefined} />
            {pending ? 'Đang làm mới…' : 'Làm mới mẫu'}
          </button>
        )}
      </header>
      {pending && !data && <PanelLoading text="Đang tải mẫu quảng cáo…" />}
      {pending && data && <p role="status" className="sr-only">Đang làm mới mẫu quảng cáo</p>}
      {error?.code === 'missing_api_key' && <PanelMissingKey />}
      {error && error.code !== 'missing_api_key' && !data && (
        <PanelError message={error.message} onRetry={() => reload(false)} />
      )}
      {error && error.code !== 'missing_api_key' && data && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
          {error.message} Mẫu trước vẫn đang hiển thị.
        </p>
      )}
      {data && <AdsSample data={data} />}
    </section>
  );
}

export function AdsSample({ data }: { data: AdsResponse }) {
  return (
    <>
      <AdsMetrics data={data} />
      {data.sample_size === 0
        ? <PanelEmpty text="Không tìm thấy quảng cáo nào trong mẫu của tên miền này." />
        : <CreativeBrowser data={data} />}
    </>
  );
}

function AdsMetrics({ data }: { data: AdsResponse }) {
  const { active, recent } = summarizeCreatives(data.creatives, data.sampled_at);
  const stats = [
    { label: 'Quảng cáo', value: active, note: STATUS_LABELS.active },
    { label: 'Nhà quảng cáo', value: data.advertiser_active, note: STATUS_LABELS.active },
    { label: 'Creative trong mẫu', value: data.sample_size, note: 'Tối đa 100 creative' },
    { label: 'Creative mới trong mẫu', value: recent, note: 'Xuất hiện lần đầu trong 7 ngày' },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-5">
      {stats.map(({ label, value, note }) => (
        <div key={label} className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 sm:p-4">
          <dt className="text-xs font-medium text-slate-300">{label}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums text-white">
            {formatNumber(value)}
            <span className="mt-1 block text-xs font-normal text-slate-400">{note}</span>
          </dd>
        </div>
      ))}
      {data.total_results != null && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 sm:p-4">
          <dt className="text-xs font-medium text-slate-300">Tổng ước tính</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums text-white">
            ~{formatNumber(data.total_results)}
            <span className="mt-1 block text-xs font-normal text-slate-400">Theo SerpApi</span>
          </dd>
        </div>
      )}
    </dl>
  );
}

function CreativeBrowser({ data }: { data: AdsResponse }) {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [advertiser, setAdvertiser] = useState('');
  const [mode, setMode] = useState<'grid' | 'table'>('grid');
  const formats = Array.from(new Set(data.creatives.flatMap((row) => row.format ? [row.format] : []))).sort();
  if (filters.format && !formats.includes(filters.format)) formats.push(filters.format);
  const groups = data.advertisers.map((row) => ({ row, key: adsAdvertiserKey(row.advertiser_id, row.name) }));
  const selected = groups.some((group) => group.key === advertiser) ? advertiser : '';
  const filtered = filterAdsCreatives(data.creatives, filters, data.sampled_at);
  const counts = new Map<string, number>();
  for (const creative of filtered) {
    const key = adsAdvertiserKey(creative.advertiser_id, creative.advertiser);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const creatives = selected
    ? filtered.filter((creative) => adsAdvertiserKey(creative.advertiser_id, creative.advertiser) === selected)
    : filtered;
  const hasFilter = Object.values(filters).some(Boolean) || !!selected;

  return (
    <section className="grid items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/50" aria-label="Nhà quảng cáo">
        <h3 className="border-b border-slate-800 px-4 py-3 text-sm font-semibold text-white">
          Nhà quảng cáo <span className="ml-1 font-normal tabular-nums text-slate-400">{formatNumber(data.advertiser_total)}</span>
        </h3>
        <ul className="max-h-64 space-y-0.5 overflow-y-auto p-2 lg:max-h-[36rem]">
          <li>
            <AdvertiserChoice selected={!selected} onSelect={() => setAdvertiser('')} count={filtered.length}>
              Tất cả
            </AdvertiserChoice>
          </li>
          {groups.map(({ row, key }) => (
            <li key={key}>
              <AdvertiserChoice selected={selected === key} onSelect={() => setAdvertiser(key)} count={counts.get(key) ?? 0}>
                <span className="block break-words">{row.name || row.advertiser_id || 'Chưa rõ nhà quảng cáo'}</span>
                <span className="mt-1 block text-xs font-normal text-slate-400">
                  {row.owner === 'owner' ? 'Chính chủ' : 'Bên ngoài'}
                  {row.is_active && ' · Thấy trong 7 ngày'}
                </span>
              </AdvertiserChoice>
            </li>
          ))}
        </ul>
      </aside>
      <div className="min-w-0 space-y-3">
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Thư viện creative</h3>
              <p role="status" className="mt-0.5 text-xs tabular-nums text-slate-400">
                {formatNumber(creatives.length)} / {formatNumber(data.sample_size)} creative trong mẫu
              </p>
            </div>
            <div role="group" aria-label="Kiểu hiển thị creative" className="flex gap-1">
              <button type="button" onClick={() => setMode('grid')} aria-pressed={mode === 'grid'} className={buttonClass + ' aria-pressed:border-amber-400/60 aria-pressed:text-amber-300'}>
                <LayoutGrid size={15} aria-hidden="true" /> Lưới
              </button>
              <button type="button" onClick={() => setMode('table')} aria-pressed={mode === 'table'} className={buttonClass + ' aria-pressed:border-amber-400/60 aria-pressed:text-amber-300'}>
                <List size={15} aria-hidden="true" /> Bảng
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1.35fr)_repeat(2,minmax(0,1fr))]">
            <label className="col-span-2 block text-xs text-slate-400 xl:col-span-1">
              Tìm creative
              <span className="relative mt-1 block">
                <Search size={14} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-3 text-slate-500" />
                <input type="search" value={filters.search} placeholder="ID, nhà quảng cáo, tên miền" onChange={(event) => setFilters({ ...filters, search: event.target.value })} className={controlClass + ' pl-8'} />
              </span>
            </label>
            <label className="block text-xs text-slate-400">
              Định dạng
              <select value={filters.format} onChange={(event) => setFilters({ ...filters, format: event.target.value })} className={controlClass + ' mt-1'}>
                <option value="">Tất cả</option>
                {formats.map((format) => <option key={format} value={format}>{FORMAT_LABELS.get(format) ?? format}</option>)}
              </select>
            </label>
            <label className="block text-xs text-slate-400">
              Trạng thái
              <select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value as AdsCreativeFilters['status'] })} className={controlClass + ' mt-1'}>
                <option value="">Tất cả</option>
                {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="block text-xs text-slate-400">
              Từ ngày (UTC)
              <input type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => setFilters({ ...filters, from: event.target.value })} className={controlClass + ' mt-1 scheme-dark'} />
            </label>
            <label className="block text-xs text-slate-400">
              Đến ngày (UTC)
              <input type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => setFilters({ ...filters, to: event.target.value })} className={controlClass + ' mt-1 scheme-dark'} />
            </label>
          </div>
          {hasFilter && (
            <button
              type="button"
              onClick={() => { setFilters(EMPTY_FILTERS); setAdvertiser(''); }}
              className="rounded px-0.5 text-xs font-semibold text-amber-300 hover:underline focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
        {creatives.length === 0
          ? <PanelEmpty text="Không có creative khớp bộ lọc." />
          : <CreativeResults creatives={creatives} mode={mode} sampledAt={data.sampled_at} />}
      </div>
    </section>
  );
}

function AdvertiserChoice({ selected, onSelect, count, children }: {
  selected: boolean;
  onSelect: () => void;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className="flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg border border-transparent px-2.5 py-2 text-left text-sm font-medium text-slate-200 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-amber-300 aria-pressed:border-amber-300/30 aria-pressed:bg-amber-300/10 aria-pressed:text-amber-200"
    >
      <span className="min-w-0">{children}</span>
      <span className="rounded border border-current/20 px-1.5 py-0.5 font-mono text-xs tabular-nums">{formatNumber(count)}</span>
    </button>
  );
}

function CreativeResults({ creatives, mode, sampledAt }: {
  creatives: AdsCreative[];
  mode: 'grid' | 'table';
  sampledAt: number;
}) {
  if (mode === 'grid') {
    return (
      <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {creatives.map((creative, index) => (
          <li key={creativeKey(creative, index)}>
            <CreativeCard creative={creative} sampledAt={sampledAt} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-800">
      <table className="w-full min-w-[42rem] text-left text-xs">
        <caption className="sr-only">Creative từ Google Ads Transparency</caption>
        <thead className="bg-slate-900 text-slate-300">
          <tr>
            <th scope="col" className="p-3">Creative / nhà quảng cáo</th>
            <th scope="col" className="p-3">Tên miền đích</th>
            <th scope="col" className="p-3">Định dạng</th>
            <th scope="col" className="p-3">Thấy lần đầu</th>
            <th scope="col" className="p-3">Thấy gần nhất</th>
            <th scope="col" className="p-3">Trạng thái</th>
            <th scope="col" className="p-3">Nguồn</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800 bg-slate-950/50">
          {creatives.map((creative, index) => (
            <tr key={creativeKey(creative, index)} className="align-top text-slate-300">
              <td className="max-w-48 break-words p-3">
                <span className="block font-semibold text-white">{creative.advertiser || creative.advertiser_id || 'Chưa rõ nhà quảng cáo'}</span>
                {creative.ad_creative_id && <span className="font-mono text-slate-400">{creative.ad_creative_id}</span>}
              </td>
              <td className="max-w-40 break-all p-3">{creative.target_domain ?? '—'}</td>
              <td className="max-w-24 break-words p-3">{creative.format ? FORMAT_LABELS.get(creative.format) ?? creative.format : '—'}</td>
              <td className="whitespace-nowrap p-3 tabular-nums">{epochDate(creative.first_shown)}</td>
              <td className="whitespace-nowrap p-3 tabular-nums">{epochDate(creative.last_shown)}</td>
              <td className="p-3"><CreativeStatus creative={creative} sampledAt={sampledAt} /></td>
              <td className="p-3">{creative.details_link ? <CreativeLink creative={creative} /> : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function creativeKey(creative: AdsCreative, index: number): string {
  return JSON.stringify([
    adsAdvertiserKey(creative.advertiser_id, creative.advertiser),
    creative.ad_creative_id ?? index,
  ]);
}

function CreativeCard({ creative, sampledAt }: { creative: AdsCreative; sampledAt: number }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/50">
      <CreativePreview key={creative.thumbnail} thumbnail={creative.thumbnail} />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {creative.format && <span className="break-all text-slate-300">{FORMAT_LABELS.get(creative.format) ?? creative.format}</span>}
          <CreativeStatus creative={creative} sampledAt={sampledAt} />
        </div>
        <div>
          <h4 className="break-words text-sm font-semibold text-white">{creative.advertiser || creative.advertiser_id || 'Chưa rõ nhà quảng cáo'}</h4>
          {creative.target_domain && <p className="break-all text-xs text-slate-400">{creative.target_domain}</p>}
          {creative.ad_creative_id && <p className="mt-0.5 break-all font-mono text-xs text-slate-400">{creative.ad_creative_id}</p>}
        </div>
        <dl className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-2 text-xs">
          <div><dt className="text-slate-400">Thấy lần đầu</dt><dd className="mt-0.5 tabular-nums text-slate-200">{epochDate(creative.first_shown)}</dd></div>
          <div><dt className="text-slate-400">Thấy gần nhất</dt><dd className="mt-0.5 tabular-nums text-slate-200">{epochDate(creative.last_shown)}</dd></div>
        </dl>
        {creative.details_link && <div className="mt-auto pt-1"><CreativeLink creative={creative} /></div>}
      </div>
    </article>
  );
}

function CreativePreview({ thumbnail }: { thumbnail: string | undefined }) {
  const [failed, setFailed] = useState(false);
  if (!thumbnail || failed) {
    return (
      <div className="flex aspect-video flex-col items-center justify-center gap-2 border-b border-slate-800 bg-slate-950/60 text-xs text-slate-400">
        <Megaphone size={24} strokeWidth={1.5} aria-hidden="true" />
        <span>Không có ảnh xem trước</span>
      </div>
    );
  }

  return (
    <div className="relative aspect-video border-b border-slate-800 bg-slate-950/60">
      {/* Browser loads allowlisted SerpApi thumbnails without a server image proxy. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thumbnail}
        alt="Ảnh xem trước quảng cáo"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="absolute inset-0 h-full w-full object-contain"
      />
    </div>
  );
}

function CreativeStatus({ creative, sampledAt }: { creative: AdsCreative; sampledAt: number }) {
  const status = adsCreativeStatus(creative.last_shown, sampledAt);
  return (
    <span className={status === 'active' ? 'text-emerald-300' : 'text-slate-400'}>
      {STATUS_LABELS[status]}
    </span>
  );
}

function CreativeLink({ creative }: { creative: AdsCreative }) {
  return (
    <a
      href={creative.details_link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={'Mở Google Ads Transparency · ' + (creative.ad_creative_id || creative.advertiser || 'creative')}
      className="inline-flex items-center gap-1 rounded text-xs font-semibold text-amber-300 hover:underline focus-visible:outline-2 focus-visible:outline-amber-300"
    >
      Mở trên Google <ArrowUpRight size={13} aria-hidden="true" />
    </a>
  );
}
