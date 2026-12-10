import { isMeasurementId, isVerificationToken } from './fields';
import { googleSwitches, readGoogleConfiguration } from '@/lib/google/config';

export async function publicIntegrations(host: string | null) {
  try {
    const { records: { 'search-console': search, analytics } } = await readGoogleConfiguration(false);
    const measurementId = googleSwitches(analytics).trackingEnabled ? analytics.config.measurementId ?? '' : '';
    const token = search.config.token ?? '';
    const property = search.config.property;
    const verification = googleSwitches(search).verificationEnabled && search.config.method === 'meta' && property && isVerificationToken(token)
      && new URL(property).host === host?.toLowerCase() ? token : '';
    return { verification, measurementId: isMeasurementId(measurementId) ? measurementId : '' };
  } catch {
    return { verification: '', measurementId: '' };
  }
}
