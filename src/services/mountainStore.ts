import {
  AspectSnowProfile,
  AspectSolarWindInsight,
  CuratedSkiResort,
  DailyForecast7dItem,
  DataNature,
  DpObsObservation,
  ExpectedAltitudeAccumulation,
  MeasuredDatum,
  MountainBulletinBrief,
  MountainBulletinPeriod,
  MountainSourceAge,
  MountainTelemetrySnapshot,
  MountainWebcamItem,
  NwpModelComparisonRow,
  OfficialAvalancheBulletin,
  SlfImisObservation,
  StationSnowGaugeObservation,
  Timeline24hSlot,
  VerticalElevationSample,
} from '../types/mountain';
import { CURATED_SKI_RESORTS } from '../data/curatedSkiResorts';
import {
  analyzeIsotherm0MultiMethod,
  calculateGroundSnowLimit,
  calculateSnowRainLimit,
  calculateWetBulbZero,
  computeDewPointC,
  computeWetBulbTempC,
  extractOpenMeteoSoundingAt,
  IsothermMultiAnalysisReport,
  NeighborValleyIsotherm,
  reconcileReliableIsotherm0,
  reconcileSingleModelIso0,
} from '../utils/isothermCalculations';
import {
  DailyPastWeatherPoint,
  reconcileMountainSnowAndReliability,
  simulateAltitudeSnowpack60d,
  SnowDepthReliabilityAnalysis,
} from '../utils/mountainSnowPhysics';
import {
  ASPECT_DEFS,
  buildDailyEssentialSummary,
  computeAspectInsights,
  computeGroundHoldingForAltitude,
  computeSlopeSolarHours,
  computeWindChillC,
  computeWindRelation,
  formatCardinalFr,
} from '../utils/mountainSolarWind';
import { getAdvancedSnowTypeDiagnostic } from '../utils/snowTypeAnalysis';
import { extractSeasonDateString } from '../utils/trailStatusMatcher';
import {
  buildExpectedHorizonAccumulation,
  ColumnPrecipPartition,
  partitionColumnAtBaseMidPeak,
} from '../utils/altitudePrecipPartition';

function computeAgeMinutes(iso?: string | null): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.round((Date.now() - t) / 60000));
}

export function formatAgeLabel(ageMinutes: number | null, fallback = 'N/D'): string {
  if (ageMinutes === null || !Number.isFinite(ageMinutes)) return fallback;
  if (ageMinutes < 1) return 'À l’instant';
  if (ageMinutes < 60) return `Il y a ${ageMinutes} min`;
  const h = Math.floor(ageMinutes / 60);
  const m = ageMinutes % 60;
  if (h < 24) return m > 0 ? `Il y a ${h} h ${m} min` : `Il y a ${h} h`;
  const d = Math.floor(h / 24);
  return `Il y a ${d} j`;
}

export function getNatureLabel(nature: DataNature): string {
  switch (nature) {
    case 'MESURE':
      return 'MESURE';
    case 'BULLETIN_OFFICIEL':
      return 'BULLETIN OFFICIEL';
    case 'MODÈLE_NWP':
      return 'MODÈLE NWP';
    case 'DÉRIVÉ_PHYSIQUE':
      return 'DÉRIVÉ PHYSIQUE';
    case 'N/D':
    default:
      return 'N/D';
  }
}

function ndDatum<T = number>(unit: string, note?: string): MeasuredDatum<T> {
  return {
    value: null,
    unit,
    source: 'En attente de télémétrie',
    nature: 'N/D',
    observedAt: null,
    validFor: null,
    ageMinutes: null,
    note,
  };
}

export function buildInitialSnapshot(resort: CuratedSkiResort): MountainTelemetrySnapshot {
  return {
    resort,
    fetchedAt: new Date().toISOString(),
    isotherm0: ndDatum<number>('m'),
    wetBulbZero: ndDatum<number>('m'),
    rainSnowLimit: ndDatum<number>('m'),
    groundSnowLimit: ndDatum<number>('m'),
    isothermAnalysis: null,
    tempBase: ndDatum<number>('°C'),
    tempMid: ndDatum<number>('°C'),
    tempPeak: ndDatum<number>('°C'),
    humidityPeak: ndDatum<number>('%'),
    windPeakSpeed: ndDatum<number>('km/h'),
    windPeakGust: ndDatum<number>('km/h'),
    windPeakDirectionDeg: ndDatum<number>('°'),
    precip24hMm: ndDatum<number>('mm'),
    snowStationBase: ndDatum<number>('cm', 'Aucune mesure station reçue'),
    snowStationPeak: ndDatum<number>('cm', 'Aucune mesure station reçue'),
    snowFresh24h: ndDatum<number>('cm'),
    stationSnowGauges: [],
    slfObservation: null,
    dpObsObservation: {
      available: false,
      stationId: resort.meteoFranceStationId || null,
      stationName: null,
      elevationM: null,
      observedAt: null,
      ageMinutes: null,
      tempC: null,
      humidityPct: null,
      windSpeedKmh: null,
      windGustKmh: null,
      pressureHpa: null,
    },
    nwpModels: [],
    physicalEstimatePeakCm: ndDatum<number>('cm'),
    physicalEstimateBaseCm: ndDatum<number>('cm'),
    physicalSweMm: null,
    physicalBulkDensityKgM3: null,
    avalancheBulletin: {
      available: false,
      source: 'Bulletin officiel',
      regionId: resort.massifBeraId || null,
      regionName: resort.massifBeraName || resort.range,
      dangerLevel: null,
      dangerLabel: null,
      subdivision: null,
      bandRatings: [],
      problems: [],
      highlights: null,
      comment: null,
      snowpackText: null,
      northSouthSnowByAltitude: [],
      publishedAt: null,
      validFrom: null,
      validUntil: null,
      ageMinutes: null,
      officialUrl: resort.officialBulletinUrl || 'https://meteofrance.com/meteo-montagne',
      unavailableReason: 'Chargement du bulletin officiel…',
    },
    verticalProfile: [],
    timeline24h: [],
    expectedAccumulation: null,
    forecast7d: [],
    aspectInsights: [],
    essentialSummary: [],
    domainOperations: {
      status: 'no_report',
      statusLabel: 'Chargement…',
      source: 'LiftRadar / Exploitant',
      nature: 'N/D',
      observedAt: null,
      ageMinutes: null,
      slopesOpen: null,
      slopesTotal: null,
      openKm: null,
      totalKm: null,
      liftsOpen: null,
      liftsTotal: null,
      linkedDomainName: null,
      linkedDomainKm: null,
      seasonOpens: null,
      seasonCloses: null,
      officialWebsite: resort.websiteUrl || null,
      liftsByType: null,
      slopesByDifficulty: null,
      individualSlopes: [],
      individualLifts: [],
    },
    pistesData: null,
    webcams: [],
    webcamsStatus: 'CHARGEMENT',
    resolvedWebcamsPageUrl: resort.officialWebcamsUrl || null,
    sources: [],
  };
}

function buildPhaseLabel(tempC: number, wetBulbC: number, precipMm: number): string {
  if (precipMm < 0.15) {
    return tempC <= 0 ? 'Sec · Sol gelé possible' : 'Sec';
  }
  if (wetBulbC <= -2.0) return 'Neige froide sèche';
  if (wetBulbC <= 0.2) return 'Neige dense';
  if (wetBulbC <= 1.2) return 'Pluie et neige mêlées';
  return 'Pluie liquide';
}

function findCurrentHourlyIndex(times: string[] | undefined): number {
  if (!Array.isArray(times) || times.length === 0) return 0;
  const nowMs = Date.now();
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const ms = Date.parse(times[i]);
    if (!Number.isFinite(ms)) continue;
    const diff = Math.abs(ms - nowMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

const MODEL_CATALOG: Array<{
  id: string;
  name: string;
  resolution: string;
  weight: number;
}> = [
  { id: 'meteofrance_arome_france_hd', name: 'Météo-France AROME HD', resolution: '1,3 km · France/Alpes', weight: 1.3 },
  { id: 'icon_d2', name: 'DWD ICON-D2', resolution: '2 km · Alpes/Europe centrale', weight: 1.3 },
  { id: 'meteofrance_seamless', name: 'Météo-France (AROME / ARPEGE)', resolution: '1,3–5 km · Europe', weight: 1.25 },
  { id: 'metno_seamless', name: 'MET Norway Nordic', resolution: '2,5 km · Nordique', weight: 1.25 },
  { id: 'ncep_hrrr_conus', name: 'NOAA HRRR', resolution: '3 km · Amérique du Nord', weight: 1.25 },
  { id: 'jma_seamless', name: 'JMA MSM / GSM', resolution: '5 km · Japon / Asie', weight: 1.2 },
  { id: 'ecmwf_ifs025', name: 'ECMWF IFS HRES', resolution: '9–25 km · Mondial', weight: 1.25 },
  { id: 'icon_eu', name: 'DWD ICON-EU', resolution: '7 km · Europe', weight: 1.15 },
  { id: 'icon_seamless', name: 'DWD ICON Seamless', resolution: '2–13 km · Global', weight: 1.1 },
  { id: 'gfs_seamless', name: 'NOAA GFS', resolution: '13–25 km · Mondial', weight: 1.0 },
  { id: 'ukmo_seamless', name: 'UK Met Office', resolution: '10–17 km · Mondial', weight: 1.05 },
  { id: 'gem_seamless', name: 'CMC GEM Global', resolution: '15–25 km · Mondial', weight: 1.0 },
];

function computeDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function safeFetchJson<T>(url: string, timeoutMs = 10000, forceRefresh = false): Promise<T | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      cache: forceRefresh ? 'no-store' : 'default',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchDirectOpenMeteoModelFallback(
  resort: CuratedSkiResort,
  nearbyNeighbors: Array<{ resort: CuratedSkiResort; distKm: number }>,
  forceRefresh = false
): Promise<any | null> {
  const lat = resort.latitude;
  const lon = resort.longitude;
  const altBase = Math.max(100, Math.min(4500, Math.round(resort.altitudeBase || 1200)));
  const altPeak = Math.max(altBase + 200, Math.min(4800, Math.round(resort.altitudePeak || 2500)));
  const altMid = Math.round((altBase + altPeak) / 2);

  const start100 = Math.max(200, Math.floor(altBase / 100) * 100 - 100);
  const end100 = Math.min(4800, Math.ceil(altPeak / 100) * 100 + 200);
  const totalBands = Math.floor((end100 - start100) / 100) + 1;
  const stepM = totalBands <= 22 ? 100 : 200;
  const elevSpecs: Array<{ alt: number; label: string }> = [];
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

  const mmParams = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: `surface_pressure,temperature_2m,relative_humidity_2m,freezing_level_height,snow_depth,snowfall,wind_speed_10m,cloud_cover,visibility,${soundingVars}`,
    models: Array.from(new Set(regionalModels)).join(','),
    forecast_days: '2',
    timezone: 'auto',
  });

  const clampLat = (v: number) => Math.max(-89.9, Math.min(89.9, v));
  const wrapLon = (v: number) => ((((v + 180) % 360) + 360) % 360) - 180;
  const spatialZoneSpecs = [
    { id: 'valley_floor', label: 'Fond de vallée / approche', role: 'valley_floor' as const, lat: clampLat(lat - 0.035), lon: wrapLon(lon), alt: Math.max(150, altBase - 250) },
    { id: 'sector_north', label: 'Secteur Nord / Ubac (~6 km)', role: 'sector_north' as const, lat: clampLat(lat + 0.055), lon: wrapLon(lon), alt: altMid },
    { id: 'sector_south', label: 'Secteur Sud / Adret (~6 km)', role: 'sector_south' as const, lat: clampLat(lat - 0.055), lon: wrapLon(lon), alt: altMid },
    { id: 'sector_west', label: 'Secteur Ouest (~6 km)', role: 'sector_west' as const, lat: clampLat(lat), lon: wrapLon(lon - 0.075), alt: altMid },
    { id: 'sector_east', label: 'Secteur Est (~6 km)', role: 'sector_east' as const, lat: clampLat(lat), lon: wrapLon(lon + 0.075), alt: altMid },
  ];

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

  const neighborSpecs = nearbyNeighbors.slice(0, 4).map(({ resort: r, distKm }) => ({
    id: r.id,
    name: r.name.replace(/[|;]/g, ' '),
    roleLabel: 'Vallée / station voisine',
    lat: clampLat(r.latitude),
    lon: wrapLon(r.longitude),
    altRef: Math.round(r.altitudeMid),
    distanceKm: Math.round(distKm),
  }));
  const neighborParams = new URLSearchParams({
    latitude: neighborSpecs.map((n) => n.lat.toFixed(4)).join(','),
    longitude: neighborSpecs.map((n) => n.lon.toFixed(4)).join(','),
    hourly:
      'freezing_level_height,temperature_2m,relative_humidity_2m,precipitation,surface_pressure,temperature_925hPa,geopotential_height_925hPa,temperature_850hPa,geopotential_height_850hPa,temperature_700hPa,geopotential_height_700hPa,temperature_600hPa,geopotential_height_600hPa',
    forecast_days: '1',
    timezone: 'auto',
  });

  let [peakData, baseDailyData, mmData, batchElevRaw, neighborRaw] = await Promise.all([
    safeFetchJson<any>(`https://api.open-meteo.com/v1/forecast?${peakParams.toString()}`, 12000, forceRefresh),
    safeFetchJson<any>(`https://api.open-meteo.com/v1/forecast?${baseDailyParams.toString()}`, 9000, forceRefresh),
    safeFetchJson<any>(`https://api.open-meteo.com/v1/forecast?${mmParams.toString()}`, 10000, forceRefresh),
    safeFetchJson<any>(`https://api.open-meteo.com/v1/forecast?${batchParams.toString()}`, 12000, forceRefresh),
    neighborSpecs.length > 0
      ? safeFetchJson<any>(`https://api.open-meteo.com/v1/forecast?${neighborParams.toString()}`, 10000, forceRefresh)
      : Promise.resolve(null),
  ]);

  if (!peakData) {
    const liteParams = new URLSearchParams(peakParams);
    liteParams.set('past_days', '3');
    peakData = await safeFetchJson<any>(
      `https://api.open-meteo.com/v1/forecast?${liteParams.toString()}`,
      10000,
      forceRefresh
    );
  }
  if (!peakData) return null;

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

  return {
    fetchedAt: new Date().toISOString(),
    provider: 'Open-Meteo (Direct)',
    worldZoneLabel,
    peakData,
    baseDailyData,
    multiModelData: mmData,
    elevationProfiles,
    spatialZoneProbes,
    neighborValleyRaw,
  };
}

