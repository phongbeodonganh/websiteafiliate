'use client';

import { useState } from 'react';
import { cmsFetch } from '@/lib/cms-fetch';
import type { cloudflareSettings } from '@/lib/integrations/cloudflare';
import styles from './IntegrationsPanel.module.css';

export type CloudflareView = Awaited<ReturnType<typeof cloudflareSettings>>;

export function CloudflareDependency({ cloudflare }: { cloudflare?: CloudflareView }) {
  return <p className={`${styles.muted} flex flex-wrap items-center gap-x-3 text-sm`}>
    <span>{cloudflare?.connected ? 'Shared Cloudflare connection tested' : cloudflare?.configured
      ? 'Shared Cloudflare token available' : cloudflare?.conflict.length ? 'Cloudflare credentials need review' : 'Cloudflare is disconnected. You can set DNS manually.'}</span>
    <a className={styles.link} href="#cloudflare-settings">Configure Cloudflare</a>
  </p>;
}

export function ZoneChoice({ name, label, value, domain, disabled }: {
  name: string; label: string; value?: string; domain?: string; disabled?: boolean;
}) {
  const [zones, setZones] = useState<{ id: string; name: string }[]>([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  async function loadZones() {
    setLoading(true);
    const result = await cmsFetch<{ zones: typeof zones }>('/api/v1/cms/integrations', { method: 'POST', token: localStorage.getItem('token'), useServerMessage: true, body: { kind: 'cloudflare', revision: null, action: 'zones' } });
    setLoading(false);
    if (result.ok) {
      setZones(result.data.zones);
      setStatus(result.data.zones.length ? '' : 'The token has no active zones.');
    } else setStatus(result.message);
  }
  const choices = zones.filter((zone) => !domain || domain === zone.name || domain.endsWith('.' + zone.name));
  return <div className="space-y-1 text-sm">
    <label className="block space-y-1"><span>{label}</span>
      <select name={name} defaultValue={value ?? ''} className={styles.input}>
        <option value="">Resolve automatically</option>
        {value && !choices.some(({ id }) => id === value) && <option value={value}>Saved zone ({value})</option>}
        {choices.map(({ id, name }) => <option key={id} value={id}>{name} · {id.slice(-6)}</option>)}
      </select>
    </label>
    <button type="button" className={styles.button} onClick={() => void loadZones()} disabled={disabled || loading}>
      {loading ? 'Loading zones…' : 'List accessible zones'}
    </button>
    {status && <p role="status" className={styles.muted}>{status}</p>}
  </div>;
}
