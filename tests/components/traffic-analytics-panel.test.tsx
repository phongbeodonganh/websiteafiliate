import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import TrafficAnalyticsPanel from '@/components/admin/traffic/panels/TrafficAnalyticsPanel';
import type { TrafficConfigData, TrafficRow } from '@/components/admin/traffic/traffic-helpers';
import { formatCompactNumber, formatDuration, formatMonth, formatNumber } from '@/lib/traffic/format';
import type { TrafficResponse } from '@/types/traffic';
import { trafficFixture } from '../lib/traffic/fixture';

const row: TrafficRow = {
  id: 'vercel',
  domain: trafficFixture.domain,
  report: trafficFixture,
  lastFetchedAt: '2026-09-02T07:00:00.000Z',
  lastError: null,
};

const keySettings = {
  tabApiKey: null,
  serpApiKey: null,
  whoisApiKey: null,
  seRankingApiKey: null,
  trustpilotScraperUrl: null,
};

function render(overrides: Partial<React.ComponentProps<typeof TrafficAnalyticsPanel>> = {}) {
  return renderToStaticMarkup(
    <TrafficAnalyticsPanel row={row} config={null} refreshing={false} refreshError={null} onRefresh={() => {}} {...overrides} />,
  );
}

describe('TrafficAnalyticsPanel stored report', () => {
  it('renders the report period, source metrics, keyboard focus targets, and the data table', () => {
    const html = render();

    expect(html).toContain('TabAPI · Dữ liệu ước tính');
    expect(html).toContain(`Kỳ báo cáo ${formatMonth(trafficFixture.overview.month)}`);
    expect(html).toContain(`dateTime="${row.lastFetchedAt}"`);
    for (const text of [
      `${formatCompactNumber(30_173_255)} lượt`,
      'So với tháng trước <span class="text-rose-400">-2.0%</span>',
      `#${formatNumber(1379)}`,
      `#${formatNumber(1751)}`,
      '31.8%', '6.51', formatDuration(428.87),
      'United States', '20.0%',
    ]) {
      expect(html).toContain(text);
    }

    expect(html).toContain('aria-label="Biểu đồ lượt truy cập theo tháng"');
    expect(html.match(/tabindex="0"/g)).toHaveLength(3);
    expect(html).toContain('Xem bảng số liệu');
    expect(html).toContain('<caption class="sr-only">Lượt truy cập theo tháng</caption>');
    expect(html).toContain(formatNumber(30_173_255));
    const sections = [...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((match) => match[1]);
    expect(sections).toEqual([
      'Lịch sử theo tháng', 'Top quốc gia', 'Nguồn traffic', 'Từ khóa hàng đầu', 'AI referrals', 'Dữ liệu mở rộng',
    ]);
  });

  it('keeps a gap missing, reports zero visits as zero, and compares only adjacent source months', () => {
    const report = {
      domain: row.domain,
      overview: { visits: 180, month: '2026-09' },
      monthly_visits: [
        { month: '2026-09', visits: 180 },
        { month: '2026-06', visits: 100 },
        { month: '2026-08', visits: 0 },
      ],
    } as TrafficResponse;
    const html = render({ row: { ...row, report } });

    expect([...html.matchAll(/dateTime="(2026-\d{2})"/g)].map((match) => match[1])).toEqual([
      '2026-06', '2026-07', '2026-08', '2026-09',
    ]);
    const table = html.slice(html.indexOf('<details'), html.indexOf('</details>'));
    const cellsByMonth = (month: string) => table.match(new RegExp(`<tr[^>]*><th[^>]*>${formatMonth(month)}</th>(.*?)</tr>`))?.[1];
    expect(cellsByMonth('2026-07')).toContain('aria-label="Chưa có dữ liệu"');
    expect(cellsByMonth('2026-08')).toMatch(/>0<\/td>.*Chưa có dữ liệu/);
    expect(cellsByMonth('2026-09')).toMatch(/>180<\/td>.*Chưa có dữ liệu/);
    expect(html).toContain('Chưa có dữ liệu theo quốc gia.');
    expect(html).toContain('Chưa có dữ liệu referral từ AI assistants.');
    expect(html).not.toContain('-100.0%');
  });

  it('derives the overview MoM from the reported month even when the series contains newer data', () => {
    const report: TrafficResponse = {
      ...trafficFixture,
      overview: { ...trafficFixture.overview, month: '2026-07', visits: 125 },
      monthly_visits: [
        { month: '2026-06', visits: 100 },
        { month: '2026-07', visits: 125 },
        { month: '2026-08', visits: 50 },
      ],
    };

    expect(render({ row: { ...row, report } })).toContain(
      'So với tháng trước <span class="text-emerald-400">+25.0%</span>',
    );
  });

  it('keeps stored results visible during a refresh and next to the refresh error', () => {
    const busy = render({ refreshing: true });
    expect(busy).toMatch(/<button type="button" disabled=""[^>]*>.*?Đang làm mới…<\/button>/);
    expect(busy).toContain('United States');

    const failed = render({ refreshError: 'TabAPI đang gặp sự cố.' });
    expect(failed).toMatch(/role="alert"[^>]*>.*?TabAPI đang gặp sự cố\./);
    expect(failed).toContain('United States');
    expect(failed).toContain(formatNumber(30_173_255));
  });

  it('preserves the stored source breakdown, keywords and AI referrals', () => {
    const html = render();
    for (const text of ['Trực tiếp', 'Tìm kiếm', 'Tìm kiếm tự nhiên', 'Tìm kiếm trả phí', 'Mạng xã hội', 'Social tự nhiên', 'Social trả phí', 'Giới thiệu', 'Giới thiệu trả phí', 'Email', 'AI tạo sinh', 'Affiliate', 'Khác']) {
      expect(html).toContain(`>${text}<`);
    }
    for (const text of ['70.9%', '0.0%', '$1.10', 'chatgpt.com', '71.7%', '+18.2 pt']) {
      expect(html).toContain(text);
    }
  });

  it('keeps independent providers available when the TabAPI report and key are missing', () => {
    const config: TrafficConfigData = { masked: keySettings, source: keySettings, months: 3, missing: ['TABAPI_KEY'] };
    const html = render({ row: { ...row, report: null }, config });

    expect(html).toContain('Chưa có báo cáo Traffic.');
    expect(html).toContain('Chưa cấu hình key');
    expect(html).toMatch(/<button type="button" disabled=""[^>]*>.*?Làm mới Traffic<\/button>/);
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(4);
    for (const text of ['Tên miền giới thiệu (backlink)', 'SE Ranking', 'Tuổi thọ &amp; lịch sử domain (WhoisXML)', 'Đánh giá Trustpilot']) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain('Tải mẫu quảng cáo');
  });
});
