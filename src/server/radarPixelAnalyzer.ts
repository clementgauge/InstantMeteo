import zlib from 'zlib';

/**
 * Analyseur réel de tuiles PNG Doppler RainViewer (sans dépendance native).
 * Décode directement les pixels des dernières images radar pour détecter :
 * - les vraies précipitations au-dessus du lieu (même non prévues sur la courbe 24h)
 * - l'intensité estimée (bruine/faible, modérée, forte, orage/grêle possible)
 * - les échos dans les couronnes 25 km / 60 km / 120 km
 * - la cellule pluvieuse la plus proche (distance + cap)
 * - l'évolution réelle sur les ~20 dernières minutes (approche / intensification / évacuation / sec)
 */

export type RadarIntensityLevel = 'none' | 'light' | 'moderate' | 'heavy' | 'severe';
export type RadarTrend = 'approaching' | 'intensifying' | 'steady' | 'clearing' | 'dry';

export interface RadarZoneMetric {
  wetRatioPct: number;
  wetPixels: number;
  totalPixels: number;
  maxDbzEstimate: number;
  intensityLevel: RadarIntensityLevel;
  intensityLabel: string;
}

export interface RadarNearestWetCell {
  distanceKm: number;
  bearingDeg: number;
  bearingCompass: string;
  dbzEstimate: number;
  intensityLevel: RadarIntensityLevel;
  intensityLabel: string;
}

export interface LiveRadarPixelAnalysis {
  available: boolean;
  frameCountUsed: number;
  latestTimeIso: string | null;
  tileUrl: string | null;
  zoom: number;
  kmPerPixel: number;
  overStation: RadarZoneMetric;
  nearby25km: RadarZoneMetric;
  ring60km: RadarZoneMetric;
  ring120km: RadarZoneMetric;
  nearestWetCell: RadarNearestWetCell | null;
  previousWetRatio25km: number | null;
  previousOverStationWetPct: number | null;
  trend: RadarTrend;
  trendLabel: string;
  radarHasRainNow: boolean;
  radarHasNearbyRain: boolean;
  summaryText: string;
}

interface DecodedPng {
  width: number;
  height: number;
  rgba: Uint8Array;
}

const tileDecodeCache = new Map<string, { ts: number; png: DecodedPng | null }>();
const TILE_CACHE_TTL_MS = 10 * 60 * 1000;
const TILE_SIZE = 256;

