import { expect, test, type Page } from '@playwright/test';
import type { TrafficDomainRecord } from '../../src/components/admin/traffic/traffic-helpers';
import { formatMonth, formatNumber } from '../../src/lib/traffic/format';
import { trafficFixture } from '../lib/traffic/fixture';

if (process.env.PLAYWRIGHT_TEST_BASE_URL) {
  test.use({ baseURL: process.env.PLAYWRIGHT_TEST_BASE_URL });
}

const base = '/api/v1/cms/traffic';
const vercel: TrafficDomainRecord = {
  id: '111111111111111111111111',
  domain: trafficFixture.domain,
  report: trafficFixture,
  lastFetchedAt: '2026-09-02T07:00:00.000Z',
  lastError: null,
  affiliatePolicy: null,
};
const other: TrafficDomainRecord = {
  ...vercel,
  id: '222222222222222222222222',
  domain: 'example.org',
  report: null,
  lastFetchedAt: null,
};

const providers = [
  /Tên miền giới thiệu \(backlink\)/,
  /Đối thủ quảng cáo từ SE Ranking/,
  /Tuổi thọ & lịch sử domain/,
  /Đánh giá Trustpilot/,
];
const refreshError = 'TabAPI đang gặp sự cố.';

async function mockReports(page: Page, rows = [vercel, other]) {
  const configuredKeys = {
    tabApiKey: null,
    serpApiKey: null,
    whoisApiKey: null,
    seRankingApiKey: null,
    trustpilotScraperUrl: null,
  };
  const providerRequests: string[] = [];
  const refreshes: string[] = [];
  await page.addInitScript(() => localStorage.setItem('token', 'traffic-analytics-fixture'));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({
    json: { status: 'success', data: { id: 'fixture', username: 'admin', fullName: 'Fixture Admin', role: 'admin' } },
  }));
  await page.route('**/api/v1/cms/**', async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname === `${base}/domains`) {
      await route.fulfill({ json: { status: 'success', data: rows } });
    } else if (pathname === `${base}/config`) {
      await route.fulfill({
        json: { status: 'success', data: { masked: configuredKeys, source: configuredKeys, months: 3, missing: [] } },
      });
    } else if (pathname === `${base}/domains/${vercel.id}` || pathname === `${base}/domains/${other.id}`) {
      await route.fulfill({ json: { status: 'success', data: pathname.endsWith(vercel.id) ? vercel : other } });
    } else if (pathname === `${base}/domains/${vercel.id}/refresh`) {
      refreshes.push(route.request().method());
      await route.fulfill({ status: 502, json: { status: 'error', message: refreshError } });
    } else if (pathname.startsWith(`${base}/`)) {
      providerRequests.push(`${pathname}?domain=${searchParams.get('domain')}`);
      await route.fulfill({ status: 400, json: { status: 'error', message: 'Unexpected report request' } });
    } else {
      await route.fulfill({ json: { status: 'error' } });
    }
  });
  return { providerRequests, refreshes };
}

