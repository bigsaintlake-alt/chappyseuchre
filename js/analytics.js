// Chappy's Euchre – website analytics (Google Tag Manager + Google Analytics).
// Loads only on the website. Inside the iPhone app it does nothing, so the app collects no data.
const GTM_ID = 'GTM-TN575RVV';
const GA_ID = 'G-LG0B0V4QE2';

const isApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
const enabled = !isApp && !isLocal;

if (enabled) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);
  for (const src of [`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`, `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`]) {
    const s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s);
  }
}

/** Send a game event to Google Analytics (website only). */
export function track(name, params = {}) {
  try { if (enabled && typeof window.gtag === 'function') window.gtag('event', name, params); } catch (e) { /* ignore */ }
}
