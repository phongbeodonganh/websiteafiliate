import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AdsPanel, { AdsSample } from '@/components/admin/traffic/panels/AdsPanel';
import { groupAdvertisers, summarizeAdvertisers } from '@/lib/traffic/ads-insights';
import type { AdsCreative, AdsResponse } from '@/types/traffic';

const DOMAIN = 'example.com';
const NOW = Date.UTC(2026, 11, 2, 12) / 1000;
const SOURCE = 'https://adstransparency.google.com/advertiser/AR1/creative/CR1';

const CREATIVES: AdsCreative[] = [
  {
    advertiser_id: 'AR1',
    advertiser: 'Example Inc.',
    ad_creative_id: 'CR1',
    target_domain: DOMAIN,
    format: 'image',
    first_shown: NOW - 100,
    last_shown: NOW,
    thumbnail: 'https://tpc.googlesyndication.com/archive/simgad/1234',
    details_link: SOURCE,
  },
  {
    advertiser_id: 'AR2',
    advertiser: 'Outside & Partners',
    ad_creative_id: 'CR2',
    format: 'video',
    first_shown: NOW - 12 * 86_400,
    last_shown: NOW - 10 * 86_400,
  },
  {
    advertiser_id: 'AR2',
    advertiser: 'Outside & Partners',
    first_shown: null,
    last_shown: null,
  },
];

function sample(creatives: AdsCreative[] = CREATIVES, total: number | null = 600): AdsResponse {
  const advertisers = groupAdvertisers(creatives, DOMAIN, NOW);
  return {
    domain: DOMAIN,
    sampled_at: NOW,
    total_results: total,
    ...summarizeAdvertisers(advertisers, creatives.length),
    advertisers,
    creatives,
  };
}

describe('Ads workspace', () => {
  it('renders an advertiser sidebar, sample metrics, Google source and creatives without preview or ID', () => {
    const html = renderToStaticMarkup(createElement(AdsSample, { data: sample() }));
    expect(html).toContain('aria-label="Nhà quảng cáo"');
    expect(html).toContain('Tất cả');
    expect(html).toContain('Example Inc.');
    expect(html).toContain('Outside &amp; Partners');
    expect(html).toContain('3 / 3 creative trong mẫu');
    expect(html).toContain('Tổng ước tính');
    expect(html).toContain('~600');
    expect(html).toContain('Creative mới trong mẫu');
    expect(html).toContain('Thấy trong 7 ngày');
    expect(html.match(/<article\b/g)).toHaveLength(3);
    expect(html.match(/<img\b/g)).toHaveLength(1);
    expect(html).toContain('Không có ảnh xem trước');
    expect(html).toContain('Chưa rõ ngày hiển thị');
    expect(html).toContain('href="' + SOURCE + '"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Kiểu hiển thị creative');
    expect(html).toContain('Tìm creative');
    expect(html).toContain('Từ ngày (UTC)');
  });

  it('renders loading, missing configuration and an empty result appropriately', () => {
    const loading = renderToStaticMarkup(createElement(AdsPanel, { domain: DOMAIN, missingKey: false }));
    expect(loading).toContain('Đang tải mẫu quảng cáo');
    expect(loading).toContain('Quảng cáo từ SE Ranking');
    const missing = renderToStaticMarkup(createElement(AdsPanel, { domain: DOMAIN, missingKey: true }));
    expect(missing).toContain('Chưa cấu hình key');
    expect(missing).not.toContain('Đang tải mẫu quảng cáo');
    const empty = renderToStaticMarkup(createElement(AdsSample, { data: sample([], null) }));
    expect(empty).toContain('Không tìm thấy quảng cáo');
    expect(empty).not.toContain('Tổng ước tính');
  });

  it('uses the Ads endpoint on open and explicit refresh, and keeps filters separate from loading', () => {
    const source = readFileSync('src/components/admin/traffic/panels/AdsPanel.tsx', 'utf8');
    const browser = source.slice(source.indexOf('function CreativeBrowser'));
    expect(source.match(/\/api\/v1\/cms\/traffic\/ads\?/g)).toHaveLength(1);
    expect(source).toContain("<GoogleAdsWorkspace key={domain}");
    expect(source).toContain('controller.abort()');
    expect(source).toContain('dialog.confirm(');
    expect(source).toContain("query.set('no_cache', 'true')");
    expect(source).toContain('recordAdsInsight(domain, result.data.external_active)');
    expect(source).toContain('Mẫu trước vẫn đang hiển thị.');
    expect(browser).toContain('filterAdsCreatives(data.creatives, filters, data.sampled_at)');
    expect(browser).toContain('filtered.filter(');
    expect(browser).not.toContain('trafficFetch');
  });
});
