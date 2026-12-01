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
  { button: /Tên miền giới thiệu \(backlink\)/, route: '/referring-sites', slice: 'referring_sites', error: 'Lỗi báo cáo backlink.' },
  { button: /Đối thủ quảng cáo từ SE Ranking/, route: '/seranking/competitors', slice: 'competitors', error: 'Lỗi báo cáo đối thủ.' },
  { button: /Tuổi thọ & lịch sử domain/, route: '/whois', slice: 'whois', error: 'Lỗi báo cáo WHOIS.' },
  { button: /Đánh giá Trustpilot/, route: '/trustpilot', slice: 'trustpilot', error: 'Lỗi báo cáo Trustpilot.' },
];
const refreshError = 'TabAPI đang gặp sự cố.';

async function mockReports(page: Page) {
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
      await route.fulfill({ json: { status: 'success', data: [vercel, other] } });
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
      const name = pathname.slice(base.length);
      providerRequests.push(`${name}?domain=${searchParams.get('domain')}`);
      const provider = providers.find((candidate) => candidate.route === name);
      if (provider) {
        await route.fulfill({ json: { [provider.slice]: { data: null, error: { message: provider.error } } } });
      } else {
        await route.fulfill({ status: 400, json: { status: 'error', message: 'Unexpected report request' } });
      }
    } else {
      await route.fulfill({ json: { status: 'error' } });
    }
  });
  return { providerRequests, refreshes };
}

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

test('refresh and provider errors leave the stored report intact and clear on a domain switch', async ({ page }) => {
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

  const expectedRequests: string[] = [];
  for (const provider of providers) {
    const button = page.getByRole('button', { name: provider.button });
    await button.click();
    if (provider.slice === 'competitors') {
      expect(providerRequests).toEqual(expectedRequests);
      await page.getByRole('button', { name: 'Tải đối thủ quảng cáo' }).click();
    }
    expectedRequests.push(`${provider.route}?domain=${vercel.domain}`);
    await expect(button.locator('..').getByRole('alert')).toHaveText(provider.error);
    expect(providerRequests).toEqual(expectedRequests);
    await expect(countries).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Tải mẫu quảng cáo' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(countries).toBeHidden();
  await page.getByRole('link', { name: 'Traffic', exact: true }).click();
  await expect(countries).toBeVisible();
  expect(providerRequests).toEqual(expectedRequests);

  await page.getByRole('link', { name: 'Danh sách domain' }).click();
  await page.getByRole('link', { name: other.domain, exact: true }).click();
  await page.getByRole('link', { name: 'Traffic', exact: true }).click();
  await expect(page.getByRole('heading', { name: other.domain })).toBeVisible();
  await expect(page.getByText(/Chưa có báo cáo Traffic/)).toBeVisible();
  await expect(countries).toHaveCount(0);
  for (const provider of providers) {
    await expect(page.getByRole('button', { name: provider.button })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText(provider.error, { exact: true })).toHaveCount(0);
  }
  expect(providerRequests).toEqual(expectedRequests);
});
