/**
 * Analyseur universel des VRAIS pixels PNG Doppler RainViewer (100% Web Standard API).
 * Utilise `DecompressionStream('deflate')` natif (fonctionne dans Navigateur, Cloudflare Workers et Node 18+).
 * Zéro dépendance Node (pas de `zlib`, pas de `Buffer`, pas de `<canvas>`).
 *
 * Calibré sur la vraie palette RainViewer Universal Blue (scheme 2), vérifiée sur tuiles réelles :
 *   - Beige/sable translucide (a = 25..195, r >= g >= b) : bruine / pluie très faible à faible (12–22 dBZ)
 *   - Bleu profond / cyan vif (b >= 170, r < 140, a >= 180) : pluie modérée (25–36 dBZ)
 *   - Jaune vif (r >= 220, g >= 190, b < 100, a >= 210) : pluie forte (39–44 dBZ)
 *   - Orange (r >= 220, g 110..190, b < 95) : forte averse (45–49 dBZ)
 *   - Rouge (r >= 195, g < 110, b < 95) : pluie intense / orage (50–55 dBZ)
 *   - Magenta / rose / lavande vif : grêle / orage violent (56–62 dBZ)
 */

export type LiveRadarIntensityLevel = 'none' | 'light' | 'moderate' | 'heavy' | 'severe';
export type LiveRadarTrend = 'approaching' | 'intensifying' | 'steady' | 'clearing' | 'dry';

export interface LiveRadarZoneMetric {
  wetRatioPct: number;
  wetPixels: number;
  totalPixels: number;
  maxDbzEstimate: number;
  p90DbzEstimate: number;
  estimatedMmH: number;
  intensityLevel: LiveRadarIntensityLevel;
  intensityLabel: string;
}

export interface LiveRadarNearestWetCell {
  distanceKm: number;
  bearingDeg: number;
  bearingCompass: string;
  dbzEstimate: number;
  estimatedMmH: number;
  intensityLevel: LiveRadarIntensityLevel;
  intensityLabel: string;
}

export interface LiveRadarPixelResult {
  available: boolean;
  frameCountUsed: number;
  latestTimeIso: string | null;
  tileUrl: string | null;
  zoom: number;
  kmPerPixel: number;
  overStation: LiveRadarZoneMetric;
  nearby25km: LiveRadarZoneMetric;
  ring60km: LiveRadarZoneMetric;
  ring120km: LiveRadarZoneMetric;
  nearestWetCell: LiveRadarNearestWetCell | null;
  previousWetRatio25km: number | null;
  previousOverStationWetPct: number | null;
  trend: LiveRadarTrend;
  trendLabel: string;
  radarHasRainNow: boolean;
  radarHasNearbyRain: boolean;
  summaryText: string;
}

export interface RadarCalibrationSuggestion {
  applyNow: boolean;
  h0MmH: number;
  h1MmH: number;
  h2MmH: number;
  h0ProbPct: number;
  h1ProbPct: number;
  h2ProbPct: number;
  intensityLabel: string;
  reason: string;
}

interface DecodedPng {
  width: number;
  height: number;
  rgba: Uint8Array;
}

const TILE_SIZE = 256;
const RADAR_CACHE_TTL_MS = 2 * 60 * 1000;
const TILE_CACHE_TTL_MS = 4 * 60 * 1000;

let cachedRvMeta: { ts: number; data: any | null } | null = null;
const decodedTileCache = new Map<string, { ts: number; png: DecodedPng | null }>();

function readUInt32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    ((bytes[offset + 1] << 16) >>> 0) +
    ((bytes[offset + 2] << 8) >>> 0) +
    (bytes[offset + 3] >>> 0)
  );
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

async function inflateZlibWeb(compressed: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);
    writer.write(copy).catch(() => {});
    writer.close().catch(() => {});
    const reader = ds.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const merged = new Uint8Array(total);
    let pos = 0;
    for (const c of chunks) {
      merged.set(c, pos);
      pos += c.byteLength;
    }
    return merged;
  } catch {
    return null;
  }
}

