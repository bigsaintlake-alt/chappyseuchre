// Chappy's Euchre – service worker: lets the game load fast and work offline once it's been opened.
// When you upload a new version of the game, raise VERSION so phones pick up the new files.
const VERSION = 'v3-2026-12-30';
const CACHE = `chappys-euchre-${VERSION}`;
const SHELL = [
  '/', '/index.html', '/css/styles.css', '/manifest.webmanifest',
  '/js/main.js', '/js/engine.js', '/js/ai.js', '/js/coach.js', '/js/game.js', '/js/ui.js',
  '/js/chappy.js', '/js/audio.js', '/js/storage.js', '/js/analytics.js', '/js/tour.js',
  '/assets/icons/icon-192.png', '/assets/icons/apple-touch-icon.png', '/assets/icons/favicon-32.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('chappys-euchre-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // leave Google Analytics etc. alone

  // Pages: try the network first so updates show up right away; fall back to the saved copy offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
        .catch(() => caches.match(req).then(r => r || caches.match('/')))
    );
    return;
  }
  // Everything else: use the saved copy right away, and refresh it in the background.
  e.respondWith(
    caches.match(req).then(cached => {
      const fresh = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => cached);
      return cached || fresh;
    })
  );
});
