/* ==========================================================================
   sw.js — Versioned Service Worker for 港名誌 HKLocName
   IMPORTANT (iphone-app-pwa.md Rule #3): Increment CACHE_NAME on every update!
   ========================================================================== */

const CACHE_NAME = 'hklocname-v7';
const TILE_CACHE_NAME = 'hklocname-tiles-v1';
const MAX_TILE_ENTRIES = 360;

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './vendor/leaflet/leaflet.css',
  './vendor/leaflet/leaflet.js',
  './styles/tokens.css',
  './styles/layout.css',
  './styles/components.css',
  './js/app.js',
  './js/db.js',
  './js/dossier.js',
  './js/field-log.js',
  './js/geo-utils.js',
  './js/index-view.js',
  './js/map.js',
  './js/overpass.js',
  './js/packs.js',
  './js/photo-utils.js',
  './data/places.json',
  './data/landsd_gazetteer.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== TILE_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

async function trimTileCache() {
  const cache = await caches.open(TILE_CACHE_NAME);
  const keys = await cache.keys();
  if (keys.length > MAX_TILE_ENTRIES) {
    const excess = keys.length - MAX_TILE_ENTRIES;
    await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
  }
}

function isMapTileUrl(url) {
  return (
    url.hostname === 'mapapi.hkmapservice.gov.hk' ||
    (url.hostname === 'portal.csdi.gov.hk' &&
      (url.pathname.includes('/MapServer/export') || url.pathname.includes('/MapServer/WMSServer'))) ||
    url.hostname.endsWith('tile.openstreetmap.org')
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Map tiles: Cache-first with background refresh & LRU cap
  if (isMapTileUrl(url)) {
    event.respondWith(
      caches.open(TILE_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const resp = await fetch(req);
          if (resp.ok || resp.type === 'opaque') {
            cache.put(req, resp.clone());
            trimTileCache();
          }
          return resp;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline tile unavailable' });
        }
      })
    );
    return;
  }

  // Same-origin data & HTML: Network-first falling back to cache
  if (url.origin === self.location.origin) {
    if (
      req.mode === 'navigate' ||
      url.pathname.endsWith('/data/places.json') ||
      url.pathname.endsWith('/data/landsd_gazetteer.json') ||
      url.pathname.includes('/data/packs/')
    ) {
      event.respondWith(
        fetch(req)
          .then((resp) => {
            if (resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return resp;
          })
          .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
      );
      return;
    }

    // Same-origin static assets: Cache-first, update in background
    event.respondWith(
      caches.match(req).then((cached) => {
        const netPromise = fetch(req)
          .then((resp) => {
            if (resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return resp;
          })
          .catch(() => cached);
        return cached || netPromise;
      })
    );
  }
});