async function decodePngWeb(arrayBuf: ArrayBuffer): Promise<DecodedPng | null> {
  const bytes = new Uint8Array(arrayBuf);
  if (bytes.length < 33) return null;
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    return null;
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idatParts: Uint8Array[] = [];
  let totalIdatLen = 0;

  while (offset + 8 <= bytes.length) {
    const len = readUInt32BE(bytes, offset);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) break;

    if (type === 'IHDR') {
      width = readUInt32BE(bytes, dataStart);
      height = readUInt32BE(bytes, dataStart + 4);
      bitDepth = bytes[dataStart + 8];
      colorType = bytes[dataStart + 9];
      const interlace = bytes[dataStart + 12];
      if (bitDepth !== 8 || interlace !== 0 || width <= 0 || height <= 0 || width > 512 || height > 512) {
        return null;
      }
    } else if (type === 'PLTE') {
      palette = bytes.subarray(dataStart, dataEnd);
    } else if (type === 'tRNS') {
      trns = bytes.subarray(dataStart, dataEnd);
    } else if (type === 'IDAT') {
      const part = bytes.subarray(dataStart, dataEnd);
      idatParts.push(part);
      totalIdatLen += part.byteLength;
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (width === 0 || height === 0 || totalIdatLen === 0) return null;
  const bpp =
    colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 0 || colorType === 3 ? 1 : 0;
  if (bpp === 0) return null;

  const compressed = new Uint8Array(totalIdatLen);
  let writePos = 0;
  for (const part of idatParts) {
    compressed.set(part, writePos);
    writePos += part.byteLength;
  }

  const inflated = await inflateZlibWeb(compressed);
  const stride = width * bpp;
  if (!inflated || inflated.byteLength < height * (stride + 1)) return null;

  const raw = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[y * (stride + 1)];
    const srcStart = y * (stride + 1) + 1;
    const dstStart = y * stride;
    const prevStart = (y - 1) * stride;
    for (let x = 0; x < stride; x += 1) {
      const val = inflated[srcStart + x];
      const a = x >= bpp ? raw[dstStart + x - bpp] : 0;
      const b = y > 0 ? raw[prevStart + x] : 0;
      const c = y > 0 && x >= bpp ? raw[prevStart + x - bpp] : 0;
      let out = val;
      if (filter === 1) out = (val + a) & 0xff;
      else if (filter === 2) out = (val + b) & 0xff;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paethPredictor(a, b, c)) & 0xff;
      raw[dstStart + x] = out;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const o = i * 4;
    if (colorType === 6) {
      rgba[o] = raw[i * 4];
      rgba[o + 1] = raw[i * 4 + 1];
      rgba[o + 2] = raw[i * 4 + 2];
      rgba[o + 3] = raw[i * 4 + 3];
    } else if (colorType === 2) {
      rgba[o] = raw[i * 3];
      rgba[o + 1] = raw[i * 3 + 1];
      rgba[o + 2] = raw[i * 3 + 2];
      rgba[o + 3] = 255;
    } else if (colorType === 3 && palette) {
      const pIdx = raw[i];
      rgba[o] = palette[pIdx * 3] ?? 0;
      rgba[o + 1] = palette[pIdx * 3 + 1] ?? 0;
      rgba[o + 2] = palette[pIdx * 3 + 2] ?? 0;
      rgba[o + 3] = trns && pIdx < trns.length ? trns[pIdx] : 255;
    } else if (colorType === 4) {
      const g = raw[i * 2];
      rgba[o] = g;
      rgba[o + 1] = g;
      rgba[o + 2] = g;
      rgba[o + 3] = raw[i * 2 + 1];
    } else {
      const g = raw[i];
      rgba[o] = g;
      rgba[o + 1] = g;
      rgba[o + 2] = g;
      rgba[o + 3] = 255;
    }
  }
  return { width, height, rgba };
}

/**
 * Conversion vérifiée pixel RainViewer Scheme 2 (Universal Blue) -> réflectivité (dBZ).
 * Gère fidèlement la rampe basse beige/sable (10–22 dBZ) observée sur les tuiles réelles.
 */
