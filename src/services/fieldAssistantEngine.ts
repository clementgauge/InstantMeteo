/**
 * Moteur d'analyse météo universel (100% Web Standard API : fetch, AbortController, URLSearchParams).
 * Zéro dépendance Node.js (ni fs, ni zlib, ni express, ni process.env).
 * Utilisé nativement par :
 *   1) Le Cloudflare Worker D1 (`cloudflare-d1/src/fieldAssistant.ts`)
 *   2) Le secours live côté navigateur (`src/components/FieldRadarAssistantCard.tsx`)
 * afin que l'Assistant météo ne tombe JAMAIS sur « Route non trouvée sur le Worker D1 ».
 */

import {
  analyzeLiveRadarPixelsWeb,
  computeRadarCalibrationFor24h,
  LiveRadarPixelResult,
} from './liveRadarPixels';

export interface FieldRobustRange {
  min: number;
  p10: number;
  p25: number;
  med: number;
  p75: number;
  p90: number;
  max: number;
  iqr: number;
  outlierCount: number;
  coreCount: number;
}

export interface FieldResolvedLocation {
  name: string;
  label: string;
  lat: number;
  lon: number;
  altitude?: number;
  autoDetected: boolean;
  previousName?: string;
}

export interface FieldMultiModel24h {
  modelsUsed: string[];
  modelsCount: number;
  coreModelsCount: number;
  agreementPct: number;
  reliabilityLabel: string;
  outlierCount: number;
  rainMinMm: number;
  rainMedMm: number;
  rainMaxMm: number;
  rainRange: FieldRobustRange;
  rainModelsPct: number;
  snowMaxCm: number;
  snowRange: FieldRobustRange;
  snowModelsPct: number;
  tMinSpreadC: [number, number];
  tMinRange: FieldRobustRange;
  tMaxSpreadC: [number, number];
  tMaxRange: FieldRobustRange;
  gustMaxKmh: number;
  gustRange: FieldRobustRange;
  hailRiskModelsCount: number;
}

export interface FieldRadarRingCell {
  distanceKm: number;
  distanceBand: '0-75 km' | '75-150 km' | '150-300 km';
  bearingDeg: number;
  bearingCompass: string;
  rainMmH: number;
  snowCmH: number;
  tempC: number;
  humidityPct: number;
  dewPointSpreadC: number;
  cloudLowPct: number;
  phaseLabel: string;
  phaseId: string;
  radarDbz: number;
  etaMinutes: number | null;
  motionStatus: 'approaching' | 'tangential' | 'receding';
  motionLabel: string;
  isDrizzleOrLight: boolean;
}

export interface FieldVerificationAnalysis {
  verdictTitle: string;
  verdictTone: 'confirmed' | 'possible' | 'unlikely' | 'watch' | 'danger' | 'calm';
  confidencePct: number;
  cautionNeeded: boolean;
  directAnswer: string;
  movementSummary: string;
  drizzleAssessment: string;
  radarAnalysis: string;
  satelliteAnalysis: string;
  arrivalEstimate: string;
  fieldAdvice: string;
  bestSlotBadge?: string;
}

export interface FieldVerificationEvidence {
  radiusKm: number;
  locationName: string;
  lat: number;
  lon: number;
  altitudeM: number;
  observedAt: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    dewPointC: number;
    wetBulbC: number;
    humidityPct: number;
    rainMmH: number;
    snowCmH: number;
    weatherLabel: string;
    cloudCoverPct: number;
    cloudLowPct: number;
    cloudMidPct: number;
    cloudHighPct: number;
    windSpeedKmh: number;
    windGustKmh: number;
    windDirCompass: string;
    steeringSpeedKmh: number;
    freezingLevelM: number | null;
    capeJkg: number;
    phaseLabel: string;
    radarDbz: number;
  };
  drizzleAnalysis: {
    dewPointSpreadC: number;
    isDrizzleCodeNow: boolean;
    isLightRainCodeNow: boolean;
    hasDrizzleSignature: boolean;
    radarBlindspotWarning: boolean;
    lightPrecipHours24h: number;
    upwindDrizzleCellsCount: number;
    statusLabel: string;
    explanation: string;
  };
  forecastSummary24h: {
    precipHoursCount: number;
    precipDurationLabel: string;
    totalRainMm24h: number;
    totalSnowCm24h: number;
    nextOnsetTime: string | null;
    nextOnsetMinutesAway: number | null;
    endTimeIfRaining: string | null;
    maxGust24hKmh: number;
    maxCape24h: number;
    stormHoursCount: number;
    hasVerglasRisk: boolean;
    hasSnowRisk: boolean;
    hasGresilRisk: boolean;
    hasHailRisk: boolean;
    dominantPhase24h: string;
    sunshineHours24h: number;
    uvMax24h: number;
    bestSunWindow: string | null;
    bestOutingWindow: string | null;
    snowWindow: string | null;
    stormWindow: string | null;
    hailWindow: string | null;
    maxGustTime: string | null;
    calmestWindWindow: string | null;
    frostWindow: string | null;
    verglasWindow: string | null;
    laundryWindow: string | null;
    minTemp24hC: number;
    maxTemp24hC: number;
  };
  nearestDisturbance: FieldRadarRingCell | null;
  activeEchoesCount: number;
  approachingEchoes: FieldRadarRingCell[];
  tangentialEchoes: FieldRadarRingCell[];
  recedingEchoes: FieldRadarRingCell[];
  rainviewer: {
    available: boolean;
    radarTimeIso: string | null;
    radarTileUrl: string | null;
    satelliteTimeIso: string | null;
    satelliteTileUrl: string | null;
    zoom: number;
    approxSpanKm: number;
  };
  radarPixelAnalysis?: LiveRadarPixelResult & {
    radarVsForecastMismatch: boolean;
    mismatchSummary: string | null;
  };
}

export interface FieldEnsembleDaySummary {
  date: string;
  dayLabel: string;
  modelsCount: number;
  tMinMed: number;
  tMinMin: number;
  tMinMax: number;
  tMinRange: FieldRobustRange;
  tMaxMed: number;
  tMaxMin: number;
  tMaxMax: number;
  tMaxRange: FieldRobustRange;
  rainMedMm: number;
  rainMinMm: number;
  rainMaxMm: number;
  rainRange: FieldRobustRange;
  rainProbModelsPct: number;
  rain5mmProbPct: number;
  drizzleRiskPct: number;
  snowProbPct: number;
  snowMedCm: number;
  snowMaxCm: number;
  snowRange: FieldRobustRange;
  frostProbPct: number;
  hardFrostProbPct: number;
  freezingRainRisk: boolean;
  warm20ProbPct: number;
  warm25ProbPct: number;
  hot30ProbPct: number;
  veryHot35ProbPct: number;
  sunshineHoursMed: number;
  sunshineHoursMin: number;
  sunshineHoursMax: number;
  sunRange: FieldRobustRange;
  cloudMeanPct: number;
  sunnyDayProbPct: number;
  greyDayProbPct: number;
  uvMax: number;
  gustMaxMedKmh: number;
  gustMaxMinKmh: number;
  gustMaxHighKmh: number;
  gustRange: FieldRobustRange;
  gust50ProbPct: number;
  gust70ProbPct: number;
  stormProbPct: number;
  capeMaxMed: number;
  outdoorScore: number;
  agreementPct: number;
  reliabilityLabel: string;
  outlierCount: number;
  dominantLabel: string;
}

export interface FieldEnsemble5dAnalysis {
  verdictTitle: string;
  confidencePct: number;
  directAnswer: string;
  rainAndSnowSummary: string;
  tempAndHeatSummary: string;
  sunAndOutdoorSummary: string;
  windAndStormSummary: string;
  bestDayAdvice: string;
  biggestWatchout: string;
}

export interface FieldEnsemble5dEvidence {
  locationName: string;
  lat: number;
  lon: number;
  altitudeM: number;
  generatedAt: string;
  modelsUsed: string[];
  days: FieldEnsembleDaySummary[];
  periodHighlights: {
    overallAgreementPct: number;
    reliabilityLabel: string;
    maxOutlierCount: number;
    maxTempPeakC: number;
    tMaxPeakRange: FieldRobustRange;
    minTempLowC: number;
    tMinLowRange: FieldRobustRange;
    anyRainRiskPct: number;
    totalRainMedMm: number;
    totalRainRange: FieldRobustRange;
    maxSnowRiskPct: number;
    totalSnowMaxCm: number;
    maxHot30ProbPct: number;
    maxWarm25ProbPct: number;
    maxFrostProbPct: number;
    maxStormProbPct: number;
    maxGustPeakKmh: number;
    gustPeakRange: FieldRobustRange;
    sunniestDayLabel: string;
    wettestDayLabel: string;
    hottestDayLabel: string;
    coldestDayLabel: string;
  };
}

const COMPASS_16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];

const MODEL_LABELS: Record<string, string> = {
  meteofrance_arome_france_hd: 'AROME HD',
  meteofrance_arpege_world: 'ARPEGE',
  icon_eu: 'ICON-EU',
  ecmwf_ifs025: 'ECMWF',
  gfs_seamless: 'GFS',
  ukmo_seamless: 'UKMO',
};

const WEATHER_LABELS: Record<number, string> = {
  0: 'Ciel dégagé',
  1: 'Ciel peu nuageux',
  2: 'Partiellement nuageux',
  3: 'Couvert',
  45: 'Brouillard',
  48: 'Brouillard givrant',
  51: 'Bruine faible',
  53: 'Bruine modérée',
  55: 'Bruine dense',
  56: 'Bruine verglaçante légère',
  57: 'Bruine verglaçante dense',
  61: 'Pluie faible',
  63: 'Pluie modérée',
  65: 'Pluie forte',
  66: 'Pluie verglaçante légère',
  67: 'Pluie verglaçante forte',
  71: 'Neige faible',
  73: 'Neige modérée',
  75: 'Neige forte',
  77: 'Grains de neige',
  80: 'Averses faibles',
  81: 'Averses modérées',
  82: 'Averses violentes',
  85: 'Averses de neige faibles',
  86: 'Averses de neige fortes',
  95: 'Orage',
  96: 'Orage avec grêle faible',
  99: 'Orage violent avec grêle',
};

