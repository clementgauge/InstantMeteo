/**
 * Module Montagne, Pistes, Bulletins Avalanches, MNT 3D & Webcams pour Cloudflare Workers
 * 100% Web Standard API (fetch, Uint8Array, btoa, AbortController) — zéro dépendance Node.
 * Assure une parité complète entre instantmeteo-fr.ai.studio et Cloudflare Workers
 * pour les endpoints /api/mountain/*, /api/ski-status et /api/ski-status/detail.
 */

export interface MountainWorkerEnv {
  OPEN_METEO_API_KEY?: string;
  WINDY_API_KEY?: string;
  METEOFRANCE_TOKEN?: string;
  METEOFRANCE_CLIENT_ID?: string;
  METEOFRANCE_CLIENT_SECRET?: string;
  TERRAIN_BASE_URL?: string;
}

type CorsHeadersBuilder = (request: Request) => Record<string, string>;

interface CacheEntry<T> {
  fetchedAt: number;
  payload: T;
}

const TRANSPARENT_PNG_1X1 = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='),
  (c) => c.charCodeAt(0)
);

const ALLOWED_LIFTRADAR_COUNTRIES = new Set([
  'fr', 'ch', 'at', 'it', 'de', 'es', 'ad', 'no', 'fi', 'se', 'sk', 'pl', 'cz', 'si', 'bg', 'gr', 'ro',
]);
const LIFTRADAR_SLUG_REGEX = /^[a-z0-9-]{2,80}$/;

const modelCache = new Map<string, CacheEntry<any>>();
const braCache = new Map<string, CacheEntry<any>>();
const dpobsCache = new Map<string, CacheEntry<any>>();
const slfMeasCache = new Map<string, CacheEntry<any>>();
const webcamCache = new Map<string, CacheEntry<any>>();
const pistesCache = new Map<string, CacheEntry<any>>();
const resortSearchCache = new Map<string, CacheEntry<any>>();
const tileCache = new Map<string, { fetchedAt: number; contentType: string; bytes: Uint8Array }>();
const skiDetailCache = new Map<string, { fetchedAt: number; etag: string | null; payload: any }>();

let skiStatusCache: CacheEntry<any> | null = null;
let skiradarFullCache: CacheEntry<Record<string, any>> | null = null;
let liftradarIndexCache: CacheEntry<any[]> | null = null;
let slfStationsCache: CacheEntry<any[]> | null = null;
let slfCaamlCache: CacheEntry<any> | null = null;
let euregioCaamlCache: CacheEntry<any> | null = null;
let meteoFranceOAuthCache: { token: string; expiresAt: number } | null = null;

