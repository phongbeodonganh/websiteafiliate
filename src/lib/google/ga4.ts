import type { AnalyticsReport } from './auth';
import { googleRequest, readGoogle } from './provider';

export interface Ga4PageMetric {
  pagePath: string;
  pageviews: number;
  sessions: number;
  activeUsers: number;
}

export async function getGa4PageMetrics({ client, property }: AnalyticsReport, startDate: string, endDate: string): Promise<Ga4PageMetric[]> {
  const res = await readGoogle(() => client.properties.runReport({
    property,
    requestBody: {
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: 'pagePath' }],
      metrics: [{ name: 'screenPageViews' }, { name: 'sessions' }, { name: 'activeUsers' }],
      limit: '5000',
    },
  }, googleRequest), 'Google Analytics Data');

  const rows = res.data.rows || [];
  return rows.map((row) => ({
    pagePath: row.dimensionValues?.[0]?.value || '',
    pageviews: Number(row.metricValues?.[0]?.value || 0),
    sessions: Number(row.metricValues?.[1]?.value || 0),
    activeUsers: Number(row.metricValues?.[2]?.value || 0),
  }));
}
