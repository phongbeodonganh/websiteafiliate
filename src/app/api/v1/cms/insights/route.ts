import { NextResponse } from 'next/server';
import { InsightsCacheModel } from '@/lib/db/models';
import { getAuthUser } from '@/lib/auth';
import { createAnalyticsReport, createSearchReport } from '@/lib/google/auth';
import { buildInsightsPayload } from '@/lib/google/insights';
import { readEnabledIntegration } from '@/lib/integrations/store';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const ALLOWED_DAYS = [7, 28, 90];

export async function GET(req: Request) {
  const user = await getAuthUser(req);
  if (!user) return NextResponse.json({ status: 'error', message: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ status: 'error', message: 'Only administrators can view SEO insights.' }, { status: 403 });
  }

  try {
    const [searchConfig, analyticsConfig] = await Promise.all([
      readEnabledIntegration('search-console', true),
      readEnabledIntegration('analytics', true),
    ]);
    const search = searchConfig?.config.property && searchConfig.credentials?.serviceAccount ? searchConfig : null;
    const analytics = analyticsConfig?.config.propertyId && analyticsConfig.credentials?.serviceAccount ? analyticsConfig : null;
    if (!search && !analytics) return NextResponse.json({ status: 'success', configured: false, data: null });

    const searchParams = new URL(req.url).searchParams;
    const requestedDays = Number(searchParams.get('days'));
    const days = ALLOWED_DAYS.includes(requestedDays) ? requestedDays : 28;
    const key = ['insights:v2', days, search?.revision ?? '-', analytics?.revision ?? '-'].join(':');
    const reports = { searchConsole: Boolean(search), analytics: Boolean(analytics) };
    if (searchParams.get('force') !== 'true') {
      const cached = await InsightsCacheModel.findOne({ key });
      if (cached && Date.now() - cached.fetchedAt.getTime() < CACHE_TTL_MS) {
        return NextResponse.json({ status: 'success', configured: true, reports, cachedAt: cached.fetchedAt, data: cached.data });
      }
    }

    const data = await buildInsightsPayload(
      search ? createSearchReport(search) : null, analytics ? createAnalyticsReport(analytics) : null, days,
    );
    const fetchedAt = new Date();
    // Each query and its cache entry use the same configuration snapshot.
    await InsightsCacheModel.findOneAndUpdate({ key }, { key, data, fetchedAt }, { upsert: true });
    return NextResponse.json({ status: 'success', configured: true, reports, cachedAt: fetchedAt, data });
  } catch {
    return NextResponse.json(
      { status: 'error', message: 'Unable to load Google reporting. Check the property and account access in Integrations.' },
      { status: 500 },
    );
  }
}
