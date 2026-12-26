import { createHash } from 'node:crypto';
import type { Express } from 'express';

export type WorldWebcamCategory = 'all' | 'coast' | 'mountain' | 'city' | 'port' | 'nature' | 'traffic';
export type WorldWebcamContinent =
  | 'all'
  | 'europe'
  | 'americas'
  | 'asia'
  | 'oceania'
  | 'africa';

export interface WorldWebcamItem {
  id: string;
  title: string;
  commune: string;
  region: string;
  country: string;
  continent: Exclude<WorldWebcamContinent, 'all'>;
  category: Exclude<WorldWebcamCategory, 'all'>;
  lat: number;
  lon: number;
  provider: string;
  imageUrl: string;
  playerUrl: string;
  embedUrl: string | null;
  licenseCredit: string;
  qualityScore: number;
  distanceKm?: number;
}

interface NearestOriginMeta {
  label: string;
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  source: 'gps' | 'geocode' | 'catalog';
}

interface WorldCatalogSnapshot {
  fetchedAt: number;
  totalRawScanned: number;
  totalUniqueCommunes: number;
  totalCountries: number;
  items: WorldWebcamItem[];
  countryCounts: Array<{ country: string; count: number }>;
  continentCounts: Record<string, number>;
  categoryCounts: Record<string, number>;
  sourcesSummary: Record<string, number>;
}

const WORLD_CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
const WORLD_WINDY_EXTRA_TTL_MS = 30 * 60 * 1000;
const GEOCODE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const GEOCODE_CACHE_MAX = 400;

let catalogCache: WorldCatalogSnapshot | null = null;
let catalogPending: Promise<WorldCatalogSnapshot> | null = null;
let windyCache: { fetchedAt: number; items: WorldWebcamItem[] } | null = null;
const geocodeCache = new Map<string, { fetchedAt: number; result: NearestOriginMeta | null }>();

// Strictly real, continuously auto-refreshing direct HTTPS image hosts (no placeholder logos, no ytimg)
const TRUSTED_LIVE_IMAGE_HOSTS: Array<{ suffix: string; provider: string; score: number; license: string }> = [
  { suffix: 'backend.roundshot.com', provider: 'Roundshot 360°', score: 98, license: 'Roundshot 360° · flux public légal' },
  { suffix: 'live-image.panomax.com', provider: 'Panomax 360°', score: 96, license: 'Panomax 360° · panorama public légal' },
  { suffix: 'www.foto-webcam.eu', provider: 'Foto-Webcam.eu', score: 95, license: 'Foto-Webcam.eu · flux météo HD' },
  { suffix: 's1.vision-environnement.com', provider: 'Vision-Environnement', score: 90, license: 'Vision-Environnement · flux public' },
  { suffix: 'www.vision-environnement.com', provider: 'Vision-Environnement', score: 86, license: 'Vision-Environnement · flux public' },
  { suffix: 'imageserver.webcamera.pl', provider: 'WebCamera.pl', score: 85, license: 'WebCamera.pl · flux public légal' },
  { suffix: 'www.forecastweather.gr', provider: 'ForecastWeather.gr', score: 84, license: 'ForecastWeather.gr · station météo' },
  { suffix: 'www.terra-hd.com', provider: 'Terra-HD', score: 84, license: 'Terra-HD · flux panoramique légal' },
  { suffix: 'storage.hdontap.com', provider: 'HDOnTap', score: 82, license: 'HDOnTap · flux public légal' },
  { suffix: 'visiona.conectabalear.com', provider: 'ConectaBalear', score: 82, license: 'ConectaBalear · caméras Baléares' },
  { suffix: 'cam.idokep.hu', provider: 'Időkép', score: 81, license: 'Időkép · réseau météo public' },
  { suffix: 'preview.resortcams.com', provider: 'ResortCams', score: 80, license: 'ResortCams · flux public légal' },
  { suffix: 'cdn-www.ozolio.com', provider: 'Ozolio', score: 78, license: 'Ozolio · flux public légal' },
  { suffix: 'data.hazcams.com', provider: 'HazCams', score: 78, license: 'HazCams · surveillance météo/nature' },
  { suffix: 'apsny.camera', provider: 'Apsny Camera', score: 75, license: 'Apsny Camera · flux public' },
  { suffix: 'static.earthcam.com', provider: 'EarthCam', score: 74, license: 'EarthCam · vignette publique' },
];

