/**
 * API Cloudflare Worker avec Base de Données Cloudflare D1 & Support Assets Frontend
 * Pour Instant Météo : Rend le site 100% identique (design, formulaires, cartes OpenStreetMap, Tailwind)
 * sur https://instantmeteo.instantmeteofr.workers.dev/ et https://instantmeteo-fr.ai.studio/
 */

import {
  applyPageSeoToHtml,
  applyNotFoundSeoToHtml,
  generateRobotsTxt,
  generateSitemapIndexXml,
  generatePagesSitemapXml,
  generateDepartmentSitemapXml,
  getAliasRedirectTarget,
  isValidSeoPath,
  stripLocalePrefix,
  localizeSkyMapHtml,
  localizeTransportsHtml,
  UNIFIED_ROBOTS_DIRECTIVE,
} from '../../src/seo/pagesSeoData';
import { handleTransitRoutes } from './transit';
import { handleMountainRoutes } from './mountain';

export interface Env {
  DB: D1Database;
  ASSETS?: {
    fetch: (request: Request | string) => Promise<Response>;
  };
  ADMIN_TOKEN?: string;
  SESSION_SECRET?: string;
  PRIM_API_KEY?: string;
  AI_STUDIO_ORIGIN?: string;
  OPEN_METEO_API_KEY?: string;
  WINDY_API_KEY?: string;
  METEOFRANCE_TOKEN?: string;
  METEOFRANCE_CLIENT_ID?: string;
  METEOFRANCE_CLIENT_SECRET?: string;
  TERRAIN_BASE_URL?: string;
}

const ALLOWED_BADGE_IDS = new Set([
  'sun', 'rain', 'storm', 'snow', 'frost', 'fog', 'gale', 'heat', 'altitude', 'night_stars',
]);

let ephemeralWorkerSecret: string | null = null;
function getWorkerSigningSecret(env: Env): string {
  const configured = (env.SESSION_SECRET || env.ADMIN_TOKEN || '').trim();
  if (configured) return configured;
  if (!ephemeralWorkerSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    ephemeralWorkerSecret = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return ephemeralWorkerSecret;
}

function isAllowedCorsOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (
    origin === 'http://localhost:3000' ||
    origin === 'http://127.0.0.1:3000' ||
    origin === 'https://instantmeteo-fr.ai.studio' ||
    origin === 'https://instantmeteo.instantmeteofr.workers.dev'
  ) {
    return true;
  }
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname.endsWith('.run.app') ||
      parsed.hostname.endsWith('.ai.studio') ||
      parsed.hostname.endsWith('.workers.dev')
    );
  } catch {
    return false;
  }
}

function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Player-Token, Accept, X-Requested-With, x-prim-apikey',
  };
  if (origin && isAllowedCorsOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  }
  return headers;
}

function jsonResponse(request: Request, data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...buildCorsHeaders(request),
      'Content-Type': 'application/json; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function safeReadJson(request: Request): Promise<{ ok: true; data: any } | { ok: false }> {
  try {
    const text = await request.text();
    if (!text || !text.trim()) {
      return { ok: true, data: {} };
    }
    const parsed = JSON.parse(text);
    if (parsed !== null && typeof parsed !== 'object') {
      return { ok: false };
    }
    return { ok: true, data: parsed };
  } catch {
    return { ok: false };
  }
}

// Per-isolate sliding-window rate limiter
const workerApiCounts = new Map<string, { count: number; resetTime: number }>();
const workerStrictCounts = new Map<string, { count: number; resetTime: number }>();

