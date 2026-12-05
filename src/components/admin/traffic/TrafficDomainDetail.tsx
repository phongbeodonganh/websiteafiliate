'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, ArrowUpRight, Globe, Loader2, StickyNote } from 'lucide-react';
import AdsPanel from './panels/AdsPanel';
import AffiliateOverview from './panels/AffiliateOverview';
import TrafficAnalyticsPanel from './panels/TrafficAnalyticsPanel';
import {
  trafficFetch,
  trafficWorkspaceHref,
  type AffiliateScanState,
  type TrafficConfigData,
  type TrafficDomainRecord,
  type TrafficRow,
  type TrafficWorkspaceView,
} from './traffic-helpers';

interface TrafficDomainDetailProps {
  domainId: string;
  view: TrafficWorkspaceView;
  config: TrafficConfigData | null;
  scan: AffiliateScanState | undefined;
  onScan: (id: string) => void;
  onRefreshed: (row: TrafficRow) => void;
  onBackToList: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

type RefreshData = Pick<TrafficRow, 'id' | 'domain' | 'report' | 'lastFetchedAt'>;

const VIEWS: Array<{ id: TrafficWorkspaceView; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'traffic', label: 'Traffic' },
  { id: 'ads', label: 'Ads' },
];

export default function TrafficDomainDetail({ domainId, view, config, scan, onScan, onRefreshed, onBackToList, onToast }: TrafficDomainDetailProps) {
  const [row, setRow] = useState<TrafficDomainRecord | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [openedAds, setOpenedAds] = useState(view === 'ads');
  const refreshRequest = useRef<symbol | null>(null);
  if (view === 'ads' && !openedAds) setOpenedAds(true);

  const endpoint = `/api/v1/cms/traffic/domains/${encodeURIComponent(domainId)}`;
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const result = await trafficFetch<{ status: string; data: TrafficDomainRecord }>(endpoint, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (result.ok && result.data?.status === 'success') setRow(result.data.data);
      else setLoadError(result.ok ? 'Không thể tải tên miền lúc này.' : result.message);
    })();
    return () => {
      controller.abort();
      refreshRequest.current = null;
    };
  }, [endpoint]);

  async function handleRefresh() {
    if (refreshRequest.current) return;
    const request = Symbol();
    refreshRequest.current = request;
    setRefreshError(null);
    setRefreshing(true);
    const result = await trafficFetch<{ status: string; data: RefreshData }>(`${endpoint}/refresh`, {
      method: 'POST',
    });
    const updated = result.ok && result.data?.status === 'success'
      ? { ...result.data.data, lastError: null }
      : null;
    if (updated) onRefreshed(updated);
    if (refreshRequest.current !== request) return;
    refreshRequest.current = null;
    if (updated) {
      setRow((current) => current ? { ...current, ...updated } : current);
      onToast('success', 'Đã làm mới dữ liệu domain');
    } else {
      setRefreshError(result.ok ? 'Không thể làm mới domain lúc này.' : result.message);
    }
    setRefreshing(false);
  }

  const scanPolicy = scan?.result?.affiliatePolicy;
  const policy = scanPolicy && (!row?.affiliatePolicy || scanPolicy.scannedAt >= row.affiliatePolicy.scannedAt)
    ? scanPolicy
    : row?.affiliatePolicy ?? null;

  return (
    <div className="space-y-5">
      <Link href="/admin?tab=traffic" prefetch={false} onClick={onBackToList} className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-amber-300">
        <ArrowLeft size={16} aria-hidden="true" /> Danh sách domain
      </Link>
      {loadError && (
        <p role="alert" className="flex gap-2 rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-3 text-sm text-rose-300">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {loadError}
        </p>
      )}
      {!row && !loadError && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-slate-800 px-4 py-3 text-sm text-slate-400">
          <Loader2 size={16} className="animate-spin" /> Đang tải tên miền…
        </p>
      )}
      {row && (
        <>
          <header className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/50">
            <div className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5 text-amber-300">
                  <Globe size={21} aria-hidden="true" />
                </div>
                <h1 className="min-w-0 break-all text-2xl font-bold text-white">{row.domain}</h1>
              </div>
              <a
                href={`https://${row.domain}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:border-amber-400 hover:text-amber-300"
              >
                Mở website <ArrowUpRight size={15} aria-hidden="true" />
              </a>
              {row.workNote?.trim() && (
                <p className="flex w-full min-w-0 gap-2 text-sm text-slate-400">
                  <StickyNote size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="whitespace-pre-wrap break-words"><span className="sr-only">Ghi chú </span>{row.workNote}</span>
                </p>
              )}
            </div>
            <nav aria-label="Báo cáo tên miền" className="flex gap-5 border-t border-slate-800 px-5 sm:px-6">
              {VIEWS.map(({ id, label }) => (
                <Link
                  key={id}
                  href={trafficWorkspaceHref(domainId, id)}
                  prefetch={false}
                  aria-current={view === id ? 'page' : undefined}
                  className={`border-b-2 px-1 py-3 text-sm font-semibold ${view === id ? 'border-amber-300 text-amber-300' : 'border-transparent text-slate-400 hover:text-white'}`}
                >
                  {label}
                </Link>
              ))}
            </nav>
          </header>
          <div hidden={view !== 'overview'}>
            <AffiliateOverview
              domain={row.domain}
              policy={policy}
              scanning={scan?.pending ?? false}
              missingSearchKey={config?.missing.includes('SERPAPI_KEY') ?? false}
              error={scan?.error ?? null}
              onScan={() => onScan(domainId)}
            />
          </div>
          <div hidden={view !== 'traffic'}>
            <TrafficAnalyticsPanel
              row={row}
              config={config}
              refreshing={refreshing}
              refreshError={refreshError}
              onRefresh={() => void handleRefresh()}
            />
          </div>
          {openedAds && (
            <div hidden={view !== 'ads'}>
              <AdsPanel
                domain={row.domain}
                missingKey={config?.missing.includes('SERPAPI_KEY') ?? false}
                missingSerankingKey={config?.missing.includes('SE_RANKING_API_KEY') ?? false}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