const CITY_STOPWORDS = new Set([
  'moi', 'toi', 'nous', 'vous', 'elle', 'eux', 'ici', 'la', 'le', 'les', 'des', 'une', 'est',
  'demain', 'matin', 'soir', 'nuit', 'midi', 'aujourd', 'aujourdhui', 'heure', 'heures',
  'prochaines', 'prochains', 'jours', 'jour', 'semaine', 'week', 'weekend', 'meteo', 'météo',
  'pluie', 'neige', 'vent', 'soleil', 'gel', 'verglas', 'orage', 'orages', 'grele', 'grêle',
  'bruine', 'linge', 'sortir', 'dehors', 'routes', 'route', 'quoi', 'quand', 'quelle', 'quel',
  'france', 'altitude', 'bord', 'mer', 'nord', 'sud', 'est', 'ouest', 'centre', 'cote', 'côte',
  'temps', 'risque', 'froid', 'chaud', 'averse', 'averses', 'pic', 'calme', 'radar', 'direct',
]);

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function fmtFr(n: number, digits = 1): string {
  return n.toFixed(digits).replace('.', ',');
}

function fmtBand(low: number, high: number, unit: string): string {
  const l = round1(low);
  const h = round1(high);
  if (Math.abs(h - l) < 0.05) return `${String(l).replace('.', ',')}${unit}`;
  return `${String(l).replace('.', ',')}–${String(h).replace('.', ',')}${unit}`;
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toCompass(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  return COMPASS_16[Math.round(norm / 22.5) % 16];
}

function angularDiff(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return d;
}

function weatherLabel(code: number): string {
  return WEATHER_LABELS[code] || 'Temps variable';
}

function estimateWetBulbC(tempC: number, rh: number): number {
  const r = Math.max(5, Math.min(100, rh));
  const tw =
    tempC * Math.atan(0.151977 * Math.sqrt(r + 8.313659)) +
    Math.atan(tempC + r) -
    Math.atan(r - 1.676331) +
    0.00391838 * Math.pow(r, 1.5) * Math.atan(0.023101 * r) -
    4.686035;
  return round1(tw);
}

function estimateDbz(rainMmH: number, snowCmH: number): number {
  const eff = Math.max(rainMmH, snowCmH * 1.1);
  if (eff <= 0.02) return 0;
  const z = 200 * Math.pow(eff, 1.6);
  return Math.max(5, Math.min(68, Math.round(10 * Math.log10(Math.max(1, z)))));
}

function formatDurationMinutes(minutes: number): string {
  const m = Math.max(5, Math.round(minutes / 5) * 5);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h${String(rem).padStart(2, '0')}` : `${h}h`;
}

function formatHourLabel(iso: string): string {
  const match = iso.match(/T(\d{2}):(\d{2})/);
  if (match) return `${match[1]}h${match[2] === '00' ? '' : match[2]}`;
  return iso.slice(11, 16) || iso;
}

function buildContiguousWindow(times: string[], flags: boolean[]): string | null {
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < flags.length; i += 1) {
    if (flags[i]) {
      if (curStart === -1) curStart = i;
      curLen += 1;
      if (curLen > bestLen) {
        bestLen = curLen;
        bestStart = curStart;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestStart === -1 || bestLen === 0) return null;
  const s = formatHourLabel(times[bestStart]);
  const endIdx = Math.min(times.length - 1, bestStart + bestLen);
  const e = formatHourLabel(times[endIdx]);
  if (bestLen === 1) return `vers ${s}`;
  return `${s}–${e}`;
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function computeRobustRange(values: number[], digits = 1): FieldRobustRange {
  const clean = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (clean.length === 0) {
    return { min: 0, p10: 0, p25: 0, med: 0, p75: 0, p90: 0, max: 0, iqr: 0, outlierCount: 0, coreCount: 0 };
  }
  const f = (v: number) => Number(v.toFixed(digits));
  const q1 = quantile(clean, 0.25);
  const q3 = quantile(clean, 0.75);
  const iqr = q3 - q1;
  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;
  const core = iqr > 0 && clean.length >= 4 ? clean.filter((v) => v >= lower && v <= upper) : clean;
  return {
    min: f(clean[0]),
    p10: f(quantile(clean, 0.1)),
    p25: f(q1),
    med: f(quantile(clean, 0.5)),
    p75: f(q3),
    p90: f(quantile(clean, 0.9)),
    max: f(clean[clean.length - 1]),
    iqr: f(iqr),
    outlierCount: clean.length - core.length,
    coreCount: core.length,
  };
}

function reliabilityLabelFromPct(pct: number): string {
  if (pct >= 82) return 'Très fiable';
  if (pct >= 68) return 'Bonne fiabilité';
  if (pct >= 52) return 'Fiabilité modérée';
  return 'Incertaine';
}

function classifyPhase(
  code: number,
  tempC: number,
  wetBulbC: number,
  rainMmH: number,
  snowCmH: number,
  freezingLevelM: number | null,
  altitudeM: number
): { id: string; label: string } {
  if (code === 56 || code === 57 || code === 66 || code === 67) {
    return { id: 'freezing_rain', label: 'Pluie ou bruine verglaçante' };
  }
  if (code === 96 || code === 99) {
    return { id: 'hail', label: 'Orage avec risque de grêle' };
  }
  if (code === 95) {
    return { id: 'storm', label: 'Orage' };
  }
  if (snowCmH >= 0.05 || (code >= 71 && code <= 77) || code === 85 || code === 86) {
    if (rainMmH >= 0.2 || wetBulbC >= 1.2) {
      return { id: 'sleet', label: 'Pluie et neige mêlées' };
    }
    return { id: 'snow', label: 'Neige' };
  }
  if (code === 51 || code === 53 || code === 55) {
    return { id: 'drizzle', label: 'Bruine' };
  }
  if (rainMmH >= 0.05 || (code >= 61 && code <= 65) || (code >= 80 && code <= 82)) {
    const lowFreeze = freezingLevelM !== null && freezingLevelM <= altitudeM + 250;
    if (wetBulbC <= 0.8 || (lowFreeze && tempC <= 2.2)) {
      return { id: 'sleet', label: 'Pluie-neige possible' };
    }
    if (rainMmH < 0.45) {
      return { id: 'light_rain', label: 'Pluie faible' };
    }
    return { id: 'rain', label: 'Pluie' };
  }
  return { id: 'dry', label: 'Sec' };
}

function destinationPoint(lat: number, lon: number, bearingDeg: number, distKm: number): { lat: number; lon: number } {
  const R = 6371;
  const brng = (bearingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lon1 = (lon * Math.PI) / 180;
  const d = distKm / R;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng)
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );
  return {
    lat: Number(((lat2 * 180) / Math.PI).toFixed(4)),
    lon: Number(((lon2 * 180) / Math.PI).toFixed(4)),
  };
}

function latLonToTile(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { x, y };
}

async function fetchJsonWithTimeout<T = any>(url: string, timeoutMs = 8500): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractCityCandidates(question: string): string[] {
  const candidates: string[] = [];
  const patterns = [
    /(?:à|a|sur|vers|dans|pour|près de|pres de|autour de)\s+([A-ZÀ-ÖØ-Ýa-zà-öø-ÿ][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'’-]{2,28}(?:[\s-][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'’-]{2,20}){0,2})/gi,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(question)) !== null) {
      const raw = m[1]
        .replace(/\b(demain|aujourd'hui|aujourdhui|ce|cette|cet|les|des|dans|pour|sur|avec|sans|et|ou)\b.*$/i, '')
        .trim()
        .replace(/[?!.,;:]+$/g, '');
      if (raw.length < 3) continue;
      const norm = normalizeText(raw);
      const tokens = norm.split(' ').filter(Boolean);
      if (tokens.length === 0 || tokens.every((t) => CITY_STOPWORDS.has(t))) continue;
      if (CITY_STOPWORDS.has(tokens[0])) continue;
      if (!candidates.includes(raw)) candidates.push(raw);
    }
  }
  return candidates.slice(0, 2);
}

export async function resolveFieldLocationFromQuestion(params: {
  question: string;
  fallbackLat: number;
  fallbackLon: number;
  fallbackName: string;
  fallbackAltitude?: number;
  skipAutoDetect?: boolean;
}): Promise<FieldResolvedLocation> {
  const base: FieldResolvedLocation = {
    name: params.fallbackName,
    label: params.fallbackName,
    lat: params.fallbackLat,
    lon: params.fallbackLon,
    altitude: params.fallbackAltitude,
    autoDetected: false,
  };
  if (params.skipAutoDetect || !params.question.trim()) return base;

  const candidates = extractCityCandidates(params.question);
  if (candidates.length === 0) return base;

  const fallbackNorm = normalizeText(params.fallbackName);
  for (const cand of candidates) {
    const candNorm = normalizeText(cand);
    if (!candNorm || candNorm === fallbackNorm || fallbackNorm.includes(candNorm)) continue;
    const qs = new URLSearchParams({
      name: cand,
      count: '3',
      language: 'fr',
      format: 'json',
    });
    const geo = await fetchJsonWithTimeout<any>(
      `https://geocoding-api.open-meteo.com/v1/search?${qs.toString()}`,
      4500
    );
    const results: any[] = Array.isArray(geo?.results) ? geo.results : [];
    const hit = results.find((r) => {
      const n = normalizeText(String(r?.name || ''));
      const pop = Number(r?.population || 0);
      return (n === candNorm || n.startsWith(candNorm)) && (r?.country_code === 'FR' || pop >= 20000);
    });
    if (hit && Number.isFinite(Number(hit.latitude)) && Number.isFinite(Number(hit.longitude))) {
      const hitName = String(hit.name);
      return {
        name: hitName,
        label: [hitName, hit.admin1, hit.country].filter(Boolean).join(', '),
        lat: Number(hit.latitude),
        lon: Number(hit.longitude),
        altitude: typeof hit.elevation === 'number' ? Math.round(hit.elevation) : undefined,
        autoDetected: true,
        previousName: params.fallbackName,
      };
    }
  }

  return base;
}

function buildOpenMeteoBaseUrl(envKey?: string): string {
  return envKey ? 'https://customer-api.open-meteo.com/v1/forecast' : 'https://api.open-meteo.com/v1/forecast';
}