function checkWorkerRateLimit(request: Request, path: string): boolean {
  if (
    request.method === 'GET' &&
    (path.startsWith('/api/mountain/terrain/') || path.startsWith('/api/mountain/gibs/'))
  ) {
    return true;
  }
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();

  const general = workerApiCounts.get(ip);
  if (!general || now > general.resetTime) {
    workerApiCounts.set(ip, { count: 1, resetTime: now + 60_000 });
  } else {
    general.count += 1;
    if (general.count > 180) return false;
  }

  const isStrict =
    path === '/api/admin/login' ||
    path.startsWith('/api/admin/') ||
    path.startsWith('/api/player/') ||
    (request.method !== 'GET' && path.startsWith('/api/reports')) ||
    (request.method !== 'GET' && path === '/api/mountain/lift-waits');
  if (isStrict && request.method !== 'OPTIONS') {
    const strict = workerStrictCounts.get(ip);
    if (!strict || now > strict.resetTime) {
      workerStrictCounts.set(ip, { count: 1, resetTime: now + 60_000 });
    } else {
      strict.count += 1;
      if (strict.count > 30) return false;
    }
  }

  if (workerApiCounts.size > 5000) workerApiCounts.clear();
  if (workerStrictCounts.size > 5000) workerStrictCounts.clear();
  return true;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

interface SignedWorkerTokenPayload {
  role: 'admin' | 'player';
  sub: string;
  pseudo?: string;
  exp: number;
}

async function signWorkerToken(payload: SignedWorkerTokenPayload, env: Env): Promise<string> {
  const enc = new TextEncoder();
  const encodedPayload = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(getWorkerSigningSecret(env)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(encodedPayload));
  const sig = toBase64Url(new Uint8Array(sigBuf));
  return `${encodedPayload}.${sig}`;
}

async function verifyWorkerToken(token: string, env: Env): Promise<SignedWorkerTokenPayload | null> {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;
  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(getWorkerSigningSecret(env)),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const expectedSigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(encodedPayload));
    const expectedSig = toBase64Url(new Uint8Array(expectedSigBuf));
    if (!(await timingSafeEqualStrings(sig, expectedSig))) return null;

    const payloadBytes = fromBase64Url(encodedPayload);
    if (!payloadBytes) return null;
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as SignedWorkerTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(request: Request): string {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

async function isVerifiedWorkerAdmin(request: Request, env: Env): Promise<boolean> {
  const token = extractBearerToken(request);
  if (!token) return false;
  const configured = (env.ADMIN_TOKEN || '').trim();
  if (configured && (await timingSafeEqualStrings(token, configured))) {
    return true;
  }
  const signed = await verifyWorkerToken(token, env);
  return Boolean(signed && signed.role === 'admin');
}

async function getVerifiedWorkerPlayerToken(request: Request, env: Env): Promise<SignedWorkerTokenPayload | null> {
  const raw = request.headers.get('X-Player-Token') || '';
  const parsed = await verifyWorkerToken(raw.trim(), env);
  if (!parsed || parsed.role !== 'player') return null;
  return parsed;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      const origin = request.headers.get('Origin');
      if (origin && !isAllowedCorsOrigin(origin)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Redirections permanentes 301 (slash final, ?hl=en -> /en/..., tous les alias thématiques et villes)
    if (request.method === 'GET' || request.method === 'HEAD') {
      const redirectTarget = getAliasRedirectTarget(path, url.search);
      if (redirectTarget) {
        return Response.redirect(`${url.origin}${redirectTarget}`, 301);
      }
    }

    // 2. Digital Asset Links (TWA Android) en application/json garanti
    if (path === '/.well-known/assetlinks.json' && (request.method === 'GET' || request.method === 'HEAD')) {
      const defaultAssetLinks = JSON.stringify(
        [
          {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
              namespace: 'android_app',
              package_name: 'com.climafrance.precision',
              sha256_cert_fingerprints: [
                '81:7F:0D:A7:85:F3:2C:5D:DC:1C:80:B6:44:22:5E:32:53:7F:B4:BD:9A:21:8F:78:36:9D:20:56:A6:D2:4F:12',
              ],
            },
          },
        ],
        null,
        2
      );
      let bodyText = defaultAssetLinks;
      if (env.ASSETS) {
        try {
          const assetRes = await env.ASSETS.fetch(
            new Request(new URL('/.well-known/assetlinks.json', request.url).toString(), { method: 'GET' })
          );
          const ct = (assetRes.headers.get('content-type') || '').toLowerCase();
          if (assetRes.status === 200 && !ct.includes('text/html')) {
            const candidate = await assetRes.text();
            JSON.parse(candidate);
            bodyText = candidate;
          }
        } catch (_) {}
      }
      return new Response(request.method === 'HEAD' ? null : bodyText, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    // 2b. Manifeste PWA / TWA
    if ((path === '/manifest.webmanifest' || path === '/manifest.json') && (request.method === 'GET' || request.method === 'HEAD') && env.ASSETS) {
      try {
        const mRes = await env.ASSETS.fetch(
          new Request(new URL('/manifest.webmanifest', request.url).toString(), { method: 'GET' })
        );
        const ct = (mRes.headers.get('content-type') || '').toLowerCase();
        if (mRes.status === 200 && !ct.includes('text/html')) {
          return new Response(request.method === 'HEAD' ? null : mRes.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/manifest+json; charset=utf-8',
              'Cache-Control': 'public, max-age=0, must-revalidate',
              'X-Content-Type-Options': 'nosniff',
            },
          });
        }
      } catch (_) {}
    }

    // 2c. APK Android : servir le binaire si présent dans ASSETS, sinon 404 clair avec lien PWA (jamais de redirect externe ni de HTML 200)
    if (
      (path === '/Instant-Meteo.apk' || path === '/Instant-Meteo-France.apk' || path === '/ClimaFrance-Precision.apk') &&
      (request.method === 'GET' || request.method === 'HEAD')
    ) {
      if (env.ASSETS) {
        try {
          const apkRes = await env.ASSETS.fetch(request);
          const ct = (apkRes.headers.get('content-type') || '').toLowerCase();
          if (apkRes.status === 200 && !ct.includes('text/html')) {
            return new Response(request.method === 'HEAD' ? null : apkRes.body, {
              status: 200,
              headers: {
                'Content-Type': 'application/vnd.android.package-archive',
                'Content-Disposition': 'attachment; filename="Instant-Meteo.apk"',
                'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
                'X-Robots-Tag': 'noindex, nofollow',
              },
            });
          }
        } catch (_) {}
      }
      const html404 = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><meta name="robots" content="noindex, nofollow"/><title>APK indisponible — Installer l'application Instant Météo (PWA)</title><style>body{margin:0;min-height:100vh;font-family:sans-serif;background:#020617;color:#f8fafc;display:flex;align-items:center;justify-content:center;padding:20px}.card{max-width:460px;background:#0f172a;border:1px solid rgba(56,189,248,.3);border-radius:20px;padding:28px 24px;text-align:center}h1{margin:0 0 10px;font-size:20px}p{margin:0 0 20px;font-size:14px;line-height:1.55;color:#cbd5e1}a.btn{display:inline-block;padding:12px 20px;border-radius:12px;background:#0284c7;color:#fff;font-weight:700;text-decoration:none;font-size:14px}</style></head><body><main class="card"><h1>Fichier APK introuvable (404)</h1><p>Le paquet Android <strong>Instant-Meteo.apk</strong> est en cours de régénération. Installez Instant Météo directement en application PWA officielle depuis l'accueil.</p><a class="btn" href="/?install=pwa">Installer l'application PWA</a></main></body></html>`;
      return new Response(request.method === 'HEAD' ? null : html404, {
        status: 404,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Robots-Tag': 'noindex, nofollow',
          'Cache-Control': 'no-store',
        },
      });
    }

    // 2d. Robots.txt unifié
    if (path === '/robots.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
      return new Response(request.method === 'HEAD' ? null : generateRobotsTxt(), {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
        },
      });
    }

    // 3. Sitemaps XML (Index + Pages + Départements)
    if ((request.method === 'GET' || request.method === 'HEAD') && /^\/sitemap.*\.xml$/i.test(path)) {
      let xmlContent: string | null = null;
      if (path === '/sitemap.xml') {
        xmlContent = generateSitemapIndexXml();
      } else if (path === '/sitemap-pages.xml') {
        xmlContent = generatePagesSitemapXml();
      } else {
        const deptMatch = path.match(/^\/sitemap-dept-([a-z0-9]+)\.xml$/i);
        if (deptMatch) {
          xmlContent = generateDepartmentSitemapXml(deptMatch[1]);
        }
      }

      if (!xmlContent) {
        return new Response('Sitemap not found', {
          status: 404,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'X-Robots-Tag': 'noindex, nofollow',
          },
        });
      }

      return new Response(request.method === 'HEAD' ? null : xmlContent, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    // 4. SkyMap 3D : servi UNIQUEMENT sur /skymap et /en/skymap (skymap-embed.html est géré en noindex ci-dessous)
    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      env.ASSETS &&
      (path === '/skymap' || path === '/en/skymap')
    ) {
      const locale = path === '/en/skymap' ? 'en' : 'fr';
      for (const assetPath of ['/skymap.html', '/skymap']) {
        try {
          const res = await env.ASSETS.fetch(
            new Request(new URL(assetPath, request.url).toString(), { method: 'GET' })
          );
          const html =
            res.status === 200 && (res.headers.get('content-type') || '').includes('text/html')
              ? await res.text()
              : null;
          if (html && (html.includes('maplibre-gl') || html.includes('maplibregl')) && !html.includes('SEO_ROOT_START')) {
            const localizedHtml = localizeSkyMapHtml(html, locale);
            return new Response(request.method === 'HEAD' ? null : localizedHtml, {
              status: 200,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'public, max-age=0, must-revalidate',
                'X-Robots-Tag': UNIFIED_ROBOTS_DIRECTIVE,
                'X-Content-Type-Options': 'nosniff',
              },
            });
          }
        } catch (_) {}
      }
    }

    // 4b. Transports 3D : routes canoniques indexables /transports-3d et /en/transports-3d
    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      env.ASSETS &&
      (path === '/transports-3d' || path === '/en/transports-3d')
    ) {
      const locale = path === '/en/transports-3d' ? 'en' : 'fr';
      for (const assetPath of ['/transports-3d.html', '/transports-3d']) {
        try {
          let res = await env.ASSETS.fetch(
            new Request(new URL(assetPath, request.url).toString(), { method: 'GET' })
          );
          if (res.status >= 300 && res.status < 400) {
            const location = res.headers.get('location');
            if (location) {
              const redirectUrl = new URL(location, request.url);
              if (redirectUrl.origin === url.origin) {
                res = await env.ASSETS.fetch(new Request(redirectUrl.toString(), { method: 'GET' }));
              }
            }
          }
          const html =
            res.status === 200 && (res.headers.get('content-type') || '').includes('text/html')
              ? await res.text()
              : null;
          if (html && html.includes('TRANSPORTS_SEO_START') && !html.includes('SEO_ROOT_START')) {
            const localizedHtml = localizeTransportsHtml(html, locale);
            return new Response(request.method === 'HEAD' ? null : localizedHtml, {
              status: 200,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'public, max-age=0, must-revalidate',
                'X-Robots-Tag': UNIFIED_ROBOTS_DIRECTIVE,
                'X-Content-Type-Options': 'nosniff',
              },
            });
          }
        } catch (_) {}
      }
    }

    if ((path.startsWith('/api/') || path === '/health') && !checkWorkerRateLimit(request, path)) {
      return jsonResponse(request, { error: 'Limite de requêtes atteinte, veuillez patienter.' }, 429);
    }

    try {
      // =========================================================================
      // 0. SERVICE DU FRONTEND REACT AVEC INJECTION SEO COMPLÈTE OU 404 RÉEL
      // =========================================================================
      if (!path.startsWith('/api/') && path !== '/health') {
        const cleanStandalonePath = path.toLowerCase();
        const isStandaloneHtml =
          cleanStandalonePath === '/transports-3d.html' ||
          cleanStandalonePath === '/transports' ||
          cleanStandalonePath === '/en/transports-3d.html' ||
          cleanStandalonePath === '/en/transports' ||
          cleanStandalonePath === '/tendances-14-jours.html' ||
          cleanStandalonePath === '/tendances-14-jours' ||
          cleanStandalonePath === '/carte-catastrophes' ||
          cleanStandalonePath === '/carte-catastrophes.html';

        const isStaticAsset =
          isStandaloneHtml ||
          path.startsWith('/assets/') ||
          path === '/skymap-embed.html' ||
          path === '/version.json' ||
          (path.includes('.') && !path.endsWith('.html')) ||
          (path.startsWith('/google') && path.endsWith('.html'));

        if ((request.method === 'GET' || request.method === 'HEAD') && isStaticAsset && env.ASSETS) {
          try {
            const mappedAssetPath =
              (cleanStandalonePath === '/transports-3d' || cleanStandalonePath === '/transports' ||
               cleanStandalonePath === '/en/transports-3d' || cleanStandalonePath === '/en/transports' ||
               cleanStandalonePath === '/en/transports-3d.html')
                ? '/transports-3d.html'
                : cleanStandalonePath === '/tendances-14-jours'
                  ? '/tendances-14-jours.html'
                  : null;
            const assetRequest = mappedAssetPath
              ? new Request(new URL(mappedAssetPath + url.search, request.url).toString(), {
                  method: request.method === 'HEAD' ? 'HEAD' : 'GET',
                  headers: request.headers,
                })
              : request;
            let assetRes = await env.ASSETS.fetch(assetRequest);
            if (assetRes.status >= 300 && assetRes.status < 400) {
              const location = assetRes.headers.get('location');
              if (location) {
                const redirectUrl = new URL(location, request.url);
                if (redirectUrl.origin === url.origin) {
                  assetRes = await env.ASSETS.fetch(
                    new Request(redirectUrl.toString(), {
                      method: request.method === 'HEAD' ? 'HEAD' : 'GET',
                      headers: request.headers,
                    })
                  );
                }
              }
            }
            if (assetRes.status !== 404) {
              const headers = new Headers(assetRes.headers);
              if (
                isStandaloneHtml ||
                path === '/skymap-embed.html' ||
                path === '/version.json' ||
                path.startsWith('/assets/aistudio/')
              ) {
                headers.set('X-Robots-Tag', 'noindex, nofollow');
              }
              if (path.startsWith('/assets/models/')) {
                headers.set('Access-Control-Allow-Origin', '*');
                headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
              }
              return new Response(request.method === 'HEAD' ? null : assetRes.body, {
                status: assetRes.status,
                headers,
              });
            }
          } catch (assetErr) {
            console.warn('Erreur résolution ASSETS:', assetErr);
          }
        }

        // Pages HTML : vérification stricte de validité (200 si canonique, 404 réel sinon)
        if ((request.method === 'GET' || request.method === 'HEAD') && env.ASSETS) {
          try {
            let baseRes: Response | null = null;
            for (const fallbackPath of ['/_spa_template.html', '/direct', '/']) {
              try {
                const spaRequest = new Request(new URL(fallbackPath, request.url).toString(), request);
                const spaRes = await env.ASSETS.fetch(spaRequest);
                if (spaRes.status !== 404 && spaRes.headers.get('content-type')?.includes('text/html')) {
                  baseRes = spaRes;
                  break;
                }
              } catch (_) {}
            }

            if (baseRes) {
              const rawHtml = await baseRes.text();
              const { locale } = stripLocalePrefix(path);

              if (!isValidSeoPath(path)) {
                const notFoundHtml = applyNotFoundSeoToHtml(rawHtml, path, locale);
                return new Response(request.method === 'HEAD' ? null : notFoundHtml, {
                  status: 404,
                  headers: {
                    'Content-Type': 'text/html; charset=utf-8',
                    'Cache-Control': 'no-store, no-cache, must-revalidate',
                    'X-Robots-Tag': 'noindex, nofollow',
                    'X-Content-Type-Options': 'nosniff',
                  },
                });
              }

              const ua = request.headers.get('User-Agent') || '';
              const isApk =
                /InstantMeteoFranceNativeAndroid/i.test(ua) ||
                url.searchParams.get('apk') === '1' ||
                url.searchParams.get('source') === 'apk';
              const transformedHtml = applyPageSeoToHtml(rawHtml, path, locale, {
                queryParams: url.searchParams,
                hideStaticSeoContent: isApk,
              });
              return new Response(request.method === 'HEAD' ? null : transformedHtml, {
                status: 200,
                headers: {
                  'Content-Type': 'text/html; charset=utf-8',
                  'Cache-Control': isApk ? 'no-store' : 'public, max-age=0, s-maxage=0, must-revalidate',
                  'CDN-Cache-Control': 'no-store',
                  'Vary': 'User-Agent',
                  'X-Robots-Tag': UNIFIED_ROBOTS_DIRECTIVE,
                  'X-Content-Type-Options': 'nosniff',
                  'Referrer-Policy': 'strict-origin-when-cross-origin',
                },
              });
            }
          } catch (renderErr) {
            console.error('Erreur transformation HTML SEO Worker:', renderErr);
          }
        }
      }

      // =========================================================================
      // 1. HEALTH CHECK & AUTHENTIFICATION ADMIN
      // =========================================================================
      if (path === '/api/health' || path === '/health') {
        const check = await env.DB.prepare('SELECT 1 as alive').first();
        return jsonResponse(request, {
          status: 'ok',
          database: 'Cloudflare D1 connecté',
          alive: check?.alive === 1,
          timestamp: new Date().toISOString(),
        });
      }

      // =========================================================================
      // 1b. TÉLÉMÉTRIE & FRÉQUENTATION TEMPS RÉEL (/api/stats/* — D1)
      // =========================================================================
      if (path.startsWith('/api/stats/')) {
        await env.DB.batch([
          env.DB.prepare(
            `CREATE TABLE IF NOT EXISTS site_live_sessions (
              session_id TEXT PRIMARY KEY,
              device_type TEXT NOT NULL DEFAULT 'desktop',
              first_seen INTEGER NOT NULL,
              last_seen INTEGER NOT NULL
            )`
          ),
          env.DB.prepare(
            `CREATE TABLE IF NOT EXISTS site_visits (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              session_id TEXT NOT NULL,
              device_type TEXT NOT NULL DEFAULT 'desktop',
              created_at INTEGER NOT NULL
            )`
          ),
        ]);

        const buildStatsPayload = async (now: number) => {
          const cutoffActive = now - 35_000;
          const cutoff24h = now - 24 * 3600 * 1000;
          const cutoff7d = now - 7 * 24 * 3600 * 1000;
          const cutoff30d = now - 30 * 24 * 3600 * 1000;

          // Best-effort cleanup of stale active sessions (> 35 s)
          await env.DB.prepare('DELETE FROM site_live_sessions WHERE last_seen < ?1')
            .bind(cutoffActive)
            .run()
            .catch(() => {});

          const [onlineRow, v24Row, v7Row, v30Row, totalRow, devRes] = await Promise.all([
            env.DB.prepare('SELECT COUNT(*) as c FROM site_live_sessions WHERE last_seen >= ?1').bind(cutoffActive).first(),
            env.DB.prepare('SELECT COUNT(*) as c FROM site_visits WHERE created_at >= ?1').bind(cutoff24h).first(),
            env.DB.prepare('SELECT COUNT(*) as c FROM site_visits WHERE created_at >= ?1').bind(cutoff7d).first(),
            env.DB.prepare('SELECT COUNT(*) as c FROM site_visits WHERE created_at >= ?1').bind(cutoff30d).first(),
            env.DB.prepare('SELECT COUNT(*) as c FROM site_visits').first(),
            env.DB.prepare(
              'SELECT device_type, COUNT(*) as c FROM site_visits WHERE created_at >= ?1 GROUP BY device_type'
            ).bind(cutoff30d).all(),
          ]);

          let mobileCount = 0;
          let desktopCount = 0;
          let tabletCount = 0;
          for (const row of (devRes?.results || []) as any[]) {
            const dt = String(row?.device_type || '').toLowerCase();
            const cnt = Number(row?.c || 0);
            if (dt === 'mobile') mobileCount += cnt;
            else if (dt === 'tablet') tabletCount += cnt;
            else desktopCount += cnt;
          }
          const devTotal = mobileCount + desktopCount + tabletCount;
          const pctMobile = devTotal > 0 ? Math.round((mobileCount / devTotal) * 100) : 0;
          const pctDesktop = devTotal > 0 ? Math.round((desktopCount / devTotal) * 100) : 0;
          const pctTablet = devTotal > 0 ? Math.max(0, 100 - pctMobile - pctDesktop) : 0;

          const onlineUsers = Math.max(1, Number((onlineRow as any)?.c || 0));
          const visits24h = Math.max(1, Number((v24Row as any)?.c || 0));
          const visits7d = Math.max(visits24h, Number((v7Row as any)?.c || 0));
          const visits30d = Math.max(visits7d, Number((v30Row as any)?.c || 0));
          const totalVisits = Math.max(visits30d, Number((totalRow as any)?.c || 0));

          return {
            success: true,
            onlineUsers,
            visits24h,
            visits7d,
            visits30d,
            totalVisits,
            apiLatencyMs: 25,
            uptimeSeconds: 0,
            devices: {
              mobile: devTotal > 0 ? pctMobile : 65,
              desktop: devTotal > 0 ? pctDesktop : 30,
              tablet: devTotal > 0 ? pctTablet : 5,
            },
            online: true,
            telemetryLabel: 'Télémétrie temps réel Cloudflare Workers & D1',
            timestamp: now,
          };
        };

        if (path === '/api/stats/heartbeat' && request.method === 'POST') {
          const parsed = await safeReadJson(request);
          const body = parsed.ok ? (parsed.data || {}) : {};
          const now = Date.now();
          const ua = request.headers.get('User-Agent') || '';
          const ip = request.headers.get('CF-Connecting-IP') || 'anon';
          const rawSessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
          const sessionId = /^[a-zA-Z0-9_.:-]{4,100}$/.test(rawSessionId)
            ? rawSessionId
            : `${ip.slice(0, 40)}-${Math.floor(now / 1800000)}`;
          const rawDev = typeof body.deviceType === 'string' ? body.deviceType.trim().toLowerCase() : '';
          const deviceType: 'mobile' | 'desktop' | 'tablet' =
            rawDev === 'mobile' || rawDev === 'desktop' || rawDev === 'tablet'
              ? rawDev
              : /mobile|android|iphone/i.test(ua)
              ? 'mobile'
              : /tablet|ipad/i.test(ua)
              ? 'tablet'
              : 'desktop';

          const existing = await env.DB.prepare(
            'SELECT session_id FROM site_live_sessions WHERE session_id = ?1'
          )
            .bind(sessionId)
            .first();

          if (!existing) {
            await env.DB.batch([
              env.DB.prepare(
                `INSERT OR REPLACE INTO site_live_sessions (session_id, device_type, first_seen, last_seen)
                 VALUES (?1, ?2, ?3, ?4)`
              ).bind(sessionId, deviceType, now, now),
              env.DB.prepare(
                `INSERT INTO site_visits (session_id, device_type, created_at)
                 VALUES (?1, ?2, ?3)`
              ).bind(sessionId, deviceType, now),
            ]);
          } else {
            await env.DB.prepare(
              'UPDATE site_live_sessions SET device_type = ?1, last_seen = ?2 WHERE session_id = ?3'
            )
              .bind(deviceType, now, sessionId)
              .run();
          }

          return jsonResponse(request, await buildStatsPayload(now));
        }

        if (path === '/api/stats/leave' && request.method === 'POST') {
          const parsed = await safeReadJson(request);
          const body = parsed.ok ? (parsed.data || {}) : {};
          const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
          if (/^[a-zA-Z0-9_.:-]{4,100}$/.test(sessionId)) {
            await env.DB.prepare('DELETE FROM site_live_sessions WHERE session_id = ?1')
              .bind(sessionId)
              .run()
              .catch(() => {});
          }
          const onlineRow = await env.DB.prepare(
            'SELECT COUNT(*) as c FROM site_live_sessions WHERE last_seen >= ?1'
          )
            .bind(Date.now() - 35_000)
            .first();
          return jsonResponse(request, {
            success: true,
            onlineUsers: Number((onlineRow as any)?.c || 0),
            timestamp: Date.now(),
          });
        }

        if (path === '/api/stats/realtime' && request.method === 'GET') {
          return jsonResponse(request, await buildStatsPayload(Date.now()));
        }
      }

      if (path === '/api/admin/auth-status' && request.method === 'GET') {
        const envConfigured = Boolean((env.ADMIN_TOKEN || '').trim());
        return jsonResponse(request, {
          success: true,
          envConfigured,
          hasClaimedCredential: false,
          needsSetup: false,
        });
      }

      if (path === '/api/admin/login' && request.method === 'POST') {
        const parsed = await safeReadJson(request);
        if (!parsed.ok) return jsonResponse(request, { error: 'Corps JSON invalide' }, 400);
        const rawInput = typeof parsed.data?.password === 'string'
          ? parsed.data.password
          : (typeof parsed.data?.token === 'string' ? parsed.data.token : '');
        const credential = rawInput.trim();
        const envToken = (env.ADMIN_TOKEN || '').trim();
        if (!credential || !envToken) {
          return jsonResponse(request, { error: 'Identifiant administrateur invalide ou non configuré' }, 401);
        }
        const ok = await timingSafeEqualStrings(credential, envToken);
        if (!ok) {
          return jsonResponse(request, { error: 'Identifiant administrateur invalide' }, 401);
        }
        const token = await signWorkerToken(
          { role: 'admin', sub: 'worker-admin', exp: Date.now() + 12 * 3600 * 1000 },
          env
        );
        return jsonResponse(request, { success: true, token, expiresIn: 43200 });
      }

      // =========================================================================
      // 2. CLASSEMENT MONDIAL TOP 100 DES JOUEURS
      // =========================================================================
      if (path === '/api/leaderboard' && request.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT 
            id,
            pseudo, 
            total_points as points, 
            streak_days as streakDays, 
            multiplier, 
            locations_count as locationsCount, 
            badges_count as badgesCount, 
            badge_title as badgeTitle,
            last_active as lastActive
          FROM players 
          ORDER BY total_points DESC 
          LIMIT 100`
        ).all();

        const rankedResults = (results || []).map((row: any, idx: number) => ({
          ...row,
          rank: idx + 1,
          isCurrentUser: false,
        }));

        return jsonResponse(request, {
          success: true,
          count: rankedResults.length,
          leaderboard: rankedResults,
        });
      }

      // =========================================================================
      // 3. SYNCHRONISATION DU PROFIL JOUEUR (VALIDATION & BORNAGE SERVEUR)
      // =========================================================================
      if (path === '/api/player/sync' && request.method === 'POST') {
        const parsed = await safeReadJson(request);
        if (!parsed.ok) return jsonResponse(request, { error: 'Corps JSON invalide' }, 400);
        const body = parsed.data || {};

        const rawPseudo = typeof body.pseudo === 'string' ? body.pseudo.trim() : '';
        if (rawPseudo.length < 1 || rawPseudo.length > 32) {
          return jsonResponse(request, { error: 'Pseudo invalide (1 à 32 caractères requis)' }, 400);
        }
        const cleanPseudo = rawPseudo.replace(/[\r\n\t]+/g, ' ').slice(0, 32);
        const normPseudo = cleanPseudo.toLowerCase();
        const rawId = typeof body.id === 'string' ? body.id.trim().slice(0, 64) : '';
        const stableId = rawId && /^[a-zA-Z0-9_-]{3,64}$/.test(rawId)
          ? rawId
          : `usr-${normPseudo.replace(/[^a-z0-9_-]/g, '_')}`;

        const callerIsAdmin = await isVerifiedWorkerAdmin(request, env);
        const verifiedPlayerToken = await getVerifiedWorkerPlayerToken(request, env);

        const requestedStreak = Math.min(3650, Math.max(1, Math.floor(Number(body.streakDays) || 1)));
        const requestedMultiplier = Math.min(10, Math.max(1, Number(body.multiplier) || 1));
        const requestedLocations = Math.min(10000, Math.max(0, Math.floor(Number(body.locationsCount) || 0)));
        const requestedMinutes = Math.min(500000, Math.max(0, Math.floor(Number(body.minutesSpent) || 0)));
        const requestedPoints = Math.min(1_000_000, Math.max(0, Math.floor(Number(body.totalPoints) || 0)));
        const sanitizedBadges = Array.isArray(body.unlockedBadges)
          ? Array.from(new Set(body.unlockedBadges.filter((b: unknown): b is string => typeof b === 'string' && ALLOWED_BADGE_IDS.has(b))))
          : [];
        const rawTitle = typeof body.badgeTitle === 'string' ? body.badgeTitle.trim().slice(0, 64) : 'Apprenti Météo';
        const safeBadgeTitle = !callerIsAdmin && rawTitle.toLowerCase() === 'admin' ? 'Apprenti Météo' : (rawTitle || 'Apprenti Météo');

        const existing = await env.DB.prepare(
          `SELECT id, pseudo, total_points as totalPoints, streak_days as streakDays,
            multiplier, locations_count as locationsCount, badges_count as badgesCount,
            badge_title as badgeTitle, minutes_spent as minutesSpent,
            unlocked_badges_json as unlockedBadgesJson
          FROM players WHERE id = ?1 OR LOWER(pseudo) = ?2 LIMIT 1`
        ).bind(stableId, normPseudo).first<any>();

        let finalPoints = 0;
        let finalStreak = 1;
        let finalMultiplier = 1;
        let finalLocations = 0;
        let finalMinutes = 0;
        let finalBadges: string[] = [];
        let finalBadgeTitle = safeBadgeTitle;
        let finalId = stableId;
        let issuedPlayerToken: string | undefined;

        if (existing) {
          finalId = existing.id;
          const prevPoints = Math.min(1_000_000, Math.max(0, Number(existing.totalPoints) || 0));
          const prevStreak = Math.max(1, Number(existing.streakDays) || 1);
          const prevMinutes = Math.max(0, Number(existing.minutesSpent) || 0);
          const prevLocations = Math.max(0, Number(existing.locationsCount) || 0);
          let prevBadges: string[] = [];
          try {
            const rawB = JSON.parse(existing.unlockedBadgesJson || '[]');
            if (Array.isArray(rawB)) prevBadges = rawB.filter((b: unknown): b is string => typeof b === 'string' && ALLOWED_BADGE_IDS.has(b));
          } catch {}

          finalMinutes = Math.min(prevMinutes + 120, Math.max(prevMinutes, requestedMinutes));
          finalLocations = Math.min(prevLocations + 25, Math.max(prevLocations, requestedLocations));
          finalStreak = Math.min(prevStreak + 1, Math.max(prevStreak, requestedStreak));
          finalMultiplier = Math.min(10, Math.max(1, Number(existing.multiplier) || requestedMultiplier));
          finalBadges = Array.from(new Set([...prevBadges, ...sanitizedBadges])).slice(0, ALLOWED_BADGE_IDS.size);

          if (callerIsAdmin) {
            finalPoints = Math.max(prevPoints, requestedPoints);
          } else {
            const addedMinutes = Math.max(0, finalMinutes - prevMinutes);
            const addedBadges = Math.max(0, finalBadges.length - prevBadges.length);
            const addedLocations = Math.max(0, finalLocations - prevLocations);
            const maxAllowedDelta = Math.min(
              500,
              Math.max(25, Math.round(addedMinutes * 2 * requestedMultiplier + addedBadges * 150 + addedLocations * 20))
            );
            const desiredGain = Math.max(0, requestedPoints - prevPoints);
            finalPoints = Math.min(1_000_000, prevPoints + Math.min(maxAllowedDelta, desiredGain));
          }

          await env.DB.prepare(
            `UPDATE players SET
              total_points = ?1,
              streak_days = ?2,
              multiplier = ?3,
              locations_count = ?4,
              badges_count = ?5,
              badge_title = ?6,
              minutes_spent = ?7,
              unlocked_badges_json = ?8,
              last_active = CURRENT_TIMESTAMP
            WHERE id = ?9`
          ).bind(
            finalPoints,
            finalStreak,
            finalMultiplier,
            finalLocations,
            finalBadges.length,
            finalBadgeTitle,
            finalMinutes,
            JSON.stringify(finalBadges),
            finalId
          ).run();

          const tokenMatches = Boolean(
            verifiedPlayerToken &&
            (verifiedPlayerToken.sub === finalId ||
              (verifiedPlayerToken.pseudo || '').toLowerCase() === String(existing.pseudo || '').toLowerCase())
          );
          if (tokenMatches || callerIsAdmin) {
            issuedPlayerToken = await signWorkerToken(
              { role: 'player', sub: finalId, pseudo: existing.pseudo, exp: Date.now() + 30 * 24 * 3600 * 1000 },
              env
            );
          }
        } else {
          finalPoints = callerIsAdmin ? requestedPoints : Math.min(100, requestedPoints);
          finalStreak = Math.min(7, requestedStreak);
          finalMultiplier = Math.min(3, requestedMultiplier);
          finalLocations = Math.min(25, requestedLocations);
          finalMinutes = Math.min(120, requestedMinutes);
          finalBadges = sanitizedBadges;

          await env.DB.prepare(
            `INSERT INTO players (
              id, pseudo, total_points, streak_days, multiplier,
              locations_count, badges_count, badge_title, minutes_spent,
              unlocked_badges_json, last_active
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, CURRENT_TIMESTAMP)`
          ).bind(
            finalId,
            cleanPseudo,
            finalPoints,
            finalStreak,
            finalMultiplier,
            finalLocations,
            finalBadges.length,
            finalBadgeTitle,
            finalMinutes,
            JSON.stringify(finalBadges)
          ).run();

          issuedPlayerToken = await signWorkerToken(
            { role: 'player', sub: finalId, pseudo: cleanPseudo, exp: Date.now() + 30 * 24 * 3600 * 1000 },
            env
          );
        }

        const rankRow = await env.DB.prepare(
          'SELECT COUNT(*) + 1 as rank FROM players WHERE total_points > ?1'
        ).bind(finalPoints).first<{ rank: number }>();

        const totalPlayersRow = await env.DB.prepare(
          'SELECT COUNT(*) as total FROM players'
        ).first<{ total: number }>();

        return jsonResponse(request, {
          success: true,
          message: 'Score joueur synchronisé sur Cloudflare D1',
          rank: rankRow?.rank ?? 1,
          totalPlayers: totalPlayersRow?.total ?? 1,
          ...(issuedPlayerToken ? { playerToken: issuedPlayerToken } : {}),
        });
      }

      // =========================================================================
      // 3b. OBTENIR UN PROFIL JOUEUR PAR PSEUDO OU ID
      // =========================================================================
      const playerMatch = path.match(/^\/api\/player\/([^/]+)$/);
      if (playerMatch && request.method === 'GET') {
        const cleanPseudo = decodeURIComponent(playerMatch[1]).trim().toLowerCase().slice(0, 64);
        const player = await env.DB.prepare(
          `SELECT 
            id, pseudo, total_points as totalPoints, streak_days as streakDays, 
            multiplier, locations_count as locationsCount, badges_count as badgesCount, 
            badge_title as badgeTitle, minutes_spent as minutesSpent, 
            unlocked_badges_json as unlockedBadgesJson, last_active as lastActive
          FROM players 
          WHERE LOWER(pseudo) = ?1 OR id = ?2
          LIMIT 1`
        ).bind(cleanPseudo, 'usr-' + cleanPseudo.replace(/[^a-z0-9_-]/g, '_')).first<any>();

        if (!player) {
          return jsonResponse(request, { success: false, error: 'Joueur introuvable' }, 404);
        }

        let unlockedBadges: string[] = [];
        try {
          unlockedBadges = JSON.parse(player.unlockedBadgesJson || '[]');
        } catch {}

        return jsonResponse(request, {
          success: true,
          player: {
            id: player.id,
            pseudo: player.pseudo,
            totalPoints: player.totalPoints,
            streakDays: player.streakDays,
            multiplier: player.multiplier,
            locationsCount: player.locationsCount,
            badgesCount: player.badgesCount,
            badgeTitle: player.badgeTitle,
            minutesSpent: player.minutesSpent,
            unlockedBadges,
            lastActive: player.lastActive,
          },
        });
      }

      // =========================================================================
      // 3c. RÉINITIALISER LES POINTS D'UN JOUEUR (AUTHENTIFIÉ)
      // =========================================================================
      if (path === '/api/player/reset' && request.method === 'POST') {
        const callerIsAdmin = await isVerifiedWorkerAdmin(request, env);
        const playerToken = await getVerifiedWorkerPlayerToken(request, env);
        if (!callerIsAdmin && !playerToken) {
          return jsonResponse(request, { error: 'Authentification requise pour réinitialiser ce profil' }, 401);
        }

        const parsed = await safeReadJson(request);
        if (!parsed.ok) return jsonResponse(request, { error: 'Corps JSON invalide' }, 400);
        const pseudo = typeof parsed.data?.pseudo === 'string' ? parsed.data.pseudo.trim() : '';
        const id = typeof parsed.data?.id === 'string' ? parsed.data.id.trim() : '';
        const targetId = id || (pseudo ? 'usr-' + pseudo.toLowerCase().replace(/[^a-z0-9_-]/g, '_') : '');
        if (!targetId) {
          return jsonResponse(request, { error: 'Identifiant ou pseudo manquant' }, 400);
        }

        if (!callerIsAdmin && playerToken) {
          const matchesOwner =
            playerToken.sub === targetId ||
            (pseudo && (playerToken.pseudo || '').toLowerCase() === pseudo.toLowerCase());
          if (!matchesOwner) {
            return jsonResponse(request, { error: 'Accès refusé pour ce profil joueur' }, 403);
          }
        }

        await env.DB.prepare(
          `UPDATE players SET 
            total_points = 0,
            locations_count = 0,
            badges_count = 0,
            unlocked_badges_json = '[]',
            last_active = CURRENT_TIMESTAMP
          WHERE id = ?1 OR LOWER(pseudo) = ?2`
        ).bind(targetId, pseudo.toLowerCase()).run();

        return jsonResponse(request, { success: true, message: 'Points réinitialisés sur Cloudflare D1' });
      }

      // =========================================================================
      // 3d. SUPPRIMER UN COMPTE JOUEUR (PROPRIÉTAIRE OU ADMIN)
      // =========================================================================
      if (
        (path === '/api/player/delete' || path === '/api/player/delete-account') &&
        (request.method === 'POST' || request.method === 'DELETE')
      ) {
        const callerIsAdmin = await isVerifiedWorkerAdmin(request, env);
        const playerToken = await getVerifiedWorkerPlayerToken(request, env);
        if (!callerIsAdmin && !playerToken) {
          return jsonResponse(request, { error: 'Authentification requise pour supprimer ce compte' }, 401);
        }

        const parsed = await safeReadJson(request);
        if (!parsed.ok) return jsonResponse(request, { error: 'Corps JSON invalide' }, 400);
        const cleanPseudo = typeof parsed.data?.pseudo === 'string' ? parsed.data.pseudo.trim().toLowerCase() : '';
        const cleanId = typeof parsed.data?.id === 'string' ? parsed.data.id.trim() : '';
        const targetId = cleanId || (cleanPseudo ? 'usr-' + cleanPseudo.replace(/[^a-z0-9_-]/g, '_') : '');
        if (!targetId && !cleanPseudo) {
          return jsonResponse(request, { error: 'Identifiant ou pseudo manquant' }, 400);
        }

        if (!callerIsAdmin && playerToken) {
          const matchesOwner =
            playerToken.sub === targetId ||
            (cleanPseudo && (playerToken.pseudo || '').toLowerCase() === cleanPseudo);
          if (!matchesOwner) {
            return jsonResponse(request, { error: 'Vous ne pouvez supprimer que votre propre compte' }, 403);
          }
        }

        await env.DB.prepare('DELETE FROM players WHERE id = ?1 OR LOWER(pseudo) = ?2')
          .bind(targetId, cleanPseudo)
          .run();
        return jsonResponse(request, { success: true, message: 'Compte joueur supprimé de Cloudflare D1 avec succès' });
      }

      // 3e. SUPPRESSION PAR ADMINISTRATEUR UNIQUEMENT
      if (
        (path === '/api/admin/delete-user' || path === '/api/admin/delete-player') &&
        (request.method === 'POST' || request.method === 'DELETE')
      ) {
        if (!(await isVerifiedWorkerAdmin(request, env))) {
          return jsonResponse(request, { error: 'Authentification administrateur requise' }, 401);
        }

        const parsed = await safeReadJson(request);
        if (!parsed.ok) return jsonResponse(request, { error: 'Corps JSON invalide' }, 400);
        const cleanPseudo = typeof parsed.data?.pseudo === 'string' ? parsed.data.pseudo.trim().toLowerCase() : '';
        const cleanId = typeof parsed.data?.id === 'string' ? parsed.data.id.trim() : '';
        const targetId = cleanId || (cleanPseudo ? 'usr-' + cleanPseudo.replace(/[^a-z0-9_-]/g, '_') : '');
        if (!targetId && !cleanPseudo) {
          return jsonResponse(request, { error: 'Identifiant ou pseudo manquant' }, 400);
        }

        await env.DB.prepare('DELETE FROM players WHERE id = ?1 OR LOWER(pseudo) = ?2')
          .bind(targetId, cleanPseudo)
          .run();
        return jsonResponse(request, { success: true, message: 'Compte joueur supprimé de Cloudflare D1 avec succès' });
      }

      // =========================================================================
      // 4. LISTE DES SIGNALEMENTS MÉTÉO DU JOUR
      // =========================================================================
      if (path === '/api/reports' && request.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT 
            id,
            city,
            department,
            latitude,
            longitude,
            weather_code as weatherCode,
            weather_label as weatherLabel,
            emoji,
            temperature,
            intensity,
            comment,
            reporter_pseudo as reporterPseudo,
            confirmations,
            created_at as timestamp
          FROM community_reports 
          WHERE date(created_at) = date('now')
          ORDER BY created_at DESC 
          LIMIT 150`
        ).all();

        return jsonResponse(request, {
          success: true,
          reports: results || [],
        });
      }

      // =========================================================================
      // 5. PUBLIER UN SIGNALEMENT CITOYEN EN DIRECT (VALIDATION STRICTE)
      // =========================================================================
      if (path === '/api/reports' && request.method === 'POST') {
        const parsed = await safeReadJson(request);
        if (!parsed.ok) return jsonResponse(request, { error: 'Corps JSON invalide' }, 400);
        const body = parsed.data || {};

        const city = typeof body.city === 'string' ? body.city.trim().slice(0, 100) : '';
        const latitude = Number(body.latitude);
        const longitude = Number(body.longitude);
        if (!city || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
          return jsonResponse(request, { error: 'Coordonnées ou ville invalides' }, 400);
        }

        const safeId = `rep-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        const department = typeof body.department === 'string' ? body.department.trim().slice(0, 80) : '';
        const weatherCode = typeof body.weatherCode === 'string' ? body.weatherCode.trim().slice(0, 32) : 'sun';
        const weatherLabel = typeof body.weatherLabel === 'string' ? body.weatherLabel.trim().slice(0, 80) : 'Beau temps';
        const emoji = typeof body.emoji === 'string' ? body.emoji.trim().slice(0, 16) : '☀️';
        const rawTemp = Number(body.temperature);
        const temperature = Number.isFinite(rawTemp) ? Math.min(65, Math.max(-90, rawTemp)) : 20;
        const intensity = typeof body.intensity === 'string' ? body.intensity.trim().slice(0, 32) : 'MODÉRÉE';
        const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 500) : '';
        const reporterPseudo = typeof body.reporterPseudo === 'string' && body.reporterPseudo.trim()
          ? body.reporterPseudo.trim().slice(0, 32)
          : 'Anonyme';

        await env.DB.prepare(
          `INSERT INTO community_reports (
            id, city, department, latitude, longitude,
            weather_code, weather_label, emoji, temperature,
            intensity, comment, reporter_pseudo, confirmations
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 1)`
        ).bind(
          safeId,
          city,
          department,
          latitude,
          longitude,
          weatherCode,
          weatherLabel,
          emoji,
          temperature,
          intensity,
          comment,
          reporterPseudo
        ).run();

        return jsonResponse(request, {
          success: true,
          reportId: safeId,
          message: 'Signalement enregistré sur Cloudflare D1 avec succès',
        });
      }

      // =========================================================================
      // 6. CONFIRMER UN SIGNALEMENT
      // =========================================================================
      const confirmMatch = path.match(/^\/api\/reports\/([^/]+)\/confirm$/);
      if (confirmMatch && request.method === 'POST') {
        const reportId = decodeURIComponent(confirmMatch[1]).slice(0, 80);
        await env.DB.prepare(
          'UPDATE community_reports SET confirmations = confirmations + 1 WHERE id = ?1'
        ).bind(reportId).run();

        return jsonResponse(request, { success: true, message: 'Confirmation enregistrée' });
      }

      // =========================================================================
      // 7. MONTAGNE, MNT 3D, PISTES, WEBCAMS, OUVERTURES & ATTENTE REMONTÉES
      // =========================================================================
      if (path === '/api/mountain/lift-waits') {
        const LIFT_WAIT_MAX_AGE_MS = 90 * 60 * 1000;
        const ALLOWED_STATES = new Set(['fluid', 'moderate', 'busy', 'stopped']);
        const normKey = (raw: string) =>
          String(raw || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\b(tc|tsd|tsd4|tsd6|tsd8|tsf|ts|tk|tph|tp|tm|tf|telecabine|telesiege|teleski|telepherique|telemix|funiculaire)\b/g, ' ')
            .replace(/[^a-z0-9]+/g, ' ')
            .trim()
            .replace(/\s+/g, '-');

        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS lift_wait_reports (
            id TEXT PRIMARY KEY,
            resort_id TEXT NOT NULL,
            lift_key TEXT NOT NULL,
            lift_name TEXT NOT NULL,
            wait_minutes INTEGER,
            crowd_state TEXT NOT NULL DEFAULT 'fluid',
            reporter_pseudo TEXT NOT NULL DEFAULT 'Skieur',
            reported_at INTEGER NOT NULL
          )`
        ).run();

        const aggregateWaits = async (resortId: string) => {
          const now = Date.now();
          const cutoff = now - LIFT_WAIT_MAX_AGE_MS;
          const resRows = await env.DB.prepare(
            `SELECT id, lift_key, lift_name, wait_minutes, crowd_state, reporter_pseudo, reported_at
             FROM lift_wait_reports
             WHERE resort_id = ?1 AND reported_at >= ?2
             ORDER BY reported_at DESC
             LIMIT 400`
          )
            .bind(resortId, cutoff)
            .all();

          const groups = new Map<string, any[]>();
          for (const row of (resRows?.results || []) as any[]) {
            const k = String(row.lift_key || normKey(row.lift_name || ''));
            if (!k) continue;
            const arr = groups.get(k) || [];
            arr.push(row);
            groups.set(k, arr);
          }

          const byLift: Record<string, any> = {};
          for (const [key, list] of groups.entries()) {
            const mins = list
              .map((r) => (typeof r.wait_minutes === 'number' && Number.isFinite(r.wait_minutes) ? r.wait_minutes : null))
              .filter((v): v is number => v !== null)
              .sort((a, b) => a - b);
            const mid = mins.length > 0 ? Math.floor(mins.length / 2) : null;
            const medianMinutes =
              mins.length === 0
                ? null
                : mins.length % 2 === 1
                ? mins[mid!]
                : Math.round((mins[mid! - 1] + mins[mid!]) / 2);

            const counts: Record<string, number> = {};
            for (const r of list) {
              const st = ALLOWED_STATES.has(r.crowd_state) ? r.crowd_state : 'fluid';
              counts[st] = (counts[st] || 0) + 1;
            }
            const dominantState =
              Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
              (medianMinutes === null
                ? 'fluid'
                : medianMinutes >= 15
                ? 'busy'
                : medianMinutes >= 6
                ? 'moderate'
                : 'fluid');
            const latest = list[0];
            byLift[key] = {
              liftKey: key,
              liftName: String(latest.lift_name || key),
              waitMinutes: medianMinutes,
              minMinutes: mins.length > 0 ? mins[0] : null,
              maxMinutes: mins.length > 0 ? mins[mins.length - 1] : null,
              crowdState: dominantState,
              reportCount: list.length,
              latestAt: new Date(Number(latest.reported_at)).toISOString(),
              latestReporter: String(latest.reporter_pseudo || 'Skieur'),
              source: 'community',
            };
          }

          return {
            resortId,
            windowMinutes: Math.round(LIFT_WAIT_MAX_AGE_MS / 60000),
            updatedAt: new Date(now).toISOString(),
            totalReports: (resRows?.results || []).length,
            byLift,
          };
        };

        if (request.method === 'GET') {
          const resortId = String(url.searchParams.get('resortId') || '').trim().toLowerCase().slice(0, 80);
          if (!resortId || !/^[a-z0-9_-]{2,80}$/.test(resortId)) {
            return jsonResponse(request, { error: 'Identifiant station invalide' }, 400);
          }
          return jsonResponse(request, await aggregateWaits(resortId));
        }

        if (request.method === 'POST') {
          const parsed = await safeReadJson(request);
          if (!parsed.ok) return jsonResponse(request, { error: 'JSON invalide' }, 400);
          const body = parsed.data || {};
          const resortId = String(body.resortId || '').trim().toLowerCase().slice(0, 80);
          const liftName = String(body.liftName || '').trim().slice(0, 120);
          if (!resortId || !/^[a-z0-9_-]{2,80}$/.test(resortId) || liftName.length < 2) {
            return jsonResponse(request, { error: 'Station ou remontée invalide' }, 400);
          }
          const rawState = typeof body.crowdState === 'string' ? body.crowdState.trim().toLowerCase() : '';
          const rawWait = Number(body.waitMinutes);
          const safeState = ALLOWED_STATES.has(rawState)
            ? rawState
            : Number.isFinite(rawWait)
            ? rawWait >= 15
              ? 'busy'
              : rawWait >= 6
              ? 'moderate'
              : 'fluid'
            : 'fluid';
          const safeWaitMinutes =
            safeState === 'stopped'
              ? null
              : Number.isFinite(rawWait) && rawWait >= 0 && rawWait <= 120
              ? Math.round(rawWait)
              : null;
          if (safeState !== 'stopped' && safeWaitMinutes === null) {
            return jsonResponse(request, { error: 'Temps d’attente invalide (0 à 120 min).' }, 400);
          }

          const now = Date.now();
          const liftKey = normKey(body.liftKey || liftName);
          const id = `lw-${now}-${Math.random().toString(36).slice(2, 7)}`;
          const pseudo = (typeof body.reporterPseudo === 'string' ? body.reporterPseudo.trim() : '').slice(0, 32) || 'Skieur';

          await env.DB.batch([
            env.DB.prepare(
              `INSERT INTO lift_wait_reports (id, resort_id, lift_key, lift_name, wait_minutes, crowd_state, reporter_pseudo, reported_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
            ).bind(id, resortId, liftKey, liftName, safeWaitMinutes, safeState, pseudo, now),
            env.DB.prepare('DELETE FROM lift_wait_reports WHERE reported_at < ?1').bind(now - 24 * 3600 * 1000),
          ]);

          return jsonResponse(request, {
            success: true,
            report: {
              id,
              resortId,
              liftKey,
              liftName,
              waitMinutes: safeWaitMinutes,
              crowdState: safeState,
              reporterPseudo: pseudo,
              reportedAt: new Date(now).toISOString(),
            },
            summary: await aggregateWaits(resortId),
          });
        }
      }

      if (
        path.startsWith('/api/mountain/') ||
        path === '/api/ski-status' ||
        path === '/api/ski-status/detail'
      ) {
        const mountainRes = await handleMountainRoutes(request, url, env, buildCorsHeaders);
        if (mountainRes) return mountainRes;
      }

      // =========================================================================
      // 7b. PROXY TRANSLUCIDE VERS BACKEND AI STUDIO (Photos de ville, Webcams villes, etc.)
      // =========================================================================
      if (
        path === '/api/city-photo' ||
        path === '/api/webcams' ||
        path === '/api/beach/webcams' ||
        path === '/api/world-webcams' ||
        path === '/api/webcam-image' ||
        path === '/api/vigilance-meteofrance' ||
        path === '/api/disasters/live' ||
        path === '/api/hazards/france-status' ||
        path === '/api/world-altitudes' ||
        path.startsWith('/api/weather-contradiction')
      ) {
        const targetUrl = `https://instantmeteo-fr.ai.studio${path}${url.search}`;
        try {
          const proxyHeaders: Record<string, string> = {
            'Accept': request.headers.get('Accept') || 'application/json',
            'User-Agent': 'InstantMeteo-Cloudflare-Worker/1.0',
          };
          const contentType = request.headers.get('Content-Type');
          if (contentType) proxyHeaders['Content-Type'] = contentType;
          const backendRes = await fetch(targetUrl, {
            method: request.method,
            headers: proxyHeaders,
            body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
          });
          const headers = new Headers(backendRes.headers);
          headers.delete('Access-Control-Allow-Origin');
          const cors = buildCorsHeaders(request);
          Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
          return new Response(backendRes.body, {
            status: backendRes.status,
            headers,
          });
        } catch {
          return jsonResponse(request, { error: 'Backend distant temporairement indisponible' }, 502);
        }
      }

      if (path === '/api/open-meteo/forecast' && request.method === 'GET') {
        const lat = Number(url.searchParams.get('latitude'));
        const lon = Number(url.searchParams.get('longitude'));
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
          return jsonResponse(request, { error: 'Invalid coordinates' }, 400);
        }
        const allowedKeys = new Set([
          'latitude',
          'longitude',
          'elevation',
          'current',
          'minutely_15',
          'hourly',
          'daily',
          'timezone',
          'forecast_days',
          'past_days',
          'models',
        ]);
        const forward = new URLSearchParams();
        url.searchParams.forEach((v, k) => {
          if (allowedKeys.has(k) && v.length <= 2000) forward.set(k, v);
        });
        try {
          const omRes = await fetch(`https://api.open-meteo.com/v1/forecast?${forward.toString()}`, {
            headers: { 'Accept': 'application/json', 'User-Agent': 'InstantMeteo-Worker/2.5' },
          });
          const body = await omRes.text();
          return new Response(body, {
            status: omRes.status,
            headers: {
              ...buildCorsHeaders(request),
              'Content-Type': 'application/json; charset=utf-8',
              'X-Robots-Tag': 'noindex, nofollow',
              'Cache-Control': 'public, max-age=120',
            },
          });
        } catch {
          return jsonResponse(request, { error: 'Open-Meteo upstream unreachable' }, 502);
        }
      }

      // =========================================================================
      // 8. TRAFIC SKYMAP & SIGNALEMENTS DE BOUCHONS (Cloudflare D1)
      // =========================================================================
      if (path.startsWith('/api/traffic/')) {
        await env.DB.batch([
          env.DB.prepare(
            `CREATE TABLE IF NOT EXISTS traffic_incidents (
              id TEXT PRIMARY KEY,
              type TEXT NOT NULL,
              lat REAL NOT NULL,
              lon REAL NOT NULL,
              title TEXT NOT NULL,
              description TEXT DEFAULT '',
              delay_sec INTEGER NOT NULL DEFAULT 420,
              radius_m INTEGER NOT NULL DEFAULT 600,
              severity TEXT NOT NULL DEFAULT 'high',
              source TEXT NOT NULL DEFAULT 'community',
              confirmations INTEGER NOT NULL DEFAULT 1,
              reported_at INTEGER NOT NULL,
              expires_at INTEGER NOT NULL
            )`
          ),
          env.DB.prepare(
            `CREATE TABLE IF NOT EXISTS traffic_cells (
              cell_key TEXT PRIMARY KEY,
              lat REAL NOT NULL,
              lon REAL NOT NULL,
              speed_sum REAL NOT NULL,
              count INTEGER NOT NULL DEFAULT 1,
              avg_speed_kmh REAL NOT NULL,
              free_flow_kmh REAL NOT NULL,
              ratio REAL NOT NULL,
              road_name TEXT DEFAULT '',
              mode TEXT NOT NULL DEFAULT 'car',
              updated_at INTEGER NOT NULL
            )`
          ),
        ]);

        const now = Date.now();
        await env.DB.batch([
          env.DB.prepare('DELETE FROM traffic_incidents WHERE expires_at <= ?1').bind(now),
          env.DB.prepare('DELETE FROM traffic_cells WHERE updated_at <= ?1').bind(now - 15 * 60 * 1000),
        ]);

        if (path === '/api/traffic/stream' && request.method === 'GET') {
          const payload = `event: connected\ndata: ${JSON.stringify({ ts: now, mode: 'poll' })}\n\n`;
          return new Response(payload, {
            status: 200,
            headers: {
              ...buildCorsHeaders(request),
              'Content-Type': 'text/event-stream; charset=utf-8',
              'Cache-Control': 'no-cache, no-transform',
              'X-Robots-Tag': 'noindex, nofollow',
            },
          });
        }

        if (path === '/api/traffic/corridor' && request.method === 'GET') {
          const s = Number(url.searchParams.get('south'));
          const w = Number(url.searchParams.get('west'));
          const n = Number(url.searchParams.get('north'));
          const e = Number(url.searchParams.get('east'));
          const hasBox = [s, w, n, e].every(Number.isFinite);
          const nowDate = new Date();
          const hour = Number.isFinite(Number(url.searchParams.get('hour'))) ? Number(url.searchParams.get('hour')) : nowDate.getHours();
          const day = Number.isFinite(Number(url.searchParams.get('day'))) ? Number(url.searchParams.get('day')) : nowDate.getDay();

          const isWeekend = day === 0 || day === 6;
          let motorwayFactor = 1.0;
          let trunkPrimaryFactor = 1.0;
          let urbanFactor = 1.05;
          let label = 'Fluide (profil historique normal)';
          if (!isWeekend) {
            if (hour >= 7 && hour <= 9) {
              motorwayFactor = day === 1 ? 1.24 : 1.18;
              trunkPrimaryFactor = day === 1 ? 1.32 : 1.25;
              urbanFactor = 1.38;
              label = day === 1 ? 'Pointe du lundi matin (dense)' : 'Pointe matinale en semaine';
            } else if (hour >= 16 && hour <= 19) {
              motorwayFactor = day === 5 ? 1.34 : 1.22;
              trunkPrimaryFactor = day === 5 ? 1.40 : 1.28;
              urbanFactor = day === 5 ? 1.45 : 1.36;
              label = day === 5 ? 'Départs vendredi soir (très dense)' : 'Pointe du soir en semaine';
            } else if (hour >= 12 && hour <= 14) {
              motorwayFactor = 1.04;
              trunkPrimaryFactor = 1.09;
              urbanFactor = 1.14;
              label = 'Circulation modérée (mi-journée)';
            } else if (hour >= 22 || hour <= 5) {
              motorwayFactor = 0.96;
              trunkPrimaryFactor = 0.97;
              urbanFactor = 0.96;
              label = 'Voies dégagées (nuit)';
            }
          } else if (day === 6 && hour >= 10 && hour <= 13) {
            motorwayFactor = 1.12;
            trunkPrimaryFactor = 1.18;
            urbanFactor = 1.22;
            label = 'Activité samedi matin';
          } else if (day === 0 && hour >= 17 && hour <= 21) {
            motorwayFactor = 1.26;
            trunkPrimaryFactor = 1.22;
            urbanFactor = 1.16;
            label = 'Retours du dimanche soir';
          }

          const cellRes = hasBox
            ? await env.DB.prepare(
                'SELECT * FROM traffic_cells WHERE lat >= ?1 AND lat <= ?2 AND lon >= ?3 AND lon <= ?4 LIMIT 250'
              ).bind(s - 0.05, n + 0.05, w - 0.05, e + 0.05).all()
            : await env.DB.prepare('SELECT * FROM traffic_cells LIMIT 250').all();

          const incRes = hasBox
            ? await env.DB.prepare(
                'SELECT * FROM traffic_incidents WHERE lat >= ?1 AND lat <= ?2 AND lon >= ?3 AND lon <= ?4 ORDER BY reported_at DESC LIMIT 200'
              ).bind(s - 0.08, n + 0.08, w - 0.08, e + 0.08).all()
            : await env.DB.prepare('SELECT * FROM traffic_incidents ORDER BY reported_at DESC LIMIT 200').all();

          const liveCells = (cellRes.results || []).map((c: any) => ({
            key: c.cell_key,
            lat: Number(c.lat),
            lon: Number(c.lon),
            speedSum: Number(c.speed_sum),
            count: Number(c.count),
            avgSpeedKmh: Number(c.avg_speed_kmh),
            freeFlowKmh: Number(c.free_flow_kmh),
            ratio: Number(c.ratio),
            roadName: c.road_name || '',
            mode: c.mode || 'car',
            updatedAt: Number(c.updated_at),
          }));

          const incidents = (incRes.results || []).map((inc: any) => ({
            id: inc.id,
            type: inc.type,
            lat: Number(inc.lat),
            lon: Number(inc.lon),
            title: inc.title,
            description: inc.description || '',
            delaySec: Number(inc.delay_sec),
            radiusM: Number(inc.radius_m),
            severity: inc.severity,
            source: inc.source,
            confirmations: Number(inc.confirmations),
            reportedAt: Number(inc.reported_at),
            expiresAt: Number(inc.expires_at),
          }));

          return jsonResponse(request, {
            success: true,
            timestamp: now,
            historical: { hour, dayOfWeek: day, motorwayFactor, trunkPrimaryFactor, urbanFactor, label },
            liveCells,
            incidents,
          });
        }

        if (path === '/api/traffic/telemetry' && request.method === 'POST') {
          const parsedBody = await safeReadJson(request);
          if (!parsedBody.ok) return jsonResponse(request, { error: 'JSON invalide' }, 400);
          const { lat, lon, speedKmh, freeFlowKmh, roadName, mode = 'car' } = parsedBody.data || {};
          const nLat = Number(lat);
          const nLon = Number(lon);
          const nSpd = Number(speedKmh);
          if (!Number.isFinite(nLat) || !Number.isFinite(nLon) || Math.abs(nLat) > 85 || Math.abs(nLon) > 180) {
            return jsonResponse(request, { error: 'Coordonnées invalides' }, 400);
          }
          if (!Number.isFinite(nSpd) || nSpd < 0 || nSpd > 220) {
            return jsonResponse(request, { error: 'Vitesse invalide' }, 400);
          }

          const qLat = Math.round(nLat * 200) / 200;
          const qLon = Math.round(nLon * 200) / 200;
          const cleanMode = String(mode || 'car').slice(0, 16);
          const key = `${qLat}:${qLon}:${cleanMode}`;
          const refFreeFlow = Math.max(15, Math.min(130, Number(freeFlowKmh) || (cleanMode === 'car' ? 70 : 18)));
          const existing = await env.DB.prepare('SELECT count, avg_speed_kmh FROM traffic_cells WHERE cell_key = ?1').bind(key).first<any>();
          const count = existing ? Math.min(40, Number(existing.count) + 1) : 1;
          const speedSum = existing ? (Number(existing.avg_speed_kmh) * (count - 1) + nSpd) : nSpd;
          const avgSpeedKmh = Math.round((speedSum / count) * 10) / 10;
          const ratio = Math.round(Math.max(1.0, Math.min(4.5, refFreeFlow / Math.max(6, avgSpeedKmh))) * 100) / 100;
          const cleanRoad = typeof roadName === 'string' ? roadName.slice(0, 80) : '';

          await env.DB.prepare(
            `INSERT INTO traffic_cells (cell_key, lat, lon, speed_sum, count, avg_speed_kmh, free_flow_kmh, ratio, road_name, mode, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
             ON CONFLICT(cell_key) DO UPDATE SET
               speed_sum = excluded.speed_sum,
               count = excluded.count,
               avg_speed_kmh = excluded.avg_speed_kmh,
               free_flow_kmh = excluded.free_flow_kmh,
               ratio = excluded.ratio,
               road_name = CASE WHEN excluded.road_name != '' THEN excluded.road_name ELSE traffic_cells.road_name END,
               updated_at = excluded.updated_at`
          ).bind(key, qLat, qLon, speedSum, count, avgSpeedKmh, refFreeFlow, ratio, cleanRoad, cleanMode, now).run();

          const autoId = `inc-tel-${key}`;
          if (cleanMode === 'car' && ratio >= 1.95 && (count >= 2 || avgSpeedKmh <= 14)) {
            const roadSuffix = cleanRoad ? ` · ${cleanRoad}` : '';
            const delaySec = Math.min(960, Math.round(ratio * 180));
            const severity = ratio >= 2.6 ? 'high' : 'medium';
            await env.DB.prepare(
              `INSERT INTO traffic_incidents (id, type, lat, lon, title, description, delay_sec, radius_m, severity, source, confirmations, reported_at, expires_at)
               VALUES (?1, 'jam', ?2, ?3, ?4, ?5, ?6, 480, ?7, 'telemetry', ?8, ?9, ?10)
               ON CONFLICT(id) DO UPDATE SET
                 title = excluded.title,
                 description = excluded.description,
                 delay_sec = excluded.delay_sec,
                 severity = excluded.severity,
                 confirmations = excluded.confirmations,
                 expires_at = excluded.expires_at`
            ).bind(autoId, qLat, qLon, `Bouchon détecté${roadSuffix}`, `Vitesse mesurée : ${avgSpeedKmh} km/h`, delaySec, severity, count, now, now + 15 * 60 * 1000).run();
          } else if (ratio < 1.35) {
            await env.DB.prepare('DELETE FROM traffic_incidents WHERE id = ?1').bind(autoId).run();
          }

          return jsonResponse(request, {
            success: true,
            cell: { key, lat: qLat, lon: qLon, speedSum, count, avgSpeedKmh, freeFlowKmh: refFreeFlow, ratio, roadName: cleanRoad, mode: cleanMode, updatedAt: now },
          });
        }

        if (path === '/api/traffic/incidents' && request.method === 'POST') {
          const parsedBody = await safeReadJson(request);
          if (!parsedBody.ok) return jsonResponse(request, { error: 'JSON invalide' }, 400);
          const { type = 'jam', lat, lon, title, description } = parsedBody.data || {};
          const nLat = Number(lat);
          const nLon = Number(lon);
          if (!Number.isFinite(nLat) || !Number.isFinite(nLon) || Math.abs(nLat) > 85 || Math.abs(nLon) > 180) {
            return jsonResponse(request, { error: 'Localisation invalide' }, 400);
          }

          const defaults: Record<string, { title: string; delaySec: number; radiusM: number; severity: string; ttlMs: number }> = {
            accident: { title: 'Accident signalé', delaySec: 540, radiusM: 450, severity: 'high', ttlMs: 3 * 3600 * 1000 },
            roadworks: { title: 'Zone de travaux', delaySec: 300, radiusM: 500, severity: 'medium', ttlMs: 6 * 3600 * 1000 },
            jam: { title: 'Ralentissement / Bouchon', delaySec: 420, radiusM: 600, severity: 'high', ttlMs: 90 * 60 * 1000 },
            closure: { title: 'Route fermée / Barrée', delaySec: 99999, radiusM: 320, severity: 'critical', ttlMs: 6 * 3600 * 1000 },
            weather: { title: 'Danger météo chaussée', delaySec: 240, radiusM: 800, severity: 'medium', ttlMs: 2 * 3600 * 1000 },
          };
          const incType = Object.prototype.hasOwnProperty.call(defaults, String(type)) ? String(type) : 'jam';
          const d = defaults[incType];
          const id = `inc-${now}-${Math.random().toString(36).slice(2, 7)}`;
          const cleanTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 100) : d.title;
          const cleanDesc = typeof description === 'string' ? description.trim().slice(0, 180) : '';
          const expiresAt = now + d.ttlMs;

          await env.DB.prepare(
            `INSERT INTO traffic_incidents (id, type, lat, lon, title, description, delay_sec, radius_m, severity, source, confirmations, reported_at, expires_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'community', 1, ?10, ?11)`
          ).bind(id, incType, nLat, nLon, cleanTitle, cleanDesc, d.delaySec, d.radiusM, d.severity, now, expiresAt).run();

          const incident = {
            id,
            type: incType,
            lat: nLat,
            lon: nLon,
            title: cleanTitle,
            description: cleanDesc,
            delaySec: d.delaySec,
            radiusM: d.radiusM,
            severity: d.severity,
            source: 'community',
            confirmations: 1,
            reportedAt: now,
            expiresAt,
          };
          return jsonResponse(request, { success: true, incident }, 201);
        }

        const trafficConfirmMatch = path.match(/^\/api\/traffic\/incidents\/([^/]+)\/confirm$/);
        if (trafficConfirmMatch && request.method === 'POST') {
          const incId = decodeURIComponent(trafficConfirmMatch[1]).slice(0, 100);
          const nextExp = now + 90 * 60 * 1000;
          await env.DB.prepare(
            'UPDATE traffic_incidents SET confirmations = confirmations + 1, expires_at = MAX(expires_at, ?1) WHERE id = ?2'
          ).bind(nextExp, incId).run();
          const inc = await env.DB.prepare('SELECT * FROM traffic_incidents WHERE id = ?1').bind(incId).first<any>();
          if (!inc) return jsonResponse(request, { error: 'Incident expiré ou introuvable' }, 404);
          return jsonResponse(request, {
            success: true,
            incident: {
              id: inc.id,
              type: inc.type,
              lat: Number(inc.lat),
              lon: Number(inc.lon),
              title: inc.title,
              description: inc.description || '',
              delaySec: Number(inc.delay_sec),
              radiusM: Number(inc.radius_m),
              severity: inc.severity,
              source: inc.source,
              confirmations: Number(inc.confirmations),
              reportedAt: Number(inc.reported_at),
              expiresAt: Number(inc.expires_at),
            },
          });
        }

        const trafficDeleteMatch = path.match(/^\/api\/traffic\/incidents\/([^/]+)$/);
        if (trafficDeleteMatch && request.method === 'DELETE') {
          const incId = decodeURIComponent(trafficDeleteMatch[1]).slice(0, 100);
          const res = await env.DB.prepare('DELETE FROM traffic_incidents WHERE id = ?1').bind(incId).run();
          const removed = Number((res as any)?.meta?.changes || 0) > 0;
          return jsonResponse(request, { success: true, removed });
        }
      }

      // =========================================================================
      // 7. TRANSPORTS 3D & TEMPS RÉEL (/api/transit/* — IDFM, SNCF, PAN, PRIM)
      // =========================================================================
      if (path.startsWith('/api/transit/')) {
        const transitRes = await handleTransitRoutes(request, url, env, buildCorsHeaders);
        if (transitRes) return transitRes;
      }

      return jsonResponse(request, { error: 'Route non trouvée sur le Worker D1', path }, 404);
    } catch (err: any) {
      console.error('Erreur API Worker Cloudflare D1:', err);
      return jsonResponse(request, {
        error: 'Erreur interne D1',
      }, 500);
    }
  },
};
