import type { Express } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  classifyPrecipitationPhase,
  computeWetBulbTemp,
} from '../utils/precipitationPhase';
import {
  analyzeLiveRadarPixels,
  LiveRadarPixelAnalysis,
} from './radarPixelAnalyzer';

const FIELD_AI_MODEL = 'gemini-3.5-flash-lite';

let cachedRainViewer: { fetchedAt: number; data: any } | null = null;
const RAINVIEWER_CACHE_MS = 90_000;

const evidence300Cache = new Map<string, { ts: number; data: LiveFieldEvidence }>();
const multiModel24hCache = new Map<string, { ts: number; data: MultiModel24hConsensus | null }>();
const ensemble5dCache = new Map<string, { ts: number; data: Ensemble5dEvidence }>();
const response24hCache = new Map<string, { ts: number; analysis: any; usedFallback: boolean }>();
const response5dCache = new Map<string, { ts: number; analysis: any; usedFallback: boolean }>();
const geocodeCache = new Map<string, { ts: number; data: { name: string; label: string; lat: number; lon: number; altitude?: number } | null }>();
const inFlightEvidence300 = new Map<string, Promise<LiveFieldEvidence>>();
const inFlightMultiModel24h = new Map<string, Promise<MultiModel24hConsensus | null>>();
const inFlightEnsemble5d = new Map<string, Promise<Ensemble5dEvidence>>();

const EVIDENCE_CACHE_MS = 5 * 60 * 1000;
const MODEL_CACHE_MS = 10 * 60 * 1000;
const STALE_FALLBACK_MS = 60 * 60 * 1000;
const RESPONSE_CACHE_MS = 3 * 60 * 1000;
const GEO_CACHE_MS = 60 * 60 * 1000;
const GEMINI_TIMEOUT_MS = 4800;
const GEMINI_COOLDOWN_MS = 30_000;
let omFieldCooldownUntil = 0;
let geminiCooldownUntil = 0;

function isRateLimitError(err: any): boolean {
  const msg = String(err?.message || err || '');
  const status = Number(err?.status || err?.statusCode || err?.code || 0);
  return (
    status === 429 ||
    /429|rate\s*exceed|resource_exhausted|quota|too many requests/i.test(msg)
  );
}

function setBoundedMap<T>(map: Map<string, T>, key: string, value: T, maxSize = 150): void {
  if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

function coordCacheKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchRainViewerCached(): Promise<any | null> {
  if (cachedRainViewer && Date.now() - cachedRainViewer.fetchedAt < RAINVIEWER_CACHE_MS) {
    return cachedRainViewer.data;
  }
  try {
    const r = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
      signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) return cachedRainViewer?.data ?? null;
    const data = await r.json();
    cachedRainViewer = { fetchedAt: Date.now(), data };
    return data;
  } catch {
    return cachedRainViewer?.data ?? null;
  }
}

function parseJsonLoose(raw: string): any {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Réponse IA invalide');
  }
}

let singletonGeminiClient: GoogleGenAI | null = null;
function getGeminiServerClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!singletonGeminiClient) {
    singletonGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return singletonGeminiClient;
}

function latLonToTile(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return {
    x: Math.max(0, Math.min(n - 1, x)),
    y: Math.max(0, Math.min(n - 1, y)),
  };
}

function offsetLatLon(lat: number, lon: number, distKm: number, bearingDeg: number) {
  const R = 6371;
  const brng = (bearingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lon1 = (lon * Math.PI) / 180;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(distKm / R) +
      Math.cos(lat1) * Math.sin(distKm / R) * Math.cos(brng)
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(distKm / R) * Math.cos(lat1),
      Math.cos(distKm / R) - Math.sin(lat1) * Math.sin(lat2)
    );
  return {
    lat: Number(((lat2 * 180) / Math.PI).toFixed(4)),
    lon: Number(((lon2 * 180) / Math.PI).toFixed(4)),
  };
}

function degToCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function formatDurationMinutes(mins: number): string {
  if (mins <= 0) return '0 min';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h00`;
}

function extractHourLabel(isoTime?: string): string {
  if (!isoTime) return '—';
  const match = isoTime.match(/T(\d{2}):(\d{2})/);
  return match ? `${match[1]}h${match[2]}` : isoTime;
}

function describeWmoCode(code: number): string {
  if (code === 0) return 'Ciel dégagé';
  if (code === 1) return 'Peu nuageux';
  if (code === 2) return 'Partiellement nuageux';
  if (code === 3) return 'Couvert';
  if (code === 45 || code === 48) return 'Brouillard / givre';
  if (code >= 51 && code <= 55) return 'Bruine';
  if (code === 56 || code === 57) return 'Bruine verglaçante';
  if (code >= 61 && code <= 65) return 'Pluie';
  if (code === 66 || code === 67) return 'Pluie verglaçante';
  if (code >= 71 && code <= 77) return 'Neige';
  if (code >= 80 && code <= 82) return 'Averses de pluie';
  if (code === 85 || code === 86) return 'Averses de neige';
  if (code === 95) return 'Orage';
  if (code === 96 || code === 99) return 'Orage avec grêle';
  return 'Conditions variables';
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1))
    : Number(sorted[mid].toFixed(1));
}

export interface RobustRange {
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

function roundTo(n: number, decimals = 1): number {
  const f = Math.pow(10, decimals);
  return Math.round(n * f) / f;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[base + 1] !== undefined ? sorted[base + 1] : sorted[base];
  return sorted[base] + rest * (next - sorted[base]);
}

function computeRobustRange(
  values: number[],
  decimals = 1,
  minOutlierGap = 1.0
): RobustRange {
  if (values.length === 0) {
    return {
      min: 0,
      p10: 0,
      p25: 0,
      med: 0,
      p75: 0,
      p90: 0,
      max: 0,
      iqr: 0,
      outlierCount: 0,
      coreCount: 0,
    };
  }
  const sorted = [...values].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length === 0) {
    return {
      min: 0,
      p10: 0,
      p25: 0,
      med: 0,
      p75: 0,
      p90: 0,
      max: 0,
      iqr: 0,
      outlierCount: 0,
      coreCount: 0,
    };
  }
  const minVal = sorted[0];
  const maxVal = sorted[sorted.length - 1];
  const p10 = quantile(sorted, 0.1);
  const p25 = quantile(sorted, 0.25);
  const med = quantile(sorted, 0.5);
  const p75 = quantile(sorted, 0.75);
  const p90 = quantile(sorted, 0.9);
  const iqr = Math.max(0, p75 - p25);

  let outlierCount = 0;
  if (sorted.length >= 5) {
    const lowFence = p25 - 1.5 * iqr;
    const highFence = p75 + 1.5 * iqr;
    for (const v of sorted) {
      const farFromMedian = Math.abs(v - med) >= minOutlierGap;
      if (farFromMedian && (v < lowFence || v > highFence)) {
        outlierCount++;
      }
    }
  }

  return {
    min: roundTo(minVal, decimals),
    p10: roundTo(p10, decimals),
    p25: roundTo(p25, decimals),
    med: roundTo(med, decimals),
    p75: roundTo(p75, decimals),
    p90: roundTo(p90, decimals),
    max: roundTo(maxVal, decimals),
    iqr: roundTo(iqr, decimals),
    outlierCount,
    coreCount: Math.max(0, sorted.length - outlierCount),
  };
}

function getReliabilityLabel(agreementPct: number): string {
  if (agreementPct >= 82) return 'Très fiable';
  if (agreementPct >= 68) return 'Bonne fiabilité';
  if (agreementPct >= 52) return 'Fiabilité modérée';
  return 'Incertaine';
}

function fmtBand(p25: number, p75: number, unit: string): string {
  const a = String(p25).replace('.', ',');
  const b = String(p75).replace('.', ',');
  return p25 === p75 ? `${a}${unit}` : `${a}–${b}${unit}`;
}

function pctOf(values: boolean[]): number {
  if (values.length === 0) return 0;
  const hit = values.filter(Boolean).length;
  return Math.round((hit / values.length) * 100);
}

function formatDayFr(isoDate: string): string {
  try {
    const dt = new Date(`${isoDate}T12:00:00`);
    const weekday = dt.toLocaleDateString('fr-FR', { weekday: 'short' });
    const dayMonth = dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${dayMonth}`;
  } catch {
    return isoDate;
  }
}

// =========================================================================
// OPTION 1 : RADAR & TERRAIN 300 KM (TRAJECTOIRES + BRUINE / PETITES PLUIES)
// =========================================================================

type MotionStatus = 'approaching' | 'tangential' | 'receding';

interface RadarRingCell {
  distanceKm: number;
  distanceBand: '0-75 km' | '75-150 km' | '150-300 km';
  bearingDeg: number;
  bearingCompass: string;
  lat: number;
  lon: number;
  rainMmH: number;
  snowCmH: number;
  tempC: number;
  humidityPct: number;
  dewPointSpreadC: number;
  weatherCode: number;
  cloudCover: number;
  cloudLowPct: number;
  windGustKmh: number;
  phaseLabel: string;
  phaseId: string;
  radarDbz: number;
  etaMinutes: number | null;
  motionStatus: MotionStatus;
  motionLabel: string;
  isDrizzleOrLight: boolean;
  isUpwind: boolean;
}

interface DrizzleAnalysis {
  dewPointSpreadC: number;
  isDrizzleCodeNow: boolean;
  isLightRainCodeNow: boolean;
  hasDrizzleSignature: boolean;
  radarBlindspotWarning: boolean;
  lightPrecipHours24h: number;
  upwindDrizzleCellsCount: number;
  statusLabel: string;
  explanation: string;
}

interface LiveFieldEvidence {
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
    weatherCode: number;
    weatherLabel: string;
    cloudCoverPct: number;
    cloudLowPct: number;
    cloudMidPct: number;
    cloudHighPct: number;
    windSpeedKmh: number;
    windGustKmh: number;
    windDirDeg: number;
    windDirCompass: string;
    steeringSpeedKmh: number;
    freezingLevelM: number | null;
    capeJkg: number;
    phaseId: string;
    phaseLabel: string;
    radarDbz: number;
  };
  drizzleAnalysis: DrizzleAnalysis;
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
    minTemp24hC: number;
    maxTemp24hC: number;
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
  };
  nearestDisturbance: RadarRingCell | null;
  activeEchoesCount: number;
  approachingEchoes: RadarRingCell[];
  tangentialEchoes: RadarRingCell[];
  recedingEchoes: RadarRingCell[];
  upwindEchoes: RadarRingCell[];
  rainviewer: {
    available: boolean;
    radarTimeIso: string | null;
    radarTileUrl: string | null;
    satelliteTimeIso: string | null;
    satelliteTileUrl: string | null;
    zoom: number;
    approxSpanKm: number;
  };
  radarPixelAnalysis: LiveRadarPixelAnalysis & {
    radarVsForecastMismatch: boolean;
    mismatchSummary: string | null;
  };
}

const VERIFICATION_SCHEMA = {
  type: 'object',
  properties: {
    verdictTitle: {
      type: 'string',
      description: 'Titre court, humain et immédiatement compréhensible (max 8 mots, sans jargon).',
    },
    verdictTone: {
      type: 'string',
      enum: ['confirmed', 'possible', 'unlikely', 'watch', 'danger', 'calm'],
      description: 'Ton du verdict selon la situation réelle.',
    },
    confidencePct: {
      type: 'integer',
      description: 'Niveau de confiance entre 25 et 98.',
    },
    cautionNeeded: {
      type: 'boolean',
      description: 'Vrai s’il faut rester prudent en sortant ou en randonnée.',
    },
    directAnswer: {
      type: 'string',
      description:
        'Réponse directe, chaleureuse et très claire en 2 à 3 phrases courtes, compréhensible par tout le monde sans jargon météo.',
    },
    movementSummary: {
      type: 'string',
      description:
        'En 1 à 2 phrases simples : ce qui arrive vers vous dans les 300 km (avec distance et délai estimé), ce qui passe à côté et ce qui s’éloigne.',
    },
    drizzleAssessment: {
      type: 'string',
      description:
        'En 1 à 2 phrases simples : risque de bruine ou petite pluie fine, en précisant simplement si le radar peut la manquer.',
    },
    radarAnalysis: {
      type: 'string',
      description:
        'En 2 phrases claires : ce que montre la pluie/neige autour de vous et si l’air est assez froid pour des flocons ou du verglas (sans sigles techniques bruts).',
    },
    satelliteAnalysis: {
      type: 'string',
      description:
        'En 1 à 2 phrases claires : aspect des nuages (bas, épais, éclaircies) et s’ils annoncent un vrai changement ou des orages.',
    },
    arrivalEstimate: {
      type: 'string',
      description:
        'Estimation simple du timing (ex: "Rien d’inquiétant avant 18h" ou "Premières gouttes d’ici 1h30 environ").',
    },
    fieldAdvice: {
      type: 'string',
      description:
        'Conseil concret et rassurant pour s’habiller, partir en balade ou adapter sa sortie (1 à 2 phrases).',
    },
    bestSlotBadge: {
      type: 'string',
      description:
        'Repère horaire très court répondant directement à la question (ex: "Meilleur soleil : 13h–16h (~2,3 h)", "Aucune éclaircie franche aujourd’hui", "Orages : 16h–19h", "Sortie idéale : 14h–17h").',
    },
  },
  required: [
    'verdictTitle',
    'verdictTone',
    'confidencePct',
    'cautionNeeded',
    'directAnswer',
    'movementSummary',
    'drizzleAssessment',
    'radarAnalysis',
    'satelliteAnalysis',
    'arrivalEstimate',
    'fieldAdvice',
  ],
};

function getDistanceBand(distKm: number): '0-75 km' | '75-150 km' | '150-300 km' {
  if (distKm <= 75) return '0-75 km';
  if (distKm <= 150) return '75-150 km';
  return '150-300 km';
}