function setBoundedTileCache(key: string, png: DecodedPng | null): void {
  if (tileDecodeCache.size >= 120) {
    const oldest = tileDecodeCache.keys().next().value;
    if (oldest !== undefined) tileDecodeCache.delete(oldest);
  }
  tileDecodeCache.set(key, { ts: Date.now(), png });
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngToRgba(buffer: Buffer): DecodedPng | null {
  try {
    if (buffer.length < 33) return null;
    // PNG magic signature
    if (
      buffer[0] !== 0x89 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x4e ||
      buffer[3] !== 0x47
    ) {
      return null;
    }

    let offset = 8;
    let width = 0;
    let height = 0;
    let bitDepth = 8;
    let colorType = 6;
    let palette: Uint8Array | null = null;
    let trns: Uint8Array | null = null;
    const idatChunks: Buffer[] = [];

    while (offset + 8 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const type = buffer.toString('ascii', offset + 4, offset + 8);
      const dataStart = offset + 8;
      const dataEnd = dataStart + length;
      if (dataEnd + 4 > buffer.length) break;

      if (type === 'IHDR') {
        width = buffer.readUInt32BE(dataStart);
        height = buffer.readUInt32BE(dataStart + 4);
        bitDepth = buffer[dataStart + 8];
        colorType = buffer[dataStart + 9];
        const interlace = buffer[dataStart + 12];
        if (bitDepth !== 8 || interlace !== 0 || width <= 0 || height <= 0 || width > 1024 || height > 1024) {
          return null;
        }
      } else if (type === 'PLTE') {
        palette = new Uint8Array(buffer.subarray(dataStart, dataEnd));
      } else if (type === 'tRNS') {
        trns = new Uint8Array(buffer.subarray(dataStart, dataEnd));
      } else if (type === 'IDAT') {
        idatChunks.push(buffer.subarray(dataStart, dataEnd));
      } else if (type === 'IEND') {
        break;
      }
      offset = dataEnd + 4;
    }

    if (width === 0 || height === 0 || idatChunks.length === 0) return null;

    const bytesPerPixel =
      colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 0 || colorType === 3 ? 1 : 0;
    if (bytesPerPixel === 0) return null;

    const compressed = Buffer.concat(idatChunks);
    const inflated = zlib.inflateSync(compressed);
    const stride = width * bytesPerPixel;
    if (inflated.length < height * (stride + 1)) return null;

    const raw = new Uint8Array(height * stride);
    for (let y = 0; y < height; y++) {
      const filterType = inflated[y * (stride + 1)];
      const srcRowStart = y * (stride + 1) + 1;
      const dstRowStart = y * stride;
      const prevRowStart = (y - 1) * stride;

      for (let x = 0; x < stride; x++) {
        const val = inflated[srcRowStart + x];
        const a = x >= bytesPerPixel ? raw[dstRowStart + x - bytesPerPixel] : 0;
        const b = y > 0 ? raw[prevRowStart + x] : 0;
        const c = y > 0 && x >= bytesPerPixel ? raw[prevRowStart + x - bytesPerPixel] : 0;

        let out = val;
        if (filterType === 1) out = (val + a) & 0xff;
        else if (filterType === 2) out = (val + b) & 0xff;
        else if (filterType === 3) out = (val + ((a + b) >> 1)) & 0xff;
        else if (filterType === 4) out = (val + paethPredictor(a, b, c)) & 0xff;
        raw[dstRowStart + x] = out;
      }
    }

    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const outIdx = i * 4;
      if (colorType === 6) {
        rgba[outIdx] = raw[i * 4];
        rgba[outIdx + 1] = raw[i * 4 + 1];
        rgba[outIdx + 2] = raw[i * 4 + 2];
        rgba[outIdx + 3] = raw[i * 4 + 3];
      } else if (colorType === 2) {
        rgba[outIdx] = raw[i * 3];
        rgba[outIdx + 1] = raw[i * 3 + 1];
        rgba[outIdx + 2] = raw[i * 3 + 2];
        rgba[outIdx + 3] = 255;
      } else if (colorType === 3 && palette) {
        const pIdx = raw[i];
        rgba[outIdx] = palette[pIdx * 3] ?? 0;
        rgba[outIdx + 1] = palette[pIdx * 3 + 1] ?? 0;
        rgba[outIdx + 2] = palette[pIdx * 3 + 2] ?? 0;
        rgba[outIdx + 3] = trns && pIdx < trns.length ? trns[pIdx] : 255;
      } else if (colorType === 4) {
        const g = raw[i * 2];
        rgba[outIdx] = g;
        rgba[outIdx + 1] = g;
        rgba[outIdx + 2] = g;
        rgba[outIdx + 3] = raw[i * 2 + 1];
      } else {
        const g = raw[i];
        rgba[outIdx] = g;
        rgba[outIdx + 1] = g;
        rgba[outIdx + 2] = g;
        rgba[outIdx + 3] = 255;
      }
    }

    return { width, height, rgba };
  } catch {
    return null;
  }
}

async function fetchAndDecodeTile(url: string): Promise<DecodedPng | null> {
  const cached = tileDecodeCache.get(url);
  if (cached && Date.now() - cached.ts < TILE_CACHE_TTL_MS) {
    return cached.png;
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2600) });
    if (!res.ok) {
      setBoundedTileCache(url, null);
      return null;
    }
    const arrayBuf = await res.arrayBuffer();
    const png = decodePngToRgba(Buffer.from(arrayBuf));
    setBoundedTileCache(url, png);
    return png;
  } catch {
    return null;
  }
}

/**
 * Convertit un pixel RainViewer schéma 2 (Universal Blue) en estimation de réflectivité (dBZ).
 * Palette typique scheme 2 :
 * - transparent / alpha < 35 => aucun écho
 * - bleu pâle / cyan => 15–28 dBZ (bruine / pluie faible)
 * - bleu vif / vert / jaune => 30–42 dBZ (pluie modérée)
 * - orange / rouge => 44–54 dBZ (pluie forte / averse)
 * - magenta / rose / blanc => 56–65+ dBZ (orage violent / grêle possible)
 */
