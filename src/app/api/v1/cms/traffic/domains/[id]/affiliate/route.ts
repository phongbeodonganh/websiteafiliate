import { NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getAuthUser } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db/mongodb';
import { TrafficDomainModel } from '@/lib/db/models';
import { consumeRequest } from '@/lib/rateLimit';
import { AffiliatePolicyError, scanAffiliatePolicy } from '@/lib/traffic/affiliate-policy';
import { summarizeAffiliatePolicy, type AffiliatePolicySnapshot } from '@/types/traffic/affiliate-policy';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Matches the application's single-process rate limiter. MongoDB separately
// guards publication if two scans overlap.
const CALLER_LIMIT = 4;
const WINDOW_MS = 60_000;
const MAX_ACTIVE_SCANS = 2;
let activeScans = 0;

function failure(code: string, message: string, status: number, retryAfter?: number) {
  return NextResponse.json(
    { status: 'error', error: { code, message }, message },
    { status, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : undefined },
  );
}

function policySourceUrls(previous: AffiliatePolicySnapshot | null | undefined): string[] {
  if (!previous) return [];
  const fields = [
    previous.program, previous.commission, previous.minPay, previous.category,
    previous.paymentMethod, previous.paidTraffic, previous.brandBidding, previous.keyTerms,
  ];
  return [...new Set(fields.flatMap((field) => field.claims.map((claim) => claim.source.url)))];
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthUser(req);
  if (!user) return failure('unauthenticated', 'Authentication required. Please sign in.', 401);
  if (user.role !== 'admin') return failure('forbidden', 'Only administrators can scan affiliate policies.', 403);

  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) return failure('invalid_id', 'ID không hợp lệ.', 400);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return failure('missing_api_key', 'Chưa cấu hình GEMINI_API_KEY trên máy chủ.', 503);
  if (activeScans >= MAX_ACTIVE_SCANS) {
    return failure('affiliate_busy', 'Đang có lượt quét chính sách khác. Vui lòng thử lại sau.', 429, 10);
  }

  const quota = consumeRequest(`traffic-affiliate:${user.userId}`, CALLER_LIMIT, WINDOW_MS);
  if (!quota.allowed) {
    return failure('affiliate_rate_limit', 'Bạn đã đạt giới hạn lượt quét. Vui lòng thử lại sau.', 429, quota.retryAfterSeconds);
  }

  activeScans += 1;
  try {
    await connectToDatabase();
    const row = await TrafficDomainModel.findByIdAndUpdate(
      id,
      { $inc: { affiliateScanRevision: 1 } },
      { returnDocument: 'after', timestamps: false },
    ).select('domain affiliatePolicy affiliateScanRevision');
    if (!row) return failure('domain_not_found', 'Không tìm thấy tên miền.', 404);

    const previousSources = policySourceUrls(row.affiliatePolicy);
    const policy = await scanAffiliatePolicy(row.domain, apiKey, previousSources);
    const update = await TrafficDomainModel.updateOne(
      { _id: row._id, affiliateScanRevision: row.affiliateScanRevision },
      { $set: { affiliatePolicy: policy } },
    );
    if (!update.matchedCount) {
      const exists = await TrafficDomainModel.exists({ _id: row._id });
      if (!exists) return failure('domain_not_found', 'Không tìm thấy tên miền.', 404);
      return failure('affiliate_scan_superseded', 'Một lượt quét mới hơn đang được xử lý. Hãy tải lại kết quả.', 409);
    }

    return NextResponse.json({
      status: 'success',
      data: { id, affiliatePolicy: policy, affiliateSummary: summarizeAffiliatePolicy(policy) },
    });
  } catch (error) {
    if (error instanceof AffiliatePolicyError) return failure(error.code, error.message, error.status);
    return failure('affiliate_save_failed', 'Không thể lưu chính sách affiliate lúc này.', 500);
  } finally {
    activeScans -= 1;
  }
}
