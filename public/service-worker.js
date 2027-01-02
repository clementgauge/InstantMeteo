// Service Worker for Instant Météo (PWA — réseau en priorité, aucune donnée ancienne présentée comme en direct)
const CACHE_NAME = 'instant-meteo-v45';

const STATIC_ASSETS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/manifest.json',
  '/favicon.svg',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-192-maskable.png',
  '/icon-512.png',
  '/icon-512-maskable.png',
  '/apple-touch-icon.png'
];

const FALLBACK_OFFLINE_HTML =
  '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<meta name="theme-color" content="#020617"><link rel="manifest" href="/manifest.webmanifest">' +
  '<title>Hors ligne — Instant Météo</title>' +
  '<style>body{margin:0;min-height:100vh;font-family:sans-serif;background:#020617;color:#f8fafc;display:flex;align-items:center;justify-content:center;padding:20px}' +
  '.box{max-width:430px;background:#0f172a;border:1px solid rgba(56,189,248,.35);border-radius:20px;padding:28px 22px;text-align:center}' +
  'h1{margin:0 0 10px;font-size:21px}p{margin:0 0 20px;color:#cbd5e1;font-size:14px;line-height:1.55}' +
  'button{display:inline-block;padding:12px 20px;border-radius:12px;font-weight:700;font-size:14px;border:none;cursor:pointer;background:#0284c7;color:#fff}</style></head>' +
  '<body><div class="box"><h1>Vous êtes hors ligne</h1>' +
  '<p>Connexion Internet indisponible. Les données météo en direct, le radar des précipitations et les vigilances nécessitent un accès réseau : aucune donnée ancienne n’est présentée comme étant en direct.</p>' +
  '<button onclick="location.reload()">Réessayer</button></div>' +
  '<script>window.addEventListener("online",function(){location.reload();});</script></body></html>';

function createOfflineApiResponse() {
  return new Response(
    JSON.stringify({
      isOffline: true,
      error:
        'Hors ligne : les données météo, le radar et les vigilances en direct sont indisponibles sans connexion Internet.'
    }),
    {
      status: 503,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Instant-Meteo-Offline': 'true'
      }
    }
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(STATIC_ASSETS.map((asset) => cache.add(asset)))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => {
        if ('indexedDB' in self) {
          try {
            indexedDB.deleteDatabase('instant-meteo-offline-db');
          } catch (_) {
            // ignore
          }
        }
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

function isLiveDataRequest(url, request) {
  const path = url.pathname.toLowerCase();
  const host = url.hostname.toLowerCase();

  if (
    path.startsWith('/api/') ||
    path.includes('/radar') && url.origin !== self.location.origin ||
    path.includes('/vigilance') && url.origin !== self.location.origin ||
    request.headers.get('accept')?.includes('text/event-stream')
  ) {
    return true;
  }

  return (
    host.includes('open-meteo.com') ||
    host.includes('rainviewer.com') ||
    host.includes('meteofrance') ||
    host.includes('vigicrues') ||
    host.includes('eumetview') ||
    host.includes('weather') && host !== self.location.hostname
  );
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const lowerPath = url.pathname.toLowerCase();

  // Ne jamais intercepter ni mettre en cache les binaires Android (.apk / .aab) ni les modules Vite dev
  if (
    lowerPath.endsWith('.apk') ||
    lowerPath.endsWith('.aab') ||
    lowerPath.startsWith('/node_modules/') ||
    lowerPath.startsWith('/src/') ||
    lowerPath.startsWith('/@') ||
    lowerPath.startsWith('/__vite')
  ) {
    return;
  }

  // 1. Données météo, radar, vigilances et APIs : toujours réseau uniquement (jamais d'anciennes données servies comme en direct)
  if (isLiveDataRequest(url, event.request)) {
    // Pour les flux temps réel SSE externes/trafic ou cross-origin, ne pas bloquer le navigateur sauf erreur réseau API interne
    if (
      url.pathname.startsWith('/api/traffic/') ||
      event.request.headers.get('accept')?.includes('text/event-stream')
    ) {
      return;
    }

    if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
      event.respondWith(
        fetch(event.request, { cache: 'no-store' }).catch(() => createOfflineApiResponse())
      );
      return;
    }

    // Requêtes météo / radar / vigilances externes : laisser passer directement sur le réseau (pas de cache)
    event.respondWith(
      fetch(event.request, { cache: 'no-store' }).catch(() => createOfflineApiResponse())
    );
    return;
  }

  // 2. Ignorer les autres requêtes cross-origin (fonts, CDN, tuiles de fond de carte, etc.)
  if (url.origin !== self.location.origin) {
    return;
  }

  // 3. version.json / sitemaps / robots.txt : réseau uniquement
  if (
    lowerPath.endsWith('/version.json') ||
    /^\/sitemap.*\.xml$/i.test(url.pathname) ||
    lowerPath.includes('robots.txt')
  ) {
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }

  // 4. Navigations HTML : toujours réseau en priorité ; hors ligne -> écran hors ligne explicite (jamais une vieille page météo)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' }).catch(async () => {
        const offlinePage = await caches.match('/offline.html');
        if (offlinePage) return offlinePage;
        return new Response(FALLBACK_OFFLINE_HTML, {
          status: 503,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store'
          }
        });
      })
    );
    return;
  }

  // 5. Ressources statiques de l'interface (icônes, manifeste, JS/CSS de shell) : réseau en priorité puis cache
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (
          response &&
          response.status === 200 &&
          response.type === 'basic' &&
          !lowerPath.startsWith('/assets/aistudio/') &&
          !lowerPath.endsWith('.html')
        ) {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache).catch(() => {});
          });
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        return Response.error();
      })
  );
});