export async function fetchMountainTelemetrySnapshot(
  resort: CuratedSkiResort,
  forceRefresh = false
): Promise<MountainTelemetrySnapshot> {
  const fetchedAt = new Date().toISOString();
  const forceSuffix = forceRefresh ? `&force=1&_t=${Date.now()}` : '';

  const nearbyNeighbors = CURATED_SKI_RESORTS.filter((r) => r.id !== resort.id)
    .map((r) => ({ resort: r, distKm: computeDistanceKm(resort.latitude, resort.longitude, r.latitude, r.longitude) }))
    .filter((entry) => entry.distKm <= 65)
    .sort((a, b) => a.distKm - b.distKm)
    .slice(0, 4);
  const nearbyCurated = nearbyNeighbors
    .map(
      ({ resort: r }) =>
        `${r.id}|${r.name.replace(/[|;]/g, ' ')}|${r.latitude.toFixed(4)}|${r.longitude.toFixed(4)}|${r.altitudeMid}`
    )
    .join(';');
  const neighborsSuffix = nearbyCurated ? `&neighbors=${encodeURIComponent(nearbyCurated)}` : '';

  const modelUrl = `/api/mountain/model?lat=${resort.latitude.toFixed(4)}&lon=${resort.longitude.toFixed(
    4
  )}&altitudeBase=${resort.altitudeBase}&altitudePeak=${resort.altitudePeak}${neighborsSuffix}${forceSuffix}`;

  const braParams = new URLSearchParams({
    massifId: resort.massifBeraId || '',
    countryCode: resort.countryCode,
    officialUrl: resort.officialBulletinUrl || 'https://meteofrance.com/meteo-montagne',
  });
  if (resort.liftradarCountry && resort.liftradarId) {
    braParams.set('liftradarCountry', resort.liftradarCountry);
    braParams.set('liftradarId', resort.liftradarId);
  }
  if (forceRefresh) {
    braParams.set('force', '1');
    braParams.set('_t', String(Date.now()));
  }

  const dpObsPromise = resort.meteoFranceStationId
    ? safeFetchJson<DpObsObservation>(
        `/api/mountain/dpobs?stationId=${encodeURIComponent(resort.meteoFranceStationId)}${forceSuffix}`,
        10000,
        forceRefresh
      )
    : Promise.resolve<DpObsObservation>({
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

  const slfPromise =
    resort.countryCode === 'CH' ||
    (resort.latitude >= 45.7 && resort.latitude <= 47.9 && resort.longitude >= 5.9 && resort.longitude <= 10.6)
      ? safeFetchJson<any>(
          `/api/mountain/slf?lat=${resort.latitude.toFixed(4)}&lon=${resort.longitude.toFixed(
            4
          )}&targetAlt=${resort.altitudePeak}&maxDistKm=5&maxAltDeltaM=300${forceSuffix}`,
          10000,
          forceRefresh
        )
      : Promise.resolve(null);

  const skiDetailParams = new URLSearchParams({
    lat: resort.latitude.toFixed(4),
    lon: resort.longitude.toFixed(4),
    name: resort.name,
  });
  if (resort.liftradarCountry && resort.liftradarId) {
    skiDetailParams.set('country', resort.liftradarCountry);
    skiDetailParams.set('id', resort.liftradarId);
  }
  if (forceRefresh) {
    skiDetailParams.set('force', '1');
    skiDetailParams.set('_t', String(Date.now()));
  }
  const skiDetailPromise = safeFetchJson<any>(
    `/api/ski-status/detail?${skiDetailParams.toString()}`,
    10000,
    forceRefresh
  );

  const webcamParams = new URLSearchParams({
    lat: resort.latitude.toFixed(4),
    lon: resort.longitude.toFixed(4),
    resortName: resort.name,
  });
  if (resort.officialWebcamsUrl) {
    webcamParams.set('officialWebcamsUrl', resort.officialWebcamsUrl);
  }
  if (resort.websiteUrl) {
    webcamParams.set('websiteUrl', resort.websiteUrl);
  }
  if (forceRefresh) {
    webcamParams.set('force', '1');
    webcamParams.set('_t', String(Date.now()));
  }

  const pistesParams = new URLSearchParams({
    lat: resort.latitude.toFixed(4),
    lon: resort.longitude.toFixed(4),
    name: resort.name,
  });
  if (resort.openskimapId) {
    pistesParams.set('openskimapId', resort.openskimapId);
  }
  if (forceRefresh) pistesParams.set('force', '1');

  const [rawModelPayload, braPayload, dpObsPayload, slfPayload, skiDetail, webcamPayload, pistesPayload] =
    await Promise.all([
      safeFetchJson<any>(modelUrl, 16000, forceRefresh),
      safeFetchJson<OfficialAvalancheBulletin>(`/api/mountain/bra?${braParams.toString()}`, 9000, forceRefresh),
      dpObsPromise,
      slfPromise,
      skiDetailPromise,
      safeFetchJson<any>(`/api/mountain/webcams?${webcamParams.toString()}`, 10000, forceRefresh),
      safeFetchJson<any>(`/api/mountain/pistes?${pistesParams.toString()}`, 12000, forceRefresh),
    ]);

  const modelPayload =
    rawModelPayload?.peakData
      ? rawModelPayload
      : (await fetchDirectOpenMeteoModelFallback(resort, nearbyNeighbors, forceRefresh)) || rawModelPayload;

  const peakData = modelPayload?.peakData || null;
  const mmData = modelPayload?.multiModelData || null;
  const elevProfiles: Array<{
    requestedElevationM: number;
    reportedElevationM: number;
    stageLabel: string;
    current: any;
  }> = Array.isArray(modelPayload?.elevationProfiles) ? modelPayload.elevationProfiles : [];

  const peakCurrent = peakData?.current || null;
  const peakHourly = peakData?.hourly || null;
  const peakDaily = peakData?.daily || null;
  const hTimes: string[] = Array.isArray(peakHourly?.time) ? peakHourly.time : [];
  const curHourIdx = findCurrentHourlyIndex(hTimes);

  const modelObservedAt: string | null =
    peakCurrent?.time || modelPayload?.fetchedAt || null;
  const modelAgeMin = computeAgeMinutes(modelObservedAt);

  // Extract temperature profiles from Open-Meteo multi-elevation requests
  const findNearestProfile = (targetAlt: number) => {
    if (elevProfiles.length === 0) return null;
    return elevProfiles.reduce((best, cur) =>
      Math.abs(cur.requestedElevationM - targetAlt) < Math.abs(best.requestedElevationM - targetAlt)
        ? cur
        : best
    );
  };

  const baseProfile = findNearestProfile(resort.altitudeBase);
  const midProfile = findNearestProfile(resort.altitudeMid);
  const peakProfile = findNearestProfile(resort.altitudePeak) || (peakCurrent ? {
    requestedElevationM: resort.altitudePeak,
    reportedElevationM: peakData?.elevation ?? resort.altitudePeak,
    stageLabel: 'Sommet du domaine',
    current: peakCurrent,
  } : null);

  const rawPeakTempC = typeof peakProfile?.current?.temperature_2m === 'number'
    ? Number(peakProfile.current.temperature_2m.toFixed(1))
    : null;
  const rawPeakRh = typeof peakProfile?.current?.relative_humidity_2m === 'number'
    ? Math.round(peakProfile.current.relative_humidity_2m)
    : null;
  const rawPeakWind = typeof peakProfile?.current?.wind_speed_10m === 'number'
    ? Math.round(peakProfile.current.wind_speed_10m)
    : null;
  const rawPeakGust = typeof peakProfile?.current?.wind_gusts_10m === 'number'
    ? Math.round(peakProfile.current.wind_gusts_10m)
    : null;
  const rawPeakWindDir = typeof peakProfile?.current?.wind_direction_10m === 'number'
    ? Math.round(peakProfile.current.wind_direction_10m)
    : null;
  const rawPrecipNow = typeof peakProfile?.current?.precipitation === 'number'
    ? Number(peakProfile.current.precipitation.toFixed(1))
    : 0;
  const rawPeakCloud = typeof peakProfile?.current?.cloud_cover === 'number'
    ? Math.round(peakProfile.current.cloud_cover)
    : null;
  const rawPeakVis = typeof peakProfile?.current?.visibility === 'number'
    ? Math.round(peakProfile.current.visibility)
    : null;
  const rawPeakQfe = typeof peakProfile?.current?.surface_pressure === 'number'
    ? Math.round(peakProfile.current.surface_pressure)
    : null;
  const rawBaseQfe = typeof baseProfile?.current?.surface_pressure === 'number'
    ? Math.round(baseProfile.current.surface_pressure)
    : null;
  const rawQnhMsl = typeof peakProfile?.current?.pressure_msl === 'number'
    ? Math.round(peakProfile.current.pressure_msl)
    : typeof peakCurrent?.pressure_msl === 'number'
    ? Math.round(peakCurrent.pressure_msl)
    : null;

  // Multi-model upper-air & surface comparison rows (only expose variables actually returned per model)
  const nwpModels: NwpModelComparisonRow[] = [];
  const mmHourly = mmData?.hourly || null;
  const mmTimes: string[] = Array.isArray(mmHourly?.time) ? mmHourly.time : [];
  const mmIdx = findCurrentHourlyIndex(mmTimes);
  const mmObservedAt = mmTimes[mmIdx] || modelObservedAt;

  const hasNonNullSeries = (arr: any): boolean =>
    Array.isArray(arr) && arr.some((v: any) => typeof v === 'number' && Number.isFinite(v));

  const mmGridElevM =
    typeof mmData?.elevation === 'number' && Number.isFinite(mmData.elevation)
      ? Math.round(mmData.elevation)
      : resort.altitudePeak;

  const modelCandidatesForIso: Array<{
    modelId: string;
    modelName: string;
    resolutionLabel?: string;
    weight?: number;
    surfaceTempC?: number | null;
    rawGridTempC?: number | null;
    nativeGridElevationM?: number | null;
    surfacePressureHpa?: number | null;
    nativeFlhM?: number | null;
    soundingLevels?: ReturnType<typeof extractOpenMeteoSoundingAt>;
  }> = [];

  if (mmHourly) {
    for (const m of MODEL_CATALOG) {
      const sdArr = mmHourly[`snow_depth_${m.id}`];
      const sfArr = mmHourly[`snowfall_${m.id}`];
      const flhArr = mmHourly[`freezing_level_height_${m.id}`];
      const tArr = mmHourly[`temperature_2m_${m.id}`];
      const spArr = mmHourly[`surface_pressure_${m.id}`];
      const wArr = mmHourly[`wind_speed_10m_${m.id}`];
      const ccArr = mmHourly[`cloud_cover_${m.id}`];
      const visArr = mmHourly[`visibility_${m.id}`];
      const mSounding = extractOpenMeteoSoundingAt(mmHourly, mmIdx, m.id);
      const hasAny =
        hasNonNullSeries(sdArr) ||
        hasNonNullSeries(tArr) ||
        hasNonNullSeries(flhArr) ||
        mSounding.length >= 2;
      if (!hasAny) continue;

      const sdVal = typeof sdArr?.[mmIdx] === 'number' ? Math.round(sdArr[mmIdx] * 100) : null;
      const rawMmTemp = typeof tArr?.[mmIdx] === 'number' ? Number(tArr[mmIdx].toFixed(1)) : null;
      const mSpVal = typeof spArr?.[mmIdx] === 'number' ? Math.round(spArr[mmIdx]) : null;
      const rawFlhVal = typeof flhArr?.[mmIdx] === 'number' && Number.isFinite(flhArr[mmIdx])
        ? Math.round(flhArr[mmIdx])
        : null;
      const wVal = typeof wArr?.[mmIdx] === 'number' ? Math.round(wArr[mmIdx]) : null;
      const ccVal = typeof ccArr?.[mmIdx] === 'number' ? Math.round(ccArr[mmIdx]) : null;
      const visVal = typeof visArr?.[mmIdx] === 'number' ? Math.round(visArr[mmIdx]) : null;

      // Project native-grid model T2m to peak elevation for consistent surface node comparison
      const dzGridToPeak = mmGridElevM - resort.altitudePeak;
      const tAdjustedPeak =
        rawMmTemp !== null ? Number((rawMmTemp + dzGridToPeak * 0.0062).toFixed(1)) : null;
      const effSurfaceSp =
        mSpVal !== null && rawPeakQfe !== null
          ? Math.min(mSpVal, rawPeakQfe)
          : rawPeakQfe ?? mSpVal ?? undefined;

      const isHyperLocalSurfaceModel =
        m.id === 'meteofrance_arome_france_hd' ||
        m.id === 'ncep_hrrr_conus' ||
        m.id === 'metno_seamless' ||
        m.id === 'jma_seamless';

      let reconciledFlh =
        rawFlhVal !== null || mSounding.length >= 2
          ? reconcileReliableIsotherm0({
              stationAltitude: resort.altitudePeak,
              temperature: tAdjustedPeak ?? rawPeakTempC ?? 0,
              relativeHumidity: rawPeakRh ?? 70,
              precipitationMm: rawPrecipNow,
              surfacePressureHpa: effSurfaceSp,
              modelFreezingHeight: rawFlhVal,
              soundingLevels: mSounding,
              isValleyEnclosed: resort.isInternalMassif,
            })
          : null;

      if (reconciledFlh === null && isHyperLocalSurfaceModel && rawMmTemp !== null) {
        reconciledFlh = Math.max(0, Math.min(6000, Math.round(mmGridElevM + rawMmTemp / 0.0062)));
      }

      if (rawFlhVal !== null || mSounding.length >= 2 || (isHyperLocalSurfaceModel && rawMmTemp !== null)) {
        modelCandidatesForIso.push({
          modelId: m.id,
          modelName: m.name,
          resolutionLabel: m.resolution,
          weight: m.weight,
          surfaceTempC: tAdjustedPeak ?? rawPeakTempC,
          rawGridTempC: rawMmTemp,
          nativeGridElevationM: mmGridElevM,
          surfacePressureHpa: effSurfaceSp ?? null,
          nativeFlhM: rawFlhVal,
          soundingLevels: mSounding,
        });
      }

      let sf24: number | null = null;
      let sf48: number | null = null;
      if (hasNonNullSeries(sfArr)) {
        const slice24 = sfArr.slice(mmIdx, mmIdx + 24).filter((v: any) => typeof v === 'number');
        const slice48 = sfArr.slice(mmIdx, mmIdx + 48).filter((v: any) => typeof v === 'number');
        if (slice24.length > 0) sf24 = Math.round(slice24.reduce((a: number, b: number) => a + b, 0));
        if (slice48.length > 0) sf48 = Math.round(slice48.reduce((a: number, b: number) => a + b, 0));
      }

      nwpModels.push({
        modelId: m.id,
        modelName: m.name,
        resolutionLabel: m.resolution,
        gridElevationM: mmGridElevM,
        snowDepthCm: sdVal,
        snowfall24hCm: sf24,
        snowfall48hCm: sf48,
        freezingLevelM: reconciledFlh,
        tempPeakC: tAdjustedPeak ?? rawMmTemp,
        windPeakKmh: wVal,
        cloudCoverPct: ccVal,
        visibilityM: visVal,
        deltaFromStationCm: null, // populated once station measurements resolved below
        availableVars: {
          snowDepth: hasNonNullSeries(sdArr),
          snowfall: hasNonNullSeries(sfArr),
          freezingLevel: rawFlhVal !== null || mSounding.length >= 2 || reconciledFlh !== null,
          cloudCover: hasNonNullSeries(ccArr),
          visibility: hasNonNullSeries(visArr),
        },
        nature: 'MODÈLE_NWP',
        observedAt: mmObservedAt,
        ageMinutes: computeAgeMinutes(mmObservedAt),
      });
    }
  }

  const mmDepths = nwpModels
    .map((m) => m.snowDepthCm)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const multiModelSnowRange =
    mmDepths.length > 0
      ? {
          minCm: Math.min(...mmDepths),
          maxCm: Math.max(...mmDepths),
          modelCount: mmDepths.length,
        }
      : null;

  // Reconcile SINGLE canonical Isotherm 0°C, Wet-Bulb 0°C, LPN, LTN via Multi-Analysis Engine
  const soundingLevels = extractOpenMeteoSoundingAt(peakHourly, curHourIdx);
  const peakFlh = typeof peakHourly?.freezing_level_height?.[curHourIdx] === 'number'
    ? peakHourly.freezing_level_height[curHourIdx]
    : null;
  const peakSpHourly = typeof peakHourly?.surface_pressure?.[curHourIdx] === 'number'
    ? peakHourly.surface_pressure[curHourIdx]
    : rawPeakQfe;

  const elevationLadderForIso = [...elevProfiles]
    .sort((a, b) => a.requestedElevationM - b.requestedElevationM)
    .map((p) => ({
      altitudeM: Math.round(p.requestedElevationM),
      tempC: Number(p.current?.temperature_2m),
      humidityPct: typeof p.current?.relative_humidity_2m === 'number' ? Math.round(p.current.relative_humidity_2m) : undefined,
      pressureHpa: typeof p.current?.surface_pressure === 'number' ? Math.round(p.current.surface_pressure) : undefined,
    }))
    .filter((pt) => Number.isFinite(pt.tempC));

  let isoAnalysis: IsothermMultiAnalysisReport | null = null;
  let iso0Val: number | null = null;
  let tw0Val: number | null = null;
  let lpnVal: number | null = null;
  let ltnVal: number | null = null;

  const sunriseMs = typeof peakDaily?.sunrise?.[0] === 'string' ? Date.parse(peakDaily.sunrise[0]) : NaN;
  const sunsetMs = typeof peakDaily?.sunset?.[0] === 'string' ? Date.parse(peakDaily.sunset[0]) : NaN;
  const obsMs = modelObservedAt ? Date.parse(modelObservedAt) : Date.now();
  const isDayNow =
    Number.isFinite(sunriseMs) && Number.isFinite(sunsetMs) && Number.isFinite(obsMs)
      ? obsMs >= sunriseMs && obsMs <= sunsetMs
      : true;

  const neighborValleys: NeighborValleyIsotherm[] = (
    Array.isArray(modelPayload?.neighborValleyRaw) ? modelPayload.neighborValleyRaw : []
  )
    .map((nv: any) => {
      const sLevels = Array.isArray(nv.soundingLevels) ? nv.soundingLevels : [];
      const nvAlt = Math.round(nv.altitudeM ?? 1500);
      const nvSurfTemp = typeof nv.surfaceTempC === 'number' ? nv.surfaceTempC : rawPeakTempC ?? 0;
      const { iso0M } = reconcileSingleModelIso0({
        stationAltitude: nvAlt,
        surfaceTempC: nvSurfTemp,
        surfacePressureHpa: nv.surfacePressureHpa ?? undefined,
        nativeFlhM: typeof nv.nativeFlhM === 'number' ? nv.nativeFlhM : null,
        soundingLevels: sLevels,
      });
      const resolvedIso0 =
        typeof iso0M === 'number' && Number.isFinite(iso0M)
          ? Math.max(0, Math.min(6000, Math.round(iso0M)))
          : typeof nv.nativeFlhM === 'number'
          ? Math.max(0, Math.min(6000, Math.round(nv.nativeFlhM)))
          : null;
      if (resolvedIso0 === null) return null;
      const nvRh = typeof nv.humidityPct === 'number' ? nv.humidityPct : 70;
      const nvPrecip = typeof nv.precipMm === 'number' ? nv.precipMm : 0;
      const nvTw0 = calculateWetBulbZero(resolvedIso0, nvSurfTemp, nvRh, nvAlt);
      const nvLpn = calculateSnowRainLimit(resolvedIso0, nvTw0, nvPrecip, nvSurfTemp, nvAlt, true);
      return {
        id: String(nv.id),
        name: String(nv.name),
        roleLabel: String(nv.roleLabel || 'Vallée voisine'),
        distanceKm: Number(nv.distanceKm || 0),
        altitudeM: nvAlt,
        iso0M: resolvedIso0,
        lpnM: nvLpn,
        deltaVsHereM: 0,
        temp850C: typeof nv.temp850C === 'number' ? nv.temp850C : null,
        surfaceTempC: typeof nv.surfaceTempC === 'number' ? nv.surfaceTempC : null,
        sourceLabel: sLevels.length >= 2 ? 'NWP sondage + gel' : 'NWP direct',
      } as NeighborValleyIsotherm;
    })
    .filter((x: NeighborValleyIsotherm | null): x is NeighborValleyIsotherm => Boolean(x));

  if (rawPeakTempC !== null) {
    isoAnalysis = analyzeIsotherm0MultiMethod({
      stationAltitude: resort.altitudePeak,
      temperature: rawPeakTempC,
      relativeHumidity: rawPeakRh ?? 70,
      precipitationMm: rawPrecipNow,
      cloudCoverPct: rawPeakCloud ?? undefined,
      surfacePressureHpa: peakSpHourly ?? undefined,
      modelFreezingHeight: peakFlh,
      soundingLevels,
      elevationLadder: elevationLadderForIso,
      isValleyEnclosed: resort.isInternalMassif,
      windSpeedKmh: rawPeakWind,
      windDirectionDeg: rawPeakWindDir,
      latitude: resort.latitude,
      isDay: isDayNow,
      worldZoneLabel: typeof modelPayload?.worldZoneLabel === 'string' ? modelPayload.worldZoneLabel : undefined,
      spatialZones: Array.isArray(modelPayload?.spatialZoneProbes) ? modelPayload.spatialZoneProbes : [],
      neighborValleys,
      modelCandidates: modelCandidatesForIso,
    });
    iso0Val = isoAnalysis.finalIso0M;
    tw0Val = isoAnalysis.wetBulbZeroM;
    lpnVal = isoAnalysis.lpnActiveM;
    ltnVal = isoAnalysis.ltnM;
  }

  // Station snow measurements (ONLY real SLF IMIS <= 5 km & <= 300 m / LiftRadar / Official BRA)
  const slfObs: SlfImisObservation | null =
    slfPayload?.available &&
    (typeof slfPayload.distanceKm !== 'number' || slfPayload.distanceKm <= 5.0) &&
    (typeof slfPayload.elevationDeltaM !== 'number' || slfPayload.elevationDeltaM === null || slfPayload.elevationDeltaM <= 300)
      ? {
          stationCode: slfPayload.stationCode,
          stationName: slfPayload.stationName,
          elevationM: slfPayload.elevationM,
          distanceKm: slfPayload.distanceKm,
          elevationDeltaM: slfPayload.elevationDeltaM ?? null,
          measureDate: slfPayload.measureDate,
          ageMinutes: slfPayload.ageMinutes,
          snowDepthCm: slfPayload.snowDepthCm,
          airTempC: slfPayload.airTempC,
          humidityPct: slfPayload.humidityPct,
          snowSurfaceTempC: slfPayload.snowSurfaceTempC,
          windSpeedKmh: slfPayload.windSpeedKmh,
          windGustKmh: slfPayload.windGustKmh,
          windDirectionDeg: slfPayload.windDirectionDeg,
        }
      : null;

  const dpObsRaw: DpObsObservation = dpObsPayload || {
    available: false,
    stationId: resort.meteoFranceStationId || null,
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
  };

  const dpObsElevDelta =
    dpObsRaw.elevationM !== null ? Math.abs(dpObsRaw.elevationM - resort.altitudeBase) : null;
  const dpObs: DpObsObservation =
    dpObsRaw.available && (dpObsElevDelta === null || dpObsElevDelta <= 300)
      ? { ...dpObsRaw, elevationDeltaM: dpObsElevDelta }
      : {
          ...dpObsRaw,
          available: false,
          elevationDeltaM: dpObsElevDelta,
          unavailableReason: 'Pas de station de mesure à proximité : on affiche le modèle.',
        };

  const stationSnowGauges: StationSnowGaugeObservation[] = [];
  if (Array.isArray(skiDetail?.snow?.stations)) {
    for (const s of skiDetail.snow.stations) {
      stationSnowGauges.push({
        name: s.name || s.label || 'Secteur station',
        elevationM:
          typeof s.elevation_m === 'number'
            ? Math.round(s.elevation_m)
            : typeof s.elevation === 'number'
            ? Math.round(s.elevation)
            : null,
        depthCm: typeof s.depth_cm === 'number' ? Math.round(s.depth_cm) : null,
        freshCm: typeof s.fresh_cm === 'number' ? Math.round(s.fresh_cm) : null,
        tempC: typeof s.temperature_c === 'number' ? Number(s.temperature_c.toFixed(1)) : null,
        condition: s.condition || null,
      });
    }
  }

  const srNeigeRaw = skiDetail?.skiradar?.neige || null;
  const liftBaseCm =
    typeof skiDetail?.snow?.valley_cm === 'number'
      ? Math.round(skiDetail.snow.valley_cm)
      : typeof skiDetail?.snow?.base_cm === 'number'
      ? Math.round(skiDetail.snow.base_cm)
      : typeof srNeigeRaw?.basCm === 'number'
      ? Math.round(srNeigeRaw.basCm)
      : null;
  const liftPeakCm =
    typeof skiDetail?.snow?.mountain_cm === 'number'
      ? Math.round(skiDetail.snow.mountain_cm)
      : typeof skiDetail?.snow?.summit_cm === 'number'
      ? Math.round(skiDetail.snow.summit_cm)
      : typeof srNeigeRaw?.hautCm === 'number'
      ? Math.round(srNeigeRaw.hautCm)
      : null;
  const liftFreshCm = typeof skiDetail?.snow?.fresh_cm === 'number' ? Math.round(skiDetail.snow.fresh_cm) : null;
  const liftCheckedAt: string | null =
    skiDetail?.checked_at || skiDetail?.fetched_at || srNeigeRaw?.releveLe || null;

  const sortedGauges = [...stationSnowGauges].filter((g) => g.depthCm !== null).sort((a, b) => (a.elevationM ?? 0) - (b.elevationM ?? 0));

  const bestBaseCm = liftBaseCm ?? (sortedGauges.length > 0 ? sortedGauges[0].depthCm : null);
  const bestPeakCm =
    liftPeakCm ??
    (slfObs && slfObs.snowDepthCm !== null ? slfObs.snowDepthCm : null) ??
    (sortedGauges.length > 0 ? sortedGauges[sortedGauges.length - 1].depthCm : null);

  const stationRefForDelta = bestPeakCm ?? bestBaseCm;
  if (stationRefForDelta !== null) {
    for (const row of nwpModels) {
      if (row.snowDepthCm !== null) {
        row.deltaFromStationCm = row.snowDepthCm - stationRefForDelta;
      }
    }
  }

  // 24h precip sum
  let precip24hVal: number | null = null;
  if (Array.isArray(peakHourly?.precipitation)) {
    const sl = peakHourly.precipitation.slice(curHourIdx, curHourIdx + 24).filter((v: any) => typeof v === 'number');
    if (sl.length > 0) precip24hVal = Number(sl.reduce((a: number, b: number) => a + b, 0).toFixed(1));
  }

  // 24h Fresh snow from NWP (peak) vs station fresh_cm
  let nwpFresh24h: number | null = null;
  if (Array.isArray(peakHourly?.snowfall)) {
    const sl = peakHourly.snowfall.slice(curHourIdx, curHourIdx + 24).filter((v: any) => typeof v === 'number');
    if (sl.length > 0) nwpFresh24h = Math.round(sl.reduce((a: number, b: number) => a + b, 0));
  }

  // 60-day Physical Mass Balance Estimate (clearly labeled DÉRIVÉ_PHYSIQUE, never disguised as a measure)
  let physicalPeakVal: number | null = null;
  let physicalMidVal: number | null = null;
  let physicalBaseVal: number | null = null;
  let physicalSweMm: number | null = null;
  let physicalBulkDensityKgM3: number | null = null;
  let sim60dPeakRes: ReturnType<typeof simulateAltitudeSnowpack60d> | null = null;
  let sim60dMidRes: ReturnType<typeof simulateAltitudeSnowpack60d> | null = null;
  let sim60dBaseRes: ReturnType<typeof simulateAltitudeSnowpack60d> | null = null;
  const dailyHistory60d: DailyPastWeatherPoint[] = [];

  if (Array.isArray(peakDaily?.time) && peakDaily.time.length >= 14) {
    const pastEndIdx = Math.max(14, peakDaily.time.length - 2);
    for (let i = 0; i < pastEndIdx; i++) {
      const tMin = peakDaily.temperature_2m_min?.[i];
      const tMax = peakDaily.temperature_2m_max?.[i];
      const pSum = peakDaily.precipitation_sum?.[i];
      if (typeof tMin === 'number' && typeof tMax === 'number' && typeof pSum === 'number') {
        dailyHistory60d.push({ tempMinC: tMin, tempMaxC: tMax, precipMm: pSum });
      }
    }
    if (dailyHistory60d.length >= 10) {
      sim60dPeakRes = simulateAltitudeSnowpack60d({
        targetAltitudeM: resort.altitudePeak,
        dailyRefTempAltitudeM: resort.altitudePeak,
        dailyHistory: dailyHistory60d,
        isInternalMassif: resort.isInternalMassif,
        latitude: resort.latitude,
      });
      sim60dMidRes = simulateAltitudeSnowpack60d({
        targetAltitudeM: resort.altitudeMid,
        dailyRefTempAltitudeM: resort.altitudePeak,
        dailyHistory: dailyHistory60d,
        isInternalMassif: resort.isInternalMassif,
        latitude: resort.latitude,
      });
      sim60dBaseRes = simulateAltitudeSnowpack60d({
        targetAltitudeM: resort.altitudeBase,
        dailyRefTempAltitudeM: resort.altitudePeak,
        dailyHistory: dailyHistory60d,
        isInternalMassif: resort.isInternalMassif,
        latitude: resort.latitude,
      });
      physicalPeakVal = sim60dPeakRes.depthCm;
      physicalMidVal = sim60dMidRes.depthCm;
      physicalBaseVal = sim60dBaseRes.depthCm;
      physicalSweMm = sim60dPeakRes.sweMm;
      physicalBulkDensityKgM3 = sim60dPeakRes.bulkDensityKgM3;
    }
  }

  // Official North/South BRA thickness map if provided by Météo-France BRA XML
  const braData: OfficialAvalancheBulletin = braPayload || {
    available: false,
    source: 'Bulletin avalanche officiel',
    regionId: resort.massifBeraId || null,
    regionName: resort.massifBeraName || resort.range,
    dangerLevel: null,
    dangerLabel: null,
    subdivision: null,
    bandRatings: [],
    problems: [],
    highlights: null,
    comment: null,
    snowpackText: null,
    northSouthSnowByAltitude: [],
    publishedAt: null,
    validFrom: null,
    validUntil: null,
    ageMinutes: null,
    officialUrl: resort.officialBulletinUrl || 'https://meteofrance.com/meteo-montagne',
    unavailableReason: 'Bulletin officiel momentanément indisponible.',
  };

  const matchOfficialBraSnow = (altM: number): { n: number | null; s: number | null } => {
    const bands = braData.northSouthSnowByAltitude || [];
    if (bands.length === 0) return { n: null, s: null };
    const nearest = bands.reduce((best, cur) =>
      Math.abs(cur.altitudeM - altM) < Math.abs(best.altitudeM - altM) ? cur : best
    );
    if (Math.abs(nearest.altitudeM - altM) <= 300) {
      return { n: nearest.northCm, s: nearest.southCm };
    }
    return { n: null, s: null };
  };

  // Vertical Elevation Profile built directly from Open-Meteo real DEM multi-altitude points (captures cold-pool inversions!)
  const sortedProfiles = [...elevProfiles].sort((a, b) => a.requestedElevationM - b.requestedElevationM);
  const verticalProfile: VerticalElevationSample[] = [];

  for (let i = 0; i < sortedProfiles.length; i++) {
    const p = sortedProfiles[i];
    const c = p.current;
    const altM = Math.round(p.requestedElevationM);
    const tC = typeof c.temperature_2m === 'number' ? Number(c.temperature_2m.toFixed(1)) : null;
    const rh = typeof c.relative_humidity_2m === 'number' ? Math.round(c.relative_humidity_2m) : null;
    const tdC =
      typeof c.dew_point_2m === 'number'
        ? Number(c.dew_point_2m.toFixed(1))
        : tC !== null && rh !== null
        ? Number(computeDewPointC(tC, rh).toFixed(1))
        : null;
    const twC = tC !== null && rh !== null ? Number(computeWetBulbTempC(tC, rh).toFixed(1)) : null;
    const pMm = typeof c.precipitation === 'number' ? Number(c.precipitation.toFixed(1)) : 0;
    const sfCmH = typeof c.snowfall === 'number' ? Number(c.snowfall.toFixed(1)) : null;
    const sdCm = typeof c.snow_depth === 'number' ? Math.round(c.snow_depth * 100) : null;

    let localLapse: number | null = null;
    let isInv = false;
    if (i > 0 && tC !== null) {
      const prev = verticalProfile[i - 1];
      const dz = altM - prev.altitudeM;
      if (dz > 20 && prev.tempC !== null) {
        localLapse = Number((((tC - prev.tempC) / dz) * 100).toFixed(2));
        isInv = localLapse > 0.05;
      }
    }

    const nsBra = matchOfficialBraSnow(altM);

    const windSpd = typeof c.wind_speed_10m === 'number' ? Math.round(c.wind_speed_10m) : null;
    const windDir = typeof c.wind_direction_10m === 'number' ? Math.round(c.wind_direction_10m) : null;
    const matchedGauge = stationSnowGauges.find(
      (g) => g.elevationM !== null && g.depthCm !== null && Math.abs(g.elevationM - altM) <= 85
    );
    const holding = computeGroundHoldingForAltitude({
      altitudeM: altM,
      tempC: tC,
      wetBulbC: twC,
      windSpeedKmh: windSpd,
      lpnM: lpnVal,
      ltnM: ltnVal,
      iso0M: iso0Val,
    });

    verticalProfile.push({
      altitudeM: altM,
      stageLabel: p.stageLabel,
      source: modelPayload?.provider || 'Open-Meteo (paramètre elevation)',
      nature: 'MODÈLE_NWP',
      tempC: tC,
      wetBulbC: twC,
      dewPointC: tdC,
      humidityPct: rh,
      windSpeedKmh: windSpd,
      windGustKmh: typeof c.wind_gusts_10m === 'number' ? Math.round(c.wind_gusts_10m) : null,
      windDirectionDeg: windDir,
      windCardinal: formatCardinalFr(windDir),
      windChillC: computeWindChillC(tC, windSpd),
      cloudCoverPct: typeof c.cloud_cover === 'number' ? Math.round(c.cloud_cover) : null,
      visibilityM: typeof c.visibility === 'number' ? Math.round(c.visibility) : null,
      localLapseRateCPer100m: localLapse,
      isInversionLayer: isInv,
      precipPhaseLabel:
        tC !== null && twC !== null ? buildPhaseLabel(tC, twC, pMm) : 'N/D',
      groundHoldingLabel: holding.label,
      groundHoldingTone: holding.tone,
      snowDepthModelCm: sdCm,
      precipitationMmH: pMm,
      snowfallCmH: sfCmH,
      pressureQfeHpa: typeof c.surface_pressure === 'number' ? Math.round(c.surface_pressure) : null,
      stationGaugeCm: matchedGauge?.depthCm ?? null,
      officialNorthSnowCm: nsBra.n,
      officialSouthSnowCm: nsBra.s,
    });
  }

  // Append higher radiosonde levels above peak crest if higher than top profile
  const maxProfileAlt = verticalProfile.length > 0 ? verticalProfile[verticalProfile.length - 1].altitudeM : resort.altitudePeak;
  for (const pt of soundingLevels) {
    const z = Math.round(pt.geopotentialMeters);
    if (z > maxProfileAlt + 250 && z <= 5500) {
      const prev = verticalProfile[verticalProfile.length - 1];
      const dz = z - prev.altitudeM;
      const tC = Number(pt.tempC.toFixed(1));
      const localLapse = dz > 50 && prev.tempC !== null ? Number((((tC - prev.tempC) / dz) * 100).toFixed(2)) : null;
      verticalProfile.push({
        altitudeM: z,
        stageLabel: `Atmosphère libre ${pt.pressureHpa} hPa`,
        source: 'Radiosondage Open-Meteo',
        nature: 'MODÈLE_NWP',
        tempC: tC,
        wetBulbC: Number(computeWetBulbTempC(tC, 65).toFixed(1)),
        dewPointC: null,
        humidityPct: null,
        windSpeedKmh: null,
        windGustKmh: null,
        windDirectionDeg: null,
        localLapseRateCPer100m: localLapse,
        isInversionLayer: localLapse !== null && localLapse > 0.05,
        precipPhaseLabel: tC <= 0 ? 'Air libre < 0 °C' : 'Air libre > 0 °C',
        snowDepthModelCm: null,
        officialNorthSnowCm: null,
        officialSouthSnowCm: null,
      });
    }
  }

  // Évaluateur horaire unifié (LPN + température + partition neige/pluie Bas / Milieu / Sommet)
  type HourlyAltitudeEval = {
    slotIso: number | null;
    slotTw: number | null;
    slotLpn: number | null;
    slotLtn: number | null;
    tBaseH: number | null;
    tMidH: number | null;
    tPeakH: number | null;
    pH: number;
    sfH: number | null;
    partition: ColumnPrecipPartition;
  };
  const hourlyEvalCache = new Map<number, HourlyAltitudeEval>();
  const altSpanResort = resort.altitudePeak - resort.altitudeBase;
  const midSpanResort = resort.altitudePeak - resort.altitudeMid;

  const evaluateHourlyAltitude = (hi: number): HourlyAltitudeEval => {
    const cached = hourlyEvalCache.get(hi);
    if (cached) return cached;

    const tPeakH =
      typeof peakHourly?.temperature_2m?.[hi] === 'number'
        ? Number(peakHourly.temperature_2m[hi].toFixed(1))
        : null;
    const rhH =
      typeof peakHourly?.relative_humidity_2m?.[hi] === 'number'
        ? Number(peakHourly.relative_humidity_2m[hi])
        : 70;
    const pH =
      typeof peakHourly?.precipitation?.[hi] === 'number'
        ? Number(peakHourly.precipitation[hi].toFixed(1))
        : 0;
    const sfH =
      typeof peakHourly?.snowfall?.[hi] === 'number'
        ? Number(peakHourly.snowfall[hi].toFixed(1))
        : null;

    let slotIso: number | null = null;
    let slotTw: number | null = null;
    let slotLpn: number | null = null;
    let slotLtn: number | null = null;

    if (hi === curHourIdx && iso0Val !== null && lpnVal !== null) {
      slotIso = iso0Val;
      slotTw = tw0Val;
      slotLpn = lpnVal;
      slotLtn = ltnVal;
    } else if (tPeakH !== null) {
      const hFlh =
        typeof peakHourly?.freezing_level_height?.[hi] === 'number'
          ? peakHourly.freezing_level_height[hi]
          : null;
      const hSp =
        typeof peakHourly?.surface_pressure?.[hi] === 'number'
          ? peakHourly.surface_pressure[hi]
          : peakSpHourly ?? undefined;

      const slotMmIsos: number[] = [];
      if (hi >= curHourIdx && hi < curHourIdx + 48 && mmHourly) {
        const hPrefix = String(hTimes[hi] || '').slice(0, 13);
        const mmMatchIdx = hPrefix ? mmTimes.findIndex((mt) => mt.startsWith(hPrefix)) : -1;
        if (mmMatchIdx >= 0) {
          for (const m of MODEL_CATALOG) {
            const mSnd = extractOpenMeteoSoundingAt(mmHourly, mmMatchIdx, m.id);
            const mFlhVal =
              typeof mmHourly[`freezing_level_height_${m.id}`]?.[mmMatchIdx] === 'number'
                ? mmHourly[`freezing_level_height_${m.id}`][mmMatchIdx]
                : null;
            if (mFlhVal !== null || mSnd.length >= 2) {
              const mIso = reconcileReliableIsotherm0({
                stationAltitude: resort.altitudePeak,
                temperature: tPeakH,
                relativeHumidity: rhH,
                precipitationMm: pH,
                surfacePressureHpa: hSp,
                modelFreezingHeight: mFlhVal,
                soundingLevels: mSnd,
                isValleyEnclosed: resort.isInternalMassif,
              });
              if (Number.isFinite(mIso)) slotMmIsos.push(mIso);
            }
          }
        }
      }

      slotIso = reconcileReliableIsotherm0({
        stationAltitude: resort.altitudePeak,
        temperature: tPeakH,
        relativeHumidity: rhH,
        precipitationMm: pH,
        surfacePressureHpa: hSp,
        modelFreezingHeight: hFlh,
        soundingLevels: extractOpenMeteoSoundingAt(peakHourly, hi),
        multiModelIso0s: slotMmIsos,
        isValleyEnclosed: resort.isInternalMassif,
      });
      slotTw = calculateWetBulbZero(slotIso, tPeakH, rhH, resort.altitudePeak);
      slotLpn = calculateSnowRainLimit(
        slotIso,
        slotTw,
        pH,
        tPeakH,
        resort.altitudePeak,
        resort.isInternalMassif
      );
      slotLtn = calculateGroundSnowLimit(slotLpn, slotIso);
    }

    const lapseEst = pH >= 0.3 ? 0.0057 : 0.0062;
    const tBaseH = tPeakH !== null ? Number((tPeakH + altSpanResort * lapseEst).toFixed(1)) : null;
    const tMidH = tPeakH !== null ? Number((tPeakH + midSpanResort * lapseEst).toFixed(1)) : null;

    const partition = partitionColumnAtBaseMidPeak({
      altBaseM: resort.altitudeBase,
      altMidM: resort.altitudeMid,
      altPeakM: resort.altitudePeak,
      precipMm: pH,
      modelPeakSnowfallCm: sfH,
      tempBaseC: tBaseH,
      tempMidC: tMidH,
      tempPeakC: tPeakH,
      lpnM: slotLpn,
    });

    const result: HourlyAltitudeEval = {
      slotIso,
      slotTw,
      slotLpn,
      slotLtn,
      tBaseH,
      tMidH,
      tPeakH,
      pH,
      sfH,
      partition,
    };
    hourlyEvalCache.set(hi, result);
    return result;
  };

  // Timeline 24h heure par heure (24 points horaires garantis ancrés sur le référentiel unique)
  const timeline24h: Timeline24hSlot[] = [];
  if (peakHourly && hTimes.length > curHourIdx) {
    const endIdx = Math.min(hTimes.length, curHourIdx + 24);
    for (let i = curHourIdx; i < endIdx; i += 1) {
      const ev = evaluateHourlyAltitude(i);
      const wH =
        typeof peakHourly.wind_speed_10m?.[i] === 'number'
          ? Math.round(peakHourly.wind_speed_10m[i])
          : null;
      const wgH =
        typeof peakHourly.wind_gusts_10m?.[i] === 'number'
          ? Math.round(peakHourly.wind_gusts_10m[i])
          : null;
      const ccH =
        typeof peakHourly.cloud_cover?.[i] === 'number'
          ? Math.round(peakHourly.cloud_cover[i])
          : null;
      const visH =
        typeof peakHourly.visibility?.[i] === 'number'
          ? Math.round(peakHourly.visibility[i])
          : null;

      const parsedMs = Date.parse(hTimes[i]);
      const formattedSlot = Number.isFinite(parsedMs)
        ? new Date(parsedMs).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
        : '—';

      timeline24h.push({
        isoTime: hTimes[i],
        slotLabel: i === curHourIdx ? 'Actuel' : formattedSlot,
        isoZeroM: ev.slotIso,
        wetBulbZeroM: ev.slotTw,
        lpnM: ev.slotLpn,
        ltnM: ev.slotLtn,
        tempBaseC: ev.tBaseH,
        tempMidC: ev.tMidH,
        tempPeakC: ev.tPeakH,
        precipMm: ev.pH,
        snowfallCm: Number(ev.partition.peak.snowCm.toFixed(1)),
        snowfallBaseCm: Number(ev.partition.base.snowCm.toFixed(1)),
        snowfallMidCm: Number(ev.partition.mid.snowCm.toFixed(1)),
        snowfallPeakCm: Number(ev.partition.peak.snowCm.toFixed(1)),
        rainBaseMm: Number(ev.partition.base.rainMm.toFixed(1)),
        rainMidMm: Number(ev.partition.mid.rainMm.toFixed(1)),
        rainPeakMm: Number(ev.partition.peak.rainMm.toFixed(1)),
        phaseBase: ev.partition.base.phase,
        phaseMid: ev.partition.mid.phase,
        phasePeak: ev.partition.peak.phase,
        windPeakKmh: wH,
        windGustKmh: wgH,
        cloudCoverPct: ccH,
        visibilityM: visH,
      });
    }
  }

  // Cumuls attendus sur 24h, 48h et 7 jours par étage altitudinal (Bas / Milieu / Sommet)
  let expectedAccumulation: ExpectedAltitudeAccumulation | null = null;
  if (peakHourly && hTimes.length > curHourIdx) {
    const buildHorizon = (hours: 24 | 48 | 168) => {
      const endH = Math.min(hTimes.length, curHourIdx + hours);
      const partitions: ColumnPrecipPartition[] = [];
      const wetLpns: number[] = [];
      const allLpns: number[] = [];
      for (let hi = curHourIdx; hi < endH; hi++) {
        const hasPrecip =
          (typeof peakHourly.precipitation?.[hi] === 'number' && peakHourly.precipitation[hi] >= 0.05) ||
          (typeof peakHourly.snowfall?.[hi] === 'number' && peakHourly.snowfall[hi] >= 0.05);
        if (hours <= 48 || hasPrecip || hi % 3 === 0) {
          const ev = evaluateHourlyAltitude(hi);
          partitions.push(ev.partition);
          if (ev.slotLpn !== null) {
            allLpns.push(ev.slotLpn);
            if (ev.partition.waterEqMm >= 0.08) wetLpns.push(ev.slotLpn);
          }
        }
      }
      const lpnList = wetLpns.length > 0 ? wetLpns : allLpns;
      return buildExpectedHorizonAccumulation({
        horizonHours: hours,
        altBaseM: resort.altitudeBase,
        altMidM: resort.altitudeMid,
        altPeakM: resort.altitudePeak,
        slots: partitions,
        lpnMinM: lpnList.length > 0 ? Math.min(...lpnList) : lpnVal,
        lpnMaxM: lpnList.length > 0 ? Math.max(...lpnList) : lpnVal,
      });
    };

    expectedAccumulation = {
      next24h: buildHorizon(24),
      next48h: buildHorizon(48),
      next7d: buildHorizon(168),
    };
  }

  // 7-day honest ski forecast built strictly from Open-Meteo daily peak + daily base + hourly LPN/snow/rain partition
  const forecast7d: DailyForecast7dItem[] = [];
  const baseDaily = modelPayload?.baseDailyData?.daily || null;
  const todayIso = new Date().toISOString().slice(0, 10);
  if (Array.isArray(peakDaily?.time)) {
    const startForecastIdx = Math.max(
      0,
      peakDaily.time.findIndex((d: string) => d >= todayIso)
    );
    const endForecastIdx = Math.min(peakDaily.time.length, startForecastIdx + 7);
    for (let idx = startForecastIdx; idx < endForecastIdx; idx++) {
      const dateIso: string = peakDaily.time[idx];
      const baseIdx = Array.isArray(baseDaily?.time)
        ? baseDaily.time.indexOf(dateIso)
        : -1;

      const dayHourlyIdxs: number[] = [];
      for (let hi = 0; hi < hTimes.length; hi++) {
        if (String(hTimes[hi]).startsWith(dateIso)) dayHourlyIdxs.push(hi);
      }

      const dayLpns: number[] = [];
      const dayWetLpns: number[] = [];
      const dayClouds: number[] = [];
      const dayVis: number[] = [];
      const dayPartitions: ColumnPrecipPartition[] = [];

      for (const hi of dayHourlyIdxs) {
        if (typeof peakHourly?.cloud_cover?.[hi] === 'number') {
          dayClouds.push(peakHourly.cloud_cover[hi]);
        }
        if (typeof peakHourly?.visibility?.[hi] === 'number') {
          dayVis.push(peakHourly.visibility[hi]);
        }
        const hasPrecip =
          (typeof peakHourly?.precipitation?.[hi] === 'number' && peakHourly.precipitation[hi] >= 0.05) ||
          (typeof peakHourly?.snowfall?.[hi] === 'number' && peakHourly.snowfall[hi] >= 0.05);
        if (hasPrecip || hi % 3 === 0 || hi === curHourIdx) {
          const ev = evaluateHourlyAltitude(hi);
          dayPartitions.push(ev.partition);
          if (ev.slotLpn !== null) {
            dayLpns.push(ev.slotLpn);
            if (ev.partition.waterEqMm >= 0.08) dayWetLpns.push(ev.slotLpn);
          }
        }
      }

      const dayAcc = buildExpectedHorizonAccumulation({
        horizonHours: 24,
        altBaseM: resort.altitudeBase,
        altMidM: resort.altitudeMid,
        altPeakM: resort.altitudePeak,
        slots: dayPartitions,
        lpnMinM: dayWetLpns.length > 0 ? Math.min(...dayWetLpns) : dayLpns.length > 0 ? Math.min(...dayLpns) : null,
        lpnMaxM: dayWetLpns.length > 0 ? Math.max(...dayWetLpns) : dayLpns.length > 0 ? Math.max(...dayLpns) : null,
      });

      const tMinB =
        baseIdx >= 0 && typeof baseDaily?.temperature_2m_min?.[baseIdx] === 'number'
          ? Number(baseDaily.temperature_2m_min[baseIdx].toFixed(1))
          : null;
      const tMaxB =
        baseIdx >= 0 && typeof baseDaily?.temperature_2m_max?.[baseIdx] === 'number'
          ? Number(baseDaily.temperature_2m_max[baseIdx].toFixed(1))
          : null;
      const tMinP =
        typeof peakDaily.temperature_2m_min?.[idx] === 'number'
          ? Number(peakDaily.temperature_2m_min[idx].toFixed(1))
          : null;
      const tMaxP =
        typeof peakDaily.temperature_2m_max?.[idx] === 'number'
          ? Number(peakDaily.temperature_2m_max[idx].toFixed(1))
          : null;
      const midWeight =
        altSpanResort > 0 ? (resort.altitudeMid - resort.altitudeBase) / altSpanResort : 0.5;
      const tMinMid =
        tMinB !== null && tMinP !== null
          ? Number((tMinB + (tMinP - tMinB) * midWeight).toFixed(1))
          : null;
      const tMaxMid =
        tMaxB !== null && tMaxP !== null
          ? Number((tMaxB + (tMaxP - tMaxB) * midWeight).toFixed(1))
          : null;

      const windDirDom =
        typeof peakDaily.wind_direction_10m_dominant?.[idx] === 'number'
          ? Math.round(peakDaily.wind_direction_10m_dominant[idx])
          : null;
      const sunSec = peakDaily.sunshine_duration?.[idx];
      const daySec = peakDaily.daylight_duration?.[idx];

      const parsedDateMs = Date.parse(`${dateIso}T12:00:00Z`);
      const dayLabel =
        idx === startForecastIdx
          ? 'Aujourd’hui'
          : idx === startForecastIdx + 1
          ? 'Demain'
          : Number.isFinite(parsedDateMs)
          ? new Date(parsedDateMs).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })
          : dateIso;

      const dailyFallbackSnow =
        typeof peakDaily.snowfall_sum?.[idx] === 'number'
          ? Number(peakDaily.snowfall_sum[idx].toFixed(1))
          : null;
      const dailyFallbackPrecip =
        typeof peakDaily.precipitation_sum?.[idx] === 'number'
          ? Number(peakDaily.precipitation_sum[idx].toFixed(1))
          : null;

      forecast7d.push({
        dateIso,
        dayLabel,
        tempMinBaseC: tMinB,
        tempMaxBaseC: tMaxB,
        tempMinMidC: tMinMid,
        tempMaxMidC: tMaxMid,
        tempMinPeakC: tMinP,
        tempMaxPeakC: tMaxP,
        snowfallPeakCm:
          dayPartitions.length > 0 ? dayAcc.peak.snowCm : dailyFallbackSnow,
        snowfallMidCm: dayPartitions.length > 0 ? dayAcc.mid.snowCm : null,
        snowfallBaseCm: dayPartitions.length > 0 ? dayAcc.base.snowCm : null,
        rainPeakMm: dayPartitions.length > 0 ? dayAcc.peak.rainMm : null,
        rainMidMm: dayPartitions.length > 0 ? dayAcc.mid.rainMm : null,
        rainBaseMm: dayPartitions.length > 0 ? dayAcc.base.rainMm : dailyFallbackPrecip,
        precipSumMm:
          dailyFallbackPrecip ?? (dayPartitions.length > 0 ? dayAcc.totalWaterEqMm : null),
        windSpeedMaxKmh:
          typeof peakDaily.wind_speed_10m_max?.[idx] === 'number'
            ? Math.round(peakDaily.wind_speed_10m_max[idx])
            : null,
        windGustMaxKmh:
          typeof peakDaily.wind_gusts_10m_max?.[idx] === 'number'
            ? Math.round(peakDaily.wind_gusts_10m_max[idx])
            : null,
        windDirectionDeg: windDirDom,
        windCardinal: formatCardinalFr(windDirDom),
        sunshineHours: typeof sunSec === 'number' ? Number((sunSec / 3600).toFixed(1)) : null,
        daylightHours: typeof daySec === 'number' ? Number((daySec / 3600).toFixed(1)) : null,
        cloudCoverMeanPct:
          dayClouds.length > 0
            ? Math.round(dayClouds.reduce((a, b) => a + b, 0) / dayClouds.length)
            : null,
        visibilityMinM: dayVis.length > 0 ? Math.round(Math.min(...dayVis)) : null,
        lpnMinM: dayLpns.length > 0 ? Math.min(...dayLpns) : null,
        lpnMaxM: dayLpns.length > 0 ? Math.max(...dayLpns) : null,
        uvIndexMax:
          typeof peakDaily.uv_index_max?.[idx] === 'number'
            ? Number(peakDaily.uv_index_max[idx].toFixed(1))
            : null,
        sunriseIso: peakDaily.sunrise?.[idx] || null,
        sunsetIso: peakDaily.sunset?.[idx] || null,
      });
    }
  }

  // Domain operations (LiftRadar + SkiRadar + Lumiplan reconciled slope/lift counts, km & difficulty buckets)
  const srStatutLower = String(srNeigeRaw?.statut || '').toLowerCase();
  const srHasOpenCounts =
    (typeof srNeigeRaw?.pistesOuvertes === 'number' && srNeigeRaw.pistesOuvertes > 0) ||
    (typeof srNeigeRaw?.remonteesOuvertes === 'number' && srNeigeRaw.remonteesOuvertes > 0);
  const rawOpsStatus: 'open' | 'closed' | 'no_report' =
    skiDetail?.status === 'open' || skiDetail?.status === 'closed' ? skiDetail.status : 'no_report';
  const opsStatus: 'open' | 'closed' | 'no_report' =
    rawOpsStatus === 'open'
      ? 'open'
      : srHasOpenCounts || /ouvert|partiel|open/.test(srStatutLower)
      ? 'open'
      : rawOpsStatus === 'closed'
      ? 'closed'
      : /ferm|closed/.test(srStatutLower)
      ? 'closed'
      : 'no_report';
  const opsLabel =
    opsStatus === 'open'
      ? 'Domaine ouvert'
      : opsStatus === 'closed'
      ? 'Domaine fermé'
      : 'Non publié par l’exploitant';

  const rawSlopesList = Array.isArray(skiDetail?.details?.slopes) ? skiDetail.details.slopes : [];
  const rawLiftsList = Array.isArray(skiDetail?.details?.lifts) ? skiDetail.details.lifts : [];

  const individualSlopes: NonNullable<MountainTelemetrySnapshot['domainOperations']['individualSlopes']> = rawSlopesList.map((s: any, idx: number) => {
    const rawLength =
      typeof s.lengthM === 'number'
        ? s.lengthM
        : typeof s.length_m === 'number'
        ? s.length_m
        : typeof s.map_length_m === 'number'
        ? s.map_length_m
        : null;
    const rawBottom =
      typeof s.bottomM === 'number'
        ? s.bottomM
        : typeof s.bottom_m === 'number'
        ? s.bottom_m
        : typeof s.map_bottom_m === 'number'
        ? s.map_bottom_m
        : null;
    const rawTop =
      typeof s.topM === 'number'
        ? s.topM
        : typeof s.top_m === 'number'
        ? s.top_m
        : typeof s.map_top_m === 'number'
        ? s.map_top_m
        : null;
    const rawStatus: 'open' | 'closed' | 'unknown' =
      s.status === 'open'
        ? 'open'
        : s.status === 'closed' || opsStatus === 'closed'
        ? 'closed'
        : 'unknown';
    return {
      id: String(s.id || `slope-${idx}`),
      name: String(s.name || `Piste ${idx + 1}`),
      difficulty: s.difficulty ? String(s.difficulty) : null,
      colour: s.colour ? String(s.colour) : null,
      status: rawStatus,
      lengthM: rawLength !== null ? Math.round(rawLength) : null,
      bottomM: rawBottom !== null ? Math.round(rawBottom) : null,
      topM: rawTop !== null ? Math.round(rawTop) : null,
    };
  });

  const individualLifts: NonNullable<MountainTelemetrySnapshot['domainOperations']['individualLifts']> = rawLiftsList.map((l: any, idx: number) => {
    const rawLength =
      typeof l.lengthM === 'number'
        ? l.lengthM
        : typeof l.length_m === 'number'
        ? l.length_m
        : typeof l.map_length_m === 'number'
        ? l.map_length_m
        : null;
    const rawBottom =
      typeof l.bottomM === 'number'
        ? l.bottomM
        : typeof l.bottom_m === 'number'
        ? l.bottom_m
        : typeof l.map_bottom_m === 'number'
        ? l.map_bottom_m
        : null;
    const rawTop =
      typeof l.topM === 'number'
        ? l.topM
        : typeof l.top_m === 'number'
        ? l.top_m
        : typeof l.map_top_m === 'number'
        ? l.map_top_m
        : null;
    const rawStatus: 'open' | 'closed' | 'unknown' =
      l.status === 'open'
        ? 'open'
        : l.status === 'closed' || opsStatus === 'closed'
        ? 'closed'
        : 'unknown';
    return {
      id: String(l.id || `lift-${idx}`),
      name: String(l.name || `Remontée ${idx + 1}`),
      type: l.type ? String(l.type) : null,
      status: rawStatus,
      hours: typeof l.hours === 'string' && l.hours.trim() ? l.hours.trim() : null,
      statusDetail:
        typeof l.statusDetail === 'string'
          ? (l.statusDetail as any)
          : null,
      officialWaitMin:
        typeof l.officialWaitMin === 'number' && Number.isFinite(l.officialWaitMin)
          ? Math.round(l.officialWaitMin)
          : null,
      lengthM: rawLength !== null ? Math.round(rawLength) : null,
      bottomM: rawBottom !== null ? Math.round(rawBottom) : null,
      topM: rawTop !== null ? Math.round(rawTop) : null,
    };
  });

  // Reconcile slope/lift counts & km from detailed list & difficulty buckets when LiftRadar omits aggregates
  const classifySlopeBucket = (s: { difficulty: string | null; colour: string | null }): 'easy' | 'intermediate' | 'difficult' | 'other' => {
    const c = (s.colour || '').toLowerCase();
    const d = (s.difficulty || '').toLowerCase();
    if (c === 'green' || c === 'blue' || d === 'novice' || d === 'easy') return 'easy';
    if (c === 'red' || d === 'intermediate') return 'intermediate';
    if (c === 'black' || d === 'advanced' || d === 'expert' || d === 'difficult') return 'difficult';
    return 'other';
  };

  let reconciledDiff: MountainTelemetrySnapshot['domainOperations']['slopesByDifficulty'] = skiDetail?.slopes_by_difficulty
    ? {
        easy: skiDetail.slopes_by_difficulty.easy ?? null,
        intermediate: skiDetail.slopes_by_difficulty.intermediate ?? null,
        difficult: skiDetail.slopes_by_difficulty.difficult ?? null,
        other: skiDetail.slopes_by_difficulty.other ?? skiDetail.slopes_by_difficulty.ski_route ?? null,
      }
    : null;

  if (!reconciledDiff && srNeigeRaw?.pistesParNiveau) {
    const pn = srNeigeRaw.pistesParNiveau;
    if (pn.vertes || pn.bleues || pn.rouges || pn.noires) {
      reconciledDiff = {
        easy:
          pn.vertes || pn.bleues
            ? {
                open: (pn.vertes?.ouvertes ?? 0) + (pn.bleues?.ouvertes ?? 0),
                total: (pn.vertes?.total ?? 0) + (pn.bleues?.total ?? 0),
                open_km: null,
                total_km: null,
              }
            : null,
        intermediate: pn.rouges
          ? { open: pn.rouges.ouvertes ?? 0, total: pn.rouges.total ?? 0, open_km: null, total_km: null }
          : null,
        difficult: pn.noires
          ? { open: pn.noires.ouvertes ?? 0, total: pn.noires.total ?? 0, open_km: null, total_km: null }
          : null,
        other: null,
      };
    }
  }

  if (individualSlopes.length > 0) {
    const buckets: Record<'easy' | 'intermediate' | 'difficult' | 'other', { open: number; total: number; openM: number; totalM: number }> = {
      easy: { open: 0, total: 0, openM: 0, totalM: 0 },
      intermediate: { open: 0, total: 0, openM: 0, totalM: 0 },
      difficult: { open: 0, total: 0, openM: 0, totalM: 0 },
      other: { open: 0, total: 0, openM: 0, totalM: 0 },
    };
    for (const s of individualSlopes) {
      const b = classifySlopeBucket(s);
      buckets[b].total += 1;
      if (s.lengthM) buckets[b].totalM += s.lengthM;
      if (s.status === 'open') {
        buckets[b].open += 1;
        if (s.lengthM) buckets[b].openM += s.lengthM;
      }
    }
    const mergeBucket = (key: 'easy' | 'intermediate' | 'difficult' | 'other') => {
      const existing = reconciledDiff?.[key];
      const b = buckets[key];
      if (!existing && b.total === 0) return null;
      const open = existing?.open ?? b.open;
      const total = existing?.total ?? b.total;
      const openKm =
        typeof existing?.open_km === 'number'
          ? existing.open_km
          : b.openM > 0 || open === 0
          ? Number((b.openM / 1000).toFixed(1))
          : null;
      const totalKm =
        typeof existing?.total_km === 'number'
          ? existing.total_km
          : b.totalM > 0
          ? Number((b.totalM / 1000).toFixed(1))
          : null;
      return { open, total, open_km: openKm, total_km: totalKm };
    };
    reconciledDiff = {
      easy: mergeBucket('easy'),
      intermediate: mergeBucket('intermediate'),
      difficult: mergeBucket('difficult'),
      other: mergeBucket('other'),
    };
  } else if (opsStatus === 'closed' && !reconciledDiff && pistesPayload?.summary?.downhillByDifficulty) {
    const osmD = pistesPayload.summary.downhillByDifficulty;
    const easyTot = (osmD.green?.count ?? 0) + (osmD.blue?.count ?? 0);
    const easyKm = Number(((osmD.green?.lengthKm ?? 0) + (osmD.blue?.lengthKm ?? 0)).toFixed(1));
    const redTot = osmD.red?.count ?? 0;
    const redKm = Number((osmD.red?.lengthKm ?? 0).toFixed(1));
    const blackTot = osmD.black?.count ?? 0;
    const blackKm = Number((osmD.black?.lengthKm ?? 0).toFixed(1));
    reconciledDiff = {
      easy: easyTot > 0 ? { open: 0, total: easyTot, open_km: 0, total_km: easyKm } : null,
      intermediate: redTot > 0 ? { open: 0, total: redTot, open_km: 0, total_km: redKm } : null,
      difficult: blackTot > 0 ? { open: 0, total: blackTot, open_km: 0, total_km: blackKm } : null,
      other: null,
    };
  }

  let slopesOpen =
    typeof skiDetail?.slopes?.open === 'number'
      ? skiDetail.slopes.open
      : typeof srNeigeRaw?.pistesOuvertes === 'number'
      ? srNeigeRaw.pistesOuvertes
      : opsStatus === 'closed'
      ? 0
      : individualSlopes.length > 0
      ? individualSlopes.filter((s) => s.status === 'open').length
      : null;

  const slopesTotal =
    typeof skiDetail?.slopes?.total === 'number'
      ? skiDetail.slopes.total
      : typeof srNeigeRaw?.pistesTotal === 'number'
      ? srNeigeRaw.pistesTotal
      : individualSlopes.length > 0
      ? individualSlopes.length
      : null;

  if (opsStatus === 'closed' && slopesTotal !== null && slopesOpen === null) {
    slopesOpen = 0;
  }

  const diffOpenKmSum = reconciledDiff
    ? ['easy', 'intermediate', 'difficult', 'other'].reduce((acc, k) => {
        const b = (reconciledDiff as any)?.[k];
        return typeof b?.open_km === 'number' ? acc + b.open_km : acc;
      }, 0)
    : 0;
  const hasAnyDiffOpenKm = Boolean(
    reconciledDiff &&
      ['easy', 'intermediate', 'difficult', 'other'].some(
        (k) => typeof (reconciledDiff as any)?.[k]?.open_km === 'number'
      )
  );
  const slopesOpenMFromList = individualSlopes
    .filter((s) => s.status === 'open' && typeof s.lengthM === 'number')
    .reduce((acc, s) => acc + (s.lengthM || 0), 0);
  const slopesTotalMFromList = individualSlopes
    .filter((s) => typeof s.lengthM === 'number')
    .reduce((acc, s) => acc + (s.lengthM || 0), 0);

  let openKm: number | null =
    typeof skiDetail?.slopes?.open_km === 'number'
      ? Number(skiDetail.slopes.open_km.toFixed(1))
      : opsStatus === 'closed' || slopesOpen === 0
      ? 0
      : hasAnyDiffOpenKm && diffOpenKmSum > 0
      ? Number(diffOpenKmSum.toFixed(1))
      : slopesOpenMFromList > 0
      ? Number((slopesOpenMFromList / 1000).toFixed(1))
      : null;

  const totalKm: number | null =
    typeof skiDetail?.slopes?.total_km === 'number'
      ? Number(skiDetail.slopes.total_km.toFixed(1))
      : slopesTotalMFromList > 0
      ? Number((slopesTotalMFromList / 1000).toFixed(1))
      : typeof skiDetail?.skiradar?.pistes?.km === 'number'
      ? Number(skiDetail.skiradar.pistes.km.toFixed(1))
      : null;

  if (openKm !== null && totalKm !== null && openKm > totalKm) {
    openKm = totalKm;
  }

  let liftsOpen =
    typeof skiDetail?.lifts?.open === 'number'
      ? skiDetail.lifts.open
      : typeof srNeigeRaw?.remonteesOuvertes === 'number'
      ? srNeigeRaw.remonteesOuvertes
      : opsStatus === 'closed'
      ? 0
      : individualLifts.length > 0
      ? individualLifts.filter((l) => l.status === 'open').length
      : null;
  const liftsTotal =
    typeof skiDetail?.lifts?.total === 'number'
      ? skiDetail.lifts.total
      : typeof srNeigeRaw?.remonteesTotal === 'number'
      ? srNeigeRaw.remonteesTotal
      : individualLifts.length > 0
      ? individualLifts.length
      : null;
  if (opsStatus === 'closed' && liftsTotal !== null && liftsOpen === null) {
    liftsOpen = 0;
  }

  const srPistes = skiDetail?.skiradar?.pistes || null;
  const domainOperations: MountainTelemetrySnapshot['domainOperations'] = {
    status: opsStatus,
    statusLabel: opsLabel,
    source: skiDetail ? (skiDetail.credit || 'LiftRadar + SkiRadar') : 'Non raccordé',
    nature: skiDetail ? 'BULLETIN_OFFICIEL' : 'N/D',
    observedAt: liftCheckedAt,
    ageMinutes: computeAgeMinutes(liftCheckedAt),
    slopesOpen,
    slopesTotal,
    openKm,
    totalKm,
    liftsOpen,
    liftsTotal,
    linkedDomainName: skiDetail?.linked_area?.name || srPistes?.domaineRelie || null,
    linkedDomainKm:
      typeof skiDetail?.linked_area?.total_km === 'number'
        ? skiDetail.linked_area.total_km
        : typeof srPistes?.kmDomaineRelie === 'number'
        ? srPistes.kmDomaineRelie
        : null,
    nordicKm: typeof srPistes?.nordiqueKm === 'number' ? srPistes.nordiqueKm : null,
    hasSnowpark: typeof srPistes?.snowpark === 'boolean' ? srPistes.snowpark : null,
    seasonOpens: extractSeasonDateString(skiDetail?.season?.opens),
    seasonCloses: extractSeasonDateString(skiDetail?.season?.closes),
    officialWebsite: skiDetail?.website || srNeigeRaw?.sourceUrl || pistesPayload?.officialWebsite || resort.websiteUrl || null,
    liftsByType: skiDetail?.lifts_by_type || null,
    slopesByDifficulty: reconciledDiff,
    individualSlopes,
    individualLifts,
  };

  // Webcams (flux officiels Skaping/Roundshot/Webcam-HD ou Windy Webcams — ZERO stock générique)
  const webcams: MountainWebcamItem[] = Array.isArray(webcamPayload?.webcams) ? webcamPayload.webcams : [];
  const resolvedWebcamsPageUrl: string | null =
    webcamPayload?.officialWebcamsUrl || resort.officialWebcamsUrl || resort.websiteUrl || null;

  // Sources registry with explicit freshness & licensing
  const sources: MountainSourceAge[] = [
    {
      id: 'open-meteo',
      label: 'Modèles NWP multi-altitudes (AROME/ARPEGE, ECMWF, ICON, GFS, UKMO, GEM)',
      provider: modelPayload?.provider || 'Open-Meteo',
      license: 'CC BY 4.0 Open-Meteo / Météo-France / ECMWF / DWD / NOAA / UKMO / CMC',
      status: peakData ? 'OK' : 'UNAVAILABLE',
      updatedAt: modelObservedAt,
      ageMinutes: modelAgeMin,
      detail: `${elevProfiles.length} altitudes MNT interrogées + radiosondage 1000–500 hPa (${nwpModels.length} modèles)`,
    },
    {
      id: 'avalanche-bulletin',
      label: 'Bulletin officiel risque avalanche (BRA / SLF / EAWS)',
      provider: braData.source,
      license:
        resort.countryCode === 'FR'
          ? 'Licence Ouverte 2.0 (Météo-France)'
          : resort.countryCode === 'CH'
          ? 'CC BY 4.0 — WSL Institute for Snow and Avalanche Research SLF (slf.ch)'
          : 'EAWS / Services régionaux officiels',
      status: braData.available ? 'OK' : 'UNAVAILABLE',
      updatedAt: braData.publishedAt,
      ageMinutes: braData.ageMinutes,
      detail: braData.available
        ? `Massif ${braData.regionName || braData.regionId} · Danger ${braData.dangerLabel}`
        : braData.unavailableReason || 'Non disponible',
    },
    {
      id: 'dpobs',
      label: 'Station de mesure au sol Météo-France',
      provider: 'Météo-France (Observations)',
      license: 'Licence Ouverte 2.0 — Météo-France',
      status: dpObs.available ? 'OK' : 'UNAVAILABLE',
      updatedAt: dpObs.observedAt,
      ageMinutes: dpObs.ageMinutes,
      detail: dpObs.available
        ? `Station ${dpObs.stationName} (${dpObs.elevationM ?? '—'} m)`
        : 'Pas de station de mesure à proximité : on affiche le modèle.',
    },
    ...(slfObs || resort.countryCode === 'CH'
      ? [
          {
            id: 'slf-imis',
            label: 'Mesures balise automatique SLF IMIS',
            provider: 'WSL Institute for Snow and Avalanche Research SLF (slf.ch)',
            license: 'CC BY 4.0 — WSL/SLF',
            status: (slfObs ? 'OK' : 'UNAVAILABLE') as MountainSourceAge['status'],
            updatedAt: slfObs?.measureDate || null,
            ageMinutes: slfObs?.ageMinutes ?? null,
            detail: slfObs
              ? `${slfObs.stationName} (${slfObs.stationCode}, ${slfObs.elevationM} m · à ${slfObs.distanceKm} km)`
              : 'Aucune balise IMIS active à moins de 30 km',
          },
        ]
      : []),
    {
      id: 'liftradar',
      label: 'Ouverture domaine & mesures station',
      provider: skiDetail?.credit || 'LiftRadar (liftradar.eu)',
      license: 'CC BY 4.0 LiftRadar (vérifier les conditions de chaque domaine)',
      status: skiDetail ? 'OK' : 'UNAVAILABLE',
      updatedAt: liftCheckedAt,
      ageMinutes: computeAgeMinutes(liftCheckedAt),
      detail: skiDetail ? `Bulletin ${skiDetail.name}` : 'Ouverture non publiée pour ce domaine',
    },
    {
      id: 'terrain-gibs',
      label: 'Relief 3D MNT Terrarium & Neige Satellite NASA GIBS',
      provider: 'Mapterhorn DEM · NASA EOSDIS GIBS MODIS NDSI · OSM',
      license: 'Open Data (AWS/Mapterhorn, NASA EOSDIS, © OpenStreetMap contributors)',
      status: 'OK',
      updatedAt: fetchedAt,
      ageMinutes: 0,
      detail: 'Tuiles MNT Terrarium (zoom 0–15) + MODIS Aqua/Terra NDSI Snow Cover',
    },
    {
      id: 'pistes-osm',
      label: 'Tracé des pistes & remontées multi-activités',
      provider: 'OpenStreetMap & OpenSkiMap',
      license: 'ODbL (© OpenStreetMap contributors) · OpenSkiMap',
      status: pistesPayload?.available ? 'OK' : 'UNAVAILABLE',
      updatedAt: fetchedAt,
      ageMinutes: 0,
      detail: pistesPayload?.available
        ? `${pistesPayload.summary?.pistesCount ?? 0} tronçons de pistes et ${pistesPayload.summary?.liftsCount ?? 0} remontées cartographiés`
        : 'Aucune trace géométrique publiée sur ce secteur',
    },
    {
      id: 'webcams',
      label: 'Webcams station en direct',
      provider: webcamPayload?.available
        ? webcams.some((w) => w.provider !== 'Windy Webcams')
          ? 'Stations officielles (Skaping / Roundshot / Webcam-HD) & Windy'
          : 'Windy Webcams'
        : 'Site officiel station',
      license: webcamPayload?.available ? 'Flux webcams officiels stations' : 'Liens exploitants station',
      status: webcamPayload?.available ? 'OK' : 'UNAVAILABLE',
      updatedAt: fetchedAt,
      ageMinutes: 0,
      detail: webcamPayload?.available
        ? `${webcams.length} flux live détecté(s)`
        : 'Webcams accessibles via le site officiel du domaine',
    },
  ];

  // Build MeasuredDatum helpers anchored on one source
  const makeModelDatum = (val: number | null, unit: string, note?: string): MeasuredDatum<number> => ({
    value: val,
    unit,
    source: modelPayload?.provider || 'Open-Meteo',
    nature: val !== null ? 'MODÈLE_NWP' : 'N/D',
    observedAt: modelObservedAt,
    validFor: modelObservedAt,
    ageMinutes: modelAgeMin,
    note,
  });

  const makeDerivedDatum = (val: number | null, unit: string, source: string, note?: string): MeasuredDatum<number> => ({
    value: val,
    unit,
    source,
    nature: val !== null ? 'DÉRIVÉ_PHYSIQUE' : 'N/D',
    observedAt: modelObservedAt,
    validFor: modelObservedAt,
    ageMinutes: modelAgeMin,
    note,
  });

  const baseTempVal =
    typeof baseProfile?.current?.temperature_2m === 'number'
      ? Number(baseProfile.current.temperature_2m.toFixed(1))
      : null;
  const midTempVal =
    typeof midProfile?.current?.temperature_2m === 'number'
      ? Number(midProfile.current.temperature_2m.toFixed(1))
      : null;

  const baseTempDatum: MeasuredDatum<number> =
    dpObs.available && dpObs.tempC !== null && dpObs.elevationM && Math.abs(dpObs.elevationM - resort.altitudeBase) <= 300
      ? {
          value: dpObs.tempC,
          unit: '°C',
          source: `Météo-France (${dpObs.stationName})`,
          nature: 'MESURE',
          observedAt: dpObs.observedAt,
          validFor: dpObs.observedAt,
          ageMinutes: dpObs.ageMinutes,
        }
      : makeModelDatum(baseTempVal, '°C', `Open-Meteo (${resort.altitudeBase} m)`);

  const peakTempDatum: MeasuredDatum<number> =
    slfObs && slfObs.airTempC !== null && Math.abs(slfObs.elevationM - resort.altitudePeak) <= 300
      ? {
          value: slfObs.airTempC,
          unit: '°C',
          source: `SLF IMIS (${slfObs.stationCode})`,
          nature: 'MESURE',
          observedAt: slfObs.measureDate,
          validFor: slfObs.measureDate,
          ageMinutes: slfObs.ageMinutes,
        }
      : makeModelDatum(rawPeakTempC, '°C', `Open-Meteo (${resort.altitudePeak} m)`);

  const aspectInsights: AspectSolarWindInsight[] = computeAspectInsights({
    lat: resort.latitude,
    lon: resort.longitude,
    tempBaseC: baseTempDatum.value,
    tempPeakC: peakTempDatum.value,
    windPeakDirDeg: rawPeakWindDir,
    windPeakSpeedKmh: rawPeakWind,
    windPeakGustKmh: rawPeakGust,
    cloudCoverPct: rawPeakCloud,
    lpnM: lpnVal,
    iso0M: iso0Val,
    altBase: resort.altitudeBase,
    altPeak: resort.altitudePeak,
    problems: braData.problems,
    northSouthBands: braData.northSouthSnowByAltitude,
  });

  const windChillPeakVal = computeWindChillC(peakTempDatum.value, rawPeakWind);
  const windChillBaseVal = computeWindChillC(
    baseTempDatum.value,
    typeof baseProfile?.current?.wind_speed_10m === 'number'
      ? Math.round(baseProfile.current.wind_speed_10m)
      : rawPeakWind
  );

  const todayForecast = forecast7d[0] || null;
  const sunEvents = {
    sunriseIso: todayForecast?.sunriseIso ?? null,
    sunsetIso: todayForecast?.sunsetIso ?? null,
    daylightHours: todayForecast?.daylightHours ?? null,
    sunshineHoursToday: todayForecast?.sunshineHours ?? null,
    uvIndexMax: todayForecast?.uvIndexMax ?? null,
  };

  const rawBaseRh =
    typeof baseProfile?.current?.relative_humidity_2m === 'number'
      ? Math.round(baseProfile.current.relative_humidity_2m)
      : dpObs.available && dpObs.humidityPct !== null
      ? dpObs.humidityPct
      : rawPeakRh ?? 72;
  const rawBaseWind =
    typeof baseProfile?.current?.wind_speed_10m === 'number'
      ? Math.round(baseProfile.current.wind_speed_10m)
      : rawPeakWind ?? 10;
  const rawBasePrecip =
    typeof baseProfile?.current?.precipitation === 'number'
      ? Number(baseProfile.current.precipitation.toFixed(1))
      : rawPrecipNow;

  const snowPhysicsPeak =
    peakTempDatum.value !== null
      ? getAdvancedSnowTypeDiagnostic({
          temperatureC: peakTempDatum.value,
          isotherm0Meters: iso0Val ?? undefined,
          wetBulbZeroMeters: tw0Val ?? undefined,
          relativeHumidityPct: rawPeakRh ?? 75,
          precipitationRateMmH: Math.max(0.5, rawPrecipNow),
          stationAltitudeMeters: resort.altitudePeak,
          windSpeedKmH: rawPeakWind ?? 15,
        })
      : null;

  const snowPhysicsBase =
    baseTempDatum.value !== null
      ? getAdvancedSnowTypeDiagnostic({
          temperatureC: baseTempDatum.value,
          isotherm0Meters: iso0Val ?? undefined,
          wetBulbZeroMeters: tw0Val ?? undefined,
          relativeHumidityPct: rawBaseRh,
          precipitationRateMmH: Math.max(0.5, rawBasePrecip),
          stationAltitudeMeters: resort.altitudeBase,
          windSpeedKmH: rawBaseWind,
        })
      : null;

  // Synthèse multi-sources parallèle (4 modèles NWP + Bilan 60 j + Mesures)
  const rawModelBaseCm =
    typeof baseProfile?.current?.snow_depth === 'number' ? Math.round(baseProfile.current.snow_depth * 100) : 0;
  const rawModelMidCm =
    typeof midProfile?.current?.snow_depth === 'number' ? Math.round(midProfile.current.snow_depth * 100) : 0;
  const rawModelPeakCm =
    typeof peakProfile?.current?.snow_depth === 'number' ? Math.round(peakProfile.current.snow_depth * 100) : 0;

  // Profils d'épaisseur de neige sur les 8 orientations (ancrés sur relevés station / BRA N-S / synthèse physique)
  const hasBraNS = (braData.northSouthSnowByAltitude?.length ?? 0) > 0;
  const flatSolarNow = computeSlopeSolarHours(
    resort.latitude,
    resort.longitude,
    new Date(),
    180,
    0,
    rawPeakCloud
  );
  const flatSunRef = Math.max(2.0, flatSolarNow.directSunHours);

  const interpBraAt = (altM: number): { n: number; s: number } | null => {
    const bands = [...(braData.northSouthSnowByAltitude || [])]
      .filter((b) => b.northCm !== null || b.southCm !== null)
      .sort((a, b) => a.altitudeM - b.altitudeM);
    if (bands.length === 0) return null;
    const getN = (b: typeof bands[0]) => b.northCm ?? b.southCm ?? 0;
    const getS = (b: typeof bands[0]) => b.southCm ?? b.northCm ?? 0;
    if (altM <= bands[0].altitudeM) return { n: getN(bands[0]), s: getS(bands[0]) };
    const lastB = bands[bands.length - 1];
    if (altM >= lastB.altitudeM) return { n: getN(lastB), s: getS(lastB) };
    for (let bi = 1; bi < bands.length; bi++) {
      if (altM >= bands[bi - 1].altitudeM && altM <= bands[bi].altitudeM) {
        const t = (altM - bands[bi - 1].altitudeM) / Math.max(1, bands[bi].altitudeM - bands[bi - 1].altitudeM);
        return {
          n: getN(bands[bi - 1]) + t * (getN(bands[bi]) - getN(bands[bi - 1])),
          s: getS(bands[bi - 1]) + t * (getS(bands[bi]) - getS(bands[bi - 1])),
        };
      }
    }
    return null;
  };

  // Recherche d'un relevé réel mi-pente (nivôse sectoriel ou balise SLF proche de altitudeMid)
  const midGauge = stationSnowGauges
    .filter((g) => g.depthCm !== null && g.elevationM !== null)
    .sort((a, b) => Math.abs((a.elevationM ?? 0) - resort.altitudeMid) - Math.abs((b.elevationM ?? 0) - resort.altitudeMid))
    .find((g) => Math.abs((g.elevationM ?? 0) - resort.altitudeMid) <= 280);
  const slfMidMatch =
    slfObs && slfObs.snowDepthCm !== null && Math.abs(slfObs.elevationM - resort.altitudeMid) <= 280
      ? slfObs
      : null;
  const bestMidCm: number | null =
    midGauge?.depthCm ?? (slfMidMatch ? slfMidMatch.snowDepthCm : null);
  const bestMidSource: string | null = midGauge
    ? `${midGauge.name}${midGauge.elevationM ? ` (${midGauge.elevationM} m)` : ''} · LiftRadar`
    : slfMidMatch
    ? `SLF IMIS (${slfMidMatch.stationCode} · ${slfMidMatch.elevationM} m)`
    : null;

  const braBaseBand = hasBraNS ? interpBraAt(resort.altitudeBase) : null;
  const braMidBand = hasBraNS ? interpBraAt(resort.altitudeMid) : null;
  const braPeakBand = hasBraNS ? interpBraAt(resort.altitudePeak) : null;
  const braBaseAvgCm = braBaseBand ? Math.round((braBaseBand.n + braBaseBand.s) * 0.5) : null;
  const braMidAvgCm = braMidBand ? Math.round((braMidBand.n + braMidBand.s) * 0.5) : null;
  const braPeakAvgCm = braPeakBand ? Math.round((braPeakBand.n + braPeakBand.s) * 0.5) : null;

  let snowReliability: SnowDepthReliabilityAnalysis | null = null;
  if (rawPeakTempC !== null) {
    snowReliability = reconcileMountainSnowAndReliability({
      altitudeBaseM: resort.altitudeBase,
      altitudeNivoseM: resort.altitudeMid,
      altitudePeakM: resort.altitudePeak,
      baseTempC: baseTempDatum.value ?? rawPeakTempC + 3,
      nivoseTempC: midTempVal ?? rawPeakTempC + 1.5,
      peakTempC: peakTempDatum.value ?? rawPeakTempC,
      liveLpnM: lpnVal ?? resort.altitudeMid,
      liveIsoZeroM: iso0Val ?? resort.altitudePeak,
      ridgeWindGustKmh: rawPeakGust ?? rawPeakWind ?? 15,
      precip24hMm: precip24hVal ?? 0,
      rawBestMatchBaseCm: rawModelBaseCm,
      rawBestMatchNivoseCm: rawModelMidCm,
      rawBestMatchPeakCm: rawModelPeakCm,
      multiModelEntries: nwpModels.map((m) => ({
        modelId: m.modelId,
        modelName: m.modelName,
        rawSnowDepthCm: m.snowDepthCm,
        snowfall48hCm: m.snowfall48hCm,
        note: m.resolutionLabel,
      })),
      sim60dBase: sim60dBaseRes,
      sim60dNivose: sim60dMidRes,
      sim60dPeak: sim60dPeakRes,
      observedBaseCm: bestBaseCm,
      observedMidCm: bestMidCm,
      observedPeakCm: bestPeakCm,
      braBaseCm: braBaseAvgCm,
      braMidCm: braMidAvgCm,
      braPeakCm: braPeakAvgCm,
    });
  }

  const consensusBase =
    bestBaseCm !== null
      ? bestBaseCm
      : snowReliability?.correctedBottomCm ?? braBaseAvgCm ?? rawModelBaseCm;
  const consensusMid =
    bestMidCm !== null
      ? bestMidCm
      : snowReliability?.correctedNivoseCm ?? braMidAvgCm ?? physicalMidVal ?? rawModelMidCm;
  const consensusPeak =
    bestPeakCm !== null
      ? bestPeakCm
      : snowReliability?.correctedTopCm ?? braPeakAvgCm ?? rawModelPeakCm;

  // Altitude estimée de la limite d'enneigement continu (0 cm)
  const snowlineEstM: number | null = (() => {
    if (consensusBase >= 8) {
      const gradPerM = Math.max(0.05, (consensusPeak - consensusBase) / Math.max(200, resort.altitudePeak - resort.altitudeBase));
      const baseDrop = Math.min(600, consensusBase / Math.max(0.14, gradPerM * 1.4));
      return Math.max(0, Math.round((resort.altitudeBase - baseDrop) / 50) * 50);
    }
    if (consensusMid >= 8) {
      const t = (8 - consensusBase) / Math.max(1, consensusMid - consensusBase);
      return Math.round((resort.altitudeBase + t * (resort.altitudeMid - resort.altitudeBase)) / 50) * 50;
    }
    if (consensusPeak >= 8) {
      const t = (8 - consensusMid) / Math.max(1, consensusPeak - consensusMid);
      return Math.round((resort.altitudeMid + t * (resort.altitudePeak - resort.altitudeMid)) / 50) * 50;
    }
    return lpnVal ?? null;
  })();

  const baseNatureResolved: DataNature =
    bestBaseCm !== null ? 'MESURE' : braBaseAvgCm !== null ? 'BULLETIN_OFFICIEL' : 'DÉRIVÉ_PHYSIQUE';
  const midNatureResolved: DataNature =
    bestMidCm !== null ? 'MESURE' : braMidAvgCm !== null ? 'BULLETIN_OFFICIEL' : 'DÉRIVÉ_PHYSIQUE';
  const peakNatureResolved: DataNature =
    bestPeakCm !== null ? 'MESURE' : braPeakAvgCm !== null ? 'BULLETIN_OFFICIEL' : 'DÉRIVÉ_PHYSIQUE';

  const calibratedSnow = {
    baseCm: Math.max(0, Math.round(consensusBase)),
    midCm: Math.max(0, Math.round(consensusMid)),
    peakCm: Math.max(0, Math.round(consensusPeak)),
    baseSource:
      bestBaseCm !== null
        ? liftBaseCm !== null
          ? 'Mesure station'
          : sortedGauges[0]?.name || 'Capteur station'
        : braBaseAvgCm !== null
        ? 'BRA massif'
        : 'NWP + bilan 60 j',
    midSource:
      bestMidCm !== null
        ? bestMidSource || 'Capteur mi-pente'
        : bestBaseCm !== null || bestPeakCm !== null
        ? 'Interpolé bas–sommet + 60 j'
        : braMidAvgCm !== null
        ? 'BRA massif'
        : 'NWP + bilan 60 j',
    peakSource:
      bestPeakCm !== null
        ? liftPeakCm !== null
          ? 'Mesure station'
          : slfObs?.snowDepthCm !== null
          ? `SLF ${slfObs?.stationCode || ''}`.trim()
          : 'Capteur sommet'
        : braPeakAvgCm !== null
        ? 'BRA massif'
        : 'NWP + bilan 60 j',
    baseNature: baseNatureResolved,
    midNature: midNatureResolved,
    peakNature: peakNatureResolved,
    snowlineEstM,
    anchorSummary:
      bestBaseCm !== null || bestPeakCm !== null || bestMidCm !== null
        ? `Ancré mesures station${hasBraNS ? ' + contraste N/S BRA' : ''}`
        : hasBraNS
        ? 'Recalé sur BRA officiel Nord/Sud'
        : 'Synthèse multi-modèles + bilan 60 j',
  };

  // Helper qui preserve le ratio officiel N/S du BRA autour de la valeur locale calibrée
  const applyBraAspectAroundAnchor = (
    anchorCm: number,
    band: { n: number; s: number } | null,
    northShare: number,
    hasLocalMeasure: boolean
  ): number => {
    if (!band) return Math.max(0, Math.round(anchorCm));
    const rawAsp = band.s + (band.n - band.s) * northShare;
    if (!hasLocalMeasure) return Math.max(0, Math.round(rawAsp));
    const bandAvg = (band.n + band.s) * 0.5;
    if (bandAvg <= 3 || anchorCm <= 0) return Math.max(0, Math.round(anchorCm));
    const ratio = Math.max(0.65, Math.min(1.4, rawAsp / bandAvg));
    return Math.max(0, Math.round(anchorCm * ratio));
  };

  const aspectSnowProfiles: AspectSnowProfile[] = ASPECT_DEFS.map((asp) => {
    const solar = computeSlopeSolarHours(
      resort.latitude,
      resort.longitude,
      new Date(),
      asp.azimuthDeg,
      30,
      rawPeakCloud
    );
    const windRel = computeWindRelation(
      asp.azimuthDeg,
      rawPeakWindDir,
      rawPeakWind,
      rawPeakGust
    );

    if (hasBraNS) {
      const northShare = 0.5 + 0.5 * Math.cos((asp.azimuthDeg * Math.PI) / 180);
      return {
        dir: asp.dir,
        label: asp.label,
        azimuthDeg: asp.azimuthDeg,
        baseCm: applyBraAspectAroundAnchor(consensusBase, braBaseBand, northShare, bestBaseCm !== null),
        midCm: applyBraAspectAroundAnchor(consensusMid, braMidBand, northShare, bestMidCm !== null || bestBaseCm !== null || bestPeakCm !== null),
        peakCm: applyBraAspectAroundAnchor(consensusPeak, braPeakBand, northShare, bestPeakCm !== null),
        solarHours: solar.directSunHours,
        windRelation: windRel.relation,
        source: 'BRA_OFFICIEL',
      };
    }

    const aspectSolarRatio = Math.max(0.25, Math.min(1.85, solar.directSunHours / flatSunRef));
    const effWind = rawPeakWind ?? 15;
    const windIntensity = Math.max(0, Math.min(0.20, (effWind - 8) * 0.0045));
    const windDriftBias =
      windRel.relation === 'SOUS_LE_VENT'
        ? windIntensity
        : windRel.relation === 'AU_VENT'
        ? -windIntensity
        : 0;

    if (dailyHistory60d.length >= 10 && sim60dPeakRes && sim60dMidRes && sim60dBaseRes) {
      const simAspPeak = simulateAltitudeSnowpack60d({
        targetAltitudeM: resort.altitudePeak,
        dailyRefTempAltitudeM: resort.altitudePeak,
        dailyHistory: dailyHistory60d,
        isInternalMassif: resort.isInternalMassif,
        latitude: resort.latitude,
        aspectSolarRatio,
        windDriftBias,
      });
      const simAspMid = simulateAltitudeSnowpack60d({
        targetAltitudeM: resort.altitudeMid,
        dailyRefTempAltitudeM: resort.altitudePeak,
        dailyHistory: dailyHistory60d,
        isInternalMassif: resort.isInternalMassif,
        latitude: resort.latitude,
        aspectSolarRatio,
        windDriftBias,
      });
      const simAspBase = simulateAltitudeSnowpack60d({
        targetAltitudeM: resort.altitudeBase,
        dailyRefTempAltitudeM: resort.altitudePeak,
        dailyHistory: dailyHistory60d,
        isInternalMassif: resort.isInternalMassif,
        latitude: resort.latitude,
        aspectSolarRatio,
        windDriftBias,
      });

      const scaleByRatio = (anchor: number, simAsp: number, simFlat: number) => {
        if (anchor <= 0) return simAsp;
        if (simFlat <= 2) return Math.max(0, Math.round(anchor * (1 + windDriftBias + (1 - aspectSolarRatio) * 0.14)));
        const ratio = Math.max(0.55, Math.min(1.45, simAsp / simFlat));
        return Math.max(0, Math.round(anchor * ratio));
      };

      return {
        dir: asp.dir,
        label: asp.label,
        azimuthDeg: asp.azimuthDeg,
        baseCm: scaleByRatio(consensusBase, simAspBase.depthCm, sim60dBaseRes.depthCm),
        midCm: scaleByRatio(consensusMid, simAspMid.depthCm, sim60dMidRes.depthCm),
        peakCm: scaleByRatio(consensusPeak, simAspPeak.depthCm, sim60dPeakRes.depthCm),
        solarHours: solar.directSunHours,
        windRelation: windRel.relation,
        source: 'SYNTHESE_PHYSIQUE',
      };
    }

    const fallbackMod = 1 + windDriftBias + (1 - aspectSolarRatio) * 0.12;
    return {
      dir: asp.dir,
      label: asp.label,
      azimuthDeg: asp.azimuthDeg,
      baseCm: Math.max(0, Math.round(consensusBase * fallbackMod)),
      midCm: Math.max(0, Math.round(consensusMid * fallbackMod)),
      peakCm: Math.max(0, Math.round(consensusPeak * fallbackMod)),
      solarHours: solar.directSunHours,
      windRelation: windRel.relation,
      source: 'SYNTHESE_PHYSIQUE',
    };
  });

  // Vrai Bulletin Montagne très précis : évolution écrite de l'isotherme 0 °C + cumuls Haut / Milieu / Bas
  const lpnsToday = timeline24h.map((s) => s.lpnM).filter((v): v is number => v !== null);
  const isosToday = timeline24h.map((s) => s.isoZeroM).filter((v): v is number => v !== null);
  const minLpn24 = lpnsToday.length > 0 ? Math.min(...lpnsToday) : lpnVal;
  const maxLpn24 = lpnsToday.length > 0 ? Math.max(...lpnsToday) : lpnVal;
  const minIso24 = isosToday.length > 0 ? Math.min(...isosToday) : iso0Val;
  const maxIso24 = isosToday.length > 0 ? Math.max(...isosToday) : iso0Val;
  const acc24 = expectedAccumulation?.next24h;
  const totalSnow24 = acc24?.peak.snowCm ?? Number(timeline24h.reduce((acc, s) => acc + (s.snowfallCm ?? 0), 0).toFixed(1));
  const totalSnowMid24 = acc24?.mid.snowCm ?? Number(timeline24h.reduce((acc, s) => acc + (s.snowfallMidCm ?? 0), 0).toFixed(1));
  const totalSnowBase24 = acc24?.base.snowCm ?? Number(timeline24h.reduce((acc, s) => acc + (s.snowfallBaseCm ?? 0), 0).toFixed(1));
  const totalRainPeak24 = acc24?.peak.rainMm ?? 0;
  const totalRainMid24 = acc24?.mid.rainMm ?? 0;
  const totalRainBase24 = acc24?.base.rainMm ?? 0;
  const totalPrecip24 = acc24?.totalWaterEqMm ?? Number(timeline24h.reduce((acc, s) => acc + (s.precipMm ?? 0), 0).toFixed(1));
  const firstSnowHour = timeline24h.find((s) => (s.snowfallPeakCm ?? s.snowfallCm ?? 0) >= 0.2);
  const peakPrecipSlot = timeline24h.reduce<Timeline24hSlot | null>(
    (best, cur) =>
      !best || (cur.precipMm ?? 0) + (cur.snowfallCm ?? 0) > (best.precipMm ?? 0) + (best.snowfallCm ?? 0)
        ? cur
        : best,
    null
  );

  const lpnTrendText =
    lpnsToday.length >= 4
      ? lpnsToday[lpnsToday.length - 1] < lpnsToday[0] - 120
        ? `en baisse progressive vers ${lpnsToday[lpnsToday.length - 1]} m`
        : lpnsToday[lpnsToday.length - 1] > lpnsToday[0] + 120
        ? `en hausse jusqu’à ${maxLpn24} m`
        : `relativement stable autour de ${lpnVal ?? '—'} m`
      : `autour de ${lpnVal ?? '—'} m`;

  const getSlotHour = (sl: Timeline24hSlot): number => {
    const m = sl.slotLabel.match(/^(\d{1,2})/);
    if (m) return Number(m[1]);
    const ms = Date.parse(sl.isoTime);
    return Number.isFinite(ms) ? new Date(ms).getHours() : 12;
  };

  type PeriodMeta = { id: MountainBulletinPeriod['id']; label: string; timeRange: string };
  const PERIOD_DEFS: Record<MountainBulletinPeriod['id'], PeriodMeta> = {
    morning: { id: 'morning', label: 'Matinée', timeRange: '06h – 12h' },
    afternoon: { id: 'afternoon', label: 'Après-midi', timeRange: '12h – 18h' },
    evening: { id: 'evening', label: 'Soirée', timeRange: '18h – 23h' },
    night: { id: 'night', label: 'Nuit suivante', timeRange: '23h – 06h' },
  };
  const classifySlotPeriod = (h: number): MountainBulletinPeriod['id'] => {
    if (h >= 6 && h < 12) return 'morning';
    if (h >= 12 && h < 18) return 'afternoon';
    if (h >= 18 && h < 23) return 'evening';
    return 'night';
  };

  const windCard = formatCardinalFr(rawPeakWindDir);
  const leeCard = rawPeakWindDir !== null ? formatCardinalFr((rawPeakWindDir + 180) % 360) : 'N/D';

  // Group timeline24h in chronological order starting from the first hour encountered
  const periodOrder: MountainBulletinPeriod['id'][] = [];
  const periodBuckets: Record<MountainBulletinPeriod['id'], Timeline24hSlot[]> = {
    morning: [],
    afternoon: [],
    evening: [],
    night: [],
  };
  for (const sl of timeline24h) {
    const pId = classifySlotPeriod(getSlotHour(sl));
    if (!periodOrder.includes(pId)) periodOrder.push(pId);
    periodBuckets[pId].push(sl);
  }

  const fmtBandCumul = (snowCm: number, rainMm: number): string => {
    const hasS = snowCm >= 0.3;
    const hasR = rainMm >= 0.3;
    if (hasS && hasR) return `+${snowCm} cm / ${rainMm} mm`;
    if (hasS) return `+${snowCm} cm`;
    if (hasR) return `${rainMm} mm pluie`;
    return '0';
  };

  const periods: MountainBulletinPeriod[] = periodOrder.map((pId, pIdx) => {
    const def = PERIOD_DEFS[pId];
    const items = periodBuckets[pId];
    const pIsos = items.map((x) => x.isoZeroM).filter((v): v is number => v !== null);
    const pLpns = items.map((x) => x.lpnM).filter((v): v is number => v !== null);
    const pBaseTs = items.map((x) => x.tempBaseC).filter((v): v is number => v !== null);
    const pPeakTs = items.map((x) => x.tempPeakC).filter((v): v is number => v !== null);
    const pWinds = items.map((x) => x.windPeakKmh).filter((v): v is number => v !== null);
    const pGusts = items.map((x) => x.windGustKmh).filter((v): v is number => v !== null);
    const pClouds = items.map((x) => x.cloudCoverPct).filter((v): v is number => v !== null);

    const pSnowPeakCm = Number(items.reduce((acc, x) => acc + (x.snowfallPeakCm ?? x.snowfallCm ?? 0), 0).toFixed(1));
    const pSnowMidCm = Number(items.reduce((acc, x) => acc + (x.snowfallMidCm ?? 0), 0).toFixed(1));
    const pSnowBaseCm = Number(items.reduce((acc, x) => acc + (x.snowfallBaseCm ?? 0), 0).toFixed(1));
    const pRainPeakMm = Number(items.reduce((acc, x) => acc + (x.rainPeakMm ?? 0), 0).toFixed(1));
    const pRainMidMm = Number(items.reduce((acc, x) => acc + (x.rainMidMm ?? 0), 0).toFixed(1));
    const pRainBaseMm = Number(items.reduce((acc, x) => acc + (x.rainBaseMm ?? x.precipMm ?? 0), 0).toFixed(1));
    const pWaterMm = Number(items.reduce((acc, x) => acc + (x.precipMm ?? 0), 0).toFixed(1));

    const isoMin = pIsos.length > 0 ? Math.min(...pIsos) : null;
    const isoMax = pIsos.length > 0 ? Math.max(...pIsos) : null;
    const isoStart = pIsos[0] ?? null;
    const isoEnd = pIsos[pIsos.length - 1] ?? null;
    const isoDelta = isoStart !== null && isoEnd !== null ? isoEnd - isoStart : 0;

    let iso0RangeM = 'N/D';
    if (isoStart !== null && isoEnd !== null) {
      iso0RangeM =
        Math.abs(isoMax! - isoMin!) >= 80
          ? `${isoStart} → ${isoEnd} m (pointe ${isoMax} m)`
          : `~${Math.round((isoMin! + isoMax!) / 2)} m`;
    }

    const iso0TrendLabel =
      isoDelta >= 100
        ? `Hausse (+${isoDelta} m)`
        : isoDelta <= -100
        ? `Baisse (${isoDelta} m)`
        : 'Quasi stable';

    const lpnMin = pLpns.length > 0 ? Math.min(...pLpns) : null;
    const lpnMax = pLpns.length > 0 ? Math.max(...pLpns) : null;
    const lpnRangeM =
      lpnMin !== null && lpnMax !== null
        ? Math.abs(lpnMax - lpnMin) >= 80
          ? `${lpnMin}–${lpnMax} m`
          : `~${Math.round((lpnMin + lpnMax) / 2)} m`
        : 'N/D';

    const bMin = pBaseTs.length > 0 ? Math.min(...pBaseTs) : null;
    const bMax = pBaseTs.length > 0 ? Math.max(...pBaseTs) : null;
    const pkMin = pPeakTs.length > 0 ? Math.min(...pPeakTs) : null;
    const pkMax = pPeakTs.length > 0 ? Math.max(...pPeakTs) : null;
    const fmtT = (v: number) => `${v > 0 ? '+' : ''}${v}`;
    const tempBasePeakLabel =
      bMin !== null && pkMin !== null
        ? `Bas ${bMin === bMax ? fmtT(bMin) : `${fmtT(bMin)}/${fmtT(bMax!)}`} °C · Sommet ${
            pkMin === pkMax ? fmtT(pkMin) : `${fmtT(pkMin)}/${fmtT(pkMax!)}`
          } °C`
        : 'Températures N/D';

    const avgCloud = pClouds.length > 0 ? Math.round(pClouds.reduce((a, b) => a + b, 0) / pClouds.length) : null;
    const maxWind = pWinds.length > 0 ? Math.max(...pWinds) : null;
    const maxGust = pGusts.length > 0 ? Math.max(...pGusts) : null;

    const hasMixedCol = pSnowPeakCm >= 0.3 && pRainBaseMm >= 0.3 && pSnowBaseCm < pSnowPeakCm * 0.6;
    const snowBaseMidPeakLabel =
      Math.max(pSnowPeakCm, pRainBaseMm, pWaterMm) < 0.3
        ? 'Sec aux 3 étages'
        : `Haut ${fmtBandCumul(pSnowPeakCm, pRainPeakMm)} · Mil. ${fmtBandCumul(pSnowMidCm, pRainMidMm)} · Bas ${fmtBandCumul(pSnowBaseCm, pRainBaseMm)}`;

    const expectedPrecipLabel = hasMixedCol
      ? `+${pSnowPeakCm} cm haut · ${pRainBaseMm} mm bas (LPN ${lpnRangeM})`
      : pSnowPeakCm >= 0.3
      ? pSnowBaseCm >= 0.3
        ? `+${pSnowBaseCm} à +${pSnowPeakCm} cm (LPN ${lpnRangeM})`
        : `+${pSnowPeakCm} cm sommet (LPN ${lpnRangeM})`
      : pRainBaseMm >= 0.3 || pWaterMm >= 0.3
      ? `${pRainBaseMm || pWaterMm} mm pluie (LPN > ${lpnRangeM})`
      : 'Temps sec attendu';

    const windLabel =
      maxWind !== null
        ? `Vent ${windCard} jusqu’à ${maxWind} km/h${maxGust && maxGust > maxWind + 5 ? ` (raf. ${maxGust} km/h)` : ''}`
        : 'Vent faible à modéré';

    const skyTxt = hasMixedCol
      ? `Neige en haut (+${pSnowPeakCm} cm au sommet${pSnowMidCm >= 0.3 ? `, +${pSnowMidCm} cm à mi-pente` : ''}) mais pluie en bas (${pRainBaseMm} mm), LPN vers ${lpnRangeM}`
      : pSnowPeakCm >= 0.5
      ? pSnowBaseCm >= 0.5
        ? `Passage neigeux actif à toutes altitudes (+${pSnowPeakCm} cm haut, +${pSnowMidCm} cm milieu, +${pSnowBaseCm} cm bas)`
        : `Passage neigeux actif en altitude (+${pSnowPeakCm} cm au sommet, LPN ${lpnRangeM})`
      : pRainBaseMm >= 0.4 || pWaterMm >= 0.4
      ? `Ciel couvert avec pluie dominante (${pRainBaseMm || pWaterMm} mm en bas${pRainPeakMm >= 0.3 ? `, ${pRainPeakMm} mm en haut` : ''}), LPN vers ${lpnRangeM}`
      : avgCloud !== null && avgCloud <= 30
      ? 'Ciel bien dégagé et très lumineux'
      : avgCloud !== null && avgCloud <= 65
      ? 'Alternance d’éclaircies et de passages nuageux'
      : 'Ciel très nuageux à couvert, temps sec';

    const isoPosTxt =
      isoMin !== null && isoMax !== null
        ? isoMax <= resort.altitudeBase
          ? `L’isotherme 0 °C reste sous la station (${iso0RangeM}), maintenant un gel sec et une excellente tenue sur toutes les pistes.`
          : isoMin > resort.altitudePeak
          ? `L’isotherme 0 °C s’élève au-dessus des sommets (${iso0RangeM}), favorisant un net redoux en altitude.`
          : isoStart !== null && isoEnd !== null && Math.abs(isoDelta) >= 100
          ? `L’isotherme 0 °C passe de ${isoStart} m à ${isoEnd} m (${iso0TrendLabel.toLowerCase()}) entre le bas (${resort.altitudeBase} m) et le sommet (${resort.altitudePeak} m).`
          : `L’isotherme 0 °C oscille vers ${iso0RangeM}, coupant le domaine à mi-pente.`
        : '';

    const labelPrefix = pIdx > 0 && pId === 'morning' ? 'Matin suivant' : def.label;
    return {
      id: pId,
      label: labelPrefix,
      timeRange: def.timeRange,
      iso0RangeM,
      iso0MinM: isoMin,
      iso0MaxM: isoMax,
      iso0TrendLabel,
      lpnRangeM,
      tempBasePeakLabel,
      expectedPrecipLabel,
      snowBaseMidPeakLabel,
      windLabel,
      weatherSummary: `${skyTxt}. ${isoPosTxt} ${windLabel}.`.trim(),
    };
  });

  const morningPeriod = periods.find((p) => p.id === 'morning');
  const afternoonPeriod = periods.find((p) => p.id === 'afternoon');
  const eveningPeriod = periods.find((p) => p.id === 'evening');

  const neighborContrastList = isoAnalysis?.neighborValleys || [];
  let neighborSummaryNote = '';
  if (neighborContrastList.length >= 2) {
    const sortedNv = [...neighborContrastList].sort((a, b) => a.iso0M - b.iso0M);
    const coldestNv = sortedNv[0];
    const warmestNv = sortedNv[sortedNv.length - 1];
    if (warmestNv.iso0M - coldestNv.iso0M >= 80) {
      neighborSummaryNote = ` Comparatif NWP inter-vallées : de ${coldestNv.iso0M} m vers ${coldestNv.name} à ${warmestNv.iso0M} m vers ${warmestNv.name}.`;
    }
  }

  const valleyVariationNote =
    (isoAnalysis && isoAnalysis.zoneSpreadMaxM - isoAnalysis.zoneSpreadMinM >= 80
      ? ` Selon les vallées et versants, le 0 °C local s’étage actuellement de ${isoAnalysis.zoneSpreadMinM} m (vallées encaissées / ubacs) à ${isoAnalysis.zoneSpreadMaxM} m (adrets / secteurs sous le vent).`
      : '') + neighborSummaryNote;

  const isothermEvolutionSummary =
    minIso24 !== null && maxIso24 !== null
      ? `Aujourd’hui sur ${resort.name} (${resort.altitudeBase}–${resort.altitudePeak} m), l’isotherme 0 °C synoptique évolue entre ${minIso24} m et ${maxIso24} m : ${
          morningPeriod ? `environ ${morningPeriod.iso0RangeM} en matinée` : `actuellement à ${iso0Val ?? '—'} m`
        }${afternoonPeriod ? `, puis ${afternoonPeriod.iso0RangeM} au cœur de l’après-midi` : ''}${
          eveningPeriod ? `, avant de ${eveningPeriod.iso0MinM && afternoonPeriod?.iso0MaxM && eveningPeriod.iso0MinM < afternoonPeriod.iso0MaxM - 80 ? 'redescendre' : 'se stabiliser'} vers ${eveningPeriod.iso0RangeM} en soirée` : ''
        }.${valleyVariationNote} ${
          maxIso24 <= resort.altitudeBase
            ? `Tout le domaine reste sous 0 °C toute la journée : aucune fonte ni humidification en station.`
            : minIso24 > resort.altitudePeak
            ? `L’air reste positif jusque sur les crêtes : privilégier les versants Nord (ubac) tôt le matin avant le ramollissement l’après-midi.`
            : `La limite pluie-neige (Tw ≈ 0 °C et isothermie) suit entre ${minLpn24 ?? '—'} m et ${maxLpn24 ?? '—'} m : gel ferme au-dessus, neige plus souple voire humide sous ${resort.altitudeMid} m aux heures douces.`
        }`
      : `Isotherme 0 °C mesuré à ${iso0Val ?? '—'} m (Tw=0 à ${tw0Val ?? '—'} m).${valleyVariationNote}`;

  const altCumulSentence =
    totalSnow24 >= 0.5 || totalRainBase24 >= 0.5 || totalPrecip24 >= 0.5
      ? `Cumuls 24 h par altitude : +${totalSnow24} cm en haut (${resort.altitudePeak} m${totalRainPeak24 >= 0.5 ? ` / ${totalRainPeak24} mm pluie` : ''}), +${totalSnowMid24} cm au milieu (${resort.altitudeMid} m${totalRainMid24 >= 0.5 ? ` / ${totalRainMid24} mm pluie` : ''}), et ${totalSnowBase24 >= 0.4 ? `+${totalSnowBase24} cm` : '0 cm'} en bas (${resort.altitudeBase} m${totalRainBase24 >= 0.5 ? ` avec ${totalRainBase24} mm de pluie` : ''}).`
      : '';

  const expectedTodaySummary = [
    totalSnow24 >= 0.8 && totalRainBase24 >= 0.8 && totalSnowBase24 < totalSnow24 * 0.5
      ? `Ce qui est attendu sur 24 h : temps perturbé avec contraste pluie/neige marqué (${firstSnowHour ? `neige dès ${firstSnowHour.slotLabel} en altitude` : `LPN ${lpnTrendText}`})${
          peakPrecipSlot ? `, pic d’activité vers ${peakPrecipSlot.slotLabel}` : ''
        }. ${altCumulSentence}`
      : totalSnow24 >= 0.8
      ? `Ce qui est attendu sur 24 h : épisode neigeux prévu dès ${firstSnowHour?.slotLabel || 'la journée'}${
          peakPrecipSlot ? `, avec un pic d’intensité vers ${peakPrecipSlot.slotLabel}` : ''
        } et une LPN ${lpnTrendText} (${minLpn24 ?? '—'}–${maxLpn24 ?? '—'} m). ${altCumulSentence}`
      : totalPrecip24 >= 0.8
      ? `Ce qui est attendu sur 24 h : temps humide et pluvieux jusque haut en altitude (${totalRainBase24 || totalPrecip24} mm en bas, ${totalRainPeak24} mm au sommet), LPN vers ${minLpn24 ?? lpnVal ?? '—'}–${maxLpn24 ?? lpnVal ?? '—'} m.`
      : `Ce qui est attendu aujourd’hui : temps globalement sec sur le massif avec ${sunEvents.sunshineHoursToday ?? '—'} h d’ensoleillement${
          (rawPeakCloud ?? 50) <= 35 ? ' et une très bonne visibilité sur les pistes' : ' sous un ciel parfois voilé ou nuageux'
        }.`,
    rawPeakWind !== null
      ? `Côté vent et glisse : flux de secteur ${windCard} à ${rawPeakWind} km/h sur les crêtes (rafales ${rawPeakGust ?? rawPeakWind} km/h)${
          (rawPeakGust ?? rawPeakWind) >= 50 ? ' — prudence sur les remontées d’altitude exposées' : ' permettant une exploitation sereine des appareils'
        }, sur une neige ${snowPhysicsPeak ? snowPhysicsPeak.title.toLowerCase() : 'froide'} en haut${
          snowPhysicsBase ? ` et ${snowPhysicsBase.title.toLowerCase()} en bas` : ''
        }.`
      : '',
    domainOperations.status === 'open'
      ? `Exploitation & sécurité : ${domainOperations.slopesOpen ?? '—'}/${domainOperations.slopesTotal ?? '—'} pistes ouvertes (${
          domainOperations.openKm !== null ? `${domainOperations.openKm} km` : 'km en cours'
        }) et ${domainOperations.liftsOpen ?? '—'}/${domainOperations.liftsTotal ?? '—'} remontées en service.${
          braData.available && braData.dangerLabel ? ` Risque avalanche officiel ${braData.dangerLabel}.` : ''
        }`
      : domainOperations.status === 'closed'
      ? `Exploitation : domaine actuellement fermé${
          domainOperations.seasonOpens ? ` (ouverture annoncée le ${domainOperations.seasonOpens})` : ''
        }.${braData.available && braData.dangerLabel ? ` Risque avalanche ${braData.dangerLabel} sur le massif.` : ''}`
      : `${braData.available && braData.dangerLabel ? `Risque avalanche officiel ${braData.dangerLabel} sur le massif.` : ''}`,
  ]
    .filter(Boolean)
    .join(' ');

  const headline =
    totalSnow24 >= 2 && totalRainBase24 >= 1 && totalSnowBase24 < 1
      ? `Neige en haut (+${totalSnow24} cm) · Pluie en bas (${totalRainBase24} mm) · LPN ${minLpn24 ?? '—'}–${maxLpn24 ?? '—'} m`
      : totalSnow24 >= 2
      ? `Épisode neigeux (+${totalSnow24} cm haut · +${totalSnowMid24} cm milieu · +${totalSnowBase24} cm bas) · LPN ${minLpn24 ?? '—'}–${maxLpn24 ?? '—'} m`
      : totalPrecip24 >= 1
      ? `Passages pluvieux sur le massif (${totalRainBase24 || totalPrecip24} mm) · LPN ${lpnTrendText}`
      : (rawPeakCloud ?? 50) <= 35
      ? `Temps sec et lumineux en altitude · Iso 0 °C ${minIso24 ?? iso0Val ?? '—'}–${maxIso24 ?? iso0Val ?? '—'} m`
      : `Temps sec sous ciel variable · Iso 0 °C ${minIso24 ?? iso0Val ?? '—'}–${maxIso24 ?? iso0Val ?? '—'} m`;

  const skyAndPrecip =
    totalSnow24 >= 0.5 || totalRainBase24 >= 0.5
      ? `${sunEvents.sunshineHoursToday ?? '—'} h de soleil prévues · ${altCumulSentence || `Précipitations totales ${totalPrecip24} mm sur 24 h.`}`
      : `${sunEvents.sunshineHoursToday ?? '—'} h d’ensoleillement aujourd’hui · Aucune chute de neige ni pluie notable sur les 24 prochaines heures (${totalPrecip24.toFixed(1)} mm).`;

  const thermalAndLpn =
    lpnVal !== null
      ? `De ${baseTempDatum.value ?? '—'} °C en station à ${peakTempDatum.value ?? '—'} °C au sommet. La LPN évolue entre ${minLpn24 ?? lpnVal} m et ${maxLpn24 ?? lpnVal} m (${lpnTrendText}), avec Iso 0 °C synoptique de ${minIso24 ?? iso0Val ?? '—'} m à ${maxIso24 ?? iso0Val ?? '—'} m${
          isoAnalysis && isoAnalysis.zoneSpreadMaxM - isoAnalysis.zoneSpreadMinM >= 80
            ? ` (fourchette vallées/versants ${isoAnalysis.zoneSpreadMinM}–${isoAnalysis.zoneSpreadMaxM} m)`
            : ''
        }.`
      : `Températures de ${baseTempDatum.value ?? '—'} °C en bas à ${peakTempDatum.value ?? '—'} °C au sommet.`;

  const windAndSurface =
    rawPeakWind !== null
      ? `Vent de secteur ${windCard} à ${rawPeakWind} km/h en crête (rafales ${rawPeakGust ?? rawPeakWind} km/h)${
          (rawPeakGust ?? rawPeakWind) >= 35 ? ` transportant la neige vers les versants ${leeCard}` : ''
        }. ${snowPhysicsPeak ? `${snowPhysicsPeak.title} en haut` : 'Neige froide en altitude'}${
          snowPhysicsBase ? `, ${snowPhysicsBase.title.toLowerCase()} en bas` : ''
        }.`
      : 'Régime de vent modéré sur le domaine.';

  const safetyAndDomain =
    braData.available && braData.dangerLabel
      ? `Risque avalanche officiel ${braData.dangerLabel}${
          braData.problems.length > 0 ? ` (${braData.problems[0].problemType.toLowerCase()})` : ''
        }. ${
          domainOperations.status === 'open'
            ? `Domaine ouvert (${domainOperations.slopesOpen ?? '—'}/${domainOperations.slopesTotal ?? '—'} pistes).`
            : domainOperations.statusLabel + '.'
        }`
      : `Bulletin avalanche non publié sur cette zone. ${domainOperations.statusLabel}.`;

  const snowBulletinBrief: MountainBulletinBrief = {
    headline,
    expectedTodaySummary,
    isothermEvolutionSummary,
    periods,
    skyAndPrecip,
    thermalAndLpn,
    windAndSurface,
    safetyAndDomain,
  };

  const snapOut: MountainTelemetrySnapshot = {
    resort,
    fetchedAt,
    isotherm0: makeDerivedDatum(
      iso0Val,
      'm',
      isoAnalysis?.dominantMethodLabel || 'Multi-modèles NWP + radiosondage 1000–500 hPa + MNT',
      isoAnalysis
        ? `Confiance ${isoAnalysis.confidencePct}% (${isoAnalysis.inlierCount} modèles retenus)`
        : 'Référentiel unique partagé'
    ),
    wetBulbZero: makeDerivedDatum(
      tw0Val,
      'm',
      'Profil vertical + humidité en colonne (Tw = 0 °C)',
      tw0Val === null ? 'Profil vertical indisponible pour calculer le point Tw = 0 °C' : undefined
    ),
    rainSnowLimit: makeDerivedDatum(
      lpnVal,
      'm',
      'Tw = 0 °C + refroidissement par précipitation',
      lpnVal === null ? 'Température en altitude indisponible pour calculer la limite pluie-neige' : undefined
    ),
    groundSnowLimit: makeDerivedDatum(ltnVal, 'm', 'LPN + 160 m de tenue au sol'),
    isothermAnalysis: isoAnalysis,
    tempBase: baseTempDatum,
    tempMid: makeModelDatum(midTempVal, '°C', `Open-Meteo (${resort.altitudeMid} m)`),
    tempPeak: peakTempDatum,
    windChillPeak: makeDerivedDatum(windChillPeakVal, '°C', 'Formule refroidissement éolien (T° + vent)'),
    windChillBase: makeDerivedDatum(windChillBaseVal, '°C', 'Formule refroidissement éolien (T° + vent)'),
    humidityPeak: makeModelDatum(rawPeakRh, '%'),
    cloudCoverPeak: makeModelDatum(rawPeakCloud, '%'),
    visibilityPeak: makeModelDatum(rawPeakVis, 'm'),
    pressureQfePeak: makeModelDatum(rawPeakQfe, 'hPa', `Pression surface ${resort.altitudePeak} m`),
    pressureQfeBase: makeModelDatum(rawBaseQfe ?? dpObs.pressureHpa, 'hPa', `Pression surface ${resort.altitudeBase} m`),
    pressureMslHpa: makeModelDatum(rawQnhMsl, 'hPa', 'Pression réduite niveau mer (QNH)'),
    windPeakSpeed: makeModelDatum(rawPeakWind, 'km/h'),
    windPeakGust: makeModelDatum(rawPeakGust, 'km/h'),
    windPeakDirectionDeg: makeModelDatum(rawPeakWindDir, '°'),
    precip24hMm: makeModelDatum(precip24hVal, 'mm'),
    snowStationBase: {
      value: bestBaseCm,
      unit: 'cm',
      source: liftBaseCm !== null ? 'LiftRadar (liftradar.eu)' : sortedGauges[0]?.name ? `${sortedGauges[0].name} · LiftRadar (liftradar.eu)` : 'Station',
      nature: bestBaseCm !== null ? 'MESURE' : 'N/D',
      observedAt: liftCheckedAt,
      validFor: liftCheckedAt,
      ageMinutes: computeAgeMinutes(liftCheckedAt),
      note: bestBaseCm === null ? 'Non mesuré / non publié' : undefined,
    },
    snowStationMid: {
      value: bestMidCm,
      unit: 'cm',
      source: bestMidSource || 'Nivôse mi-pente',
      nature: bestMidCm !== null ? 'MESURE' : 'N/D',
      observedAt: midGauge ? liftCheckedAt : slfMidMatch?.measureDate || null,
      validFor: midGauge ? liftCheckedAt : slfMidMatch?.measureDate || null,
      ageMinutes: midGauge ? computeAgeMinutes(liftCheckedAt) : slfMidMatch?.ageMinutes ?? null,
      note: bestMidCm === null ? 'Interpolé bas–sommet' : undefined,
    },
    snowStationPeak: {
      value: bestPeakCm,
      unit: 'cm',
      source:
        liftPeakCm !== null
          ? 'LiftRadar (liftradar.eu)'
          : slfObs && slfObs.snowDepthCm !== null
          ? `SLF IMIS (${slfObs.stationCode} · ${slfObs.elevationM} m)`
          : sortedGauges[sortedGauges.length - 1]?.name
          ? `${sortedGauges[sortedGauges.length - 1].name} · LiftRadar (liftradar.eu)`
          : 'Station',
      nature: bestPeakCm !== null ? 'MESURE' : 'N/D',
      observedAt: liftPeakCm !== null ? liftCheckedAt : slfObs?.measureDate || liftCheckedAt,
      validFor: liftPeakCm !== null ? liftCheckedAt : slfObs?.measureDate || liftCheckedAt,
      ageMinutes: liftPeakCm !== null ? computeAgeMinutes(liftCheckedAt) : slfObs?.ageMinutes ?? computeAgeMinutes(liftCheckedAt),
      note: bestPeakCm === null ? 'Non mesuré / non publié' : undefined,
    },
    calibratedSnow,
    snowFresh24h:
      liftFreshCm !== null
        ? {
            value: liftFreshCm,
            unit: 'cm',
            source: 'LiftRadar (liftradar.eu)',
            nature: 'MESURE',
            observedAt: liftCheckedAt,
            validFor: liftCheckedAt,
            ageMinutes: computeAgeMinutes(liftCheckedAt),
          }
        : makeModelDatum(
            expectedAccumulation ? Math.round(expectedAccumulation.next24h.peak.snowCm) : nwpFresh24h,
            'cm',
            'Cumul 24h sommet modélisé Open-Meteo'
          ),
    lastSnowfallDate: skiDetail?.snow?.last_snowfall || null,
    snowPhysicsPeak,
    snowPhysicsBase,
    stationSnowGauges,
    slfObservation: slfObs,
    dpObsObservation: dpObs,
    nwpModels,
    multiModelSnowRange,
    physicalEstimatePeakCm: makeDerivedDatum(
      physicalPeakVal,
      'cm',
      'Bilan massique 60 j (SWE / fonte degré-jour)',
      'Estimation physique non mesurée — à comparer avec le nivôse'
    ),
    physicalEstimateBaseCm: makeDerivedDatum(
      physicalBaseVal,
      'cm',
      'Bilan massique 60 j (SWE / fonte degré-jour)',
      'Estimation physique non mesurée — à comparer avec le nivôse'
    ),
    physicalSweMm,
    physicalBulkDensityKgM3,
    snowReliability,
    aspectSnowProfiles,
    snowBulletinBrief,
    avalancheBulletin: braData,
    verticalProfile,
    timeline24h,
    expectedAccumulation,
    forecast7d,
    aspectInsights,
    sunEvents,
    domainOperations,
    pistesData: pistesPayload || null,
    webcams,
    webcamsStatus: webcamPayload?.status || 'UNAVAILABLE',
    resolvedWebcamsPageUrl,
    sources,
  };

  snapOut.essentialSummary = buildDailyEssentialSummary(snapOut);
  return snapOut;
}