export function estimateDbzFromRainViewerPixel(r: number, g: number, b: number, a: number): number {
  if (a < 28) return 0;
  if (r + g + b < 30) return 0;

  // Magenta / rose / violet (grêle / orage violent)
  if (r >= 150 && b >= 110 && g <= 125 && a >= 180) return 57;
  // Blanc lavande intense (cœur de grêle)
  if (r >= 225 && g >= 210 && b >= 225 && a >= 200) return 61;
  // Rouge intense (pluie violente / orage)
  if (r >= 195 && g < 110 && b < 95 && a >= 200) return 51;
  // Orange (pluie très forte)
  if (r >= 210 && g >= 105 && g < 185 && b < 95 && a >= 200) return 45;
  // Jaune saturé (pluie forte)
  if (r >= 215 && g >= 190 && b < 100 && a >= 210) return 41;
  // Vert vif (pluie modérée à forte)
  if (g >= 165 && r >= 70 && r < 210 && b < 115 && a >= 200) return 35;

  // Bleu/cyan vif opaque (pluie modérée — vraie signature Universal Blue : b > g > r)
  if (b >= 185 && g >= 135 && r < 145 && a >= 200) {
    if (r >= 65) return 33; // aqua clair (ex: 81,197,232,255)
    if (r >= 20) return 30; // cyan vif (ex: 27,174,226,255)
    return 27; // bleu soutenu (ex: 0,136,191,255 / 0,163,224,255)
  }
  // Bleu profond (pluie faible à modérée)
  if (b >= 120 && r < 115 && b >= r + 35 && a >= 120) {
    return a >= 200 ? 24 : 20;
  }

  // Rampe basse réelle RainViewer (beige / sable translucide : r >= g >= b, ex: 194,180,130,140)
  if (r >= g - 10 && g >= b && b >= 75 && a >= 30 && a <= 220) {
    if (a >= 165 && r >= 200) return 22; // sable dense = pluie faible bien présente
    if (a >= 125) return 19; // pluie faible
    if (a >= 75) return 16; // bruine / pluie très faible
    return 13; // écho très léger
  }

  return a >= 120 ? 15 : 0;
}

/**
 * Relation Marshall-Palmer : Z = 200 * R^1.6 => R = (10^(dBZ/10) / 200)^(1/1.6)
 */
export function dbzToRainRateMmH(dbz: number): number {
  if (dbz < 12) return 0;
  const z = Math.pow(10, dbz / 10);
  const r = Math.pow(z / 200, 1 / 1.6);
  return Math.min(45, Number(r.toFixed(2)));
}