async function collectLiveEvidence300km(
  lat: number,
  lon: number,
  locationName: string,
  providedAltitude?: number
): Promise<LiveFieldEvidence> {
  const cKey = coordCacheKey(lat, lon);
  const cachedEv = evidence300Cache.get(cKey);
  if (cachedEv && Date.now() - cachedEv.ts < EVIDENCE_CACHE_MS) {
    return {
      ...cachedEv.data,
      locationName,
      altitudeM:
        typeof providedAltitude === 'number' && Number.isFinite(providedAltitude)
          ? Math.round(providedAltitude)
          : cachedEv.data.altitudeM,
    };
  }

  const localUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation,rain,snowfall,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,precipitation,rain,snowfall,precipitation_probability,weather_code,freezing_level_height,cape,lifted_index,cloud_cover,cloud_cover_low,wind_speed_10m,wind_gusts_10m,wind_direction_10m,relative_humidity_2m,dew_point_2m,sunshine_duration,uv_index,is_day` +
    `&forecast_days=2&timezone=auto`;

  // Fire local forecast, 360° 300 km ring scan, and RainViewer ALL in parallel with tight timeouts
  const bearings8 = [0, 45, 90, 135, 180, 225, 270, 315];
  const ringTargets: Array<{ distanceKm: number; bearingDeg: number }> = [
    ...bearings8.map((b) => ({ distanceKm: 40, bearingDeg: b })),
    ...bearings8.map((b) => ({ distanceKm: 120, bearingDeg: b })),
    ...bearings8.map((b) => ({ distanceKm: 260, bearingDeg: b })),
  ];
  const coords = ringTargets.map((rt) => ({
    ...rt,
    ...offsetLatLon(lat, lon, rt.distanceKm, rt.bearingDeg),
  }));
  const ringUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${coords.map((c) => c.lat).join(',')}` +
    `&longitude=${coords.map((c) => c.lon).join(',')}` +
    `&current=temperature_2m,precipitation,rain,snowfall,weather_code,cloud_cover,cloud_cover_low,wind_gusts_10m,relative_humidity_2m,dew_point_2m` +
    `&forecast_days=1`;

  if (cachedEv && Date.now() < omFieldCooldownUntil && Date.now() - cachedEv.ts < STALE_FALLBACK_MS) {
    return {
      ...cachedEv.data,
      locationName,
      altitudeM:
        typeof providedAltitude === 'number' && Number.isFinite(providedAltitude)
          ? Math.round(providedAltitude)
          : cachedEv.data.altitudeM,
    };
  }

  const inflight = inFlightEvidence300.get(cKey);
  if (inflight) {
    const shared = await inflight;
    return {
      ...shared,
      locationName,
      altitudeM:
        typeof providedAltitude === 'number' && Number.isFinite(providedAltitude)
          ? Math.round(providedAltitude)
          : shared.altitudeM,
    };
  }

  const task = (async (): Promise<LiveFieldEvidence> => {

  let localRes: Response | null = null;
  let ringDataRaw: any = null;
  let rvData: any = null;
  try {
    [localRes, ringDataRaw, rvData] = await Promise.all([
      fetch(localUrl, { signal: AbortSignal.timeout(4800) }).catch(() => null),
      fetch(ringUrl, { signal: AbortSignal.timeout(3200) })
        .then((r) => {
          if (r.status === 429) omFieldCooldownUntil = Date.now() + 45_000;
          return r.ok ? r.json() : null;
        })
        .catch(() => null),
      fetchRainViewerCached(),
    ]);
  } catch {
    localRes = null;
  }

  if (localRes?.status === 429) {
    omFieldCooldownUntil = Date.now() + 45_000;
  }

  if (!localRes || !localRes.ok) {
    if (cachedEv && Date.now() - cachedEv.ts < STALE_FALLBACK_MS) {
      return {
        ...cachedEv.data,
        locationName,
        altitudeM:
          typeof providedAltitude === 'number' && Number.isFinite(providedAltitude)
            ? Math.round(providedAltitude)
            : cachedEv.data.altitudeM,
      };
    }
    throw new Error(
      localRes?.status === 429
        ? 'Source météo momentanément très sollicitée : réessayez dans quelques secondes.'
        : `Impossible de joindre les données météo en direct (${localRes ? `HTTP ${localRes.status}` : 'réseau indisponible'})`
    );
  }
  const localData: any = await localRes.json();
  const altitudeM =
    typeof providedAltitude === 'number' && Number.isFinite(providedAltitude)
      ? Math.round(providedAltitude)
      : Math.round(Number(localData?.elevation ?? 0));

  const cur = localData?.current ?? {};
  const hourly = localData?.hourly ?? {};
  const times: string[] = Array.isArray(hourly.time) ? hourly.time : [];

  const curTimeStr: string = cur.time || '';
  let startIdx = 0;
  if (curTimeStr && times.length > 0) {
    const hourPrefix = curTimeStr.slice(0, 13);
    const found = times.findIndex((t) => t.startsWith(hourPrefix));
    if (found >= 0) startIdx = found;
  }

  const curTemp = Number(cur.temperature_2m ?? 10);
  const curHumidity = Number(cur.relative_humidity_2m ?? 70);
  const curDew = Number(cur.dew_point_2m ?? curTemp - 4);
  const curRain = Number(cur.precipitation ?? cur.rain ?? 0);
  const curSnow = Number(cur.snowfall ?? 0);
  const curWmo = Number(cur.weather_code ?? 0);
  const curCloud = Math.round(Number(cur.cloud_cover ?? 0));
  const curCloudLow = Math.round(Number(cur.cloud_cover_low ?? 0));
  const curCloudMid = Math.round(Number(cur.cloud_cover_mid ?? 0));
  const curCloudHigh = Math.round(Number(cur.cloud_cover_high ?? 0));
  const curWindDir = Number(cur.wind_direction_10m ?? 250);
  const curWindSpeed = Number(cur.wind_speed_10m ?? 12);
  const curWindGust = Number(cur.wind_gusts_10m ?? curWindSpeed * 1.3);
  const curFreezing =
    typeof hourly.freezing_level_height?.[startIdx] === 'number'
      ? Math.round(hourly.freezing_level_height[startIdx])
      : null;
  const curCape = Math.round(Number(hourly.cape?.[startIdx] ?? 0));
  const curWetBulb = computeWetBulbTemp(curTemp, curHumidity);
  const steeringSpeedKmh = Math.round(Math.max(18, Math.min(80, curWindSpeed * 1.45 + 10)));

  const curPhase = classifyPrecipitationPhase({
    rainMm: curRain,
    snowfallCm: curSnow,
    temperature: curTemp,
    dewPoint: curDew,
    wetBulbTemperature: curWetBulb,
    humidity: curHumidity,
    weatherCode: curWmo,
    stationAltitude: altitudeM,
    isotherm0Meters: curFreezing ?? undefined,
    capeJkg: curCape,
    isWarmLayerAloft:
      curFreezing !== null &&
      curFreezing > altitudeM + 450 &&
      curTemp <= 0.2 &&
      curSnow <= 0.02 &&
      curRain >= 0.05,
    isDark: true,
  });

  // Analyze next 24h hourly including drizzle & light rain hours
  const endIdx = Math.min(times.length, startIdx + 24);
  let precipHoursCount = 0;
  let lightPrecipHours24h = 0;
  let totalRainMm24h = 0;
  let totalSnowCm24h = 0;
  let maxGust24hKmh = curWindGust;
  let maxCape24h = curCape;
  let stormHoursCount = 0;
  let minTemp24hC = curTemp;
  let maxTemp24hC = curTemp;
  let nextOnsetIdx: number | null = null;
  let endTimeIfRaining: string | null = null;
  let hasVerglasRisk = curPhase.id === 'VERGLAS';
  let hasSnowRisk = curPhase.id === 'NEIGE' || curPhase.id === 'PLUIE_NEIGE';
  let hasGresilRisk = curPhase.id === 'GRESIL';
  let hasHailRisk = curPhase.id === 'GRELE';
  let sunshineSeconds24h = 0;
  let uvMax24h = 0;
  let maxGustTime: string | null = extractHourLabel(times[startIdx] ?? '');
  const phaseCounts: Record<string, number> = {};

  interface HourSlotSample {
    timeLabel: string;
    endLabel: string;
    tempC: number;
    hum: number;
    cloudPct: number;
    rainMm: number;
    snowCm: number;
    gustKmh: number;
    sunMin: number;
    uv: number;
    isDay: boolean;
    isWet: boolean;
    isStorm: boolean;
    isHail: boolean;
    isSnow: boolean;
    isVerglas: boolean;
    isFrost: boolean;
    isLaundryGood: boolean;
  }
  const hourSamples: HourSlotSample[] = [];

  for (let i = startIdx; i < endIdx; i++) {
    const tC = Number(hourly.temperature_2m?.[i] ?? curTemp);
    const hum = Number(hourly.relative_humidity_2m?.[i] ?? curHumidity);
    const dC = Number(hourly.dew_point_2m?.[i] ?? tC - 3);
    const cPct = Number(hourly.cloud_cover?.[i] ?? curCloud);
    const cLow = Number(hourly.cloud_cover_low?.[i] ?? curCloudLow);
    const pMm = Number(hourly.precipitation?.[i] ?? hourly.rain?.[i] ?? 0);
    const sCm = Number(hourly.snowfall?.[i] ?? 0);
    const wmo = Number(hourly.weather_code?.[i] ?? 0);
    const gst = Number(hourly.wind_gusts_10m?.[i] ?? 0);
    const cp = Number(hourly.cape?.[i] ?? 0);
    const sunSec = Math.max(0, Number(hourly.sunshine_duration?.[i] ?? 0));
    const uvVal = Math.max(0, Number(hourly.uv_index?.[i] ?? 0));
    const isDay = Number(hourly.is_day?.[i] ?? (sunSec > 0 ? 1 : 0)) === 1;
    const fl =
      typeof hourly.freezing_level_height?.[i] === 'number'
        ? hourly.freezing_level_height[i]
        : undefined;

    sunshineSeconds24h += sunSec;
    if (uvVal > uvMax24h) uvMax24h = uvVal;
    if (tC < minTemp24hC) minTemp24hC = tC;
    if (tC > maxTemp24hC) maxTemp24hC = tC;
    if (gst >= maxGust24hKmh) {
      maxGust24hKmh = gst;
      maxGustTime = extractHourLabel(times[i] ?? '');
    }
    if (cp > maxCape24h) maxCape24h = cp;
    const isStormHour = wmo >= 95 || cp >= 700;
    if (isStormHour) stormHoursCount++;

    const isLightHour =
      (pMm >= 0.05 && pMm <= 0.8) ||
      (wmo >= 51 && wmo <= 57) ||
      wmo === 61 ||
      (cLow >= 80 && hum >= 88 && tC - dC <= 2.0);
    if (isLightHour) lightPrecipHours24h++;

    const ph = classifyPrecipitationPhase({
      rainMm: pMm,
      snowfallCm: sCm,
      temperature: tC,
      dewPoint: dC,
      humidity: hum,
      weatherCode: wmo,
      stationAltitude: altitudeM,
      isotherm0Meters: fl,
      capeJkg: cp,
      isWarmLayerAloft:
        typeof fl === 'number' && fl > altitudeM + 450 && tC <= 0.2 && sCm <= 0.02 && pMm >= 0.05,
      isDark: true,
    });

    totalRainMm24h += pMm;
    totalSnowCm24h += ph.estimatedSnowCm;

    const isHailHour = ph.id === 'GRELE' || wmo === 96 || wmo === 99 || (wmo >= 95 && cp >= 1000);
    const isSnowHour = ph.id === 'NEIGE' || ph.id === 'PLUIE_NEIGE';
    const isVerglasHour = ph.id === 'VERGLAS';
    if (isHailHour) hasHailRisk = true;

    const isWetHour = pMm >= 0.05 || ph.estimatedSnowCm >= 0.05 || (wmo >= 51 && wmo <= 67);
    if (isWetHour) {
      precipHoursCount++;
      phaseCounts[ph.label] = (phaseCounts[ph.label] || 0) + 1;
      if (isVerglasHour) hasVerglasRisk = true;
      if (isSnowHour) hasSnowRisk = true;
      if (ph.id === 'GRESIL') hasGresilRisk = true;

      if (nextOnsetIdx === null && i > startIdx) {
        nextOnsetIdx = i - startIdx;
      }
      if (curRain >= 0.05 || curSnow >= 0.05 || (curWmo >= 51 && curWmo <= 67)) {
        endTimeIfRaining = extractHourLabel(times[i + 1] ?? times[i]);
      }
    } else if (
      (curRain >= 0.05 || curSnow >= 0.05 || (curWmo >= 51 && curWmo <= 67)) &&
      endTimeIfRaining === null &&
      i > startIdx
    ) {
      endTimeIfRaining = extractHourLabel(times[i]);
    }

    hourSamples.push({
      timeLabel: extractHourLabel(times[i] ?? ''),
      endLabel: extractHourLabel(times[i + 1] ?? times[i] ?? ''),
      tempC: tC,
      hum,
      cloudPct: cPct,
      rainMm: pMm,
      snowCm: ph.estimatedSnowCm,
      gustKmh: gst,
      sunMin: Math.round(sunSec / 60),
      uv: uvVal,
      isDay,
      isWet: isWetHour,
      isStorm: isStormHour,
      isHail: isHailHour,
      isSnow: isSnowHour,
      isVerglas: isVerglasHour,
      isFrost: tC <= 0.5,
      isLaundryGood: !isWetHour && !isStormHour && isDay && hum <= 78 && gst <= 45 && (sunSec >= 1200 || cPct <= 60),
    });
  }

  const findBestContiguous = (predicate: (h: HourSlotSample) => boolean) => {
    let best: HourSlotSample[] = [];
    let curRun: HourSlotSample[] = [];
    for (const h of hourSamples) {
      if (predicate(h)) {
        curRun.push(h);
        if (curRun.length > best.length) best = [...curRun];
      } else {
        curRun = [];
      }
    }
    return best;
  };

  // Best sunshine window (require >= 20 min sun per hour)
  const sunshineHours24h = Number((sunshineSeconds24h / 3600).toFixed(1));
  const bestSunRun = findBestContiguous((h) => h.sunMin >= 20);
  let bestSunWindow: string | null = null;
  if (bestSunRun.length > 0) {
    const runSunH = (bestSunRun.reduce((s, h) => s + h.sunMin, 0) / 60).toFixed(1).replace('.', ',');
    bestSunWindow = `${bestSunRun[0].timeLabel}–${bestSunRun[bestSunRun.length - 1].endLabel} (~${runSunH} h de soleil)`;
  } else {
    const bestPartial = [...hourSamples].filter((h) => h.isDay).sort((a, b) => b.sunMin - a.sunMin)[0];
    if (bestPartial && bestPartial.sunMin >= 10) {
      bestSunWindow = `Brève éclaircie possible vers ${bestPartial.timeLabel} (~${bestPartial.sunMin} min)`;
    }
  }

  // First-to-last window helper for risk phenomena
  const buildSpanLabel = (matches: HourSlotSample[], suffix = '') => {
    if (matches.length === 0) return null;
    return `${matches[0].timeLabel}–${matches[matches.length - 1].endLabel}${suffix}`;
  };

  const snowRun = hourSamples.filter((h) => h.isSnow);
  const snowWindow = buildSpanLabel(
    snowRun,
    totalSnowCm24h >= 0.2 ? ` (~${totalSnowCm24h.toFixed(1).replace('.', ',')} cm)` : ''
  );
  const stormRun = hourSamples.filter((h) => h.isStorm);
  const stormWindow = buildSpanLabel(stormRun);
  const hailRun = hourSamples.filter((h) => h.isHail);
  const hailWindow = buildSpanLabel(hailRun);
  const frostRun = hourSamples.filter((h) => h.isFrost);
  const frostWindow = buildSpanLabel(frostRun, ` (mini ${minTemp24hC.toFixed(1).replace('.', ',')}°C)`);
  const verglasRun = hourSamples.filter((h) => h.isVerglas);
  const verglasWindow = buildSpanLabel(verglasRun);

  // Best dry & calm outing window (score contiguous 3h blocks, preferring daytime + sun + mild + low wind)
  let bestOutingWindow: string | null = null;
  let bestOutingScore = -999;
  for (let i = 0; i <= hourSamples.length - 3; i++) {
    const blk = hourSamples.slice(i, i + 3);
    if (blk.some((h) => h.isStorm || h.isHail || h.isVerglas)) continue;
    const wetCount = blk.filter((h) => h.isWet).length;
    const avgGust = blk.reduce((s, h) => s + h.gustKmh, 0) / 3;
    const avgTemp = blk.reduce((s, h) => s + h.tempC, 0) / 3;
    const sunSum = blk.reduce((s, h) => s + h.sunMin, 0);
    const dayBonus = blk.filter((h) => h.isDay).length * 14;
    const score = (3 - wetCount) * 40 + dayBonus + sunSum * 0.2 - avgGust * 0.6 - Math.max(0, 6 - avgTemp) * 1.5;
    if (score > bestOutingScore && wetCount <= 1) {
      bestOutingScore = score;
      const condTag = wetCount === 0 ? 'sec' : 'très rares gouttes';
      const sunTag = sunSum >= 60 ? ', ensoleillé' : '';
      bestOutingWindow = `${blk[0].timeLabel}–${blk[2].endLabel} (${condTag}${sunTag}, ~${Math.round(avgTemp)}°C)`;
    }
  }

  // Calmest 3-hour wind slot
  let calmestWindWindow: string | null = null;
  let lowestAvgGust = Infinity;
  for (let i = 0; i <= hourSamples.length - 3; i++) {
    const blk = hourSamples.slice(i, i + 3);
    const avgG = blk.reduce((s, h) => s + h.gustKmh, 0) / 3;
    if (avgG < lowestAvgGust) {
      lowestAvgGust = avgG;
      calmestWindWindow = `${blk[0].timeLabel}–${blk[2].endLabel} (~${Math.round(avgG)} km/h)`;
    }
  }

  // Best outdoor laundry window
  const laundryRun = findBestContiguous((h) => h.isLaundryGood);
  const laundryWindow =
    laundryRun.length >= 2
      ? `${laundryRun[0].timeLabel}–${laundryRun[laundryRun.length - 1].endLabel}`
      : null;

  let dominantPhase24h = 'Sec';
  let topCount = 0;
  for (const [lbl, cnt] of Object.entries(phaseCounts)) {
    if (cnt > topCount) {
      topCount = cnt;
      dominantPhase24h = lbl;
    }
  }

  // Ring data & RainViewer already fetched in parallel above

  const ringCells: RadarRingCell[] = [];
  if (ringDataRaw) {
    const arr = Array.isArray(ringDataRaw) ? ringDataRaw : [ringDataRaw];
    arr.forEach((entry: any, idx: number) => {
      const t = coords[idx];
      if (!t || !entry?.current) return;
      const rc = entry.current;
      const rMm = Number(rc.precipitation ?? rc.rain ?? 0);
      const sCm = Number(rc.snowfall ?? 0);
      const tempC = Number(rc.temperature_2m ?? curTemp);
      const hum = Number(rc.relative_humidity_2m ?? 75);
      const dewC = Number(rc.dew_point_2m ?? tempC - 3);
      const spreadC = Number((tempC - dewC).toFixed(1));
      const cLow = Math.round(Number(rc.cloud_cover_low ?? 0));
      const wmo = Number(rc.weather_code ?? 0);

      const angleFromUpwind = Math.abs(((t.bearingDeg - curWindDir + 540) % 360) - 180);
      let motionStatus: MotionStatus = 'tangential';
      let motionLabel = 'Passe tangentiellement';
      let isUpwind = false;
      if (angleFromUpwind <= 55) {
        motionStatus = 'approaching';
        motionLabel = 'Se rapproche';
        isUpwind = true;
      } else if (angleFromUpwind >= 125) {
        motionStatus = 'receding';
        motionLabel = "S'éloigne";
      }

      const ph = classifyPrecipitationPhase({
        rainMm: rMm,
        snowfallCm: sCm,
        temperature: tempC,
        dewPoint: dewC,
        humidity: hum,
        weatherCode: wmo,
        stationAltitude: altitudeM,
        isotherm0Meters: curFreezing ?? undefined,
        isDark: true,
      });

      const actualDist = haversineKm(lat, lon, t.lat, t.lon);
      let etaMinutes: number | null = null;
      if (motionStatus === 'approaching') {
        const closingFactor = Math.max(0.55, Math.cos((angleFromUpwind * Math.PI) / 180));
        etaMinutes = Math.round((actualDist / (steeringSpeedKmh * closingFactor)) * 60);
      }

      const isDrizzleOrLight =
        (rMm >= 0.05 && rMm <= 0.7) ||
        (wmo >= 51 && wmo <= 57) ||
        wmo === 61 ||
        (cLow >= 80 && hum >= 88 && spreadC <= 2.0);

      ringCells.push({
        distanceKm: actualDist,
        distanceBand: getDistanceBand(actualDist),
        bearingDeg: t.bearingDeg,
        bearingCompass: degToCompass(t.bearingDeg),
        lat: t.lat,
        lon: t.lon,
        rainMmH: Number(rMm.toFixed(2)),
        snowCmH: Number(ph.estimatedSnowCm.toFixed(2)),
        tempC: Number(tempC.toFixed(1)),
        humidityPct: Math.round(hum),
        dewPointSpreadC: spreadC,
        weatherCode: wmo,
        cloudCover: Math.round(Number(rc.cloud_cover ?? 0)),
        cloudLowPct: cLow,
        windGustKmh: Math.round(Number(rc.wind_gusts_10m ?? 0)),
        phaseLabel:
          wmo >= 51 && wmo <= 55
            ? 'Bruine'
            : wmo === 56 || wmo === 57
            ? 'Bruine verglaçante'
            : rMm >= 0.05 && rMm < 0.5 && ph.id === 'PLUIE'
            ? 'Pluie faible'
            : ph.label,
        phaseId: ph.id,
        radarDbz: ph.radarDbz,
        etaMinutes,
        motionStatus,
        motionLabel,
        isDrizzleOrLight,
        isUpwind,
      });
    });
  }

  // Active cells include light rain & drizzle (>= 0.05 mm/h or WMO >= 51 or drizzle signature in low clouds)
  const activeEchoes = ringCells
    .filter(
      (c) =>
        c.rainMmH >= 0.05 ||
        c.snowCmH >= 0.04 ||
        c.weatherCode >= 51
    )
    .sort((a, b) => {
      const rank = (m: MotionStatus) => (m === 'approaching' ? 0 : m === 'tangential' ? 1 : 2);
      if (rank(a.motionStatus) !== rank(b.motionStatus)) {
        return rank(a.motionStatus) - rank(b.motionStatus);
      }
      return a.distanceKm - b.distanceKm;
    });

  const approachingEchoes = activeEchoes.filter((c) => c.motionStatus === 'approaching').slice(0, 6);
  const tangentialEchoes = activeEchoes.filter((c) => c.motionStatus === 'tangential').slice(0, 4);
  const recedingEchoes = activeEchoes.filter((c) => c.motionStatus === 'receding').slice(0, 6);
  const upwindEchoes = approachingEchoes.slice(0, 4);
  const nearestDisturbance = activeEchoes[0] ?? null;

  // Drizzle / Light Rain Analysis on station
  const dewPointSpreadC = Number((curTemp - curDew).toFixed(1));
  const isDrizzleCodeNow = curWmo >= 51 && curWmo <= 57;
  const isLightRainCodeNow = curWmo === 61 || curWmo === 80 || (curRain >= 0.05 && curRain <= 0.8);
  const hasDrizzleSignature = curCloudLow >= 75 && curHumidity >= 85 && dewPointSpreadC <= 2.5;
  const radarBlindspotWarning =
    (hasDrizzleSignature && curRain < 0.35) || isDrizzleCodeNow;
  const upwindDrizzleCellsCount = approachingEchoes.filter((c) => c.isDrizzleOrLight).length;

  let statusLabel = 'Pas de bruine en vue';
  let explanation = `L’air n’est pas assez humide ni chargé en nuages bas pour former de la bruine pour le moment (humidité ${Math.round(curHumidity)}%, nuages bas ${curCloudLow}%).`;
  if (isDrizzleCodeNow) {
    statusLabel = 'Bruine en cours (discrète au radar)';
    explanation = `Une bruine est bien signalée (${curRain.toFixed(1)} mm/h). Comme les gouttes sont très fines, elles apparaissent mal sur les radars : l’air est très humide (${Math.round(curHumidity)}%) sous des nuages bas (${curCloudLow}%).`;
  } else if (isLightRainCodeNow) {
    statusLabel = 'Petite pluie faible en cours';
    explanation = `De petites pluies fines tombent actuellement (${curRain.toFixed(1)} mm/h, humidité ${Math.round(curHumidity)}%). Elles restent parfois pâles ou morcelées sur le radar.`;
  } else if (hasDrizzleSignature) {
    statusLabel = 'Bruine possible (même sans écho radar)';
    explanation = `Les nuages bas sont bien présents (${curCloudLow}%) et l’air est très humide (${Math.round(curHumidity)}%) : une petite bruine locale reste possible même si le radar paraît vide.`;
  } else if (lightPrecipHours24h > 0) {
    statusLabel = `Bruine ou petite pluie possible (${lightPrecipHours24h}h/24h)`;
    explanation = `Sur les prochaines 24h, environ ${lightPrecipHours24h} créneau(x) horaire(s) pourraient apporter une petite pluie fine ou un peu de bruine.`;
  }

  // Build RainViewer tile URL at zoom 6 (~300 km radius context)
  const zoom = 6;
  const tile = latLonToTile(lat, lon, zoom);
  let radarTimeIso: string | null = null;
  let radarTileUrl: string | null = null;
  let satelliteTimeIso: string | null = null;
  let satelliteTileUrl: string | null = null;
  if (rvData && rvData.host) {
    const host: string = rvData.host;
    const pastRadar = rvData.radar?.past;
    if (Array.isArray(pastRadar) && pastRadar.length > 0) {
      const latest = pastRadar[pastRadar.length - 1];
      if (latest?.path) {
        radarTimeIso = new Date(latest.time * 1000).toISOString();
        radarTileUrl = `${host}${latest.path}/256/${zoom}/${tile.x}/${tile.y}/2/1_1.png`;
      }
    }
    const satIr = rvData.satellite?.infrared;
    if (Array.isArray(satIr) && satIr.length > 0) {
      const latestSat = satIr[satIr.length - 1];
      if (latestSat?.path) {
        satelliteTimeIso = new Date(latestSat.time * 1000).toISOString();
        satelliteTileUrl = `${host}${latestSat.path}/256/${zoom}/${tile.x}/${tile.y}/0/0_0.png`;
      }
    }
  }

  // Analyse RÉELLE des pixels PNG Doppler RainViewer (reconciliation radar vs prévision 24h)
  const radarPixelRaw = await analyzeLiveRadarPixels(rvData, lat, lon);
  const forecastShowsRainNowOrSoon =
    curRain >= 0.05 ||
    curSnow >= 0.05 ||
    (curWmo >= 51 && curWmo <= 99) ||
    (nextOnsetIdx !== null && nextOnsetIdx <= 2);

  const radarVsForecastMismatch =
    radarPixelRaw.available &&
    ((radarPixelRaw.radarHasRainNow && (curRain < 0.05 && curSnow < 0.05 || precipHoursCount === 0)) ||
      (radarPixelRaw.radarHasNearbyRain && !forecastShowsRainNowOrSoon));

  let mismatchSummary: string | null = null;
  if (radarVsForecastMismatch) {
    if (radarPixelRaw.radarHasRainNow) {
      mismatchSummary = `Écart détecté : le radar en direct voit déjà de la pluie (${radarPixelRaw.overStation.intensityLabel.toLowerCase()}, ~${radarPixelRaw.overStation.wetRatioPct}% de la zone immédiate) alors que la courbe 24h annonçait sec${precipHoursCount === 0 ? ' sur toute la journée' : ' à cette heure'}. L’analyse donne la priorité au radar.`;
      if (precipHoursCount === 0) {
        precipHoursCount = 1;
      }
    } else if (radarPixelRaw.radarHasNearbyRain && radarPixelRaw.nearestWetCell) {
      mismatchSummary = `Écart détecté : une averse active apparaît à ${radarPixelRaw.nearestWetCell.distanceKm} km (${radarPixelRaw.nearestWetCell.bearingCompass}, ${radarPixelRaw.nearestWetCell.intensityLabel.toLowerCase()}) sur le radar alors que la prévision 24h restait sèche. À surveiller dans les 1 à 2 prochaines heures.`;
    }
  }

  const effectivePrecipDurationLabel =
    radarPixelRaw.radarHasRainNow && totalRainMm24h < 0.2
      ? 'Écho radar actif (averse non modélisée)'
      : precipHoursCount > 0
      ? formatDurationMinutes(precipHoursCount * 60)
      : '0 min (sec)';

  const result: LiveFieldEvidence = {
    radiusKm: 300,
    locationName,
    lat: Number(lat.toFixed(4)),
    lon: Number(lon.toFixed(4)),
    altitudeM,
    observedAt: new Date().toISOString(),
    current: {
      tempC: Number(curTemp.toFixed(1)),
      feelsLikeC: Number(Number(cur.apparent_temperature ?? curTemp).toFixed(1)),
      dewPointC: Number(curDew.toFixed(1)),
      wetBulbC: curWetBulb,
      humidityPct: Math.round(curHumidity),
      rainMmH: Number(curRain.toFixed(2)),
      snowCmH: Number(curPhase.estimatedSnowCm.toFixed(2)),
      weatherCode: curWmo,
      weatherLabel: describeWmoCode(curWmo),
      cloudCoverPct: curCloud,
      cloudLowPct: curCloudLow,
      cloudMidPct: curCloudMid,
      cloudHighPct: curCloudHigh,
      windSpeedKmh: Math.round(curWindSpeed),
      windGustKmh: Math.round(curWindGust),
      windDirDeg: Math.round(curWindDir),
      windDirCompass: degToCompass(curWindDir),
      steeringSpeedKmh,
      freezingLevelM: curFreezing,
      capeJkg: curCape,
      phaseId: curPhase.id,
      phaseLabel: curPhase.label,
      radarDbz: Math.max(curPhase.radarDbz, radarPixelRaw.overStation.maxDbzEstimate),
    },
    drizzleAnalysis: {
      dewPointSpreadC,
      isDrizzleCodeNow,
      isLightRainCodeNow,
      hasDrizzleSignature,
      radarBlindspotWarning,
      lightPrecipHours24h,
      upwindDrizzleCellsCount,
      statusLabel,
      explanation,
    },
    forecastSummary24h: {
      precipHoursCount,
      precipDurationLabel: effectivePrecipDurationLabel,
      totalRainMm24h: Number(totalRainMm24h.toFixed(1)),
      totalSnowCm24h: Number(totalSnowCm24h.toFixed(1)),
      nextOnsetTime:
        radarPixelRaw.radarHasRainNow
          ? 'En cours au radar'
          : nextOnsetIdx !== null
          ? extractHourLabel(times[startIdx + nextOnsetIdx])
          : null,
      nextOnsetMinutesAway: radarPixelRaw.radarHasRainNow
        ? 0
        : nextOnsetIdx !== null
        ? nextOnsetIdx * 60
        : null,
      endTimeIfRaining,
      maxGust24hKmh: Math.round(maxGust24hKmh),
      maxCape24h: Math.round(maxCape24h),
      stormHoursCount,
      minTemp24hC: Number(minTemp24hC.toFixed(1)),
      maxTemp24hC: Number(maxTemp24hC.toFixed(1)),
      hasVerglasRisk,
      hasSnowRisk,
      hasGresilRisk,
      hasHailRisk: hasHailRisk || radarPixelRaw.overStation.intensityLevel === 'severe',
      dominantPhase24h:
        radarPixelRaw.radarHasRainNow && dominantPhase24h === 'Sec'
          ? radarPixelRaw.overStation.intensityLabel
          : dominantPhase24h,
      sunshineHours24h,
      uvMax24h: Number(uvMax24h.toFixed(1)),
      bestSunWindow,
      bestOutingWindow,
      snowWindow,
      stormWindow,
      hailWindow,
      maxGustTime,
      calmestWindWindow,
      frostWindow,
      verglasWindow,
      laundryWindow,
    },
    nearestDisturbance,
    activeEchoesCount: activeEchoes.length,
    approachingEchoes,
    tangentialEchoes,
    recedingEchoes,
    upwindEchoes,
    rainviewer: {
      available: Boolean(radarTileUrl || satelliteTileUrl),
      radarTimeIso,
      radarTileUrl,
      satelliteTimeIso,
      satelliteTileUrl,
      zoom,
      approxSpanKm: 300,
    },
    radarPixelAnalysis: {
      ...radarPixelRaw,
      radarVsForecastMismatch,
      mismatchSummary,
    },
  };
  setBoundedMap(evidence300Cache, cKey, { ts: Date.now(), data: result });
  return result;
  })();

  inFlightEvidence300.set(cKey, task);
  try {
    return await task;
  } finally {
    inFlightEvidence300.delete(cKey);
  }
}

