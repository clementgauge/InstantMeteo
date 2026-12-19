// Service Worker for Instant Météo (PWA & Offline Resilience)
const CACHE_NAME = 'instant-meteo-v40';
const DB_NAME = 'instant-meteo-offline-db';
const DB_VERSION = 2;
const STORE_RAW_API = 'raw_api_responses';
const STORE_FORECASTS = 'weather_forecasts';
const MAX_RAW_API_AGE_MS = 2 * 60 * 60 * 1000;

const STATIC_ASSETS = [
  '/',
  '/offline.html',
  '/catastrophes-direct',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-192-maskable.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/skymap',
  '/skymap.html',
  '/transports-3d.html',
  '/assets/three-car.min.js',
  '/assets/three-transit.min.js',
  '/assets/models-config.js',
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

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'CLEAR_CACHES_AND_SKIP_WAITING') {
    event.waitUntil(
      caches
        .keys()
        .then((cacheNames) => Promise.all(cacheNames.map((name) => caches.delete(name))))
        .then(() => self.skipWaiting())
    );
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  const FALLBACK_OFFLINE_HTML =
    '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hors ligne — Instant Météo</title>' +
    '<style>body{margin:0;min-height:100vh;font-family:sans-serif;background:#020617;color:#f8fafc;display:flex;align-items:center;justify-content:center;padding:20px}' +
    '.box{max-width:420px;background:#0f172a;border:1px solid rgba(56,189,248,.3);border-radius:20px;padding:28px 22px;text-align:center}' +
    'h1{margin:0 0 10px;font-size:21px}p{margin:0 0 20px;color:#cbd5e1;font-size:14px;line-height:1.5}' +
    'button,a{display:inline-block;padding:11px 18px;border-radius:12px;font-weight:700;font-size:14px;text-decoration:none;border:none;cursor:pointer;margin:4px}' +
    'button{background:#0284c7;color:#fff}a{background:#1e293b;color:#e2e8f0}</style></head>' +
    '<body><div class="box"><h1>Vous êtes hors ligne</h1><p>Connexion Internet indisponible pour le moment. Vérifiez votre réseau puis réessayez.</p>' +
    '<button onclick="location.reload()">Réessayer</button><a href="/">Accueil en cache</a></div>' +
    '<script>window.addEventListener("online",function(){location.reload();});</script></body></html>';

  // 0. Navigations HTML : réseau en priorité, puis cache ou écran hors ligne propre
  if (event.request.mode === 'navigate') {
    if (url.origin !== self.location.origin || url.pathname.endsWith('.apk')) return;
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(async () => {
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
        if (
          !url.pathname.endsWith('.html') &&
          !url.pathname.includes('tendances-14-jours') &&
          !url.pathname.includes('carte-catastrophes')
        ) {
          const cached = await caches.match('/');
          if (cached) return cached;
        }
        const offlinePage = await caches.match('/offline.html');
        if (offlinePage) return offlinePage;
        return new Response(FALLBACK_OFFLINE_HTML, {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      })
    );
    return;
  }

  // 1. EXCLUSION POUR FLUX TEMPS RÉEL (SSE/TRAFIC), OPEN-METEO DIRECT ET TUILES/APIS EXTERNES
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

  // 3. Ne pas mettre en cache les sitemaps dynamiques ni robots.txt
  if (/^\/sitemap.*\.xml$/i.test(url.pathname) || url.pathname.includes('robots.txt')) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
    return;
  }

  // 3b. Ne jamais servir version.json depuis le cache HTTP WebView/navigateur
  if (url.pathname.endsWith('/version.json') || url.pathname === '/api/version') {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }

  // 3c. Ne jamais intercepter ni mettre en cache les modules Vite de dev (évite les doublons React)
  if (
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/__vite')
  ) {
    return;
  }

  // 4. Stratégie Réseau avec repli Cache pour les ressources statiques de l'application (JS, CSS, images)
  const isUnversionedDoc =
    url.pathname.endsWith('.html') ||
    url.pathname === '/skymap' ||
    url.pathname === '/transports-3d';
  event.respondWith(
    fetch(event.request, isUnversionedDoc ? { cache: 'no-store' } : undefined)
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
