'use client';

import { AlertTriangle, ArrowUpRight, Loader2, ScanSearch } from 'lucide-react';
import { formatDateTime } from '@/lib/traffic/format';
import {
  affiliateNetworkName,
  type AffiliateClaim,
  type AffiliateField,
  type AffiliateMinimumPaymentClaim,
  type AffiliatePolicySnapshot,
} from '@/types/traffic/affiliate-policy';

interface AffiliateOverviewProps {
  domain: string;
  policy: AffiliatePolicySnapshot | null;
  scanning: boolean;
  missingSearchKey: boolean;
  error: string | null;
  onScan: () => void;
}

const PROGRAM_LABELS = {
  yes: 'Có chương trình',
  no: 'Không có chương trình',
  unknown: 'Chưa xác minh',
};

function PolicyClaims({ domain, claims, currency = false }: { domain: string; claims: AffiliateClaim[]; currency?: boolean }) {
  const merchant = domain.replace(/^www\./, '');
  return (
    <ul className="divide-y divide-slate-800">
      {claims.map((claim) => {
        const payment = currency ? claim as AffiliateMinimumPaymentClaim : null;
        const hostname = new URL(claim.source.url).hostname;
        const network = affiliateNetworkName(hostname);
        const sourceLabel = hostname === merchant || hostname.endsWith(`.${merchant}`)
          ? null : network ? `Nguồn network · ${network}` : 'Nguồn bên thứ ba';
        return (
          <li key={JSON.stringify([claim.scope, claim.source.url, claim.source.quote, claim.summary])} className="py-3 first:pt-0 last:pb-0">
            {claim.scope && <p className="mb-1 text-xs font-medium text-slate-400">{claim.scope}</p>}
            {payment?.amount != null && payment.currency && (
              <p className="mb-1 font-mono text-lg text-white">
                {new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 6 }).format(payment.amount)} {payment.currency}
              </p>
            )}
            <p className="break-words text-sm leading-relaxed text-slate-200">{claim.summary}</p>
            {sourceLabel && <p className="mt-1 text-xs text-slate-400">{sourceLabel}</p>}
            <details className="mt-2 text-xs text-slate-400">
              <summary className="w-fit cursor-pointer text-amber-300 hover:text-amber-200">Xem nguồn</summary>
              <p className="mt-2">
                {claim.source.serpApiReferenced === false
                  ? 'Gemini nêu đường dẫn này trong câu trả lời. Mở trang để đối chiếu.'
                  : 'Mở nguồn để đối chiếu điều khoản gốc.'}
              </p>
              {claim.source.quote && (
                <blockquote className="mt-2 break-words border-l border-slate-700 pl-3 leading-relaxed">{claim.source.quote}</blockquote>
              )}
              <a
                href={claim.source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex max-w-full items-center gap-1 break-all text-slate-300 underline-offset-4 hover:underline"
              >
                {hostname} <ArrowUpRight size={13} className="shrink-0" aria-hidden="true" />
              </a>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

function PolicyField({ domain, label, field, currency }: { domain: string; label: string; field: AffiliateField; currency?: boolean }) {
  return (
    <div className="min-w-0 p-5">
      <h3 className="mb-3 text-sm font-semibold text-slate-300">{label}</h3>
      {field.status === 'unknown' ? (
        <p className="text-sm text-slate-400">Chưa xác minh</p>
      ) : (
        <>
          {field.status === 'conflicting' && <p className="mb-3 text-sm font-medium text-amber-300">Nguồn mâu thuẫn</p>}
          <PolicyClaims domain={domain} claims={field.claims} currency={currency} />
        </>
      )}
    </div>
  );
}

export default function AffiliateOverview({ domain, policy, scanning, missingSearchKey, error, onScan }: AffiliateOverviewProps) {
  return (
    <section aria-labelledby="affiliate-overview-title" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="affiliate-overview-title" className="text-lg font-semibold text-white">Chính sách Affiliate</h2>
          {policy && (
            <p className="mt-1 text-xs text-slate-400">
              Quét lần cuối · <time dateTime={policy.scannedAt}>{formatDateTime(policy.scannedAt)}</time>
              {policy.provider === 'serpapi_gemini' && ' · Gemini qua SerpApi'}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <button
            type="button"
            onClick={onScan}
            disabled={scanning || missingSearchKey}
            aria-describedby={missingSearchKey ? 'affiliate-scan-hint' : undefined}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-300 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-200 disabled:opacity-60"
          >
            {scanning ? <Loader2 size={16} className="animate-spin" /> : <ScanSearch size={16} />}
            {scanning ? 'Đang quét…' : policy ? 'Quét lại chính sách' : 'Quét chính sách'}
          </button>
          {missingSearchKey && <p id="affiliate-scan-hint" className="text-xs text-slate-400">Cần SerpApi key trong Quản lý cấu hình.</p>}
        </div>
      </div>
      {scanning && <p role="status" className="sr-only">Đang quét chính sách affiliate</p>}
      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-3 text-sm text-rose-300">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}
      {policy?.searchCoverage === 'partial' && (
        <p className="text-sm text-amber-200">Một lượt tìm nguồn chưa thành công. Kết quả dựa trên các nguồn đã đọc được.</p>
      )}

      {!policy ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
          <h3 className="font-semibold text-white">Chưa quét</h3>
          <p className="mt-1 text-sm text-slate-400">Quét điều khoản công khai để kiểm tra chương trình, hoa hồng và quy định quảng cáo.</p>
        </div>
      ) : (
        <>
          <div className="grid divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900/50 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            <div className="min-w-0 p-5">
              <h3 className="mb-3 text-sm font-semibold text-slate-300">Chương trình affiliate</h3>
              <p className={policy.program.status === 'yes' ? 'font-semibold text-emerald-300' : 'font-semibold text-slate-200'}>
                {policy.program.conflicting ? 'Nguồn mâu thuẫn' : PROGRAM_LABELS[policy.program.status]}
              </p>
              {policy.program.claims.length > 0 && (
                <div className="mt-3"><PolicyClaims domain={domain} claims={policy.program.claims} /></div>
              )}
            </div>
            <PolicyField domain={domain} label="Hoa hồng" field={policy.commission} />
            <PolicyField domain={domain} label="Min Pay" field={policy.minPay} currency />
          </div>
          <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5">
            <h3 className="flex items-center gap-2 px-5 pt-4 text-sm font-semibold text-amber-200">
              <AlertTriangle size={15} aria-hidden="true" /> Quy định quảng cáo
            </h3>
            <div className="grid divide-y divide-amber-500/15 md:grid-cols-2 md:divide-x md:divide-y-0">
              <PolicyField domain={domain} label="Paid traffic / PPC" field={policy.paidTraffic} />
              <PolicyField domain={domain} label="Brand bidding" field={policy.brandBidding} />
            </div>
          </div>
          <div className="grid divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900/50 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            <PolicyField domain={domain} label="Category" field={policy.category} />
            <PolicyField domain={domain} label="Payment Method" field={policy.paymentMethod} />
            <PolicyField domain={domain} label="Điều khoản khác" field={policy.keyTerms} />
          </div>
        </>
      )}
    </section>
  );
}