// =========================================================================
// OPTION 2 : ENSEMBLE MULTI-MODÈLES 5 JOURS (RISQUES & INFOS PRATIQUES)
// =========================================================================

interface ModelSourceSpec {
  id: string;
  label: string;
}

const ENSEMBLE_MODELS: ModelSourceSpec[] = [
  { id: 'meteofrance_seamless', label: 'Météo-France (AROME/ARPEGE)' },
  { id: 'meteofrance_arome_france_hd', label: 'AROME HD (1.3 km)' },
  { id: 'meteofrance_arpege_europe', label: 'ARPEGE Europe' },
  { id: 'ecmwf_ifs025', label: 'ECMWF (IFS 0.25°)' },
  { id: 'ecmwf_aifs025_single', label: 'ECMWF AIFS (IA 0.25°)' },
  { id: 'icon_seamless', label: 'DWD (ICON)' },
  { id: 'icon_d2', label: 'DWD (ICON-D2 2.2 km)' },
  { id: 'gfs_seamless', label: 'NOAA (GFS)' },
  { id: 'gem_seamless', label: 'ECCC (GEM)' },
  { id: 'ukmo_seamless', label: 'UK Met Office' },
  { id: 'jma_seamless', label: 'JMA (Japon)' },
  { id: 'knmi_seamless', label: 'KNMI (HARMONIE)' },
  { id: 'metno_seamless', label: 'MET Norway' },
];

