'use client';

import { useId } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { MAX_TRAFFIC_MONTHS } from '@/lib/traffic/config';
import {
  formatCompactCurrency,
  formatCompactNumber,
  formatCurrency,
  formatDateTime,
  formatDuration,
  formatMonth,
  formatNumber,
  formatPercent,
} from '@/lib/traffic/format';
import type { AiTraffic, MonthlyVisit, TopRegion, TrafficSources } from '@/types/traffic';
import type { TrafficConfigData, TrafficRow } from '../traffic-helpers';
import ReferringSitesPanel from './ReferringSitesPanel';
import SerankingPanel from './SerankingPanel';
import TrustpilotPanel from './TrustpilotPanel';
import WhoisPanel from './WhoisPanel';
import { PanelMissingKey } from './panel-shell';

interface TrafficAnalyticsPanelProps {
  row: TrafficRow;
  config: TrafficConfigData | null;
  refreshing: boolean;
  refreshError: string | null;
  onRefresh: () => void;
}

const SOURCE_LABELS: Array<[keyof TrafficSources, string]> = [
  ['direct', 'Trực tiếp'],
  ['search', 'Tìm kiếm'],
  ['search_organic', 'Tìm kiếm tự nhiên'],
  ['search_paid', 'Tìm kiếm trả phí'],
  ['social', 'Mạng xã hội'],
  ['social_organic', 'Social tự nhiên'],
  ['social_paid', 'Social trả phí'],
  ['referrals', 'Giới thiệu'],
  ['paid_referrals', 'Giới thiệu trả phí'],
  ['mail', 'Email'],
  ['gen_ai', 'AI tạo sinh'],
  ['affiliate', 'Affiliate'],
  ['other', 'Khác'],
];

function monthIndex(month: string | null | undefined): number | null {
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
}

function buildMonthlySeries(monthly: MonthlyVisit[]) {
  const visitsByMonth = new Map<number, number | null>();
  for (const point of monthly) {
    const month = monthIndex(point.month);
    if (month !== null) {
      visitsByMonth.set(month, Number.isFinite(point.visits) && point.visits >= 0 ? point.visits : null);
    }
  }

  const months = [...visitsByMonth.keys()].sort((a, b) => a - b);
  const first = months[0];
  const last = months.at(-1);
  // Include gaps within the reporting period, which is at most 12 months.
  // Retain the provider's dated points if a legacy response exceeds that window.
  const timeline = last !== undefined && last - first < MAX_TRAFFIC_MONTHS
    ? Array.from({ length: last - first + 1 }, (_, index) => first + index)
    : months;

  return timeline.map((index) => {
    const month = `${String(Math.floor(index / 12)).padStart(4, '0')}-${String(index % 12 + 1).padStart(2, '0')}`;
    const visits = visitsByMonth.get(index) ?? null;
    const previous = visitsByMonth.get(index - 1) ?? null;
    const change = visits !== null && previous !== null && previous > 0
      ? (visits - previous) / previous
      : null;
    return { month, visits, change };
  });
}

function ChangeValue({ change }: { change: number | null }) {
  if (change === null) return <span aria-label="Chưa có dữ liệu">—</span>;
  const color = change > 0 ? 'text-emerald-400' : change < 0 ? 'text-rose-400' : 'text-slate-300';
  return <span className={color}>{change > 0 ? '+' : ''}{formatPercent(change)}</span>;
}

function SectionCard({ title, unit, children }: { title: string; unit?: string; children: React.ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id={headingId} className="text-sm font-semibold text-white">{title}</h3>
        {unit && <span className="text-xs text-slate-400">{unit}</span>}
      </div>
      {children}
    </section>
  );
}

function MetricCell({ label, value, detail }: { label: string; value: string; detail?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-3.5 sm:px-4">
      <dt className="mb-1.5 text-xs text-slate-400">{label}</dt>
      <dd className="break-words text-lg font-semibold tabular-nums text-white">{value}</dd>
      {detail && <dd className="mt-1.5 text-xs tabular-nums text-slate-400">{detail}</dd>}
    </div>
  );
}

function EmptyHint({ text = 'Chưa có dữ liệu' }: { text?: string }) {
  return <p className="py-3 text-center text-sm text-slate-400">{text}</p>;
}

