import type express from 'express';

interface CacheEntry<T> {
  fetchedAt: number;
  payload: T;
}

const TRANSPARENT_PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

const modelCache = new Map<string, CacheEntry<any>>();
const braCache = new Map<string, CacheEntry<any>>();
const dpobsCache = new Map<string, CacheEntry<any>>();
const slfMeasCache = new Map<string, CacheEntry<any>>();
const webcamCache = new Map<string, CacheEntry<any>>();
const tileCache = new Map<string, { fetchedAt: number; contentType: string; buf: Buffer }>();

let slfStationsCache: CacheEntry<any[]> | null = null;
let slfCaamlCache: CacheEntry<any> | null = null;
let euregioCaamlCache: CacheEntry<any> | null = null;
let meteoFranceOAuthCache: { token: string; expiresAt: number } | null = null;
let loggedMissingMeteoFranceKey = false;
let loggedMissingWindyKey = false;

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T, maxSize = 250) {
  if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, value);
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

async function getMeteoFranceAccessToken(): Promise<string | null> {
  if (process.env.METEOFRANCE_TOKEN) {
    return process.env.METEOFRANCE_TOKEN.trim();
  }
  const clientId = process.env.METEOFRANCE_CLIENT_ID?.trim();
  const clientSecret = process.env.METEOFRANCE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const now = Date.now();
  if (meteoFranceOAuthCache && now < meteoFranceOAuthCache.expiresAt - 60000) {
    return meteoFranceOAuthCache.token;
  }

  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const res = await fetch('https://portail-api.meteofrance.fr/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(6000),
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

function buildOpenMeteoUrl(params: URLSearchParams): string {
  const omKey = process.env.OPEN_METEO_API_KEY?.trim();
  if (omKey) {
    params.set('apikey', omKey);
    return `https://customer-api.open-meteo.com/v1/forecast?${params.toString()}`;
  }
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

async function fetchJsonSafe(url: string, timeoutMs = 8000, headers: Record<string, string> = {}): Promise<any | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'InstantMeteo/2.6',
        ...headers,
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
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
    return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : null;
  };

  const risqueMaxStr = getAttr('RISQUE', 'RISQUEMAXI') || getAttr('CARTOUCHERISQUE', 'RISQUEMAXI');
  const dangerNum = risqueMaxStr ? Number(risqueMaxStr) : NaN;
  const dangerLevel = dangerNum >= 1 && dangerNum <= 5 ? (dangerNum as 1 | 2 | 3 | 4 | 5) : null;

  const altLimit = getAttr('RISQUE', 'ALTITUDE');
  const r1Str = getAttr('RISQUE', 'RISQUE1');
  const r2Str = getAttr('RISQUE', 'RISQUE2');
  const publishedAt = getAttr('BULLETINS_NEIGE_AVALANCHE', 'DATEBULLETIN') || getAttr('BRA', 'DATEBULLETIN');
  const validUntil = getAttr('BULLETINS_NEIGE_AVALANCHE', 'DATEVALIDITE') || getAttr('BRA', 'DATEVALIDITE');

  const labels: Record<number, string> = {
    1: '1/5 — Faible',
    2: '2/5 — Limité',
    3: '3/5 — Marqué',
    4: '4/5 — Fort',
    5: '5/5 — Très fort',
  };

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
        dangerLabel: labels[r1],
        lowerBoundM: null,
        upperBoundM: altM,
        period: 'all_day',
      });
    }
    if (Number.isFinite(altM) && r2 >= 1 && r2 <= 5) {
      bandRatings.push({
        dangerLevel: r2 as 1 | 2 | 3 | 4 | 5,
        dangerLabel: labels[r2],
        lowerBoundM: altM,
        upperBoundM: null,
        period: 'all_day',
      });
    }
  }

  // Extract official North / South snow thickness by altitude from <ENNEIGEMENT>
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

  const comment = getTagText('COMMENTAIRE') || getTagText('SYNTHESE') || getTagText('CHAPEAU');
  const snowpackText = getTagText('TEXTE') || getTagText('QUALITE');

  return {
    available: dangerLevel !== null,
    source: 'Météo-France (DonneesPubliquesBRA · Licence Ouverte 2.0)',
    regionId: massifId,
    regionName: getAttr('BULLETINS_NEIGE_AVALANCHE', 'MASSIF') || massifId,
    dangerLevel,
    dangerLabel: dangerLevel ? labels[dangerLevel] : null,
    subdivision: null,
    bandRatings,
    problems: [],
    highlights: getTagText('CHAPEAU'),
    comment,
    snowpackText,
    northSouthSnowByAltitude,
    publishedAt,
    validFrom: publishedAt,
    validUntil,
    ageMinutes: computeAgeMinutes(publishedAt),
    officialUrl,
  };
}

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

