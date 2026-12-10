import { NextRequest, NextResponse } from 'next/server';
import { googleCallbackPath } from '@/lib/google/config';
import { callbackDestination, completeGoogleOAuth, flowCookie } from '@/lib/google/oauth';

export async function GET(req: NextRequest) {
  const { base, redirectUri } = await callbackDestination();
  const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
  if (!base) return new NextResponse('Set a valid APP_BASE_URL for this deployment, then reconnect Google.', { status: 400, headers });

  const result = await completeGoogleOAuth(req.nextUrl.searchParams, req.cookies.get(flowCookie)?.value ?? '', redirectUri).catch(() => 'failed');
  const destination = new URL('/admin', base.origin);
  destination.searchParams.set('tab', 'integrations');
  destination.searchParams.set('google', result);
  const response = NextResponse.redirect(destination, { headers });
  response.cookies.set(flowCookie, '', {
    maxAge: 0, httpOnly: true, secure: base.protocol === 'https:', sameSite: 'lax', path: googleCallbackPath,
  });
  return response;
}