const PLACEHOLDER_OR_BAD_IMG_RE =
  /desktop-logo|mobile-logo|logo\.|favicon|placeholder|offline|nocam|default|no[-_]?image|banner|avatar|mockup|ytimg|youtube/i;

const EXCLUDED_PRIVATE_RE =
  /\b(priv[eé]e?|domicile|jardin priv|int[eé]rieur|salon|cuisine|bureau|chambre|parking priv|chantier priv|ferm[eé]e?|hors service|inactif|offline)\b/i;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function roundDistanceKm(km: number): number {
  if (!Number.isFinite(km) || km < 0) return 0;
  return km < 10 ? Number(km.toFixed(1)) : Math.round(km);
}

const COUNTRY_ALIASES = new Set([
  'usa',
  'us',
  'etats unis',
  'united states',
  'uk',
  'royaume uni',
  'united kingdom',
  'grande bretagne',
  'england',
  'angleterre',
  'scotland',
  'ecosse',
  'pays bas',
  'netherlands',
  'holland',
  'hollande',
]);

function isCountryQuery(q: string, catalog: WorldCatalogSnapshot): boolean {
  if (!q) return false;
  if (COUNTRY_ALIASES.has(q)) return true;
  return catalog.countryCounts.some((c) => normalizeText(c.country) === q);
}

function isProviderQuery(q: string, catalog: WorldCatalogSnapshot): boolean {
  if (!q || q.length < 3) return false;
  return Object.keys(catalog.sourcesSummary).some((prov) => {
    const np = normalizeText(prov);
    return np === q || np.startsWith(q);
  });
}

function formatOriginLabel(name: string, region: string, country: string): string {
  const parts = [name];
  if (region && normalizeText(region) !== normalizeText(name) && normalizeText(region) !== normalizeText(country)) {
    parts.push(region);
  }
  if (country && normalizeText(country) !== normalizeText(name)) {
    parts.push(country);
  }
  return parts.join(', ');
}

function findCatalogCityMatch(q: string, catalog: WorldCatalogSnapshot): NearestOriginMeta | null {
  if (!q || q.length < 2) return null;
  const exact = catalog.items.find((c) => normalizeText(c.commune) === q);
  if (!exact) return null;
  return {
    label: formatOriginLabel(exact.commune, exact.region, exact.country),
    name: exact.commune,
    region: exact.region,
    country: exact.country,
    lat: exact.lat,
    lon: exact.lon,
    source: 'catalog',
  };
}

function setGeocodeCache(key: string, result: NearestOriginMeta | null) {
  if (geocodeCache.size >= GEOCODE_CACHE_MAX) {
    const oldestKey = geocodeCache.keys().next().value;
    if (oldestKey) geocodeCache.delete(oldestKey);
  }
  geocodeCache.set(key, { fetchedAt: Date.now(), result });
}