export function registerMountainProxyRoutes(app: express.Application) {
  // 1. Open-Meteo Multi-Elevation Vertical Profile + Multi-Model Comparison + 60d History
  app.get('/api/mountain/model', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'public, max-age=300');
      const lat = Number(req.query.lat);
      const lon = Number(req.query.lon);
      const altBase = Math.max(100, Math.min(4500, Math.round(Number(req.query.altitudeBase) || 1200)));
      const altPeak = Math.max(altBase + 200, Math.min(4800, Math.round(Number(req.query.altitudePeak) || 2500)));

      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return res.status(400).json({ error: 'Coordonnées invalides' });
      }

      const cacheKey = `${lat.toFixed(3)}:${lon.toFixed(3)}:${altBase}:${altPeak}`;
      const now = Date.now();
      const cached = modelCache.get(cacheKey);
      if (cached && now - cached.fetchedAt < 15 * 60 * 1000) {
        return res.json(cached.payload);
      }

      // Build exact 100 m elevation steps across the resort domain (+ valley & crest margins)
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

      const soundingVars =
        'temperature_925hPa,geopotential_height_925hPa,temperature_850hPa,geopotential_height_850hPa,temperature_700hPa,geopotential_height_700hPa,temperature_600hPa,geopotential_height_600hPa,temperature_500hPa,geopotential_height_500hPa';

      const peakParams = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        elevation: String(altPeak),
        current:
          'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,snowfall,snow_depth,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,visibility,surface_pressure,pressure_msl',
        hourly: `freezing_level_height,temperature_2m,relative_humidity_2m,precipitation,snowfall,snow_depth,cloud_cover,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m,${soundingVars}`,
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

      const isEuro = lat >= 34 && lat <= 72 && lon >= -15 && lon <= 32;
      const isAromeZone = lat >= 38 && lat <= 54 && lon >= -6 && lon <= 16;
      const mmList = isAromeZone
        ? 'meteofrance_arome_france_hd,ecmwf_ifs025,icon_seamless,gfs_seamless'
        : isEuro
        ? 'ecmwf_ifs025,icon_seamless,gfs_seamless'
        : 'ecmwf_ifs025,gfs_seamless';

      const mmParams = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        elevation: String(altPeak),
        hourly:
          'temperature_2m,freezing_level_height,snow_depth,snowfall,wind_speed_10m,cloud_cover,visibility,temperature_850hPa,geopotential_height_850hPa,temperature_700hPa,geopotential_height_700hPa',
        models: mmList,
        forecast_days: '2',
        timezone: 'auto',
      });

      // Single batch request for ALL 100 m elevation steps
      const batchParams = new URLSearchParams({
        latitude: elevSpecs.map(() => lat.toFixed(4)).join(','),
        longitude: elevSpecs.map(() => lon.toFixed(4)).join(','),
        elevation: elevSpecs.map((s) => String(s.alt)).join(','),
        current:
          'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,snowfall,snow_depth,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,visibility,surface_pressure,pressure_msl',
        forecast_days: '1',
        timezone: 'auto',
      });

      const [peakData, baseDailyData, mmData, batchElevRaw] = await Promise.all([
        fetchJsonSafe(buildOpenMeteoUrl(peakParams), 11000),
        fetchJsonSafe(buildOpenMeteoUrl(baseDailyParams), 8500),
        fetchJsonSafe(buildOpenMeteoUrl(mmParams), 9500),
        fetchJsonSafe(buildOpenMeteoUrl(batchParams), 11000),
      ]);

      if (!peakData) {
        if (cached) return res.json({ ...cached.payload, stale: true });
        return res.status(502).json({ error: 'Service modèle momentanément indisponible' });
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
        provider: process.env.OPEN_METEO_API_KEY ? 'Open-Meteo Commercial' : 'Open-Meteo',
        peakData,
        baseDailyData,
        multiModelData: mmData,
        elevationProfiles,
      };

      setBoundedCache(modelCache, cacheKey, { fetchedAt: now, payload });
      return res.json(payload);
    } catch (err) {
      console.error('[MountainProxy] Erreur /api/mountain/model:', err);
      return res.status(500).json({ error: 'Erreur interne lors du chargement des modèles' });
    }
  });

  // 2. Official Avalanche Bulletins (Météo-France BRA XML, SLF CAAML FR, EAWS Euregio FR, LiftRadar Official Massif)
  app.get('/api/mountain/bra', async (req, res) => {
    try {
    res.setHeader('Cache-Control', 'public, max-age=300');
    const massifId = String(req.query.massifId || '').trim();
    const countryCode = String(req.query.countryCode || 'FR').trim().toUpperCase();
    const lrCountry = String(req.query.liftradarCountry || '').trim().toLowerCase();
    const lrId = String(req.query.liftradarId || '').trim().toLowerCase();
    const officialUrl = String(req.query.officialUrl || 'https://meteofrance.com/meteo-montagne').trim();

    const cacheKey = `${massifId}:${countryCode}:${lrCountry}/${lrId}`;
    const now = Date.now();
    const cached = braCache.get(cacheKey);
    if (cached && now - cached.fetchedAt < 60 * 60 * 1000) {
      return res.json(cached.payload);
    }

    // A) Switzerland -> SLF Official CAAML GeoJSON in French
    if (countryCode === 'CH') {
      if (!slfCaamlCache || now - slfCaamlCache.fetchedAt > 30 * 60 * 1000) {
        const caaml = await fetchJsonSafe('https://aws.slf.ch/api/bulletin/caaml/fr/geojson', 7500);
        if (caaml) slfCaamlCache = { fetchedAt: now, payload: caaml };
      }
      const features = Array.isArray(slfCaamlCache?.payload?.features) ? slfCaamlCache.payload.features : [];
      const matchedFeature =
        features.find((f: any) =>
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
        const mainSub = ratings[0]?.customData?.CH?.subdivision || null;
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
          regionName:
            p.regions?.find((r: any) => r.regionID === massifId)?.name || massifId,
          dangerLevel: maxDanger,
          dangerLabel: maxDanger ? DANGER_LABELS_FR[maxDanger] : null,
          subdivision: mainSub,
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
        return res.json(payload);
      }
    }

    // B) Austria Tyrol / South Tyrol Euregio -> Official CAAMLv6 French
    if ((countryCode === 'AT' || countryCode === 'IT') && (massifId.startsWith('AT-07') || massifId.startsWith('IT-32-BZ'))) {
      if (!euregioCaamlCache || now - euregioCaamlCache.fetchedAt > 30 * 60 * 1000) {
        const eu = await fetchJsonSafe('https://static.avalanche.report/bulletins/latest/EUREGIO_fr_CAAMLv6.json', 7500);
        if (eu) euregioCaamlCache = { fetchedAt: now, payload: eu };
      }
      const bulletins = Array.isArray(euregioCaamlCache?.payload?.bulletins) ? euregioCaamlCache.payload.bulletins : [];
      const b =
        bulletins.find((item: any) =>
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
        return res.json(payload);
      }
    }

    // C) France -> Météo-France Portail API DonneesPubliquesBRA XML if credentials configured
    if (countryCode === 'FR' && /^FR-\d{2}$/.test(massifId)) {
      const mfToken = await getMeteoFranceAccessToken();
      const mfNum = massifId.replace('FR-', '');
      if (mfToken) {
        try {
          const mfRes = await fetch(
            `https://public-api.meteofrance.fr/public/DPBRA/v1/massif/BRA?id-massif=${mfNum}&format=xml`,
            {
              headers: { Authorization: `Bearer ${mfToken}`, Accept: 'application/xml' },
              signal: AbortSignal.timeout(7000),
            }
          );
          if (mfRes.ok) {
            const xml = await mfRes.text();
            const parsed = parseBraXmlBasic(xml, massifId, officialUrl);
            if (parsed.available) {
              setBoundedCache(braCache, cacheKey, { fetchedAt: now, payload: parsed });
              return res.json(parsed);
            }
          }
        } catch {
          // Fall through to LiftRadar EAWS feed below
        }
      }
    }

    // D) Official LiftRadar EAWS/Météo-France Massif Bulletin + Station Snow Gauges
    if (lrCountry && lrId && /^[a-z]{2}$/.test(lrCountry) && /^[a-z0-9-]{2,80}$/.test(lrId)) {
      const lr = await fetchJsonSafe(`https://liftradar.eu/json/${lrCountry}/${lrId}.json`, 6500);
      const av = lr?.avalanche;
      if (av && typeof av.danger_level === 'number' && av.danger_level >= 1 && av.danger_level <= 5) {
        const lvl = av.danger_level as 1 | 2 | 3 | 4 | 5;
        const payload = {
          available: true,
          source: countryCode === 'FR'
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
        return res.json(payload);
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
    return res.json(emptyPayload);
    } catch (err) {
      console.error('[MountainProxy] Erreur /api/mountain/bra:', err);
      return res.json({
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
        officialUrl: 'https://meteofrance.com/meteo-montagne',
        unavailableReason: 'Bulletin officiel momentanément indisponible.',
      });
    }
  });

  // 3. Météo-France DPObs (infrahoraire-6m)
  app.get('/api/mountain/dpobs', async (req, res) => {
    try {
    res.setHeader('Cache-Control', 'public, max-age=180');
    const stationId = String(req.query.stationId || '').trim();
    if (!stationId || !/^[A-Za-z0-9_-]{4,16}$/.test(stationId)) {
      return res.json({
        available: false,
        stationId: null,
        stationName: null,
        elevationM: null,
        observedAt: null,
        ageMinutes: null,
        tempC: null,
        humidityPct: null,
        windSpeedKmh: null,
        windGustKmh: null,
        pressureHpa: null,
        unavailableReason: 'Pas de station de mesure à proximité : on affiche le modèle.',
      });
    }

    const now = Date.now();
    const cached = dpobsCache.get(stationId);
    if (cached && now - cached.fetchedAt < 5 * 60 * 1000) {
      return res.json(cached.payload);
    }

    const token = await getMeteoFranceAccessToken();
    if (!token) {
      if (!loggedMissingMeteoFranceKey) {
        loggedMissingMeteoFranceKey = true;
        console.info('[MountainProxy] METEOFRANCE_TOKEN / CLIENT_ID non configurés : bascule sur le modèle.');
      }
      return res.json({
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
        unavailableReason: 'Pas de station de mesure à proximité : on affiche le modèle.',
      });
    }

    const data = await fetchJsonSafe(
      `https://public-api.meteofrance.fr/public/DPObs/v1/station/infrahoraire-6m?id_station=${encodeURIComponent(stationId)}&format=geojson`,
      6500,
      { Authorization: `Bearer ${token}` }
    );
    const feat = Array.isArray(data?.features) ? data.features[data.features.length - 1] : null;
    const props = feat?.properties;
    if (!props) {
      return res.json({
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
        unavailableReason: 'Réponse DPObs vide pour cette station',
      });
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
      windGustKmh: typeof props.fxi10 === 'number' ? Math.round(props.fxi10 * 3.6) : typeof props.fx === 'number' ? Math.round(props.fx * 3.6) : null,
      pressureHpa: typeof props.pres === 'number' ? Math.round(props.pres / 100) : null,
    };

    setBoundedCache(dpobsCache, stationId, { fetchedAt: now, payload });
    return res.json(payload);
    } catch (err) {
      console.error('[MountainProxy] Erreur /api/mountain/dpobs:', err);
      return res.json({
        available: false,
        stationId: null,
        stationName: null,
        elevationM: null,
        observedAt: null,
        ageMinutes: null,
        tempC: null,
        humidityPct: null,
        windSpeedKmh: null,
        windGustKmh: null,
        pressureHpa: null,
        unavailableReason: 'Pas de station de mesure à proximité : on affiche le modèle.',
      });
    }
  });

  // 4. SLF Switzerland IMIS Stations & Nearest Real Snow/Weather Sensor
  app.get('/api/mountain/slf', async (req, res) => {
    try {
    res.setHeader('Cache-Control', 'public, max-age=300');
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const targetAlt = req.query.targetAlt ? Number(req.query.targetAlt) : null;
    const maxDistKm = Math.min(20, Math.max(1, Number(req.query.maxDistKm) || 5));
    const maxAltDeltaM = Math.min(600, Math.max(50, Number(req.query.maxAltDeltaM) || 300));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return res.status(400).json({ error: 'Coordonnées invalides' });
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
      return res.json({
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
      return res.json({ available: false, reason: `Mesures IMIS indisponibles pour ${code}` });
    }

    return res.json({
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
    });
    } catch (err) {
      console.error('[MountainProxy] Erreur /api/mountain/slf:', err);
      return res.json({ available: false, reason: 'Pas de station de mesure à proximité : on affiche le modèle.' });
    }
  });

  // 5. Real Terrarium DEM Elevation Tile Proxy (Mapterhorn + AWS Fallback)
  app.get('/api/mountain/terrain/:z/:x/:y', async (req, res) => {
    try {
    const z = Number(req.params.z);
    const x = Number(req.params.x);
    const y = Number(String(req.params.y).replace(/\.(png|webp)$/i, ''));
    if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y) || z < 0 || z > 15 || x < 0 || y < 0) {
      return res.status(400).end();
    }

    const cacheKey = `dem:${z}:${x}:${y}`;
    const cached = tileCache.get(cacheKey);
    const now = Date.now();
    if (cached && now - cached.fetchedAt < 24 * 60 * 60 * 1000) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.send(cached.buf);
    }

    const customTemplate = process.env.TERRAIN_BASE_URL?.trim();
    const candidates = [
      customTemplate
        ? customTemplate.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
        : `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`,
      `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Math.min(14, z)}/${x}/${y}.png`,
    ];

    for (const url of candidates) {
      try {
        const upstream = await fetch(url, { signal: AbortSignal.timeout(5500) });
        if (upstream.ok) {
          const buf = Buffer.from(await upstream.arrayBuffer());
          const contentType = upstream.headers.get('content-type') || (url.endsWith('.webp') ? 'image/webp' : 'image/png');
          setBoundedCache(tileCache, cacheKey, { fetchedAt: now, contentType, buf }, 400);
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.setHeader('Access-Control-Allow-Origin', '*');
          return res.send(buf);
        }
      } catch {
        // try next fallback
      }
    }

    res.setHeader('Content-Type', 'image/png');
    return res.status(200).send(TRANSPARENT_PNG_1X1);
    } catch {
      res.setHeader('Content-Type', 'image/png');
      return res.status(200).send(TRANSPARENT_PNG_1X1);
    }
  });

  // 6. NASA GIBS MODIS NDSI Snow Cover Tile Proxy (translating XYZ -> WMTS z/y/x)
  app.get('/api/mountain/gibs/:z/:x/:y', async (req, res) => {
    try {
    const z = Number(req.params.z);
    const x = Number(req.params.x);
    const y = Number(String(req.params.y).replace(/\.png$/i, ''));
    if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y) || z < 0 || z > 8 || x < 0 || y < 0) {
      res.setHeader('Content-Type', 'image/png');
      return res.status(200).send(TRANSPARENT_PNG_1X1);
    }

    const dayOffset = Math.max(1, Math.min(7, Number(req.query.daysAgo) || 2));
    const dateStr = new Date(Date.now() - dayOffset * 86400000).toISOString().slice(0, 10);
    const product = req.query.sensor === 'terra' ? 'MODIS_Terra_NDSI_Snow_Cover' : 'MODIS_Aqua_NDSI_Snow_Cover';
    const cacheKey = `gibs:${product}:${dateStr}:${z}:${x}:${y}`;
    const cached = tileCache.get(cacheKey);
    const now = Date.now();
    if (cached && now - cached.fetchedAt < 6 * 60 * 60 * 1000) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=21600');
      return res.send(cached.buf);
    }

    const url = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${product}/default/${dateStr}/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`;
    try {
      const upstream = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (upstream.ok) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        setBoundedCache(tileCache, cacheKey, { fetchedAt: now, contentType: 'image/png', buf }, 300);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=21600');
        return res.send(buf);
      }
    } catch {
      // fall through
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(TRANSPARENT_PNG_1X1);
    } catch {
      res.setHeader('Content-Type', 'image/png');
      return res.status(200).send(TRANSPARENT_PNG_1X1);
    }
  });

  // 7. Mountain Webcams (Windy Webcams API v3 + Official Station Webcam Directory — ZERO fake stock videos)
  app.get('/api/mountain/webcams', async (req, res) => {
    try {
    res.setHeader('Cache-Control', 'public, max-age=300');
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const resortName = String(req.query.resortName || 'Station').trim();
    const officialWebcamsUrl = String(req.query.officialWebcamsUrl || '').trim();

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return res.status(400).json({ error: 'Coordonnées invalides' });
    }

    const cacheKey = `${lat.toFixed(2)}:${lon.toFixed(2)}`;
    const now = Date.now();
    const cached = webcamCache.get(cacheKey);
    if (cached && now - cached.fetchedAt < 15 * 60 * 1000) {
      return res.json(cached.payload);
    }

    const windyKey = process.env.WINDY_API_KEY?.trim();
    const webcams: any[] = [];
    let status = 'UNCONFIGURED';

    if (!windyKey && !loggedMissingWindyKey) {
      loggedMissingWindyKey = true;
      console.info('[MountainProxy] WINDY_API_KEY non configurée : webcams directes désactivées, redirection vers liens officiels stations.');
    }

    if (windyKey) {
      status = 'OK';
      const wData = await fetchJsonSafe(
        `https://api.windy.com/webcams/api/v3/webcams?nearby=${lat},${lon},25&limit=8&include=images,location,player,urls`,
        6500,
        { 'x-windy-api-key': windyKey }
      );
      const list = Array.isArray(wData?.webcams) ? wData.webcams : [];
      for (const cam of list) {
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
          licenseCredit: 'Webcams by Windy.com',
          nature: 'WEBCAM_LIVE',
        });
      }
    }

    const payload = {
      available: webcams.length > 0,
      status,
      reason:
        !windyKey || webcams.length === 0
          ? 'Webcams officielles accessibles via le site de la station.'
          : 'Webcams en direct disponibles.',
      officialWebcamsUrl: officialWebcamsUrl || null,
      webcams,
    };

    setBoundedCache(webcamCache, cacheKey, { fetchedAt: now, payload });
    return res.json(payload);
    } catch (err) {
      console.error('[MountainProxy] Erreur /api/mountain/webcams:', err);
      return res.json({
        available: false,
        status: 'UNAVAILABLE',
        reason: 'Webcams officielles accessibles via le site de la station.',
        officialWebcamsUrl: null,
        webcams: [],
      });
    }
  });
}