function estimateDbzFromUniversalBluePixel(r: number, g: number, b: number, a: number): number {
  if (a < 35) return 0;
  // Ignore dark near-black borders/backgrounds if any
  if (r + g + b < 28) return 0;

  // Purple/magenta/pink extreme cores (hail / severe thunderstorm)
  if (r >= 150 && b >= 110 && g <= 130) return 58;
  // Pure white / bright lavender hail core
  if (r >= 225 && g >= 210 && b >= 225 && a >= 180) return 62;
  // Strong red convective core
  if (r >= 195 && g < 110 && b < 100) return 52;
  // Orange / amber heavy rain
  if (r >= 200 && g >= 110 && g < 195 && b < 90) return 45;
  // Yellow moderate-to-heavy rain
  if (r >= 195 && g >= 185 && b < 115) return 40;
  // Greenish / cyan-yellow transitions
  if (g >= 170 && r >= 90 && b < 150) return 34;
  // Bright blue / cyan (moderate rain)
  if (b >= 180 && g >= 145 && r < 140) return 29;
  // Deep / medium blue (light rain)
  if (b >= 135 && r < 155) {
    return a >= 120 ? 23 : 18;
  }
  // Lightest blue/slate echoes (drizzle / very light precip)
  if (b >= 90 && a >= 50) return 16;
  return a >= 90 ? 15 : 0;
}

function classifyDbz(dbz: number): { level: RadarIntensityLevel; label: string } {
  if (dbz >= 52) return { level: 'severe', label: 'Averse intense / grêle possible' };
  if (dbz >= 43) return { level: 'heavy', label: 'Pluie forte' };
  if (dbz >= 30) return { level: 'moderate', label: 'Pluie modérée' };
  if (dbz >= 15) return { level: 'light', label: 'Pluie faible / bruine' };
  return { level: 'none', label: 'Aucun écho' };
}

function degToCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function latLonToGlobalPixel(lat: number, lon: number, zoom: number): { gx: number; gy: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const gx = ((lon + 180) / 360) * scale;
  const gy = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale;
  return { gx, gy };
}

function emptyZone(): RadarZoneMetric {
  return {
    wetRatioPct: 0,
    wetPixels: 0,
    totalPixels: 0,
    maxDbzEstimate: 0,
    intensityLevel: 'none',
    intensityLabel: 'Aucun écho',
  };
}

function sampleRingMetrics(
  tile: DecodedPng,
  localPx: number,
  localPy: number,
  kmPerPx: number,
  minKm: number,
  maxKm: number
): RadarZoneMetric {
  const maxR = Math.ceil(maxKm / kmPerPx);
  const x0 = Math.max(0, Math.floor(localPx - maxR));
  const x1 = Math.min(tile.width - 1, Math.ceil(localPx + maxR));
  const y0 = Math.max(0, Math.floor(localPy - maxR));
  const y1 = Math.min(tile.height - 1, Math.ceil(localPy + maxR));

  let total = 0;
  let wet = 0;
  let maxDbz = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const distKm = Math.hypot(x - localPx, y - localPy) * kmPerPx;
      if (distKm < minKm || distKm > maxKm) continue;
      total++;
      const idx = (y * tile.width + x) * 4;
      const dbz = estimateDbzFromUniversalBluePixel(
        tile.rgba[idx],
        tile.rgba[idx + 1],
        tile.rgba[idx + 2],
        tile.rgba[idx + 3]
      );
      if (dbz >= 15) {
        wet++;
        if (dbz > maxDbz) maxDbz = dbz;
      }
    }
  }

  const cls = classifyDbz(maxDbz);
  return {
    wetRatioPct: total > 0 ? Number(((wet / total) * 100).toFixed(1)) : 0,
    wetPixels: wet,
    totalPixels: total,
    maxDbzEstimate: maxDbz,
    intensityLevel: cls.level,
    intensityLabel: cls.label,
  };
}