function buildAnalysis24h(
  ev: FieldVerificationEvidence,
  mm: FieldMultiModel24h | null,
  question: string
): FieldVerificationAnalysis {
  const c = ev.current;
  const f = ev.forecastSummary24h;
  const qNorm = normalizeText(question);
  const rp = ev.radarPixelAnalysis;
  const isWetOnRadar = Boolean(rp?.available && rp.radarHasRainNow);
  const isNearbyOnRadar = Boolean(rp?.available && rp.radarHasNearbyRain);
  const isWetNow = c.rainMmH >= 0.05 || c.snowCmH >= 0.05 || isWetOnRadar;
  const isRisky =
    f.stormHoursCount > 0 ||
    f.hasVerglasRisk ||
    f.hasHailRisk ||
    f.maxGust24hKmh >= 70 ||
    rp?.overStation.intensityLevel === 'severe' ||
    rp?.overStation.intensityLevel === 'heavy';
  const nearest = ev.approachingEchoes[0] || null;

  const asksSun = /soleil|eclairc|ensoleil|uv|bronzer|beau temps/.test(qNorm);
  const asksSnow = /neige|flocon|blanch|poudreuse|pluie.neige/.test(qNorm);
  const asksStorm = /orage|grele|gresil|eclaire|tonnerre/.test(qNorm);
  const asksWind = /vent|rafale|tempete|calme/.test(qNorm);
  const asksFrost = /gel|verglas|gliss|geler|froid|route/.test(qNorm);
  const asksLaundry = /linge|sech/.test(qNorm);
  const asksOuting = /sortir|balade|marche|sport|velo|courir|meilleur moment|creneau/.test(qNorm);
  const asksRainOrRadar = /plui|pleuv|bruin|radar|averse|mouill|goutte|fort/.test(qNorm);

  let verdictTitle = isWetOnRadar && (rp?.radarVsForecastMismatch || rp?.overStation.intensityLevel === 'heavy' || rp?.overStation.intensityLevel === 'severe')
    ? `${rp!.overStation.intensityLabel} détectée au radar à ${ev.locationName}`
    : isRisky
    ? f.hasVerglasRisk
      ? 'Prudence : risque de verglas'
      : f.hasHailRisk
      ? 'Averses orageuses & risque de grêle'
      : f.stormHoursCount > 0
      ? 'Orages à surveiller aujourd’hui'
      : 'Coup de vent attendu aujourd’hui'
    : isWetOnRadar
    ? `${rp!.overStation.intensityLabel} en cours à ${ev.locationName}`
    : isWetNow
    ? `${c.phaseLabel} en cours à ${ev.locationName}`
    : isNearbyOnRadar && rp?.nearestWetCell
    ? `Averse proche au radar (${rp.nearestWetCell.distanceKm} km)`
    : nearest
    ? `Averses en approche (${nearest.distanceKm} km)`
    : f.precipHoursCount > 0
    ? 'Quelques averses prévues d’ici 24h'
    : 'Temps globalement calme et sec';

  let verdictTone: FieldVerificationAnalysis['verdictTone'] =
    isRisky || (isWetOnRadar && rp?.radarVsForecastMismatch)
      ? 'watch'
      : isWetNow || isNearbyOnRadar || nearest
      ? 'possible'
      : 'calm';

  let bestSlotBadge = isWetOnRadar
    ? `Radar direct : ${rp!.overStation.intensityLabel.toLowerCase()} (~${fmtFr(rp!.overStation.estimatedMmH)} mm/h)`
    : isNearbyOnRadar && rp?.nearestWetCell
    ? `Radar : pluie à ${rp.nearestWetCell.distanceKm} km (${rp.nearestWetCell.bearingCompass})`
    : f.bestOutingWindow
    ? `Sortie idéale : ${f.bestOutingWindow}`
    : f.bestSunWindow
    ? `Soleil : ${f.bestSunWindow}`
    : 'Pas de créneau sec franchement dégagé';

  const mmNote = mm
    ? ` Les ${mm.modelsCount} sources météo comparées s’accordent à ${mm.agreementPct}% (${mm.reliabilityLabel.toLowerCase()}) avec une pluie probable entre ${fmtBand(mm.rainRange.p25, mm.rainRange.p75, ' mm')} (médiane ${fmtFr(mm.rainRange.med)} mm).`
    : '';

  const radarNote =
    rp?.available && rp.mismatchSummary
      ? ` ⚠️ ${rp.mismatchSummary}`
      : isWetOnRadar
      ? ` Le radar Doppler en direct confirme bien ces précipitations (~${fmtFr(rp!.overStation.estimatedMmH)} mm/h, ${rp!.overStation.wetRatioPct}% de la zone immédiate touchée).`
      : '';

  let directAnswer =
    `Actuellement à ${ev.locationName}, il fait ${fmtFr(c.tempC)}°C (ressenti ${fmtFr(c.feelsLikeC)}°C).` +
    (isWetOnRadar
      ? ` Le radar Doppler en direct détecte ${rp!.overStation.intensityLabel.toLowerCase()} au-dessus de votre secteur (~${fmtFr(rp!.overStation.estimatedMmH)} mm/h, ${rp!.trendLabel.toLowerCase()}).`
      : isWetNow
      ? ` On observe ${fmtFr(c.rainMmH)} mm/h de ${c.phaseLabel.toLowerCase()}.`
      : isNearbyOnRadar && rp?.nearestWetCell
      ? ` Une averse apparaît sur le radar à ${rp.nearestWetCell.distanceKm} km au ${rp.nearestWetCell.bearingCompass} (${rp.trendLabel.toLowerCase()}).`
      : f.nextOnsetTime
      ? ` Les prochaines gouttes ou flocons pourraient arriver vers ${f.nextOnsetTime}.`
      : ' Pas de pluie notable annoncée sur le radar ni dans les prochaines heures.') +
    radarNote +
    mmNote;

  if (asksRainOrRadar && (isWetOnRadar || isNearbyOnRadar)) {
    verdictTone = rp?.radarVsForecastMismatch || rp?.overStation.intensityLevel === 'heavy' || rp?.overStation.intensityLevel === 'severe' ? 'watch' : 'possible';
    directAnswer =
      (isWetOnRadar
        ? `Oui, le radar Doppler détecte bien ${rp!.overStation.intensityLabel.toLowerCase()} à ${ev.locationName} (~${fmtFr(rp!.overStation.estimatedMmH)} mm/h, ${rp!.overStation.wetRatioPct}% de la zone immédiate sous écho).`
        : `Une cellule active est visible juste à côté sur le radar (${rp!.nearestWetCell?.distanceKm ?? '—'} km au ${rp!.nearestWetCell?.bearingCompass ?? '—'}, ${rp!.nearestWetCell?.intensityLabel.toLowerCase() ?? 'averse'}).`) +
      ` Tendance 20 min : ${rp!.trendLabel.toLowerCase()}.` +
      (rp?.mismatchSummary ? ` ${rp.mismatchSummary}` : '') +
      mmNote;
  }

  if (asksFrost) {
    verdictTitle = f.hasVerglasRisk
      ? 'Risque de verglas à surveiller'
      : f.frostWindow
      ? 'Risque de gelées locales'
      : 'Pas de gel ni de verglas attendu';
    verdictTone = f.hasVerglasRisk ? 'danger' : f.frostWindow ? 'watch' : 'calm';
    bestSlotBadge = f.verglasWindow
      ? `Verglas : ${f.verglasWindow}`
      : f.frostWindow
      ? `Gel : ${f.frostWindow}`
      : `Mini prévu : ${fmtFr(f.minTemp24hC)}°C`;
    directAnswer = f.hasVerglasRisk
      ? `Prudence sur les routes à ${ev.locationName} : risque de verglas ${f.verglasWindow ? `sur ${f.verglasWindow}` : "d'ici demain matin"} (mini ${fmtFr(f.minTemp24hC)}°C avec chaussée humide ou rosée givrante).`
      : f.frostWindow
      ? `Des gelées sont attendues à ${ev.locationName} sur ${f.frostWindow} (mini ${fmtFr(f.minTemp24hC)}°C) : restez attentif dans les zones ombragées ou humides.`
      : `Non, pas de gel ni de verglas généralisé prévu à ${ev.locationName} : la température la plus basse restera autour de ${fmtFr(f.minTemp24hC)}°C (actuellement ${fmtFr(c.tempC)}°C, point de rosée ${fmtFr(c.dewPointC)}°C).`;
  } else if (asksSun) {
    verdictTitle = f.bestSunWindow
      ? `Soleil prévu (${fmtFr(f.sunshineHours24h)} h)`
      : 'Pas de vrai soleil aujourd’hui';
    verdictTone = f.sunshineHours24h >= 2 ? 'calm' : f.bestSunWindow ? 'possible' : 'unlikely';
    bestSlotBadge = f.bestSunWindow ? `Soleil : ${f.bestSunWindow}` : 'Aucune éclaircie franche sur 24h';
    directAnswer = f.bestSunWindow
      ? `Oui, vous devriez voir le soleil à ${ev.locationName} (environ ${fmtFr(f.sunshineHours24h)} h cumulées sur 24h, UV max ${fmtFr(f.uvMax24h)}). Meilleur créneau : ${f.bestSunWindow}.`
      : `Non, le ciel restera très chargé à ${ev.locationName} sans vraie éclaircie attendue sur les prochaines 24h (${fmtFr(f.sunshineHours24h)} h estimées).`;
  } else if (asksSnow) {
    verdictTitle = f.hasSnowRisk ? 'Risque de neige ou pluie-neige' : 'Pas de neige attendue ici';
    verdictTone = f.hasSnowRisk ? 'watch' : 'unlikely';
    bestSlotBadge = f.snowWindow
      ? `Neige : ${f.snowWindow}`
      : `Limite gel : ${c.freezingLevelM !== null ? `${c.freezingLevelM} m` : 'en altitude'}`;
    directAnswer = f.hasSnowRisk
      ? `Oui, de la neige ou pluie-neige est possible à ${ev.locationName}${f.snowWindow ? ` sur ${f.snowWindow}` : ''} (cumul estimé ~${fmtFr(f.totalSnowCm24h)} cm, limite du gel vers ${c.freezingLevelM ?? '—'} m).`
      : `Non, pas de neige prévue à ${ev.locationName} (${ev.altitudeM} m) sur 24h : la température reste trop douce (mini ${fmtFr(f.minTemp24hC)}°C, limite du gel vers ${c.freezingLevelM ?? '—'} m).`;
  } else if (asksStorm) {
    verdictTitle = f.hasHailRisk
      ? 'Orages avec risque de grêle'
      : f.stormHoursCount > 0
      ? 'Risque d’orage sur 24h'
      : 'Pas d’orage ni de grêle prévu';
    verdictTone = f.hasHailRisk || f.stormHoursCount > 0 ? 'watch' : 'calm';
    bestSlotBadge = f.hailWindow
      ? `Grêle possible : ${f.hailWindow}`
      : f.stormWindow
      ? `Orages : ${f.stormWindow}`
      : 'Atmosphère calme (risque très faible)';
    directAnswer =
      f.stormHoursCount > 0 || f.hasHailRisk
        ? `Prudence à ${ev.locationName} : ${f.stormHoursCount} h à risque orageux${f.stormWindow ? ` (${f.stormWindow})` : ''}${f.hasHailRisk ? `, avec un risque local de grêle${f.hailWindow ? ` (${f.hailWindow})` : ''}` : ''}.`
        : `Bonne nouvelle : aucun risque marqué d’orage ni de grêle à ${ev.locationName} sur les prochaines 24h.`;
  } else if (asksWind) {
    verdictTitle = f.maxGust24hKmh >= 65 ? `Vent soutenu (pic ${f.maxGust24hKmh} km/h)` : `Vent modéré (max ${f.maxGust24hKmh} km/h)`;
    verdictTone = f.maxGust24hKmh >= 70 ? 'watch' : 'calm';
    bestSlotBadge = f.calmestWindWindow
      ? `Plus calme : ${f.calmestWindWindow}`
      : `Pic : ${f.maxGust24hKmh} km/h vers ${f.maxGustTime ?? '—'}`;
    directAnswer = `Les rafales atteindront jusqu’à ${f.maxGust24hKmh} km/h${f.maxGustTime ? ` vers ${f.maxGustTime}` : ''}.${f.calmestWindWindow ? ` Le créneau le plus calme sera ${f.calmestWindWindow}.` : ''}`;
  } else if (asksLaundry) {
    verdictTitle = f.laundryWindow ? 'Séchage dehors possible' : 'Évitez le linge dehors';
    verdictTone = f.laundryWindow ? 'calm' : 'unlikely';
    bestSlotBadge = f.laundryWindow ? `Séchage : ${f.laundryWindow}` : 'Air trop humide ou pluvieux';
    directAnswer = f.laundryWindow
      ? `Oui, vous pouvez étendre votre linge sur ${f.laundryWindow} : temps sec, air moins humide et petite brise favorable.`
      : `Mieux vaut sécher le linge à l’intérieur : entre l’humidité ambiante (${c.humidityPct}%) et les averses prévues (${f.precipDurationLabel}), il ne sèchera pas bien dehors.`;
  } else if (asksOuting) {
    verdictTitle = f.bestOutingWindow ? 'Bon créneau disponible' : 'Conditions compliquées pour sortir';
    verdictTone = f.bestOutingWindow ? 'calm' : 'possible';
    bestSlotBadge = f.bestOutingWindow
      ? `Meilleur créneau : ${f.bestOutingWindow}`
      : 'Préférez une sortie courte et équipée';
    directAnswer = f.bestOutingWindow
      ? `Le meilleur créneau pour sortir à ${ev.locationName} est ${f.bestOutingWindow}.`
      : `Pas de longue fenêtre sèche idéale sur les 24h : prévoyez une veste imperméable et évitez les rafales vers ${f.maxGustTime ?? 'le pic venteux'}.`;
  }

  const movementSummary = nearest
    ? `Dans un rayon de 300 km, ${ev.approachingEchoes.length} zone(s) humide(s) viennent vers vous : la plus proche est à ${nearest.distanceKm} km au ${nearest.bearingCompass}${nearest.etaMinutes !== null ? ` (arrivée estimée ~${formatDurationMinutes(nearest.etaMinutes)})` : ''}.`
    : `Aucune zone de pluie active ne se dirige directement vers ${ev.locationName} dans les 300 km autour.`;

  const freezingTxt =
    c.freezingLevelM !== null
      ? `La limite du gel se situe vers ${c.freezingLevelM} m (votre lieu est à ${ev.altitudeM} m).`
      : `Température actuelle : ${fmtFr(c.tempC)}°C (mini 24h ${fmtFr(f.minTemp24hC)}°C).`;

  return {
    verdictTitle,
    verdictTone,
    confidencePct: mm?.agreementPct ?? 78,
    cautionNeeded: isRisky || f.hasSnowRisk,
    directAnswer,
    movementSummary,
    drizzleAssessment: ev.drizzleAnalysis.explanation,
    radarAnalysis: `${freezingTxt} Sur les 24 prochaines heures : ${fmtFr(f.totalRainMm24h)} mm de pluie et ~${fmtFr(f.totalSnowCm24h)} cm de neige prévus (dominant : ${f.dominantPhase24h}).`,
    satelliteAnalysis: `Le ciel est couvert à ${c.cloudCoverPct}% (nuages bas ${c.cloudLowPct}%), soleil cumulé ~${fmtFr(f.sunshineHours24h)} h, vent de ${c.windSpeedKmh} km/h (rafales ${c.windGustKmh} km/h) venant du ${c.windDirCompass}.`,
    arrivalEstimate: isWetNow && f.endTimeIfRaining
      ? `Précipitations jusqu’à environ ${f.endTimeIfRaining}`
      : nearest && nearest.etaMinutes !== null
      ? `Passage possible vers ${formatDurationMinutes(nearest.etaMinutes)}`
      : f.nextOnsetTime
      ? `Premiers passages vers ${f.nextOnsetTime}`
      : 'Rien de marqué dans les prochaines heures',
    fieldAdvice: isRisky
      ? 'Privilégiez la prudence lors des déplacements et surveillez l’évolution du ciel et des alertes locales.'
      : isWetNow || f.precipHoursCount > 0
      ? 'Prévoyez une veste imperméable et des vêtements adaptés à l’humidité si vous sortez.'
      : 'Conditions agréables pour sortir, avec une petite couche selon le vent et la fraîcheur.',
    bestSlotBadge,
  };
}

