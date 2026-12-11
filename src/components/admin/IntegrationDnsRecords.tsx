'use client';

import type { DnsChange, DnsRecord } from '@/lib/integrations/dns';
import { GoogleCopyButton } from './GoogleSetupHelp';
import styles from './IntegrationsPanel.module.css';

export type DnsPreviewData = { changes: DnsChange[]; approval: string; manual?: boolean };

export function DnsRecords({ records, showAction = false }: {
  records: (DnsRecord & Partial<Pick<DnsChange, 'action' | 'zoneId'>>)[];
  showAction?: boolean;
}) {
  const fields = ['Type', 'DNS name', 'Value', 'Priority'];
  return <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="DNS records">
    <table className={`${styles.previewTable} w-full text-left text-xs`}>
      <thead className={styles.muted}>
        <tr>{(showAction ? ['Action', ...fields] : fields).map((label) => <th key={label} scope="col">{label}</th>)}</tr>
      </thead>
      <tbody>
        {records.map((record) => <tr key={[record.zoneId, record.name, record.type, record.content, record.priority].join('/')}>
          {showAction && <td className={`capitalize ${record.action === 'conflict' ? styles.error : styles.accent}`}>{record.action}</td>}
          {[record.type, record.name, record.content, record.priority?.toString()].map((value, index) =>
            <td key={fields[index]} className={index === 2 ? styles.dnsValue : index === 1 ? styles.dnsName : undefined}>
              {value ? <div className="flex items-center gap-1"><code className="break-all">{value}</code><GoogleCopyButton value={value} label={fields[index]} /></div> : '—'}
            </td>)}
        </tr>)}
      </tbody>
    </table>
  </div>;
}