/**
 * Interpole la température et l'humidité le long du profil vertical multi-altitudes du store
 * (évite toute formule linéaire figée -0.51 °C/100m lors du sondage carte ou curseur).
 */
export function interpolateProfileAtAltitude(
  profile: VerticalElevationSample[],
  targetAltitudeM: number
): {
  tempC: number | null;
  wetBulbC: number | null;
  humidityPct: number | null;
  pressureQfeHpa: number | null;
  windSpeedKmh: number | null;
} {
  const valid = profile.filter((p) => p.tempC !== null).sort((a, b) => a.altitudeM - b.altitudeM);
  if (valid.length === 0) {
    return { tempC: null, wetBulbC: null, humidityPct: null, pressureQfeHpa: null, windSpeedKmh: null };
  }

  if (targetAltitudeM <= valid[0].altitudeM) {
    const dz = valid[0].altitudeM - targetAltitudeM;
    const t = Number((valid[0].tempC! + dz * 0.0065).toFixed(1));
    const rh = valid[0].humidityPct ?? 70;
    const qfe =
      valid[0].pressureQfeHpa !== null && valid[0].pressureQfeHpa !== undefined
        ? Math.round(valid[0].pressureQfeHpa * Math.exp(dz / 8000))
        : null;
    return {
      tempC: t,
      wetBulbC: Number(computeWetBulbTempC(t, rh).toFixed(1)),
      humidityPct: rh,
      pressureQfeHpa: qfe,
      windSpeedKmh: valid[0].windSpeedKmh,
    };
  }

  const last = valid[valid.length - 1];
  if (targetAltitudeM >= last.altitudeM) {
    const dz = targetAltitudeM - last.altitudeM;
    const t = Number((last.tempC! - dz * 0.0065).toFixed(1));
    const rh = last.humidityPct ?? 65;
    const qfe =
      last.pressureQfeHpa !== null && last.pressureQfeHpa !== undefined
        ? Math.round(last.pressureQfeHpa * Math.exp(-dz / 8000))
        : null;
    return {
      tempC: t,
      wetBulbC: Number(computeWetBulbTempC(t, rh).toFixed(1)),
      humidityPct: rh,
      pressureQfeHpa: qfe,
      windSpeedKmh: last.windSpeedKmh,
    };
  }

  for (let i = 1; i < valid.length; i++) {
    const lo = valid[i - 1];
    const hi = valid[i];
    if (targetAltitudeM >= lo.altitudeM && targetAltitudeM <= hi.altitudeM) {
      const span = hi.altitudeM - lo.altitudeM;
      const ratio = span > 0 ? (targetAltitudeM - lo.altitudeM) / span : 0;
      const t = Number((lo.tempC! + ratio * (hi.tempC! - lo.tempC!)).toFixed(1));
      const rh =
        lo.humidityPct !== null && hi.humidityPct !== null
          ? Math.round(lo.humidityPct + ratio * (hi.humidityPct - lo.humidityPct))
          : lo.humidityPct ?? hi.humidityPct ?? null;
      const tw =
        rh !== null
          ? Number(computeWetBulbTempC(t, rh).toFixed(1))
          : lo.wetBulbC !== null && hi.wetBulbC !== null
          ? Number((lo.wetBulbC + ratio * (hi.wetBulbC - lo.wetBulbC)).toFixed(1))
          : null;
      const qfe =
        lo.pressureQfeHpa !== null &&
        lo.pressureQfeHpa !== undefined &&
        hi.pressureQfeHpa !== null &&
        hi.pressureQfeHpa !== undefined
          ? Math.round(lo.pressureQfeHpa + ratio * (hi.pressureQfeHpa - lo.pressureQfeHpa))
          : lo.pressureQfeHpa ?? hi.pressureQfeHpa ?? null;
      const wind =
        lo.windSpeedKmh !== null && hi.windSpeedKmh !== null
          ? Math.round(lo.windSpeedKmh + ratio * (hi.windSpeedKmh - lo.windSpeedKmh))
          : lo.windSpeedKmh ?? hi.windSpeedKmh ?? null;
      return { tempC: t, wetBulbC: tw, humidityPct: rh, pressureQfeHpa: qfe, windSpeedKmh: wind };
    }
  }

  return { tempC: null, wetBulbC: null, humidityPct: null, pressureQfeHpa: null, windSpeedKmh: null };
}

