(() => {
  const script = document.currentScript;
  const id = script?.dataset.measurementId;
  if (!/^G-[A-Z0-9]{6,20}$/.test(id ?? '') || window.siteAnalyticsPageView) return;

  const disableKey = 'ga-disable-' + id;
  let pausedForPath = false;
  let initialized = false;
  let lastPath = '';

  function track() {
    const path = window.location.pathname;
    const privatePath = /^\/(?:admin|api|insider|blocked|_next)(?:\/|$)/i.test(path);
    const allowedPath = !privatePath && /^\/[a-z0-9/_-]*$/i.test(path);
    const privacySignal = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
    if (!allowedPath || privacySignal) {
      if (!window[disableKey]) {
        window[disableKey] = true;
        pausedForPath = true;
      }
      lastPath = '';
      return;
    }
    if (pausedForPath) {
      window[disableKey] = false;
      pausedForPath = false;
    }
    if (window[disableKey] || lastPath === path) return;

    const page = { page_location: window.location.origin + path, page_referrer: '', page_title: path };
    if (!initialized) {
      window.dataLayer ||= [];
      window.gtag ||= function gtag() { window.dataLayer.push(arguments); };
      window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      window.gtag('js', new Date());
      window.gtag('config', id, { ...page, send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
      const tagUrl = 'https://www.googletagmanager.com/gtag/js?id=' + id;
      if (!Array.from(document.scripts).some(({ src }) => src === tagUrl)) {
        const tag = document.createElement('script');
        tag.async = true;
        tag.src = tagUrl;
        if (script.nonce) tag.nonce = script.nonce;
        document.head.append(tag);
      }
      initialized = true;
    }
    window.gtag('set', page);
    window.gtag('event', 'page_view', { ...page, send_to: id });
    lastPath = path;
  }

  window.siteAnalyticsPageView = track;
  track();
})();