export async function runLiveFieldRadarVerify(params: {
  question: string;
  lat: number;
  lon: number;
  locationName: string;
  altitude?: number;
  skipAutoDetect?: boolean;
  openMeteoApiKey?: string;
}): Promise<{
  success: true;
  analysis: FieldVerificationAnalysis;
  evidence: FieldVerificationEvidence;
  multiModel24h: FieldMultiModel24h | null;
  resolvedLocation: FieldResolvedLocation;
  usedFallback: boolean;
}> {
  const resolvedLocation = await resolveFieldLocationFromQuestion({
    question: params.question,
    fallbackLat: params.lat,
    fallbackLon: params.lon,
    fallbackName: params.locationName,
    fallbackAltitude: params.altitude,
    skipAutoDetect: params.skipAutoDetect,
  });

  const baseUrl = buildOpenMeteoBaseUrl(params.openMeteoApiKey);
  const keyParam: Record<string, string> = params.openMeteoApiKey ? { apikey: params.openMeteoApiKey } : {};

  // 1) Station main current + hourly 24h
  const mainQs = new URLSearchParams({
    latitude: String(resolvedLocation.lat),
    longitude: String(resolvedLocation.lon),
    timezone: 'auto',
    forecast_days: '2',
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'dew_point_2m',
      'precipitation',
      'rain',
      'snowfall',
      'weather_code',
      'cloud_cover',
      'cloud_cover_low',
      'cloud_cover_mid',
      'cloud_cover_high',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'freezing_level_height',
      'cape',
    ].join(','),
    hourly: [
      'temperature_2m',
      'dew_point_2m',
      'relative_humidity_2m',
      'precipitation',
      'rain',
      'snowfall',
      'weather_code',
      'cloud_cover',
      'sunshine_duration',
      'uv_index',
      'wind_speed_10m',
      'wind_gusts_10m',
      'freezing_level_height',
      'cape',
    ].join(','),
    ...keyParam,
  });

  // 2) Multi-model 24h cross-check
  const mmModels = [
    'meteofrance_arome_france_hd',
    'meteofrance_arpege_world',
    'icon_eu',
    'ecmwf_ifs025',
    'gfs_seamless',
  ];
  const mmQs = new URLSearchParams({
    latitude: String(resolvedLocation.lat),
    longitude: String(resolvedLocation.lon),
    timezone: 'auto',
    forecast_days: '2',
    models: mmModels.join(','),
    hourly: 'temperature_2m,precipitation,snowfall,wind_gusts_10m,weather_code',
    ...keyParam,
  });

  // 3) Radial 300 km check (8 bearings x 2 distances = 16 points in 1 single batched request!)
  const ringSpecs: Array<{ bearing: number; dist: number; band: '0-75 km' | '75-150 km' | '150-300 km'; lat: number; lon: number }> = [];
  for (let b = 0; b < 360; b += 45) {
    for (const dist of [70, 180]) {
      const pt = destinationPoint(resolvedLocation.lat, resolvedLocation.lon, b, dist);
      ringSpecs.push({
        bearing: b,
        dist,
        band: dist <= 75 ? '0-75 km' : dist <= 150 ? '75-150 km' : '150-300 km',
        lat: pt.lat,
        lon: pt.lon,
      });
    }
  }
  const ringQs = new URLSearchParams({
    latitude: ringSpecs.map((r) => r.lat).join(','),
    longitude: ringSpecs.map((r) => r.lon).join(','),
    current: 'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,rain,snowfall,weather_code,cloud_cover_low',
    ...keyParam,
  });

  const [mainData, mmData, ringRaw, rvData, liveRadarPx] = await Promise.all([
    fetchJsonWithTimeout<any>(`${baseUrl}?${mainQs.toString()}`, 8500),
    fetchJsonWithTimeout<any>(`${baseUrl}?${mmQs.toString()}`, 8000),
    fetchJsonWithTimeout<any>(`${baseUrl}?${ringQs.toString()}`, 7500),
    fetchJsonWithTimeout<any>('https://api.rainviewer.com/public/weather-maps.json', 5000),
    analyzeLiveRadarPixelsWeb(resolvedLocation.lat, resolvedLocation.lon).catch((): LiveRadarPixelResult | null => null),
  ]);

  if (!mainData || !mainData.current || !mainData.hourly) {
    throw new Error('Données météo en direct temporairement indisponibles.');
  }

  const cur = mainData.current;
  const hr = mainData.hourly;
  const altitudeM =
    typeof resolvedLocation.altitude === 'number'
      ? resolvedLocation.altitude
      : typeof mainData.elevation === 'number'
      ? Math.round(mainData.elevation)
      : 0;

  const tempC = round1(Number(cur.temperature_2m ?? 0));
  const feelsLikeC = round1(Number(cur.apparent_temperature ?? tempC));
  const humidityPct = Math.round(Number(cur.relative_humidity_2m ?? 0));
  const dewPointC = round1(Number(cur.dew_point_2m ?? tempC));
  const wetBulbC = estimateWetBulbC(tempC, humidityPct);
  const modelRainMmH = round1(Number(cur.rain ?? cur.precipitation ?? 0));
  const radarInstantMmH =
    liveRadarPx?.available && liveRadarPx.radarHasRainNow ? liveRadarPx.overStation.estimatedMmH : 0;
  const rainMmH = round1(Math.max(modelRainMmH, radarInstantMmH));
  const snowCmH = round1(Number(cur.snowfall ?? 0));
  const curCode = Number(cur.weather_code ?? 0);
  const cloudCoverPct = Math.round(Number(cur.cloud_cover ?? 0));
  const cloudLowPct = Math.round(Number(cur.cloud_cover_low ?? 0));
  const cloudMidPct = Math.round(Number(cur.cloud_cover_mid ?? 0));
  const cloudHighPct = Math.round(Number(cur.cloud_cover_high ?? 0));
  const windSpeedKmh = Math.round(Number(cur.wind_speed_10m ?? 0));
  const windGustKmh = Math.round(Number(cur.wind_gusts_10m ?? windSpeedKmh));
  const windDirDeg = Number(cur.wind_direction_10m ?? 0);
  const windDirCompass = toCompass(windDirDeg);
  const steeringSpeedKmh = Math.max(15, Math.round(windSpeedKmh * 1.4));
  const freezingLevelM =
    typeof cur.freezing_level_height === 'number' ? Math.round(cur.freezing_level_height) : null;
  const capeJkg = Math.round(Number(cur.cape ?? 0));
  const phase =
    radarInstantMmH >= 4.0 && tempC > 1.5
      ? { id: 'rain', label: 'Pluie forte (radar)' }
      : radarInstantMmH >= 1.0 && tempC > 1.5
      ? { id: 'rain', label: 'Pluie modérée (radar)' }
      : classifyPhase(curCode, tempC, wetBulbC, rainMmH, snowCmH, freezingLevelM, altitudeM);
  const radarDbz = Math.max(
    estimateDbz(rainMmH, snowCmH),
    liveRadarPx?.available ? liveRadarPx.overStation.p90DbzEstimate : 0
  );

  // Align hourly slice to current time -> next 24h
  const times: string[] = Array.isArray(hr.time) ? hr.time : [];
  const curTimeStr = typeof cur.time === 'string' ? cur.time.slice(0, 13) : '';
  let startIdx = times.findIndex((t) => t.slice(0, 13) >= curTimeStr);
  if (startIdx < 0) startIdx = 0;
  const sliceTimes = times.slice(startIdx, startIdx + 24);
  const n = sliceTimes.length || 24;

  const precipFlags: boolean[] = [];
  const sunFlags: boolean[] = [];
  const outingFlags: boolean[] = [];
  const laundryFlags: boolean[] = [];
  const snowFlags: boolean[] = [];
  const stormFlags: boolean[] = [];
  const hailFlags: boolean[] = [];
  const frostFlags: boolean[] = [];
  const verglasFlags: boolean[] = [];

  let totalRainMm24h = 0;
  let totalSnowCm24h = 0;
  let sunshineSec24h = 0;
  let uvMax24h = 0;
  let maxGust24hKmh = 0;
  let maxGustTime: string | null = null;
  let maxCape24h = 0;
  let lightPrecipHours24h = 0;
  let minTemp24hC = tempC;
  let maxTemp24hC = tempC;
  let minWindVal = Infinity;
  let calmIdx = -1;
  let nextOnsetTime: string | null = null;
  let nextOnsetMinutesAway: number | null = null;
  let endTimeIfRaining: string | null = null;
  const isRainingNow = rainMmH >= 0.05 || snowCmH >= 0.05;
  let phaseCounts: Record<string, number> = {};

  for (let i = 0; i < n; i += 1) {
    const idx = startIdx + i;
    const tIso = sliceTimes[i] || '';
    const tTemp = Number(hr.temperature_2m?.[idx] ?? tempC);
    const tDew = Number(hr.dew_point_2m?.[idx] ?? tTemp);
    const tRh = Number(hr.relative_humidity_2m?.[idx] ?? humidityPct);
    const tPrecip = Math.max(0, Number(hr.precipitation?.[idx] ?? 0));
    const tRain = Math.max(0, Number(hr.rain?.[idx] ?? tPrecip));
    const tSnow = Math.max(0, Number(hr.snowfall?.[idx] ?? 0));
    const tCode = Number(hr.weather_code?.[idx] ?? 0);
    const tCloud = Number(hr.cloud_cover?.[idx] ?? 0);
    const tSunSec = Math.max(0, Number(hr.sunshine_duration?.[idx] ?? 0));
    const tUv = Math.max(0, Number(hr.uv_index?.[idx] ?? 0));
    const tWind = Math.max(0, Number(hr.wind_speed_10m?.[idx] ?? 0));
    const tGust = Math.max(tWind, Number(hr.wind_gusts_10m?.[idx] ?? tWind));
    const tFl = typeof hr.freezing_level_height?.[idx] === 'number' ? hr.freezing_level_height[idx] : freezingLevelM;
    const tCape = Math.max(0, Number(hr.cape?.[idx] ?? 0));
    const tWb = estimateWetBulbC(tTemp, tRh);

    if (tTemp < minTemp24hC) minTemp24hC = tTemp;
    if (tTemp > maxTemp24hC) maxTemp24hC = tTemp;
    totalRainMm24h += tRain;
    // Strict guard against warm false snow accumulation
    const effectiveSnow = tTemp <= 2.2 ? tSnow : 0;
    totalSnowCm24h += effectiveSnow;
    sunshineSec24h += tSunSec;
    if (tUv > uvMax24h) uvMax24h = tUv;
    if (tGust > maxGust24hKmh) {
      maxGust24hKmh = Math.round(tGust);
      maxGustTime = formatHourLabel(tIso);
    }
    if (tCape > maxCape24h) maxCape24h = Math.round(tCape);
    if (tWind < minWindVal) {
      minWindVal = tWind;
      calmIdx = i;
    }

    const pInfo = classifyPhase(tCode, tTemp, tWb, tRain, effectiveSnow, tFl, altitudeM);
    const isWet = tPrecip >= 0.08 || effectiveSnow >= 0.05 || tCode >= 51;
    if (isWet) {
      phaseCounts[pInfo.label] = (phaseCounts[pInfo.label] || 0) + 1;
      if (tPrecip < 0.6 || tCode === 51 || tCode === 53 || tCode === 55) lightPrecipHours24h += 1;
    }
    precipFlags.push(isWet);
    if (!isRainingNow && isWet && nextOnsetTime === null && i > 0) {
      nextOnsetTime = formatHourLabel(tIso);
      nextOnsetMinutesAway = i * 60;
    }
    if (isRainingNow && !isWet && endTimeIfRaining === null && i > 0) {
      endTimeIfRaining = formatHourLabel(tIso);
    }

    const isStorm = tCode === 95 || tCode === 96 || tCode === 99 || tCape >= 900;
    const isHail = tCode === 96 || tCode === 99 || (isStorm && tCape >= 1400);
    const isSnow = effectiveSnow >= 0.05 || ((tCode >= 71 && tCode <= 77) && tTemp <= 2.2) || tCode === 85 || tCode === 86;
    const isFrost = tTemp <= 0.5;
    const isFreezingCode = tCode === 56 || tCode === 57 || tCode === 66 || tCode === 67 || tCode === 48;
    const isVerglas =
      isFreezingCode ||
      (tTemp <= 1.0 && (isWet || (tTemp - tDew <= 1.8 && tRh >= 88))) ||
      (tTemp <= 0 && tPrecip > 0);

    snowFlags.push(isSnow);
    stormFlags.push(isStorm);
    hailFlags.push(isHail);
    frostFlags.push(isFrost);
    verglasFlags.push(isVerglas);
    sunFlags.push(tSunSec >= 1200 || (tCloud <= 45 && !isWet && tUv >= 0.5));
    outingFlags.push(!isWet && !isStorm && tGust < 45);
    laundryFlags.push(!isWet && tRh < 78 && tWind >= 4 && tGust < 50 && tCloud < 85 && tTemp >= 6);
  }

  const precipHoursCount = precipFlags.filter(Boolean).length;
  const stormHoursCount = stormFlags.filter(Boolean).length;
  const hasSnowRisk = snowFlags.some(Boolean);
  const hasHailRisk = hailFlags.some(Boolean);
  const hasVerglasRisk = verglasFlags.some(Boolean);
  const hasGresilRisk = phaseCounts['Pluie-neige possible'] > 0;
  const dominantPhase24h =
    Object.entries(phaseCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Sec';

  // Ring cells
  const ringArr: any[] = Array.isArray(ringRaw) ? ringRaw : ringRaw ? [ringRaw] : [];
  const approachingEchoes: FieldRadarRingCell[] = [];
  const tangentialEchoes: FieldRadarRingCell[] = [];
  const recedingEchoes: FieldRadarRingCell[] = [];
  let upwindDrizzleCellsCount = 0;

  ringSpecs.forEach((spec, idx) => {
    const r = ringArr[idx]?.current;
    if (!r) return;
    const rTemp = round1(Number(r.temperature_2m ?? tempC));
    const rRh = Math.round(Number(r.relative_humidity_2m ?? 70));
    const rDew = round1(Number(r.dew_point_2m ?? rTemp));
    const rRain = round1(Number(r.rain ?? r.precipitation ?? 0));
    const rSnow = round1(Number(r.snowfall ?? 0));
    const rCode = Number(r.weather_code ?? 0);
    const rCloudLow = Math.round(Number(r.cloud_cover_low ?? 0));
    const isDrizzleOrLight = rCode === 51 || rCode === 53 || rCode === 55 || (rRain >= 0.05 && rRain < 0.5);
    const isActive = rRain >= 0.05 || rSnow >= 0.05 || rCode >= 51;
    if (!isActive) return;

    const wb = estimateWetBulbC(rTemp, rRh);
    const ph = classifyPhase(rCode, rTemp, wb, rRain, rSnow, freezingLevelM, altitudeM);
    const diffFromUpwind = angularDiff(spec.bearing, windDirDeg);
    const motionStatus: 'approaching' | 'tangential' | 'receding' =
      diffFromUpwind <= 55 ? 'approaching' : diffFromUpwind >= 125 ? 'receding' : 'tangential';
    const etaMinutes =
      motionStatus === 'approaching' ? Math.round((spec.dist / Math.max(12, steeringSpeedKmh)) * 60) : null;
    if (motionStatus === 'approaching' && isDrizzleOrLight) upwindDrizzleCellsCount += 1;

    const cell: FieldRadarRingCell = {
      distanceKm: spec.dist,
      distanceBand: spec.band,
      bearingDeg: spec.bearing,
      bearingCompass: toCompass(spec.bearing),
      rainMmH: rRain,
      snowCmH: rSnow,
      tempC: rTemp,
      humidityPct: rRh,
      dewPointSpreadC: round1(Math.max(0, rTemp - rDew)),
      cloudLowPct: rCloudLow,
      phaseLabel: ph.label,
      phaseId: ph.id,
      radarDbz: estimateDbz(rRain, rSnow),
      etaMinutes,
      motionStatus,
      motionLabel:
        motionStatus === 'approaching'
          ? 'En approche'
          : motionStatus === 'receding'
          ? 'S’éloigne'
          : 'Passe à côté',
      isDrizzleOrLight,
    };

    if (motionStatus === 'approaching') approachingEchoes.push(cell);
    else if (motionStatus === 'receding') recedingEchoes.push(cell);
    else tangentialEchoes.push(cell);
  });

  approachingEchoes.sort((a, b) => a.distanceKm - b.distanceKm);
  tangentialEchoes.sort((a, b) => a.distanceKm - b.distanceKm);
  recedingEchoes.sort((a, b) => a.distanceKm - b.distanceKm);

  const dewPointSpreadC = round1(Math.max(0, tempC - dewPointC));
  const isDrizzleCodeNow = curCode === 51 || curCode === 53 || curCode === 55;
  const isLightRainCodeNow = curCode === 61 || curCode === 80 || (rainMmH > 0 && rainMmH < 0.45);
  const hasDrizzleSignature =
    isDrizzleCodeNow ||
    isLightRainCodeNow ||
    (cloudLowPct >= 80 && dewPointSpreadC <= 1.8 && humidityPct >= 88);
  const radarBlindspotWarning = hasDrizzleSignature && radarDbz < 18;

  // RainViewer metadata (for tile preview link)
  const latestRadar = Array.isArray(rvData?.radar?.past) ? rvData.radar.past[rvData.radar.past.length - 1] : null;
  const latestSat = Array.isArray(rvData?.satellite?.infrared)
    ? rvData.satellite.infrared[rvData.satellite.infrared.length - 1]
    : null;
  const zoom = 7;
  const tile = latLonToTile(resolvedLocation.lat, resolvedLocation.lon, zoom);
  const host = typeof rvData?.host === 'string' ? rvData.host : 'https://tilecache.rainviewer.com';

  // Multi-model 24h consensus
  let multiModel24h: FieldMultiModel24h | null = null;
  if (mmData?.hourly) {
    const mmTimes: string[] = Array.isArray(mmData.hourly.time) ? mmData.hourly.time : [];
    let mmStart = mmTimes.findIndex((t) => t.slice(0, 13) >= curTimeStr);
    if (mmStart < 0) mmStart = 0;

    const usedNames: string[] = [];
    const rainTotals: number[] = [];
    const snowTotals: number[] = [];
    const tMins: number[] = [];
    const tMaxs: number[] = [];
    const gusts: number[] = [];
    let hailRiskModelsCount = 0;

    for (const mId of mmModels) {
      const pArr = mmData.hourly[`precipitation_${mId}`];
      const tArr = mmData.hourly[`temperature_2m_${mId}`];
      const sArr = mmData.hourly[`snowfall_${mId}`];
      const gArr = mmData.hourly[`wind_gusts_10m_${mId}`];
      const cArr = mmData.hourly[`weather_code_${mId}`];
      if (!Array.isArray(tArr)) continue;
      const sliceT = tArr.slice(mmStart, mmStart + 24).filter((v: any) => typeof v === 'number');
      if (sliceT.length < 12) continue;

      usedNames.push(MODEL_LABELS[mId] || mId);
      let rSum = 0;
      let sSum = 0;
      let gMax = 0;
      let hasHail = false;
      for (let i = 0; i < 24; i += 1) {
        const idx = mmStart + i;
        const pVal = Number(pArr?.[idx] ?? 0);
        const tVal = Number(tArr?.[idx] ?? 10);
        const sVal = tVal <= 2.2 ? Number(sArr?.[idx] ?? 0) : 0;
        const gVal = Number(gArr?.[idx] ?? 0);
        const cVal = Number(cArr?.[idx] ?? 0);
        if (Number.isFinite(pVal)) rSum += Math.max(0, pVal);
        if (Number.isFinite(sVal)) sSum += Math.max(0, sVal);
        if (Number.isFinite(gVal) && gVal > gMax) gMax = gVal;
        if (cVal === 96 || cVal === 99) hasHail = true;
      }
      rainTotals.push(round1(rSum));
      snowTotals.push(round1(sSum));
      tMins.push(round1(Math.min(...sliceT)));
      tMaxs.push(round1(Math.max(...sliceT)));
      gusts.push(Math.round(gMax));
      if (hasHail) hailRiskModelsCount += 1;
    }

    if (usedNames.length >= 2) {
      const rainRange = computeRobustRange(rainTotals, 1);
      const snowRange = computeRobustRange(snowTotals, 1);
      const tMinRange = computeRobustRange(tMins, 1);
      const tMaxRange = computeRobustRange(tMaxs, 1);
      const gustRange = computeRobustRange(gusts, 0);
      const spreadPenalty =
        Math.min(28, tMaxRange.iqr * 6) + Math.min(22, rainRange.iqr * 2.5) + Math.min(12, gustRange.iqr * 0.4);
      const agreementPct = Math.max(42, Math.min(96, Math.round(94 - spreadPenalty)));
      multiModel24h = {
        modelsUsed: usedNames,
        modelsCount: usedNames.length,
        coreModelsCount: rainRange.coreCount,
        agreementPct,
        reliabilityLabel: reliabilityLabelFromPct(agreementPct),
        outlierCount: Math.max(rainRange.outlierCount, tMaxRange.outlierCount),
        rainMinMm: rainRange.min,
        rainMedMm: rainRange.med,
        rainMaxMm: rainRange.max,
        rainRange,
        rainModelsPct: Math.round((rainTotals.filter((v) => v >= 0.3).length / usedNames.length) * 100),
        snowMaxCm: snowRange.max,
        snowRange,
        snowModelsPct: Math.round((snowTotals.filter((v) => v >= 0.1).length / usedNames.length) * 100),
        tMinSpreadC: [tMinRange.p25, tMinRange.p75],
        tMinRange,
        tMaxSpreadC: [tMaxRange.p25, tMaxRange.p75],
        tMaxRange,
        gustMaxKmh: gustRange.max,
        gustRange,
        hailRiskModelsCount,
      };
    }
  }

  const calmestWindWindow =
    calmIdx >= 0 && sliceTimes[calmIdx]
      ? `${formatHourLabel(sliceTimes[calmIdx])}–${formatHourLabel(sliceTimes[Math.min(n - 1, calmIdx + 2)])}`
      : null;

  // Calibration des 3 premières heures (H+0..H+2) et détection d'écart modèle vs radar Doppler réel
  const radarCalib = computeRadarCalibrationFor24h(liveRadarPx, modelRainMmH);
  const modelTotalRain24h = round1(totalRainMm24h);
  let calibratedPrecipHoursCount = precipHoursCount;
  let calibratedTotalRainMm24h = modelTotalRain24h;
  if (radarCalib?.applyNow) {
    const rawH0 = Number(hr.rain?.[startIdx] ?? hr.precipitation?.[startIdx] ?? 0);
    const rawH1 = Number(hr.rain?.[startIdx + 1] ?? hr.precipitation?.[startIdx + 1] ?? 0);
    const rawH2 = Number(hr.rain?.[startIdx + 2] ?? hr.precipitation?.[startIdx + 2] ?? 0);
    const addedMm =
      Math.max(0, radarCalib.h0MmH - rawH0) +
      Math.max(0, radarCalib.h1MmH - rawH1) +
      Math.max(0, radarCalib.h2MmH - rawH2);
    calibratedTotalRainMm24h = round1(modelTotalRain24h + addedMm);
    if (!precipFlags[0] && radarCalib.h0MmH >= 0.1) calibratedPrecipHoursCount += 1;
    if (!precipFlags[1] && radarCalib.h1MmH >= 0.2) calibratedPrecipHoursCount += 1;
    if (!precipFlags[2] && radarCalib.h2MmH >= 0.3) calibratedPrecipHoursCount += 1;
  }

  const radarVsForecastMismatch = Boolean(
    liveRadarPx?.available &&
      ((liveRadarPx.radarHasRainNow && (modelRainMmH < 0.25 || modelTotalRain24h < 0.5)) ||
        (liveRadarPx.radarHasRainNow && liveRadarPx.overStation.estimatedMmH >= Math.max(1.5, modelRainMmH * 2.2)) ||
        (liveRadarPx.radarHasNearbyRain && precipHoursCount === 0 && modelTotalRain24h < 0.3))
  );
  const mismatchSummary = radarVsForecastMismatch && liveRadarPx
    ? liveRadarPx.radarHasRainNow
      ? `Le radar Doppler en direct voit ${liveRadarPx.overStation.intensityLabel.toLowerCase()} (~${fmtFr(liveRadarPx.overStation.estimatedMmH)} mm/h) alors que la prévision modèle brute sous-estimait la pluie (${fmtFr(modelRainMmH)} mm/h). Les 24h ont été recalibrées sur le radar.`
      : `Le modèle 24h prévoit sec, mais le radar Doppler détecte une cellule active à ${liveRadarPx.nearestWetCell?.distanceKm ?? '—'} km (${liveRadarPx.nearestWetCell?.bearingCompass ?? '—'}).`
    : null;

  const evidence: FieldVerificationEvidence = {
    radiusKm: 300,
    locationName: resolvedLocation.name,
    lat: resolvedLocation.lat,
    lon: resolvedLocation.lon,
    altitudeM,
    observedAt: new Date().toISOString(),
    current: {
      tempC,
      feelsLikeC,
      dewPointC,
      wetBulbC,
      humidityPct,
      rainMmH,
      snowCmH,
      weatherLabel: weatherLabel(curCode),
      cloudCoverPct,
      cloudLowPct,
      cloudMidPct,
      cloudHighPct,
      windSpeedKmh,
      windGustKmh,
      windDirCompass,
      steeringSpeedKmh,
      freezingLevelM,
      capeJkg,
      phaseLabel: phase.label,
      radarDbz,
    },
    drizzleAnalysis: {
      dewPointSpreadC,
      isDrizzleCodeNow,
      isLightRainCodeNow,
      hasDrizzleSignature,
      radarBlindspotWarning,
      lightPrecipHours24h,
      upwindDrizzleCellsCount,
      statusLabel: hasDrizzleSignature
        ? 'Air saturé · bruine possible'
        : lightPrecipHours24h > 0
        ? `Pluie fine possible (${lightPrecipHours24h} h)`
        : 'Pas de bruine signalée',
      explanation: hasDrizzleSignature
        ? `Air très humide (${humidityPct}%, écart rosée ${fmtFr(dewPointSpreadC)}°C) avec nuages bas (${cloudLowPct}%) : une fine bruine peut échapper au radar classique.`
        : `Humidité actuelle ${humidityPct}% (point de rosée ${fmtFr(dewPointC)}°C) : pas de signature marquée de bruine invisible au radar.`,
    },
    forecastSummary24h: {
      precipHoursCount: calibratedPrecipHoursCount,
      precipDurationLabel: calibratedPrecipHoursCount > 0 ? `${calibratedPrecipHoursCount} h / 24 h` : 'Sec (0 h)',
      totalRainMm24h: calibratedTotalRainMm24h,
      totalSnowCm24h: round1(totalSnowCm24h),
      nextOnsetTime,
      nextOnsetMinutesAway,
      endTimeIfRaining,
      maxGust24hKmh,
      maxCape24h,
      stormHoursCount,
      hasVerglasRisk,
      hasSnowRisk,
      hasGresilRisk,
      hasHailRisk,
      dominantPhase24h: radarCalib?.applyNow && dominantPhase24h === 'Sec' ? phase.label : dominantPhase24h,
      sunshineHours24h: round1(sunshineSec24h / 3600),
      uvMax24h: round1(uvMax24h),
      bestSunWindow: buildContiguousWindow(sliceTimes, sunFlags),
      bestOutingWindow: buildContiguousWindow(sliceTimes, outingFlags),
      snowWindow: buildContiguousWindow(sliceTimes, snowFlags),
      stormWindow: buildContiguousWindow(sliceTimes, stormFlags),
      hailWindow: buildContiguousWindow(sliceTimes, hailFlags),
      maxGustTime,
      calmestWindWindow,
      frostWindow: buildContiguousWindow(sliceTimes, frostFlags),
      verglasWindow: buildContiguousWindow(sliceTimes, verglasFlags),
      laundryWindow: buildContiguousWindow(sliceTimes, laundryFlags),
      minTemp24hC: round1(minTemp24hC),
      maxTemp24hC: round1(maxTemp24hC),
    },
    nearestDisturbance: approachingEchoes[0] || tangentialEchoes[0] || null,
    activeEchoesCount: approachingEchoes.length + tangentialEchoes.length + recedingEchoes.length,
    approachingEchoes,
    tangentialEchoes,
    recedingEchoes,
    rainviewer: {
      available: Boolean(latestRadar?.path),
      radarTimeIso: latestRadar?.time ? new Date(latestRadar.time * 1000).toISOString() : null,
      radarTileUrl: latestRadar?.path ? `${host}${latestRadar.path}/256/${zoom}/${tile.x}/${tile.y}/2/0_0.png` : null,
      satelliteTimeIso: latestSat?.time ? new Date(latestSat.time * 1000).toISOString() : null,
      satelliteTileUrl: latestSat?.path ? `${host}${latestSat.path}/256/${zoom}/${tile.x}/${tile.y}/0/0_0.png` : null,
      zoom,
      approxSpanKm: 300,
    },
    radarPixelAnalysis: liveRadarPx
      ? {
          ...liveRadarPx,
          radarVsForecastMismatch,
          mismatchSummary,
        }
      : undefined,
  };

  return {
    success: true,
    analysis: buildAnalysis24h(evidence, multiModel24h, params.question),
    evidence,
    multiModel24h,
    resolvedLocation,
    usedFallback: true,
  };
}