interface EnsembleDaySummary {
  date: string;
  dayLabel: string;
  modelsCount: number;
  tMinMed: number;
  tMinMin: number;
  tMinMax: number;
  tMinRange: RobustRange;
  tMaxMed: number;
  tMaxMin: number;
  tMaxMax: number;
  tMaxRange: RobustRange;
  rainMedMm: number;
  rainMinMm: number;
  rainMaxMm: number;
  rainRange: RobustRange;
  rainProbModelsPct: number;
  rain5mmProbPct: number;
  drizzleRiskPct: number;
  snowProbPct: number;
  snowMedCm: number;
  snowMaxCm: number;
  snowRange: RobustRange;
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
  sunRange: RobustRange;
  cloudMeanPct: number;
  sunnyDayProbPct: number;
  greyDayProbPct: number;
  uvMax: number;
  gustMaxMedKmh: number;
  gustMaxMinKmh: number;
  gustMaxHighKmh: number;
  gustRange: RobustRange;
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

interface Ensemble5dEvidence {
  locationName: string;
  lat: number;
  lon: number;
  altitudeM: number;
  generatedAt: string;
  modelsUsed: string[];
  days: EnsembleDaySummary[];
  periodHighlights: {
    overallAgreementPct: number;
    reliabilityLabel: string;
    maxOutlierCount: number;
    maxTempPeakC: number;
    tMaxPeakRange: RobustRange;
    minTempLowC: number;
    tMinLowRange: RobustRange;
    anyRainRiskPct: number;
    totalRainMedMm: number;
    totalRainRange: RobustRange;
    maxSnowRiskPct: number;
    totalSnowMaxCm: number;
    maxHot30ProbPct: number;
    maxWarm25ProbPct: number;
    maxFrostProbPct: number;
    maxStormProbPct: number;
    maxGustPeakKmh: number;
    gustPeakRange: RobustRange;
    sunniestDayLabel: string;
    wettestDayLabel: string;
    hottestDayLabel: string;
    coldestDayLabel: string;
  };
}

const ENSEMBLE_5D_SCHEMA = {
  type: 'object',
  properties: {
    verdictTitle: {
      type: 'string',
      description: 'Titre simple et parlant des 5 prochains jours (max 8 mots, sans jargon).',
    },
    confidencePct: {
      type: 'integer',
      description: 'Fiabilité globale selon l’accord des prévisions (30 à 97).',
    },
    directAnswer: {
      type: 'string',
      description:
        'Réponse claire, chaleureuse et concrète en 2 à 3 phrases courtes à la question posée, comme si vous expliquiez la météo à un proche.',
    },
    rainAndSnowSummary: {
      type: 'string',
      description: 'En 1 à 2 phrases simples : quand il risque de pleuvoir, bruiner, neiger ou verglacer (avec quantités approximatives).',
    },
    tempAndHeatSummary: {
      type: 'string',
      description: 'En 1 à 2 phrases simples : douceur ou fraîcheur attendue, risque de gel ou de dépasser 25/30 °C.',
    },
    sunAndOutdoorSummary: {
      type: 'string',
      description: 'En 1 à 2 phrases simples : place du soleil, besoin de lunettes/crème solaire et moments agréables dehors.',
    },
    windAndStormSummary: {
      type: 'string',
      description: 'En 1 à 2 phrases simples : si ça souffle fort ou s’il y a un risque d’orage, sans termes techniques.',
    },
    bestDayAdvice: {
      type: 'string',
      description: 'Quel jour privilégier pour sortir, marcher ou planifier une activité, et pourquoi (1 phrase).',
    },
    biggestWatchout: {
      type: 'string',
      description: 'Ce qu’il faut surveiller ou ce sur quoi les prévisions hésitent encore un peu (1 phrase).',
    },
  },
  required: [
    'verdictTitle',
    'confidencePct',
    'directAnswer',
    'rainAndSnowSummary',
    'tempAndHeatSummary',
    'sunAndOutdoorSummary',
    'windAndStormSummary',
    'bestDayAdvice',
    'biggestWatchout',
  ],
};

async function collectEnsemble5dEvidence(
  lat: number,
  lon: number,
  locationName: string,
  providedAltitude?: number
): Promise<Ensemble5dEvidence> {
  const cKey = coordCacheKey(lat, lon);
  const cachedEns = ensemble5dCache.get(cKey);
  if (cachedEns && Date.now() - cachedEns.ts < MODEL_CACHE_MS) {
    return {
      ...cachedEns.data,
      locationName,
      altitudeM:
        typeof providedAltitude === 'number' && Number.isFinite(providedAltitude)
          ? Math.round(providedAltitude)
          : cachedEns.data.altitudeM,
    };
  }

  // Query ALL 13 models in ONE single Open-Meteo batched HTTP call (10x faster, zero 429 rate-limits!)
  const modelIds = ENSEMBLE_MODELS.map((m) => m.id).join(',');
  const batchedUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,snowfall_sum,precipitation_hours,sunshine_duration,uv_index_max,wind_gusts_10m_max,cloud_cover_mean,weather_code` +
    `&hourly=cape,relative_humidity_2m` +
    `&forecast_days=5&timezone=auto&models=${modelIds}`;

  const okModels: Array<{ spec: ModelSourceSpec; data: any }> = [];

  if (cachedEns && Date.now() < omFieldCooldownUntil && Date.now() - cachedEns.ts < STALE_FALLBACK_MS) {
    return {
      ...cachedEns.data,
      locationName,
      altitudeM:
        typeof providedAltitude === 'number' && Number.isFinite(providedAltitude)
          ? Math.round(providedAltitude)
          : cachedEns.data.altitudeM,
    };
  }

  let hitRateLimit = false;
  try {
    const res = await fetch(batchedUrl, { signal: AbortSignal.timeout(5000) });
    if (res.status === 429) {
      hitRateLimit = true;
      omFieldCooldownUntil = Date.now() + 45_000;
    } else if (res.ok) {
      const raw: any = await res.json();
      const times: string[] = Array.isArray(raw?.daily?.time) ? raw.daily.time : [];
      const hTimes: string[] = Array.isArray(raw?.hourly?.time) ? raw.hourly.time : [];
      if (times.length > 0) {
        for (const spec of ENSEMBLE_MODELS) {
          const suffix = `_${spec.id}`;
          const tMaxArr = raw.daily[`temperature_2m_max${suffix}`] || (ENSEMBLE_MODELS.length === 1 ? raw.daily.temperature_2m_max : undefined);
          if (!Array.isArray(tMaxArr) || tMaxArr[0] === null || tMaxArr[0] === undefined) continue;
          okModels.push({
            spec,
            data: {
              elevation: raw.elevation,
              daily: {
                time: times,
                temperature_2m_max: tMaxArr,
                temperature_2m_min: raw.daily[`temperature_2m_min${suffix}`] || [],
                precipitation_sum: raw.daily[`precipitation_sum${suffix}`] || [],
                rain_sum: raw.daily[`rain_sum${suffix}`] || [],
                snowfall_sum: raw.daily[`snowfall_sum${suffix}`] || [],
                precipitation_hours: raw.daily[`precipitation_hours${suffix}`] || [],
                sunshine_duration: raw.daily[`sunshine_duration${suffix}`] || [],
                uv_index_max: raw.daily[`uv_index_max${suffix}`] || [],
                wind_gusts_10m_max: raw.daily[`wind_gusts_10m_max${suffix}`] || [],
                cloud_cover_mean: raw.daily[`cloud_cover_mean${suffix}`] || [],
                weather_code: raw.daily[`weather_code${suffix}`] || [],
              },
              hourly: {
                time: hTimes,
                cape: raw.hourly?.[`cape${suffix}`] || [],
                relative_humidity_2m: raw.hourly?.[`relative_humidity_2m${suffix}`] || [],
              },
            },
          });
        }
      }
    }
  } catch {
    // Fallback below only if not rate-limited
  }

  // NEVER fan out 4 extra requests when upstream already returned 429
  if (okModels.length === 0 && !hitRateLimit && Date.now() >= omFieldCooldownUntil) {
    const coreSpecs = ENSEMBLE_MODELS.slice(0, 4);
    const settled = await Promise.allSettled(
      coreSpecs.map(async (spec) => {
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
          `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,snowfall_sum,precipitation_hours,sunshine_duration,uv_index_max,wind_gusts_10m_max,cloud_cover_mean,weather_code` +
          `&hourly=cape,relative_humidity_2m` +
          `&forecast_days=5&timezone=auto&models=${spec.id}`;
        const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
        if (r.status === 429) omFieldCooldownUntil = Date.now() + 45_000;
        if (!r.ok) throw new Error('http');
        const data: any = await r.json();
        if (!data?.daily?.time?.length || data.daily.temperature_2m_max?.[0] == null) throw new Error('empty');
        return { spec, data };
      })
    );
    for (const s of settled) {
      if (s.status === 'fulfilled') okModels.push(s.value);
    }
  }

  if (okModels.length === 0) {
    if (cachedEns && Date.now() - cachedEns.ts < STALE_FALLBACK_MS) {
      return {
        ...cachedEns.data,
        locationName,
        altitudeM:
          typeof providedAltitude === 'number' && Number.isFinite(providedAltitude)
            ? Math.round(providedAltitude)
            : cachedEns.data.altitudeM,
      };
    }
    throw new Error(
      hitRateLimit
        ? 'Source météo momentanément très sollicitée : réessayez dans quelques secondes.'
        : 'Aucun modèle météo multi-sources n’a répondu pour cette position.'
    );
  }

  const refDates: string[] = okModels[0].data.daily.time.slice(0, 5);
  const altitudeM =
    typeof providedAltitude === 'number' && Number.isFinite(providedAltitude)
      ? Math.round(providedAltitude)
      : Math.round(Number(okModels[0].data?.elevation ?? 0));

  const days: EnsembleDaySummary[] = refDates.map((dateStr, dIdx) => {
    const tMins: number[] = [];
    const tMaxs: number[] = [];
    const rains: number[] = [];
    const snows: number[] = [];
    const suns: number[] = [];
    const clouds: number[] = [];
    const uvs: number[] = [];
    const gusts: number[] = [];
    const capes: number[] = [];
    const drizzleFlags: boolean[] = [];
    const snowFlags: boolean[] = [];
    const stormFlags: boolean[] = [];
    let freezingRainRisk = false;
    const wmoVotes: number[] = [];

    for (const { data } of okModels) {
      const d = data.daily;
      const tMin = d.temperature_2m_min?.[dIdx];
      const tMax = d.temperature_2m_max?.[dIdx];
      const pSum = d.precipitation_sum?.[dIdx];
      const sSum = d.snowfall_sum?.[dIdx];
      const sunSec = d.sunshine_duration?.[dIdx];
      const cMean = d.cloud_cover_mean?.[dIdx];
      const uv = d.uv_index_max?.[dIdx];
      const gMax = d.wind_gusts_10m_max?.[dIdx];
      const wmo = d.weather_code?.[dIdx];

      if (typeof tMin === 'number') tMins.push(tMin);
      if (typeof tMax === 'number') tMaxs.push(tMax);
      if (typeof pSum === 'number') rains.push(pSum);
      if (typeof sSum === 'number') snows.push(sSum);
      if (typeof sunSec === 'number') suns.push(Number((sunSec / 3600).toFixed(1)));
      if (typeof cMean === 'number') clouds.push(cMean);
      if (typeof uv === 'number') uvs.push(uv);
      if (typeof gMax === 'number') gusts.push(gMax);
      if (typeof wmo === 'number') {
        wmoVotes.push(wmo);
        if (wmo === 56 || wmo === 57 || wmo === 66 || wmo === 67) freezingRainRisk = true;
      }

      // Hourly window for this day (index 24*dIdx to 24*(dIdx+1))
      const hStart = dIdx * 24;
      const hEnd = hStart + 24;
      const hCapeArr: number[] = Array.isArray(data.hourly?.cape)
        ? data.hourly.cape.slice(hStart, hEnd).filter((v: any) => typeof v === 'number')
        : [];
      const maxCapeDay = hCapeArr.length > 0 ? Math.max(...hCapeArr) : 0;
      capes.push(maxCapeDay);

      const hRhArr: number[] = Array.isArray(data.hourly?.relative_humidity_2m)
        ? data.hourly.relative_humidity_2m.slice(hStart, hEnd).filter((v: any) => typeof v === 'number')
        : [];
      const maxRh = hRhArr.length > 0 ? Math.max(...hRhArr) : 70;

      const isDrizzle =
        (typeof wmo === 'number' && wmo >= 51 && wmo <= 57) ||
        (typeof pSum === 'number' && pSum >= 0.05 && pSum <= 2.2 && maxRh >= 86);
      drizzleFlags.push(isDrizzle);

      const isSnow =
        (typeof sSum === 'number' && sSum >= 0.1) ||
        (typeof tMin === 'number' && tMin <= 1.2 && typeof pSum === 'number' && pSum >= 0.5 && altitudeM >= 250);
      snowFlags.push(isSnow);

      if (
        typeof tMin === 'number' &&
        tMin <= 0.3 &&
        typeof pSum === 'number' &&
        pSum >= 0.5 &&
        typeof tMax === 'number' &&
        tMax >= 2 &&
        !(typeof sSum === 'number' && sSum >= pSum * 0.5)
      ) {
        freezingRainRisk = true;
      }

      const isStorm =
        (typeof wmo === 'number' && wmo >= 95) ||
        maxCapeDay >= 450;
      stormFlags.push(isStorm);
    }

    const tMinRange = computeRobustRange(tMins, 1, 1.5);
    const tMaxRange = computeRobustRange(tMaxs, 1, 1.5);
    const rainRange = computeRobustRange(rains, 1, 1.5);
    const snowRange = computeRobustRange(snows, 1, 0.8);
    const sunRange = computeRobustRange(suns, 1, 2.0);
    const gustRange = computeRobustRange(gusts, 0, 12);

    const tMinMed = tMinRange.med;
    const tMaxMed = tMaxRange.med;
    const rainMedMm = rainRange.med;
    const snowMedCm = snowRange.med;
    const sunMed = sunRange.med;
    const cloudMeanPct = Math.round(median(clouds));
    const gustMed = Math.round(gustRange.med);
    const capeMaxMed = Math.round(median(capes));
    const uvMax = uvs.length > 0 ? Number(Math.max(...uvs).toFixed(1)) : 0;

    // Robust interquartile agreement score (immune to a single outlier model)
    const dayOutlierCount = Math.max(tMaxRange.outlierCount, rainRange.outlierCount);
    const outlierRatio = dayOutlierCount / Math.max(1, tMaxs.length || okModels.length);
    const agreementPct = Math.round(
      Math.max(
        32,
        Math.min(
          98,
          97 -
            tMaxRange.iqr * 8.5 -
            Math.min(rainRange.iqr, 12) * 3.0 -
            Math.min(gustRange.iqr, 30) * 0.35 -
            outlierRatio * 18
        )
      )
    );
    const reliabilityLabel = getReliabilityLabel(agreementPct);

    const rainProbModelsPct = pctOf(rains.map((v) => v >= 0.2));
    const sunnyDayProbPct = pctOf(
      suns.map((s, idx) => s >= 6 || (clouds[idx] !== undefined && clouds[idx] <= 40))
    );
    const stormProbPct = pctOf(stormFlags);
    const gust70ProbPct = pctOf(gusts.map((v) => v >= 70));

    // Simple practical outdoor score 0-100
    const outdoorScore = Math.round(
      Math.max(
        5,
        Math.min(
          100,
          75 +
            sunnyDayProbPct * 0.25 -
            rainProbModelsPct * 0.45 -
            stormProbPct * 0.35 -
            gust70ProbPct * 0.2 -
            Math.min(rainMedMm * 2.5, 25)
        )
      )
    );

    const repWmo = wmoVotes[0] ?? 0;
    const dominantLabel =
      snowMedCm >= 0.3
        ? 'Neige'
        : stormProbPct >= 50
        ? 'Orageux'
        : rainProbModelsPct >= 65
        ? rainMedMm < 1.5
          ? 'Bruine / Pluie faible'
          : 'Pluie'
        : sunnyDayProbPct >= 60
        ? 'Ensoleillé'
        : cloudMeanPct >= 75
        ? 'Gris / Couvert'
        : describeWmoCode(repWmo);

    return {
      date: dateStr,
      dayLabel: dIdx === 0 ? `Auj. (${formatDayFr(dateStr)})` : formatDayFr(dateStr),
      modelsCount: tMaxs.length || okModels.length,
      tMinMed,
      tMinMin: tMinRange.min,
      tMinMax: tMinRange.max,
      tMinRange,
      tMaxMed,
      tMaxMin: tMaxRange.min,
      tMaxMax: tMaxRange.max,
      tMaxRange,
      rainMedMm,
      rainMinMm: rainRange.min,
      rainMaxMm: rainRange.max,
      rainRange,
      rainProbModelsPct,
      rain5mmProbPct: pctOf(rains.map((v) => v >= 5)),
      drizzleRiskPct: pctOf(drizzleFlags),
      snowProbPct: pctOf(snowFlags),
      snowMedCm,
      snowMaxCm: snowRange.max,
      snowRange,
      frostProbPct: pctOf(tMins.map((v) => v <= 0)),
      hardFrostProbPct: pctOf(tMins.map((v) => v <= -5)),
      freezingRainRisk,
      warm20ProbPct: pctOf(tMaxs.map((v) => v >= 20)),
      warm25ProbPct: pctOf(tMaxs.map((v) => v >= 25)),
      hot30ProbPct: pctOf(tMaxs.map((v) => v >= 30)),
      veryHot35ProbPct: pctOf(tMaxs.map((v) => v >= 35)),
      sunshineHoursMed: sunMed,
      sunshineHoursMin: sunRange.min,
      sunshineHoursMax: sunRange.max,
      sunRange,
      cloudMeanPct,
      sunnyDayProbPct,
      greyDayProbPct: pctOf(clouds.map((c) => c >= 75)),
      uvMax,
      gustMaxMedKmh: gustMed,
      gustMaxMinKmh: Math.round(gustRange.min),
      gustMaxHighKmh: Math.round(gustRange.max),
      gustRange,
      gust50ProbPct: pctOf(gusts.map((v) => v >= 50)),
      gust70ProbPct: gust70ProbPct,
      stormProbPct,
      capeMaxMed,
      outdoorScore,
      agreementPct,
      reliabilityLabel,
      outlierCount: dayOutlierCount,
      dominantLabel,
    };
  });

  // Compute true per-model 5-day aggregates for statistically sound cross-check tranches
  const modelRainTotals: number[] = [];
  const modelTempPeaks: number[] = [];
  const modelTempLows: number[] = [];
  const modelGustPeaks: number[] = [];
  for (const { data } of okModels) {
    const d = data.daily;
    const pVals: number[] = (d.precipitation_sum || []).slice(0, refDates.length).filter((v: any) => typeof v === 'number');
    if (pVals.length >= Math.min(3, refDates.length)) {
      modelRainTotals.push(pVals.reduce((a, b) => a + Math.max(0, b), 0));
    }
    const maxVals: number[] = (d.temperature_2m_max || []).slice(0, refDates.length).filter((v: any) => typeof v === 'number');
    if (maxVals.length > 0) modelTempPeaks.push(Math.max(...maxVals));
    const minVals: number[] = (d.temperature_2m_min || []).slice(0, refDates.length).filter((v: any) => typeof v === 'number');
    if (minVals.length > 0) modelTempLows.push(Math.min(...minVals));
    const gVals: number[] = (d.wind_gusts_10m_max || []).slice(0, refDates.length).filter((v: any) => typeof v === 'number');
    if (gVals.length > 0) modelGustPeaks.push(Math.max(...gVals));
  }

  const totalRainRange = computeRobustRange(modelRainTotals, 1, 3.0);
  const tMaxPeakRange = computeRobustRange(modelTempPeaks, 1, 1.8);
  const tMinLowRange = computeRobustRange(modelTempLows, 1, 1.8);
  const gustPeakRange = computeRobustRange(modelGustPeaks, 0, 14);

  const overallAgreementPct = Math.round(
    days.reduce((acc, d) => acc + d.agreementPct, 0) / Math.max(1, days.length)
  );

  const sunniest = [...days].sort((a, b) => b.sunshineHoursMed - a.sunshineHoursMed)[0];
  const wettest = [...days].sort((a, b) => b.rainMedMm - a.rainMedMm)[0];
  const hottest = [...days].sort((a, b) => b.tMaxMed - a.tMaxMed)[0];
  const coldest = [...days].sort((a, b) => a.tMinMed - b.tMinMed)[0];

  const result: Ensemble5dEvidence = {
    locationName,
    lat: Number(lat.toFixed(4)),
    lon: Number(lon.toFixed(4)),
    altitudeM,
    generatedAt: new Date().toISOString(),
    modelsUsed: okModels.map((m) => m.spec.label),
    days,
    periodHighlights: {
      overallAgreementPct,
      reliabilityLabel: getReliabilityLabel(overallAgreementPct),
      maxOutlierCount: Math.max(...days.map((d) => d.outlierCount), totalRainRange.outlierCount),
      maxTempPeakC: tMaxPeakRange.med,
      tMaxPeakRange,
      minTempLowC: tMinLowRange.med,
      tMinLowRange,
      anyRainRiskPct: Math.max(...days.map((d) => d.rainProbModelsPct)),
      totalRainMedMm: totalRainRange.med,
      totalRainRange,
      maxSnowRiskPct: Math.max(...days.map((d) => d.snowProbPct)),
      totalSnowMaxCm: Number(days.reduce((acc, d) => acc + d.snowMaxCm, 0).toFixed(1)),
      maxHot30ProbPct: Math.max(...days.map((d) => d.hot30ProbPct)),
      maxWarm25ProbPct: Math.max(...days.map((d) => d.warm25ProbPct)),
      maxFrostProbPct: Math.max(...days.map((d) => d.frostProbPct)),
      maxStormProbPct: Math.max(...days.map((d) => d.stormProbPct)),
      maxGustPeakKmh: Math.round(gustPeakRange.p75 || gustPeakRange.med),
      gustPeakRange,
      sunniestDayLabel: sunniest?.dayLabel ?? '—',
      wettestDayLabel: wettest?.dayLabel ?? '—',
      hottestDayLabel: hottest?.dayLabel ?? '—',
      coldestDayLabel: coldest?.dayLabel ?? '—',
    },
  };
  ensemble5dCache.set(cKey, { ts: Date.now(), data: result });
  return result;
}

// =========================================================================
// AUTOMATIC CITY / PLACE DETECTION FROM USER QUESTION
// =========================================================================

interface ResolvedLocation {
  name: string;
  label: string;
  lat: number;
  lon: number;
  altitude?: number;
  autoDetected: boolean;
  previousName?: string;
}

function normalizePlaceKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PLACE_STOPWORDS = new Set([
  'moi', 'toi', 'nous', 'vous', 'lui', 'elle', 'eux', 'ici', 'la', 'le', 'les', 'un', 'une', 'des', 'du', 'de',
  'demain', 'apres', 'aujourd', 'aujourdhui', 'hui', 'soir', 'matin', 'nuit', 'semaine', 'week', 'end',
  'ce', 'cet', 'cette', 'ces', 'prochain', 'prochaine', 'prochains', 'prochaines', 'hier', 'maintenant',
  'midi', 'minuit', 'court', 'long', 'peine', 'propos', 'cause', 'partir', 'moment', 'jour', 'jours',
  'cote', 'droite', 'gauche', 'fond', 'plat', 'pied', 'velo', 'voiture', 'sortie', 'balade', 'dehors',
  'heure', 'heures', 'ecran', 'abri', 'ombre', 'exterieur', 'interieur', 'autour', 'pres', 'loin',
  'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'notre', 'votre', 'leur', 'leurs',
  'pluie', 'pluies', 'neige', 'bruine', 'verglas', 'gresil', 'orage', 'orages', 'vent', 'rafale', 'rafales',
  'soleil', 'nuage', 'nuages', 'chaleur', 'froid', 'gel', 'gelee', 'gelees', 'radar', 'radars', 'satellite',
  'modele', 'modeles', 'prevision', 'previsions', 'terrain', 'rando', 'randonnee', 'petite', 'petites', 'gros', 'grosse',
  'mer', 'montagne', 'campagne', 'ville', 'zone', 'secteur', 'region', 'france', 'meteo', 'couvert', 'gris',
  'europe', 'monde', 'tout', 'tous', 'toute', 'toutes', 'plus', 'moins', 'peu', 'bien', 'tres', 'trop', 'rien',
  'niveau', 'horizon', 'arrivee', 'depart', 'risque', 'temps', 'direct', 'rayon', 'distance', 'duree',
  'km', '300', '5', '24h', '3h', '30', '25', '20', '35', 'degres', 'degre',
]);

function extractPlaceCandidatesByRegex(question: string): string[] {
  const candidates: string[] = [];
  const patterns = [
    /(?:^|\s)(?:à|a|vers|près de|pres de|autour de|du côté de|du cote de|en direction de|direction|sur)\s+([A-ZÀ-ÖØ-Ýa-zà-öø-ÿ][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'-]{1,28}(?:\s+(?:de|du|des|la|le|les|sur|en|l'|d')?\s*[A-ZÀ-ÖØ-Ýa-zà-öø-ÿ][A-ZÀ-ÖØ-Ýa-zà-öø-ÿ'-]{1,22}){0,2})/gi,
  ];
  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(question)) !== null) {
      let raw = match[1].trim();
      // Trim trailing non-place words common in weather questions
      raw = raw.replace(
        /\s+(demain|ce|cette|cet|ces|les|des|un|une|hier|aujourd|aujourdhui|aujourd'hui|maintenant|actuellement|bientot|bientôt|prochain|prochaine|prochains|prochaines|pour|avec|dans|sur|sans|et|ou|est|va|si|quand|comment|risque|pluie|neige|bruine|verglas|orage|orages|vent|soleil|meteo|météo|il|on|je|tu|nous|vous|autour|pres|près)\b.*$/i,
        ''
      ).trim();
      const norm = normalizePlaceKey(raw);
      if (norm.length < 2 || norm.length > 45) continue;
      if (PLACE_STOPWORDS.has(norm)) continue;
      // Reject if every word in the candidate is a stopword (e.g. "la bruine", "les 5 prochains")
      const tokens = norm.split(/\s+/).filter(Boolean);
      if (tokens.length === 0 || tokens.every((t) => PLACE_STOPWORDS.has(t))) continue;
      // Also strip leading French article words if followed by a real place token
      if (tokens.length >= 2 && /^(la|le|les|du|des)$/.test(tokens[0])) {
        const rest = tokens.slice(1).join(' ');
        if (!PLACE_STOPWORDS.has(rest) && rest.length >= 3) {
          candidates.push(raw.replace(/^(?:la|le|les|du|des)\s+/i, '').trim());
          continue;
        }
      }
      candidates.push(raw);
    }
  }
  return Array.from(new Set(candidates)).slice(0, 3);
}

const PLACE_EXTRACT_SCHEMA = {
  type: 'object',
  properties: {
    hasExplicitPlace: {
      type: 'boolean',
      description: 'Vrai UNIQUEMENT si l’utilisateur cite explicitement le nom d’une ville, village, commune, sommet, col, station, île ou région précise.',
    },
    placeName: {
      type: 'string',
      description: 'Nom exact et propre du lieu cité (ex: "Chamonix", "Marseille", "Col du Galibier"), ou chaîne vide si aucun lieu précis n’est cité.',
    },
  },
  required: ['hasExplicitPlace', 'placeName'],
};

async function extractPlaceWithGemini(question: string): Promise<string | null> {
  const ai = getGeminiServerClient();
  if (!ai) return null;
  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: FIELD_AI_MODEL,
        input: `Question météo : "${question}"`,
        system_instruction:
          'Extrais uniquement le nom géographique précis (ville, village, station, col, sommet, île) mentionné dans cette question météo en français. Ne retourne jamais "ici", "ma position", "la montagne", "France", "pluie", "neige", ni aucun mot générique.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PLACE_EXTRACT_SCHEMA,
        },
        store: false,
      }),
      2500,
      'place-extract'
    );
    const raw = interaction.output_text?.trim();
    if (!raw) return null;
    const parsed = parseJsonLoose(raw);
    const place = typeof parsed?.placeName === 'string' ? parsed.placeName.trim() : '';
    if (!parsed?.hasExplicitPlace || place.length < 2) return null;
    if (PLACE_STOPWORDS.has(normalizePlaceKey(place))) return null;
    return place;
  } catch {
    return null;
  }
}

async function geocodePlaceCandidate(
  candidate: string
): Promise<{ name: string; label: string; lat: number; lon: number; altitude?: number } | null> {
  const cacheKey = normalizePlaceKey(candidate);
  const cachedGeo = geocodeCache.get(cacheKey);
  if (cachedGeo && Date.now() - cachedGeo.ts < GEO_CACHE_MS) {
    return cachedGeo.data;
  }
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      candidate
    )}&count=6&language=fr&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const data: any = await res.json();
    const results: any[] = Array.isArray(data?.results) ? data.results : [];
    if (results.length === 0) {
      geocodeCache.set(cacheKey, { ts: Date.now(), data: null });
      return null;
    }

    const candNorm = normalizePlaceKey(candidate);
    // Score results: prefer exact name match, French locations when ambiguous, and larger population
    const scored = results
      .map((r) => {
        const rNameNorm = normalizePlaceKey(String(r.name || ''));
        const exactMatch = rNameNorm === candNorm ? 1000 : rNameNorm.startsWith(candNorm) ? 250 : 0;
        const frBonus = r.country_code === 'FR' ? 180 : 0;
        const popScore = Math.min(300, Math.log10(Math.max(10, Number(r.population || 10))) * 45);
        return { r, score: exactMatch + frBonus + popScore };
      })
      .sort((a, b) => b.score - a.score);

    const best = scored[0]?.r;
    if (!best || typeof best.latitude !== 'number' || typeof best.longitude !== 'number') {
      return null;
    }
    const bestNorm = normalizePlaceKey(String(best.name || ''));
    // Strict guard against unrelated fuzzy matches (e.g. "la bruine" -> "De Land")
    const isStrongMatch =
      bestNorm === candNorm ||
      bestNorm.startsWith(`${candNorm} `) ||
      bestNorm.startsWith(`${candNorm}-`) ||
      (candNorm.length >= 5 && bestNorm.includes(candNorm));
    if (!isStrongMatch) {
      return null;
    }

    const resolvedGeo = {
      name: String(best.name),
      label: [best.name, best.admin1, best.country].filter(Boolean).join(', '),
      lat: Number(best.latitude),
      lon: Number(best.longitude),
      altitude: typeof best.elevation === 'number' ? Math.round(best.elevation) : undefined,
    };
    geocodeCache.set(cacheKey, { ts: Date.now(), data: resolvedGeo });
    return resolvedGeo;
  } catch {
    return null;
  }
}

async function resolveTargetLocationFromQuestion(params: {
  question: string;
  fallbackLat: number;
  fallbackLon: number;
  fallbackName: string;
  fallbackAltitude?: number;
  skipAutoDetect?: boolean;
}): Promise<ResolvedLocation> {
  const base: ResolvedLocation = {
    name: params.fallbackName,
    label: params.fallbackName,
    lat: params.fallbackLat,
    lon: params.fallbackLon,
    altitude: params.fallbackAltitude,
    autoDetected: false,
  };
  if (params.skipAutoDetect || !params.question || params.question.trim().length < 3) {
    return base;
  }

  // Fast path: check regex candidates + geocoding FIRST (~250ms, skips Gemini when user writes "à Chamonix", "vers Lille", etc.)
  const fallbackNorm = normalizePlaceKey(params.fallbackName);
  const regexCandidates = extractPlaceCandidatesByRegex(params.question);
  const tryCandidates = async (list: string[]): Promise<ResolvedLocation | null> => {
    for (const cand of list) {
      const candNorm = normalizePlaceKey(cand);
      if (candNorm === fallbackNorm) return base;
      const geo = await geocodePlaceCandidate(cand);
      if (!geo) continue;
      const distFromCurrentKm = haversineKm(params.fallbackLat, params.fallbackLon, geo.lat, geo.lon);
      if (distFromCurrentKm <= 8 && normalizePlaceKey(geo.name) === fallbackNorm) {
        return base;
      }
      return {
        ...geo,
        autoDetected: true,
        previousName: params.fallbackName,
      };
    }
    return null;
  };

  if (regexCandidates.length > 0) {
    const fastHit = await tryCandidates(regexCandidates);
    if (fastHit) return fastHit;
  }

  // Fast hot-path: never block the weather answer with a second sequential Gemini round-trip.
  return base;
}

interface MultiModel24hConsensus {
  modelsUsed: string[];
  modelsCount: number;
  coreModelsCount: number;
  agreementPct: number;
  reliabilityLabel: string;
  outlierCount: number;
  rainMinMm: number;
  rainMedMm: number;
  rainMaxMm: number;
  rainRange: RobustRange;
  rainModelsPct: number;
  snowMaxCm: number;
  snowRange: RobustRange;
  snowModelsPct: number;
  tMinSpreadC: [number, number];
  tMinRange: RobustRange;
  tMaxSpreadC: [number, number];
  tMaxRange: RobustRange;
  gustMaxKmh: number;
  gustRange: RobustRange;
  hailRiskModelsCount: number;
}

async function collectMultiModel24hConsensus(lat: number, lon: number): Promise<MultiModel24hConsensus | null> {
  const cKey = coordCacheKey(lat, lon);
  const cachedMm = multiModel24hCache.get(cKey);
  if (cachedMm && Date.now() - cachedMm.ts < MODEL_CACHE_MS) {
    return cachedMm.data;
  }

  if (cachedMm && Date.now() < omFieldCooldownUntil && Date.now() - cachedMm.ts < STALE_FALLBACK_MS) {
    return cachedMm.data;
  }

  const inflightMm = inFlightMultiModel24h.get(cKey);
  if (inflightMm) return inflightMm;

  const taskMm = (async (): Promise<MultiModel24hConsensus | null> => {
    const fastModels = ENSEMBLE_MODELS.slice(0, 12);
    const modelIds = fastModels.map((m) => m.id).join(',');
    const ok: Array<{ label: string; tMin: number; tMax: number; rain: number; snow: number; gust: number; wmo: number }> = [];

    // SINGLE batched HTTP request for all 12 models!
    try {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
        `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_gusts_10m_max,weather_code` +
        `&forecast_days=1&timezone=auto&models=${modelIds}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
      if (res.status === 429) {
        omFieldCooldownUntil = Date.now() + 45_000;
        return cachedMm && Date.now() - cachedMm.ts < STALE_FALLBACK_MS ? cachedMm.data : null;
      }
      if (res.ok) {
        const data: any = await res.json();
        const d = data?.daily;
        if (d) {
          for (const spec of fastModels) {
            const s = `_${spec.id}`;
            const tMax = d[`temperature_2m_max${s}`]?.[0];
            const tMin = d[`temperature_2m_min${s}`]?.[0];
            if (typeof tMax !== 'number' || typeof tMin !== 'number') continue;
            ok.push({
              label: spec.label,
              tMin,
              tMax,
              rain: Math.max(0, Number(d[`precipitation_sum${s}`]?.[0] ?? 0)),
              snow: Math.max(0, Number(d[`snowfall_sum${s}`]?.[0] ?? 0)),
              gust: Math.max(0, Number(d[`wind_gusts_10m_max${s}`]?.[0] ?? 0)),
              wmo: Number(d[`weather_code${s}`]?.[0] ?? 0),
            });
          }
        }
      }
    } catch {
      return cachedMm && Date.now() - cachedMm.ts < STALE_FALLBACK_MS ? cachedMm.data : null;
    }