test('domain table shows cached ad counts, affiliate status and expandable policy tags', async ({ page }) => {
  const { providerRequests } = await mockReports(page, [{
    ...vercel,
    affiliateSummary: {
      scannedAt: '2026-09-02T07:00:00.000Z',
      program: 'yes',
      programConflicting: false,
      category: { status: 'verified', text: ['Dịch vụ phần mềm'], tags: ['SaaS', 'Hosting', 'Domains'] },
      paymentMethod: { status: 'verified', text: ['PayPal và Wire Transfer'], tags: ['PayPal', 'Wire Transfer'] },
    },
  }, {
    ...other,
    affiliateSummary: {
      scannedAt: '2026-09-02T07:00:00.000Z',
      program: 'unknown',
      programConflicting: false,
      category: { status: 'verified', text: ['Dịch vụ VPN tập trung vào quyền riêng tư'], tags: ['VPN', 'Privacy'] },
      paymentMethod: { status: 'verified', text: ['Cần đăng ký với mạng quản lý chương trình'], tags: [] },
    },
  }]);
  await page.addInitScript((domain) => {
    localStorage.setItem('traffic_module_loads_v1', JSON.stringify({
      [domain]: { ads: { loadedAt: Date.now(), externalActive: 0, totalResults: 120, sampleSize: 100 } },
    }));
  }, vercel.domain);
  await page.goto('/admin?tab=traffic');

  const table = page.getByRole('table');
  await expect(table.getByRole('columnheader', { name: 'Số quảng cáo' })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Affiliate', exact: true })).toBeVisible();
  const row = table.getByRole('row').filter({ hasText: vercel.domain });
  await expect(row.getByText('~120', { exact: true })).toBeVisible();
  await expect(row.getByText('Có chương trình', { exact: true })).toBeVisible();
  await expect(row.getByText('SaaS', { exact: true })).toBeVisible();
  await expect(row.getByText('PayPal', { exact: true })).toBeVisible();
  await expect(row.getByText('Domains', { exact: true })).toHaveCount(0);
  await row.getByRole('button', { name: 'Xem thêm 1 nhãn Category' }).click();
  await expect(row.getByText('Domains', { exact: true })).toBeVisible();
  const legacyRow = table.getByRole('row').filter({ hasText: other.domain });
  await expect(legacyRow.getByText('VPN', { exact: true })).toBeVisible();
  await expect(legacyRow.getByText('Privacy', { exact: true })).toBeVisible();
  await expect(legacyRow.getByText('Chưa xác minh', { exact: true })).toHaveCount(2);
  await expect(legacyRow.getByText('Cần đăng ký với mạng quản lý chương trình')).toHaveCount(0);
  await expect(legacyRow.getByRole('button', { name: 'Xem chi tiết Payment Method' })).toHaveCount(0);
  expect(providerRequests).toEqual([]);
});

test('monthly trend and top countries reflow, and month values are readable with the keyboard', async ({ page }) => {
  await mockReports(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/admin?tab=traffic&domainId=${vercel.id}&view=traffic`);
  const trend = page.getByRole('region', { name: 'Lịch sử theo tháng' });
  const countries = page.getByRole('region', { name: 'Top quốc gia' });
  await expect(trend).toBeVisible();
  await expect(countries.getByText('United States')).toBeVisible();
  const desktopTrend = (await trend.boundingBox())!;
  const desktopCountries = (await countries.boundingBox())!;
  expect(desktopCountries.x).toBeGreaterThan(desktopTrend.x);
  expect(desktopCountries.y).toBe(desktopTrend.y);

  const points = trend.getByRole('list', { name: 'Biểu đồ lượt truy cập theo tháng' }).getByRole('listitem');
  await page.getByRole('button', { name: 'Làm mới Traffic' }).focus();
  await page.keyboard.press('Tab');
  await expect(points.first()).toBeFocused();
  await expect(points.first().locator('p')).toHaveCSS('opacity', '1');
  await expect(points.first()).toContainText(formatNumber(28_727_146));

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileTrend = (await trend.boundingBox())!;
  const mobileCountries = (await countries.boundingBox())!;
  expect(mobileCountries.x).toBe(mobileTrend.x);
  expect(mobileCountries.y).toBeGreaterThan(mobileTrend.y);
  const summary = trend.getByText('Xem bảng số liệu', { exact: true });
  await summary.focus();
  await page.keyboard.press('Enter');
  const data = trend.getByRole('table', { name: 'Lượt truy cập theo tháng' });
  await expect(data.getByRole('row', { name: new RegExp(formatMonth('2026-08')) })).toContainText(formatNumber(30_173_255));
});

test('refresh errors leave the stored report intact and Traffic never opens extended providers', async ({ page }) => {
  const { providerRequests, refreshes } = await mockReports(page);
  await page.goto(`/admin?tab=traffic&domainId=${vercel.id}&view=traffic`);
  const countries = page.getByRole('region', { name: 'Top quốc gia' });
  await expect(countries).toBeVisible();
  expect(providerRequests).toEqual([]);
  expect(refreshes).toEqual([]);

  await page.getByRole('button', { name: 'Làm mới Traffic' }).click();
  await expect(page.getByRole('alert').filter({ hasText: refreshError })).toBeVisible();
  expect(refreshes).toEqual(['POST']);
  await expect(countries.getByText('United States')).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Dữ liệu mở rộng' })).toHaveCount(0);
  for (const name of providers) {
    await expect(page.getByRole('button', { name })).toHaveCount(0);
  }
  await expect(page.getByRole('button', { name: 'Tải mẫu quảng cáo' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(countries).toBeHidden();
  await page.getByRole('link', { name: 'Traffic', exact: true }).click();
  await expect(countries).toBeVisible();
  expect(providerRequests).toEqual([]);

  await page.getByRole('link', { name: 'Danh sách domain' }).click();
  await page.getByRole('link', { name: other.domain, exact: true }).click();
  await page.getByRole('link', { name: 'Traffic', exact: true }).click();
  await expect(page.getByRole('heading', { name: other.domain })).toBeVisible();
  await expect(page.getByText(/Chưa có báo cáo Traffic/)).toBeVisible();
  await expect(countries).toHaveCount(0);
  await expect(page.getByRole('alert').filter({ hasText: refreshError })).toHaveCount(0);
  expect(providerRequests).toEqual([]);
});