async function geocodeCityQuery(
  rawQuery: string,
  normQuery: string,
  catalog: WorldCatalogSnapshot
): Promise<{ origin: NearestOriginMeta | null; isCountryFeature: boolean }> {
  if (!normQuery || normQuery.length < 2) {
    return { origin: null, isCountryFeature: false };
  }

  const cached = geocodeCache.get(normQuery);
  if (cached && Date.now() - cached.fetchedAt < GEOCODE_CACHE_TTL_MS) {
    return { origin: cached.result, isCountryFeature: false };
  }

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(rawQuery)}&count=8&language=fr&format=json`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: {
        'User-Agent': 'InstantMeteo/2.6',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      const fallback = findCatalogCityMatch(normQuery, catalog);
      return { origin: fallback, isCountryFeature: false };
    }
    const data: any = await res.json();
    const results: any[] = Array.isArray(data?.results) ? data.results : [];
    if (results.length === 0) {
      const fallback = findCatalogCityMatch(normQuery, catalog);
      setGeocodeCache(normQuery, fallback);
      return { origin: fallback, isCountryFeature: false };
    }

    const first = results[0];
    const firstFeature = String(first?.feature_code || '').toUpperCase();
    // If the top match is strictly a country/sovereign entity, keep text/country filtering
    if (firstFeature.startsWith('PCL') || firstFeature === 'TERR') {
      return { origin: null, isCountryFeature: true };
    }

    // Prefer populated places (cities, towns, villages) over broad admin regions
    const nonCountry = results.filter((r) => {
      const fc = String(r?.feature_code || '').toUpperCase();
      return (
        !fc.startsWith('PCL') &&
        fc !== 'TERR' &&
        Number.isFinite(Number(r?.latitude)) &&
        Number.isFinite(Number(r?.longitude))
      );
    });
    if (nonCountry.length === 0) {
      const fallback = findCatalogCityMatch(normQuery, catalog);
      setGeocodeCache(normQuery, fallback);
      return { origin: fallback, isCountryFeature: false };
    }

    // Check exact normalized name matches and pick the most populous one
    const exactMatches = nonCountry.filter((r) => normalizeText(String(r?.name || '')) === normQuery);
    const exactPopulated = exactMatches.filter((r) =>
      String(r?.feature_code || '').toUpperCase().startsWith('PPL')
    );
    const pool =
      exactPopulated.length > 0
        ? exactPopulated
        : exactMatches.length > 0
          ? exactMatches
          : nonCountry.filter((r) => String(r?.feature_code || '').toUpperCase().startsWith('PPL')).length > 0
            ? nonCountry.filter((r) => String(r?.feature_code || '').toUpperCase().startsWith('PPL'))
            : nonCountry;

    const best = [...pool].sort((a, b) => (Number(b?.population) || 0) - (Number(a?.population) || 0))[0];
    const name = String(best?.name || rawQuery).trim();
    const region = String(best?.admin1 || best?.admin2 || '').trim();
    const country = String(best?.country || '').trim();
    const origin: NearestOriginMeta = {
      label: formatOriginLabel(name, region, country),
      name,
      region,
      country,
      lat: Number(best.latitude),
      lon: Number(best.longitude),
      source: 'geocode',
    };
    setGeocodeCache(normQuery, origin);
    return { origin, isCountryFeature: false };
  } catch {
    const fallback = findCatalogCityMatch(normQuery, catalog);
    return { origin: fallback, isCountryFeature: false };
  }
}

function normalizeCommuneKey(commune: string, country: string): string {
  // Collapse viewpoint suffixes separated by spaced dash/slash (e.g. "Marseille - Calanque Samena", "Paris- Meudon")
  // while keeping genuine hyphenated commune names intact (e.g. "Aix-en-Provence", "Saint-Malo").
  const basePart = commune.split(/\s+[-–—/|]\s+|-\s+|\s+-/)[0] || commune;
  const c = normalizeText(basePart)
    .replace(/\b(plage|beach|port|centre|center|nord|north|sud|south|est|east|ouest|west|village|station|webcam|live|panorama|panoramique|sommet|summit|bay|baie|harbor|harbour|marina|airport|aeroport|downtown|city|town)\b/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const baseCommune = c || normalizeText(basePart);
  const normCountry = normalizeText(country || 'world');
  return `${normCountry}::${baseCommune}`;
}

function inferContinent(lat: number, lon: number, country: string): Exclude<WorldWebcamContinent, 'all'> {
  const c = normalizeText(country);
  if (/france|espagne|italie|allemagne|suisse|autriche|pologne|grece|croatie|angleterre|royaume|ecosse|irlande|pays bas|belgique|portugal|norvege|suede|finlande|danemark|islande|tchequ|sloven|slovaq|hongrie|roumanie|bulgarie|serbie|ukraine|russie|estonie|lettonie|lituanie|malte|chypre|andorre|monaco|luxembourg|bosnie|montenegro|albanie|macedoine/.test(c)) {
    return 'europe';
  }
  if (/usa|etats unis|canada|mexique|bresil|argentine|chili|colombie|perou|equateur|costa rica|panama|cuba|jamaique|dominic|guadeloupe|martinique|saint|bahamas|barbade|uruguay|paraguay|bolivie|venezuela|puerto rico|porto rico/.test(c)) {
    return 'americas';
  }
  if (/japon|chine|coree|thailande|indonesie|vietnam|philippines|malaisie|inde|taiwan|hong kong|singapour|turquie|israel|emirats|dubai|nepal|sri lanka|maldives|kazakh|georgie|armenie|liban|jordanie|oman|qatar/.test(c)) {
    return 'asia';
  }
  if (/australie|nouvelle zelande|polynesie|tahiti|fidji|caledonie|guam|samoa|tonga|vanuatu/.test(c)) {
    return 'oceania';
  }
  if (/afrique|maroc|tunisie|egypte|algerie|kenya|tanzanie|madagascar|reunion|maurice|namibie|senegal|cap vert|seychelles|nigeria|ghana|botswana|zimbabwe/.test(c)) {
    return 'africa';
  }
  if (lon >= -25 && lon <= 45 && lat >= 34) return 'europe';
  if (lon < -25) return 'americas';
  if (lat < -10 && lon >= 110) return 'oceania';
  if (lat < 34 && lon >= -20 && lon <= 55) return 'africa';
  return 'asia';
}

function inferCategory(haystack: string): Exclude<WorldWebcamCategory, 'all'> {
  const s = normalizeText(haystack);
  if (/\b(port|marina|harbor|harbour|dock|quay|quai|yacht|ferry|pier|jetee|phare|lighthouse)\b/.test(s)) {
    return 'port';
  }
  if (/\b(plage|beach|coast|cote|littoral|bay|baie|ocean|sea|mer|surf|lagoon|lagon|island|ile|promenade|seafront|strand|spiaggia|playa)\b/.test(s)) {
    return 'coast';
  }
  if (/\b(ski|alps|alpe|mountain|montagne|mont|peak|sommet|glacier|col|pass|berg|piste|snow|neige|volcan|volcano|dolomit|pyrene|matterhorn|zugspitze|valley|vallee)\b/.test(s)) {
    return 'mountain';
  }
  if (/\b(lake|lac|river|riviere|forest|foret|park|parc|nature|wildlife|waterfall|cascade|fiord|fjord|canyon|desert|reserve)\b/.test(s)) {
    return 'nature';
  }
  if (/\b(traffic|road|route|highway|autoroute|bridge|pont|tunnel|jamcam|tie|vt\d|e\d+|a\d+|airport|aeroport|station|gare)\b/.test(s)) {
    return 'traffic';
  }
  return 'city';
}

function matchTrustedHost(imageUrl: string) {
  let host = '';
  try {
    host = new URL(imageUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
  return TRUSTED_LIVE_IMAGE_HOSTS.find(
    (entry) => host === entry.suffix || host.endsWith(`.${entry.suffix}`)
  ) || null;
}

function extractVeItemsArray(html: string): any[] {
  const anchor = html.indexOf('"pays"');
  if (anchor < 0) return [];
  const arrStart = html.lastIndexOf('[{', anchor);
  if (arrStart < 0) return [];
  let depth = 0;
  let end = -1;
  let inStr = false;
  let esc = false;
  for (let i = arrStart; i < html.length; i++) {
    const ch = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
  }
  if (end <= arrStart) return [];
  try {
    const parsed = JSON.parse(html.slice(arrStart, end));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function fetchVisionEnvWorldItems(): Promise<{ rawCount: number; items: WorldWebcamItem[] }> {
  try {
    const res = await fetch('https://www.vision-environnement.com/livecams/mapindex.php?lang=fr', {
      signal: AbortSignal.timeout(15000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; InstantMeteo/2.6)',
        Accept: 'text/html',
      },
    });
    if (!res.ok) return { rawCount: 0, items: [] };
    const html = await res.text();
    const rawItems = extractVeItemsArray(html);
    const items: WorldWebcamItem[] = [];

    for (const raw of rawItems) {
      const lat = Number(raw?.lat);
      const lon = Number(raw?.lon);
      const country = String(raw?.pays || '').trim();
      const region = String(raw?.region || '').trim();
      const commune = String(raw?.name || '').trim();
      const id = String(raw?.id || '').trim();
      const imageUrl = typeof raw?.image === 'string' ? raw.image.trim() : '';
      const pageUrl = typeof raw?.url === 'string' ? raw.url.trim() : '';
      const liveUrl = typeof raw?.live === 'string' ? raw.live.trim() : null;

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      if (!commune || !country || !imageUrl || !/^https:\/\//i.test(imageUrl)) continue;
      if (PLACEHOLDER_OR_BAD_IMG_RE.test(imageUrl)) continue;

      const hostMeta = matchTrustedHost(imageUrl);
      if (!hostMeta) continue;

      const hay = `${commune} ${region} ${id} ${pageUrl} ${liveUrl || ''}`;
      if (EXCLUDED_PRIVATE_RE.test(hay)) continue;

      const embedUrl =
        liveUrl &&
        /^https:\/\/(?:www\.vision-environnement\.com\/live\/player\/|[a-z0-9-]+\.roundshot\.com|[a-z0-9-]+\.panomax\.com|webtv\.feratel\.com)/i.test(
          liveUrl
        )
          ? liveUrl
          : null;

      items.push({
        id: `ve-${createHash('sha256').update(`${country}:${id}:${imageUrl}`).digest('base64url').slice(0, 16)}`,
        title: region && normalizeText(region) !== normalizeText(commune) ? `${commune} · ${region}` : commune,
        commune,
        region,
        country,
        continent: inferContinent(lat, lon, country),
        category: inferCategory(hay),
        lat,
        lon,
        provider: hostMeta.provider,
        imageUrl,
        playerUrl: pageUrl && /^https:\/\//i.test(pageUrl) ? pageUrl : imageUrl,
        embedUrl,
        licenseCredit: `${hostMeta.license} (${commune}, ${country})`,
        qualityScore: hostMeta.score + (embedUrl ? 4 : 0),
      });
    }

    return { rawCount: rawItems.length, items };
  } catch {
    return { rawCount: 0, items: [] };
  }
}

async function fetchFinlandDigitrafficItems(): Promise<{ rawCount: number; items: WorldWebcamItem[] }> {
  try {
    const res = await fetch('https://tie.digitraffic.fi/api/weathercam/v1/stations', {
      signal: AbortSignal.timeout(10000),
      headers: {
        'User-Agent': 'InstantMeteo/2.6',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return { rawCount: 0, items: [] };
    const data: any = await res.json();
    const features: any[] = Array.isArray(data?.features) ? data.features : [];
    const items: WorldWebcamItem[] = [];

    for (const f of features) {
      const coords = f?.geometry?.coordinates;
      const props = f?.properties || {};
      if (!Array.isArray(coords) || coords.length < 2) continue;
      if (props.collectionStatus && props.collectionStatus !== 'GATHERING') continue;
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const presets: any[] = Array.isArray(props.presets) ? props.presets : [];
      const activePreset = presets.find((p) => p?.id && p?.inCollection !== false);
      if (!activePreset?.id) continue;

      const rawName = String(props.names?.en || props.names?.fi || props.name || '').trim();
      if (!rawName) continue;
      const commune = rawName.split(/[_,–-]/)[0].trim() || rawName;
      const imageUrl = `https://weathercam.digitraffic.fi/${activePreset.id}.jpg`;

      items.push({
        id: `fi-${activePreset.id}`,
        title: rawName.replace(/_/g, ' '),
        commune,
        region: 'Finlande',
        country: 'Finlande',
        continent: 'europe',
        category: inferCategory(`${rawName} road weather`),
        lat,
        lon,
        provider: 'Digitraffic (CC BY 4.0)',
        imageUrl,
        playerUrl: `https://www.kelikamerat.info/`,
        embedUrl: null,
        licenseCredit: 'Fintraffic / Digitraffic · Licence CC BY 4.0',
        qualityScore: 93,
      });
    }

    return { rawCount: features.length, items };
  } catch {
    return { rawCount: 0, items: [] };
  }
}