function MonthlyTrend({ monthly }: { monthly: ReturnType<typeof buildMonthlySeries> }) {
  const peak = Math.max(0, ...monthly.map(({ visits }) => visits ?? 0));

  return (
    <SectionCard title="Lịch sử theo tháng" unit="Lượt truy cập/tháng">
      {monthly.length === 0 ? (
        <EmptyHint text="Chưa có lịch sử lượt truy cập theo tháng." />
      ) : (
        <>
          <div className="overflow-x-auto pb-2">
            <ul
              role="list"
              aria-label="Biểu đồ lượt truy cập theo tháng"
              className="grid auto-cols-fr grid-flow-col gap-1 sm:gap-2"
              style={{ minWidth: `${monthly.length * 3.75}rem` }}
            >
              {monthly.map(({ month, visits }) => (
                <li
                  key={month}
                  tabIndex={0}
                  className="group min-w-0 rounded-md px-1 text-center hover:bg-slate-800/50 focus-visible:bg-slate-800/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-300"
                >
                  <p className="-mx-1 h-5 whitespace-nowrap text-[10px] font-medium tabular-nums text-slate-300 opacity-0 group-hover:opacity-100 group-focus:opacity-100">
                    {visits === null ? 'Thiếu dữ liệu' : (
                      <>{formatNumber(visits)}<span className="sr-only"> lượt truy cập</span></>
                    )}
                  </p>
                  <div aria-hidden="true" className="flex h-28 items-end justify-center border-b border-slate-700 bg-[linear-gradient(to_top,var(--color-slate-800)_1px,transparent_1px)] [background-size:100%_25%]">
                    {visits === null ? (
                      <span className="mb-2 h-0 w-1/2 border-t border-dashed border-slate-500" />
                    ) : (
                      <span className="min-h-px w-2/3 max-w-10 rounded-t-sm bg-amber-300/75 group-hover:bg-amber-200 group-focus:bg-amber-200" style={{ height: `${peak ? visits / peak * 100 : 0}%` }} />
                    )}
                  </div>
                  <time dateTime={month} className="block py-1.5 text-[10px] font-medium tabular-nums text-slate-400 sm:text-xs">
                    <span aria-hidden="true">{month.slice(5)}/{month.slice(2, 4)}</span>
                    <span className="sr-only">{formatMonth(month)}</span>
                  </time>
                </li>
              ))}
            </ul>
          </div>
          <details className="mt-2 border-t border-slate-800 pt-2">
            <summary className="w-fit cursor-pointer rounded-sm px-1 py-1.5 text-xs font-medium text-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
              Xem bảng số liệu
            </summary>
            <table className="mt-2 w-full text-xs sm:text-sm">
              <caption className="sr-only">Lượt truy cập theo tháng</caption>
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th scope="col" className="py-2 pr-2 text-left font-medium">Tháng</th>
                  <th scope="col" className="py-2 pl-2 text-right font-medium">Lượt truy cập</th>
                  <th scope="col" className="py-2 pl-2 text-right font-medium">So với tháng trước</th>
                </tr>
              </thead>
              <tbody>
                {monthly.map(({ month, visits, change }) => (
                  <tr key={month} className="border-b border-slate-800/60 last:border-0">
                    <th scope="row" className="py-2 pr-2 text-left font-medium text-slate-200">{formatMonth(month)}</th>
                    <td className="py-2 pl-2 text-right tabular-nums text-slate-300">
                      {visits === null ? <span aria-label="Chưa có dữ liệu">—</span> : formatNumber(visits)}
                    </td>
                    <td className="py-2 pl-2 text-right tabular-nums text-slate-400"><ChangeValue change={change} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </SectionCard>
  );
}

function TopCountries({ regions }: { regions: TopRegion[] }) {
  return (
    <SectionCard title="Top quốc gia" unit="Tỷ trọng lượt truy cập">
      {regions.length ? (
        <ul className="divide-y divide-slate-800/70">
          {regions.map((region) => (
            <li key={region.country} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-2.5 first:pt-0">
              <div className="flex min-w-0 items-center gap-2 text-sm text-slate-200">
                <span className="shrink-0 rounded-md border border-slate-700 bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                  {region.country}
                </span>
                <span className="min-w-0 break-words">{region.name}</span>
              </div>
              <span className="text-right text-sm tabular-nums text-slate-200">{formatPercent(region.share)}</span>
              <div aria-hidden="true" className="col-span-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-amber-300/70" style={{ width: `${Math.max(0, Math.min((region.share ?? 0) * 100, 100))}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyHint text="Chưa có dữ liệu theo quốc gia." />
      )}
    </SectionCard>
  );
}

export default function TrafficAnalyticsPanel({ row, config, refreshing, refreshError, onRefresh }: TrafficAnalyticsPanelProps) {
  const report = row.report;
  const overview = report?.overview ?? null;
  const monthly = buildMonthlySeries(report?.monthly_visits ?? []);
  const change = monthly.find((point) => point.month === overview?.month)?.change ?? null;
  const reportError = refreshing ? null : refreshError ?? row.lastError?.message;
  const aiTrends: AiTraffic['trends'] = report?.ai_traffic?.trends ?? [];
  const sources = SOURCE_LABELS.map(([key, label]) => ({
    key,
    label,
    value: report?.traffic_sources?.[key] ?? null,
  }))
    .filter((source) => source.value != null)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  // Missing-credential flags from the masked /config payload drive the panels'
  // 'Chưa cấu hình key' states (config.missing carries env-var names).
  const missingList = config?.missing ?? [];
  const missingWhois = missingList.includes('WHOIS_API_KEY');
  const missingTrustpilot = missingList.includes('TRUSTPILOT_SCRAPER_URL');
  const missingSeranking = missingList.includes('SE_RANKING_API_KEY');
  const missingTabApi = missingList.includes('TABAPI_KEY');

  return (
    <div className="@container space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Báo cáo Traffic</h2>
          <p className="mt-1 text-xs text-slate-400">
            TabAPI · Dữ liệu ước tính
            {overview?.month && <> · Kỳ báo cáo {formatMonth(overview.month)}</>}
            {row.lastFetchedAt && <> · <time dateTime={row.lastFetchedAt}>{formatDateTime(row.lastFetchedAt)}</time></>}
          </p>
        </div>
        <button
          type="button"
          disabled={refreshing || missingTabApi}
          onClick={onRefresh}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-200 hover:border-amber-400 hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:opacity-50"
        >
          {refreshing ? <Loader2 size={16} aria-hidden="true" className="motion-safe:animate-spin" /> : <RefreshCw size={16} aria-hidden="true" />}
          {refreshing ? 'Đang làm mới…' : 'Làm mới Traffic'}
        </button>
      </div>
      {reportError && (
        <p role="alert" className="flex gap-2 rounded-xl border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
          <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" /> {reportError}
        </p>
      )}
      {missingTabApi && <PanelMissingKey />}
      {report ? (
        <>
          <dl className="grid grid-cols-2 gap-3 @lg:grid-cols-3 @5xl:grid-cols-6">
            <MetricCell
              label="Lượt truy cập/tháng"
              value={overview?.visits == null ? '—' : `${formatCompactNumber(overview.visits)} lượt`}
              detail={<>So với tháng trước <ChangeValue change={change} /></>}
            />
            <MetricCell
              label="Hạng toàn cầu"
              value={overview?.global_rank == null ? '—' : `#${formatNumber(overview.global_rank)}`}
            />
            <MetricCell
              label={overview?.country_rank ? `Hạng ${overview.country_rank.country}` : 'Hạng quốc gia'}
              value={overview?.country_rank ? `#${formatNumber(overview.country_rank.rank)}` : '—'}
            />
            <MetricCell label="Bounce rate" value={formatPercent(overview?.bounce_rate ?? null)} />
            <MetricCell
              label="Trang/phiên"
              value={overview?.pages_per_visit == null ? '—' : overview.pages_per_visit.toFixed(2)}
            />
            <MetricCell label="Thời gian TB/phiên" value={formatDuration(overview?.time_on_site_seconds ?? null)} />
          </dl>

          <div className="grid items-start gap-5 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <MonthlyTrend monthly={monthly} />
            <TopCountries regions={report.top_regions ?? []} />
          </div>

          <div className="grid items-start gap-5 @3xl:grid-cols-2">
            <SectionCard title="Nguồn traffic" unit="Tỷ trọng lượt truy cập">
              {sources.length ? (
                <div className="space-y-3">
                  {sources.map((source) => (
                    <div key={source.key} className="grid grid-cols-[minmax(0,1fr)_minmax(1.5rem,1fr)_auto] items-center gap-3">
                      <span className="text-xs text-slate-300">{source.label}</span>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
                        <div
                          className="h-full rounded-full bg-amber-300/70"
                          style={{ width: `${Math.max(0, Math.min((source.value ?? 0) * 100, 100))}%` }}
                        />
                      </div>
                      <span className="text-right text-xs text-slate-300 font-mono">{formatPercent(source.value)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyHint />
              )}
            </SectionCard>

            <SectionCard title="Từ khóa hàng đầu" unit="Ước tính">
              {report?.top_keywords?.length ? (
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th scope="col" className="py-2 pr-2 text-left font-medium">Từ khóa</th>
                      <th scope="col" className="py-2 pl-2 text-right font-medium">Volume/tháng</th>
                      <th scope="col" className="py-2 pl-2 text-right font-medium">CPC</th>
                      <th scope="col" className="py-2 pl-2 text-right font-medium">Giá trị ước tính</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.top_keywords.map((keyword) => (
                      <tr key={keyword.name} className="border-b border-slate-800/40 last:border-0">
                        <th scope="row" className="break-all py-2.5 pr-2 text-left font-medium text-slate-200">{keyword.name}</th>
                        <td className="py-2.5 pl-2 text-right font-mono text-slate-300">{formatCompactNumber(keyword.volume)}</td>
                        <td className="py-2.5 pl-2 text-right font-mono text-slate-300">{formatCurrency(keyword.cpc)}</td>
                        <td className="py-2.5 pl-2 text-right font-mono text-slate-300">
                          {formatCompactCurrency(keyword.estimated_value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <EmptyHint />
              )}
            </SectionCard>
          </div>

          <SectionCard title="AI referrals" unit="Tỷ trọng trong AI traffic">
            {aiTrends.length ? (
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th scope="col" className="py-2 pr-2 text-left font-medium">Assistant</th>
                    <th scope="col" className="py-2 pl-2 text-right font-medium">Mới nhất</th>
                    <th scope="col" className="py-2 pl-2 text-right font-medium">Thay đổi (điểm %)</th>
                  </tr>
                </thead>
                <tbody>
                  {aiTrends.map((trend) => {
                    const sorted = [...(trend.history ?? [])].sort((a, b) => b.date.localeCompare(a.date));
                    const latest = sorted[0]?.value;
                    const previous = sorted[1]?.value;
                    const delta = latest != null && previous != null ? latest - previous : null;
                    return (
                      <tr key={trend.name} className="border-b border-slate-800/40 last:border-0">
                        <th scope="row" className="break-all py-2.5 pr-2 text-left font-medium text-slate-200">{trend.name}</th>
                        <td className="py-2.5 pl-2 text-right font-mono text-slate-300">
                          {latest == null ? '—' : `${latest.toFixed(1)}%`}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono text-xs">
                          {delta == null ? (
                            <span className="text-slate-600">—</span>
                          ) : delta >= 0 ? (
                            <span className="text-emerald-400">+{delta.toFixed(1)} pt</span>
                          ) : (
                            <span className="text-rose-400">{delta.toFixed(1)} pt</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <EmptyHint text="Chưa có dữ liệu referral từ AI assistants." />
            )}
          </SectionCard>
        </>
      ) : (
        <EmptyHint text={missingTabApi ? 'Chưa có báo cáo Traffic.' : 'Chưa có báo cáo Traffic. Dùng Làm mới Traffic để lấy dữ liệu.'} />
      )}
      <div key={row.id} className="space-y-3">
        <h3 className="text-sm font-semibold text-white">Dữ liệu mở rộng</h3>
        <ReferringSitesPanel domain={row.domain} missingKey={missingTabApi} />
        <SerankingPanel domain={row.domain} missingKey={missingSeranking} view="competitors" />
        <WhoisPanel domain={row.domain} missingKey={missingWhois} />
        <TrustpilotPanel domain={row.domain} missingKey={missingTrustpilot} />
      </div>
    </div>
  );
}
