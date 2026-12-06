import { isMeasurementId, isVerificationToken } from './fields';
import { readEnabledIntegration } from './store';

export async function publicIntegrations(host: string | null) {
  try {
    const [search, analytics] = await Promise.all([
      readEnabledIntegration('search-console'),
      readEnabledIntegration('analytics'),
    ]);
    const measurementId = analytics?.config.measurementId ?? '';
    const token = search?.config.token ?? '';
    const property = search?.config.property;
    const verification = search?.config.method === 'meta' && property && isVerificationToken(token)
      && new URL(property).host === host?.toLowerCase() ? token : '';
    return { verification, measurementId: isMeasurementId(measurementId) ? measurementId : '' };
  } catch {
    return { verification: '', measurementId: '' };
  }
}
