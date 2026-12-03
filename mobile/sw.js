/* ============================================================================
 * PatriFlow v8.0.0 — Service Worker PWA (Cache hors-ligne & Modèles 3D)
 * ============================================================================ */

const SW_VERSION = '8.0.1'; // À incrémenter pour forcer la mise à jour du cache
const ASSET_V = '8.0.0';    // Doit correspondre au ?v=... utilisé dans index.html

const SHELL_CACHE = `patriflow-shell-v${SW_VERSION}`;
const GLB_CACHE = `patriflow-glb-v${SW_VERSION}`;
const RUNTIME_CACHE = `patriflow-cdn-v${SW_VERSION}`;
const ACTIVE_CACHES = [SHELL_CACHE, GLB_CACHE, RUNTIME_CACHE];

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  `./style.css?v=${ASSET_V}`,
  `./app.js?v=${ASSET_V}`,
  `./assets_loader_v8.js?v=${ASSET_V}`,
  `./quartier3d.js?v=${ASSET_V}`,
  `./quartier_life.js?v=${ASSET_V}`,
  `./gamification.js?v=${ASSET_V}`,
  `./analyses3d.js?v=${ASSET_V}`,
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

const GLB_ASSETS = [
  `./assets/glb/boat_motor.glb?v=${ASSET_V}`,
  `./assets/glb/boat_sail.glb?v=${ASSET_V}`,
  `./assets/glb/boat_yacht.glb?v=${ASSET_V}`,
  `./assets/glb/car_sedan.glb?v=${ASSET_V}`,
  `./assets/glb/car_sport.glb?v=${ASSET_V}`,
  `./assets/glb/car_supercar.glb?v=${ASSET_V}`,
  `./assets/glb/car_suv.glb?v=${ASSET_V}`,
  `./assets/glb/char_female_a.glb?v=${ASSET_V}`,
  `./assets/glb/char_female_b.glb?v=${ASSET_V}`,
  `./assets/glb/char_male_a.glb?v=${ASSET_V}`,
  `./assets/glb/char_male_b.glb?v=${ASSET_V}`,
  `./assets/glb/house_maison.glb?v=${ASSET_V}`,
  `./assets/glb/house_manoir.glb?v=${ASSET_V}`,
  `./assets/glb/house_studio.glb?v=${ASSET_V}`,
  `./assets/glb/house_studio_mod.glb?v=${ASSET_V}`,
  `./assets/glb/house_villa.glb?v=${ASSET_V}`,
  `./assets/glb/rock_large.glb?v=${ASSET_V}`,
  `./assets/glb/tree_oak.glb?v=${ASSET_V}`,
  `./assets/glb/tree_palm.glb?v=${ASSET_V}`,
  `./assets/glb/tree_pine.glb?v=${ASSET_V}`
];

const NEVER_CACHE_HOSTS = [
  'api.coingecko.com',
  'query1.finance.yahoo.com',
  'api.allorigins.win',
  'corsproxy.io'
];

async function precacheList(cacheName, urls) {
  const cache = await caches.open(cacheName);
  await Promise.all(
    urls.map(url =>
      fetch(url, { cache: 'no-cache' })
        .then(resp => (resp && resp.status === 200 ? cache.put(url, resp) : null))
        .catch(() => null)
    )
  );
}

self.addEventListener('install', event => {
  event.waitUntil(
    Promise.all([
      precacheList(SHELL_CACHE, APP_SHELL_ASSETS),
      precacheList(GLB_CACHE, GLB_ASSETS)
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(k => !ACTIVE_CACHES.includes(k))
            .map(k => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (NEVER_CACHE_HOSTS.some(h => url.hostname.includes(h))) return;

  // 1. Modèles 3D (.glb) : Cache-First (chargement instantané + auto-cache des futurs modèles)
  if (url.origin === self.location.origin && url.pathname.toLowerCase().endsWith('.glb')) {
    event.respondWith(
      caches.open(GLB_CACHE).then(async cache => {
        const cached = await cache.match(req) || await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;

        try {
          const resp = await fetch(req);
          if (resp && resp.status === 200) {
            cache.put(req, resp.clone());
          }
          return resp;
        } catch {
          return new Response('', { status: 503, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  // 2. Fichiers locaux de l'app : Network-First avec fallback hors-ligne propre
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then(resp => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            caches.open(SHELL_CACHE).then(c => c.put(req, copy));
          }
          return resp;
        })
        .catch(async () => {
          const cached = await caches.match(req) || await caches.match(req, { ignoreSearch: true });
          if (cached) return cached;
          if (req.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('', { status: 503, statusText: 'Offline' });
        })
    );
    return;
  }

  // 3. Ressources CDN : Stale-While-Revalidate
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