function formatDayLabelFr(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12));
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export async function runLiveFieldEnsemble5d(params: {
  question: string;
  lat: number;
  lon: number;
  locationName: string;
  altitude?: number;
  skipAutoDetect?: boolean;
  openMeteoApiKey?: string;
}): Promise<{
  success: true;
  analysis: FieldEnsemble5dAnalysis;
  evidence: FieldEnsemble5dEvidence;
  resolvedLocation: FieldResolvedLocation;
  usedFallback: boolean;
}> {
  const resolvedLocation = await resolveFieldLocationFromQuestion({
    question: params.question,
    fallbackLat: params.lat,
    fallbackLon: params.lon,
    fallbackName: params.locationName,
    fallbackAltitude: params.altitude,
    skipAutoDetect: params.skipAutoDetect,
  });

  const baseUrl = buildOpenMeteoBaseUrl(params.openMeteoApiKey);
  const keyParam: Record<string, string> = params.openMeteoApiKey ? { apikey: params.openMeteoApiKey } : {};
  const models = [
    'meteofrance_arpege_world',
    'icon_eu',
    'ecmwf_ifs025',
    'gfs_seamless',
    'ukmo_seamless',
  ];

  const qs = new URLSearchParams({
    latitude: String(resolvedLocation.lat),
    longitude: String(resolvedLocation.lon),
    timezone: 'auto',
    forecast_days: '5',
    models: models.join(','),
    daily: [
      'temperature_2m_min',
      'temperature_2m_max',
      'precipitation_sum',
      'snowfall_sum',
      'sunshine_duration',
      'uv_index_max',
      'wind_gusts_10m_max',
      'weather_code',
    ].join(','),
    ...keyParam,
  });

  const data = await fetchJsonWithTimeout<any>(`${baseUrl}?${qs.toString()}`, 9000);
  if (!data?.daily || !Array.isArray(data.daily.time) || data.daily.time.length === 0) {
    throw new Error('Données multi-modèles 5 jours temporairement indisponibles.');
  }

  const dates: string[] = data.daily.time.slice(0, 5);
  const activeModels = models.filter((m) => Array.isArray(data.daily[`temperature_2m_max_${m}`]));
  const modelsUsed = activeModels.map((m) => MODEL_LABELS[m] || m);
  if (activeModels.length === 0) {
    throw new Error('Aucun modèle météo disponible pour les 5 prochains jours.');
  }

  const days: FieldEnsembleDaySummary[] = dates.map((date, dIdx) => {
    const tMins: number[] = [];
    const tMaxs: number[] = [];
    const rains: number[] = [];
    const snows: number[] = [];
    const suns: number[] = [];
    const gusts: number[] = [];
    const uvs: number[] = [];
    const codes: number[] = [];

    for (const m of activeModels) {
      const tMin = data.daily[`temperature_2m_min_${m}`]?.[dIdx];
      const tMax = data.daily[`temperature_2m_max_${m}`]?.[dIdx];
      const rain = data.daily[`precipitation_sum_${m}`]?.[dIdx];
      const snow = data.daily[`snowfall_sum_${m}`]?.[dIdx];
      const sunSec = data.daily[`sunshine_duration_${m}`]?.[dIdx];
      const gust = data.daily[`wind_gusts_10m_max_${m}`]?.[dIdx];
      const uv = data.daily[`uv_index_max_${m}`]?.[dIdx];
      const code = data.daily[`weather_code_${m}`]?.[dIdx];

      if (typeof tMin === 'number') tMins.push(tMin);
      if (typeof tMax === 'number') tMaxs.push(tMax);
      if (typeof rain === 'number') rains.push(Math.max(0, rain));
      if (typeof snow === 'number') {
        const refT = typeof tMax === 'number' ? tMax : 5;
        snows.push(refT <= 3.5 ? Math.max(0, snow) : 0);
      }
      if (typeof sunSec === 'number') suns.push(Math.max(0, sunSec / 3600));
      if (typeof gust === 'number') gusts.push(Math.max(0, gust));
      if (typeof uv === 'number') uvs.push(Math.max(0, uv));
      if (typeof code === 'number') codes.push(code);
    }

    const tMinRange = computeRobustRange(tMins, 1);
    const tMaxRange = computeRobustRange(tMaxs, 1);
    const rainRange = computeRobustRange(rains, 1);
    const snowRange = computeRobustRange(snows, 1);
    const sunRange = computeRobustRange(suns, 1);
    const gustRange = computeRobustRange(gusts, 0);
    const nM = Math.max(1, activeModels.length);

    const rainProbModelsPct = Math.round((rains.filter((v) => v >= 0.3).length / nM) * 100);
    const rain5mmProbPct = Math.round((rains.filter((v) => v >= 5).length / nM) * 100);
    const drizzleRiskPct = Math.round((rains.filter((v) => v >= 0.1 && v < 1.5).length / nM) * 100);
    const snowProbPct = Math.round((snows.filter((v) => v >= 0.1).length / nM) * 100);
    const frostProbPct = Math.round((tMins.filter((v) => v <= 0.5).length / nM) * 100);
    const hardFrostProbPct = Math.round((tMins.filter((v) => v <= -5).length / nM) * 100);
    const freezingRainRisk = codes.some((c) => c === 56 || c === 57 || c === 66 || c === 67);
    const warm20ProbPct = Math.round((tMaxs.filter((v) => v >= 20).length / nM) * 100);
    const warm25ProbPct = Math.round((tMaxs.filter((v) => v >= 25).length / nM) * 100);
    const hot30ProbPct = Math.round((tMaxs.filter((v) => v >= 30).length / nM) * 100);
    const veryHot35ProbPct = Math.round((tMaxs.filter((v) => v >= 35).length / nM) * 100);
    const sunnyDayProbPct = Math.round((suns.filter((v) => v >= 5).length / nM) * 100);
    const greyDayProbPct = Math.round((suns.filter((v) => v < 1.5).length / nM) * 100);
    const gust50ProbPct = Math.round((gusts.filter((v) => v >= 50).length / nM) * 100);
    const gust70ProbPct = Math.round((gusts.filter((v) => v >= 70).length / nM) * 100);
    const stormProbPct = Math.round((codes.filter((c) => c === 95 || c === 96 || c === 99).length / nM) * 100);
    const uvMax = uvs.length ? round1(Math.max(...uvs)) : 0;

    const spreadPenalty = Math.min(28, tMaxRange.iqr * 5) + Math.min(22, rainRange.iqr * 2);
    const agreementPct = Math.max(40, Math.min(96, Math.round(93 - spreadPenalty)));

    const outdoorScore = Math.max(
      10,
      Math.min(
        100,
        Math.round(
          70 +
            Math.min(20, sunRange.med * 3.5) -
            Math.min(35, rainRange.med * 4.5) -
            Math.min(20, Math.max(0, gustRange.med - 35) * 0.5) -
            (stormProbPct >= 30 ? 20 : 0)
        )
      )
    );

    const dominantLabel =
      snowProbPct >= 40
        ? 'Risque de neige'
        : stormProbPct >= 30
        ? 'Risque d’orage'
        : rainRange.med >= 5
        ? 'Pluvieux'
        : rainRange.med >= 0.8 || rainProbModelsPct >= 50
        ? 'Averses possibles'
        : sunRange.med >= 5
        ? 'Ensoleillé'
        : sunRange.med >= 2.5
        ? 'Éclaircies'
        : 'Nuageux';

    return {
      date,
      dayLabel: formatDayLabelFr(date),
      modelsCount: activeModels.length,
      tMinMed: tMinRange.med,
      tMinMin: tMinRange.min,
      tMinMax: tMinRange.max,
      tMinRange,
      tMaxMed: tMaxRange.med,
      tMaxMin: tMaxRange.min,
      tMaxMax: tMaxRange.max,
      tMaxRange,
      rainMedMm: rainRange.med,
      rainMinMm: rainRange.min,
      rainMaxMm: rainRange.max,
      rainRange,
      rainProbModelsPct,
      rain5mmProbPct,
      drizzleRiskPct,
      snowProbPct,
      snowMedCm: snowRange.med,
      snowMaxCm: snowRange.max,
      snowRange,
      frostProbPct,
      hardFrostProbPct,
      freezingRainRisk,
      warm20ProbPct,
      warm25ProbPct,
      hot30ProbPct,
      veryHot35ProbPct,
      sunshineHoursMed: sunRange.med,
      sunshineHoursMin: sunRange.min,
      sunshineHoursMax: sunRange.max,
      sunRange,
      cloudMeanPct: Math.max(5, Math.min(100, Math.round(100 - sunRange.med * 11))),
      sunnyDayProbPct,
      greyDayProbPct,
      uvMax,
      gustMaxMedKmh: gustRange.med,
      gustMaxMinKmh: gustRange.min,
      gustMaxHighKmh: gustRange.max,
      gustRange,
      gust50ProbPct,
      gust70ProbPct,
      stormProbPct,
      capeMaxMed: 0,
      outdoorScore,
      agreementPct,
      reliabilityLabel: reliabilityLabelFromPct(agreementPct),
      outlierCount: Math.max(rainRange.outlierCount, tMaxRange.outlierCount),
      dominantLabel,
    };
  });

  const overallAgreementPct = Math.round(
    days.reduce((acc, d) => acc + d.agreementPct, 0) / Math.max(1, days.length)
  );
  const hottestDay = [...days].sort((a, b) => b.tMaxMed - a.tMaxMed)[0];
  const coldestDay = [...days].sort((a, b) => a.tMinMed - b.tMinMed)[0];
  const wettestDay = [...days].sort((a, b) => b.rainMedMm - a.rainMedMm)[0];
  const sunniestDay = [...days].sort((a, b) => b.sunshineHoursMed - a.sunshineHoursMed)[0];
  const bestDay = [...days].sort((a, b) => b.outdoorScore - a.outdoorScore)[0];
  const gustiestDay = [...days].sort((a, b) => b.gustMaxMedKmh - a.gustMaxMedKmh)[0];

  const totalRainLow = round1(days.reduce((s, d) => s + d.rainRange.p25, 0));
  const totalRainMed = round1(days.reduce((s, d) => s + d.rainMedMm, 0));
  const totalRainHigh = round1(days.reduce((s, d) => s + d.rainRange.p75, 0));
  const totalRainRange = computeRobustRange(
    [
      days.reduce((s, d) => s + d.rainMinMm, 0),
      totalRainLow,
      totalRainMed,
      totalRainHigh,
      days.reduce((s, d) => s + d.rainMaxMm, 0),
    ],
    1
  );

  const periodHighlights: FieldEnsemble5dEvidence['periodHighlights'] = {
    overallAgreementPct,
    reliabilityLabel: reliabilityLabelFromPct(overallAgreementPct),
    maxOutlierCount: Math.max(...days.map((d) => d.outlierCount)),
    maxTempPeakC: hottestDay.tMaxMed,
    tMaxPeakRange: hottestDay.tMaxRange,
    minTempLowC: coldestDay.tMinMed,
    tMinLowRange: coldestDay.tMinRange,
    anyRainRiskPct: Math.max(...days.map((d) => d.rainProbModelsPct)),
    totalRainMedMm: totalRainMed,
    totalRainRange,
    maxSnowRiskPct: Math.max(...days.map((d) => d.snowProbPct)),
    totalSnowMaxCm: round1(days.reduce((s, d) => s + d.snowMaxCm, 0)),
    maxHot30ProbPct: Math.max(...days.map((d) => d.hot30ProbPct)),
    maxWarm25ProbPct: Math.max(...days.map((d) => d.warm25ProbPct)),
    maxFrostProbPct: Math.max(...days.map((d) => d.frostProbPct)),
    maxStormProbPct: Math.max(...days.map((d) => d.stormProbPct)),
    maxGustPeakKmh: gustiestDay.gustMaxMedKmh,
    gustPeakRange: gustiestDay.gustRange,
    sunniestDayLabel: sunniestDay.dayLabel,
    wettestDayLabel: wettestDay.dayLabel,
    hottestDayLabel: hottestDay.dayLabel,
    coldestDayLabel: coldestDay.dayLabel,
  };

  const evidence: FieldEnsemble5dEvidence = {
    locationName: resolvedLocation.name,
    lat: resolvedLocation.lat,
    lon: resolvedLocation.lon,
    altitudeM: resolvedLocation.altitude ?? (typeof data.elevation === 'number' ? Math.round(data.elevation) : 0),
    generatedAt: new Date().toISOString(),
    modelsUsed,
    days,
    periodHighlights,
  };

  const analysis: FieldEnsemble5dAnalysis = {
    verdictTitle: totalRainMed >= 10 ? '5 jours changeants et parfois humides' : '5 jours plutôt calmes',
    confidencePct: overallAgreementPct,
    directAnswer: `Sur les 5 prochains jours à ${evLocation(evidence)}, les températures les plus probables iront de ${fmtBand(periodHighlights.tMinLowRange.p25, periodHighlights.tMinLowRange.p75, '°C')} (${coldestDay.dayLabel}) à ${fmtBand(periodHighlights.tMaxPeakRange.p25, periodHighlights.tMaxPeakRange.p75, '°C')} (${hottestDay.dayLabel}). Les ${modelsUsed.length} sources météo comparées s’accordent à ${overallAgreementPct}% (${periodHighlights.reliabilityLabel.toLowerCase()}).`,
    rainAndSnowSummary: `Cumul de pluie fiable sur 5 jours : ${fmtBand(totalRainRange.p25, totalRainRange.p75, ' mm')} (médiane ${fmtFr(totalRainMed)} mm, journée la plus arrosée : ${wettestDay.dayLabel}). ${periodHighlights.maxSnowRiskPct > 15 ? `Risque de neige jusqu’à ${periodHighlights.maxSnowRiskPct}% (${fmtFr(periodHighlights.totalSnowMaxCm)} cm max).` : 'Pas de neige notable prévue.'}`,
    tempAndHeatSummary: `Douceur maximale probable : ${fmtBand(periodHighlights.tMaxPeakRange.p25, periodHighlights.tMaxPeakRange.p75, '°C')}${periodHighlights.maxHot30ProbPct > 20 ? ` (risque > 30°C : ${periodHighlights.maxHot30ProbPct}%)` : ''}, fraîcheur minimale : ${fmtBand(periodHighlights.tMinLowRange.p25, periodHighlights.tMinLowRange.p75, '°C')}${periodHighlights.maxFrostProbPct > 20 ? ` (risque de gelées : ${periodHighlights.maxFrostProbPct}%)` : ''}.`,
    sunAndOutdoorSummary: `La journée la plus ensoleillée devrait être ${sunniestDay.dayLabel}. Idéal pour planifier vos sorties en extérieur.`,
    windAndStormSummary: `Rafales les plus probables autour de ${fmtBand(gustiestDay.gustRange.p25, gustiestDay.gustRange.p75, ' km/h')} (pic extrême ${gustiestDay.gustRange.max} km/h). ${periodHighlights.maxStormProbPct > 25 ? `Risque d’orage à surveiller (${periodHighlights.maxStormProbPct}%).` : 'Faible risque orageux.'}`,
    bestDayAdvice: `Privilégiez ${bestDay.dayLabel} (score plein air ${bestDay.outdoorScore}/100, temps : ${bestDay.dominantLabel}).`,
    biggestWatchout:
      overallAgreementPct < 65
        ? 'Les prévisions hésitent encore sur l’intensité exacte des pluies et des températures.'
        : periodHighlights.maxFrostProbPct >= 50
        ? `Surveillez les gelées matinales (jusqu’à ${periodHighlights.maxFrostProbPct}% des sources autour de ${coldestDay.dayLabel}).`
        : gustiestDay.gustRange.p75 >= 65
        ? `Surveillez surtout le vent (rafales probables ${fmtBand(gustiestDay.gustRange.p25, gustiestDay.gustRange.p75, ' km/h')}).`
        : 'Pas de phénomène majeur signalé, vérifiez juste les petites averses locales.',
  };

  return {
    success: true,
    analysis,
    evidence,
    resolvedLocation,
    usedFallback: true,
  };
}

function evLocation(ev: FieldEnsemble5dEvidence): string {
  return ev.locationName;
}