    if (ok.length < 2) {
      return cachedMm && Date.now() - cachedMm.ts < STALE_FALLBACK_MS ? cachedMm.data : null;
    }

  const rainRange = computeRobustRange(ok.map((o) => o.rain), 1, 1.5);
  const tMinRange = computeRobustRange(ok.map((o) => o.tMin), 1, 1.5);
  const tMaxRange = computeRobustRange(ok.map((o) => o.tMax), 1, 1.5);
  const snowRange = computeRobustRange(ok.map((o) => o.snow), 1, 0.8);
  const gustRange = computeRobustRange(ok.map((o) => o.gust), 0, 12);

  const rainModelsCount = ok.filter((o) => o.rain >= 0.3).length;
  const snowModelsCount = ok.filter((o) => o.snow >= 0.1).length;
  const hailRiskModelsCount = ok.filter((o) => o.wmo === 96 || o.wmo === 99).length;

  // Robust IQR-based agreement score (outliers don't wreck reliability)
  const outlierCount = Math.max(rainRange.outlierCount, tMaxRange.outlierCount, gustRange.outlierCount);
  const outlierPenalty = (outlierCount / Math.max(1, ok.length)) * 18;
  const agreementPct = Math.max(
    35,
    Math.min(
      98,
      Math.round(
        98 -
          tMaxRange.iqr * 8 -
          Math.min(rainRange.iqr, 12) * 3.5 -
          Math.min(gustRange.iqr, 30) * 0.4 -
          outlierPenalty
      )
    )
  );
  const reliabilityLabel = getReliabilityLabel(agreementPct);