/**
 * Vérifie les invariants de cohérence du store partagé :
 * - Iso 0°C, Tw=0°C, LPN identiques entre KPIs et Timeline T0
 * - Aucun niveau BERA calculé hors bulletin officiel disponible
 */
export function assertSnapshotConsistency(snap: MountainTelemetrySnapshot): string[] {
  const issues: string[] = [];
  if (
    snap.rainSnowLimit.value !== null &&
    snap.wetBulbZero.value !== null &&
    snap.rainSnowLimit.value > snap.wetBulbZero.value
  ) {
    issues.push(
      `Incohérence physique LPN (${snap.rainSnowLimit.value} m) > Tw=0 (${snap.wetBulbZero.value} m)`
    );
  }
  if (
    snap.wetBulbZero.value !== null &&
    snap.isotherm0.value !== null &&
    snap.wetBulbZero.value > snap.isotherm0.value
  ) {
    issues.push(
      `Incohérence physique Tw=0 (${snap.wetBulbZero.value} m) > Iso 0°C (${snap.isotherm0.value} m)`
    );
  }
  if (snap.timeline24h.length > 0 && snap.isotherm0.value !== null) {
    if (snap.timeline24h[0].isoZeroM !== snap.isotherm0.value) {
      issues.push(
        `Incohérence Iso 0°C T0 (${snap.timeline24h[0].isoZeroM}) != store (${snap.isotherm0.value})`
      );
    }
    if (snap.timeline24h[0].lpnM !== snap.rainSnowLimit.value) {
      issues.push(
        `Incohérence LPN T0 (${snap.timeline24h[0].lpnM}) != store (${snap.rainSnowLimit.value})`
      );
    }
  }
  if (!snap.avalancheBulletin.available && snap.avalancheBulletin.dangerLevel !== null) {
    issues.push('Bulletin avalanche marqué indisponible mais dangerLevel non null');
  }
  return issues;
}
