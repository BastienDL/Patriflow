/* ============================================================================
 * PatriFlow v7.4.1 — Service Worker PWA (Cache hors-ligne & App Shell)
 * ============================================================================ */

const CACHE_NAME = 'patriflow-shell-v7.4.1';
const RUNTIME_CACHE = 'patriflow-cdn-v7.4.1';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './quartier3d.js',
  './quartier_life.js',
  './gamification.js',
  './analyses3d.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

// Domaines de données live à ne JAMAIS mettre en cache (cours bourse / crypto)
const NEVER_CACHE_HOSTS = [
  'api.coingecko.com',
  'query1.finance.yahoo.com',
  'api.allorigins.win',
  'corsproxy.io'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== RUNTIME_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Ne jamais intercepter les appels aux APIs de cours en direct
  if (NEVER_CACHE_HOSTS.some(h => url.hostname.includes(h))) {
    return;
  }

  // Fichiers locaux de l'app : Network-First avec fallback cache (mises à jour instantanées + offline)
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then(resp => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, copy));
          }
          return resp;
        })
        .catch(() => caches.match(req).then(cached => cached || caches.match('./index.html')))
    );
    return;
  }

  // Ressources CDN (Tailwind, ECharts, Highcharts, Lucide, Google Fonts) : Stale-While-Revalidate
  event.respondWith(
    caches.open(RUNTIME_CACHE).then(cache =>
      cache.match(req).then(cached => {
        const networkFetch = fetch(req)
          .then(resp => {
            if (resp && (resp.status === 200 || resp.type === 'opaque')) {
              cache.put(req, resp.clone());
            }
            return resp;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    )
  );
});
