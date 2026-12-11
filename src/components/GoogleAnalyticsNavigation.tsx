'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

declare global {
  interface Window {
    siteAnalyticsPageView?: () => void;
  }
}

export default function GoogleAnalyticsNavigation({ measurementId, nonce }: {
  measurementId: string; nonce?: string;
}) {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || document.getElementById('site-ga4') && !window.siteAnalyticsPageView) return;
    if (window.siteAnalyticsPageView) {
      window.siteAnalyticsPageView();
    } else if (!/^\/(?:admin|api|insider|blocked|_next)(?:\/|$)/i.test(pathname)) {
      const script = document.createElement('script');
      script.id = 'site-ga4';
      script.src = '/google-analytics.js';
      script.dataset.measurementId = measurementId;
      if (nonce) script.nonce = nonce;
      document.head.append(script);
    }
  }, [measurementId, nonce, pathname]);
  return null;
}