async function fetchTflLondonItems(): Promise<{ rawCount: number; items: WorldWebcamItem[] }> {
  try {
    const res = await fetch('https://api.tfl.gov.uk/Place/Type/JamCam', {
      signal: AbortSignal.timeout(10000),
      headers: {
        'User-Agent': 'InstantMeteo/2.6',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return { rawCount: 0, items: [] };
    const places: any[] = await res.json();
    if (!Array.isArray(places)) return { rawCount: 0, items: [] };
    const items: WorldWebcamItem[] = [];

    for (const p of places) {
      const lat = Number(p?.lat);
      const lon = Number(p?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const props: any[] = Array.isArray(p?.additionalProperties) ? p.additionalProperties : [];
      const available = props.find((a) => a?.key === 'available')?.value;
      if (available === 'false') continue;
      const imgUrl = props.find((a) => a?.key === 'imageUrl')?.value;
      if (typeof imgUrl !== 'string' || !/^https:\/\/s3-eu-west-1\.amazonaws\.com\/jamcams\.tfl\.gov\.uk\//i.test(imgUrl)) {
        continue;
      }
      const rawName = String(p?.commonName || '').trim();
      if (!rawName) continue;
      // Extract clean neighborhood/borough token from JamCam label while still keeping 1 per commune (London => 1 max for London)
      items.push({
        id: `tfl-${String(p?.id || '').replace(/[^a-zA-Z0-9._-]/g, '')}`,
        title: `Londres · ${rawName}`,
        commune: 'London',
        region: 'Greater London',
        country: 'Angleterre',
        continent: 'europe',
        category: 'traffic',
        lat,
        lon,
        provider: 'TfL JamCams (OGL)',
        imageUrl: imgUrl,
        playerUrl: 'https://tfl.gov.uk/traffic/status/',
        embedUrl: null,
        licenseCredit: 'Transport for London · Open Government Licence',
        qualityScore: 80,
      });
    }

    return { rawCount: places.length, items };
  } catch {
    return { rawCount: 0, items: [] };
  }
}

async function fetchWindyOptionalItems(): Promise<WorldWebcamItem[]> {
  const windyKey = process.env.WINDY_API_KEY?.trim();
  if (!windyKey) return [];
  const now = Date.now();
  if (windyCache && now - windyCache.fetchedAt < WORLD_WINDY_EXTRA_TTL_MS) {
    return windyCache.items;
  }

  try {
    const res = await fetch(
      'https://api.windy.com/webcams/api/v3/webcams?limit=50&include=images,location,player,urls&sort=popularity',
      {
        signal: AbortSignal.timeout(7000),
        headers: { 'x-windy-api-key': windyKey },
      }
    );
    if (!res.ok) return windyCache?.items || [];
    const data: any = await res.json();
    const list: any[] = Array.isArray(data?.webcams) ? data.webcams : [];
    const items: WorldWebcamItem[] = [];

    for (const cam of list) {
      const lat = Number(cam?.location?.latitude);
      const lon = Number(cam?.location?.longitude);
      const preview = cam?.images?.current?.preview || cam?.images?.daylight?.preview || '';
      const city = String(cam?.location?.city || cam?.title || '').trim();
      const country = String(cam?.location?.country || '').trim();
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !preview || !city || !country) continue;
      const playerUrl = cam?.player?.live || cam?.player?.day || cam?.urls?.detail || preview;
      items.push({
        id: `windy-${cam.webcamId}`,
        title: String(cam.title || city),
        commune: city,
        region: String(cam?.location?.region || ''),
        country,
        continent: inferContinent(lat, lon, country),
        category: inferCategory(`${cam.title || ''} ${cam?.location?.region || ''}`),
        lat,
        lon,
        provider: 'Windy Webcams',
        imageUrl: preview,
        playerUrl,
        embedUrl: /^https:\/\//i.test(playerUrl) ? playerUrl : null,
        licenseCredit: 'Webcams by Windy.com · API officielle',
        qualityScore: 99,
      });
    }

    windyCache = { fetchedAt: now, items };
    return items;
  } catch {
    return windyCache?.items || [];
  }
}

function deduplicateOnePerCommune(candidates: WorldWebcamItem[]): WorldWebcamItem[] {
  // Sort by quality descending so the best live webcam wins each commune slot
  const sorted = [...candidates].sort((a, b) => b.qualityScore - a.qualityScore);
  const byCommune = new Map<string, WorldWebcamItem>();
  const seenImageUrl = new Set<string>();
  const seenIds = new Set<string>();

  for (const cam of sorted) {
    if (seenIds.has(cam.id)) continue;

    const imgKey = cam.imageUrl.split('?')[0].toLowerCase().trim();
    if (seenImageUrl.has(imgKey)) continue;

    const communeKey = normalizeCommuneKey(cam.commune, cam.country);
    if (byCommune.has(communeKey)) continue;

    byCommune.set(communeKey, cam);
    seenImageUrl.add(imgKey);
    seenIds.add(cam.id);
  }

  return Array.from(byCommune.values()).sort((a, b) => {
    if (b.qualityScore !== a.qualityScore) return b.qualityScore - a.qualityScore;
    return a.country.localeCompare(b.country, 'fr') || a.commune.localeCompare(b.commune, 'fr');
  });
}

async function loadWorldWebcamsCatalog(force = false): Promise<WorldCatalogSnapshot> {
  const now = Date.now();
  if (!force && catalogCache && now - catalogCache.fetchedAt < WORLD_CATALOG_TTL_MS) {
    return catalogCache;
  }
  if (!force && catalogPending) {
    return catalogPending;
  }

  catalogPending = (async () => {
    const [veRes, fiRes, tflRes, windyItems] = await Promise.all([
      fetchVisionEnvWorldItems(),
      fetchFinlandDigitrafficItems(),
      fetchTflLondonItems(),
      fetchWindyOptionalItems(),
    ]);

    const allCandidates = [...windyItems, ...veRes.items, ...fiRes.items, ...tflRes.items];
    const deduped = deduplicateOnePerCommune(allCandidates);

    const countryMap = new Map<string, number>();
    const continentCounts: Record<string, number> = {};
    const categoryCounts: Record<string, number> = {};
    const sourcesSummary: Record<string, number> = {};

    for (const cam of deduped) {
      countryMap.set(cam.country, (countryMap.get(cam.country) || 0) + 1);
      continentCounts[cam.continent] = (continentCounts[cam.continent] || 0) + 1;
      categoryCounts[cam.category] = (categoryCounts[cam.category] || 0) + 1;
      sourcesSummary[cam.provider] = (sourcesSummary[cam.provider] || 0) + 1;
    }

    const countryCounts = Array.from(countryMap.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count);

    const snapshot: WorldCatalogSnapshot = {
      fetchedAt: Date.now(),
      totalRawScanned: veRes.rawCount + fiRes.rawCount + tflRes.rawCount + windyItems.length,
      totalUniqueCommunes: deduped.length,
      totalCountries: countryMap.size,
      items: deduped,
      countryCounts,
      continentCounts,
      categoryCounts,
      sourcesSummary,
    };

    if (deduped.length > 0) {
      catalogCache = snapshot;
    }
    return snapshot;
  })();

  try {
    return await catalogPending;
  } finally {
    catalogPending = null;
  }
}

export function registerWorldWebcamsRoutes(app: Express) {
  app.get('/api/world-webcams', async (req, res) => {
    try {
      const force = req.query.force === '1';
      const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
      const q = normalizeText(rawQ);
      const countryFilter = normalizeText(typeof req.query.country === 'string' ? req.query.country.slice(0, 60) : '');
      const continentFilter = (typeof req.query.continent === 'string' ? req.query.continent : 'all').toLowerCase() as WorldWebcamContinent;
      const categoryFilter = (typeof req.query.category === 'string' ? req.query.category : 'all').toLowerCase() as WorldWebcamCategory;
      const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
      const limit = Math.max(12, Math.min(60, Math.floor(Number(req.query.limit) || 24)));

      const latParam = req.query.lat;
      const lonParam = req.query.lon;
      const hasExplicitCoords =
        typeof latParam === 'string' &&
        typeof lonParam === 'string' &&
        latParam.trim() !== '' &&
        lonParam.trim() !== '';
      const parsedLat = hasExplicitCoords ? Number(latParam) : NaN;
      const parsedLon = hasExplicitCoords ? Number(lonParam) : NaN;
      const validExplicitCoords =
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLon) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLon >= -180 &&
        parsedLon <= 180;
      const nearLabel =
        typeof req.query.nearLabel === 'string' ? req.query.nearLabel.trim().slice(0, 100) : '';

      res.setHeader(
        'Cache-Control',
        validExplicitCoords ? 'private, max-age=60' : 'public, max-age=60, stale-while-revalidate=300'
      );

      const catalog = await loadWorldWebcamsCatalog(force);

      let filtered: WorldWebcamItem[] = catalog.items;
      if (continentFilter && continentFilter !== 'all') {
        filtered = filtered.filter((c) => c.continent === continentFilter);
      }
      if (categoryFilter && categoryFilter !== 'all') {
        filtered = filtered.filter((c) => c.category === categoryFilter);
      }
      if (countryFilter && countryFilter !== 'all') {
        filtered = filtered.filter((c) => normalizeText(c.country) === countryFilter);
      }

      let nearestOrigin: NearestOriginMeta | null = null;
      let sortMode: 'quality' | 'distance' = 'quality';

      if (validExplicitCoords) {
        nearestOrigin = {
          label: nearLabel || 'votre position',
          name: nearLabel || 'Ma position',
          region: '',
          country: '',
          lat: parsedLat,
          lon: parsedLon,
          source: nearLabel ? 'geocode' : 'gps',
        };
        sortMode = 'distance';
      } else if (q) {
        const countryMatch = isCountryQuery(q, catalog);
        const providerMatch = !countryMatch && isProviderQuery(q, catalog);

        if (!countryMatch && !providerMatch) {
          const { origin, isCountryFeature } = await geocodeCityQuery(rawQ, q, catalog);
          if (origin && !isCountryFeature) {
            nearestOrigin = origin;
            sortMode = 'distance';
          }
        }

        if (sortMode !== 'distance') {
          filtered = filtered.filter((c) => {
            const hay = normalizeText(`${c.commune} ${c.title} ${c.region} ${c.country} ${c.provider}`);
            return hay.includes(q);
          });
        }
      }

      if (sortMode === 'distance' && nearestOrigin) {
        const originLat = nearestOrigin.lat;
        const originLon = nearestOrigin.lon;
        // If explicit continent/country filter yielded 0 items, keep empty to honor user filter;
        // otherwise enrich every matching webcam with exact Haversine distance and sort closest first.
        filtered = filtered
          .map((c) => ({
            ...c,
            distanceKm: roundDistanceKm(haversineKm(originLat, originLon, c.lat, c.lon)),
          }))
          .sort((a, b) => {
            const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
            const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
            if (da !== db) return da - db;
            return b.qualityScore - a.qualityScore;
          });
      }

      const totalMatching = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalMatching / limit));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * limit;
      const pageItems = filtered.slice(start, start + limit);

      return res.json({
        limitRule: '1 webcam maximum par commune',
        windyApiConfigured: Boolean(process.env.WINDY_API_KEY?.trim()),
        sortMode,
        nearestOrigin,
        totalRawScanned: catalog.totalRawScanned,
        totalUniqueCommunes: catalog.totalUniqueCommunes,
        totalCountries: catalog.totalCountries,
        continentCounts: catalog.continentCounts,
        categoryCounts: catalog.categoryCounts,
        sourcesSummary: catalog.sourcesSummary,
        countries: catalog.countryCounts,
        page: safePage,
        limit,
        totalMatching,
        totalPages,
        updatedAt: new Date(catalog.fetchedAt).toISOString(),
        webcams: pageItems,
      });
    } catch (err) {
      console.error('[WorldWebcams] Erreur /api/world-webcams:', err);
      return res.status(502).json({
        error: 'Catalogue mondial temporairement indisponible',
        webcams: [],
        totalMatching: 0,
        totalUniqueCommunes: 0,
      });
    }
  });
}
