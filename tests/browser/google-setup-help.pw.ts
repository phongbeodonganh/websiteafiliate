import { expect, test, type Page } from '@playwright/test';
import type { googleSettingsView } from '../../src/lib/google/settings';

type View = ReturnType<typeof googleSettingsView>;
const website = 'https://www.example.test/';
const callback = 'http://localhost:3000/api/v1/integrations/google/callback';
const settings: View = {
  website: { name: 'Example Studio', canonicalUrl: website, applicationBaseUrl: 'http://localhost:3000', baseUrlError: null },
  account: {
    method: 'oauth', revision: 'account', clientId: 'fixture.apps.googleusercontent.com',
    hasClientSecret: true, email: '', serviceAccountEmail: '', status: 'disconnected', lastConnectedAt: null,
    analytics: false, search: false, verification: false, registration: false, redirectUri: callback,
  },
  analytics: {
    revision: 'ga', config: { propertyId: '1234567', measurementId: 'G-FIXTURE01' },
    reportingEnabled: true, trackingEnabled: false, verificationEnabled: false, hasServiceAccount: true, hasServiceAccountOverride: true,
  },
  search: {
    revision: 'gsc', config: { reportingProperty: 'sc-domain:example.test' },
    reportingEnabled: false, trackingEnabled: false, verificationEnabled: false,
    hasServiceAccount: false, hasServiceAccountOverride: false, domain: 'example.test', siteUrl: 'sc-domain:example.test',
    verification: null, verificationCheck: null, ownershipVerified: false,
  },
};

async function mockSettings(page: Page, view = settings) {
  await page.addInitScript(() => localStorage.setItem('token', 'google-integration-fixture'));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({
    json: { status: 'success', data: { id: 'fixture', username: 'admin', fullName: 'Fixture Admin', role: 'admin' } },
  }));
  await page.route('**/api/v1/cms/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/cms/integrations/google' && route.request().method() === 'GET') {
      return route.fulfill({ json: { status: 'success', data: view } });
    }
    if (path === '/api/v1/cms/integrations' && route.request().method() === 'GET') {
      const common = { config: {}, credentials: {}, revision: null, enabled: false, validation: 'unchecked',
        provisioning: 'idle', lastValidatedAt: null, lastError: '', busy: false };
      return route.fulfill({ json: { status: 'success', data: [
        { ...common, kind: 'cloudflare', defaultDomain: 'example.test', configured: false, connected: false, zone: null,
          conflict: [], permissions: [], lastSuccessfulTest: null, legacy: false, legacySources: [] },
        { ...common, kind: 'resend' },
      ] } });
    }
    if (path === '/api/v1/cms/settings') {
      return route.fulfill({ json: { status: 'success', data: { canonicalUrl: view.website.canonicalUrl } } });
    }
    if (path === '/api/v1/cms/integrations/google' && route.request().postDataJSON()?.service === 'analytics') {
      return route.fulfill({ status: 403, json: { status: 'error', message: 'Enable the Google Analytics Admin API in the Google Cloud project for this OAuth client.' } });
    }
    return route.fulfill({ json: { status: 'error' } });
  });
}

