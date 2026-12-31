import type { Express } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  classifyPrecipitationPhase,
  computeWetBulbTemp,
} from '../utils/precipitationPhase';

const FIELD_AI_MODEL = 'gemini-3.5-flash-lite';

let cachedRainViewer: { fetchedAt: number; data: any } | null = null;
const RAINVIEWER_CACHE_MS = 90_000;

async function fetchRainViewerCached(): Promise<any | null> {
  if (cachedRainViewer && Date.now() - cachedRainViewer.fetchedAt < RAINVIEWER_CACHE_MS) {
    return cachedRainViewer.data;
  }
  try {
    const r = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
      signal: AbortSignal.timeout(3500),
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

function getGeminiServerClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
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
    dominantPhase24h: string;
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
  const localUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation,rain,snowfall,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,precipitation,rain,snowfall,precipitation_probability,weather_code,freezing_level_height,cape,lifted_index,cloud_cover,cloud_cover_low,wind_speed_10m,wind_gusts_10m,wind_direction_10m,relative_humidity_2m,dew_point_2m` +
    `&forecast_days=2&timezone=auto`;

  // Fire local forecast, 360° 300 km ring scan, and RainViewer ALL in parallel for maximum speed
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

  const [localRes, ringDataRaw, rvData] = await Promise.all([
    fetch(localUrl, { signal: AbortSignal.timeout(8000) }),
    fetch(ringUrl, { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetchRainViewerCached(),
  ]);

  if (!localRes.ok) {
    throw new Error(`Impossible de joindre les données météo en direct (HTTP ${localRes.status})`);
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
  const phaseCounts: Record<string, number> = {};

  for (let i = startIdx; i < endIdx; i++) {
    const tC = Number(hourly.temperature_2m?.[i] ?? curTemp);
    const hum = Number(hourly.relative_humidity_2m?.[i] ?? curHumidity);
    const dC = Number(hourly.dew_point_2m?.[i] ?? tC - 3);
    const cLow = Number(hourly.cloud_cover_low?.[i] ?? curCloudLow);
    const pMm = Number(hourly.precipitation?.[i] ?? hourly.rain?.[i] ?? 0);
    const sCm = Number(hourly.snowfall?.[i] ?? 0);
    const wmo = Number(hourly.weather_code?.[i] ?? 0);
    const gst = Number(hourly.wind_gusts_10m?.[i] ?? 0);
    const cp = Number(hourly.cape?.[i] ?? 0);
    const fl =
      typeof hourly.freezing_level_height?.[i] === 'number'
        ? hourly.freezing_level_height[i]
        : undefined;

    if (tC < minTemp24hC) minTemp24hC = tC;
    if (tC > maxTemp24hC) maxTemp24hC = tC;
    if (gst > maxGust24hKmh) maxGust24hKmh = gst;
    if (cp > maxCape24h) maxCape24h = cp;
    if (wmo >= 95 || cp >= 700) stormHoursCount++;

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

    const isWetHour = pMm >= 0.05 || ph.estimatedSnowCm >= 0.05 || (wmo >= 51 && wmo <= 67);
    if (isWetHour) {
      precipHoursCount++;
      phaseCounts[ph.label] = (phaseCounts[ph.label] || 0) + 1;
      if (ph.id === 'VERGLAS') hasVerglasRisk = true;
      if (ph.id === 'NEIGE' || ph.id === 'PLUIE_NEIGE') hasSnowRisk = true;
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
  }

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

  return {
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
      radarDbz: curPhase.radarDbz,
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
      precipDurationLabel:
        precipHoursCount > 0 ? formatDurationMinutes(precipHoursCount * 60) : '0 min (sec)',
      totalRainMm24h: Number(totalRainMm24h.toFixed(1)),
      totalSnowCm24h: Number(totalSnowCm24h.toFixed(1)),
      nextOnsetTime: nextOnsetIdx !== null ? extractHourLabel(times[startIdx + nextOnsetIdx]) : null,
      nextOnsetMinutesAway: nextOnsetIdx !== null ? nextOnsetIdx * 60 : null,
      endTimeIfRaining,
      maxGust24hKmh: Math.round(maxGust24hKmh),
      maxCape24h: Math.round(maxCape24h),
      stormHoursCount,
      minTemp24hC: Number(minTemp24hC.toFixed(1)),
      maxTemp24hC: Number(maxTemp24hC.toFixed(1)),
      hasVerglasRisk,
      hasSnowRisk,
      hasGresilRisk,
      dominantPhase24h,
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
  };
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
  { id: 'ecmwf_ifs025', label: 'ECMWF (IFS 0.25°)' },
  { id: 'icon_seamless', label: 'DWD (ICON)' },
  { id: 'gfs_seamless', label: 'NOAA (GFS)' },
];

interface EnsembleDaySummary {
  date: string;
  dayLabel: string;
  modelsCount: number;
  tMinMed: number;
  tMinMin: number;
  tMinMax: number;
  tMaxMed: number;
  tMaxMin: number;
  tMaxMax: number;
  rainMedMm: number;
  rainMinMm: number;
  rainMaxMm: number;
  rainProbModelsPct: number;
  rain5mmProbPct: number;
  drizzleRiskPct: number;
  snowProbPct: number;
  snowMedCm: number;
  snowMaxCm: number;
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
  cloudMeanPct: number;
  sunnyDayProbPct: number;
  greyDayProbPct: number;
  uvMax: number;
  gustMaxMedKmh: number;
  gustMaxMinKmh: number;
  gustMaxHighKmh: number;
  gust50ProbPct: number;
  gust70ProbPct: number;
  stormProbPct: number;
  capeMaxMed: number;
  outdoorScore: number;
  agreementPct: number;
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
    maxTempPeakC: number;
    minTempLowC: number;
    anyRainRiskPct: number;
    totalRainMedMm: number;
    maxSnowRiskPct: number;
    totalSnowMaxCm: number;
    maxHot30ProbPct: number;
    maxWarm25ProbPct: number;
    maxFrostProbPct: number;
    maxStormProbPct: number;
    maxGustPeakKmh: number;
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
  const fetchModel = async (spec: ModelSourceSpec) => {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,snowfall_sum,precipitation_hours,sunshine_duration,uv_index_max,wind_gusts_10m_max,cloud_cover_mean,weather_code` +
      `&hourly=cape,relative_humidity_2m,precipitation,temperature_2m` +
      `&forecast_days=5&timezone=auto&models=${spec.id}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`${spec.id} HTTP ${res.status}`);
    const data: any = await res.json();
    if (!data?.daily?.time?.length) throw new Error(`${spec.id} empty`);
    // Ensure model actually covers coordinates (non-null temp max on day 0)
    if (data.daily.temperature_2m_max?.[0] === null || data.daily.temperature_2m_max?.[0] === undefined) {
      throw new Error(`${spec.id} no coverage`);
    }
    return { spec, data };
  };

  const settled = await Promise.allSettled(ENSEMBLE_MODELS.map(fetchModel));
  const okModels: Array<{ spec: ModelSourceSpec; data: any }> = [];
  for (const s of settled) {
    if (s.status === 'fulfilled') okModels.push(s.value);
  }

  if (okModels.length === 0) {
    throw new Error('Aucun modèle météo multi-sources n’a répondu pour cette position.');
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

    const tMinMed = median(tMins);
    const tMaxMed = median(tMaxs);
    const rainMedMm = median(rains);
    const snowMedCm = median(snows);
    const sunMed = median(suns);
    const cloudMeanPct = Math.round(median(clouds));
    const gustMed = Math.round(median(gusts));
    const capeMaxMed = Math.round(median(capes));
    const uvMax = uvs.length > 0 ? Number(Math.max(...uvs).toFixed(1)) : 0;

    // Inter-model agreement score (based on Tmax spread & rain spread)
    const tMaxSpread = tMaxs.length > 1 ? Math.max(...tMaxs) - Math.min(...tMaxs) : 0;
    const rainSpread = rains.length > 1 ? Math.max(...rains) - Math.min(...rains) : 0;
    const agreementPct = Math.round(
      Math.max(35, Math.min(98, 96 - tMaxSpread * 6 - Math.min(rainSpread, 15) * 1.5))
    );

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
      tMinMin: tMins.length ? Number(Math.min(...tMins).toFixed(1)) : tMinMed,
      tMinMax: tMins.length ? Number(Math.max(...tMins).toFixed(1)) : tMinMed,
      tMaxMed,
      tMaxMin: tMaxs.length ? Number(Math.min(...tMaxs).toFixed(1)) : tMaxMed,
      tMaxMax: tMaxs.length ? Number(Math.max(...tMaxs).toFixed(1)) : tMaxMed,
      rainMedMm,
      rainMinMm: rains.length ? Number(Math.min(...rains).toFixed(1)) : rainMedMm,
      rainMaxMm: rains.length ? Number(Math.max(...rains).toFixed(1)) : rainMedMm,
      rainProbModelsPct,
      rain5mmProbPct: pctOf(rains.map((v) => v >= 5)),
      drizzleRiskPct: pctOf(drizzleFlags),
      snowProbPct: pctOf(snowFlags),
      snowMedCm,
      snowMaxCm: snows.length ? Number(Math.max(...snows).toFixed(1)) : snowMedCm,
      frostProbPct: pctOf(tMins.map((v) => v <= 0)),
      hardFrostProbPct: pctOf(tMins.map((v) => v <= -5)),
      freezingRainRisk,
      warm20ProbPct: pctOf(tMaxs.map((v) => v >= 20)),
      warm25ProbPct: pctOf(tMaxs.map((v) => v >= 25)),
      hot30ProbPct: pctOf(tMaxs.map((v) => v >= 30)),
      veryHot35ProbPct: pctOf(tMaxs.map((v) => v >= 35)),
      sunshineHoursMed: sunMed,
      sunshineHoursMin: suns.length ? Number(Math.min(...suns).toFixed(1)) : sunMed,
      sunshineHoursMax: suns.length ? Number(Math.max(...suns).toFixed(1)) : sunMed,
      cloudMeanPct,
      sunnyDayProbPct,
      greyDayProbPct: pctOf(clouds.map((c) => c >= 75)),
      uvMax,
      gustMaxMedKmh: gustMed,
      gustMaxMinKmh: gusts.length ? Math.round(Math.min(...gusts)) : gustMed,
      gustMaxHighKmh: gusts.length ? Math.round(Math.max(...gusts)) : gustMed,
      gust50ProbPct: pctOf(gusts.map((v) => v >= 50)),
      gust70ProbPct: gust70ProbPct,
      stormProbPct,
      capeMaxMed,
      outdoorScore,
      agreementPct,
      dominantLabel,
    };
  });

  const sunniest = [...days].sort((a, b) => b.sunshineHoursMed - a.sunshineHoursMed)[0];
  const wettest = [...days].sort((a, b) => b.rainMedMm - a.rainMedMm)[0];
  const hottest = [...days].sort((a, b) => b.tMaxMed - a.tMaxMed)[0];
  const coldest = [...days].sort((a, b) => a.tMinMed - b.tMinMed)[0];

  return {
    locationName,
    lat: Number(lat.toFixed(4)),
    lon: Number(lon.toFixed(4)),
    altitudeM,
    generatedAt: new Date().toISOString(),
    modelsUsed: okModels.map((m) => m.spec.label),
    days,
    periodHighlights: {
      overallAgreementPct: Math.round(
        days.reduce((acc, d) => acc + d.agreementPct, 0) / Math.max(1, days.length)
      ),
      maxTempPeakC: Number(Math.max(...days.map((d) => d.tMaxMax)).toFixed(1)),
      minTempLowC: Number(Math.min(...days.map((d) => d.tMinMin)).toFixed(1)),
      anyRainRiskPct: Math.max(...days.map((d) => d.rainProbModelsPct)),
      totalRainMedMm: Number(days.reduce((acc, d) => acc + d.rainMedMm, 0).toFixed(1)),
      maxSnowRiskPct: Math.max(...days.map((d) => d.snowProbPct)),
      totalSnowMaxCm: Number(days.reduce((acc, d) => acc + d.snowMaxCm, 0).toFixed(1)),
      maxHot30ProbPct: Math.max(...days.map((d) => d.hot30ProbPct)),
      maxWarm25ProbPct: Math.max(...days.map((d) => d.warm25ProbPct)),
      maxFrostProbPct: Math.max(...days.map((d) => d.frostProbPct)),
      maxStormProbPct: Math.max(...days.map((d) => d.stormProbPct)),
      maxGustPeakKmh: Math.max(...days.map((d) => d.gustMaxHighKmh)),
      sunniestDayLabel: sunniest?.dayLabel ?? '—',
      wettestDayLabel: wettest?.dayLabel ?? '—',
      hottestDayLabel: hottest?.dayLabel ?? '—',
      coldestDayLabel: coldest?.dayLabel ?? '—',
    },
  };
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
    const interaction = await ai.interactions.create({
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
    });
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
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      candidate
    )}&count=6&language=fr&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    const data: any = await res.json();
    const results: any[] = Array.isArray(data?.results) ? data.results : [];
    if (results.length === 0) return null;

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

    return {
      name: String(best.name),
      label: [best.name, best.admin1, best.country].filter(Boolean).join(', '),
      lat: Number(best.latitude),
      lon: Number(best.longitude),
      altitude: typeof best.elevation === 'number' ? Math.round(best.elevation) : undefined,
    };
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

  // Only call Gemini if no preposition-based place matched AND the question looks like it might name a place standalone
  const trimmedQ = params.question.trim();
  const hasMidSentenceCapital = /\s[A-ZÀ-ÖØ-Ý][a-zà-öø-ÿ]{2,}/.test(trimmedQ);
  const isVeryShortStandalone = trimmedQ.split(/\s+/).length <= 4 && /^[A-ZÀ-ÖØ-Ýa-zà-öø-ÿ]/.test(trimmedQ);
  if (!hasMidSentenceCapital && !isVeryShortStandalone) {
    return base;
  }

  const geminiCandidate = await extractPlaceWithGemini(trimmedQ);
  if (geminiCandidate) {
    const hit = await tryCandidates([geminiCandidate]);
    if (hit) return hit;
  }

  return base;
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

      const evidence = await collectLiveEvidence300km(
        resolvedLocation.lat,
        resolvedLocation.lon,
        resolvedLocation.name,
        resolvedLocation.altitude
      );

      const ai = getGeminiServerClient();
      if (!ai) {
        res.status(503).json({
          success: false,
          error: 'Le service d’analyse IA n’est pas encore configuré sur le serveur.',
          evidence,
          resolvedLocation,
        });
        return;
      }

      const systemInstruction = `Tu es l'assistant météo de terrain d'Instant Météo, chaleureux, clair et fiable, qui parle à des gens normaux (randonneurs, promeneurs, voyageurs) qui ne sont pas forcément météorologues.
Règles de ton et de clarté :
- Écris en français naturel, vivant et rassurant (ou clair et direct s'il faut faire attention), avec des phrases courtes.
- ÉVITE le jargon brut (ne balance pas "Tw", "T−Td", "dBZ", "CAPE J/kg", "flux directeur", "tangentielles", "isotherme 0°C" sans l'expliquer simplement). Préfère : "limite du gel vers 1 400 m", "air très humide", "averses qui passent à côté", "pluie fine", "risque d'orage".
- Appuie-toi STRICTEMENT sur les mesures réelles fournies (n'invente aucun chiffre).
- Si l'utilisateur parle d'une autre ville, parle uniquement de cette ville.
- Pour la pluie ou la bruine, dis simplement si une bruine fine risque de passer inaperçue sur le radar.
- Pour un doute pluie / pluie-neige, tranche clairement en expliquant ce que ça donne concrètement au sol et en altitude.
- Dans un rayon de 300 km, résume ce qui vient vers l'utilisateur (distance + délai estimé), ce qui passe à côté et ce qui s'éloigne.
- Termine par un conseil très concret pour la sortie (vêtements, horaire, prudence).
- Sois concis : pas de pavés, chaque rubrique doit se lire en 3 secondes.`;

      const fmtCell = (c: RadarRingCell) =>
        `${c.distanceKm} km ${c.bearingCompass} (${c.phaseLabel}, ${c.rainMmH} mm/h, T° ${c.tempC}°C${
          c.etaMinutes !== null ? `, arrivée ~${formatDurationMinutes(c.etaMinutes)}` : ''
        })`;

      const prompt = `Lieu : ${evidence.locationName} (altitude ${evidence.altitudeM} m)
${forecastClaim ? `Affiché à l'écran : ${forecastClaim}\n` : ''}Question : "${question}"

DONNÉES EN DIRECT (rayon 300 km) :
- Température ${evidence.current.tempC}°C (ressenti ${evidence.current.feelsLikeC}°C), humidité ${evidence.current.humidityPct}%, écart rosée ${evidence.drizzleAnalysis.dewPointSpreadC}°C, air humide (Tw) ${evidence.current.wetBulbC}°C
- Altitude du gel : ${evidence.current.freezingLevelM !== null ? `${evidence.current.freezingLevelM} m` : 'inconnue'} (lieu à ${evidence.altitudeM} m)
- Temps actuel : ${evidence.current.weatherLabel}, pluie ${evidence.current.rainMmH} mm/h, neige ~${evidence.current.snowCmH} cm/h, nature : ${evidence.current.phaseLabel}
- Bruine / pluie fine : ${evidence.drizzleAnalysis.statusLabel} (radar aveugle possible : ${evidence.drizzleAnalysis.radarBlindspotWarning ? 'OUI' : 'non'}, ${evidence.drizzleAnalysis.lightPrecipHours24h}h fines/24h)
- Nuages : total ${evidence.current.cloudCoverPct}% (bas ${evidence.current.cloudLowPct}%, moyens ${evidence.current.cloudMidPct}%, hauts ${evidence.current.cloudHighPct}%)
- Vent : ${evidence.current.windSpeedKmh} km/h (rafales ${evidence.current.windGustKmh} km/h) venant du ${evidence.current.windDirCompass}, déplacement des nuages ~${evidence.current.steeringSpeedKmh} km/h
- Orages possibles : ${evidence.forecastSummary24h.stormHoursCount > 0 ? `${evidence.forecastSummary24h.stormHoursCount}h orageuses sur 24h` : evidence.current.capeJkg >= 400 ? 'instabilité modérée' : 'faible risque'}
- 24 prochaines heures : durée humide ${evidence.forecastSummary24h.precipDurationLabel}, cumul ${evidence.forecastSummary24h.totalRainMm24h} mm / neige ~${evidence.forecastSummary24h.totalSnowCm24h} cm, principal type : ${evidence.forecastSummary24h.dominantPhase24h}, verglas : ${evidence.forecastSummary24h.hasVerglasRisk ? 'OUI' : 'non'}, neige : ${evidence.forecastSummary24h.hasSnowRisk ? 'OUI' : 'non'}, prochaine salve : ${evidence.forecastSummary24h.nextOnsetTime ? `vers ${evidence.forecastSummary24h.nextOnsetTime}` : 'aucune'}, fin si pluie en cours : ${evidence.forecastSummary24h.endTimeIfRaining ?? '—'}
- Autour (300 km) :
  * Vient vers vous (${evidence.approachingEchoes.length}) : ${evidence.approachingEchoes.length > 0 ? evidence.approachingEchoes.map(fmtCell).join(' ; ') : 'rien en approche directe'}
  * Passe à côté (${evidence.tangentialEchoes.length}) : ${evidence.tangentialEchoes.length > 0 ? evidence.tangentialEchoes.map(fmtCell).join(' ; ') : 'rien'}
  * S'éloigne (${evidence.recedingEchoes.length}) : ${evidence.recedingEchoes.length > 0 ? evidence.recedingEchoes.map(fmtCell).join(' ; ') : 'rien'}
- Captures radar/satellite : ${evidence.rainviewer.radarTimeIso ? 'radar actif' : 'radar indispo'}, ${evidence.rainviewer.satelliteTimeIso ? 'satellite actif' : 'satellite indispo'}`;

      const interaction = await ai.interactions.create({
        model: FIELD_AI_MODEL,
        input: prompt,
        system_instruction: systemInstruction,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: VERIFICATION_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          success: false,
          error: 'Réponse vide reçue du service IA. Veuillez réessayer.',
          evidence,
          resolvedLocation,
        });
        return;
      }

      const analysis = parseJsonLoose(rawText);
      res.json({
        success: true,
        analysis,
        evidence,
        resolvedLocation,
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

      const ai = getGeminiServerClient();
      if (!ai) {
        res.status(503).json({
          success: false,
          error: 'Le service d’analyse IA n’est pas encore configuré sur le serveur.',
          evidence,
          resolvedLocation,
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
            `${d.dayLabel} (${d.dominantLabel}, accord ${d.agreementPct}%, plein air ${d.outdoorScore}/100) : ` +
            `Tmin ${d.tMinMed}° (${d.tMinMin}–${d.tMinMax}), Tmax ${d.tMaxMed}° (${d.tMaxMin}–${d.tMaxMax}) | ` +
            `Pluie ${d.rainProbModelsPct}% (~${d.rainMedMm} mm, max ${d.rainMaxMm}, bruine ${d.drizzleRiskPct}%) | ` +
            `Neige ${d.snowProbPct}% (~${d.snowMedCm} cm, max ${d.snowMaxCm}), Gel ${d.frostProbPct}%, Verglas ${d.freezingRainRisk ? 'OUI' : 'non'} | ` +
            `>=25° ${d.warm25ProbPct}%, >=30° ${d.hot30ProbPct}% | ` +
            `Soleil ${d.sunshineHoursMed}h, nuages ${d.cloudMeanPct}%, UV ${d.uvMax} | ` +
            `Rafales ${d.gustMaxMedKmh} km/h (max ${d.gustMaxHighKmh}), Orage ${d.stormProbPct}%`
        )
        .join('\n');

      const prompt = `Lieu : ${evidence.locationName} (altitude ${evidence.altitudeM} m)
Question : "${question}"

RÉSUMÉ 5 JOURS (${evidence.modelsUsed.length} sources météo comparées, accord moyen ${evidence.periodHighlights.overallAgreementPct}%) :
- Températures : de ${evidence.periodHighlights.minTempLowC}°C (${evidence.periodHighlights.coldestDayLabel}) à ${evidence.periodHighlights.maxTempPeakC}°C (${evidence.periodHighlights.hottestDayLabel})
- Pluie : ~${evidence.periodHighlights.totalRainMedMm} mm au total (jour le plus humide : ${evidence.periodHighlights.wettestDayLabel})
- Neige max : ${evidence.periodHighlights.totalSnowMaxCm} cm (risque max ${evidence.periodHighlights.maxSnowRiskPct}%)
- Chaleur : >25°C ${evidence.periodHighlights.maxWarm25ProbPct}%, >30°C ${evidence.periodHighlights.maxHot30ProbPct}%
- Gel max : ${evidence.periodHighlights.maxFrostProbPct}% | Orage max : ${evidence.periodHighlights.maxStormProbPct}% | Rafale max : ${evidence.periodHighlights.maxGustPeakKmh} km/h
- Jour le plus ensoleillé : ${evidence.periodHighlights.sunniestDayLabel}

JOUR PAR JOUR :
${daysTable}`;

      const interaction = await ai.interactions.create({
        model: FIELD_AI_MODEL,
        input: prompt,
        system_instruction: systemInstruction,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ENSEMBLE_5D_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          success: false,
          error: 'Réponse vide reçue du service IA. Veuillez réessayer.',
          evidence,
          resolvedLocation,
        });
        return;
      }

      const analysis = parseJsonLoose(rawText);
      res.json({
        success: true,
        analysis,
        evidence,
        resolvedLocation,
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