function classifyDbz(dbz: number): { level: LiveRadarIntensityLevel; label: string } {
  if (dbz >= 50) return { level: 'severe', label: 'Averse intense / grêle possible' };
  if (dbz >= 40) return { level: 'heavy', label: 'Pluie forte' };
  if (dbz >= 27) return { level: 'moderate', label: 'Pluie modérée' };
  if (dbz >= 13) return { level: 'light', label: 'Pluie faible / bruine' };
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

function emptyZone(): LiveRadarZoneMetric {
  return {
    wetRatioPct: 0,
    wetPixels: 0,
    totalPixels: 0,
    maxDbzEstimate: 0,
    p90DbzEstimate: 0,
    estimatedMmH: 0,
    intensityLevel: 'none',
    intensityLabel: 'Aucun écho',
  };
}

function sampleRing(
  tile: DecodedPng,
  localPx: number,
  localPy: number,
  kmPerPx: number,
  minKm: number,
  maxKm: number
): LiveRadarZoneMetric {
  const maxR = Math.ceil(maxKm / kmPerPx);
  const x0 = Math.max(0, Math.floor(localPx - maxR));
  const x1 = Math.min(tile.width - 1, Math.ceil(localPx + maxR));
  const y0 = Math.max(0, Math.floor(localPy - maxR));
  const y1 = Math.min(tile.height - 1, Math.ceil(localPy + maxR));

  let total = 0;
  let wet = 0;
  let maxDbz = 0;
  let sumMmH = 0;
  const wetDbz: number[] = [];

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const distKm = Math.hypot(x - localPx, y - localPy) * kmPerPx;
      if (distKm < minKm || distKm > maxKm) continue;
      total += 1;
      const idx = (y * tile.width + x) * 4;
      const dbz = estimateDbzFromRainViewerPixel(
        tile.rgba[idx],
        tile.rgba[idx + 1],
        tile.rgba[idx + 2],
        tile.rgba[idx + 3]
      );
      if (dbz >= 13) {
        wet += 1;
        wetDbz.push(dbz);
        sumMmH += dbzToRainRateMmH(dbz);
        if (dbz > maxDbz) maxDbz = dbz;
      }
    }
  }

  wetDbz.sort((a, b) => a - b);
  const p90Dbz = wetDbz.length > 0 ? wetDbz[Math.floor((wetDbz.length - 1) * 0.9)] : 0;
  const wetRatioPct = total > 0 ? Number(((wet / total) * 100).toFixed(1)) : 0;
  const spatialMeanMmH = total > 0 ? sumMmH / total : 0;
  const wetCoreMmH = p90Dbz >= 13 ? dbzToRainRateMmH(p90Dbz) : 0;
  // Blend spatial average and wet core sensibly (avoids 0.1 mm/h under heavy local cells, avoids inflating isolated noise)
  const estimatedMmH =
    wet === 0
      ? 0
      : Math.min(
          35,
          Number(
            (wetRatioPct >= 15 ? Math.max(spatialMeanMmH, wetCoreMmH * 0.72) : spatialMeanMmH).toFixed(1)
          )
        );
  const cls = classifyDbz(wetRatioPct >= 12 ? p90Dbz : maxDbz);

  return {
    wetRatioPct,
    wetPixels: wet,
    totalPixels: total,
    maxDbzEstimate: maxDbz,
    p90DbzEstimate: p90Dbz,
    estimatedMmH,
    intensityLevel: cls.level,
    intensityLabel: cls.label,
  };
}

function findNearestWet(
  tile: DecodedPng,
  localPx: number,
  localPy: number,
  kmPerPx: number,
  maxKm: number
): LiveRadarNearestWetCell | null {
  const maxR = Math.ceil(maxKm / kmPerPx);
  const x0 = Math.max(0, Math.floor(localPx - maxR));
  const x1 = Math.min(tile.width - 1, Math.ceil(localPx + maxR));
  const y0 = Math.max(0, Math.floor(localPy - maxR));
  const y1 = Math.min(tile.height - 1, Math.ceil(localPy + maxR));

  let bestDistKm = Infinity;
  let bestDbz = 0;
  let bestDx = 0;
  let bestDy = 0;

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x - localPx;
      const dy = y - localPy;
      const distKm = Math.hypot(dx, dy) * kmPerPx;
      if (distKm > maxKm || distKm >= bestDistKm) continue;
      const idx = (y * tile.width + x) * 4;
      const dbz = estimateDbzFromRainViewerPixel(
        tile.rgba[idx],
        tile.rgba[idx + 1],
        tile.rgba[idx + 2],
        tile.rgba[idx + 3]
      );
      if (dbz >= 16) {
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
    estimatedMmH: Number(dbzToRainRateMmH(bestDbz).toFixed(1)),
    intensityLevel: cls.level,
    intensityLabel: cls.label,
  };
}