test('opens the OAuth guide with the keyboard, toggles modes and copies deployment values', async ({ page, context }) => {
  await mockSettings(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/admin?tab=integrations');
  const trigger = page.getByRole('button', { name: 'Help with Google OAuth credentials' });
  await expect(trigger).toBeVisible();
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Google OAuth credentials' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close guide' })).toBeFocused();
  await expect(dialog.getByRole('radio', { name: 'Personal mode (recommended)' })).toBeChecked();
  await expect(dialog.getByRole('link', { name: 'Open Personal mode onboarding' })).toHaveAttribute('href', 'https://console.cloud.google.com/auth/overview/personal');
  await expect(dialog.getByText('Example Studio', { exact: true })).toBeVisible();
  await expect(dialog.getByText(callback, { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Copy Authorized redirect URI' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(callback);

  await dialog.getByRole('radio', { name: 'External mode', exact: true }).check();
  await expect(dialog.getByRole('link', { name: 'Open Personal mode onboarding' })).toHaveCount(0);
  await expect(dialog.getByText('Data Access', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Manage App Audience' })).toHaveAttribute('href', 'https://support.google.com/cloud/answer/15549945');
  await expect(dialog.getByRole('link', { name: 'Google Analytics Data API', exact: true })).toHaveAttribute('href', 'https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com');
  await dialog.getByRole('checkbox', { name: 'Automatic ownership verification' }).check();
  await expect(dialog.getByText('Required for automatic verification', { exact: true })).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Guide language' }).selectOption('vi');
  await expect(page.getByRole('dialog', { name: 'Thông tin OAuth của Google' })).toHaveAttribute('lang', 'vi');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByRole('button', { name: 'Go to Client ID' }).click();
  await expect(page.getByRole('textbox', { name: 'Client ID', exact: true })).toBeFocused();
  await expect(page.locator('input[name="clientSecret"]')).toHaveValue('');
});

test('selects the relevant guides and fits the scrollable dialog at a narrow viewport', async ({ page }) => {
  await mockSettings(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/admin?tab=integrations');
  const setupButton = await page.getByRole('button', { name: 'Setup Guide for Cloudflare setup' }).boundingBox();
  expect(setupButton?.width).toBeGreaterThan(60);
  await page.getByRole('button', { name: 'Help with Google Search Console', exact: true }).click();
  const search = page.getByRole('dialog', { name: 'Google Search Console' });
  await expect(search).toBeVisible();
  await page.emulateMedia({ colorScheme: 'light' });
  const lightBackground = await search.evaluate((dialog) => getComputedStyle(dialog).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => search.evaluate((dialog) => getComputedStyle(dialog).backgroundColor)).not.toBe(lightBackground);
  await expect(search.getByText('example.test', { exact: true })).toBeVisible();
  await expect(search.getByRole('link', { name: 'Open Google Search Console' }).first()).toHaveAttribute('href', 'https://search.google.com/search-console');
  const dimensions = await search.evaluate((dialog) => ({
    width: dialog.clientWidth, contentWidth: dialog.scrollWidth, height: dialog.clientHeight, contentHeight: dialog.scrollHeight,
  }));
  expect(dimensions.contentWidth).toBeLessThanOrEqual(dimensions.width);
  expect(dimensions.width).toBeLessThan(375);
  expect(dimensions.contentHeight).toBeGreaterThan(dimensions.height);
  await search.getByRole('link', { name: 'Verify site ownership' }).last().scrollIntoViewIfNeeded();
  await expect(search.getByRole('button', { name: 'Close guide' })).toBeInViewport();
  await test.info().attach('search-guide-mobile', { body: await page.screenshot(), contentType: 'image/png' });
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Help with Google Analytics 4' }).click();
  const analytics = page.getByRole('dialog', { name: 'Google Analytics 4' });
  await expect(analytics.getByText(website, { exact: true })).toBeVisible();
  await expect(analytics.getByText('G-FIXTURE01', { exact: true })).toBeVisible();
  await expect(analytics.getByText('1234567', { exact: true })).toBeVisible();
});

test('links missing configuration to the canonical field and opens error-specific OAuth help', async ({ page }) => {
  await mockSettings(page, { ...settings,
    website: { name: 'Example Studio', canonicalUrl: '', applicationBaseUrl: '', baseUrlError: 'invalid' },
    account: { ...settings.account, redirectUri: '' },
  });
  await page.goto('/admin?tab=integrations&google=client-user&error_description=private-test-detail');
  await page.getByRole('button', { name: /Troubleshoot Personal mode account mismatch/ }).click();
  await expect(page.getByRole('dialog', { name: 'Google account' }).getByText('Personal mode account mismatch (client_user_mismatch)')).toBeVisible();
  await expect(page.getByText('private-test-detail')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByText('Reporting credentials', { exact: true }).click();
  await page.getByText('Google OAuth credentials', { exact: true }).click();
  await expect(page.getByText('APP_BASE_URL is invalid. Set it to the application origin.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Copy authorized redirect URI/i })).toHaveCount(0);
  await page.getByRole('button', { name: 'Help with Authorized redirect URI' }).click();
  await page.getByRole('dialog', { name: 'Authorized redirect URI' }).getByRole('combobox', { name: 'Guide language' }).selectOption('vi');
  const redirect = page.getByRole('dialog', { name: 'URI chuyển hướng được phép' });
  await expect(redirect.getByText('Cần kiểm tra URL gốc của ứng dụng', { exact: true })).toHaveCount(1);
  await expect(redirect.getByText(/APP_BASE_URL=http:\/\/localhost:3000 trong \.env\.local/)).toBeVisible();
  await expect(redirect.getByText(/URI là http:\/\/localhost:3000\/api\/v1\/integrations\/google\/callback/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Open Canonical Domain URL in Settings' }).first().click();
  await expect(page.getByRole('textbox', { name: 'Canonical Domain URL' })).toBeFocused();
});

test('shows the exact callback beside a mismatch and opens the disabled API guide beside a discovery error', async ({ page }) => {
  await mockSettings(page, { ...settings, account: { ...settings.account, status: 'connected', analytics: true } });
  await page.goto('/admin?tab=integrations&google=redirect');
  const notice = page.getByRole('group', { name: 'Google connection notification' });
  await expect(notice.getByText(callback, { exact: true })).toBeVisible();
  await expect(notice.getByRole('button', { name: 'Copy authorized redirect URI' })).toBeVisible();
  await expect(notice.getByRole('link', { name: 'Open Google Auth Platform Clients' })).toHaveAttribute('href', 'https://console.cloud.google.com/auth/clients');
  await page.getByRole('region', { name: 'Google Analytics 4' }).getByRole('button', { name: 'Refresh properties' }).click();
  await page.getByRole('button', { name: 'Troubleshoot A Google API is disabled' }).first().click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'A Google API is disabled' })).toBeVisible();
});

test('keeps an ownership draft when opening its setup guide or navigating to shared Cloudflare', async ({ page }) => {
  await mockSettings(page);
  await page.goto('/admin?tab=integrations');
  const search = page.getByRole('region', { name: 'Google Search Console', exact: true });
  await search.getByRole('combobox', { name: /Property type/ }).selectOption('url-prefix');
  const prefix = search.getByRole('textbox', { name: 'Exact URL prefix' });
  await prefix.fill('https://www.example.test/news/');
  await search.getByRole('combobox', { name: 'Verification method' }).selectOption('dns');
  await search.getByRole('textbox', { name: 'DNS record value' }).fill('google-site-verification=unsaved');
  await search.getByRole('button', { name: 'Setup Guide for Google Search Console' }).click();
  const guide = page.getByRole('dialog', { name: 'Google Search Console' });
  await guide.getByRole('navigation', { name: 'Guide contents' }).getByRole('button', { name: 'Create and verify a URL Prefix property' }).click();
  await expect(guide.getByRole('heading', { name: 'Create and verify a URL Prefix property' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await search.getByRole('link', { name: 'Configure Cloudflare' }).click();
  await expect(page).toHaveURL(/#cloudflare-settings$/);
  await expect(page.locator('input[type="password"][name="apiToken"]')).toHaveCount(1);
  await expect(prefix).toHaveValue('https://www.example.test/news/');
  await expect(search.getByRole('textbox', { name: 'DNS record value' })).toHaveValue('google-site-verification=unsaved');
  await test.info().attach('integrations-desktop', { body: await page.screenshot(), contentType: 'image/png' });
});
