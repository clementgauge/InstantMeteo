// Service Worker for Instant Météo (PWA & Offline Resilience)
const CACHE_NAME = 'instant-meteo-v33';
const DB_NAME = 'instant-meteo-offline-db';
const DB_VERSION = 2;
const STORE_RAW_API = 'raw_api_responses';
const STORE_FORECASTS = 'weather_forecasts';
const MAX_RAW_API_AGE_MS = 2 * 60 * 60 * 1000;

const STATIC_ASSETS = [
  '/',
  '/catastrophes-direct',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-512.png',
  '/skymap',
  '/skymap.html',
  '/transports-3d.html',
  '/assets/three-car.min.js',
  '/assets/three-transit.min.js',
  '/data/france-departements.geojson'
];

/**
 * Gestionnaire d'ouverture IndexedDB natif dans le Service Worker
 */
function openOfflineDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) {
      return reject(new Error('IndexedDB non disponible dans ce Worker'));
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_RAW_API)) {
        const rawStore = db.createObjectStore(STORE_RAW_API, { keyPath: 'url' });
        rawStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_FORECASTS)) {
        const forecastStore = db.createObjectStore(STORE_FORECASTS, { keyPath: 'key' });
        forecastStore.createIndex('stationId', 'stationId', { unique: false });
        forecastStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains('cached_stations')) {
        const stationStore = db.createObjectStore('cached_stations', { keyPath: 'id' });
        stationStore.createIndex('lastAccessed', 'lastAccessed', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Sauvegarde une réponse API dans IndexedDB depuis le Service Worker
 */
async function saveApiResponseToIDB(url, payload) {
  try {
    const db = await openOfflineDB();
    const tx = db.transaction(STORE_RAW_API, 'readwrite');
    const store = tx.objectStore(STORE_RAW_API);
    store.put({
      url,
      timestamp: Date.now(),
      payload
    });
  } catch (err) {
    // Silencieux
  }
}

/**
 * Récupère une réponse API exacte et récente depuis IndexedDB lors d'une perte totale de connexion
 */
async function getApiResponseFromIDB(url) {
  try {
    const db = await openOfflineDB();
    const tx = db.transaction(STORE_RAW_API, 'readonly');
    const store = tx.objectStore(STORE_RAW_API);

    return new Promise((resolve) => {
      const req = store.get(url);
      req.onsuccess = () => {
        const entry = req.result;
        if (
          entry &&
          entry.payload &&
          typeof entry.timestamp === 'number' &&
          Date.now() - entry.timestamp < MAX_RAW_API_AGE_MS
        ) {
          return resolve(entry);
        }
        resolve(null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(STATIC_ASSETS).catch((err) => {
          console.warn('ServiceWorker static assets precache warning:', err);
        });
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        );
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // 0. EXCLUSION POUR FLUX TEMPS RÉEL (SSE/TRAFIC), OPEN-METEO DIRECT ET TUILES/APIS EXTERNES
  const isTrafficStream =
    url.pathname.startsWith('/api/traffic/') ||
    event.request.headers.get('accept')?.includes('text/event-stream');
  const isOpenMeteoDirect =
    url.hostname.includes('open-meteo.com') ||
    url.pathname.startsWith('/api/open-meteo');

  if (
    isTrafficStream ||
    isOpenMeteoDirect ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/assets/aistudio/') ||
    url.pathname.includes('tendances-14-jours') ||
    url.pathname.includes('transports-3d') ||
    url.pathname === '/transports' ||
    url.pathname === '/en/transports' ||
    url.pathname.includes('carte-catastrophes') ||
    url.pathname.startsWith('/api/world-altitudes') ||
    url.pathname.endsWith('.apk')
  ) {
    return;
  }

  // 1. Pour les navigations HTML (pages complètes) :
  // Réseau en priorité, puis fallback vers le shell de l'application (ou SkyMap) en cache
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(async () => {
        if (url.pathname.includes('skymap-embed')) {
          const cachedEmbed =
            (await caches.match('/skymap-embed')) ||
            (await caches.match('/skymap-embed.html')) ||
            (await caches.match(event.request));
          if (cachedEmbed) return cachedEmbed;
        }
        if (url.pathname.includes('skymap')) {
          const cachedSky =
            (await caches.match('/skymap')) ||
            (await caches.match('/skymap.html')) ||
            (await caches.match(event.request));
          if (cachedSky) return cachedSky;
        }
        if (url.pathname.includes('transports')) {
          const cachedTransports =
            (await caches.match('/transports-3d.html')) ||
            (await caches.match('/transports-3d')) ||
            (await caches.match(event.request));
          if (cachedTransports) return cachedTransports;
        }
        const matched = await caches.match(event.request);
        if (matched) return matched;
        if (!url.pathname.endsWith('.html')) {
          const cached = await caches.match('/');
          if (cached) return cached;
        }
        return new Response(
          '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Mode Hors-Ligne - Instant Météo</title></head><body style="font-family:sans-serif;background:#020617;color:white;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;"><h2>Connexion perdue — Les données en cache IndexedDB se chargent...</h2><script>location.reload()</script></body></html>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      })
    );
    return;
  }

  // 2. Requêtes API internes (/api/weather, /api/...) : réseau prioritaire, cache exact hors-ligne uniquement
  const isInternalApi =
    event.request.method === 'GET' &&
    (url.pathname.startsWith('/api/weather') || url.pathname.startsWith('/api/'));

  if (isInternalApi) {
    event.respondWith(
      fetch(event.request)
        .then(async (response) => {
          if (response && response.status === 200) {
            try {
              const clone = response.clone();
              const json = await clone.json();
              saveApiResponseToIDB(event.request.url, json);
            } catch (e) {
              // Ignore les flux non JSON
            }
          }
          return response;
        })
        .catch(async () => {
          const cachedEntry = await getApiResponseFromIDB(event.request.url);
          if (cachedEntry && cachedEntry.payload) {
            return new Response(JSON.stringify(cachedEntry.payload), {
              status: 200,
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'X-Instant-Meteo-Offline': 'true',
                'X-Offline-Storage': 'IndexedDB',
                'X-Offline-Saved-At': String(cachedEntry.timestamp || Date.now())
              }
            });
          }

          return new Response(
            JSON.stringify({
              error: 'Offline - Aucune donnée disponible en cache local',
              isOffline: true
            }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json; charset=utf-8' }
            }
          );
        })
    );
    return;
  }

  // 3. Ne pas mettre en cache le sitemap dynamique ni robots.txt
  if (url.pathname.includes('sitemap.xml') || url.pathname.includes('robots.txt')) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
    return;
  }

  // 4. Stratégie Réseau avec repli Cache pour les ressources statiques de l'application (JS, CSS, images)
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return response;
      })
      .catch(async () => {
        const cachedResponse = await caches.match(event.request);
        if (cachedResponse) return cachedResponse;
        if (event.request.headers.get('accept')?.includes('text/html')) {
          const fallbackDoc = await caches.match('/');
          if (fallbackDoc) return fallbackDoc;
        }
        return Response.error();
      })
  );
});
