/* ============================================================================
 * PatriFlow v16.3.0 — Service Worker PWA (Cache hors-ligne & Anti-cache périmé)
 * ============================================================================ */

const CACHE_NAME = 'patriflow-shell-v16.3.0';
const RUNTIME_CACHE = 'patriflow-cdn-v16.3.0';
const REALISTIC_CACHE = 'patriflow-realistic-v16.3.0';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css?v=16.3.0',
  './app.js?v=16.3.0',
  './minimal_v10.js?v=16.3.0',
  './ambient_fx.js?v=16.3.0',
  './gemini_import.js?v=16.3.0',
  './gdrive_sync.js?v=16.3.0',
  './foyer.js?v=16.3.0',
  './wrapped_serenity.js?v=16.3.0',
  './audio_v15.js?v=16.3.0',
  './fiscal_v15.js?v=16.3.0',
  './radar_v15.js?v=16.3.0',
  './junior_v15.js?v=16.3.0',
  './multibudget_v16.js?v=16.3.0',
  './analyses_v16.js?v=16.3.0',
  './coach_v16.js?v=16.3.0',
  './data/enums.txt?v=16.3.0',
  './assets_loader_v8.js?v=16.3.0',
  './visuals_v8.js?v=16.3.0',
  './quartier3d.js?v=16.3.0',
  './assets/glb/boat_motor.glb?v=16.3.0',
  './assets/glb/boat_sail.glb?v=16.3.0',
  './assets/glb/boat_yacht.glb?v=16.3.0',
  './assets/glb/car_sedan.glb?v=16.3.0',
  './assets/glb/car_sport.glb?v=16.3.0',
  './assets/glb/car_supercar.glb?v=16.3.0',
  './assets/glb/car_suv.glb?v=16.3.0',
  './assets/glb/char_female_a.glb?v=16.3.0',
  './assets/glb/char_female_b.glb?v=16.3.0',
  './assets/glb/char_male_a.glb?v=16.3.0',
  './assets/glb/char_male_b.glb?v=16.3.0',
  './assets/glb/house_maison.glb?v=16.3.0',
  './assets/glb/house_manoir.glb?v=16.3.0',
  './assets/glb/house_studio.glb?v=16.3.0',
  './assets/glb/house_studio_mod.glb?v=16.3.0',
  './assets/glb/house_villa.glb?v=16.3.0',
  './assets/glb/rock_large.glb?v=16.3.0',
  './assets/glb/tree_oak.glb?v=16.3.0',
  './assets/glb/tree_palm.glb?v=16.3.0',
  './assets/glb/tree_pine.glb?v=16.3.0',
  './assets/glb/boat_house.glb?v=16.3.0',
  './assets/glb/boat_megayacht.glb?v=16.3.0',
  './assets/glb/boat_offshore.glb?v=16.3.0',
  './assets/glb/car_hypercar.glb?v=16.3.0',
  './assets/glb/car_kart.glb?v=16.3.0',
  './assets/glb/car_suv_lux.glb?v=16.3.0',
  './assets/glb/car_van.glb?v=16.3.0',
  './assets/glb/house_architecte.glb?v=16.3.0',
  './quartier_life.js?v=16.3.0',
  './gamification.js?v=16.3.0',
  './analyses3d.js?v=16.3.0',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

const NEVER_CACHE_HOSTS = [
  'api.coingecko.com',
  'query1.finance.yahoo.com',
  'query2.finance.yahoo.com',
  'workers.dev',
  'api.allorigins.win',
  'corsproxy.io',
  'accounts.google.com',
  'www.googleapis.com',
  'oauth2.googleapis.com',
  'apis.google.com'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.all(
        APP_SHELL_ASSETS.map(url =>
          fetch(url, { cache: 'no-cache' })
            .then(resp => (resp && resp.ok ? cache.put(url, resp) : null))
            .catch(() => null)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== RUNTIME_CACHE && k !== REALISTIC_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (NEVER_CACHE_HOSTS.some(h => url.hostname.includes(h))) return;

  // Pack 3D Réaliste (chargement à la demande) : Cache-First pour 0 Mo consommé hors mode Réaliste + hors-ligne instantané ensuite
  if (url.origin === self.location.origin && url.pathname.includes('/assets/glb_realistic/')) {
    event.respondWith(
      caches.open(REALISTIC_CACHE).then(cache =>
        cache.match(req).then(cached => {
          if (cached) return cached;
          return fetch(req).then(resp => {
            if (resp && resp.status === 200) cache.put(req, resp.clone());
            return resp;
          });
        })
      )
    );
    return;
  }

  // Fichiers locaux : Network-First avec cache:'no-cache' pour bypasser le cache disque périmé
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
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

  // Ressources CDN : Stale-While-Revalidate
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
