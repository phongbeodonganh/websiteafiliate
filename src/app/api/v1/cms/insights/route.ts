import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { InsightsCacheModel } from '@/lib/db/models';
import { createAnalyticsReport, createSearchReport, searchConsoleProperty } from '@/lib/google/auth';
import { googleSwitches, hasServiceAccount, readGoogleConfiguration, serviceAccountKey } from '@/lib/google/config';
import { buildInsightsPayload } from '@/lib/google/insights';
import { googleOAuthClient } from '@/lib/google/oauth';
import { googleError } from '@/lib/google/provider';
import { requireIntegrationAdmin } from '@/lib/integrations/admin';
import { IntegrationError } from '@/lib/integrations/store';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const ALLOWED_DAYS = [7, 28, 90];

export async function GET(req: Request) {
  try {
    await requireIntegrationAdmin(req);
    const { records: { 'search-console': searchConfig, analytics: analyticsConfig }, method, account } = await readGoogleConfiguration();
    const oauth = method === 'oauth';
    const search = googleSwitches(searchConfig).reportingEnabled && searchConsoleProperty(searchConfig)
      && (oauth || hasServiceAccount(searchConfig)) ? searchConfig : null;
    const analytics = googleSwitches(analyticsConfig).reportingEnabled && analyticsConfig.config.propertyId
      && (oauth || hasServiceAccount(analyticsConfig)) ? analyticsConfig : null;
    if (!search && !analytics) return NextResponse.json({ status: 'success', configured: false, data: null });

    const searchParams = new URL(req.url).searchParams;
    const requestedDays = Number(searchParams.get('days'));
    const days = ALLOWED_DAYS.includes(requestedDays) ? requestedDays : 28;
    const key = 'insights:v3:' + createHash('sha256').update(JSON.stringify([
      days, method, account?.revision,
      search && [search.revision, searchConsoleProperty(search), !oauth && !search.credentials?.serviceAccount && serviceAccountKey(search)],
      analytics && [analytics.revision, analytics.config.propertyId, !oauth && !analytics.credentials?.serviceAccount && serviceAccountKey(analytics)],
    ])).digest('hex');
    const reports = { searchConsole: Boolean(search), analytics: Boolean(analytics) };
    const cached = await InsightsCacheModel.findOne({ key });
    if (cached && searchParams.get('force') !== 'true' && Date.now() - cached.fetchedAt.getTime() < CACHE_TTL_MS) {
      return NextResponse.json({ status: 'success', configured: true, reports, cachedAt: cached.fetchedAt, data: cached.data });
    }

    const [searchResult, analyticsResult] = await Promise.allSettled([
      search ? (async () => buildInsightsPayload(
        createSearchReport(search, oauth ? await googleOAuthClient(account, 'search-console') : undefined), null, days,
      ))() : null,
      analytics ? (async () => buildInsightsPayload(
        null, createAnalyticsReport(analytics, oauth ? await googleOAuthClient(account, 'analytics') : undefined), days,
      ))() : null,
    ]);
    const errors = [searchResult, analyticsResult].flatMap((result) => result.status === 'rejected' ? [googleError(result.reason, 'Google reporting')] : []);
    if (errors.length && cached && errors.every(({ status }) => status === 429 || status === 502)) {
      return NextResponse.json({ status: 'success', configured: true, reports, cachedAt: cached.fetchedAt, data: cached.data, stale: true });
    }
    const searchData = searchResult.status === 'fulfilled' ? searchResult.value : null;
    const analyticsData = analyticsResult.status === 'fulfilled' ? analyticsResult.value : null;
    if (errors.length && !searchData && !analyticsData) throw errors[0];
    const data = {
      organicOverview: searchData?.organicOverview ?? [], quickWinQueries: searchData?.quickWinQueries ?? [],
      contentDecay: searchData?.contentDecay ?? [], funnel: analyticsData?.funnel ?? [],
    };
    if (errors.length) {
      return NextResponse.json({ status: 'success', configured: true, data, reports: {
        searchConsole: Boolean(searchData), analytics: Boolean(analyticsData),
      }, warning: errors.map((error) => error.message).join(' ') });
    }
    const fetchedAt = new Date();
    // Each query and its cache entry use the same configuration snapshot.
    await InsightsCacheModel.findOneAndUpdate({ key }, { key, data, fetchedAt }, { upsert: true });
    return NextResponse.json({ status: 'success', configured: true, reports, cachedAt: fetchedAt, data });
  } catch (error) {
    if (error instanceof IntegrationError) return NextResponse.json({ status: 'error', message: error.message }, { status: error.status });
    return NextResponse.json(
      { status: 'error', message: 'Unable to load Google reporting. Check the property and account access in Integrations.' },
      { status: 500 },
    );
  }
}