const SKI_CACHE_TTL_MS = 60 * 1000;
const WEBCAM_CACHE_TTL_MS = 60 * 1000;

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T, maxSize = 200) {
  if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

function workerJson(
  request: Request,
  buildCorsHeaders: CorsHeadersBuilder,
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...buildCorsHeaders(request),
      'Content-Type': 'application/json; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computeAgeMinutes(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.round((Date.now() - ms) / 60000));
}

function normalizeText(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 8000,
  init: RequestInit = {}
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonSafe(
  url: string,
  timeoutMs = 8000,
  headers: Record<string, string> = {},
  noStore = false
): Promise<any | null> {
  try {
    const res = await fetchWithTimeout(url, timeoutMs, {
      cache: noStore ? 'no-store' : 'default',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'InstantMeteo/2.6',
        ...(noStore ? { 'Cache-Control': 'no-cache' } : {}),
        ...headers,
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function toBase64Ascii(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function toBase64UrlAscii(input: string): string {
  return toBase64Ascii(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getMeteoFranceAccessToken(env: MountainWorkerEnv): Promise<string | null> {
  if (env.METEOFRANCE_TOKEN?.trim()) {
    return env.METEOFRANCE_TOKEN.trim();
  }
  const clientId = env.METEOFRANCE_CLIENT_ID?.trim();
  const clientSecret = env.METEOFRANCE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const now = Date.now();
  if (meteoFranceOAuthCache && now < meteoFranceOAuthCache.expiresAt - 60000) {
    return meteoFranceOAuthCache.token;
  }

  try {
    const basic = toBase64Ascii(`${clientId}:${clientSecret}`);
    const res = await fetchWithTimeout('https://portail-api.meteofrance.fr/token', 6000, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    meteoFranceOAuthCache = {
      token: data.access_token,
      expiresAt: now + (Number(data.expires_in) || 3600) * 1000,
    };
    return meteoFranceOAuthCache.token;
  } catch {
    return null;
  }
}

function buildOpenMeteoUrl(params: URLSearchParams, env: MountainWorkerEnv): string {
  const omKey = env.OPEN_METEO_API_KEY?.trim();
  if (omKey) {
    params.set('apikey', omKey);
    return `https://customer-api.open-meteo.com/v1/forecast?${params.toString()}`;
  }
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

const DANGER_LABELS_FR: Record<number, string> = {
  1: '1/5 — Faible',
  2: '2/5 — Limité',
  3: '3/5 — Marqué',
  4: '4/5 — Fort',
  5: '5/5 — Très fort',
};

const PROBLEM_LABELS_FR: Record<string, string> = {
  new_snow: 'Neige fraîche',
  wind_slab: 'Plaques à vent',
  persistent_weak_layers: 'Sous-couche fragile persistante',
  wet_snow: 'Neige humide',
  gliding_snow: 'Avalanche de glissement',
};

function mapCaamlDangerToNum(val?: string | null): 1 | 2 | 3 | 4 | 5 | null {
  switch ((val || '').toLowerCase()) {
    case 'low':
      return 1;
    case 'moderate':
      return 2;
    case 'considerable':
      return 3;
    case 'high':
      return 4;
    case 'very_high':
      return 5;
    default:
      return null;
  }
}

function parseBraXmlBasic(xml: string, massifId: string, officialUrl: string) {
  const getAttr = (tag: string, attr: string): string | null => {
    const m = xml.match(new RegExp(`<${tag}[^>]*\\s${attr}=["']([^"']+)["']`, 'i'));
    return m ? m[1] : null;
  };
  const getTagText = (tag: string): string | null => {
    const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    return m
      ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      : null;
  };

  const risqueMaxStr = getAttr('RISQUE', 'RISQUEMAXI') || getAttr('CARTOUCHERISQUE', 'RISQUEMAXI');
  const dangerNum = risqueMaxStr ? Number(risqueMaxStr) : NaN;
  const dangerLevel = dangerNum >= 1 && dangerNum <= 5 ? (dangerNum as 1 | 2 | 3 | 4 | 5) : null;

  const altLimit = getAttr('RISQUE', 'ALTITUDE');
  const r1Str = getAttr('RISQUE', 'RISQUE1');
  const r2Str = getAttr('RISQUE', 'RISQUE2');
  const publishedAt = getAttr('BULLETINS_NEIGE_AVALANCHE', 'DATEBULLETIN') || getAttr('BRA', 'DATEBULLETIN');
  const validUntil = getAttr('BULLETINS_NEIGE_AVALANCHE', 'DATEVALIDITE') || getAttr('BRA', 'DATEVALIDITE');

  const bandRatings: Array<{
    dangerLevel: 1 | 2 | 3 | 4 | 5;
    dangerLabel: string;
    lowerBoundM: number | null;
    upperBoundM: number | null;
    period: string;
  }> = [];

  if (altLimit && r1Str && r2Str) {
    const altM = Number(altLimit);
    const r1 = Number(r1Str);
    const r2 = Number(r2Str);
    if (Number.isFinite(altM) && r1 >= 1 && r1 <= 5) {
      bandRatings.push({
        dangerLevel: r1 as 1 | 2 | 3 | 4 | 5,
        dangerLabel: DANGER_LABELS_FR[r1],
        lowerBoundM: null,
        upperBoundM: altM,
        period: 'all_day',
      });
    }
    if (Number.isFinite(altM) && r2 >= 1 && r2 <= 5) {
      bandRatings.push({
        dangerLevel: r2 as 1 | 2 | 3 | 4 | 5,
        dangerLabel: DANGER_LABELS_FR[r2],
        lowerBoundM: altM,
        upperBoundM: null,
        period: 'all_day',
      });
    }
  }

  const northSouthSnowByAltitude: Array<{ altitudeM: number; northCm: number | null; southCm: number | null }> = [];
  const nivMatches = xml.matchAll(/<NIVEAU\s+[^>]*ALTITUDE=["'](\d+)["'][^>]*>/gi);
  for (const match of nivMatches) {
    const tag = match[0];
    const altM = Number(match[1]);
    const nMatch = tag.match(/\bN=["'](-?\d+)["']/i);
    const sMatch = tag.match(/\bS=["'](-?\d+)["']/i);
    const northCm = nMatch && Number(nMatch[1]) >= 0 ? Number(nMatch[1]) : null;
    const southCm = sMatch && Number(sMatch[1]) >= 0 ? Number(sMatch[1]) : null;
    if (Number.isFinite(altM) && (northCm !== null || southCm !== null)) {
      northSouthSnowByAltitude.push({ altitudeM: altM, northCm, southCm });
    }
  }

  return {
    available: dangerLevel !== null,
    source: 'Météo-France (DonneesPubliquesBRA · Licence Ouverte 2.0)',
    regionId: massifId,
    regionName: getAttr('BULLETINS_NEIGE_AVALANCHE', 'MASSIF') || massifId,
    dangerLevel,
    dangerLabel: dangerLevel ? DANGER_LABELS_FR[dangerLevel] : null,
    subdivision: null,
    bandRatings,
    problems: [],
    highlights: getTagText('CHAPEAU'),
    comment: getTagText('COMMENTAIRE') || getTagText('SYNTHESE') || getTagText('CHAPEAU'),
    snowpackText: getTagText('TEXTE') || getTagText('QUALITE'),
    northSouthSnowByAltitude,
    publishedAt,
    validFrom: publishedAt,
    validUntil,
    ageMinutes: computeAgeMinutes(publishedAt),
    officialUrl,
  };
}

async function getLiftRadarIndexCached(force = false): Promise<any[]> {
  const now = Date.now();
  if (!force && liftradarIndexCache && now - liftradarIndexCache.fetchedAt < 15 * 60 * 1000) {
    return liftradarIndexCache.payload;
  }
  const raw = await fetchJsonSafe('https://liftradar.eu/json/index.json', 8000, {}, true);
  const list = Array.isArray(raw?.resorts) ? raw.resorts : Array.isArray(raw) ? raw : [];
  if (list.length > 0) {
    liftradarIndexCache = { fetchedAt: now, payload: list };
  }
  return list.length > 0 ? list : liftradarIndexCache?.payload || [];
}

async function fetchSkiradarLookup(force = false): Promise<Record<string, any>> {
  const now = Date.now();
  if (!force && skiradarFullCache && now - skiradarFullCache.fetchedAt < 2 * 60 * 1000) {
    return skiradarFullCache.payload;
  }
  const [srPage1, srPage2, srPage3] = await Promise.all([
    fetchJsonSafe('https://api.skiradar.fr/api/v1/geo-feed?niche=montagne&page=1', 4500, {}, true),
    fetchJsonSafe('https://api.skiradar.fr/api/v1/geo-feed?niche=montagne&page=2', 4500, {}, true),
    fetchJsonSafe('https://api.skiradar.fr/api/v1/geo-feed?niche=montagne&page=3', 4500, {}, true),
  ]);
  const skiradarBySlug: Record<string, any> = {};
  for (const pg of [srPage1, srPage2, srPage3]) {
    const items = Array.isArray(pg?.stations) ? pg.stations : Array.isArray(pg?.data) ? pg.data : [];
    for (const s of items) {
      const slug = String(s?.slug || s?.id || '').toLowerCase();
      if (!LIFTRADAR_SLUG_REGEX.test(slug)) continue;
      skiradarBySlug[slug] = {
        slug,
        nom: s.nom || s.name || slug,
        geo: s.geo || null,
        altitudes: s.altitudes || null,
        pistes: s.pistes || null,
        neige: s.neige || null,
        neigeObservee: s.neigeObservee || null,
        webcams: s.webcams || null,
        domaine: s.domaine || null,
        siteOfficiel: s.siteOfficiel || null,
        updatedAt: s.updatedAt || s.neige?.releveLe || null,
      };
    }
  }
  if (Object.keys(skiradarBySlug).length > 0) {
    skiradarFullCache = { fetchedAt: now, payload: skiradarBySlug };
  }
  return Object.keys(skiradarBySlug).length > 0 ? skiradarBySlug : skiradarFullCache?.payload || {};
}

function matchLiftRadarInIndex(lrIndex: any[], name: string, lat?: number, lon?: number) {
  const nName = normalizeText(name);
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    let best: any = null;
    let bestDist = Infinity;
    for (const lr of lrIndex) {
      if (!lr?.location) continue;
      const d = haversineKm(lat!, lon!, Number(lr.location.lat), Number(lr.location.lon));
      if (d < 5.5 && d < bestDist) {
        best = lr;
        bestDist = d;
      } else if (nName && d < 14) {
        const lName = normalizeText(lr.name || lr.id || '');
        if (lName && (lName.includes(nName) || nName.includes(lName)) && d < bestDist) {
          best = lr;
          bestDist = d;
        }
      }
    }
    if (best) return best;
  }
  if (nName) {
    return (
      lrIndex.find((lr: any) => {
        const lName = normalizeText(lr.name || lr.id || '');
        return lName === nName || (nName.length >= 4 && lName.includes(nName));
      }) || null
    );
  }
  return null;
}

const SKIRADAR_SLUG_ALIASES: Record<string, string[]> = {
  'grand-tourmalet': ['domaine-du-tourmalet', 'tourmalet'],
  'orcieres-merlette': ['orcieres-merlette-1850', 'orcieres'],
  'les-deux-alpes': ['les-2-alpes'],
  'saint-lary-soulan': ['saint-lary', 'st-lary-soulan'],
  'super-besse': ['besse-super-besse', 'super-besse'],
  'val-frejus': ['valfrejus'],
  'la-norma': ['la-norma'],
  pyragudes: ['peyragudes'],
  'courchevel-1850': ['courchevel'],
  'tignes-le-lac': ['tignes'],
  'val-d-isere': ['val-disere', 'val-d-isere'],
};

function matchSkiradarEntry(
  skiradarMap: Record<string, any>,
  id: string,
  name: string,
  lat?: number,
  lon?: number
) {
  if (id && skiradarMap[id]) return skiradarMap[id];
  if (id && SKIRADAR_SLUG_ALIASES[id]) {
    for (const alias of SKIRADAR_SLUG_ALIASES[id]) {
      if (skiradarMap[alias]) return skiradarMap[alias];
    }
  }
  const stripped = id ? id.replace(/-1850$|-2000$|-la-vanoise$/, '') : '';
  if (stripped && skiradarMap[stripped]) return skiradarMap[stripped];
  if (id && skiradarMap[`${id}-1850`]) return skiradarMap[`${id}-1850`];
  if (id && skiradarMap[`${id}-2000`]) return skiradarMap[`${id}-2000`];

  const nName = normalizeText(name || id);
  if (nName.length >= 3) {
    for (const entry of Object.values(skiradarMap)) {
      const sNom = normalizeText(entry?.nom || entry?.slug || '');
      if (sNom && sNom === nName) return entry;
    }
  }

  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    let best: any = null;
    let bestDist = Infinity;
    for (const entry of Object.values(skiradarMap)) {
      const gLat = Number(entry?.geo?.lat);
      const gLon = Number(entry?.geo?.lng ?? entry?.geo?.lon);
      if (Number.isFinite(gLat) && Number.isFinite(gLon)) {
        const d = haversineKm(lat!, lon!, gLat, gLon);
        if (d < 8 && d < bestDist) {
          best = entry;
          bestDist = d;
        }
      }
    }
    if (best) return best;
  }

  if (nName.length >= 3) {
    for (const entry of Object.values(skiradarMap)) {
      const sNom = normalizeText(entry?.nom || entry?.slug || '');
      if (sNom && (sNom.includes(nName) || nName.includes(sNom))) {
        return entry;
      }
    }
  }
  return null;
}

function decodeHtmlEntitiesBasic(input: string): string {
  return (input || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&rsquo;|&#39;|&apos;|&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&eacute;/g, 'é')
    .replace(/&egrave;/g, 'è')
    .replace(/&ecirc;/g, 'ê')
    .replace(/&agrave;/g, 'à')
    .replace(/&acirc;/g, 'â')
    .replace(/&ocirc;/g, 'ô')
    .replace(/&ucirc;/g, 'û')
    .replace(/&ccedil;/g, 'ç')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const lumiplanDetailCache = new Map<string, CacheEntry<{ slopes: any[]; lifts: any[] }>>();

async function fetchLumiplanBulletinDetails(
  sourceUrl: string | null | undefined,
  force = false
): Promise<{ slopes: any[]; lifts: any[] } | null> {
  if (!sourceUrl || !/^https?:\/\/bulletinv3\.lumiplan\.pro\/bulletin\.php/i.test(sourceUrl)) {
    return null;
  }
  const now = Date.now();
  const cached = lumiplanDetailCache.get(sourceUrl);
  if (!force && cached && now - cached.fetchedAt < 5 * 60 * 1000) {
    return cached.payload;
  }
  try {
    const res = await fetchWithTimeout(sourceUrl, 12000, {
      cache: 'no-store',
      headers: { 'User-Agent': 'InstantMeteo/2.6', Accept: 'text/html' },
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 400000);
    const chunks = html.split('<div class="POI_info"').slice(1);
    const slopes: any[] = [];
    const lifts: any[] = [];

    const mapSlopeType = (t: string): { difficulty: string; colour: string } | null => {
      switch (t) {
        case 'DOWNHILL_SKIING_GREEN':
          return { difficulty: 'novice', colour: 'green' };
        case 'DOWNHILL_SKIING_BLUE':
          return { difficulty: 'easy', colour: 'blue' };
        case 'DOWNHILL_SKIING_RED':
          return { difficulty: 'intermediate', colour: 'red' };
        case 'DOWNHILL_SKIING_BLACK':
          return { difficulty: 'advanced', colour: 'black' };
        case 'SNOWPARK_LINE_YELLOW':
          return { difficulty: 'snow_park', colour: 'yellow' };
        case 'FUN_ZONE_GREEN':
          return { difficulty: 'novice', colour: 'green' };
        default:
          return null;
      }
    };

    const mapLiftType = (t: string): string | null => {
      switch (t) {
        case 'TRAM':
          return 'cable_car';
        case 'GONDOLA':
          return 'gondola';
        case 'DETACHABLE_CHAIRLIFT':
        case 'CHAIRLIFT':
          return 'chair_lift';
        case 'SURFACE_LIFT':
          return 'drag_lift';
        case 'MAGIC_CARPET':
          return 'magic_carpet';
        case 'FUNICULAR':
          return 'funicular';
        default:
          return null;
      }
    };

    for (const rawChunk of chunks) {
      const chunk = rawChunk.slice(0, 1200);
      const typeCode = chunk.match(/image\/type\/([A-Z0-9_-]+)\.svg/i)?.[1]?.toUpperCase() || '';
      const nameRaw = chunk.match(/<span[^>]*class=["']nom["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] || '';
      const name = decodeHtmlEntitiesBasic(nameRaw);
      const etatCode = chunk.match(/image\/etats\/([a-z0-9_-]+)\.svg/i)?.[1]?.toLowerCase() || '';
      if (!name || !etatCode) continue;

      const status: 'open' | 'closed' | 'unknown' =
        etatCode === 'lp_runway_trail_opened'
          ? 'open'
          : /closed|out_period|on_hold|delayed/.test(etatCode)
          ? 'closed'
          : 'unknown';

      const slopeMeta = mapSlopeType(typeCode);
      if (slopeMeta) {
        slopes.push({
          id: `lp-s-${slopes.length + 1}`,
          name,
          difficulty: slopeMeta.difficulty,
          colour: slopeMeta.colour,
          status,
          lengthM: null,
          bottomM: null,
          topM: null,
        });
        continue;
      }
      const liftType = mapLiftType(typeCode);
      if (liftType) {
        lifts.push({
          id: `lp-l-${lifts.length + 1}`,
          name,
          type: liftType,
          status,
          lengthM: null,
          bottomM: null,
          topM: null,
        });
      }
    }

    if (slopes.length === 0 && lifts.length === 0) return null;
    const result = { slopes: slopes.slice(0, 600), lifts: lifts.slice(0, 300) };
    setBoundedCache(lumiplanDetailCache, sourceUrl, { fetchedAt: now, payload: result });
    return result;
  } catch {
    return null;
  }
}

function extractSkiradarBulletinFields(srEntry: any) {
  const neige = srEntry?.neige || null;
  if (!neige && !srEntry?.pistes) return null;

  const sStatut = String(neige?.statut || '').toLowerCase();
  const slopesOpen = typeof neige?.pistesOuvertes === 'number' ? neige.pistesOuvertes : null;
  const slopesTotal = typeof neige?.pistesTotal === 'number' ? neige.pistesTotal : null;
  const liftsOpen = typeof neige?.remonteesOuvertes === 'number' ? neige.remonteesOuvertes : null;
  const liftsTotal = typeof neige?.remonteesTotal === 'number' ? neige.remonteesTotal : null;

  let status: 'open' | 'closed' | 'no_report' = 'no_report';
  if ((slopesOpen !== null && slopesOpen > 0) || (liftsOpen !== null && liftsOpen > 0)) {
    status = 'open';
  } else if (/ouvert|partiel|open/.test(sStatut)) {
    status = 'open';
  } else if (/ferm|closed/.test(sStatut)) {
    status = 'closed';
  }

  const parNiveau = neige?.pistesParNiveau || null;
  let slopesByDifficulty: any = null;
  if (parNiveau && (parNiveau.vertes || parNiveau.bleues || parNiveau.rouges || parNiveau.noires)) {
    const vOpen = typeof parNiveau.vertes?.ouvertes === 'number' ? parNiveau.vertes.ouvertes : 0;
    const vTot = typeof parNiveau.vertes?.total === 'number' ? parNiveau.vertes.total : 0;
    const bOpen = typeof parNiveau.bleues?.ouvertes === 'number' ? parNiveau.bleues.ouvertes : 0;
    const bTot = typeof parNiveau.bleues?.total === 'number' ? parNiveau.bleues.total : 0;
    const rOpen = typeof parNiveau.rouges?.ouvertes === 'number' ? parNiveau.rouges.ouvertes : null;
    const rTot = typeof parNiveau.rouges?.total === 'number' ? parNiveau.rouges.total : null;
    const nOpen = typeof parNiveau.noires?.ouvertes === 'number' ? parNiveau.noires.ouvertes : null;
    const nTot = typeof parNiveau.noires?.total === 'number' ? parNiveau.noires.total : null;

    const hasEasy = parNiveau.vertes || parNiveau.bleues;
    slopesByDifficulty = {
      easy: hasEasy ? { open: vOpen + bOpen, total: vTot + bTot, open_km: null, total_km: null } : null,
      intermediate:
        rOpen !== null || rTot !== null
          ? { open: rOpen ?? 0, total: rTot ?? 0, open_km: null, total_km: null }
          : null,
      difficult:
        nOpen !== null || nTot !== null
          ? { open: nOpen ?? 0, total: nTot ?? 0, open_km: null, total_km: null }
          : null,
      other: null,
    };
  }

  const totalKm = typeof srEntry?.pistes?.km === 'number' ? srEntry.pistes.km : null;
  const slopes =
    slopesOpen !== null || slopesTotal !== null || totalKm !== null
      ? { open: slopesOpen, total: slopesTotal, open_km: null, total_km: totalKm }
      : null;
  const lifts =
    liftsOpen !== null || liftsTotal !== null ? { open: liftsOpen, total: liftsTotal } : null;

  const snow =
    typeof neige?.basCm === 'number' || typeof neige?.hautCm === 'number'
      ? {
          base_cm: typeof neige?.basCm === 'number' ? Math.round(neige.basCm) : null,
          summit_cm: typeof neige?.hautCm === 'number' ? Math.round(neige.hautCm) : null,
          last_snowfall_date: neige?.derniereChute || null,
        }
      : null;

  return {
    status,
    slopes,
    lifts,
    slopes_by_difficulty: slopesByDifficulty,
    snow,
    checked_at: neige?.releveLe || srEntry?.updatedAt || null,
    website: neige?.sourceUrl || srEntry?.siteOfficiel || null,
    sourceLabel: neige?.declarant || neige?.editeur || 'ANMSM / Domaines skiables',
  };
}

function reconcileSkiStatusWithSkiradar(
  base: {
    status: string;
    slopes: any;
    slopes_by_difficulty?: any;
    lifts: any;
    snow: any;
    details?: { slopes: any[]; lifts: any[] } | null;
    checked_at?: string | null;
    website?: string | null;
    credit?: string;
  },
  srEntry: any,
  lumiplanDetails: { slopes: any[]; lifts: any[] } | null = null
) {
  const sr = extractSkiradarBulletinFields(srEntry);
  const hasDetails = Boolean(base.details && (base.details.slopes?.length > 0 || base.details.lifts?.length > 0));
  const effectiveDetails = hasDetails ? base.details! : lumiplanDetails;

  const lpSlopesOpen = lumiplanDetails ? lumiplanDetails.slopes.filter((s) => s.status === 'open').length : null;
  const lpSlopesTot = lumiplanDetails && lumiplanDetails.slopes.length > 0 ? lumiplanDetails.slopes.length : null;
  const lpLiftsOpen = lumiplanDetails ? lumiplanDetails.lifts.filter((l) => l.status === 'open').length : null;
  const lpLiftsTot = lumiplanDetails && lumiplanDetails.lifts.length > 0 ? lumiplanDetails.lifts.length : null;

  const baseHasOpenCounts =
    typeof base.slopes?.open === 'number' || typeof base.lifts?.open === 'number';
  const srReportsOpen =
    sr?.status === 'open' ||
    (typeof sr?.slopes?.open === 'number' && sr.slopes.open > 0) ||
    (typeof sr?.lifts?.open === 'number' && sr.lifts.open > 0);
  const lpReportsOpen = (lpSlopesOpen ?? 0) > 0 || (lpLiftsOpen ?? 0) > 0;

  const shouldOverrideWithSr =
    Boolean(sr) &&
    (base.status === 'no_report' ||
      !baseHasOpenCounts ||
      (base.status === 'closed' && srReportsOpen));

  let nextStatus = base.status;
  if (shouldOverrideWithSr && sr && sr.status !== 'no_report') {
    nextStatus = sr.status;
  } else if ((nextStatus === 'no_report' || nextStatus === 'closed') && lpReportsOpen) {
    nextStatus = 'open';
  }

  const baseSlopesZeroWhileLiveOpen =
    (base.slopes?.open ?? 0) === 0 && ((sr?.slopes?.open ?? 0) > 0 || (lpSlopesOpen ?? 0) > 0);
  const baseLiftsZeroWhileLiveOpen =
    (base.lifts?.open ?? 0) === 0 && ((sr?.lifts?.open ?? 0) > 0 || (lpLiftsOpen ?? 0) > 0);

  const mergeSlopes = () => {
    if (
      base.slopes &&
      typeof base.slopes.open === 'number' &&
      !(base.status === 'closed' && srReportsOpen) &&
      !baseSlopesZeroWhileLiveOpen
    ) {
      return {
        ...base.slopes,
        total_km: base.slopes.total_km ?? sr?.slopes?.total_km ?? null,
      };
    }
    if (
      sr?.slopes &&
      ((sr.slopes.open ?? 0) > 0 ||
        (typeof sr.slopes.open === 'number' && (lpSlopesOpen ?? 0) === 0) ||
        typeof sr.slopes.total === 'number')
    ) {
      const useLpSlopesOpen = (sr.slopes.open ?? 0) === 0 && (lpSlopesOpen ?? 0) > 0;
      return {
        open: useLpSlopesOpen ? lpSlopesOpen : sr.slopes.open ?? lpSlopesOpen,
        total: sr.slopes.total ?? base.slopes?.total ?? lpSlopesTot,
        open_km: base.slopes?.open_km ?? null,
        total_km: base.slopes?.total_km ?? sr.slopes.total_km ?? null,
      };
    }
    if (lpSlopesTot !== null) {
      return {
        open: lpSlopesOpen,
        total: base.slopes?.total ?? lpSlopesTot,
        open_km: null,
        total_km: base.slopes?.total_km ?? null,
      };
    }
    return base.slopes || null;
  };

  const mergeLifts = () => {
    if (
      base.lifts &&
      typeof base.lifts.open === 'number' &&
      !(base.status === 'closed' && srReportsOpen) &&
      !baseLiftsZeroWhileLiveOpen
    ) {
      return base.lifts;
    }
    if (
      sr?.lifts &&
      ((sr.lifts.open ?? 0) > 0 ||
        (typeof sr.lifts.open === 'number' && (lpLiftsOpen ?? 0) === 0) ||
        typeof sr.lifts.total === 'number')
    ) {
      const useLpLiftsOpen = (sr.lifts.open ?? 0) === 0 && (lpLiftsOpen ?? 0) > 0;
      return {
        open: useLpLiftsOpen ? lpLiftsOpen : sr.lifts.open ?? lpLiftsOpen,
        total: sr.lifts.total ?? base.lifts?.total ?? lpLiftsTot,
      };
    }
    if (lpLiftsTot !== null) {
      return {
        open: lpLiftsOpen,
        total: base.lifts?.total ?? lpLiftsTot,
      };
    }
    return base.lifts || null;
  };

  const baseHasSnow =
    typeof base.snow?.valley_cm === 'number' ||
    typeof base.snow?.base_cm === 'number' ||
    typeof base.snow?.mountain_cm === 'number' ||
    typeof base.snow?.summit_cm === 'number';
  const nextSnow = baseHasSnow ? base.snow : sr?.snow || base.snow || null;

  const nextDiff = base.slopes_by_difficulty || sr?.slopes_by_difficulty || null;
  const usedSr =
    shouldOverrideWithSr ||
    baseSlopesZeroWhileLiveOpen ||
    baseLiftsZeroWhileLiveOpen ||
    (!baseHasSnow && Boolean(sr?.snow)) ||
    (!base.slopes_by_difficulty && Boolean(sr?.slopes_by_difficulty));
  let credit = base.credit || 'LiftRadar (liftradar.eu) · CC BY 4.0';
  if (usedSr && !credit.includes('SkiRadar')) {
    credit = credit.includes('LiftRadar')
      ? `LiftRadar + SkiRadar (${sr?.sourceLabel || 'ANMSM'})`
      : `SkiRadar (${sr?.sourceLabel || 'ANMSM / Domaines skiables'})`;
  }
  if (!hasDetails && lumiplanDetails) {
    credit = `${credit} · Lumiplan`;
  }

  return {
    status: nextStatus === 'open' || nextStatus === 'closed' ? nextStatus : 'no_report',
    slopes: mergeSlopes(),
    slopes_by_difficulty: nextDiff,
    lifts: mergeLifts(),
    snow: nextSnow,
    details: effectiveDetails || null,
    checked_at: (usedSr && sr?.checked_at) || base.checked_at || sr?.checked_at || new Date().toISOString(),
    website: base.website || sr?.website || null,
    credit,
  };
}

function extractImageMetaFromTimestampedUrl(imgUrl: string | null): { updatedAt: string; ageMinutes: number } {
  const nowMs = Date.now();
  if (imgUrl) {
    // Skaping: .../2026/12/15/large/09-50.jpg
    const skapingM = imgUrl.match(/\/(\d{4})\/(\d{2})\/(\d{2})\/(?:large|medium|original|full)\/(\d{2})-(\d{2})\./i);
    if (skapingM) {
      const isoGuess = `${skapingM[1]}-${skapingM[2]}-${skapingM[3]}T${skapingM[4]}:${skapingM[5]}:00`;
      const ms = Date.parse(isoGuess);
      if (Number.isFinite(ms)) {
        // Handle CET/UTC hour offset conservatively so age is never inflated > 90m for live cams
        const diffUtc = Math.round((nowMs - ms) / 60000);
        const adjDiff = diffUtc < -30 ? diffUtc + 60 : diffUtc > 55 && diffUtc < 120 ? diffUtc - 60 : diffUtc;
        if (adjDiff >= 0 && adjDiff <= 180) {
          return { updatedAt: new Date(nowMs - adjDiff * 60000).toISOString(), ageMinutes: adjDiff };
        }
      }
    }
    // Roundshot: .../2026-12-15/10-00-00/...
    const rsM = imgUrl.match(/\/(\d{4}-\d{2}-\d{2})\/(\d{2})-(\d{2})-(\d{2})\//);
    if (rsM) {
      const ms = Date.parse(`${rsM[1]}T${rsM[2]}:${rsM[3]}:${rsM[4]}`);
      if (Number.isFinite(ms)) {
        const diffUtc = Math.round((nowMs - ms) / 60000);
        const adjDiff = diffUtc < -30 ? diffUtc + 60 : diffUtc > 55 && diffUtc < 120 ? diffUtc - 60 : diffUtc;
        if (adjDiff >= 0 && adjDiff <= 180) {
          return { updatedAt: new Date(nowMs - adjDiff * 60000).toISOString(), ageMinutes: adjDiff };
        }
      }
    }
  }
  return { updatedAt: new Date(nowMs).toISOString(), ageMinutes: 1 };
}

function extractElevationFromTitle(title: string): number | null {
  const m = title.match(/\b([1-4]\d{3})\s*m\b/i);
  if (!m) return null;
  const val = Number(m[1]);
  return val >= 500 && val <= 4900 ? val : null;
}

const FRENCH_MASSIF_CENTROIDS: Array<{
  id: string;
  name: string;
  lat: number;
  lon: number;
  urlSlug: string;
  isInternal: boolean;
}> = [
  { id: 'FR-01', name: 'Chablais', lat: 46.22, lon: 6.72, urlSlug: 'alpes-du-nord/chablais', isInternal: false },
  { id: 'FR-02', name: 'Aravis', lat: 45.92, lon: 6.45, urlSlug: 'alpes-du-nord/aravis', isInternal: false },
  { id: 'FR-03', name: 'Mont-Blanc', lat: 45.88, lon: 6.84, urlSlug: 'alpes-du-nord/mont-blanc', isInternal: true },
  { id: 'FR-07', name: 'Beaufortain', lat: 45.72, lon: 6.58, urlSlug: 'alpes-du-nord/beaufortain', isInternal: false },
  { id: 'FR-08', name: 'Belledonne', lat: 45.22, lon: 6.02, urlSlug: 'alpes-du-nord/belledonne', isInternal: false },
  { id: 'FR-09', name: 'Haute-Tarentaise', lat: 45.56, lon: 6.92, urlSlug: 'alpes-du-nord/haute-tarentaise', isInternal: true },
  { id: 'FR-10', name: 'Vanoise', lat: 45.38, lon: 6.66, urlSlug: 'alpes-du-nord/vanoise', isInternal: true },
  { id: 'FR-11', name: 'Vercors', lat: 45.05, lon: 5.52, urlSlug: 'alpes-du-nord/vercors', isInternal: false },
  { id: 'FR-12', name: 'Grandes-Rousses', lat: 45.12, lon: 6.12, urlSlug: 'alpes-du-nord/grandes-rousses', isInternal: true },
  { id: 'FR-13', name: 'Maurienne', lat: 45.24, lon: 6.26, urlSlug: 'alpes-du-nord/maurienne', isInternal: true },
  { id: 'FR-14', name: 'Thabor', lat: 45.10, lon: 6.56, urlSlug: 'alpes-du-nord/thabor', isInternal: true },
  { id: 'FR-15', name: 'Oisans', lat: 44.98, lon: 6.18, urlSlug: 'alpes-du-nord/oisans', isInternal: true },
  { id: 'FR-16', name: 'Pelvoux', lat: 44.92, lon: 6.46, urlSlug: 'alpes-du-sud/pelvoux', isInternal: true },
  { id: 'FR-18', name: 'Champsaur', lat: 44.70, lon: 6.30, urlSlug: 'alpes-du-sud/champsaur', isInternal: true },
  { id: 'FR-19', name: 'Parpaillon', lat: 44.58, lon: 6.65, urlSlug: 'alpes-du-sud/parpaillon', isInternal: true },
  { id: 'FR-20', name: 'Ubaye', lat: 44.40, lon: 6.68, urlSlug: 'alpes-du-sud/ubaye', isInternal: true },
  { id: 'FR-23', name: 'Mercantour', lat: 44.18, lon: 7.15, urlSlug: 'alpes-du-sud/mercantour', isInternal: true },
  { id: 'FR-66', name: 'Haute-Bigorre', lat: 42.89, lon: 0.08, urlSlug: 'pyrenees/haute-bigorre', isInternal: false },
  { id: 'FR-67', name: 'Aure-Louron', lat: 42.80, lon: 0.34, urlSlug: 'pyrenees/aure-louron', isInternal: true },
  { id: 'FR-68', name: 'Luchonnais', lat: 42.78, lon: 0.56, urlSlug: 'pyrenees/luchonnais', isInternal: false },
  { id: 'FR-71', name: 'Haute-Ariège', lat: 42.68, lon: 1.78, urlSlug: 'pyrenees/haute-ariege', isInternal: false },
  { id: 'FR-73', name: 'Capcir-Puymorens', lat: 42.58, lon: 2.02, urlSlug: 'pyrenees/capcir-puymorens', isInternal: true },
  { id: 'FR-74', name: 'Cerdagne-Canigou', lat: 42.50, lon: 2.08, urlSlug: 'pyrenees/cerdagne-canigou', isInternal: true },
];

function inferMassifForCoord(lat: number, lon: number, countryCode: string) {
  if (
    countryCode === 'FR' &&
    ((lat >= 43.8 && lat <= 46.5 && lon >= 5.2 && lon <= 7.7) ||
      (lat >= 42.2 && lat <= 43.2 && lon >= -1.8 && lon <= 3.0))
  ) {
    let best = FRENCH_MASSIF_CENTROIDS[0];
    let bestDist = Infinity;
    for (const m of FRENCH_MASSIF_CENTROIDS) {
      const d = haversineKm(lat, lon, m.lat, m.lon);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    if (bestDist <= 60) {
      return {
        massifBeraId: best.id,
        massifBeraName: best.name,
        officialBulletinUrl: `https://meteofrance.com/meteo-montagne/${best.urlSlug}`,
        isInternalMassif: best.isInternal,
      };
    }
  }
  if (countryCode === 'CH') {
    return {
      massifBeraId: 'CH-4115',
      massifBeraName: 'Suisse (SLF)',
      officialBulletinUrl: 'https://www.slf.ch/fr/bulletin-davalanches-et-situation-nivologique/',
      isInternalMassif: true,
    };
  }
  if (countryCode === 'AT') {
    return {
      massifBeraId: 'AT-07',
      massifBeraName: 'Tyrol (Euregio)',
      officialBulletinUrl: 'https://avalanche.report/bulletin/latest',
      isInternalMassif: true,
    };
  }
  return {
    massifBeraId: undefined,
    massifBeraName: undefined,
    officialBulletinUrl: undefined,
    isInternalMassif: false,
  };
}

function mapEuroRegion(countryCode: string, lat: number): string {
  if (countryCode === 'FR') {
    if (lat < 43.4) return 'FRANCE_PYRENEES';
    if (lat < 44.95) return 'FRANCE_ALPES_SUD';
    return 'FRANCE_ALPES_NORD';
  }
  if (countryCode === 'CH') return 'SUISSE';
  if (countryCode === 'AT' || countryCode === 'DE') return 'AUTRICHE_ALLEMAGNE';
  if (countryCode === 'IT') return 'ITALIE';
  if (countryCode === 'ES' || countryCode === 'AD') return 'ESPAGNE_ANDORRE';
  if (['NO', 'SE', 'FI', 'SK', 'PL', 'CZ', 'SI', 'BG', 'RO'].includes(countryCode)) {
    return 'SCANDINAVIE_EUROPE_EST';
  }
  return 'MONDE';
}

function computeGeoCentroid(geometry: any): { lat: number; lon: number } | null {
  if (!geometry || !geometry.type || !geometry.coordinates) return null;
  if (geometry.type === 'Point') {
    return { lon: Number(geometry.coordinates[0]), lat: Number(geometry.coordinates[1]) };
  }
  const pts: Array<[number, number]> = [];
  const collect = (arr: any) => {
    if (!Array.isArray(arr) || arr.length === 0) return;
    if (typeof arr[0] === 'number' && typeof arr[1] === 'number') {
      pts.push([arr[0], arr[1]]);
    } else {
      for (const sub of arr) collect(sub);
    }
  };
  collect(geometry.coordinates);
  if (pts.length === 0) return null;
  const sum = pts.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
  return { lon: sum[0] / pts.length, lat: sum[1] / pts.length };
}

function canonicalizeWebcamCandidate(rawUrl: string) {
  const cleaned = rawUrl.replace(/#.*$/, '');
  if (/skaping\.com/i.test(cleaned)) {
    const noEmbed = cleaned.replace(/\/embed\/?(?=$|\?)/i, '').replace(/\/+$/, '');
    let segs = 0;
    try {
      segs = new URL(noEmbed).pathname.split('/').filter(Boolean).length;
    } catch {
      segs = 0;
    }
    return {
      canonicalUrl: noEmbed,
      embedUrl: `${noEmbed.split('?')[0].replace(/\/+$/, '')}/embed`,
      isSkapingStationRoot: segs < 2,
    };
  }
  return {
    canonicalUrl: cleaned,
    embedUrl: cleaned,
    isSkapingStationRoot: false,
  };
}

function extractLinksFromHtmlForWebcams(rawHtml: string, baseUrl: string) {
  // Normalize escaped JSON URLs like https:\/\/www.skaping.com\/...
  const html = rawHtml.replace(/\\\//g, '/').replace(/&amp;/g, '&');
  const camProviderRe =
    /https?:\/\/[^\s"'<>\\]+(?:skaping\.com|roundshot\.com|webcam-hd\.com|panomax\.com|viewsurf\.com|feratel\.com|trinum\.com|vision-environnement\.com)[^\s"'<>\\]*/gi;
  const directImgRe =
    /https?:\/\/[^\s"'<>\\]+(?:skaping\.com|roundshot|webcam|livecam|snap|panorama|viewsurf|trinum)[^\s"'<>\\]*\.(?:jpg|jpeg|png|webp)(?:\?[^\s"'<>\\]*)?/gi;

  const embeds: string[] = [];
  const images: string[] = [];
  const subPages: string[] = [];

  const iframeMatches = [...html.matchAll(/<iframe[^>]+(?:src|data-src)=["']([^"']+)["']/gi)].map((m) => m[1]);
  for (const src of iframeMatches) {
    if (/(?:skaping|roundshot|webcam-hd|panomax|viewsurf|feratel|trinum|vision-environnement)/i.test(src)) {
      embeds.push(src);
    }
  }

  const providerMatches = html.match(camProviderRe) || [];
  for (const u of providerMatches) {
    const clean = u.replace(/['"),;\]]+$/, '');
    const pathPart = clean.replace(/^https?:\/\/[^/]+/i, '');
    const isSubdomainCam = /^https?:\/\/(?!www\.)[a-z0-9-]+\.(?:roundshot|skaping|panomax|viewsurf)\./i.test(clean);
    if (
      !/(?:\.js|\.css|\.svg|\.woff|googletagmanager|google-analytics|facebook|youtube|wp-content\/themes|schema\.org)/i.test(
        clean
      ) &&
      !/(?:roundshot\.com\/cams\/|skaping\.(?:s3|com\/.+\.(?:jpg|jpeg|png|webp)))/i.test(clean) &&
      ((pathPart.length > 2 && pathPart !== '/') || isSubdomainCam) &&
      clean.length > 22
    ) {
      embeds.push(clean);
    }
  }

  const imgMatches = html.match(directImgRe) || [];
  for (const img of imgMatches) {
    const clean = img.replace(/['"),;\]]+$/, '');
    if (!/(?:logo|icon|favicon|sprite|wp-content\/uploads\/\d+\/\d+\/webcam)/i.test(clean)) {
      images.push(clean);
    }
  }

  // Sub-page webcam links on official resort domain
  try {
    const baseHost = new URL(baseUrl).hostname.replace(/^www\./i, '');
    const hrefMatches = [...html.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1]);
    for (const href of hrefMatches) {
      if (/webcam|livecam|camera/i.test(href) && !/\.(css|js|png|jpg|svg|pdf|xml|json)$/i.test(href)) {
        try {
          const resolved = new URL(href, baseUrl);
          if (resolved.hostname.replace(/^www\./i, '') === baseHost && resolved.href !== baseUrl) {
            subPages.push(resolved.href);
          }
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }

  return { embeds, images, subPages };
}

async function resolveIframePreviewAndTitle(targetUrl: string, fallbackTitle: string) {
  try {
    const res = await fetchWithTimeout(targetUrl, 4500, {
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; InstantMeteo/2.6)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return { previewUrl: null, title: fallbackTitle };
    const html = (await res.text()).slice(0, 80000);
    const ogImg =
      html.match(/<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i)?.[1] ||
      html.match(/<meta[^>]+(?:property|name)=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      null;
    const ogTitle =
      html.match(/<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<title>([^<]{3,90})<\/title>/i)?.[1] ||
      null;

    let resolvedImg: string | null = null;
    if (ogImg && !ogImg.includes('logo') && !ogImg.endsWith('.svg')) {
      try {
        resolvedImg = new URL(ogImg, targetUrl).href;
      } catch {
        resolvedImg = null;
      }
    }
    const cleanTitle = ogTitle
      ? ogTitle.replace(/\s*[-|–]\s*(Skaping|Roundshot|Webcam-HD|Viewsurf|Panomax).*$/i, '').trim()
      : fallbackTitle;
    return { previewUrl: resolvedImg, title: cleanTitle || fallbackTitle };
  } catch {
    return { previewUrl: null, title: fallbackTitle };
  }
}

async function discoverOfficialResortWebcams(
  resortName: string,
  officialWebcamsUrl: string,
  websiteUrl: string,
  skiradarSlug: string | null = null
) {
  const candidatePages: string[] = [];
  if (officialWebcamsUrl && /^https?:\/\//i.test(officialWebcamsUrl)) {
    candidatePages.push(officialWebcamsUrl);
  }
  if (websiteUrl && /^https?:\/\//i.test(websiteUrl)) {
    try {
      const origin = new URL(websiteUrl).origin;
      for (const p of [
        `${origin}/webcams/`,
        `${origin}/webcams`,
        `${origin}/fr/webcams/`,
        `${origin}/fr/webcams`,
        `${origin}/domaine-skiable/webcams`,
      ]) {
        if (!candidatePages.includes(p)) candidatePages.push(p);
      }
    } catch {
      // ignore
    }
  }

  let resolvedPageUrl: string | null = officialWebcamsUrl || websiteUrl || null;
  const foundEmbeds: string[] = [];
  const foundImages: string[] = [];
  const discoveredSubPages: string[] = [];

  for (const pageUrl of candidatePages.slice(0, 4)) {
    try {
      const res = await fetchWithTimeout(pageUrl, 4500, {
        cache: 'no-store',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; InstantMeteo/2.6)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!res.ok) continue;
      const finalUrl = res.url || pageUrl;
      const html = (await res.text()).slice(0, 320000);
      if (!resolvedPageUrl) resolvedPageUrl = finalUrl;
      const parsed = extractLinksFromHtmlForWebcams(html, finalUrl);
      foundEmbeds.push(...parsed.embeds);
      foundImages.push(...parsed.images);
      discoveredSubPages.push(...parsed.subPages);
      if (foundEmbeds.length > 0 || foundImages.length > 0) break;
    } catch {
      // try next
    }
  }

  if (foundEmbeds.length === 0 && foundImages.length === 0 && discoveredSubPages.length > 0) {
    const uniqueSub = Array.from(new Set(discoveredSubPages)).slice(0, 3);
    for (const subUrl of uniqueSub) {
      try {
        const res = await fetchWithTimeout(subUrl, 4500, {
          cache: 'no-store',
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; InstantMeteo/2.6)',
            Accept: 'text/html,application/xhtml+xml',
          },
        });
        if (!res.ok) continue;
        const html = (await res.text()).slice(0, 320000);
        const subFinalUrl = res.url || subUrl;
        if (!officialWebcamsUrl) resolvedPageUrl = subFinalUrl;
        const parsed = extractLinksFromHtmlForWebcams(html, subFinalUrl);
        foundEmbeds.push(...parsed.embeds);
        foundImages.push(...parsed.images);
        if (foundEmbeds.length > 0 || foundImages.length > 0) break;
      } catch {
        // ignore
      }
    }
  }

  // Fallback fiable pour les stations françaises : annuaire SkiRadar indexant directement Skaping / Roundshot / Panomax / Viewsurf
  if (foundEmbeds.length < 2 && skiradarSlug) {
    const srStationUrl = `https://skiradar.fr/stations/${skiradarSlug}`;
    try {
      const res = await fetchWithTimeout(srStationUrl, 5000, {
        cache: 'no-store',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; InstantMeteo/2.6)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (res.ok) {
        const html = (await res.text()).slice(0, 360000);
        const parsed = extractLinksFromHtmlForWebcams(html, srStationUrl);
        foundEmbeds.push(...parsed.embeds);
        foundImages.push(...parsed.images);
        if (!resolvedPageUrl) resolvedPageUrl = srStationUrl;
      }
    } catch {
      // ignore
    }
  }

  if (foundEmbeds.length === 0 && foundImages.length === 0) {
    return { resolvedPageUrl, cams: [] as any[] };
  }

  const dedupMap = new Map<string, { canonicalUrl: string; embedUrl: string; isSkapingStationRoot: boolean }>();
  for (const rawEmbed of foundEmbeds) {
    const cand = canonicalizeWebcamCandidate(rawEmbed);
    if (!dedupMap.has(cand.canonicalUrl)) {
      dedupMap.set(cand.canonicalUrl, cand);
    }
  }
  const allCands = Array.from(dedupMap.values());
  const specificCands = allCands.filter((c) => !c.isSkapingStationRoot);
  const chosenCands = (specificCands.length > 0 ? specificCands : allCands).slice(0, 8);

  const resolvedEmbeds = await Promise.all(
    chosenCands.map(async (cand, idx) => {
      const { canonicalUrl, embedUrl } = cand;
      const provider = /skaping/i.test(canonicalUrl)
        ? 'Skaping'
        : /roundshot/i.test(canonicalUrl)
        ? 'Roundshot'
        : /webcam-hd/i.test(canonicalUrl)
        ? 'Webcam HD'
        : /viewsurf/i.test(canonicalUrl)
        ? 'Viewsurf'
        : /panomax/i.test(canonicalUrl)
        ? 'Panomax'
        : /feratel/i.test(canonicalUrl)
        ? 'Feratel'
        : /vision-environnement/i.test(canonicalUrl)
        ? 'Vision-Environnement'
        : 'Webcam Station';

      const slugLabel = canonicalUrl
        .split('?')[0]
        .replace(/\/+$/, '')
        .split('/')
        .pop()
        ?.replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

      const fallbackTitle =
        slugLabel && slugLabel.length > 2 && !/^\d+$/.test(slugLabel)
          ? `${resortName.split('(')[0].trim()} · ${slugLabel}`
          : `Webcam ${resortName.split('(')[0].trim()} #${idx + 1}`;

      const meta = await resolveIframePreviewAndTitle(canonicalUrl, fallbackTitle);
      const timing = extractImageMetaFromTimestampedUrl(meta.previewUrl);
      const elev = extractElevationFromTitle(meta.title);

      return {
        id: `official-embed-${idx}-${toBase64UrlAscii(canonicalUrl).slice(0, 12)}`,
        title: meta.title,
        provider,
        elevationM: elev,
        direction: null,
        previewUrl: meta.previewUrl,
        fullUrl: meta.previewUrl,
        playerUrl: canonicalUrl,
        embedUrl,
        updatedAt: timing.updatedAt,
        ageMinutes: timing.ageMinutes,
        licenseCredit: `${provider} · Diffusion officielle station`,
        nature: 'PANORAMA_EMBED',
      };
    })
  );

  const validEmbeds = resolvedEmbeds.filter((c) => Boolean(c.previewUrl) || Boolean(c.embedUrl));
  const seenPreviewUrls = new Set(validEmbeds.map((c) => c.previewUrl).filter(Boolean));
  const extraImages = Array.from(new Set(foundImages))
    .filter((imgUrl) => !seenPreviewUrls.has(imgUrl))
    .slice(0, Math.max(0, 8 - validEmbeds.length))
    .map((imgUrl, idx) => {
      const timing = extractImageMetaFromTimestampedUrl(imgUrl);
      return {
        id: `official-img-${idx}-${toBase64UrlAscii(imgUrl).slice(0, 10)}`,
        title: `Webcam ${resortName.split('(')[0].trim()} #${validEmbeds.length + idx + 1}`,
        provider: 'Station officielle',
        elevationM: null,
        direction: null,
        previewUrl: imgUrl,
        fullUrl: imgUrl,
        playerUrl: resolvedPageUrl,
        embedUrl: null,
        updatedAt: timing.updatedAt,
        ageMinutes: timing.ageMinutes,
        licenseCredit: 'Office du Tourisme / Domaine skiable',
        nature: 'WEBCAM_LIVE',
      };
    });

  return { resolvedPageUrl, cams: [...validEmbeds, ...extraImages] };
}

const DIFFICULTY_META: Record<
  string,
  { label: string; color: string; bucket: 'green' | 'blue' | 'red' | 'black' | 'other' }
> = {
  novice: { label: 'Verte (Débutant)', color: '#22c55e', bucket: 'green' },
  easy: { label: 'Bleue (Facile)', color: '#2563eb', bucket: 'blue' },
  intermediate: { label: 'Rouge (Intermédiaire)', color: '#ef4444', bucket: 'red' },
  advanced: { label: 'Noire (Difficile)', color: '#0f172a', bucket: 'black' },
  expert: { label: 'Noire (Expert)', color: '#0f172a', bucket: 'black' },
  freeride: { label: 'Freeride / Hors-piste', color: '#a855f7', bucket: 'black' },
  extreme: { label: 'Extrême', color: '#0f172a', bucket: 'black' },
};

const ACTIVITY_META: Record<string, { label: string; color: string }> = {
  downhill: { label: 'Ski alpin & Snowboard', color: '#2563eb' },
  nordic: { label: 'Ski de fond / Nordique', color: '#06b6d4' },
  skitour: { label: 'Ski de randonnée', color: '#a855f7' },
  freeride: { label: 'Freeride / Hors-piste', color: '#ec4899' },
  snow_park: { label: 'Snowpark / Freestyle', color: '#f97316' },
  sled: { label: 'Luge', color: '#f59e0b' },
  hike: { label: 'Raquettes & Piétons', color: '#eab308' },
  sleigh: { label: 'Traîneau & Balade', color: '#d97706' },
  fatbike: { label: 'Fatbike / VTT neige', color: '#14b8a6' },
  ski_jump: { label: 'Tremplin de saut', color: '#38bdf8' },
  playground: { label: 'Jardin des neiges', color: '#22c55e' },
  connection: { label: 'Liaison domaine', color: '#64748b' },
  ice_skate: { label: 'Patinage / Glace', color: '#38bdf8' },
  novice: { label: 'Espace débutant', color: '#22c55e' },
};

const GROOMING_LABELS: Record<string, string> = {
  classic: 'Classique (alternatif)',
  skating: 'Skating (pas de patineur)',
  'classic;skating': 'Classique + Skating',
  'classic+skating': 'Classique + Skating',
  scooter: 'Traçage léger / scooter',
  backcountry: 'Non damé / Naturel',
  moguls: 'Piste à bosses',
};

const LIFT_LABELS: Record<string, string> = {
  gondola: 'Télécabine',
  cable_car: 'Téléphérique',
  mixed_lift: 'Télémix',
  chair_lift: 'Télésiège',
  drag_lift: 'Téléski',
  platter: 'Téléski assiette',
  't-bar': 'Téléski arbalète',
  magic_carpet: 'Tapis débutant',
  rope_tow: 'Fil neige',
  funicular: 'Funiculaire',
};

function wayLengthKm(coords: Array<[number, number]>): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += haversineKm(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]);
  }
  return Number(total.toFixed(2));
}

export async function handleMountainRoutes(
  request: Request,
  url: URL,
  env: MountainWorkerEnv,
  buildCorsHeaders: CorsHeadersBuilder
): Promise<Response | null> {
  const path = url.pathname;
  if (
    request.method !== 'GET' ||
    (!path.startsWith('/api/mountain/') &&
      path !== '/api/ski-status' &&
      path !== '/api/ski-status/detail')
  ) {
    return null;
  }

  // ---------------------------------------------------------------------------
  // 1. /api/ski-status (index live LiftRadar + SkiRadar)
  // ---------------------------------------------------------------------------
  if (path === '/api/ski-status') {
    const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
    const now = Date.now();
    if (!force && skiStatusCache && now - skiStatusCache.fetchedAt < SKI_CACHE_TTL_MS) {
      return workerJson(request, buildCorsHeaders, skiStatusCache.payload, 200, {
        'Cache-Control': 'no-store, max-age=0',
      });
    }

    try {
      const [lrRaw, skiradarBySlug] = await Promise.all([
        fetchJsonSafe('https://liftradar.eu/json/index.json', 8000, {}, true),
        fetchSkiradarLookup(force).catch(() => ({} as Record<string, any>)),
      ]);
      if (!lrRaw) throw new Error('LiftRadar index unreachable');

      const resortsList = Array.isArray(lrRaw?.resorts) ? lrRaw.resorts : Array.isArray(lrRaw) ? lrRaw : [];
      const liftradarBySlug: Record<string, any> = {};
      for (const r of resortsList) {
        if (!r || !r.country || !r.id) continue;
        const country = String(r.country).toLowerCase();
        const id = String(r.id).toLowerCase();
        if (!ALLOWED_LIFTRADAR_COUNTRIES.has(country) || !LIFTRADAR_SLUG_REGEX.test(id)) continue;
        const slug = `${country}/${id}`;
        let baseEntry: any = {
          slug,
          name: r.name || id,
          status: r.status === 'open' || r.status === 'closed' ? r.status : 'no_report',
          slopes: r.slopes || null,
          lifts: r.lifts || null,
          snow: r.snow || null,
          avalanche: r.avalanche || null,
          linked_area: r.linked_area || null,
          checked_at: r.checked_at || r.fetched_at || lrRaw?.generated_at || new Date(now).toISOString(),
        };
        if (country === 'fr') {
          const srMatch = matchSkiradarEntry(
            skiradarBySlug,
            id,
            String(r.name || id),
            Number(r.location?.lat),
            Number(r.location?.lon)
          );
          if (srMatch) {
            const rec = reconcileSkiStatusWithSkiradar(baseEntry, srMatch, null);
            baseEntry = {
              ...baseEntry,
              status: rec.status,
              slopes: rec.slopes,
              lifts: rec.lifts,
              snow: rec.snow,
              checked_at: rec.checked_at,
            };
          }
        }
        liftradarBySlug[slug] = baseEntry;
      }

      const payload = {
        updatedAt: new Date(now).toISOString(),
        liftradar: liftradarBySlug,
        skiradar: skiradarBySlug,
      };
      skiStatusCache = { fetchedAt: now, payload };
      return workerJson(request, buildCorsHeaders, payload, 200, {
        'Cache-Control': 'no-store, max-age=0',
      });
    } catch {
      if (skiStatusCache) {
        return workerJson(request, buildCorsHeaders, { ...skiStatusCache.payload, stale: true }, 200, {
          'Cache-Control': 'no-store, max-age=0',
        });
      }
      return workerJson(
        request,
        buildCorsHeaders,
        { error: 'Service temps réel stations temporairement indisponible' },
        502
      );
    }
  }

  // ---------------------------------------------------------------------------
  // 2. /api/ski-status/detail (résolution par country/id OU auto par lat/lon/name)
  // ---------------------------------------------------------------------------
  if (path === '/api/ski-status/detail') {
    const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
    let country = (url.searchParams.get('country') || '').trim().toLowerCase();
    let id = (url.searchParams.get('id') || '').trim().toLowerCase();
    const lat = Number(url.searchParams.get('lat'));
    const lon = Number(url.searchParams.get('lon'));
    const nameQuery = (url.searchParams.get('name') || '').trim();

    if ((!country || !id) && (Number.isFinite(lat) || nameQuery)) {
      const lrIndex = await getLiftRadarIndexCached(force);
      const matched = matchLiftRadarInIndex(
        lrIndex,
        nameQuery,
        Number.isFinite(lat) ? lat : undefined,
        Number.isFinite(lon) ? lon : undefined
      );
      if (matched?.country && matched?.id) {
        country = String(matched.country).toLowerCase();
        id = String(matched.id).toLowerCase();
      }
    }

    const buildSkiradarOnlyPayload = async (srEntry: any, fallbackSlug?: string) => {
      const lumiplanDetails = await fetchLumiplanBulletinDetails(srEntry?.neige?.sourceUrl, force);
      const reconciled = reconcileSkiStatusWithSkiradar(
        {
          status: 'no_report',
          slopes: null,
          slopes_by_difficulty: null,
          lifts: null,
          snow: null,
          details: null,
          checked_at: srEntry.updatedAt || new Date().toISOString(),
          website: srEntry.siteOfficiel || null,
          credit: 'SkiRadar (skiradar.fr)',
        },
        srEntry,
        lumiplanDetails
      );
      return {
        slug: fallbackSlug || `fr/${srEntry.slug}`,
        name: srEntry.nom || nameQuery || srEntry.slug,
        status: reconciled.status,
        slopes: reconciled.slopes,
        slopes_by_difficulty: reconciled.slopes_by_difficulty,
        lifts: reconciled.lifts,
        lifts_by_type: null,
        season: null,
        avalanche: null,
        snow: reconciled.snow,
        linked_area: null,
        skiradar: srEntry,
        checked_at: reconciled.checked_at,
        fetched_at: srEntry.updatedAt || null,
        sources: srEntry.siteOfficiel ? [srEntry.siteOfficiel] : [],
        website: reconciled.website,
        details: reconciled.details,
        credit: reconciled.credit,
      };
    };

    if (!ALLOWED_LIFTRADAR_COUNTRIES.has(country) || !LIFTRADAR_SLUG_REGEX.test(id)) {
      if (country === 'fr' || !country) {
        const srMap = await fetchSkiradarLookup(force).catch(() => ({} as Record<string, any>));
        const srEntry = matchSkiradarEntry(
          srMap,
          id,
          nameQuery,
          Number.isFinite(lat) ? lat : undefined,
          Number.isFinite(lon) ? lon : undefined
        );
        if (srEntry) {
          return workerJson(request, buildCorsHeaders, await buildSkiradarOnlyPayload(srEntry), 200, {
            'Cache-Control': 'no-store, max-age=0',
          });
        }
      }
      return workerJson(request, buildCorsHeaders, { error: 'Paramètres station invalides' }, 400);
    }

    const slug = `${country}/${id}`;
    const now = Date.now();
    const cached = skiDetailCache.get(slug);
    if (!force && cached && now - cached.fetchedAt < SKI_CACHE_TTL_MS) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, {
        'Cache-Control': 'no-store, max-age=0',
      });
    }

    let prefetchedSkiradar: any = null;
    try {
      const reqHeaders: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent': 'InstantMeteo/2.6',
        'Cache-Control': 'no-cache',
      };
      if (!force && cached?.etag) {
        reqHeaders['If-None-Match'] = cached.etag;
      }

      const [upstream, skiradarMap] = await Promise.all([
        fetchWithTimeout(`https://liftradar.eu/json/${country}/${id}.json`, 6500, {
          cache: 'no-store',
          headers: reqHeaders,
        }),
        country === 'fr'
          ? fetchSkiradarLookup(force).catch(() => ({} as Record<string, any>))
          : Promise.resolve({} as Record<string, any>),
      ]);

      const skiradarEntry =
        country === 'fr'
          ? matchSkiradarEntry(
              skiradarMap,
              id,
              nameQuery,
              Number.isFinite(lat) ? lat : undefined,
              Number.isFinite(lon) ? lon : undefined
            )
          : null;
      prefetchedSkiradar = skiradarEntry;

      if (upstream.status === 304 && cached) {
        const lumiplanDetails =
          !cached.payload?.details?.slopes?.length && skiradarEntry?.neige?.sourceUrl
            ? await fetchLumiplanBulletinDetails(skiradarEntry.neige.sourceUrl, force)
            : null;
        const reconciled304 = skiradarEntry
          ? reconcileSkiStatusWithSkiradar(cached.payload, skiradarEntry, lumiplanDetails)
          : null;
        const refreshed = reconciled304
          ? {
              ...cached.payload,
              ...reconciled304,
              skiradar: skiradarEntry ?? cached.payload.skiradar ?? null,
            }
          : { ...cached.payload, skiradar: skiradarEntry ?? cached.payload.skiradar ?? null };
        skiDetailCache.set(slug, { fetchedAt: now, etag: cached.etag, payload: refreshed });
        return workerJson(request, buildCorsHeaders, refreshed, 200, {
          'Cache-Control': 'no-store, max-age=0',
        });
      }

      if (!upstream.ok) {
        throw new Error(`HTTP ${upstream.status}`);
      }
      const detail = (await upstream.json()) as any;
      const nextEtag = upstream.headers.get('etag') || cached?.etag || null;

      let detailedLists: { slopes: any[]; lifts: any[] } | null = null;
      const detailsPath = typeof detail?.details === 'string' ? detail.details.replace(/^\/+/, '') : '';
      if (detailsPath && /^json\/[a-z]{2}\/[a-z0-9-]{2,80}\.details\.json$/i.test(detailsPath)) {
        try {
          const detJson = await fetchJsonSafe(`https://liftradar.eu/${detailsPath}`, 5500, {}, true);
          if (detJson && (Array.isArray(detJson.slopes) || Array.isArray(detJson.lifts))) {
            detailedLists = {
              slopes: Array.isArray(detJson.slopes)
                ? detJson.slopes.slice(0, 600).map((s: any) => ({
                    id: String(s.id || s.name || ''),
                    name: String(s.name || 'Piste'),
                    difficulty: s.difficulty || null,
                    colour: s.colour || null,
                    status: s.status === 'open' ? 'open' : s.status === 'closed' ? 'closed' : 'unknown',
                    lengthM:
                      typeof s.length_m === 'number'
                        ? Math.round(s.length_m)
                        : typeof s.map_length_m === 'number'
                        ? Math.round(s.map_length_m)
                        : null,
                    bottomM:
                      typeof s.bottom_m === 'number'
                        ? Math.round(s.bottom_m)
                        : typeof s.map_bottom_m === 'number'
                        ? Math.round(s.map_bottom_m)
                        : null,
                    topM:
                      typeof s.top_m === 'number'
                        ? Math.round(s.top_m)
                        : typeof s.map_top_m === 'number'
                        ? Math.round(s.map_top_m)
                        : null,
                  }))
                : [],
              lifts: Array.isArray(detJson.lifts)
                ? detJson.lifts.slice(0, 300).map((l: any) => ({
                    id: String(l.id || l.name || ''),
                    name: String(l.name || 'Remontée'),
                    type: l.type || null,
                    status: l.status === 'open' ? 'open' : l.status === 'closed' ? 'closed' : 'unknown',
                    lengthM:
                      typeof l.length_m === 'number'
                        ? Math.round(l.length_m)
                        : typeof l.map_length_m === 'number'
                        ? Math.round(l.map_length_m)
                        : null,
                    bottomM:
                      typeof l.bottom_m === 'number'
                        ? Math.round(l.bottom_m)
                        : typeof l.map_bottom_m === 'number'
                        ? Math.round(l.map_bottom_m)
                        : null,
                    topM:
                      typeof l.top_m === 'number'
                        ? Math.round(l.top_m)
                        : typeof l.map_top_m === 'number'
                        ? Math.round(l.map_top_m)
                        : null,
                  }))
                : [],
            };
          }
        } catch {
          // Optional details file
        }
      }

      const lumiplanDetails =
        (!detailedLists || (detailedLists.slopes.length === 0 && detailedLists.lifts.length === 0)) &&
        skiradarEntry?.neige?.sourceUrl
          ? await fetchLumiplanBulletinDetails(skiradarEntry.neige.sourceUrl, force)
          : null;

      const baseWebsite =
        (Array.isArray(detail?.sources) && typeof detail.sources[0] === 'string' && detail.sources[0]) ||
        detail?.website ||
        skiradarEntry?.siteOfficiel ||
        null;

      const reconciled = reconcileSkiStatusWithSkiradar(
        {
          status: detail?.status === 'open' || detail?.status === 'closed' ? detail.status : 'no_report',
          slopes: detail?.slopes || null,
          slopes_by_difficulty: detail?.slopes_by_difficulty || null,
          lifts: detail?.lifts || null,
          snow: detail?.snow || null,
          details: detailedLists,
          checked_at: detail?.checked_at || detail?.fetched_at || null,
          website: baseWebsite,
          credit: 'LiftRadar (liftradar.eu) · CC BY 4.0',
        },
        skiradarEntry,
        lumiplanDetails
      );

      const payload = {
        slug,
        name: detail?.name || id,
        status: reconciled.status,
        slopes: reconciled.slopes,
        slopes_by_difficulty: reconciled.slopes_by_difficulty,
        lifts: reconciled.lifts,
        lifts_by_type: detail?.lifts_by_type || null,
        season: detail?.season || null,
        avalanche: detail?.avalanche || null,
        snow: reconciled.snow,
        linked_area: detail?.linked_area || null,
        skiradar: skiradarEntry,
        checked_at: reconciled.checked_at,
        fetched_at: detail?.fetched_at || null,
        sources: Array.isArray(detail?.sources) ? detail.sources : [],
        website: reconciled.website,
        details: reconciled.details,
        credit: reconciled.credit,
      };
      skiDetailCache.set(slug, { fetchedAt: now, etag: nextEtag, payload });
      return workerJson(request, buildCorsHeaders, payload, 200, {
        'Cache-Control': 'no-store, max-age=0',
      });
    } catch {
      if (prefetchedSkiradar) {
        const srOnly = await buildSkiradarOnlyPayload(prefetchedSkiradar, slug);
        skiDetailCache.set(slug, { fetchedAt: now, etag: cached?.etag || null, payload: srOnly });
        return workerJson(request, buildCorsHeaders, srOnly, 200, {
          'Cache-Control': 'no-store, max-age=0',
        });
      }
      if (cached) {
        return workerJson(request, buildCorsHeaders, { ...cached.payload, stale: true }, 200, {
          'Cache-Control': 'no-store, max-age=0',
        });
      }
      return workerJson(request, buildCorsHeaders, { error: 'Détail station indisponible' }, 502);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. /api/mountain/model
  // ---------------------------------------------------------------------------
  if (path === '/api/mountain/model') {
    try {
      const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
      const lat = Number(url.searchParams.get('lat'));
      const lon = Number(url.searchParams.get('lon'));
      const altBase = Math.max(100, Math.min(4500, Math.round(Number(url.searchParams.get('altitudeBase')) || 1200)));
      const altPeak = Math.max(altBase + 200, Math.min(4800, Math.round(Number(url.searchParams.get('altitudePeak')) || 2500)));

      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return workerJson(request, buildCorsHeaders, { error: 'Coordonnées invalides' }, 400);
      }

      const rawNeighbors = (url.searchParams.get('neighbors') || '').trim();
      const cacheKey = `${lat.toFixed(3)}:${lon.toFixed(3)}:${altBase}:${altPeak}:${rawNeighbors.slice(0, 80)}`;
      const now = Date.now();
      const cached = modelCache.get(cacheKey);
      if (!force && cached && now - cached.fetchedAt < 5 * 60 * 1000) {
        return workerJson(request, buildCorsHeaders, cached.payload, 200, {
          'Cache-Control': force ? 'no-store' : 'public, max-age=60',
        });
      }

      const start100 = Math.max(200, Math.floor(altBase / 100) * 100 - 100);
      const end100 = Math.min(4800, Math.ceil(altPeak / 100) * 100 + 200);
      const elevSpecs: Array<{ alt: number; label: string }> = [];
      const totalBands = Math.floor((end100 - start100) / 100) + 1;
      const stepM = totalBands <= 22 ? 100 : 200;

      for (let z = start100; z <= end100; z += stepM) {
        let label = `Palier ${z} m`;
        if (z < altBase) label = 'Vallée / approche';
        else if (Math.abs(z - altBase) <= 60) label = 'Bas de station';
        else if (Math.abs(z - altPeak) <= 60) label = 'Sommet du domaine';
        else if (z > altPeak) label = 'Crêtes au-dessus';
        else label = `Domaine · ${z} m`;
        elevSpecs.push({ alt: z, label });
      }

      const soundingVars = [1000, 950, 925, 900, 850, 800, 700, 600, 500]
        .map((p) => `temperature_${p}hPa,geopotential_height_${p}hPa,relative_humidity_${p}hPa`)
        .join(',');

      const peakParams = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        elevation: String(altPeak),
        current:
          'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,snowfall,snow_depth,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,visibility,surface_pressure,pressure_msl',
        hourly: `freezing_level_height,surface_pressure,temperature_2m,relative_humidity_2m,precipitation,snowfall,snow_depth,cloud_cover,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m,${soundingVars}`,
        daily:
          'temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunshine_duration,daylight_duration,sunrise,sunset,uv_index_max',
        past_days: '60',
        forecast_days: '7',
        timezone: 'auto',
      });

      const baseDailyParams = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        elevation: String(altBase),
        daily: 'temperature_2m_max,temperature_2m_min',
        forecast_days: '7',
        timezone: 'auto',
      });

      const inArome = lat >= 38 && lat <= 53.5 && lon >= -5.5 && lon <= 10.5;
      const inIconD2 = lat >= 43.2 && lat <= 55.5 && lon >= 1.5 && lon <= 17.5;
      const inEuro = lat >= 34 && lat <= 72 && lon >= -15 && lon <= 32;
      const inNordic = lat >= 54 && lat <= 72 && lon >= 3 && lon <= 32;
      const inHrrrConus = lat >= 24 && lat <= 51 && lon >= -130 && lon <= -60;
      const inJapanAsia = lat >= 24 && lat <= 47 && lon >= 122 && lon <= 149;

      const regionalModels: string[] = [];
      let worldZoneLabel = 'Modèles globaux (ECMWF · ICON · GFS · UKMO · GEM)';
      if (inArome && inIconD2) {
        regionalModels.push('meteofrance_arome_france_hd', 'icon_d2', 'meteofrance_seamless');
        worldZoneLabel = 'Alpes / France (AROME HD 1,3 km · ICON-D2 2 km · ECMWF · ICON-EU)';
      } else if (inArome) {
        regionalModels.push('meteofrance_arome_france_hd', 'meteofrance_seamless');
        worldZoneLabel = 'France / Pyrénées / Ibérie (AROME HD 1,3 km · ARPEGE · ECMWF)';
      } else if (inIconD2) {
        regionalModels.push('icon_d2');
        worldZoneLabel = 'Alpes centrales / Europe (ICON-D2 2 km · ICON-EU · ECMWF)';
      } else if (inNordic) {
        regionalModels.push('metno_seamless');
        worldZoneLabel = 'Scandinavie / Nordique (MET Nordic 2,5 km · ICON-EU · ECMWF)';
      } else if (inHrrrConus) {
        regionalModels.push('ncep_hrrr_conus');
        worldZoneLabel = 'Amérique du Nord (NOAA HRRR 3 km · GEM · GFS · ECMWF)';
      } else if (inJapanAsia) {
        regionalModels.push('jma_seamless');
        worldZoneLabel = 'Japon / Asie-Pacifique (JMA 5 km · ECMWF · ICON · GFS)';
      } else if (inEuro) {
        worldZoneLabel = 'Europe (ICON-EU 7 km · ECMWF · GFS · UKMO)';
      }

      regionalModels.push('ecmwf_ifs025');
      if (inEuro) regionalModels.push('icon_eu');
      regionalModels.push('icon_seamless', 'gfs_seamless', 'ukmo_seamless', 'gem_seamless');
      const mmList = Array.from(new Set(regionalModels)).join(',');

      const mmParams = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        hourly: `surface_pressure,temperature_2m,relative_humidity_2m,freezing_level_height,snow_depth,snowfall,wind_speed_10m,cloud_cover,visibility,${soundingVars}`,
        models: mmList,
        forecast_days: '2',
        timezone: 'auto',
      });

      const altMid = Math.round((altBase + altPeak) / 2);
      const clampLat = (v: number) => Math.max(-89.9, Math.min(89.9, v));
      const wrapLon = (v: number) => ((((v + 180) % 360) + 360) % 360) - 180;
      const distKmLocal = (lat1: number, lon1: number, lat2: number, lon2: number) =>
        Math.round(haversineKm(lat1, lon1, lat2, lon2));

      const spatialZoneSpecs: Array<{
        id: string;
        label: string;
        role: 'valley_floor' | 'sector_north' | 'sector_south' | 'sector_west' | 'sector_east';
        lat: number;
        lon: number;
        alt: number;
      }> = [
        { id: 'valley_floor', label: 'Fond de vallée / approche', role: 'valley_floor', lat: clampLat(lat - 0.035), lon: wrapLon(lon), alt: Math.max(150, altBase - 250) },
        { id: 'sector_north', label: 'Secteur Nord / Ubac (~6 km)', role: 'sector_north', lat: clampLat(lat + 0.055), lon: wrapLon(lon), alt: altMid },
        { id: 'sector_south', label: 'Secteur Sud / Adret (~6 km)', role: 'sector_south', lat: clampLat(lat - 0.055), lon: wrapLon(lon), alt: altMid },
        { id: 'sector_west', label: 'Secteur Ouest (~6 km)', role: 'sector_west', lat: clampLat(lat), lon: wrapLon(lon - 0.075), alt: altMid },
        { id: 'sector_east', label: 'Secteur Est (~6 km)', role: 'sector_east', lat: clampLat(lat), lon: wrapLon(lon + 0.075), alt: altMid },
      ];

      type NeighborSpec = {
        id: string;
        name: string;
        roleLabel: string;
        lat: number;
        lon: number;
        altRef: number;
        distanceKm: number;
      };
      const neighborSpecs: NeighborSpec[] = [];
      if (rawNeighbors) {
        for (const chunk of rawNeighbors.split(';').slice(0, 4)) {
          const parts = chunk.split('|');
          if (parts.length >= 4) {
            const nId = parts[0].trim();
            const nName = parts[1].trim();
            const nLat = Number(parts[2]);
            const nLon = Number(parts[3]);
            const nAlt = Number(parts[4]) || altMid;
            if (nId && nName && Number.isFinite(nLat) && Number.isFinite(nLon)) {
              neighborSpecs.push({
                id: nId,
                name: nName,
                roleLabel: 'Vallée / station voisine',
                lat: clampLat(nLat),
                lon: wrapLon(nLon),
                altRef: Math.round(nAlt),
                distanceKm: distKmLocal(lat, lon, nLat, nLon),
              });
            }
          }
        }
      }
      const regionalOffsets = [
        { id: 'reg-north', name: 'Vallées au Nord (~20 km)', roleLabel: 'Secteur régional Nord', dLat: 0.18, dLon: 0 },
        { id: 'reg-south', name: 'Vallées au Sud (~20 km)', roleLabel: 'Secteur régional Sud', dLat: -0.18, dLon: 0 },
        { id: 'reg-west', name: 'Vallées à l’Ouest (~20 km)', roleLabel: 'Secteur régional Ouest', dLat: 0, dLon: -0.25 },
        { id: 'reg-east', name: 'Vallées à l’Est (~20 km)', roleLabel: 'Secteur régional Est', dLat: 0, dLon: 0.25 },
      ];
      for (const ro of regionalOffsets) {
        if (neighborSpecs.length >= 6) break;
        const rLat = clampLat(lat + ro.dLat);
        const rLon = wrapLon(lon + ro.dLon);
        neighborSpecs.push({
          id: ro.id,
          name: ro.name,
          roleLabel: ro.roleLabel,
          lat: rLat,
          lon: rLon,
          altRef: altMid,
          distanceKm: distKmLocal(lat, lon, rLat, rLon),
        });
      }

      const neighborParams = new URLSearchParams({
        latitude: neighborSpecs.map((n) => n.lat.toFixed(4)).join(','),
        longitude: neighborSpecs.map((n) => n.lon.toFixed(4)).join(','),
        hourly:
          'freezing_level_height,temperature_2m,relative_humidity_2m,precipitation,surface_pressure,temperature_925hPa,geopotential_height_925hPa,temperature_850hPa,geopotential_height_850hPa,temperature_700hPa,geopotential_height_700hPa,temperature_600hPa,geopotential_height_600hPa',
        forecast_days: '1',
        timezone: 'auto',
      });

      const allBatchPoints = [
        ...elevSpecs.map((s) => ({ lat, lon, alt: s.alt })),
        ...spatialZoneSpecs.map((s) => ({ lat: s.lat, lon: s.lon, alt: s.alt })),
      ];

      const batchParams = new URLSearchParams({
        latitude: allBatchPoints.map((p) => p.lat.toFixed(4)).join(','),
        longitude: allBatchPoints.map((p) => p.lon.toFixed(4)).join(','),
        elevation: allBatchPoints.map((p) => String(p.alt)).join(','),
        current:
          'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,snowfall,snow_depth,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,visibility,surface_pressure,pressure_msl',
        forecast_days: '1',
        timezone: 'auto',
      });

      let [peakData, baseDailyData, mmData, batchElevRaw, neighborRaw] = await Promise.all([
        fetchJsonSafe(buildOpenMeteoUrl(peakParams, env), 11000),
        fetchJsonSafe(buildOpenMeteoUrl(baseDailyParams, env), 8500),
        fetchJsonSafe(buildOpenMeteoUrl(mmParams, env), 9500),
        fetchJsonSafe(buildOpenMeteoUrl(batchParams, env), 11000),
        neighborSpecs.length > 0 ? fetchJsonSafe(buildOpenMeteoUrl(neighborParams, env), 9500) : Promise.resolve(null),
      ]);

      if (!peakData) {
        const litePeakParams = new URLSearchParams(peakParams);
        litePeakParams.set('past_days', '3');
        litePeakParams.set('forecast_days', '7');
        peakData = await fetchJsonSafe(buildOpenMeteoUrl(litePeakParams, env), 10000);
      }

      if (!peakData) {
        if (cached) {
          return workerJson(request, buildCorsHeaders, { ...cached.payload, stale: true }, 200);
        }
        return workerJson(request, buildCorsHeaders, { error: 'Service modèle momentanément indisponible' }, 502);
      }

      const batchList = Array.isArray(batchElevRaw)
        ? batchElevRaw
        : batchElevRaw && batchElevRaw.current
        ? [batchElevRaw]
        : [];

      let elevationProfiles = elevSpecs
        .map((spec, idx) => {
          const item = batchList[idx];
          if (!item || !item.current) return null;
          return {
            requestedElevationM: spec.alt,
            reportedElevationM: item.elevation ?? spec.alt,
            stageLabel: spec.label,
            current: item.current,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const spatialZoneProbes = spatialZoneSpecs
        .map((spec, idx) => {
          const item = batchList[elevSpecs.length + idx];
          if (!item || !item.current) return null;
          const c = item.current;
          return {
            id: spec.id,
            label: spec.label,
            role: spec.role,
            latitude: Number(spec.lat.toFixed(4)),
            longitude: Number(spec.lon.toFixed(4)),
            altitudeM: Math.round(item.elevation ?? spec.alt),
            tempC: typeof c.temperature_2m === 'number' ? Number(c.temperature_2m.toFixed(1)) : null,
            humidityPct: typeof c.relative_humidity_2m === 'number' ? Math.round(c.relative_humidity_2m) : null,
            precipMm: typeof c.precipitation === 'number' ? Number(c.precipitation.toFixed(1)) : null,
            windSpeedKmh: typeof c.wind_speed_10m === 'number' ? Math.round(c.wind_speed_10m) : null,
            windDirectionDeg: typeof c.wind_direction_10m === 'number' ? Math.round(c.wind_direction_10m) : null,
            cloudCoverPct: typeof c.cloud_cover === 'number' ? Math.round(c.cloud_cover) : null,
            pressureQfeHpa: typeof c.surface_pressure === 'number' ? Math.round(c.surface_pressure) : null,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const neighborList = Array.isArray(neighborRaw)
        ? neighborRaw
        : neighborRaw && neighborRaw.hourly
        ? [neighborRaw]
        : [];
      const curTimePrefix = String(peakData?.current?.time || '').slice(0, 13);

      const neighborValleyRaw = neighborSpecs
        .map((spec, idx) => {
          const item = neighborList[idx];
          const h = item?.hourly;
          const times: string[] = Array.isArray(h?.time) ? h.time : [];
          if (!h || times.length === 0) return null;
          let hIdx = curTimePrefix ? times.findIndex((t) => t.startsWith(curTimePrefix)) : -1;
          if (hIdx === -1) {
            const nowMs = Date.now();
            let bestDiff = Infinity;
            times.forEach((t, ti) => {
              const ms = Date.parse(t);
              if (Number.isFinite(ms) && Math.abs(ms - nowMs) < bestDiff) {
                bestDiff = Math.abs(ms - nowMs);
                hIdx = ti;
              }
            });
          }
          if (hIdx < 0) hIdx = 0;

          const sounding = [925, 850, 700, 600]
            .map((p) => ({
              pressureHpa: p,
              geopotentialMeters: h[`geopotential_height_${p}hPa`]?.[hIdx],
              tempC: h[`temperature_${p}hPa`]?.[hIdx],
            }))
            .filter(
              (pt) =>
                typeof pt.geopotentialMeters === 'number' &&
                Number.isFinite(pt.geopotentialMeters) &&
                typeof pt.tempC === 'number' &&
                Number.isFinite(pt.tempC)
            );

          return {
            id: spec.id,
            name: spec.name,
            roleLabel: spec.roleLabel,
            distanceKm: spec.distanceKm,
            altitudeM: Math.round(item.elevation ?? spec.altRef),
            nativeFlhM:
              typeof h.freezing_level_height?.[hIdx] === 'number'
                ? Math.round(h.freezing_level_height[hIdx])
                : null,
            surfaceTempC:
              typeof h.temperature_2m?.[hIdx] === 'number'
                ? Number(h.temperature_2m[hIdx].toFixed(1))
                : null,
            humidityPct:
              typeof h.relative_humidity_2m?.[hIdx] === 'number'
                ? Math.round(h.relative_humidity_2m[hIdx])
                : null,
            precipMm:
              typeof h.precipitation?.[hIdx] === 'number'
                ? Number(h.precipitation[hIdx].toFixed(1))
                : 0,
            surfacePressureHpa:
              typeof h.surface_pressure?.[hIdx] === 'number'
                ? Math.round(h.surface_pressure[hIdx])
                : null,
            temp850C:
              typeof h.temperature_850hPa?.[hIdx] === 'number'
                ? Number(h.temperature_850hPa[hIdx].toFixed(1))
                : null,
            soundingLevels: sounding,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      if (elevationProfiles.length === 0 && peakData.current) {
        elevationProfiles = [
          {
            requestedElevationM: altPeak,
            reportedElevationM: peakData.elevation ?? altPeak,
            stageLabel: 'Sommet du domaine',
            current: peakData.current,
          },
        ];
      }

      const payload = {
        fetchedAt: new Date(now).toISOString(),
        provider: env.OPEN_METEO_API_KEY ? 'Open-Meteo Commercial' : 'Open-Meteo',
        worldZoneLabel,
        peakData,
        baseDailyData,
        multiModelData: mmData,
        elevationProfiles,
        spatialZoneProbes,
        neighborValleyRaw,
      };

      setBoundedCache(modelCache, cacheKey, { fetchedAt: now, payload });
      return workerJson(request, buildCorsHeaders, payload, 200, {
        'Cache-Control': force ? 'no-store' : 'public, max-age=60',
      });
    } catch {
      return workerJson(
        request,
        buildCorsHeaders,
        { error: 'Erreur interne lors du chargement des modèles' },
        500
      );
    }
  }

  // ---------------------------------------------------------------------------
  // 4. /api/mountain/bra
  // ---------------------------------------------------------------------------
  if (path === '/api/mountain/bra') {
    const officialUrlFallback = 'https://meteofrance.com/meteo-montagne';
    try {
      const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
      const massifId = (url.searchParams.get('massifId') || '').trim();
      const countryCode = (url.searchParams.get('countryCode') || 'FR').trim().toUpperCase();
      const lrCountry = (url.searchParams.get('liftradarCountry') || '').trim().toLowerCase();
      const lrId = (url.searchParams.get('liftradarId') || '').trim().toLowerCase();
      const officialUrl = (url.searchParams.get('officialUrl') || officialUrlFallback).trim();

      const cacheKey = `${massifId}:${countryCode}:${lrCountry}/${lrId}`;
      const now = Date.now();
      const cached = braCache.get(cacheKey);
      if (!force && cached && now - cached.fetchedAt < 15 * 60 * 1000) {
        return workerJson(request, buildCorsHeaders, cached.payload, 200, {
          'Cache-Control': force ? 'no-store' : 'public, max-age=120',
        });
      }

      if (countryCode === 'CH') {
        if (!slfCaamlCache || now - slfCaamlCache.fetchedAt > 30 * 60 * 1000) {
          const caaml = await fetchJsonSafe('https://aws.slf.ch/api/bulletin/caaml/fr/geojson', 7500);
          if (caaml) slfCaamlCache = { fetchedAt: now, payload: caaml };
        }
        const features = Array.isArray(slfCaamlCache?.payload?.features) ? slfCaamlCache.payload.features : [];
        const matchedFeature =
          features.find(
            (f: any) =>
              Array.isArray(f?.properties?.regions) &&
              f.properties.regions.some((r: any) => r?.regionID === massifId)
          ) || null;

        if (matchedFeature) {
          const p = matchedFeature.properties;
          const ratings = Array.isArray(p.dangerRatings) ? p.dangerRatings : [];
          const levels = ratings
            .map((r: any) => mapCaamlDangerToNum(r?.mainValue))
            .filter((v: number | null): v is 1 | 2 | 3 | 4 | 5 => v !== null);
          const maxDanger = levels.length > 0 ? (Math.max(...levels) as 1 | 2 | 3 | 4 | 5) : null;
          const bandRatings = ratings
            .map((r: any) => {
              const lvl = mapCaamlDangerToNum(r?.mainValue);
              if (!lvl) return null;
              return {
                dangerLevel: lvl,
                dangerLabel: DANGER_LABELS_FR[lvl],
                lowerBoundM: r?.elevation?.lowerBound ? Number(r.elevation.lowerBound) : null,
                upperBoundM: r?.elevation?.upperBound ? Number(r.elevation.upperBound) : null,
                period: r?.validTimePeriod || 'all_day',
              };
            })
            .filter(Boolean);

          const problems = (Array.isArray(p.avalancheProblems) ? p.avalancheProblems : []).map((pr: any) => ({
            problemType: PROBLEM_LABELS_FR[pr?.problemType] || pr?.problemType || 'Problème avalancheux',
            aspects: Array.isArray(pr?.aspects) ? pr.aspects : [],
            elevationLowerM: pr?.elevation?.lowerBound ? Number(pr.elevation.lowerBound) : null,
            elevationUpperM: pr?.elevation?.upperBound ? Number(pr.elevation.upperBound) : null,
          }));

          const payload = {
            available: maxDanger !== null,
            source: 'SLF / WSL Suisse (Bulletin CAAML officiel)',
            regionId: massifId,
            regionName: p.regions?.find((r: any) => r.regionID === massifId)?.name || massifId,
            dangerLevel: maxDanger,
            dangerLabel: maxDanger ? DANGER_LABELS_FR[maxDanger] : null,
            subdivision: ratings[0]?.customData?.CH?.subdivision || null,
            bandRatings,
            problems,
            highlights: p.highlights || null,
            comment: p.avalancheActivity?.comment || null,
            snowpackText: p.snowpackStructure?.comment || null,
            publishedAt: p.publicationTime || null,
            validFrom: p.validTime?.startTime || null,
            validUntil: p.validTime?.endTime || null,
            ageMinutes: computeAgeMinutes(p.publicationTime),
            officialUrl: officialUrl || 'https://www.slf.ch/fr/bulletin-davalanches-et-situation-nivologique/',
          };
          setBoundedCache(braCache, cacheKey, { fetchedAt: now, payload });
          return workerJson(request, buildCorsHeaders, payload, 200, {
            'Cache-Control': force ? 'no-store' : 'public, max-age=120',
          });
        }
      }

      if ((countryCode === 'AT' || countryCode === 'IT') && (massifId.startsWith('AT-07') || massifId.startsWith('IT-32-BZ'))) {
        if (!euregioCaamlCache || now - euregioCaamlCache.fetchedAt > 30 * 60 * 1000) {
          const eu = await fetchJsonSafe('https://static.avalanche.report/bulletins/latest/EUREGIO_fr_CAAMLv6.json', 7500);
          if (eu) euregioCaamlCache = { fetchedAt: now, payload: eu };
        }
        const bulletins = Array.isArray(euregioCaamlCache?.payload?.bulletins) ? euregioCaamlCache.payload.bulletins : [];
        const b =
          bulletins.find(
            (item: any) =>
              Array.isArray(item?.regions) &&
              item.regions.some((r: any) => String(r?.regionID || '').startsWith(massifId))
          ) || bulletins[0];

        if (b) {
          const ratings = Array.isArray(b.dangerRatings) ? b.dangerRatings : [];
          const levels = ratings
            .map((r: any) => mapCaamlDangerToNum(r?.mainValue))
            .filter((v: number | null): v is 1 | 2 | 3 | 4 | 5 => v !== null);
          const maxDanger = levels.length > 0 ? (Math.max(...levels) as 1 | 2 | 3 | 4 | 5) : null;
          const payload = {
            available: maxDanger !== null,
            source: 'Avalanche.report Euregio (Tyrol / Tyrol du Sud · CAAMLv6)',
            regionId: massifId,
            regionName: b.regions?.[0]?.name || massifId,
            dangerLevel: maxDanger,
            dangerLabel: maxDanger ? DANGER_LABELS_FR[maxDanger] : null,
            subdivision: null,
            bandRatings: ratings
              .map((r: any) => {
                const lvl = mapCaamlDangerToNum(r?.mainValue);
                if (!lvl) return null;
                return {
                  dangerLevel: lvl,
                  dangerLabel: DANGER_LABELS_FR[lvl],
                  lowerBoundM: r?.elevation?.lowerBound ? Number(r.elevation.lowerBound) : null,
                  upperBoundM: r?.elevation?.upperBound ? Number(r.elevation.upperBound) : null,
                  period: r?.validTimePeriod || 'all_day',
                };
              })
              .filter(Boolean),
            problems: (Array.isArray(b.avalancheProblems) ? b.avalancheProblems : []).map((pr: any) => ({
              problemType: PROBLEM_LABELS_FR[pr?.problemType] || pr?.problemType || 'Problème avalancheux',
              aspects: Array.isArray(pr?.aspects) ? pr.aspects : [],
              elevationLowerM: pr?.elevation?.lowerBound ? Number(pr.elevation.lowerBound) : null,
              elevationUpperM: pr?.elevation?.upperBound ? Number(pr.elevation.upperBound) : null,
            })),
            highlights: b.highlights || null,
            comment: b.avalancheActivity?.comment || null,
            snowpackText: b.snowpackStructure?.comment || null,
            publishedAt: b.publicationTime || null,
            validFrom: b.validTime?.startTime || null,
            validUntil: b.validTime?.endTime || null,
            ageMinutes: computeAgeMinutes(b.publicationTime),
            officialUrl: officialUrl || 'https://avalanche.report/bulletin/latest',
          };
          setBoundedCache(braCache, cacheKey, { fetchedAt: now, payload });
          return workerJson(request, buildCorsHeaders, payload, 200, {
            'Cache-Control': force ? 'no-store' : 'public, max-age=120',
          });
        }
      }

      if (countryCode === 'FR' && /^FR-\d{2}$/.test(massifId)) {
        const mfToken = await getMeteoFranceAccessToken(env);
        const mfNum = massifId.replace('FR-', '');
        if (mfToken) {
          try {
            const mfRes = await fetchWithTimeout(
              `https://public-api.meteofrance.fr/public/DPBRA/v1/massif/BRA?id-massif=${mfNum}&format=xml`,
              7000,
              { headers: { Authorization: `Bearer ${mfToken}`, Accept: 'application/xml' } }
            );
            if (mfRes.ok) {
              const xml = await mfRes.text();
              const parsed = parseBraXmlBasic(xml, massifId, officialUrl);
              if (parsed.available) {
                setBoundedCache(braCache, cacheKey, { fetchedAt: now, payload: parsed });
                return workerJson(request, buildCorsHeaders, parsed, 200, {
                  'Cache-Control': force ? 'no-store' : 'public, max-age=120',
                });
              }
            }
          } catch {
            // Fall through to LiftRadar
          }
        }
      }

      if (lrCountry && lrId && /^[a-z]{2}$/.test(lrCountry) && LIFTRADAR_SLUG_REGEX.test(lrId)) {
        const lr = await fetchJsonSafe(`https://liftradar.eu/json/${lrCountry}/${lrId}.json`, 6500);
        const av = lr?.avalanche;
        if (av && typeof av.danger_level === 'number' && av.danger_level >= 1 && av.danger_level <= 5) {
          const lvl = av.danger_level as 1 | 2 | 3 | 4 | 5;
          const payload = {
            available: true,
            source:
              countryCode === 'FR'
                ? 'Bulletin officiel massif (EAWS / Météo-France · LiftRadar (liftradar.eu))'
                : 'Bulletin officiel massif (EAWS · LiftRadar (liftradar.eu))',
            regionId: av.region_id || massifId || null,
            regionName: av.region || massifId || null,
            dangerLevel: lvl,
            dangerLabel: DANGER_LABELS_FR[lvl],
            subdivision: null,
            bandRatings: Array.isArray(av.ratings)
              ? av.ratings
                  .map((r: any) => {
                    const rLvl = mapCaamlDangerToNum(r?.level);
                    if (!rLvl) return null;
                    return {
                      dangerLevel: rLvl,
                      dangerLabel: DANGER_LABELS_FR[rLvl],
                      lowerBoundM: typeof r?.lower_bound === 'number' ? r.lower_bound : null,
                      upperBoundM: typeof r?.upper_bound === 'number' ? r.upper_bound : null,
                      period: r?.period || 'all_day',
                    };
                  })
                  .filter(Boolean)
              : [],
            problems: Array.isArray(av.problems)
              ? av.problems.map((p: any) => ({
                  problemType: PROBLEM_LABELS_FR[p?.type || p] || String(p?.type || p),
                  aspects: Array.isArray(p?.aspects) ? p.aspects : [],
                  elevationLowerM: p?.lower_bound ?? null,
                  elevationUpperM: p?.upper_bound ?? null,
                }))
              : [],
            highlights: null,
            comment: null,
            snowpackText: null,
            publishedAt: av.published_at || null,
            validFrom: av.valid_from || av.published_at || null,
            validUntil: av.valid_until || null,
            ageMinutes: computeAgeMinutes(av.published_at),
            officialUrl,
          };
          setBoundedCache(braCache, cacheKey, { fetchedAt: now, payload });
          return workerJson(request, buildCorsHeaders, payload, 200, {
            'Cache-Control': force ? 'no-store' : 'public, max-age=120',
          });
        }
      }

      const emptyPayload = {
        available: false,
        source: 'Bulletin avalanche officiel',
        regionId: massifId || null,
        regionName: null,
        dangerLevel: null,
        dangerLabel: null,
        subdivision: null,
        bandRatings: [],
        problems: [],
        highlights: null,
        comment: null,
        snowpackText: null,
        publishedAt: null,
        validFrom: null,
        validUntil: null,
        ageMinutes: null,
        officialUrl,
        unavailableReason:
          countryCode === 'FR'
            ? 'Pas de bulletin officiel disponible pour cette zone actuellement.'
            : 'Pas de bulletin officiel disponible pour cette zone.',
      };
      setBoundedCache(braCache, cacheKey, { fetchedAt: now, payload: emptyPayload });
      return workerJson(request, buildCorsHeaders, emptyPayload, 200, {
        'Cache-Control': force ? 'no-store' : 'public, max-age=120',
      });
    } catch {
      return workerJson(request, buildCorsHeaders, {
        available: false,
        source: 'Bulletin avalanche officiel',
        regionId: null,
        regionName: null,
        dangerLevel: null,
        dangerLabel: null,
        subdivision: null,
        bandRatings: [],
        problems: [],
        highlights: null,
        comment: null,
        snowpackText: null,
        publishedAt: null,
        validFrom: null,
        validUntil: null,
        ageMinutes: null,
        officialUrl: officialUrlFallback,
        unavailableReason: 'Bulletin officiel momentanément indisponible.',
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 5. /api/mountain/dpobs
  // ---------------------------------------------------------------------------
  if (path === '/api/mountain/dpobs') {
    const emptyDp = (stationId: string | null, reason: string) =>
      workerJson(request, buildCorsHeaders, {
        available: false,
        stationId,
        stationName: null,
        elevationM: null,
        observedAt: null,
        ageMinutes: null,
        tempC: null,
        humidityPct: null,
        windSpeedKmh: null,
        windGustKmh: null,
        pressureHpa: null,
        unavailableReason: reason,
      });

    try {
      const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
      const stationId = (url.searchParams.get('stationId') || '').trim();
      if (!stationId || !/^[A-Za-z0-9_-]{4,16}$/.test(stationId)) {
        return emptyDp(null, 'Pas de station de mesure à proximité : on affiche le modèle.');
      }
      const now = Date.now();
      const cached = dpobsCache.get(stationId);
      if (!force && cached && now - cached.fetchedAt < 3 * 60 * 1000) {
        return workerJson(request, buildCorsHeaders, cached.payload, 200, {
          'Cache-Control': force ? 'no-store' : 'public, max-age=60',
        });
      }
      const token = await getMeteoFranceAccessToken(env);
      if (!token) {
        return emptyDp(stationId, 'Pas de station de mesure à proximité : on affiche le modèle.');
      }
      const data = await fetchJsonSafe(
        `https://public-api.meteofrance.fr/public/DPObs/v1/station/infrahoraire-6m?id_station=${encodeURIComponent(
          stationId
        )}&format=geojson`,
        6500,
        { Authorization: `Bearer ${token}` }
      );
      const feat = Array.isArray(data?.features) ? data.features[data.features.length - 1] : null;
      const props = feat?.properties;
      if (!props) {
        return emptyDp(stationId, 'Réponse DPObs vide pour cette station');
      }
      const rawT = typeof props.t === 'number' ? props.t : null;
      const tempC = rawT !== null ? Number((rawT > 150 ? rawT - 273.15 : rawT).toFixed(1)) : null;
      const observedAt = props.validity_time || props.date || null;
      const payload = {
        available: true,
        stationId,
        stationName: props.nom_usuel || stationId,
        elevationM: typeof props.altitude === 'number' ? props.altitude : null,
        observedAt,
        ageMinutes: computeAgeMinutes(observedAt),
        tempC,
        humidityPct: typeof props.u === 'number' ? Math.round(props.u) : null,
        windSpeedKmh: typeof props.ff === 'number' ? Math.round(props.ff * 3.6) : null,
        windGustKmh:
          typeof props.fxi10 === 'number'
            ? Math.round(props.fxi10 * 3.6)
            : typeof props.fx === 'number'
            ? Math.round(props.fx * 3.6)
            : null,
        pressureHpa: typeof props.pres === 'number' ? Math.round(props.pres / 100) : null,
      };
      setBoundedCache(dpobsCache, stationId, { fetchedAt: now, payload });
      return workerJson(request, buildCorsHeaders, payload, 200, {
        'Cache-Control': force ? 'no-store' : 'public, max-age=60',
      });
    } catch {
      return emptyDp(null, 'Pas de station de mesure à proximité : on affiche le modèle.');
    }
  }

  // ---------------------------------------------------------------------------
  // 6. /api/mountain/slf
  // ---------------------------------------------------------------------------
  if (path === '/api/mountain/slf') {
    try {
      const lat = Number(url.searchParams.get('lat'));
      const lon = Number(url.searchParams.get('lon'));
      const targetAltParam = url.searchParams.get('targetAlt');
      const targetAlt = targetAltParam ? Number(targetAltParam) : null;
      const maxDistKm = Math.min(20, Math.max(1, Number(url.searchParams.get('maxDistKm')) || 5));
      const maxAltDeltaM = Math.min(600, Math.max(50, Number(url.searchParams.get('maxAltDeltaM')) || 300));
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return workerJson(request, buildCorsHeaders, { error: 'Coordonnées invalides' }, 400);
      }

      const now = Date.now();
      if (!slfStationsCache || now - slfStationsCache.fetchedAt > 24 * 60 * 60 * 1000) {
        const stations = await fetchJsonSafe('https://measurement-api.slf.ch/public/api/imis/stations', 7000);
        if (Array.isArray(stations)) {
          slfStationsCache = { fetchedAt: now, payload: stations };
        }
      }

      const stationsList = slfStationsCache?.payload || [];
      let best: { station: any; distKm: number; elevDeltaM: number | null } | null = null;
      for (const st of stationsList) {
        if (typeof st?.lat !== 'number' || typeof st?.lon !== 'number') continue;
        const d = haversineKm(lat, lon, st.lat, st.lon);
        const stElev = typeof st.elevation === 'number' ? st.elevation : Number(st.elevation);
        const elevDelta =
          targetAlt !== null && Number.isFinite(targetAlt) && Number.isFinite(stElev)
            ? Math.abs(stElev - targetAlt)
            : null;
        if (d <= maxDistKm && (elevDelta === null || elevDelta <= maxAltDeltaM)) {
          if (!best || d < best.distKm) {
            best = { station: st, distKm: d, elevDeltaM: elevDelta !== null ? Math.round(elevDelta) : null };
          }
        }
      }

      if (!best) {
        return workerJson(request, buildCorsHeaders, {
          available: false,
          reason: 'Pas de station de mesure à proximité (<= 5 km et <= 300 m) : on affiche le modèle.',
        });
      }

      const code = String(best.station.code);
      const cachedMeas = slfMeasCache.get(code);
      let latest: any = null;
      if (cachedMeas && now - cachedMeas.fetchedAt < 15 * 60 * 1000) {
        latest = cachedMeas.payload;
      } else {
        const measArr = await fetchJsonSafe(
          `https://measurement-api.slf.ch/public/api/imis/station/${encodeURIComponent(code)}/measurements`,
          7000
        );
        if (Array.isArray(measArr) && measArr.length > 0) {
          latest = measArr[measArr.length - 1];
          setBoundedCache(slfMeasCache, code, { fetchedAt: now, payload: latest });
        }
      }

      if (!latest) {
        return workerJson(request, buildCorsHeaders, {
          available: false,
          reason: `Mesures IMIS indisponibles pour ${code}`,
        });
      }

      return workerJson(
        request,
        buildCorsHeaders,
        {
          available: true,
          stationCode: code,
          stationName: best.station.label || code,
          elevationM: Math.round(Number(best.station.elevation) || 0),
          distanceKm: Number(best.distKm.toFixed(1)),
          elevationDeltaM: best.elevDeltaM,
          measureDate: latest.measure_date || null,
          ageMinutes: computeAgeMinutes(latest.measure_date),
          snowDepthCm: typeof latest.HS === 'number' ? Math.round(latest.HS) : null,
          airTempC: typeof latest.TA_30MIN_MEAN === 'number' ? Number(latest.TA_30MIN_MEAN.toFixed(1)) : null,
          humidityPct: typeof latest.RH_30MIN_MEAN === 'number' ? Math.round(latest.RH_30MIN_MEAN) : null,
          snowSurfaceTempC: typeof latest.TSS_30MIN_MEAN === 'number' ? Number(latest.TSS_30MIN_MEAN.toFixed(1)) : null,
          windSpeedKmh: typeof latest.VW_30MIN_MEAN === 'number' ? Math.round(latest.VW_30MIN_MEAN * 3.6) : null,
          windGustKmh: typeof latest.VW_30MIN_MAX === 'number' ? Math.round(latest.VW_30MIN_MAX * 3.6) : null,
          windDirectionDeg: typeof latest.DW_30MIN_MEAN === 'number' ? Math.round(latest.DW_30MIN_MEAN) : null,
        },
        200,
        { 'Cache-Control': 'public, max-age=300' }
      );
    } catch {
      return workerJson(request, buildCorsHeaders, {
        available: false,
        reason: 'Pas de station de mesure à proximité : on affiche le modèle.',
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 7. /api/mountain/terrain/:z/:x/:y (Mapterhorn + AWS Terrarium DEM tiles)
  // ---------------------------------------------------------------------------
  const terrainMatch = path.match(/^\/api\/mountain\/terrain\/(\d+)\/(\d+)\/(\d+)(?:\.(png|webp))?$/i);
  if (terrainMatch) {
    try {
      const z = Number(terrainMatch[1]);
      const x = Number(terrainMatch[2]);
      const y = Number(terrainMatch[3]);
      if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y) || z < 0 || z > 15 || x < 0 || y < 0) {
        return new Response(null, { status: 400, headers: buildCorsHeaders(request) });
      }

      const cacheKey = `dem:${z}:${x}:${y}`;
      const now = Date.now();
      const cached = tileCache.get(cacheKey);
      if (cached && now - cached.fetchedAt < 24 * 60 * 60 * 1000) {
        return new Response(cached.bytes, {
          status: 200,
          headers: {
            ...buildCorsHeaders(request),
            'Content-Type': cached.contentType,
            'Cache-Control': 'public, max-age=86400',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }

      const customTemplate = env.TERRAIN_BASE_URL?.trim();
      const candidates = [
        customTemplate
          ? customTemplate.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
          : `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`,
        `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Math.min(14, z)}/${x}/${y}.png`,
      ];

      for (const tileUrl of candidates) {
        try {
          const upstream = await fetchWithTimeout(tileUrl, 6000);
          if (upstream.ok) {
            const bytes = new Uint8Array(await upstream.arrayBuffer());
            const contentType =
              upstream.headers.get('content-type') || (tileUrl.endsWith('.webp') ? 'image/webp' : 'image/png');
            setBoundedCache(tileCache, cacheKey, { fetchedAt: now, contentType, bytes }, 260);
            return new Response(bytes, {
              status: 200,
              headers: {
                ...buildCorsHeaders(request),
                'Content-Type': contentType,
                'Cache-Control': 'public, max-age=86400',
                'Access-Control-Allow-Origin': '*',
              },
            });
          }
        } catch {
          // try next fallback
        }
      }

      return new Response(TRANSPARENT_PNG_1X1, {
        status: 200,
        headers: {
          ...buildCorsHeaders(request),
          'Content-Type': 'image/png',
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch {
      return new Response(TRANSPARENT_PNG_1X1, {
        status: 200,
        headers: {
          ...buildCorsHeaders(request),
          'Content-Type': 'image/png',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 8. /api/mountain/gibs/:z/:x/:y (NASA MODIS NDSI snow cover)
  // ---------------------------------------------------------------------------
  const gibsMatch = path.match(/^\/api\/mountain\/gibs\/(\d+)\/(\d+)\/(\d+)(?:\.png)?$/i);
  if (gibsMatch) {
    try {
      const z = Number(gibsMatch[1]);
      const x = Number(gibsMatch[2]);
      const y = Number(gibsMatch[3]);
      if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y) || z < 0 || z > 8 || x < 0 || y < 0) {
        return new Response(TRANSPARENT_PNG_1X1, {
          status: 200,
          headers: { ...buildCorsHeaders(request), 'Content-Type': 'image/png' },
        });
      }

      const dayOffset = Math.max(1, Math.min(7, Number(url.searchParams.get('daysAgo')) || 2));
      const dateStr = new Date(Date.now() - dayOffset * 86400000).toISOString().slice(0, 10);
      const product =
        url.searchParams.get('sensor') === 'terra' ? 'MODIS_Terra_NDSI_Snow_Cover' : 'MODIS_Aqua_NDSI_Snow_Cover';
      const cacheKey = `gibs:${product}:${dateStr}:${z}:${x}:${y}`;
      const now = Date.now();
      const cached = tileCache.get(cacheKey);
      if (cached && now - cached.fetchedAt < 6 * 60 * 60 * 1000) {
        return new Response(cached.bytes, {
          status: 200,
          headers: {
            ...buildCorsHeaders(request),
            'Content-Type': cached.contentType,
            'Cache-Control': 'public, max-age=21600',
          },
        });
      }

      const gibsUrl = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${product}/default/${dateStr}/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`;
      try {
        const upstream = await fetchWithTimeout(gibsUrl, 5500);
        if (upstream.ok) {
          const bytes = new Uint8Array(await upstream.arrayBuffer());
          setBoundedCache(tileCache, cacheKey, { fetchedAt: now, contentType: 'image/png', bytes }, 240);
          return new Response(bytes, {
            status: 200,
            headers: {
              ...buildCorsHeaders(request),
              'Content-Type': 'image/png',
              'Cache-Control': 'public, max-age=21600',
            },
          });
        }
      } catch {
        // fall through
      }

      return new Response(TRANSPARENT_PNG_1X1, {
        status: 200,
        headers: {
          ...buildCorsHeaders(request),
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    } catch {
      return new Response(TRANSPARENT_PNG_1X1, {
        status: 200,
        headers: { ...buildCorsHeaders(request), 'Content-Type': 'image/png' },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 9. /api/mountain/webcams (découverte temps réel + SkiRadar/LiftRadar auto + Windy)
  // ---------------------------------------------------------------------------
  if (path === '/api/mountain/webcams') {
    try {
      const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
      const lat = Number(url.searchParams.get('lat'));
      const lon = Number(url.searchParams.get('lon'));
      const resortName = (url.searchParams.get('resortName') || url.searchParams.get('name') || 'Station').trim();
      const officialWebcamsUrl = (url.searchParams.get('officialWebcamsUrl') || '').trim();
      let websiteUrl = (url.searchParams.get('websiteUrl') || url.searchParams.get('url') || '').trim();

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return workerJson(request, buildCorsHeaders, { error: 'Coordonnées invalides' }, 400);
      }

      const cacheKey = `${lat.toFixed(2)}:${lon.toFixed(2)}:${officialWebcamsUrl || websiteUrl || normalizeText(resortName).slice(0, 24)}`;
      const now = Date.now();
      const cached = webcamCache.get(cacheKey);
      if (!force && cached && now - cached.fetchedAt < WEBCAM_CACHE_TTL_MS) {
        return workerJson(request, buildCorsHeaders, cached.payload, 200, {
          'Cache-Control': 'no-store, max-age=0',
        });
      }

      // Auto-resolve SkiRadar slug (for Skaping/Roundshot fallback) and official website URL
      const [srMap, lrIdx] = await Promise.all([
        fetchSkiradarLookup(false).catch(() => ({} as Record<string, any>)),
        !officialWebcamsUrl && !websiteUrl ? getLiftRadarIndexCached(false).catch(() => [] as any[]) : Promise.resolve([] as any[]),
      ]);
      const cleanNameQ = resortName.split('(')[0].trim();
      const srMatch = matchSkiradarEntry(srMap, '', cleanNameQ, lat, lon);
      const normCleanQ = normalizeText(cleanNameQ);
      const rawSlug = srMatch?.slug || srMatch?.id || '';
      const skiradarSlug: string | null = rawSlug
        ? String(rawSlug).toLowerCase()
        : normCleanQ.length >= 3
        ? normCleanQ.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
        : null;

      if (!officialWebcamsUrl && !websiteUrl) {
        if (srMatch?.siteOfficiel) {
          websiteUrl = String(srMatch.siteOfficiel);
        } else {
          const lrMatch = matchLiftRadarInIndex(lrIdx, resortName, lat, lon);
          if (Array.isArray(lrMatch?.sources) && typeof lrMatch.sources[0] === 'string') {
            websiteUrl = lrMatch.sources[0];
          }
        }
      }

      const windyKey = env.WINDY_API_KEY?.trim();
      const webcams: any[] = [];
      let status = 'UNAVAILABLE';
      let resolvedOfficialUrl = officialWebcamsUrl || websiteUrl || null;

      const [windyRes, officialRes] = await Promise.all([
        windyKey
          ? fetchJsonSafe(
              `https://api.windy.com/webcams/api/v3/webcams?nearby=${lat},${lon},35&limit=10&include=images,location,player,urls`,
              6500,
              { 'x-windy-api-key': windyKey },
              true
            )
          : Promise.resolve(null),
        officialWebcamsUrl || websiteUrl || skiradarSlug
          ? discoverOfficialResortWebcams(resortName, officialWebcamsUrl, websiteUrl, skiradarSlug)
          : Promise.resolve({ resolvedPageUrl: null, cams: [] }),
      ]);

      if (officialRes?.cams?.length > 0) {
        webcams.push(...officialRes.cams);
        status = 'OK';
      }
      if (officialRes?.resolvedPageUrl) {
        resolvedOfficialUrl = officialRes.resolvedPageUrl;
      }

      const windyList = Array.isArray(windyRes?.webcams) ? windyRes.webcams : [];
      for (const cam of windyList) {
        const preview = cam?.images?.current?.preview || cam?.images?.daylight?.preview || null;
        const full = cam?.images?.current?.thumbnail || preview;
        const playerUrl = cam?.player?.live || cam?.player?.day || cam?.urls?.detail || null;
        const updatedIso = cam?.lastUpdatedOn || null;
        webcams.push({
          id: `windy-${cam.webcamId}`,
          title: cam.title || `Webcam ${resortName}`,
          provider: 'Windy Webcams',
          elevationM: cam?.location?.elevation ?? null,
          direction: cam?.location?.city || null,
          previewUrl: preview,
          fullUrl: full,
          playerUrl,
          embedUrl: playerUrl,
          updatedAt: updatedIso,
          ageMinutes: computeAgeMinutes(updatedIso),
          licenseCredit: 'Webcams by Windy.com · API officielle',
          nature: 'WEBCAM_LIVE',
        });
      }
      if (windyList.length > 0) status = 'OK';

      const payload = {
        available: webcams.length > 0,
        status: webcams.length > 0 ? 'OK' : resolvedOfficialUrl ? 'OFFICIAL_LINK_ONLY' : status,
        reason:
          webcams.length > 0
            ? `${webcams.length} webcam(s) alpine(s) active(s) chargée(s).`
            : 'Webcams officielles accessibles via le site de la station.',
        officialWebcamsUrl: resolvedOfficialUrl,
        webcams,
      };

      setBoundedCache(webcamCache, cacheKey, { fetchedAt: now, payload });
      return workerJson(request, buildCorsHeaders, payload, 200, {
        'Cache-Control': 'no-store, max-age=0',
      });
    } catch {
      return workerJson(request, buildCorsHeaders, {
        available: false,
        status: 'UNAVAILABLE',
        reason: 'Webcams officielles accessibles via le site de la station.',
        officialWebcamsUrl: null,
        webcams: [],
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 10. /api/mountain/resorts/search
  // ---------------------------------------------------------------------------
  if (path === '/api/mountain/resorts/search') {
    try {
      const qRaw = (url.searchParams.get('q') || '').trim();
      const qNorm = normalizeText(qRaw);
      if (qNorm.length < 2) {
        return workerJson(request, buildCorsHeaders, { query: qRaw, resorts: [] });
      }

      const now = Date.now();
      const cached = resortSearchCache.get(qNorm);
      if (cached && now - cached.fetchedAt < 15 * 60 * 1000) {
        return workerJson(request, buildCorsHeaders, cached.payload, 200, {
          'Cache-Control': 'public, max-age=600',
        });
      }

      const [lrIndex, osmHits] = await Promise.all([
        getLiftRadarIndexCached(),
        fetchJsonSafe(`https://api.openskimap.org/search?query=${encodeURIComponent(qRaw)}`, 5500),
      ]);

      const lrMatches = lrIndex.filter((r: any) => {
        const hay = normalizeText(
          `${r.name || ''} ${r.id || ''} ${Array.isArray(r.aliases) ? r.aliases.join(' ') : ''} ${r.region || ''}`
        );
        return hay.includes(qNorm) && r.location && typeof r.location.lat === 'number';
      });

      const osmSkiAreas = Array.isArray(osmHits)
        ? osmHits.filter((f: any) => f?.properties?.type === 'skiArea')
        : [];

      const merged: any[] = [];
      const seenKeys = new Set<string>();

      for (const f of osmSkiAreas.slice(0, 12)) {
        const props = f.properties || {};
        const centroid = computeGeoCentroid(f.geometry);
        if (!centroid || !Number.isFinite(centroid.lat) || !Number.isFinite(centroid.lon)) continue;

        const places = Array.isArray(props.places) ? props.places : [];
        const firstPlace = places[0]?.localized?.en || {};
        const countryCode = String(places[0]?.iso3166_1Alpha2 || 'FR').toUpperCase();
        const regionName = firstPlace.region || firstPlace.locality || '';
        const countryName = firstPlace.country || countryCode;

        const statsByAct = props?.statistics?.runs?.byActivity || {};
        let minElev = Infinity;
        let maxElev = -Infinity;
        for (const actObj of Object.values(statsByAct) as any[]) {
          for (const diffObj of Object.values(actObj?.byDifficulty || {}) as any[]) {
            if (typeof diffObj?.minElevation === 'number') minElev = Math.min(minElev, diffObj.minElevation);
            if (typeof diffObj?.maxElevation === 'number') maxElev = Math.max(maxElev, diffObj.maxElevation);
          }
        }
        const altBase = Number.isFinite(minElev) ? Math.round(minElev) : 1200;
        const altPeak = Number.isFinite(maxElev) ? Math.max(altBase + 250, Math.round(maxElev)) : altBase + 750;
        const altMid = Math.round((altBase + altPeak) / 2);

        const lrMatch = matchLiftRadarInIndex(lrIndex, props.name || '', centroid.lat, centroid.lon);
        const massif = inferMassifForCoord(centroid.lat, centroid.lon, countryCode);
        const websites = Array.isArray(props.websites) ? props.websites : [];
        const idSlug = `osm-${String(props.id).slice(0, 14)}`;

        const dedupKey = `${normalizeText(props.name || '')}:${centroid.lat.toFixed(1)}:${centroid.lon.toFixed(1)}`;
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);

        merged.push({
          id: lrMatch ? `${lrMatch.country}-${lrMatch.id}` : idSlug,
          name: props.name || lrMatch?.name || 'Domaine skiable',
          aliases: lrMatch?.aliases || [],
          range: regionName || countryName,
          euroRegion: mapEuroRegion(countryCode, centroid.lat),
          country: countryName,
          countryCode,
          department: regionName || countryName,
          altitudeBase: altBase,
          altitudeMid: altMid,
          altitudePeak: altPeak,
          latitude: Number(centroid.lat.toFixed(4)),
          longitude: Number(centroid.lon.toFixed(4)),
          massifBeraId: massif.massifBeraId,
          massifBeraName: massif.massifBeraName,
          officialBulletinUrl: massif.officialBulletinUrl,
          officialWebcamsUrl: websites[0] || undefined,
          websiteUrl: websites[0] || lrMatch?.sources?.[0] || undefined,
          openskimapId: String(props.id),
          activities: Array.isArray(props.activities) ? props.activities : [],
          liftradarCountry: lrMatch?.country ? String(lrMatch.country).toLowerCase() : undefined,
          liftradarId: lrMatch?.id ? String(lrMatch.id).toLowerCase() : undefined,
          topographicRegime: `${regionName || countryName} · ${
            Array.isArray(props.activities) && props.activities.length > 0
              ? props.activities.join(', ')
              : 'Domaine alpin'
          }`,
          isInternalMassif: massif.isInternalMassif,
        });
      }

      for (const lr of lrMatches.slice(0, 12)) {
        const rLat = Number(lr.location.lat);
        const rLon = Number(lr.location.lon);
        const dedupKey = `${normalizeText(lr.name || lr.id)}:${rLat.toFixed(1)}:${rLon.toFixed(1)}`;
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);

        const countryCode = String(lr.country || 'FR').toUpperCase();
        const massif = inferMassifForCoord(rLat, rLon, countryCode);
        merged.push({
          id: `${lr.country}-${lr.id}`,
          name: lr.name || lr.id,
          aliases: Array.isArray(lr.aliases) ? lr.aliases : [],
          range: lr.ski_region || lr.region || countryCode,
          euroRegion: mapEuroRegion(countryCode, rLat),
          country: countryCode,
          countryCode,
          department: lr.region || countryCode,
          altitudeBase: 1300,
          altitudeMid: 1850,
          altitudePeak: 2400,
          latitude: Number(rLat.toFixed(4)),
          longitude: Number(rLon.toFixed(4)),
          massifBeraId: massif.massifBeraId,
          massifBeraName: massif.massifBeraName,
          officialBulletinUrl: massif.officialBulletinUrl,
          websiteUrl: Array.isArray(lr.sources) ? lr.sources[0] : undefined,
          liftradarCountry: String(lr.country).toLowerCase(),
          liftradarId: String(lr.id).toLowerCase(),
          topographicRegime: `${lr.region || 'Domaine skiable'} · Base LiftRadar`,
          isInternalMassif: massif.isInternalMassif,
        });
      }

      const payload = { query: qRaw, resorts: merged.slice(0, 16) };
      setBoundedCache(resortSearchCache, qNorm, { fetchedAt: now, payload }, 150);
      return workerJson(request, buildCorsHeaders, payload, 200, {
        'Cache-Control': 'public, max-age=600',
      });
    } catch {
      return workerJson(request, buildCorsHeaders, { query: url.searchParams.get('q') || '', resorts: [] });
    }
  }

  // ---------------------------------------------------------------------------
  // 11. /api/mountain/pistes (OSM CGImap 2x2 tiles + OpenSkiMap)
  // ---------------------------------------------------------------------------
  if (path === '/api/mountain/pistes') {
    try {
      const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
      const lat = Number(url.searchParams.get('lat'));
      const lon = Number(url.searchParams.get('lon'));
      const nameQuery = (url.searchParams.get('name') || '').trim();
      let openskimapId = (url.searchParams.get('openskimapId') || '').trim();

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return workerJson(request, buildCorsHeaders, { error: 'Coordonnées invalides' }, 400);
      }

      const cacheKey = `v3:${lat.toFixed(3)}:${lon.toFixed(3)}:${openskimapId || normalizeText(nameQuery).slice(0, 20)}`;
      const now = Date.now();
      const cached = pistesCache.get(cacheKey);
      if (!force && cached && now - cached.fetchedAt < 3 * 60 * 60 * 1000) {
        return workerJson(request, buildCorsHeaders, cached.payload, 200, {
          'Cache-Control': force ? 'no-store' : 'public, max-age=300',
        });
      }

      const dLon = 0.052;
      const dLat = 0.034;
      const tileBoxes: Array<[number, number, number, number]> = [
        [lon - dLon, lat - dLat, lon, lat],
        [lon, lat - dLat, lon + dLon, lat],
        [lon - dLon, lat, lon, lat + dLat],
        [lon, lat, lon + dLon, lat + dLat],
      ];

      const fetchSingleOsmBox = async (bb: [number, number, number, number]) => {
        const osmUrl = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bb[0].toFixed(4)},${bb[1].toFixed(
          4
        )},${bb[2].toFixed(4)},${bb[3].toFixed(4)}`;
        return fetchJsonSafe(osmUrl, 8500);
      };

      const fetchOsmTile = async (bb: [number, number, number, number]): Promise<any[]> => {
        const direct = await fetchSingleOsmBox(bb);
        if (direct && Array.isArray(direct.elements)) return [direct];
        const midLon = (bb[0] + bb[2]) / 2;
        const [left, right] = await Promise.all([
          fetchSingleOsmBox([bb[0], bb[1], midLon, bb[3]]),
          fetchSingleOsmBox([midLon, bb[1], bb[2], bb[3]]),
        ]);
        return [left, right].filter((t) => t && Array.isArray(t.elements));
      };

      const resolveOpenSkiMapFeature = async () => {
        if (openskimapId) {
          return fetchJsonSafe(`https://api.openskimap.org/features/${encodeURIComponent(openskimapId)}.geojson`, 5500);
        }
        if (nameQuery) {
          const cleanQ = nameQuery.split('(')[0].split('/')[0].trim();
          const hits = await fetchJsonSafe(`https://api.openskimap.org/search?query=${encodeURIComponent(cleanQ)}`, 4500);
          const list = Array.isArray(hits) ? hits : [];
          const matched = list.find((h: any) => {
            if (h?.properties?.type !== 'skiArea') return false;
            const c = computeGeoCentroid(h.geometry);
            return c && haversineKm(lat, lon, c.lat, c.lon) < 18;
          });
          if (matched?.properties?.id) {
            openskimapId = String(matched.properties.id);
            return fetchJsonSafe(`https://api.openskimap.org/features/${encodeURIComponent(openskimapId)}.geojson`, 5500);
          }
        }
        return null;
      };

      const [t0, t1, t2, t3, osmStatsFeature] = await Promise.all([
        fetchOsmTile(tileBoxes[0]),
        fetchOsmTile(tileBoxes[1]),
        fetchOsmTile(tileBoxes[2]),
        fetchOsmTile(tileBoxes[3]),
        resolveOpenSkiMapFeature(),
      ]);

      const nodesMap = new Map<number, [number, number]>();
      const allWaysMap = new Map<number, any>();
      const pisteWays = new Map<number, any>();
      const liftWays = new Map<number, any>();
      const wayToRelationTags = new Map<number, { relId: number; tags: any }>();

      for (const tile of [...t0, ...t1, ...t2, ...t3]) {
        const els = Array.isArray(tile?.elements) ? tile.elements : [];
        for (const el of els) {
          if (el.type === 'node' && typeof el.lon === 'number' && typeof el.lat === 'number') {
            nodesMap.set(el.id, [el.lon, el.lat]);
          } else if (el.type === 'way') {
            allWaysMap.set(el.id, el);
            if (el.tags) {
              if (typeof el.tags['piste:type'] === 'string') {
                pisteWays.set(el.id, el);
              }
              if (
                typeof el.tags.aerialway === 'string' &&
                el.tags.aerialway !== 'station' &&
                el.tags.aerialway !== 'pylon'
              ) {
                liftWays.set(el.id, el);
              }
            }
          } else if (
            el.type === 'relation' &&
            el.tags &&
            (el.tags.route === 'piste' || el.tags.route === 'ski' || typeof el.tags['piste:type'] === 'string')
          ) {
            for (const m of el.members || []) {
              if (m?.type === 'way' && typeof m.ref === 'number') {
                const prev = wayToRelationTags.get(m.ref);
                if (!prev || (!prev.tags.name && !prev.tags['piste:name'] && (el.tags.name || el.tags['piste:name']))) {
                  wayToRelationTags.set(m.ref, { relId: el.id, tags: el.tags });
                }
              }
            }
          }
        }
      }

      for (const [wid] of wayToRelationTags.entries()) {
        if (!pisteWays.has(wid)) {
          const w = allWaysMap.get(wid);
          if (w && Array.isArray(w.nodes) && w.nodes.length >= 2) {
            pisteWays.set(wid, w);
          }
        }
      }

      const pisteFeatures: any[] = [];
      const activityStatsMap = new Map<
        string,
        { activity: string; label: string; color: string; count: number; lengthKm: number }
      >();
      const difficultyBuckets: Record<'green' | 'blue' | 'red' | 'black' | 'other', { count: number; lengthKm: number }> = {
        green: { count: 0, lengthKm: 0 },
        blue: { count: 0, lengthKm: 0 },
        red: { count: 0, lengthKm: 0 },
        black: { count: 0, lengthKm: 0 },
        other: { count: 0, lengthKm: 0 },
      };
      const nordicDifficultyBuckets: Record<'green' | 'blue' | 'red' | 'black' | 'other', { count: number; lengthKm: number }> = {
        green: { count: 0, lengthKm: 0 },
        blue: { count: 0, lengthKm: 0 },
        red: { count: 0, lengthKm: 0 },
        black: { count: 0, lengthKm: 0 },
        other: { count: 0, lengthKm: 0 },
      };
      const groomingBreakdown = {
        classicKm: 0,
        skatingKm: 0,
        bothKm: 0,
        backcountryKm: 0,
        mogulsKm: 0,
      };
      let snowmakingKm = 0;
      let litCount = 0;

      const nodeToNamedPistes = new Map<number, Array<{ name: string; ref: string | null; relationId: number | null; activity: string; difficulty: string }>>();

      for (const way of pisteWays.values()) {
        const coords: Array<[number, number]> = [];
        for (const nid of way.nodes || []) {
          const pt = nodesMap.get(nid);
          if (pt) coords.push(pt);
        }
        if (coords.length < 2) continue;

        const relInfo = wayToRelationTags.get(way.id);
        const relTags = relInfo?.tags || {};
        const wayTags = way.tags || {};
        const tags = { ...relTags, ...wayTags };

        const rawPisteTypes = String(tags['piste:type'] || 'downhill')
          .split(';')
          .map((t: string) => t.trim().toLowerCase())
          .filter(Boolean);
        const rawDiff = String(tags['piste:difficulty'] || '').split(';')[0].trim().toLowerCase();
        const rawGrooming = String(tags['piste:grooming'] || '').trim().toLowerCase();

        let rawActivity = rawPisteTypes[0] || 'downhill';
        if (rawPisteTypes.includes('freeride') || rawDiff === 'freeride' || rawDiff === 'extreme') {
          rawActivity = 'freeride';
        } else if (rawActivity === 'downhill' && rawGrooming === 'backcountry') {
          rawActivity = 'freeride';
        } else if (rawPisteTypes.includes('snow_park')) {
          rawActivity = 'snow_park';
        } else if (rawPisteTypes.includes('skitour') && !rawPisteTypes.includes('downhill')) {
          rawActivity = 'skitour';
        }

        const actMeta = ACTIVITY_META[rawActivity] || { label: 'Autre tracé neige', color: '#38bdf8' };
        const diffMeta = DIFFICULTY_META[rawDiff] || {
          label: 'Non classée / Itinéraire',
          color: '#94a3b8',
          bucket: 'other' as const,
        };
        const lineColor =
          rawActivity === 'freeride'
            ? '#ec4899'
            : rawActivity === 'downhill' || (rawActivity === 'nordic' && rawDiff && DIFFICULTY_META[rawDiff])
            ? diffMeta.color
            : actMeta.color;
        const lenKm = wayLengthKm(coords);
        const groomingLabel =
          GROOMING_LABELS[rawGrooming] ||
          (rawGrooming.includes('classic') && rawGrooming.includes('skating')
            ? 'Classique + Skating'
            : rawGrooming.includes('skating')
            ? 'Skating'
            : rawGrooming.includes('classic')
            ? 'Classique'
            : null);
        const isLit = tags.lit === 'yes' || tags['piste:lit'] === 'yes';
        const hasSnowmaking = tags['piste:snowmaking'] === 'yes';
        const isOneway = tags.oneway === 'yes' || tags['piste:oneway'] === 'yes';
        const rawWidthStr = String(tags['piste:width'] || tags.width || '').replace(',', '.').replace(/[^\d.]/g, '');
        const widthNum = rawWidthStr ? Number(rawWidthStr) : NaN;
        const widthM = Number.isFinite(widthNum) && widthNum > 0 && widthNum <= 500 ? Math.round(widthNum) : null;

        const prevAct = activityStatsMap.get(rawActivity) || {
          activity: rawActivity,
          label: actMeta.label,
          color: actMeta.color,
          count: 0,
          lengthKm: 0,
        };
        prevAct.count += 1;
        prevAct.lengthKm = Number((prevAct.lengthKm + lenKm).toFixed(2));
        activityStatsMap.set(rawActivity, prevAct);

        if (rawActivity === 'downhill') {
          difficultyBuckets[diffMeta.bucket].count += 1;
          difficultyBuckets[diffMeta.bucket].lengthKm = Number(
            (difficultyBuckets[diffMeta.bucket].lengthKm + lenKm).toFixed(2)
          );
        } else if (rawActivity === 'nordic') {
          nordicDifficultyBuckets[diffMeta.bucket].count += 1;
          nordicDifficultyBuckets[diffMeta.bucket].lengthKm = Number(
            (nordicDifficultyBuckets[diffMeta.bucket].lengthKm + lenKm).toFixed(2)
          );
          if (rawGrooming.includes('classic') && rawGrooming.includes('skating')) {
            groomingBreakdown.bothKm = Number((groomingBreakdown.bothKm + lenKm).toFixed(2));
          } else if (rawGrooming.includes('skating')) {
            groomingBreakdown.skatingKm = Number((groomingBreakdown.skatingKm + lenKm).toFixed(2));
          } else if (rawGrooming.includes('classic')) {
            groomingBreakdown.classicKm = Number((groomingBreakdown.classicKm + lenKm).toFixed(2));
          }
        }
        if (rawGrooming === 'backcountry') {
          groomingBreakdown.backcountryKm = Number((groomingBreakdown.backcountryKm + lenKm).toFixed(2));
        } else if (rawGrooming === 'moguls') {
          groomingBreakdown.mogulsKm = Number((groomingBreakdown.mogulsKm + lenKm).toFixed(2));
        }
        if (hasSnowmaking) {
          snowmakingKm = Number((snowmakingKm + lenKm).toFixed(2));
        }
        if (isLit) litCount += 1;

        const explicitName = tags['piste:name'] || tags.name || relTags['piste:name'] || relTags.name || null;
        const explicitRef = tags['piste:ref'] || tags.ref || relTags['piste:ref'] || relTags.ref || null;
        const isNamed = Boolean(explicitName || explicitRef);
        const relationId = relInfo?.relId ?? null;
        const relationName = relTags['piste:name'] || relTags.name || null;

        const firstNode = way.nodes?.[0];
        const lastNode = way.nodes?.[way.nodes.length - 1];
        const isClosedRing = coords.length >= 4 && firstNode !== undefined && firstNode === lastNode;
        const isArea = isClosedRing && (tags.area === 'yes' || tags['piste:area'] === 'yes');

        if (isNamed && (explicitName || explicitRef) && Array.isArray(way.nodes)) {
          const labelName = String(explicitName || explicitRef);
          const entry = {
            name: labelName,
            ref: explicitRef ? String(explicitRef) : null,
            relationId,
            activity: rawActivity,
            difficulty: rawDiff || 'other',
          };
          for (const nid of way.nodes) {
            const arr = nodeToNamedPistes.get(nid);
            if (arr) {
              if (!arr.some((x) => x.name === entry.name && x.activity === entry.activity)) arr.push(entry);
            } else {
              nodeToNamedPistes.set(nid, [entry]);
            }
          }
        }

        pisteFeatures.push({
          type: 'Feature',
          geometry: isArea
            ? { type: 'Polygon', coordinates: [coords] }
            : { type: 'LineString', coordinates: coords },
          properties: {
            id: way.id,
            nodeIds: !isNamed ? [firstNode, lastNode].filter((n) => typeof n === 'number') : undefined,
            name: explicitName || explicitRef || `${actMeta.label}`,
            ref: explicitRef ? String(explicitRef) : null,
            isNamed,
            relationId,
            relationName: relationName ? String(relationName) : null,
            isArea,
            activity: rawActivity,
            activityLabel: actMeta.label,
            difficulty: rawDiff || 'other',
            difficultyBucket: diffMeta.bucket,
            difficultyLabel: diffMeta.label,
            color: lineColor,
            lengthKm: lenKm,
            lit: isLit,
            snowmaking: hasSnowmaking,
            oneway: isOneway,
            widthM,
            surface: tags.surface ? String(tags.surface) : null,
            operator: tags.operator ? String(tags.operator) : null,
            description: tags['piste:description'] || tags.description || null,
            grooming: rawGrooming || null,
            groomingLabel,
          },
        });
      }

      for (const feat of pisteFeatures) {
        const p = feat.properties;
        if (!p.isNamed && Array.isArray(p.nodeIds) && p.nodeIds.length > 0) {
          const candidates = new Map<string, { name: string; ref: string | null; relationId: number | null }>();
          for (const nid of p.nodeIds) {
            for (const c of nodeToNamedPistes.get(nid) || []) {
              if (c.activity === p.activity && (c.difficulty === p.difficulty || p.difficulty === 'other')) {
                candidates.set(`${c.name}::${c.activity}`, c);
              }
            }
          }
          if (candidates.size === 1) {
            const match = Array.from(candidates.values())[0];
            p.name = match.name;
            if (!p.ref && match.ref) p.ref = match.ref;
            if (!p.relationId && match.relationId) p.relationId = match.relationId;
            p.isNamed = true;
          }
        }
        delete p.nodeIds;
      }

      const liftFeatures: any[] = [];
      const liftCountsByType: Record<string, number> = {};
      for (const way of liftWays.values()) {
        const coords: Array<[number, number]> = [];
        for (const nid of way.nodes || []) {
          const pt = nodesMap.get(nid);
          if (pt) coords.push(pt);
        }
        if (coords.length < 2) continue;

        const tags = way.tags || {};
        const aType = String(tags.aerialway || 'lift').toLowerCase();
        const typeLabel = LIFT_LABELS[aType] || aType;
        liftCountsByType[aType] = (liftCountsByType[aType] || 0) + 1;
        const explicitLiftName = tags.name || tags['aerialway:name'] || tags.ref || null;

        liftFeatures.push({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: coords },
          properties: {
            id: way.id,
            name: explicitLiftName || typeLabel,
            ref: tags.ref ? String(tags.ref) : null,
            isNamed: Boolean(explicitLiftName),
            aerialway: aType,
            typeLabel,
            lengthKm: wayLengthKm(coords),
            capacity: tags['aerialway:capacity'] ? Number(tags['aerialway:capacity']) : null,
          },
        });
      }

      const openSkiMapStats = osmStatsFeature?.properties?.statistics || null;
      const openSkiMapWebsite = Array.isArray(osmStatsFeature?.properties?.websites)
        ? osmStatsFeature.properties.websites[0] || null
        : null;

      const payload = {
        available: pisteFeatures.length > 0 || liftFeatures.length > 0 || Boolean(openSkiMapStats),
        source: 'OpenStreetMap & OpenSkiMap',
        attribution: '© Contributeurs OpenStreetMap (ODbL) · OpenSkiMap',
        openskimapId: openskimapId || null,
        officialWebsite: openSkiMapWebsite,
        pistesGeoJson: { type: 'FeatureCollection', features: pisteFeatures },
        liftsGeoJson: { type: 'FeatureCollection', features: liftFeatures },
        summary: {
          pistesCount: pisteFeatures.length,
          liftsCount: liftFeatures.length,
          activities: Array.from(activityStatsMap.values()).sort((a, b) => b.lengthKm - a.lengthKm),
          downhillByDifficulty: difficultyBuckets,
          nordicByDifficulty: nordicDifficultyBuckets,
          groomingBreakdown,
          snowmakingKm,
          litCount,
          liftsByType: liftCountsByType,
          openSkiMapStats,
        },
      };

      if (pisteFeatures.length > 0 || liftFeatures.length > 0 || openSkiMapStats) {
        setBoundedCache(pistesCache, cacheKey, { fetchedAt: now, payload }, 50);
      }
      return workerJson(request, buildCorsHeaders, payload, 200, {
        'Cache-Control': force ? 'no-store' : 'public, max-age=300',
      });
    } catch {
      return workerJson(request, buildCorsHeaders, {
        available: false,
        source: 'OpenStreetMap',
        pistesGeoJson: { type: 'FeatureCollection', features: [] },
        liftsGeoJson: { type: 'FeatureCollection', features: [] },
        summary: null,
      });
    }
  }

  return null;
}