function findNearestWetPixel(
  tile: DecodedPng,
  localPx: number,
  localPy: number,
  kmPerPx: number,
  maxKm: number
): RadarNearestWetCell | null {
  const maxR = Math.ceil(maxKm / kmPerPx);
  const x0 = Math.max(0, Math.floor(localPx - maxR));
  const x1 = Math.min(tile.width - 1, Math.ceil(localPx + maxR));
  const y0 = Math.max(0, Math.floor(localPy - maxR));
  const y1 = Math.min(tile.height - 1, Math.ceil(localPy + maxR));

  let bestDistKm = Infinity;
  let bestDbz = 0;
  let bestDx = 0;
  let bestDy = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - localPx;
      const dy = y - localPy;
      const distKm = Math.hypot(dx, dy) * kmPerPx;
      if (distKm > maxKm || distKm >= bestDistKm) continue;
      const idx = (y * tile.width + x) * 4;
      const dbz = estimateDbzFromUniversalBluePixel(
        tile.rgba[idx],
        tile.rgba[idx + 1],
        tile.rgba[idx + 2],
        tile.rgba[idx + 3]
      );
      if (dbz >= 15) {
        bestDistKm = distKm;
        bestDbz = dbz;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  if (!Number.isFinite(bestDistKm)) return null;
  const bearingDeg = ((Math.atan2(bestDx, -bestDy) * 180) / Math.PI + 360) % 360;
  const cls = classifyDbz(bestDbz);
  return {
    distanceKm: Math.round(bestDistKm),
    bearingDeg: Math.round(bearingDeg),
    bearingCompass: degToCompass(bearingDeg),
    dbzEstimate: bestDbz,
    intensityLevel: cls.level,
    intensityLabel: cls.label,
  };
}

export async function analyzeLiveRadarPixels(
  rvData: any | null,
  lat: number,
  lon: number
): Promise<LiveRadarPixelAnalysis> {
  const zoom = 6;
  const { gx, gy } = latLonToGlobalPixel(lat, lon, zoom);
  const tileX = Math.floor(gx / TILE_SIZE);
  const tileY = Math.floor(gy / TILE_SIZE);
  const localPx = gx - tileX * TILE_SIZE;
  const localPy = gy - tileY * TILE_SIZE;
  const kmPerPx = (156.543 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);

  const emptyResult: LiveRadarPixelAnalysis = {
    available: false,
    frameCountUsed: 0,
    latestTimeIso: null,
    tileUrl: null,
    zoom,
    kmPerPixel: Number(kmPerPx.toFixed(2)),
    overStation: emptyZone(),
    nearby25km: emptyZone(),
    ring60km: emptyZone(),
    ring120km: emptyZone(),
    nearestWetCell: null,
    previousWetRatio25km: null,
    previousOverStationWetPct: null,
    trend: 'dry',
    trendLabel: 'Indisponible',
    radarHasRainNow: false,
    radarHasNearbyRain: false,
    summaryText: 'Tuile radar RainViewer indisponible pour cette analyse.',
  };

  if (!rvData?.host || !Array.isArray(rvData?.radar?.past) || rvData.radar.past.length === 0) {
    return emptyResult;
  }

  const pastFrames: Array<{ time: number; path: string }> = rvData.radar.past.filter(
    (f: any) => f && typeof f.path === 'string' && typeof f.time === 'number'
  );
  if (pastFrames.length === 0) return emptyResult;

  const latestFrame = pastFrames[pastFrames.length - 1];
  // Compare with frame ~20 minutes earlier (usually 2 frames back) to measure real drift/trend
  const prevFrame = pastFrames.length >= 3 ? pastFrames[pastFrames.length - 3] : pastFrames.length >= 2 ? pastFrames[0] : null;

  const buildUrl = (path: string) =>
    `${rvData.host}${path}/${TILE_SIZE}/${zoom}/${tileX}/${tileY}/2/1_1.png`;

  const latestUrl = buildUrl(latestFrame.path);
  const prevUrl = prevFrame ? buildUrl(prevFrame.path) : null;

  const [latestTile, prevTile] = await Promise.all([
    fetchAndDecodeTile(latestUrl),
    prevUrl ? fetchAndDecodeTile(prevUrl) : Promise.resolve(null),
  ]);

  if (!latestTile) {
    return {
      ...emptyResult,
      latestTimeIso: new Date(latestFrame.time * 1000).toISOString(),
      tileUrl: latestUrl,
    };
  }

  const overStation = sampleRingMetrics(latestTile, localPx, localPy, kmPerPx, 0, 12);
  const nearby25km = sampleRingMetrics(latestTile, localPx, localPy, kmPerPx, 0, 25);
  const ring60km = sampleRingMetrics(latestTile, localPx, localPy, kmPerPx, 0, 60);
  const ring120km = sampleRingMetrics(latestTile, localPx, localPy, kmPerPx, 0, 120);
  const nearestWetCell = findNearestWetPixel(latestTile, localPx, localPy, kmPerPx, 140);

  let previousWetRatio25km: number | null = null;
  let previousOverStationWetPct: number | null = null;
  let frameCountUsed = 1;

  if (prevTile) {
    frameCountUsed = 2;
    previousOverStationWetPct = sampleRingMetrics(prevTile, localPx, localPy, kmPerPx, 0, 12).wetRatioPct;
    previousWetRatio25km = sampleRingMetrics(prevTile, localPx, localPy, kmPerPx, 0, 25).wetRatioPct;
  }

  const radarHasRainNow = overStation.wetRatioPct >= 8 || (overStation.wetPixels >= 2 && overStation.maxDbzEstimate >= 22);
  const radarHasNearbyRain =
    nearby25km.wetRatioPct >= 6 || (nearby25km.wetPixels >= 3 && nearby25km.maxDbzEstimate >= 20);

  let trend: RadarTrend = 'dry';
  let trendLabel = 'Radar sec autour de vous';
  if (radarHasRainNow || radarHasNearbyRain || ring60km.wetRatioPct >= 5) {
    if (previousWetRatio25km !== null && previousOverStationWetPct !== null) {
      const delta25 = nearby25km.wetRatioPct - previousWetRatio25km;
      const delta0 = overStation.wetRatioPct - previousOverStationWetPct;
      if (delta0 >= 6 || (previousOverStationWetPct < 5 && overStation.wetRatioPct >= 10)) {
        trend = 'intensifying';
        trendLabel = 'Averses en nette arrivée / intensification sur le radar';
      } else if (delta25 >= 5) {
        trend = 'approaching';
        trendLabel = 'Échos de pluie en progression vers votre secteur';
      } else if (delta0 <= -8 || (delta25 <= -6 && nearby25km.wetRatioPct < 20)) {
        trend = 'clearing';
        trendLabel = 'Échos radar en évacuation / affaiblissement';
      } else {
        trend = 'steady';
        trendLabel = 'Précipitations présentes et stationnaires au radar';
      }
    } else {
      trend = 'steady';
      trendLabel = 'Précipitations actives détectées sur le radar';
    }
  } else if (nearestWetCell && nearestWetCell.distanceKm <= 120) {
    trend = 'approaching';
    trendLabel = `Échos isolés à ${nearestWetCell.distanceKm} km (${nearestWetCell.bearingCompass})`;
  }

  const latestTimeIso = new Date(latestFrame.time * 1000).toISOString();

  let summaryText = '';
  if (radarHasRainNow) {
    summaryText = `Le radar Doppler en direct détecte bien de la pluie au-dessus de votre secteur (${overStation.intensityLabel.toLowerCase()}, ${overStation.wetRatioPct}% de la zone immédiate touchée). ${trendLabel}.`;
  } else if (radarHasNearbyRain && nearestWetCell) {
    summaryText = `Des précipitations actives sont visibles juste à côté sur le radar (${nearestWetCell.intensityLabel.toLowerCase()} à ${nearestWetCell.distanceKm} km au ${nearestWetCell.bearingCompass}). ${trendLabel}.`;
  } else if (nearestWetCell && nearestWetCell.distanceKm <= 120) {
    summaryText = `Aucun écho juste au-dessus, mais une cellule (${nearestWetCell.intensityLabel.toLowerCase()}) apparaît à ${nearestWetCell.distanceKm} km au ${nearestWetCell.bearingCompass} sur le radar en direct.`;
  } else {
    summaryText = `Aucun écho de pluie significatif détecté dans un rayon de 120 km sur la dernière image radar (hors bruine très fine parfois invisible).`;
  }

  return {
    available: true,
    frameCountUsed,
    latestTimeIso,
    tileUrl: latestUrl,
    zoom,
    kmPerPixel: Number(kmPerPx.toFixed(2)),
    overStation,
    nearby25km,
    ring60km,
    ring120km,
    nearestWetCell,
    previousWetRatio25km,
    previousOverStationWetPct,
    trend,
    trendLabel,
    radarHasRainNow,
    radarHasNearbyRain,
    summaryText,
  };
}