  const consensus: MultiModel24hConsensus = {
    modelsUsed: ok.map((o) => o.label),
    modelsCount: ok.length,
    coreModelsCount: Math.max(1, ok.length - outlierCount),
    agreementPct,
    reliabilityLabel,
    outlierCount,
    rainMinMm: rainRange.min,
    rainMedMm: rainRange.med,
    rainMaxMm: rainRange.max,
    rainRange,
    rainModelsPct: Math.round((rainModelsCount / ok.length) * 100),
    snowMaxCm: snowRange.max,
    snowRange,
    snowModelsPct: Math.round((snowModelsCount / ok.length) * 100),
    tMinSpreadC: [tMinRange.min, tMinRange.max],
    tMinRange,
    tMaxSpreadC: [tMaxRange.min, tMaxRange.max],
    tMaxRange,
    gustMaxKmh: Math.round(gustRange.max),
    gustRange,
    hailRiskModelsCount,
  };
  setBoundedMap(multiModel24hCache, cKey, { ts: Date.now(), data: consensus });
  return consensus;
  })();

  inFlightMultiModel24h.set(cKey, taskMm);
  try {
    return await taskMm;
  } finally {
    inFlightMultiModel24h.delete(cKey);
  }
}

function buildFallback24hAnalysis(
  ev: LiveFieldEvidence,
  mm: MultiModel24hConsensus | null,
  question = ''
) {
  const c = ev.current;
  const f = ev.forecastSummary24h;
  const rp = ev.radarPixelAnalysis;
  const qNorm = normalizePlaceKey(question);
  const isWetOnRadar = Boolean(rp?.available && rp.radarHasRainNow);
  const isNearbyOnRadar = Boolean(rp?.available && rp.radarHasNearbyRain);
  const isWetNow = c.rainMmH >= 0.05 || c.snowCmH >= 0.05 || isWetOnRadar;
  const isRisky =
    f.stormHoursCount > 0 ||
    f.hasVerglasRisk ||
    f.hasHailRisk ||
    f.maxGust24hKmh >= 70 ||
    rp?.overStation.intensityLevel === 'severe';
  const nearest = ev.approachingEchoes[0];

  const asksSun = /soleil|eclairc|ensoleil|uv|bronzer|beau temps/.test(qNorm);
  const asksSnow = /neige|flocon|blanch|poudreuse|pluie.neige/.test(qNorm);
  const asksStorm = /orage|grele|gresil|eclaire|tonnerre/.test(qNorm);
  const asksWind = /vent|rafale|tempete|calme/.test(qNorm);
  const asksFrost = /gel|verglas|gliss|geler|froid/.test(qNorm);
  const asksLaundry = /linge|sech/.test(qNorm);
  const asksOuting = /sortir|balade|marche|sport|velo|courir|meilleur moment|creneau/.test(qNorm);
  const asksRainOrRadar = /plui|pleuv|bruin|radar|averse|mouill|goutte/.test(qNorm);

  let verdictTitle = isRisky
    ? f.hasVerglasRisk
      ? 'Prudence : risque de verglas'
      : f.hasHailRisk
      ? 'Averses orageuses & risque de grêle'
      : f.stormHoursCount > 0
      ? 'Orages à surveiller aujourd’hui'
      : 'Coup de vent attendu aujourd’hui'
    : isWetOnRadar && rp.radarVsForecastMismatch
    ? `Pluie détectée au radar à ${ev.locationName}`
    : isWetNow
    ? `${isWetOnRadar ? rp.overStation.intensityLabel : c.phaseLabel} en cours à ${ev.locationName}`
    : isNearbyOnRadar && rp.nearestWetCell
    ? `Averse proche au radar (${rp.nearestWetCell.distanceKm} km)`
    : nearest
    ? `Averses en approche (${nearest.distanceKm} km)`
    : f.precipHoursCount > 0
    ? `Quelques averses prévues d’ici 24h`
    : 'Temps globalement calme et sec';

  let verdictTone: string =
    isRisky || (isWetOnRadar && rp.radarVsForecastMismatch)
      ? 'watch'
      : isWetNow || isNearbyOnRadar || nearest
      ? 'possible'
      : 'calm';
  let bestSlotBadge = isWetOnRadar
    ? `Radar direct : ${rp.overStation.intensityLabel.toLowerCase()} en cours`
    : isNearbyOnRadar && rp.nearestWetCell
    ? `Radar : pluie à ${rp.nearestWetCell.distanceKm} km (${rp.nearestWetCell.bearingCompass})`
    : f.bestOutingWindow
    ? `Sortie idéale : ${f.bestOutingWindow}`
    : f.bestSunWindow
    ? `Soleil : ${f.bestSunWindow}`
    : 'Pas de créneau sec franchement dégagé';

  const mmNote = mm
    ? ` Les ${mm.modelsCount} sources météo comparées s’accordent à ${mm.agreementPct}% (${mm.reliabilityLabel.toLowerCase()}) avec une pluie probable entre ${fmtBand(mm.rainRange.p25, mm.rainRange.p75, ' mm')} (médiane ${mm.rainRange.med} mm).`
    : '';

  const radarNote =
    rp?.available && rp.mismatchSummary
      ? ` ⚠️ ${rp.mismatchSummary}`
      : isWetOnRadar
      ? ` Le radar en direct confirme bien ces précipitations (${rp.overStation.wetRatioPct}% de la zone immédiate touchée).`
      : '';

  let directAnswer =
    `Actuellement à ${ev.locationName}, il fait ${c.tempC}°C (ressenti ${c.feelsLikeC}°C) avec un temps « ${c.weatherLabel} ».` +
    (isWetOnRadar
      ? ` Le radar en direct détecte des précipitations au-dessus de votre secteur (${rp.overStation.intensityLabel.toLowerCase()}).`
      : isWetNow
      ? ` On observe ${c.rainMmH} mm/h de ${c.phaseLabel.toLowerCase()}.`
      : isNearbyOnRadar && rp.nearestWetCell
      ? ` Une averse apparaît sur le radar à ${rp.nearestWetCell.distanceKm} km au ${rp.nearestWetCell.bearingCompass} (${rp.trendLabel.toLowerCase()}).`
      : f.nextOnsetTime
      ? ` Les prochaines gouttes ou flocons pourraient arriver vers ${f.nextOnsetTime}.`
      : ` Pas de pluie notable annoncée sur le radar ni dans les prochaines heures.`) +
    radarNote +
    mmNote;

  if (asksRainOrRadar && (isWetOnRadar || isNearbyOnRadar)) {
    verdictTone = rp.radarVsForecastMismatch ? 'watch' : 'possible';
    directAnswer =
      (isWetOnRadar
        ? `Oui, il pleut bien actuellement sur le radar à ${ev.locationName} (${rp.overStation.intensityLabel.toLowerCase()}, ${rp.overStation.wetRatioPct}% de la zone immédiate sous écho).`
        : `Une cellule active est visible juste à côté sur le radar (${rp.nearestWetCell?.distanceKm ?? '—'} km au ${rp.nearestWetCell?.bearingCompass ?? '—'}, ${rp.nearestWetCell?.intensityLabel.toLowerCase() ?? 'averse'}).`) +
      ` Tendance 20 min : ${rp.trendLabel.toLowerCase()}.` +
      (rp.mismatchSummary ? ` ${rp.mismatchSummary}` : '') +
      mmNote;
  }

  if (asksSun) {
    verdictTitle = f.bestSunWindow
      ? `Soleil prévu (${f.sunshineHours24h.toFixed(1).replace('.', ',')} h)`
      : 'Pas de vrai soleil aujourd’hui';
    verdictTone = f.sunshineHours24h >= 2 ? 'calm' : f.bestSunWindow ? 'possible' : 'unlikely';
    bestSlotBadge = f.bestSunWindow
      ? `Soleil : ${f.bestSunWindow}`
      : 'Aucune éclaircie franche sur 24h';
    directAnswer = f.bestSunWindow
      ? `Oui, vous devriez voir le soleil à ${ev.locationName} (environ ${f.sunshineHours24h.toFixed(1).replace('.', ',')} h cumulées sur 24h, UV max ${f.uvMax24h}). Meilleur créneau : ${f.bestSunWindow}.`
      : `Non, le ciel restera très chargé à ${ev.locationName} sans vraie éclaircie attendue sur les prochaines 24h (${f.sunshineHours24h.toFixed(1).replace('.', ',')} h de soleil estimées).`;
  } else if (asksSnow) {
    verdictTitle = f.hasSnowRisk ? 'Risque de neige ou pluie-neige' : 'Pas de neige attendue ici';
    verdictTone = f.hasSnowRisk ? 'watch' : 'unlikely';
    bestSlotBadge = f.snowWindow
      ? `Neige : ${f.snowWindow}`
      : `Limite gel : ${c.freezingLevelM !== null ? `${c.freezingLevelM} m` : 'en altitude'}`;
    directAnswer = f.hasSnowRisk
      ? `Oui, de la neige ou pluie-neige est possible à ${ev.locationName}${f.snowWindow ? ` sur le créneau ${f.snowWindow}` : ''} (cumul estimé ~${f.totalSnowCm24h.toFixed(1).replace('.', ',')} cm, limite du gel vers ${c.freezingLevelM ?? '—'} m).`
      : `Non, pas de neige prévue au niveau de ${ev.locationName} (${ev.altitudeM} m) dans les 24h : la limite du gel se situe vers ${c.freezingLevelM ?? '—'} m.`;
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
        : `Bonne nouvelle : aucun risque marqué d’orage ni de grêle à ${ev.locationName} sur les prochaines 24h (quelques averses restent possibles si le ciel se couvre).`;
  } else if (asksWind) {
    verdictTitle = f.maxGust24hKmh >= 65 ? `Vent soutenu (pic ${f.maxGust24hKmh} km/h)` : `Vent modéré (max ${f.maxGust24hKmh} km/h)`;
    verdictTone = f.maxGust24hKmh >= 70 ? 'watch' : 'calm';
    bestSlotBadge = f.calmestWindWindow
      ? `Plus calme : ${f.calmestWindWindow}`
      : `Pic : ${f.maxGust24hKmh} km/h vers ${f.maxGustTime ?? '—'}`;
    directAnswer = `Les rafales atteindront jusqu’à ${f.maxGust24hKmh} km/h${f.maxGustTime ? ` vers ${f.maxGustTime}` : ''}.${f.calmestWindWindow ? ` Le créneau le plus calme sera ${f.calmestWindWindow}.` : ''}`;
  } else if (asksFrost) {
    verdictTitle = f.hasVerglasRisk ? 'Alerte verglas sur 24h' : f.frostWindow ? 'Risque de gelées' : 'Pas de gel ni verglas';
    verdictTone = f.hasVerglasRisk ? 'danger' : f.frostWindow ? 'watch' : 'calm';
    bestSlotBadge = f.verglasWindow
      ? `Verglas : ${f.verglasWindow}`
      : f.frostWindow
      ? `Gel : ${f.frostWindow}`
      : `Mini prévu : ${f.minTemp24hC.toFixed(1).replace('.', ',')}°C`;
    directAnswer = f.hasVerglasRisk
      ? `Prudence sur les routes à ${ev.locationName} : risque de verglas${f.verglasWindow ? ` sur ${f.verglasWindow}` : ''}.`
      : f.frostWindow
      ? `Des gelées sont attendues sur ${f.frostWindow}, avec une humidité résiduelle à surveiller à l’aube.`
      : `Pas de gel ni de verglas attendu à ${ev.locationName} : le thermomètre ne descendra pas sous ${f.minTemp24hC.toFixed(1).replace('.', ',')}°C.`;
  } else if (asksLaundry) {
    verdictTitle = f.laundryWindow ? 'Séchage dehors possible' : 'Évitez le linge dehors';
    verdictTone = f.laundryWindow ? 'calm' : 'unlikely';
    bestSlotBadge = f.laundryWindow
      ? `Séchage : ${f.laundryWindow}`
      : 'Air trop humide ou pluvieux';
    directAnswer = f.laundryWindow
      ? `Oui, vous pouvez étendre votre linge entre ${f.laundryWindow} : temps sec, air moins humide et petite brise favorable.`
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
    : `Aucune zone de pluie active ne fonce directement vers ${ev.locationName} dans les 300 km autour.`;

  const freezingTxt =
    c.freezingLevelM !== null
      ? `La limite du gel se situe vers ${c.freezingLevelM} m (votre lieu est à ${ev.altitudeM} m).`
      : `Température de l’air : ${c.tempC}°C.`;

  return {
    verdictTitle,
    verdictTone,
    confidencePct: mm?.agreementPct ?? 78,
    cautionNeeded: isRisky || f.hasSnowRisk,
    directAnswer,
    movementSummary,
    drizzleAssessment: ev.drizzleAnalysis.explanation,
    radarAnalysis: `${rp?.available ? `${rp.summaryText} ` : ''}${rp?.mismatchSummary ? `${rp.mismatchSummary} ` : ''}${freezingTxt} Sur les 24 prochaines heures : ${f.totalRainMm24h} mm de pluie et ~${f.totalSnowCm24h} cm de neige prévus (dominant : ${f.dominantPhase24h}).`,
    satelliteAnalysis: `Le ciel est couvert à ${c.cloudCoverPct}% (nuages bas ${c.cloudLowPct}%), soleil cumulé ~${f.sunshineHours24h.toFixed(1).replace('.', ',')} h, vent de ${c.windSpeedKmh} km/h (rafales ${c.windGustKmh} km/h) venant du ${c.windDirCompass}.`,
    arrivalEstimate: isWetOnRadar
      ? `Averse active en ce moment au radar (${rp.trendLabel.toLowerCase()})`
      : isWetNow && f.endTimeIfRaining
      ? `Précipitations jusqu’à environ ${f.endTimeIfRaining}`
      : isNearbyOnRadar && rp.nearestWetCell
      ? `Averse à ${rp.nearestWetCell.distanceKm} km (${rp.nearestWetCell.bearingCompass}) au radar`
      : f.nextOnsetTime
      ? `Premiers passages vers ${f.nextOnsetTime}`
      : 'Rien de marqué dans les prochaines heures',
    fieldAdvice: isRisky
      ? 'Privilégiez la prudence lors des déplacements et surveillez l’évolution du ciel et des alertes locales.'
      : isWetNow || isNearbyOnRadar || f.precipHoursCount > 0
      ? 'Prévoyez une veste imperméable et des vêtements adaptés à l’humidité si vous sortez.'
      : 'Conditions agréables pour sortir, avec une petite couche selon le vent et la fraîcheur.',
    bestSlotBadge,
  };
}

function buildFallback5dAnalysis(ev: Ensemble5dEvidence) {
  const h = ev.periodHighlights;
  const bestDay = [...ev.days].sort((a, b) => b.outdoorScore - a.outdoorScore)[0] || ev.days[0];
  return {
    verdictTitle: h.totalRainMedMm >= 10 ? '5 jours changeants et parfois humides' : '5 jours plutôt calmes',
    confidencePct: h.overallAgreementPct,
    directAnswer: `Sur les 5 prochains jours à ${ev.locationName}, les températures les plus probables iront de ${fmtBand(h.tMinLowRange.p25, h.tMinLowRange.p75, '°C')} (${h.coldestDayLabel}) à ${fmtBand(h.tMaxPeakRange.p25, h.tMaxPeakRange.p75, '°C')} (${h.hottestDayLabel}). Les ${ev.modelsUsed.length} sources météo comparées sont d’accord à ${h.overallAgreementPct}% (${h.reliabilityLabel.toLowerCase()}).`,
    rainAndSnowSummary: `Cumul de pluie fiable sur 5 jours : ${fmtBand(h.totalRainRange.p25, h.totalRainRange.p75, ' mm')} (médiane ${h.totalRainMedMm} mm, journée la plus arrosée : ${h.wettestDayLabel}). ${h.maxSnowRiskPct > 15 ? `Risque de neige jusqu’à ${h.maxSnowRiskPct}% (${h.totalSnowMaxCm} cm max).` : 'Pas de neige notable prévue.'}`,
    tempAndHeatSummary: `Douceur maximale probable : ${fmtBand(h.tMaxPeakRange.p25, h.tMaxPeakRange.p75, '°C')}${h.maxHot30ProbPct > 20 ? ` (risque de dépasser 30°C : ${h.maxHot30ProbPct}%)` : ''}, fraîcheur minimale : ${fmtBand(h.tMinLowRange.p25, h.tMinLowRange.p75, '°C')}${h.maxFrostProbPct > 20 ? ` (risque de gelées : ${h.maxFrostProbPct}%)` : ''}.`,
    sunAndOutdoorSummary: `La journée la plus ensoleillée devrait être ${h.sunniestDayLabel}. Idéal pour planifier vos sorties en extérieur.`,
    windAndStormSummary: `Rafales les plus probables autour de ${fmtBand(h.gustPeakRange.p25, h.gustPeakRange.p75, ' km/h')} (pic extrême ${h.gustPeakRange.max} km/h). ${h.maxStormProbPct > 25 ? `Risque d’orage à surveiller (${h.maxStormProbPct}%).` : 'Faible risque orageux.'}`,
    bestDayAdvice: bestDay
      ? `Privilégiez ${bestDay.dayLabel} (score plein air ${bestDay.outdoorScore}/100, temps : ${bestDay.dominantLabel}).`
      : 'Consultez le détail jour par jour ci-dessous.',
    biggestWatchout: h.overallAgreementPct < 65
      ? 'Les prévisions hésitent encore sur l’intensité exacte des pluies et des températures.'
      : h.gustPeakRange.p75 >= 65
      ? `Surveillez surtout le vent (rafales probables ${fmtBand(h.gustPeakRange.p25, h.gustPeakRange.p75, ' km/h')}).`
      : 'Pas de phénomène majeur signalé, vérifiez juste les petites averses locales.',
  };
}

// =========================================================================
// ROUTE REGISTRATION
// =========================================================================

export function registerFieldRadarAssistantRoutes(app: Express) {
  // Helper endpoint: detect if the user explicitly mentioned another city/place in their question
  app.post('/api/field-resolve-location', async (req, res) => {
    try {
      const body = req.body || {};
      const question = typeof body.question === 'string' ? body.question.trim().slice(0, 600) : '';
      const lat = Number(body.lat);
      const lon = Number(body.lon);
      const locationName =
        typeof body.locationName === 'string' && body.locationName.trim()
          ? body.locationName.trim().slice(0, 120)
          : 'Position analysée';
      const providedAltitude =
        typeof body.altitude === 'number' && Number.isFinite(body.altitude)
          ? body.altitude
          : undefined;

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        res.status(400).json({ success: false, error: 'Coordonnées invalides.' });
        return;
      }

      const resolved = await resolveTargetLocationFromQuestion({
        question,
        fallbackLat: lat,
        fallbackLon: lon,
        fallbackName: locationName,
        fallbackAltitude: providedAltitude,
      });

      res.json({ success: true, resolvedLocation: resolved });
    } catch (err: any) {
      res.status(502).json({
        success: false,
        error: err?.message || 'Erreur lors de la détection du lieu.',
      });
    }
  });

  // Option 1: Ultra-precise 300 km Radar / Satellite / Drizzle / Trajectory verification
  app.post('/api/field-radar-verify', async (req, res) => {
    try {
      const body = req.body || {};
      const question = typeof body.question === 'string' ? body.question.trim().slice(0, 600) : '';
      const lat = Number(body.lat);
      const lon = Number(body.lon);
      const locationName =
        typeof body.locationName === 'string' && body.locationName.trim()
          ? body.locationName.trim().slice(0, 120)
          : 'Position analysée';
      const providedAltitude =
        typeof body.altitude === 'number' && Number.isFinite(body.altitude)
          ? body.altitude
          : undefined;
      const forecastClaimRaw =
        typeof body.forecastClaim === 'string' ? body.forecastClaim.trim().slice(0, 200) : '';
      const skipAutoDetect = Boolean(body.skipAutoDetect);

      if (
        !question ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        Math.abs(lat) > 90 ||
        Math.abs(lon) > 180
      ) {
        res.status(400).json({
          success: false,
          error: 'Question et coordonnées géographiques valides requises.',
        });
        return;
      }

      const resolvedLocation = await resolveTargetLocationFromQuestion({
        question,
        fallbackLat: lat,
        fallbackLon: lon,
        fallbackName: locationName,
        fallbackAltitude: providedAltitude,
        skipAutoDetect,
      });
      // Do NOT mix the opened station's forecast claim when analyzing another city!
      const forecastClaim = resolvedLocation.autoDetected ? '' : forecastClaimRaw;

      const [evidence, multiModel24h] = await Promise.all([
        collectLiveEvidence300km(
          resolvedLocation.lat,
          resolvedLocation.lon,
          resolvedLocation.name,
          resolvedLocation.altitude
        ),
        collectMultiModel24hConsensus(resolvedLocation.lat, resolvedLocation.lon).catch(() => null),
      ]);

      const r24Key = `${coordCacheKey(resolvedLocation.lat, resolvedLocation.lon)}|${normalizePlaceKey(question).slice(0, 140)}|${normalizePlaceKey(forecastClaim).slice(0, 60)}`;
      const cachedR24 = response24hCache.get(r24Key);
      if (cachedR24 && Date.now() - cachedR24.ts < RESPONSE_CACHE_MS) {
        res.json({
          success: true,
          analysis: cachedR24.analysis,
          evidence,
          multiModel24h,
          resolvedLocation,
          usedFallback: cachedR24.usedFallback,
          cached: true,
        });
        return;
      }

      const ai = getGeminiServerClient();
      if (!ai) {
        res.json({
          success: true,
          analysis: buildFallback24hAnalysis(evidence, multiModel24h, question),
          evidence,
          multiModel24h,
          resolvedLocation,
          usedFallback: true,
        });
        return;
      }

      const systemInstruction = `Tu es l'assistant météo de terrain d'Instant Météo, chaleureux, clair et fiable, qui parle à des gens normaux (randonneurs, promeneurs, voyageurs, familles) qui ne sont pas météorologues.
Règles de ton et de clarté :
- Écris en français naturel, direct et utile, avec des phrases courtes.
- RÉPONDS PRÉCISÉMENT à la question posée dès la première phrase avec le bon créneau horaire :
  * Soleil : dis clairement "Oui, meilleur créneau de Xh à Yh (~Z h)" ou "Non, pas de vrai soleil aujourd’hui".
  * Neige / pluie-neige : tranche clairement (sol vs altitude) et donne le créneau.
  * Orages / grêle : donne le créneau exact ou rassure clairement s'il n'y a rien.
  * Vent : indique le pic de rafales et le créneau le plus calme.
  * Gel / verglas : précise le créneau glissant ou confirme qu'il n'y a pas de gel.
  * Sortie / linge : recommande un horaire concret ou déconseille nettement.
- Remplis bestSlotBadge avec un repère ultra-court qui résume le créneau exact pour la question posée.
- ÉVITE le jargon brut (pas de "Tw", "T−Td", "dBZ", "CAPE J/kg", "flux directeur", "tangentielles").
- Appuie-toi STRICTEMENT sur les mesures réelles fournies (n'invente aucun chiffre).
- Si l'utilisateur parle d'une autre ville, parle uniquement de cette ville.
- Sois concis : chaque rubrique doit se lire en 3 secondes.`;

      const fmtCell = (c: RadarRingCell) =>
        `${c.distanceKm} km ${c.bearingCompass} (${c.phaseLabel}, ${c.rainMmH} mm/h, T° ${c.tempC}°C${
          c.etaMinutes !== null ? `, arrivée ~${formatDurationMinutes(c.etaMinutes)}` : ''
        })`;

      const f24 = evidence.forecastSummary24h;
      const prompt = `Lieu : ${evidence.locationName} (altitude ${evidence.altitudeM} m)
${forecastClaim ? `Affiché à l'écran : ${forecastClaim}\n` : ''}Question : "${question}"

DONNÉES EN DIRECT (rayon 300 km) :
- Température ${evidence.current.tempC}°C (ressenti ${evidence.current.feelsLikeC}°C), mini/maxi 24h ${f24.minTemp24hC}°C / ${f24.maxTemp24hC}°C, humidité ${evidence.current.humidityPct}%
- Altitude du gel : ${evidence.current.freezingLevelM !== null ? `${evidence.current.freezingLevelM} m` : 'inconnue'} (lieu à ${evidence.altitudeM} m)
- Temps actuel : ${evidence.current.weatherLabel}, pluie ${evidence.current.rainMmH} mm/h, neige ~${evidence.current.snowCmH} cm/h, nature : ${evidence.current.phaseLabel}
- Soleil & UV (24h) : ~${f24.sunshineHours24h} h de soleil cumulées, UV max ${f24.uvMax24h}, meilleur créneau soleil : ${f24.bestSunWindow ?? 'aucune éclaircie franche'}
- Meilleur créneau sortie : ${f24.bestOutingWindow ?? 'pas de créneau sec idéal'} | Linge dehors : ${f24.laundryWindow ?? 'déconseillé'}
- Bruine / pluie fine : ${evidence.drizzleAnalysis.statusLabel} (radar aveugle possible : ${evidence.drizzleAnalysis.radarBlindspotWarning ? 'OUI' : 'non'}, ${evidence.drizzleAnalysis.lightPrecipHours24h}h fines/24h)
- Nuages : total ${evidence.current.cloudCoverPct}% (bas ${evidence.current.cloudLowPct}%, moyens ${evidence.current.cloudMidPct}%, hauts ${evidence.current.cloudHighPct}%)
- Vent : ${evidence.current.windSpeedKmh} km/h (rafales ${evidence.current.windGustKmh} km/h, pic 24h ${f24.maxGust24hKmh} km/h vers ${f24.maxGustTime ?? '—'}, plus calme : ${f24.calmestWindWindow ?? '—'}) venant du ${evidence.current.windDirCompass}
- Orages & grêle : ${f24.stormHoursCount > 0 ? `${f24.stormHoursCount}h orageuses (${f24.stormWindow ?? '—'})` : 'risque très faible'} | Grêle : ${f24.hasHailRisk ? `OUI possible (${f24.hailWindow ?? '—'})` : 'non'}
- Neige / gel / verglas : neige ${f24.hasSnowRisk ? `OUI (${f24.snowWindow ?? '—'}, ~${f24.totalSnowCm24h} cm)` : 'non'}, gel ${f24.frostWindow ?? 'non'}, verglas ${f24.hasVerglasRisk ? `OUI (${f24.verglasWindow ?? '—'})` : 'non'}
- Pluie 24h : durée humide ${f24.precipDurationLabel}, cumul ${f24.totalRainMm24h} mm, principal type : ${f24.dominantPhase24h}, prochaine salve : ${f24.nextOnsetTime ? `vers ${f24.nextOnsetTime}` : 'aucune'}, fin si pluie en cours : ${f24.endTimeIfRaining ?? '—'}
- Autour (300 km) :
  * Vient vers vous (${evidence.approachingEchoes.length}) : ${evidence.approachingEchoes.length > 0 ? evidence.approachingEchoes.map(fmtCell).join(' ; ') : 'rien en approche directe'}
  * Passe à côté (${evidence.tangentialEchoes.length}) : ${evidence.tangentialEchoes.length > 0 ? evidence.tangentialEchoes.map(fmtCell).join(' ; ') : 'rien'}
  * S'éloigne (${evidence.recedingEchoes.length}) : ${evidence.recedingEchoes.length > 0 ? evidence.recedingEchoes.map(fmtCell).join(' ; ') : 'rien'}
- ANALYSE RÉELLE DES PIXELS RADAR DOPPLER EN DIRECT :
  * Disponibilité : ${evidence.radarPixelAnalysis.available ? `OUI (${evidence.radarPixelAnalysis.frameCountUsed} images comparées sur ~20 min)` : 'non'}
  * Au-dessus de la ville (0–12 km) : ${evidence.radarPixelAnalysis.radarHasRainNow ? `PLUIE DÉTECTÉE (${evidence.radarPixelAnalysis.overStation.intensityLabel}, ${evidence.radarPixelAnalysis.overStation.wetRatioPct}% humide)` : `aucun écho (${evidence.radarPixelAnalysis.overStation.wetRatioPct}%)`}
  * Proche (0–25 km) : ${evidence.radarPixelAnalysis.nearby25km.wetRatioPct}% humide (${evidence.radarPixelAnalysis.nearby25km.intensityLabel}) | 0–60 km : ${evidence.radarPixelAnalysis.ring60km.wetRatioPct}% | 0–120 km : ${evidence.radarPixelAnalysis.ring120km.wetRatioPct}%
  * Cellule radar la plus proche : ${evidence.radarPixelAnalysis.nearestWetCell ? `${evidence.radarPixelAnalysis.nearestWetCell.distanceKm} km ${evidence.radarPixelAnalysis.nearestWetCell.bearingCompass} (${evidence.radarPixelAnalysis.nearestWetCell.intensityLabel})` : 'aucune dans 120 km'}
  * Tendance 20 min : ${evidence.radarPixelAnalysis.trendLabel}
  * Écart Radar vs Prévision 24h : ${evidence.radarPixelAnalysis.radarVsForecastMismatch ? `OUI ⚠️ ${evidence.radarPixelAnalysis.mismatchSummary}` : 'non (cohérent)'}
  * RÈGLE IMPÉRATIVE : si le radar en direct voit de la pluie alors que la courbe 24h indique sec, donne TOUJOURS la priorité au radar en direct et explique l'écart dès la première phrase !
- Captures radar/satellite : ${evidence.rainviewer.radarTimeIso ? 'radar actif' : 'radar indispo'}, ${evidence.rainviewer.satelliteTimeIso ? 'satellite actif' : 'satellite indispo'}${
        multiModel24h
          ? `\n- Croisement ${multiModel24h.modelsCount} modèles météo (24h, accord ${multiModel24h.agreementPct}% - ${multiModel24h.reliabilityLabel}${multiModel24h.outlierCount > 0 ? `, ${multiModel24h.outlierCount} extrême(s) écarté(s)` : ''}) : tranche fiable pluie ${fmtBand(multiModel24h.rainRange.p25, multiModel24h.rainRange.p75, ' mm')} (médiane ${multiModel24h.rainRange.med} mm, ${multiModel24h.rainModelsPct}% des sources voient de la pluie, extrêmes ${multiModel24h.rainRange.min}–${multiModel24h.rainRange.max} mm), neige tranche ${fmtBand(multiModel24h.snowRange.p25, multiModel24h.snowRange.p75, ' cm')} (max ${multiModel24h.snowRange.max} cm, ${multiModel24h.snowModelsPct}% des sources), Tmin fiable ${fmtBand(multiModel24h.tMinRange.p25, multiModel24h.tMinRange.p75, '°C')}, Tmax fiable ${fmtBand(multiModel24h.tMaxRange.p25, multiModel24h.tMaxRange.p75, '°C')}, rafales fiables ${fmtBand(multiModel24h.gustRange.p25, multiModel24h.gustRange.p75, ' km/h')} (extrême ${multiModel24h.gustRange.max} km/h), risque grêle signalé par ${multiModel24h.hailRiskModelsCount}/${multiModel24h.modelsCount} modèles. Appuie-toi en priorité sur la tranche fiable (cœur des modèles) plutôt que sur un scénario isolé.`
          : ''
      }`;

      let analysis: any = null;
      let usedFallback = false;
      if (Date.now() >= geminiCooldownUntil) {
        try {
          const interaction = await withTimeout(
            ai.interactions.create({
              model: FIELD_AI_MODEL,
              input: prompt,
              system_instruction: systemInstruction,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: VERIFICATION_SCHEMA,
              },
              store: false,
            }),
            GEMINI_TIMEOUT_MS,
            'Gemini 24h'
          );
          const rawText = interaction.output_text?.trim();
          if (rawText) {
            analysis = parseJsonLoose(rawText);
          }
        } catch (aiErr: any) {
          if (isRateLimitError(aiErr)) {
            geminiCooldownUntil = Date.now() + GEMINI_COOLDOWN_MS;
          }
          // Instant deterministic fallback below built directly from live radar + model measurements
        }
      }

      if (!analysis) {
        analysis = buildFallback24hAnalysis(evidence, multiModel24h, question);
        usedFallback = true;
      } else {
        setBoundedMap(response24hCache, r24Key, { ts: Date.now(), analysis, usedFallback });
      }

      res.json({
        success: true,
        analysis,
        evidence,
        multiModel24h,
        resolvedLocation,
        usedFallback,
      });
    } catch (err: any) {
      const msg =
        err?.message || 'Erreur lors de la vérification radar 300 km & IA. Veuillez réessayer.';
      console.error('[FieldRadarAssistant 300km] error:', msg);
      res.status(502).json({
        success: false,
        error: msg,
      });
    }
  });

  // Option 2: Multi-model 5-day ensemble practical analysis
  app.post('/api/field-ensemble-5d', async (req, res) => {
    try {
      const body = req.body || {};
      const question =
        typeof body.question === 'string' && body.question.trim()
          ? body.question.trim().slice(0, 600)
          : 'Fais-moi un résumé pratique complet sur les 5 prochains jours (pluie, bruine, neige, chaleur >30°C, soleil, UV, vent et orages).';
      const lat = Number(body.lat);
      const lon = Number(body.lon);
      const locationName =
        typeof body.locationName === 'string' && body.locationName.trim()
          ? body.locationName.trim().slice(0, 120)
          : 'Position analysée';
      const providedAltitude =
        typeof body.altitude === 'number' && Number.isFinite(body.altitude)
          ? body.altitude
          : undefined;
      const skipAutoDetect = Boolean(body.skipAutoDetect);

      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        Math.abs(lat) > 90 ||
        Math.abs(lon) > 180
      ) {
        res.status(400).json({
          success: false,
          error: 'Coordonnées géographiques valides requises.',
        });
        return;
      }

      const resolvedLocation = await resolveTargetLocationFromQuestion({
        question,
        fallbackLat: lat,
        fallbackLon: lon,
        fallbackName: locationName,
        fallbackAltitude: providedAltitude,
        skipAutoDetect,
      });

      const evidence = await collectEnsemble5dEvidence(
        resolvedLocation.lat,
        resolvedLocation.lon,
        resolvedLocation.name,
        resolvedLocation.altitude
      );

      const r5Key = `${coordCacheKey(resolvedLocation.lat, resolvedLocation.lon)}|${normalizePlaceKey(question).slice(0, 140)}`;
      const cachedR5 = response5dCache.get(r5Key);
      if (cachedR5 && Date.now() - cachedR5.ts < RESPONSE_CACHE_MS) {
        res.json({
          success: true,
          analysis: cachedR5.analysis,
          evidence,
          resolvedLocation,
          usedFallback: cachedR5.usedFallback,
          cached: true,
        });
        return;
      }

      const ai = getGeminiServerClient();
      if (!ai) {
        res.json({
          success: true,
          analysis: buildFallback5dAnalysis(evidence),
          evidence,
          resolvedLocation,
          usedFallback: true,
        });
        return;
      }

      const systemInstruction = `Tu es l'assistant météo d'Instant Météo, chaleureux, clair et accessible à tous (pas besoin d'être météorologue pour te comprendre !).
Tu résumes les 5 prochains jours en comparant plusieurs sources météo (${evidence.modelsUsed.join(', ')}).
Règles de style :
- Parle simplement et naturellement pour aider à organiser la semaine (balades, vêtements, trajet, linge, pique-nique).
- Évite le jargon technique ("CAPE", "inter-modèles", "médiane", "synoptique"). Dis plutôt "les prévisions sont bien d'accord", "il y a une hésitation", "environ 3 chances sur 4", "autour de 12 °C".
- Donne quand même les repères chiffrés utiles : pluie, bruine, neige, gel, verglas, chaleur >25/30 °C, heures de soleil, UV, rafales et orages.
- Appuie-toi STRICTEMENT sur les chiffres réels fournis. Sois concis : chaque rubrique tient en 1 à 2 phrases faciles à lire.`;

      const daysTable = evidence.days
        .map(
          (d) =>
            `${d.dayLabel} (${d.dominantLabel}, accord ${d.agreementPct}% - ${d.reliabilityLabel}, plein air ${d.outdoorScore}/100) : ` +
            `Tmin fiable ${fmtBand(d.tMinRange.p25, d.tMinRange.p75, '°')} (méd ${d.tMinMed}°), Tmax fiable ${fmtBand(d.tMaxRange.p25, d.tMaxRange.p75, '°')} (méd ${d.tMaxMed}°) | ` +
            `Pluie ${d.rainProbModelsPct}% (tranche fiable ${fmtBand(d.rainRange.p25, d.rainRange.p75, ' mm')}, méd ${d.rainMedMm} mm, bruine ${d.drizzleRiskPct}%) | ` +
            `Neige ${d.snowProbPct}% (~${d.snowMedCm} cm, max ${d.snowMaxCm}), Gel ${d.frostProbPct}%, Verglas ${d.freezingRainRisk ? 'OUI' : 'non'} | ` +
            `>=25° ${d.warm25ProbPct}%, >=30° ${d.hot30ProbPct}% | ` +
            `Soleil ${d.sunshineHoursMed}h, nuages ${d.cloudMeanPct}%, UV ${d.uvMax} | ` +
            `Rafales fiables ${fmtBand(d.gustRange.p25, d.gustRange.p75, ' km/h')} (extrême ${d.gustMaxHighKmh}), Orage ${d.stormProbPct}%`
        )
        .join('\n');

      const prompt = `Lieu : ${evidence.locationName} (altitude ${evidence.altitudeM} m)
Question : "${question}"

RÉSUMÉ 5 JOURS (${evidence.modelsUsed.length} sources météo comparées, accord moyen ${evidence.periodHighlights.overallAgreementPct}% - ${evidence.periodHighlights.reliabilityLabel}) :
- Températures fiables (cœur des modèles) : point bas ${fmtBand(evidence.periodHighlights.tMinLowRange.p25, evidence.periodHighlights.tMinLowRange.p75, '°C')} (${evidence.periodHighlights.coldestDayLabel}) à pic ${fmtBand(evidence.periodHighlights.tMaxPeakRange.p25, evidence.periodHighlights.tMaxPeakRange.p75, '°C')} (${evidence.periodHighlights.hottestDayLabel})
- Pluie totale fiable (5j) : ${fmtBand(evidence.periodHighlights.totalRainRange.p25, evidence.periodHighlights.totalRainRange.p75, ' mm')} (médiane ${evidence.periodHighlights.totalRainMedMm} mm, jour le plus humide : ${evidence.periodHighlights.wettestDayLabel})
- Neige max : ${evidence.periodHighlights.totalSnowMaxCm} cm (risque max ${evidence.periodHighlights.maxSnowRiskPct}%)
- Chaleur : >25°C ${evidence.periodHighlights.maxWarm25ProbPct}%, >30°C ${evidence.periodHighlights.maxHot30ProbPct}%
- Gel max : ${evidence.periodHighlights.maxFrostProbPct}% | Orage max : ${evidence.periodHighlights.maxStormProbPct}% | Rafales fiables max : ${fmtBand(evidence.periodHighlights.gustPeakRange.p25, evidence.periodHighlights.gustPeakRange.p75, ' km/h')} (extrême ${evidence.periodHighlights.gustPeakRange.max} km/h)
- Jour le plus ensoleillé : ${evidence.periodHighlights.sunniestDayLabel}
- Cite prioritairement les tranches fiables plutôt que les valeurs extrêmes isolées.

JOUR PAR JOUR :
${daysTable}`;

      let analysis: any = null;
      let usedFallback = false;
      if (Date.now() >= geminiCooldownUntil) {
        try {
          const interaction = await withTimeout(
            ai.interactions.create({
              model: FIELD_AI_MODEL,
              input: prompt,
              system_instruction: systemInstruction,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: ENSEMBLE_5D_SCHEMA,
              },
              store: false,
            }),
            GEMINI_TIMEOUT_MS,
            'Gemini 5d'
          );
          const rawText = interaction.output_text?.trim();
          if (rawText) {
            analysis = parseJsonLoose(rawText);
          }
        } catch (aiErr: any) {
          if (isRateLimitError(aiErr)) {
            geminiCooldownUntil = Date.now() + GEMINI_COOLDOWN_MS;
          }
          // Instant deterministic fallback below built directly from live 13-model data
        }
      }

      if (!analysis) {
        analysis = buildFallback5dAnalysis(evidence);
        usedFallback = true;
      } else {
        setBoundedMap(response5dCache, r5Key, { ts: Date.now(), analysis, usedFallback });
      }

      res.json({
        success: true,
        analysis,
        evidence,
        resolvedLocation,
        usedFallback,
      });
    } catch (err: any) {
      const msg =
        err?.message || 'Erreur lors de la modélisation multi-modèles 5 jours. Veuillez réessayer.';
      console.error('[FieldEnsemble5d] error:', msg);
      res.status(502).json({
        success: false,
        error: msg,
      });
    }
  });
}