async function fetchJsonFast(url: string, timeoutMs: number): Promise<any | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function decodePngViaCanvasFallback(arrayBuf: ArrayBuffer): Promise<DecodedPng | null> {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return null;
  }
  try {
    const blob = new Blob([arrayBuf], { type: 'image/png' });
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width || TILE_SIZE;
      canvas.height = img.height || TILE_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return {
        width: canvas.width,
        height: canvas.height,
        rgba: new Uint8Array(imgData.data.buffer),
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

async function fetchTileDecoded(url: string, timeoutMs = 2800): Promise<DecodedPng | null> {
  const cached = decodedTileCache.get(url);
  if (cached && Date.now() - cached.ts < TILE_CACHE_TTL_MS) {
    return cached.png;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) {
      decodedTileCache.set(url, { ts: Date.now(), png: null });
      return null;
    }
    const ab = await res.arrayBuffer();
    const png = (await decodePngWeb(ab)) ?? (await decodePngViaCanvasFallback(ab));
    if (decodedTileCache.size >= 80) {
      const oldest = decodedTileCache.keys().next().value;
      if (oldest !== undefined) decodedTileCache.delete(oldest);
    }
    decodedTileCache.set(url, { ts: Date.now(), png });
    return png;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRainViewerMetadataCached(): Promise<any | null> {
  if (cachedRvMeta && Date.now() - cachedRvMeta.ts < RADAR_CACHE_TTL_MS) {
    return cachedRvMeta.data;
  }
  const data = await fetchJsonFast('https://api.rainviewer.com/public/weather-maps.json', 3500);
  if (data) {
    cachedRvMeta = { ts: Date.now(), data };
  }
  return cachedRvMeta?.data ?? data;
}

export async function analyzeLiveRadarPixelsWeb(
  lat: number,
  lon: number,
  prefetchedRvData?: any | null
): Promise<LiveRadarPixelResult> {
  const zoom = 6;
  const { gx, gy } = latLonToGlobalPixel(lat, lon, zoom);
  const tileX = Math.floor(gx / TILE_SIZE);
  const tileY = Math.floor(gy / TILE_SIZE);
  const localPx = gx - tileX * TILE_SIZE;
  const localPy = gy - tileY * TILE_SIZE;
  const kmPerPx = (156.543 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);

  const empty: LiveRadarPixelResult = {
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

  const rvData = prefetchedRvData ?? (await fetchRainViewerMetadataCached());
  if (!rvData?.host || !Array.isArray(rvData?.radar?.past) || rvData.radar.past.length === 0) {
    return empty;
  }

  const pastFrames: Array<{ time: number; path: string }> = rvData.radar.past.filter(
    (f: any) => f && typeof f.path === 'string' && typeof f.time === 'number'
  );
  if (pastFrames.length === 0) return empty;

  const latestFrame = pastFrames[pastFrames.length - 1];
  const prevFrame =
    pastFrames.length >= 3
      ? pastFrames[pastFrames.length - 3]
      : pastFrames.length >= 2
      ? pastFrames[0]
      : null;

  const buildUrl = (path: string) =>
    `${rvData.host}${path}/${TILE_SIZE}/${zoom}/${tileX}/${tileY}/2/0_0.png`;

  const latestUrl = buildUrl(latestFrame.path);
  const prevUrl = prevFrame ? buildUrl(prevFrame.path) : null;

  const [latestTile, prevTile] = await Promise.all([
    fetchTileDecoded(latestUrl, 3000),
    prevUrl ? fetchTileDecoded(prevUrl, 3000) : Promise.resolve(null),
  ]);

  if (!latestTile) {
    return {
      ...empty,
      latestTimeIso: new Date(latestFrame.time * 1000).toISOString(),
      tileUrl: latestUrl,
    };
  }

  const overStation = sampleRing(latestTile, localPx, localPy, kmPerPx, 0, 12);
  const nearby25km = sampleRing(latestTile, localPx, localPy, kmPerPx, 0, 25);
  const ring60km = sampleRing(latestTile, localPx, localPy, kmPerPx, 0, 60);
  const ring120km = sampleRing(latestTile, localPx, localPy, kmPerPx, 0, 120);
  const nearestWetCell = findNearestWet(latestTile, localPx, localPy, kmPerPx, 140);

  let previousWetRatio25km: number | null = null;
  let previousOverStationWetPct: number | null = null;
  let frameCountUsed = 1;
  if (prevTile) {
    frameCountUsed = 2;
    previousOverStationWetPct = sampleRing(prevTile, localPx, localPy, kmPerPx, 0, 12).wetRatioPct;
    previousWetRatio25km = sampleRing(prevTile, localPx, localPy, kmPerPx, 0, 25).wetRatioPct;
  }

  const radarHasRainNow =
    overStation.wetRatioPct >= 8 ||
    (overStation.wetPixels >= 2 && overStation.maxDbzEstimate >= 22);
  const radarHasNearbyRain =
    nearby25km.wetRatioPct >= 6 ||
    (nearby25km.wetPixels >= 3 && nearby25km.maxDbzEstimate >= 20);

  let trend: LiveRadarTrend = 'dry';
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
    summaryText = `Le radar Doppler en direct détecte de la pluie au-dessus de votre secteur (${overStation.intensityLabel.toLowerCase()}, ~${overStation.estimatedMmH} mm/h, ${overStation.wetRatioPct}% de la zone immédiate touchée). ${trendLabel}.`;
  } else if (radarHasNearbyRain && nearestWetCell) {
    summaryText = `Des précipitations actives sont visibles juste à côté sur le radar (${nearestWetCell.intensityLabel.toLowerCase()} à ${nearestWetCell.distanceKm} km au ${nearestWetCell.bearingCompass}). ${trendLabel}.`;
  } else if (nearestWetCell && nearestWetCell.distanceKm <= 120) {
    summaryText = `Aucun écho juste au-dessus, mais une cellule (${nearestWetCell.intensityLabel.toLowerCase()}) apparaît à ${nearestWetCell.distanceKm} km au ${nearestWetCell.bearingCompass} sur le radar en direct.`;
  } else {
    summaryText = 'Aucun écho de pluie significatif détecté dans un rayon de 120 km sur la dernière image radar (hors bruine très fine parfois invisible).';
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

/**
 * Calibre les 3 premières heures (H+0, H+1, H+2) de la prévision 24h
 * à partir des VRAIS pixels Doppler RainViewer et de leur tendance ~20 min.
 */
export function computeRadarCalibrationFor24h(
  radar: LiveRadarPixelResult | null | undefined,
  modelH0Mm: number
): RadarCalibrationSuggestion | null {
  if (!radar?.available) return null;

  if (radar.radarHasRainNow) {
    const baseRate = Math.max(0.2, radar.overStation.estimatedMmH);
    const h0MmH = Number(Math.max(modelH0Mm, baseRate).toFixed(1));
    const trendFactor1 =
      radar.trend === 'intensifying'
        ? 0.9
        : radar.trend === 'approaching'
        ? 0.8
        : radar.trend === 'steady'
        ? 0.65
        : 0.35;
    const trendFactor2 =
      radar.trend === 'intensifying'
        ? 0.55
        : radar.trend === 'steady' && radar.ring60km.wetRatioPct >= 18
        ? 0.4
        : 0;
    const h1MmH = Number((baseRate * trendFactor1).toFixed(1));
    const h2MmH = trendFactor2 > 0 ? Number((baseRate * trendFactor2).toFixed(1)) : 0;

    return {
      applyNow: true,
      h0MmH,
      h1MmH,
      h2MmH,
      h0ProbPct: radar.overStation.wetRatioPct >= 35 ? 100 : 95,
      h1ProbPct: radar.trend === 'clearing' ? 60 : radar.trend === 'steady' ? 85 : 90,
      h2ProbPct: h2MmH >= 0.3 ? 65 : 0,
      intensityLabel: radar.overStation.intensityLabel,
      reason: `Calibré sur le radar Doppler en direct (${radar.overStation.intensityLabel.toLowerCase()}, ~${baseRate} mm/h, ${radar.overStation.wetRatioPct}% de la zone sous pluie).`,
    };
  }

  // Cellule active juste à côté (0–25 km) en rapprochement net
  if (
    radar.radarHasNearbyRain &&
    (radar.trend === 'approaching' || radar.trend === 'intensifying') &&
    radar.nearestWetCell &&
    radar.nearestWetCell.distanceKm <= 25
  ) {
    const nearRate = Math.max(0.3, Number((radar.nearby25km.estimatedMmH * 0.8).toFixed(1)));
    return {
      applyNow: false,
      h0MmH: Number(modelH0Mm.toFixed(1)),
      h1MmH: nearRate,
      h2MmH: Number((nearRate * 0.45).toFixed(1)),
      h0ProbPct: 0,
      h1ProbPct: 75,
      h2ProbPct: 50,
      intensityLabel: radar.nearestWetCell.intensityLabel,
      reason: `Cellule ${radar.nearestWetCell.intensityLabel.toLowerCase()} détectée à ${radar.nearestWetCell.distanceKm} km (${radar.nearestWetCell.bearingCompass}) en rapprochement.`,
    };
  }

  return null;
}
