import { 
  CurrentWeather, 
  DailyForecast, 
  HourlyForecast, 
  LocationPoint, 
  ClimateAnomaly, 
  DetailedAirQuality, 
  MountainAltitudeMetrics,
  PastHourObservation,
  DailyPrecipitationDiagnostic,
  HourlyPrecipitationSlot,
  ThreeHourPrecipSlot,
  NowcastingThreeHourDiagnostic,
  NowcastingSlot
} from '../types/weather';
import { getNormalsForStation, getThreeHourSlotNormal } from '../data/climateNormals';
import { FRENCH_STATIONS } from '../data/frenchStations';
import { MOUNTAIN_VILLAGES_CATALOG } from '../data/mountainVillagesCatalog';
import { 
  getThermalTierForTemp, 
  getCompassDirection, 
  getRainIntensityDiagnostic 
} from '../utils/thermalTiers';
import {
  classifyPrecipitationPhase,
  computeWetBulbTemp,
} from '../utils/precipitationPhase';
import { 
  calculateSolarEphemeris, 
  calculateMoonPhase, 
  calculateOutdoorIndices, 
  calculateBarometricTrend 
} from './ephemerisService';
import {
  calculateSynopticConditions,
  calculateRadarProximity
} from './seasonalProjectionService';
import {
  calculateThunderstormAnalysis
} from './thunderstormService';
import {
  calculatePhysicalIsotherm0,
  calculateWetBulbZero,
  calculateSnowRainLimit,
  calculateGroundSnowLimit,
  getIsothermComprehensiveDiagnostic,
  extractOpenMeteoSoundingAt,
  reconcileReliableIsotherm0,
  reconcileSingleModelIso0,
  computeHumidityCalibratedLapseRate,
  analyzeIsotherm0MultiMethod,
  IsothermMultiAnalysisReport,
  NeighborValleyIsotherm
} from '../utils/isothermCalculations';
import {
  saveWeatherToIndexedDB,
  getWeatherFromIndexedDB,
  getLatestAnyWeatherFromIndexedDB
} from '../utils/offlineWeatherDb';
import {
  getRichWeatherInfo,
  getRainRiskExplanation,
  getDetailedCloudCover,
  computeHourlyTrend
} from '../utils/weatherIcons';
import {
  computeDayVigilanceAlerts,
  getDominantVigilance
} from './dailyVigilanceService';
import {
  fetchMultiModelConsensusForStation,
} from './multiModelConsensusService';
import {
  calculateExactDewPoint,
  calculateVaporPressureHpa,
  calculateExactHumidex,
  calculateExactWindChill,
  calculateReliableFeelsLike,
  detectRegionalWindAndImpact
} from '../utils/bioclimaticCalculations';
import { getRecalibrationOffsetForStation } from './userObservationService';
import { computeRealtimePollenTracking, RawCamsPollenInput } from './pollenService';
import {
  getRecordedAltitudeEntry,
  recordLocalityAltitude,
  resolveAndRecordLocalityAltitude
} from './worldAltitudeService';
import {
  regionForLocation,
  computeHtmlModelRawWeight,
  TerrainMeta
} from '../utils/unifiedWeatherEngine';
import {
  analyzeLiveRadarPixelsWeb,
  computeRadarCalibrationFor24h,
  LiveRadarPixelResult
} from './liveRadarPixels';

export function getWeatherDescription(code: number, isDay: boolean = true): { label: string; icon: string; emoji: string; shortLabel: string } {
  const info = getRichWeatherInfo(code, isDay);
  return {
    label: info.label,
    icon: info.iconName,
    emoji: info.emoji,
    shortLabel: info.shortLabel
  };
}

export function getAirQualityLabel(aqi: number): { label: string; color: string; advice: string } {
  if (aqi <= 20) return { label: "Très Bonne (Pure)", color: "text-emerald-400", advice: "Air pur, idéal pour toutes les activités physiques et sorties extérieures." };
  if (aqi <= 40) return { label: "Bonne", color: "text-green-400", advice: "Qualité d'air satisfaisante, aucun risque particulier." };
  if (aqi <= 60) return { label: "Moyenne / Dégradée", color: "text-yellow-400", advice: "Personnes sensibles, limitez les efforts intenses prolongés en extérieur." };
  if (aqi <= 80) return { label: "Mauvaise", color: "text-orange-400", advice: "Privilégiez les sorties calmes, aérez tôt le matin ou tard le soir." };
  return { label: "Très Mauvaise (Alerte)", color: "text-red-400", advice: "Pic de pollution : évitez les efforts et restez à l'intérieur." };
}

/**
 * Determine bioclimatic altitude stage in temperate / alpine zones
 */
export function getBioclimaticStage(altitude: number): 'Plaine / Littoral' | 'Collinéen' | 'Montagnard' | 'Subalpin' | 'Alpin' | 'Nival' {
  if (altitude < 200) return 'Plaine / Littoral';
  if (altitude < 800) return 'Collinéen';
  if (altitude < 1500) return 'Montagnard';
  if (altitude < 2200) return 'Subalpin';
  if (altitude < 3000) return 'Alpin';
  return 'Nival';
}

// Curated Monuments, Landmarks, and Directional Districts Catalog for instantaneous high-precision search
const FAMOUS_LANDMARKS_AND_DISTRICTS: LocationPoint[] = [
  {
    id: "landmark-tour-eiffel",
    name: "Tour Eiffel (Monument)",
    department: "Paris (75007) - Champ de Mars",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8584,
    longitude: 2.2945,
    altitude: 35,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "75007"
  },
  {
    id: "landmark-chateau-versailles",
    name: "Château de Versailles (Monument & Domaine)",
    department: "Yvelines (78000) - Versailles",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8049,
    longitude: 2.1204,
    altitude: 132,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 41.5,
    allTimeRecordMin: -22.5,
    allTimeRecordRain24h: 95,
    isFrench: true,
    postalCode: "78000"
  },
  {
    id: "landmark-louvre",
    name: "Musée du Louvre (Monument)",
    department: "Paris (75001) - 1er Arrondissement",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8606,
    longitude: 2.3376,
    altitude: 35,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "75001"
  },
  {
    id: "landmark-notre-dame",
    name: "Cathédrale Notre-Dame de Paris",
    department: "Paris (75004) - Île de la Cité",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8530,
    longitude: 2.3499,
    altitude: 35,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "75004"
  },
  {
    id: "landmark-arc-triomphe",
    name: "Arc de Triomphe (Étoile)",
    department: "Paris (75008) - Champs-Élysées",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8738,
    longitude: 2.2950,
    altitude: 58,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "75008"
  },
  {
    id: "landmark-sacre-coeur",
    name: "Sacré-Cœur de Montmartre",
    department: "Paris (75018) - Buttes Montmartre",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8867,
    longitude: 2.3431,
    altitude: 130,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "75018"
  },
  {
    id: "landmark-disneyland",
    name: "Disneyland Paris (Parcs à Thème)",
    department: "Seine-et-Marne (77700) - Chessy",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8722,
    longitude: 2.7758,
    altitude: 90,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 41.8,
    allTimeRecordMin: -21.0,
    allTimeRecordRain24h: 90,
    isFrench: true,
    postalCode: "77700"
  },
  {
    id: "district-paris-ouest",
    name: "Paris Ouest (Boulogne, 16e, Neuilly, La Défense)",
    department: "Hauts-de-Seine (92100) / Paris (75016)",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8415,
    longitude: 2.2450,
    altitude: 45,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "75016"
  },
  {
    id: "district-paris-est",
    name: "Paris Est (Vincennes, Nation, Montreuil, 12e/20e)",
    department: "Val-de-Marne (94300) / Paris (75012)",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8470,
    longitude: 2.4150,
    altitude: 55,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "75012"
  },
  {
    id: "district-paris-nord",
    name: "Paris Nord (Saint-Denis, Montmartre, 18e)",
    department: "Seine-Saint-Denis (93200) / Paris (75018)",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8910,
    longitude: 2.3550,
    altitude: 50,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "75018"
  },
  {
    id: "district-paris-sud",
    name: "Paris Sud (Montrouge, Antony, 14e/13e)",
    department: "Hauts-de-Seine (92120) / Paris (75014)",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8210,
    longitude: 2.3210,
    altitude: 65,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "75014"
  },
  {
    id: "district-la-defense",
    name: "La Défense (Grande Arche & Esplanade)",
    department: "Hauts-de-Seine (92800) - Puteaux / Nanterre",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.8924,
    longitude: 2.2361,
    altitude: 65,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 42.6,
    allTimeRecordMin: -23.9,
    allTimeRecordRain24h: 104,
    isFrench: true,
    postalCode: "92800"
  },
  {
    id: "station-trappes-78",
    name: "Trappes (Saint-Quentin-en-Yvelines)",
    department: "Yvelines (78190) - Île-de-France",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.7767,
    longitude: 2.0017,
    altitude: 168,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 40.6,
    allTimeRecordMin: -19.8,
    allTimeRecordRain24h: 88,
    isFrench: true,
    postalCode: "78190"
  },
  {
    id: "landmark-chateau-fontainebleau",
    name: "Château de Fontainebleau",
    department: "Seine-et-Marne (77300) - Fontainebleau",
    region: "Île-de-France",
    country: "France",
    countryCode: "FR",
    latitude: 48.4022,
    longitude: 2.7006,
    altitude: 80,
    climateZone: "Bassin Parisien",
    allTimeRecordMax: 41.5,
    allTimeRecordMin: -21.0,
    allTimeRecordRain24h: 90,
    isFrench: true,
    postalCode: "77300"
  },
  {
    id: "landmark-chateau-chambord",
    name: "Château de Chambord (Val de Loire)",
    department: "Loir-et-Cher (41250) - Chambord",
    region: "Centre-Val de Loire",
    country: "France",
    countryCode: "FR",
    latitude: 47.6161,
    longitude: 1.5172,
    altitude: 85,
    climateZone: "Val de Loire",
    allTimeRecordMax: 41.9,
    allTimeRecordMin: -19.5,
    allTimeRecordRain24h: 85,
    isFrench: true,
    postalCode: "41250"
  },
  {
    id: "landmark-mont-saint-michel",
    name: "Le Mont-Saint-Michel (Abbaye)",
    department: "Manche (50170) - Baie du Mont-Saint-Michel",
    region: "Normandie",
    country: "France",
    countryCode: "FR",
    latitude: 48.6360,
    longitude: -1.5115,
    altitude: 15,
    climateZone: "Océanique Littoral",
    allTimeRecordMax: 38.5,
    allTimeRecordMin: -14.0,
    allTimeRecordRain24h: 110,
    isFrench: true,
    postalCode: "50170"
  }
];

const STREET_NAME_REGEX = /^(?:\d+\s*(?:bis|ter)?\s*,?\s*)?(?:rue|avenue|av\.|boulevard|bd\.|impasse|allée|allee|chemin|route\s+d[eé]partementale|route\s+nationale|route\s+de|chaussée|chaussee|faubourg|passage|square|lotissement|résidence|residence|voie|quai|cours|rond-point|place\s+de\s+la\s+mairie|place\s+de\s+l'[eé]glise)\b/i;

const MOUNTAIN_DEPT_DEFAULT_ALTITUDE: Record<string, number> = {
  '05': 1350,
  '73': 1320,
  '74': 1150,
  '04': 1080,
  '65': 1050,
  '09': 980,
  '66': 1120,
  '48': 1060,
  '15': 1040,
  '43': 960,
  '63': 920,
  '38': 980,
  '06': 950,
  '64': 860,
  '31': 820,
  '39': 920,
  '25': 940,
  '88': 840,
  '68': 860,
  '07': 850,
  '12': 820,
  '2A': 780,
  '2B': 840,
  '01': 820
};

function isStreetOrHouseAddress(name: string, banType?: string): boolean {
  if (banType === 'street' || banType === 'housenumber') return true;
  const trimmed = name.trim();
  if (/^\d+\s+[a-zA-ZÀ-ÿ]/.test(trimmed)) return true;
  if (STREET_NAME_REGEX.test(trimmed)) return true;
  return false;
}

function normalizeSearchText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-']/g, ' ')
    .trim();
}

/**
 * Search any locality, commune, village, mountain hamlet or ski station in France (34,965 communes + hameaux/villages de montagne) and Worldwide.
 * Strictly excludes street names and house numbers.
 */
export async function searchLocalities(query: string): Promise<LocationPoint[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery || cleanQuery.length < 2) {
    return [...MOUNTAIN_VILLAGES_CATALOG.slice(0, 12), ...FRENCH_STATIONS.slice(0, 15)];
  }

  const normalizedQuery = normalizeSearchText(cleanQuery);

  // 0. Check mountain villages & ski stations catalog first (highest priority for mountain villages)
  const mountainMatches = MOUNTAIN_VILLAGES_CATALOG.filter(m =>
    normalizeSearchText(m.name).includes(normalizedQuery) ||
    normalizeSearchText(m.department).includes(normalizedQuery) ||
    normalizeSearchText(m.region).includes(normalizedQuery) ||
    (m.climateZone && normalizeSearchText(m.climateZone).includes(normalizedQuery)) ||
    (m.postalCode && m.postalCode.startsWith(cleanQuery))
  );

  // 1. Check local French stations catalog matches
  const localMatches = FRENCH_STATIONS.filter(s => 
    normalizeSearchText(s.name).includes(normalizedQuery) ||
    normalizeSearchText(s.department).includes(normalizedQuery) ||
    normalizeSearchText(s.region).includes(normalizedQuery) ||
    (s.country && normalizeSearchText(s.country).includes(normalizedQuery)) ||
    (s.postalCode && s.postalCode.startsWith(cleanQuery))
  );

  // 2. Check famous landmarks (excluding any street addresses)
  const landmarkMatches = FAMOUS_LANDMARKS_AND_DISTRICTS.filter(l =>
    !isStreetOrHouseAddress(l.name) && (
      normalizeSearchText(l.name).includes(normalizedQuery) ||
      normalizeSearchText(l.department).includes(normalizedQuery) ||
      (l.postalCode && l.postalCode.startsWith(cleanQuery))
    )
  );

  try {
    const isPostalPrefix = /^\d{2,5}$/.test(cleanQuery);
    const gouvCommunesUrl = isPostalPrefix && cleanQuery.length === 5
      ? `https://geo.api.gouv.fr/communes?codePostal=${encodeURIComponent(cleanQuery)}&fields=nom,code,codesPostaux,centre,departement,region,population&boost=population&limit=25`
      : isPostalPrefix && cleanQuery.length >= 2 && cleanQuery.length <= 3
        ? `https://geo.api.gouv.fr/communes?codeDepartement=${encodeURIComponent(cleanQuery.slice(0, 2))}&fields=nom,code,codesPostaux,centre,departement,region,population&boost=population&limit=25`
        : `https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(cleanQuery)}&fields=nom,code,codesPostaux,centre,departement,region,population&boost=population&limit=25`;

    // Query ONLY municipality (communes/villages) and locality (lieux-dits, hameaux, villages de montagne, cols) — NEVER street or housenumber!
    const banMunicipalityUrl = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(cleanQuery)}&type=municipality&limit=15`;
    const banLocalityUrl = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(cleanQuery)}&type=locality&limit=20`;
    const openMeteoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanQuery)}&count=30&language=fr&format=json`;

    const [gouvRes, banMuniRes, banLocRes, openMeteoRes] = await Promise.all([
      fetch(gouvCommunesUrl, { signal: AbortSignal.timeout(3000) }).catch(() => null),
      fetch(banMunicipalityUrl, { signal: AbortSignal.timeout(3000) }).catch(() => null),
      fetch(banLocalityUrl, { signal: AbortSignal.timeout(3000) }).catch(() => null),
      fetch(openMeteoUrl, { signal: AbortSignal.timeout(3500) }).catch(() => null)
    ]);

    const apiResults: LocationPoint[] = [];

    // Parse Open-Meteo Geocoding results first so we have an elevation lookup map for coordinates
    const openMeteoPoints: LocationPoint[] = [];
    if (openMeteoRes && openMeteoRes.ok) {
      const data = await openMeteoRes.json().catch(() => null);
      if (data && Array.isArray(data.results)) {
        data.results.forEach((item: any) => {
          if (!item || !item.name || isStreetOrHouseAddress(item.name)) return;
          // Filter out non-locality feature codes like airports or railway stops if needed, keep P* (populated places, villages, hamlets) & MT/PK/PASS (mountains, peaks, cols)
          const isFrench = item.country_code === 'FR' || item.country === 'France';
          const altitude = Math.round(item.elevation ?? 0);
          const isMountain = altitude >= 700;
          const isHighAltitude = altitude >= 1500;
          
          const deptName = item.admin2 || item.admin1 || (isFrench ? "France" : item.country || "Monde");
          const regionName = item.admin1 || item.country || "Région";
          const countryName = item.country || (isFrench ? "France" : "Monde");

          let mapX: number | undefined;
          let mapY: number | undefined;
          if (isFrench && item.latitude >= 41 && item.latitude <= 51.5 && item.longitude >= -5.5 && item.longitude <= 9.8) {
            mapX = Math.round(((item.longitude + 5.5) / 15.3) * 100);
            mapY = Math.round(((51.5 - item.latitude) / 10.5) * 100);
          }

          const stage = getBioclimaticStage(altitude);
          const climateDesc = isMountain 
            ? `${stage} (${altitude} m)` 
            : isFrench 
              ? (item.latitude < 45 ? "Méditerranéen / Sud" : "Océanique / Tempéré")
              : `${countryName} (${altitude} m)`;

          recordLocalityAltitude({
            lat: Math.round(item.latitude * 10000) / 10000,
            lon: Math.round(item.longitude * 10000) / 10000,
            alt: altitude,
            name: item.name,
            country: countryName,
            source: 'geocoding',
            syncBackend: false
          });

          openMeteoPoints.push({
            id: `geo-${item.id || Math.random().toString(36).substring(2, 9)}`,
            name: item.name,
            department: deptName,
            region: regionName,
            country: countryName,
            countryCode: item.country_code,
            latitude: Math.round(item.latitude * 10000) / 10000,
            longitude: Math.round(item.longitude * 10000) / 10000,
            altitude,
            climateZone: climateDesc,
            allTimeRecordMax: altitude > 2500 ? 18.5 : altitude > 1000 ? 32.0 : 41.5,
            allTimeRecordMin: altitude > 2500 ? -38.0 : altitude > 1000 ? -28.0 : -18.0,
            allTimeRecordRain24h: 110,
            mapX,
            mapY,
            isFrench,
            isMountain,
            isHighAltitude,
            isWorldLocation: !isFrench,
            postalCode: item.postcodes?.[0]
          });
        });
      }
    }

    const resolveBestAltitude = (lat: number, lon: number, deptCode?: string): number => {
      const recorded = getRecordedAltitudeEntry(lat, lon);
      if (recorded) return recorded.alt;

      // Check if Open-Meteo or Mountain Catalog has a nearby point with exact elevation
      const nearCatalog = MOUNTAIN_VILLAGES_CATALOG.find(
        m => Math.abs(m.latitude - lat) < 0.03 && Math.abs(m.longitude - lon) < 0.03
      );
      if (nearCatalog) return nearCatalog.altitude;

      const nearGeo = openMeteoPoints.find(
        p => Math.abs(p.latitude - lat) < 0.04 && Math.abs(p.longitude - lon) < 0.04
      );
      if (nearGeo && nearGeo.altitude > 0) return nearGeo.altitude;

      if (deptCode && MOUNTAIN_DEPT_DEFAULT_ALTITUDE[deptCode]) {
        return MOUNTAIN_DEPT_DEFAULT_ALTITUDE[deptCode];
      }
      return 180;
    };

    // Parse Official French Communes & Villages (geo.api.gouv.fr/communes)
    if (gouvRes && gouvRes.ok) {
      const communes = await gouvRes.json().catch(() => null);
      if (Array.isArray(communes)) {
        communes.forEach((c: any) => {
          const coords = c.centre?.coordinates;
          if (!coords || coords.length < 2 || !c.nom) return;
          const lon = coords[0];
          const lat = coords[1];
          const deptCode = c.departement?.code || (c.codesPostaux?.[0]?.slice(0, 2) ?? '');
          const deptLabel = c.departement ? `${c.departement.code} - ${c.departement.nom}` : deptCode || 'France';
          const regionLabel = c.region?.nom || 'France';
          const postal = c.codesPostaux?.[0] || '';
          const estAlt = resolveBestAltitude(lat, lon, deptCode);
          const isMtn = estAlt >= 700 || Boolean(MOUNTAIN_DEPT_DEFAULT_ALTITUDE[deptCode]);
          const stage = getBioclimaticStage(estAlt);

          apiResults.push({
            id: `commune-${c.code || Math.random().toString(36).substring(2, 9)}`,
            name: c.nom,
            department: postal ? `${deptLabel} (${postal})` : deptLabel,
            region: regionLabel,
            country: 'France',
            countryCode: 'FR',
            latitude: Math.round(lat * 10000) / 10000,
            longitude: Math.round(lon * 10000) / 10000,
            altitude: estAlt,
            climateZone: `${stage} (${estAlt} m)`,
            allTimeRecordMax: estAlt > 1500 ? 28.0 : 40.5,
            allTimeRecordMin: estAlt > 1500 ? -28.0 : -18.0,
            allTimeRecordRain24h: 115,
            isFrench: true,
            isMountain: isMtn,
            isHighAltitude: estAlt >= 1500,
            isWorldLocation: false,
            postalCode: postal
          });
        });
      }
    }

    // Parse BAN Municipalities & Mountain Hamlets/Localities (strictly NO streets or house numbers)
    const parseBanFeatures = (features: any[], isHamletLocality: boolean) => {
      if (!Array.isArray(features)) return;
      features.forEach((feat: any) => {
        const coords = feat.geometry?.coordinates;
        const props = feat.properties;
        if (!coords || coords.length < 2 || !props) return;
        if (isStreetOrHouseAddress(props.name || props.label || '', props.type)) return;

        const lon = coords[0];
        const lat = coords[1];
        const rawName = props.name || props.city || cleanQuery;
        const city = props.city || '';
        const displayName = isHamletLocality && city && normalizeSearchText(rawName) !== normalizeSearchText(city)
          ? `${rawName} (${city})`
          : rawName;
        const deptCode = (props.postcode || '').slice(0, 2);
        const dept = props.context || `${props.postcode || ''} ${city}`.trim() || 'France';
        const estAlt = resolveBestAltitude(lat, lon, deptCode);
        const isMtn = estAlt >= 700 || Boolean(MOUNTAIN_DEPT_DEFAULT_ALTITUDE[deptCode]);
        const stage = getBioclimaticStage(estAlt);

        apiResults.push({
          id: `ban-loc-${props.id || Math.random().toString(36).substring(2, 9)}`,
          name: displayName,
          department: dept,
          region: city || 'France',
          country: 'France',
          countryCode: 'FR',
          latitude: Math.round(lat * 10000) / 10000,
          longitude: Math.round(lon * 10000) / 10000,
          altitude: estAlt,
          climateZone: `${stage} (${estAlt} m)`,
          allTimeRecordMax: estAlt > 1500 ? 28.0 : 41.0,
          allTimeRecordMin: estAlt > 1500 ? -28.0 : -16.0,
          allTimeRecordRain24h: 110,
          isFrench: true,
          isMountain: isMtn,
          isHighAltitude: estAlt >= 1500,
          isWorldLocation: false,
          postalCode: props.postcode
        });
      });
    };

    if (banMuniRes && banMuniRes.ok) {
      const muniData = await banMuniRes.json().catch(() => null);
      if (muniData?.features) parseBanFeatures(muniData.features, false);
    }

    if (banLocRes && banLocRes.ok) {
      const locData = await banLocRes.json().catch(() => null);
      if (locData?.features) parseBanFeatures(locData.features, true);
    }

    // Append Open-Meteo Geocoding results and Landmarks
    apiResults.push(...openMeteoPoints, ...landmarkMatches);

    // Merge without duplicates based on coordinates + name, prioritizing Mountain Villages & Local Stations
    const combined: LocationPoint[] = [];
    const pushUnique = (item: LocationPoint) => {
      if (isStreetOrHouseAddress(item.name)) return;
      const exists = combined.some(
        c =>
          (Math.abs(c.latitude - item.latitude) < 0.006 && Math.abs(c.longitude - item.longitude) < 0.006) ||
          (normalizeSearchText(c.name) === normalizeSearchText(item.name) && c.postalCode && item.postalCode && c.postalCode === item.postalCode)
      );
      if (!exists) {
        combined.push(item);
      }
    };

    mountainMatches.forEach(pushUnique);
    localMatches.forEach(pushUnique);
    apiResults.forEach(pushUnique);

    return combined.slice(0, 60);
  } catch (error) {
    console.warn("Geocoding API error, returning local matches", error);
    const fallback = [...mountainMatches, ...localMatches];
    return fallback.length > 0 ? fallback : [...MOUNTAIN_VILLAGES_CATALOG.slice(0, 10), ...FRENCH_STATIONS.slice(0, 10)];
  }
}

/**
 * Reverse geocode GPS coordinates to create a high-precision LocationPoint
 */
export async function getLocalityFromCoordinates(latitude: number, longitude: number): Promise<LocationPoint> {
  try {
    // 1. Fetch elevation via Open-Meteo elevation API
    const elevationUrl = `https://api.open-meteo.com/v1/elevation?latitude=${latitude}&longitude=${longitude}`;
    const elevRes = await fetch(elevationUrl).catch(() => null);
    let elevation = 150;
    if (elevRes && elevRes.ok) {
      const elevData = await elevRes.json();
      elevation = Math.round(elevData.elevation?.[0] ?? 150);
    }

    // Determine country / zone
    const isFrench = latitude >= 41.0 && latitude <= 51.5 && longitude >= -5.5 && longitude <= 9.8;
    const isMountain = elevation >= 800;
    const isHighAltitude = elevation >= 1500;
    const stage = getBioclimaticStage(elevation);

    let localityName = '';
    let localityDept = '';
    let localityRegion = '';
    let localityCountry = isFrench ? 'France' : 'Monde';

    // 2. High-Accuracy Reverse Geocoding (Base Adresse Nationale & API Gouv + BigDataCloud fallback)
    if (isFrench) {
      try {
        // Source 1: API Adresse Data Gouv (Base Adresse Nationale - ultra-précise au mètre près)
        const banRes = await fetch(
          `https://api-adresse.data.gouv.fr/reverse/?lon=${longitude}&lat=${latitude}`,
          { signal: AbortSignal.timeout(3500) }
        );
        if (banRes.ok) {
          const banData = await banRes.json();
          const feat = banData?.features?.[0]?.properties;
          if (feat && feat.city) {
            localityName = feat.city;
            if (feat.context) {
              const parts = feat.context.split(',').map((p: string) => p.trim());
              localityDept = parts[1] ? `${parts[0]} - ${parts[1]}` : parts[0] || '';
              localityRegion = parts[2] || '';
            } else if (feat.postcode) {
              localityDept = feat.postcode.substring(0, 2);
            }
          }
        }
      } catch (e) {
        // Pass through to next geocoder
      }

      if (!localityName) {
        try {
          // Source 2 : API Découpage Administratif Gouv
          const gouvRes = await fetch(
            `https://geo.api.gouv.fr/communes?lat=${latitude}&lon=${longitude}&fields=nom,code,codeDepartement,codeRegion,population`,
            { signal: AbortSignal.timeout(3000) }
          );
          if (gouvRes.ok) {
            const communes = await gouvRes.json();
            if (Array.isArray(communes) && communes.length > 0 && communes[0]?.nom) {
              localityName = communes[0].nom;
              localityDept = communes[0].codeDepartement ? `Dép. ${communes[0].codeDepartement}` : '';
            }
          }
        } catch (e) {
          // Pass through
        }
      }
    }

    // Source 3 : BigDataCloud international reverse geocoder
    if (!localityName) {
      try {
        const bdcRes = await fetch(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=fr`,
          { signal: AbortSignal.timeout(3000) }
        );
        if (bdcRes.ok) {
          const bdc = await bdcRes.json();
          localityName = bdc.locality || bdc.city || bdc.principalSubdivision || '';
          if (!localityDept && bdc.principalSubdivision) {
            localityDept = bdc.principalSubdivision;
          }
          if (!localityRegion && bdc.countryName) {
            localityRegion = bdc.countryName;
          }
          if (bdc.countryName) {
            localityCountry = bdc.countryName;
          }
        }
      } catch (e) {
        // Fallback below
      }
    }

    // Fallback: nearest French station metadata
    if (!localityName && isFrench) {
      let closest = FRENCH_STATIONS[0];
      let minDist = Number.MAX_VALUE;
      for (const st of FRENCH_STATIONS) {
        const dLat = st.latitude - latitude;
        const dLon = st.longitude - longitude;
        const d = Math.sqrt(dLat * dLat + dLon * dLon);
        if (d < minDist) {
          minDist = d;
          closest = st;
        }
      }
      localityName = closest.name;
      localityDept = closest.department || '';
      localityRegion = closest.region || '';
    }

    if (!localityName) {
      localityName = `Position GPS (${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°)`;
    }

    const recordedGpsAlt = await resolveAndRecordLocalityAltitude({
      lat: latitude,
      lon: longitude,
      name: localityName,
      country: localityCountry,
      knownAltitude: elevation
    }).catch(() => null);
    if (recordedGpsAlt && typeof recordedGpsAlt.alt === 'number') {
      elevation = recordedGpsAlt.alt;
    }

    return {
      id: `gps-${latitude.toFixed(4)}-${longitude.toFixed(4)}`,
      name: localityName,
      department: localityDept || (isFrench ? "France" : "Localité"),
      region: localityRegion || (isFrench ? "Métropole" : "International"),
      country: localityCountry,
      countryCode: isFrench ? "FR" : "WLD",
      latitude: Math.round(latitude * 10000) / 10000,
      longitude: Math.round(longitude * 10000) / 10000,
      altitude: elevation,
      climateZone: `${getBioclimaticStage(elevation)} (${elevation} m)`,
      allTimeRecordMax: elevation > 2000 ? 24.0 : 41.0,
      allTimeRecordMin: elevation > 2000 ? -32.0 : -19.0,
      allTimeRecordRain24h: 120.0,
      isFrench,
      isMountain: elevation >= 800,
      isHighAltitude: elevation >= 1500,
      isWorldLocation: !isFrench
    };
  } catch (e) {
    return {
      id: `gps-${Date.now()}`,
      name: `Position GPS (${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°)`,
      department: "Position actuelle",
      region: "Direct",
      latitude,
      longitude,
      altitude: 100,
      climateZone: "Local",
      allTimeRecordMax: 40.0,
      allTimeRecordMin: -20.0,
      allTimeRecordRain24h: 100.0
    };
  }
}

/**
 * Parse YYYY-MM-DDTHH:MM local ISO string without browser timezone drift.
 */
function parseStationLocalParts(isoLocal?: string | null): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  datePrefix: string;
} {
  if (isoLocal && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(isoLocal)) {
    return {
      year: parseInt(isoLocal.slice(0, 4), 10),
      month: parseInt(isoLocal.slice(5, 7), 10),
      day: parseInt(isoLocal.slice(8, 10), 10),
      hour: parseInt(isoLocal.slice(11, 13), 10),
      minute: parseInt(isoLocal.slice(14, 16), 10),
      datePrefix: isoLocal.slice(0, 10),
    };
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
    hour: now.getHours(),
    minute: now.getMinutes(),
    datePrefix: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
  };
}

/**
 * Format station-local HHhMM after adding offsetMinutes from base station local time.
 */
function formatStationLocalOffset(
  base: ReturnType<typeof parseStationLocalParts>,
  offsetMinutes: number
): string {
  const utcMs = Date.UTC(base.year, base.month - 1, base.day, base.hour, base.minute + offsetMinutes);
  const d = new Date(utcMs);
  return `${String(d.getUTCHours()).padStart(2, '0')}h${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/**
 * Align strictly to the current 15-minute block (00, 15, 30, 45) in station local time
 * instead of matching only the hour (:00), which caused up to 50-minute drift.
 */
function findMinutely15IndexForLocalTime(
  minutelyTimes: string[] | undefined,
  curLocalIso?: string | null
): number {
  if (!Array.isArray(minutelyTimes) || minutelyTimes.length === 0) return -1;
  const parts = parseStationLocalParts(curLocalIso);
  const qMin = Math.floor(parts.minute / 15) * 15;
  const targetPrefix = `${parts.datePrefix}T${String(parts.hour).padStart(2, '0')}:${String(qMin).padStart(2, '0')}`;
  let idx = minutelyTimes.findIndex((t) => typeof t === 'string' && t.startsWith(targetPrefix));
  if (idx !== -1) return idx;
  const hourPrefix = `${parts.datePrefix}T${String(parts.hour).padStart(2, '0')}:`;
  idx = minutelyTimes.findIndex((t) => typeof t === 'string' && t.startsWith(hourPrefix));
  return idx;
}

export interface RealMultiModelPrecip3h {
  arome: { totalMm: number | null; onsetFormatted: string };
  ecmwf: { totalMm: number | null; onsetFormatted: string };
  gfs: { totalMm: number | null; onsetFormatted: string };
  hasAnyRealModel: boolean;
}

/**
 * Honest 3-hour precipitation nowcasting engine (< 3h)
 * Computes 21 continuous intervals with ZERO gaps:
 *   - 0 to 55 min: 12 x 5-min steps (linearly interpolated from minutely_15)
 *   - 60 to 180 min: 9 x 15-min steps (covers +60 min through +180 min cleanly)
 * Never fabricates radar echoes or synthetic multi-model multipliers.
 */
export function calculateNowcastingThreeHour(
  cur: any,
  hourlyData: any,
  currentHourIndexInHourly: number,
  minutely15Data: any,
  station: LocationPoint,
  altitude: number,
  snowRainLimit: number,
  realMultiModel?: RealMultiModelPrecip3h
): NowcastingThreeHourDiagnostic {
  const baseTime = parseStationLocalParts(cur?.time);
  const referenceTimeFormatted = formatStationLocalOffset(baseTime, 0);
  const wetWmoCodes = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 68, 69, 80, 81, 82, 95, 96, 99];
  const currentPrecip = Number(Math.max(0, cur?.precipitation || 0).toFixed(2));
  const currentCodeWet = wetWmoCodes.includes(cur?.weather_code);
  const isRainingNow = currentPrecip >= 0.02 || currentCodeWet;

  // Extract next 5 hours from hourly data so +180 min never reads out-of-bounds or stale index
  const nextHoursRain: number[] = [];
  const nextHoursSnowCm: number[] = [];
  const nextHoursProba: number[] = [];
  const nextHoursCodes: number[] = [];
  const nextHoursTemp: number[] = [];
  const nextHoursDew: number[] = [];
  const nextHoursHum: number[] = [];
  const nextHoursIso0: (number | undefined)[] = [];
  const nextHoursWindSpeed: number[] = [];
  const nextHoursWindGust: number[] = [];
  const nextHoursCape: number[] = [];
  const nextHoursLiftedIndex: number[] = [];

  for (let h = 0; h < 5; h++) {
    const idx = currentHourIndexInHourly + h;
    if (idx < (hourlyData?.time?.length || 0)) {
      const hTemp = Number(hourlyData.temperature_2m?.[idx] ?? cur?.temperature_2m ?? 12);
      const hHum = Number(hourlyData.relative_humidity_2m?.[idx] ?? cur?.relative_humidity_2m ?? 75);
      const hDew = Number(hourlyData.dew_point_2m?.[idx] ?? (hTemp - (100 - hHum) / 5));
      nextHoursRain.push(Math.max(0, Number(hourlyData.precipitation?.[idx] ?? 0)));
      nextHoursSnowCm.push(Math.max(0, Number(hourlyData.snowfall?.[idx] ?? 0)));
      nextHoursProba.push(Math.max(0, Math.min(100, Math.round(hourlyData.precipitation_probability?.[idx] ?? 0))));
      nextHoursCodes.push(Number(hourlyData.weather_code?.[idx] ?? 0));
      nextHoursTemp.push(hTemp);
      nextHoursDew.push(hDew);
      nextHoursHum.push(hHum);
      const isoVal = hourlyData.freezing_level_height?.[idx];
      nextHoursIso0.push(typeof isoVal === 'number' && Number.isFinite(isoVal) ? isoVal : undefined);
      nextHoursWindSpeed.push(Math.max(0, Number(hourlyData.wind_speed_10m?.[idx] ?? cur?.wind_speed_10m ?? 10)));
      nextHoursWindGust.push(Math.max(0, Number(hourlyData.wind_gusts_10m?.[idx] ?? cur?.wind_gusts_10m ?? 18)));
      nextHoursCape.push(Math.max(0, Number(hourlyData.cape?.[idx] ?? 0)));
      nextHoursLiftedIndex.push(Number(hourlyData.lifted_index?.[idx] ?? 3.0));
    } else {
      const fallbackTemp = Number(cur?.temperature_2m ?? 12);
      const fallbackHum = Number(cur?.relative_humidity_2m ?? 75);
      nextHoursRain.push(0);
      nextHoursSnowCm.push(0);
      nextHoursProba.push(0);
      nextHoursCodes.push(0);
      nextHoursTemp.push(fallbackTemp);
      nextHoursDew.push(fallbackTemp - (100 - fallbackHum) / 5);
      nextHoursHum.push(fallbackHum);
      nextHoursIso0.push(undefined);
      nextHoursWindSpeed.push(Math.round(cur?.wind_speed_10m ?? 10));
      nextHoursWindGust.push(Math.round(cur?.wind_gusts_10m ?? 18));
      nextHoursCape.push(0);
      nextHoursLiftedIndex.push(3.0);
    }
  }
  const hasWetWmoIn3h = nextHoursCodes.slice(0, 4).some((c) => wetWmoCodes.includes(c));
  const hasDrizzleWmoIn3h = nextHoursCodes.slice(0, 4).some((c) => c >= 51 && c <= 57);

  // Exact quarter-hour alignment in station local time
  const min15Index = findMinutely15IndexForLocalTime(minutely15Data?.time, cur?.time);
  const hasMinutely15Data =
    min15Index !== -1 &&
    Array.isArray(minutely15Data?.precipitation) &&
    minutely15Data.precipitation.length > min15Index;

  // Offset inside current 15-minute window (0..14 min) for accurate linear interpolation
  const intraQuarterMin = baseTime.minute % 15;

  const sampleAtMinute = (
    offsetMin: number
  ): {
    rateMmH: number;
    snowRateCmH: number;
    proba: number;
    weatherCode: number;
    tempC: number;
    dewPointC: number;
    humPct: number;
    iso0Meters?: number;
    cape: number;
    liftedIdx: number;
  } => {
    const absHourFrac = (baseTime.minute + offsetMin) / 60;
    const hFloor = Math.min(3, Math.floor(absHourFrac));
    const hFrac = Math.min(1, absHourFrac - hFloor);
    const hNext = Math.min(4, hFloor + 1);

    const hourlyRate = nextHoursRain[hFloor] * (1 - hFrac) + nextHoursRain[hNext] * hFrac;
    const hourlySnowRate = nextHoursSnowCm[hFloor] * (1 - hFrac) + nextHoursSnowCm[hNext] * hFrac;
    const hourlyProb = nextHoursProba[hFloor] * (1 - hFrac) + nextHoursProba[hNext] * hFrac;
    const tempC = Number((nextHoursTemp[hFloor] * (1 - hFrac) + nextHoursTemp[hNext] * hFrac).toFixed(1));
    const dewPointC = Number((nextHoursDew[hFloor] * (1 - hFrac) + nextHoursDew[hNext] * hFrac).toFixed(1));
    const humPct = Math.round(nextHoursHum[hFloor] * (1 - hFrac) + nextHoursHum[hNext] * hFrac);
    const iso0Meters = nextHoursIso0[hFloor] ?? nextHoursIso0[hNext];
    const cape = Math.round(nextHoursCape[hFloor] * (1 - hFrac) + nextHoursCape[hNext] * hFrac);
    const liftedIdx = Number((nextHoursLiftedIndex[hFloor] * (1 - hFrac) + nextHoursLiftedIndex[hNext] * hFrac).toFixed(1));
    const hourlyCode = nextHoursCodes[hFloor] ?? 0;

    if (hasMinutely15Data) {
      const mPos = (intraQuarterMin + offsetMin) / 15;
      const mFloor = min15Index + Math.floor(mPos);
      const mFrac = mPos - Math.floor(mPos);
      const mArr = minutely15Data.precipitation;
      const sArr = minutely15Data.snowfall;
      const cArr = minutely15Data.weather_code;
      const pArr = minutely15Data.precipitation_probability;
      const m0 = typeof mArr[mFloor] === 'number' ? mArr[mFloor] : null;
      const m1 = typeof mArr[mFloor + 1] === 'number' ? mArr[mFloor + 1] : m0;
      const s0 = typeof sArr?.[mFloor] === 'number' ? sArr[mFloor] : null;
      const s1 = typeof sArr?.[mFloor + 1] === 'number' ? sArr[mFloor + 1] : s0;
      const p0 = typeof pArr?.[mFloor] === 'number' ? pArr[mFloor] : hourlyProb;
      const p1 = typeof pArr?.[mFloor + 1] === 'number' ? pArr[mFloor + 1] : p0;
      const minCode = typeof cArr?.[mFloor] === 'number' ? cArr[mFloor] : hourlyCode;

      if (m0 !== null && m1 !== null) {
        let rate = (m0 * (1 - mFrac) + m1 * mFrac) * 4;
        let snowRate = s0 !== null && s1 !== null ? (s0 * (1 - mFrac) + s1 * mFrac) * 4 : hourlySnowRate;
        // Anchor t=0 smoothly to live current precipitation if reported right now
        if (offsetMin <= 10 && isRainingNow) {
          const anchorWeight = 1 - offsetMin / 15;
          rate = currentPrecip * anchorWeight + rate * (1 - anchorWeight);
        }
        return {
          rateMmH: Math.max(0, rate),
          snowRateCmH: Math.max(0, snowRate),
          proba: Math.max(0, Math.min(100, Math.round(p0 * (1 - mFrac) + p1 * mFrac))),
          weatherCode: minCode,
          tempC,
          dewPointC,
          humPct,
          iso0Meters,
          cape,
          liftedIdx,
        };
      }
    }

    // Honest hourly interpolation fallback (no artificial ramps or invented spikes)
    let rate = hourlyRate;
    let proba = hourlyProb;
    if (offsetMin <= 15 && isRainingNow) {
      const w = 1 - offsetMin / 20;
      rate = currentPrecip * w + hourlyRate * (1 - w);
      proba = Math.max(proba, 80);
    }
    return {
      rateMmH: Math.max(0, rate),
      snowRateCmH: Math.max(0, hourlySnowRate),
      proba: Math.max(0, Math.min(100, Math.round(proba))),
      weatherCode: hourlyCode,
      tempC,
      dewPointC,
      humPct,
      iso0Meters,
      cape,
      liftedIdx,
    };
  };

  const classifySlot = (
    rateMmH: number,
    slotHours: number,
    sampled: ReturnType<typeof sampleAtMinute>
  ) => {
    const wetBulbC = computeWetBulbTemp(sampled.tempC, sampled.humPct);
    const slotSnowRawCm = sampled.snowRateCmH * slotHours;
    const isWarmLayerAloft =
      sampled.iso0Meters !== undefined &&
      sampled.iso0Meters > altitude + 450 &&
      sampled.tempC <= 0.2 &&
      sampled.snowRateCmH <= 0.02 &&
      rateMmH >= 0.05;

    const phaseInfo = classifyPrecipitationPhase({
      rainMm: rateMmH,
      snowfallCm: sampled.snowRateCmH,
      temperature: sampled.tempC,
      dewPoint: sampled.dewPointC,
      wetBulbTemperature: wetBulbC,
      humidity: sampled.humPct,
      weatherCode: sampled.weatherCode,
      stationAltitude: altitude,
      isotherm0Meters: sampled.iso0Meters,
      snowRainLimitMeters: snowRainLimit,
      capeJkg: sampled.cape,
      liftedIndex: sampled.liftedIdx,
      isWarmLayerAloft,
      isDark: true,
    });

    let cat: NowcastingSlot['intensityCategory'] = 'SEC';
    let label = 'Temps sec';
    let microphysicsPhase: NowcastingSlot['microphysicsPhase'] = 'Sec';
    const colorClass = phaseInfo.badgeDarkCls;

    if (phaseInfo.id === 'VERGLAS') {
      cat = rateMmH >= 3.5 ? 'PLUIE_FORTE' : rateMmH >= 1.0 ? 'PLUIE_MODEREE' : 'BRUINE_TRACES';
      label = `${phaseInfo.label} (${rateMmH} mm/h)`;
      microphysicsPhase = 'Pluie verglaçante';
    } else if (phaseInfo.id === 'GRELE') {
      cat = 'ORAGE_GRELE';
      label = `${phaseInfo.label} (${rateMmH} mm/h)`;
      microphysicsPhase = 'Grêle';
    } else if (phaseInfo.id === 'ORAGE') {
      cat = rateMmH >= 8.0 ? 'AVERSE_VIOLENTE' : 'PLUIE_FORTE';
      label = `${phaseInfo.label} (${rateMmH} mm/h)`;
      microphysicsPhase = 'Averse orageuse';
    } else if (phaseInfo.id === 'GRESIL') {
      cat = rateMmH >= 8.0 ? 'ORAGE_GRELE' : rateMmH >= 3.5 ? 'PLUIE_FORTE' : 'PLUIE_MODEREE';
      label = `${phaseInfo.label} (${rateMmH} mm/h)`;
      microphysicsPhase = 'Grésil / Grêle';
    } else if (phaseInfo.id === 'NEIGE') {
      const snowAcc = Number((phaseInfo.estimatedSnowCm * slotHours).toFixed(1));
      cat =
        phaseInfo.estimatedSnowCm >= 2.5
          ? 'PLUIE_FORTE'
          : phaseInfo.estimatedSnowCm >= 0.8
          ? 'PLUIE_MODEREE'
          : 'PLUIE_FAIBLE';
      label =
        snowAcc > 0
          ? `${phaseInfo.label} (~${snowAcc} cm)`
          : `${phaseInfo.label} (${phaseInfo.estimatedSnowCm} cm/h)`;
      microphysicsPhase = 'Neige';
    } else if (phaseInfo.id === 'PLUIE_NEIGE') {
      cat = rateMmH >= 3.5 ? 'PLUIE_FORTE' : rateMmH >= 1.0 ? 'PLUIE_MODEREE' : 'PLUIE_FAIBLE';
      label = `Pluie-neige (${rateMmH} mm/h)`;
      microphysicsPhase = 'Pluie-Neige';
    } else if (phaseInfo.id === 'BRUINE') {
      cat = 'BRUINE_TRACES';
      label = rateMmH >= 0.05 ? `Bruine (${rateMmH} mm/h)` : `Traces / bruine`;
      microphysicsPhase = 'Bruine';
    } else if (phaseInfo.id === 'PLUIE') {
      if (rateMmH >= 20.0) {
        cat = 'ORAGE_GRELE';
        label = `Averse extrême (${rateMmH} mm/h)`;
        microphysicsPhase = 'Averse orageuse';
      } else if (rateMmH >= 8.0) {
        cat = 'AVERSE_VIOLENTE';
        label = `Forte averse (${rateMmH} mm/h)`;
        microphysicsPhase = 'Averse orageuse';
      } else if (rateMmH >= 3.5) {
        cat = 'PLUIE_FORTE';
        label = `Pluie forte (${rateMmH} mm/h)`;
        microphysicsPhase = 'Pluie';
      } else if (rateMmH >= 1.0) {
        cat = 'PLUIE_MODEREE';
        label = `Pluie modérée (${rateMmH} mm/h)`;
        microphysicsPhase = 'Pluie';
      } else {
        cat = 'BRUINE_TRACES';
        label = rateMmH >= 0.15 ? `Pluie faible (${rateMmH} mm/h)` : `Bruine / crachin (${rateMmH} mm/h)`;
        microphysicsPhase = 'Bruine';
      }
    }

    const slotSnowCm =
      phaseInfo.id === 'NEIGE' || phaseInfo.id === 'PLUIE_NEIGE'
        ? Number((Math.max(slotSnowRawCm, phaseInfo.estimatedSnowCm * slotHours)).toFixed(2))
        : 0;

    return {
      cat,
      label,
      colorClass,
      phase: microphysicsPhase,
      radarDbz: phaseInfo.radarDbz,
      precipPhaseId: phaseInfo.id,
      snowfallCm: slotSnowCm,
      barColor: phaseInfo.barColorDark,
      barStroke: phaseInfo.barStrokeDark,
      radarSummary: phaseInfo.radarNote,
      wetBulbTemperature: wetBulbC,
    };
  };

  const slots: NowcastingSlot[] = [];

  // 1. Hour 1: 12 slots of 5 min (0, 5, 10, ..., 55 min)
  for (let i = 0; i < 12; i++) {
    const offsetMin = i * 5;
    const sampled = sampleAtMinute(offsetMin);
    const rateMmH = sampled.rateMmH < 0.02 ? 0 : sampled.rateMmH < 0.1 ? Number(sampled.rateMmH.toFixed(2)) : Number(sampled.rateMmH.toFixed(1));
    const accumulatedMm = Number((rateMmH * (5 / 60)).toFixed(2));
    const cls = classifySlot(rateMmH, 5 / 60, sampled);
    const hWindIdx = Math.min(3, Math.floor((baseTime.minute + offsetMin) / 60));

    slots.push({
      minutes: offsetMin,
      timeLabel: formatStationLocalOffset(baseTime, offsetMin),
      rainRateMmH: rateMmH,
      accumulatedMm,
      probabilityPct: sampled.proba,
      radarDbz: cls.radarDbz,
      intensityCategory: cls.cat,
      intensityLabel: cls.label,
      colorClass: cls.colorClass,
      microphysicsPhase: cls.phase,
      windSpeedKmh: Math.round(nextHoursWindSpeed[hWindIdx] ?? 10),
      windGustKmh: Math.round(nextHoursWindGust[hWindIdx] ?? 18),
      precipPhaseId: cls.precipPhaseId,
      snowfallCm: cls.snowfallCm,
      temperature: sampled.tempC,
      dewPoint: sampled.dewPointC,
      wetBulbTemperature: cls.wetBulbTemperature,
      barColor: cls.barColor,
      barStroke: cls.barStroke,
      radarSummary: cls.radarSummary,
    });
  }

  // 2. Hours 2 & 3: 9 slots of 15 min (60, 75, 90, 105, 120, 135, 150, 165, 180 min) — NO skipped +60m
  for (let i = 0; i < 9; i++) {
    const offsetMin = 60 + i * 15;
    const sampled = sampleAtMinute(offsetMin);
    const rateMmH = sampled.rateMmH < 0.02 ? 0 : sampled.rateMmH < 0.1 ? Number(sampled.rateMmH.toFixed(2)) : Number(sampled.rateMmH.toFixed(1));
    const accumulatedMm = Number((rateMmH * (15 / 60)).toFixed(2));
    const cls = classifySlot(rateMmH, 15 / 60, sampled);
    const hWindIdx = Math.min(4, Math.floor((baseTime.minute + offsetMin) / 60));

    slots.push({
      minutes: offsetMin,
      timeLabel: formatStationLocalOffset(baseTime, offsetMin),
      rainRateMmH: rateMmH,
      accumulatedMm,
      probabilityPct: sampled.proba,
      radarDbz: cls.radarDbz,
      intensityCategory: cls.cat,
      intensityLabel: cls.label,
      colorClass: cls.colorClass,
      microphysicsPhase: cls.phase,
      windSpeedKmh: Math.round(nextHoursWindSpeed[hWindIdx] ?? 10),
      windGustKmh: Math.round(nextHoursWindGust[hWindIdx] ?? 18),
      precipPhaseId: cls.precipPhaseId,
      snowfallCm: cls.snowfallCm,
      temperature: sampled.tempC,
      dewPoint: sampled.dewPointC,
      wetBulbTemperature: cls.wetBulbTemperature,
      barColor: cls.barColor,
      barStroke: cls.barStroke,
      radarSummary: cls.radarSummary,
    });
  }

  // Calculate timeline synthesis & honest metrics
  const rainySlots = slots.filter((s) => s.rainRateMmH >= 0.02 || (s.snowfallCm || 0) >= 0.02);
  const hasPrecip = rainySlots.length > 0;
  const maxProbability3hPct = slots.reduce((m, s) => Math.max(m, s.probabilityPct), 0);
  const totalAccumulation3hMm = Number(slots.reduce((sum, s) => sum + s.accumulatedMm, 0).toFixed(1));
  const totalRainDurationMinutes = rainySlots.reduce((sum, s) => sum + (s.minutes < 60 ? 5 : 15), 0);

  let startSlot: NowcastingSlot | null = null;
  let endSlot: NowcastingSlot | null = null;
  let peakSlot: NowcastingSlot = slots[0];
  for (const s of slots) {
    if (s.rainRateMmH > peakSlot.rainRateMmH) peakSlot = s;
  }
  if (hasPrecip) {
    startSlot = rainySlots[0];
    endSlot = rainySlots[rainySlots.length - 1];
  }

  // Honest multi-model comparison: check wet signals before building headline
  const aromeTotal = realMultiModel?.arome.totalMm ?? null;
  const ecmwfTotal = realMultiModel?.ecmwf.totalMm ?? null;
  const gfsTotal = realMultiModel?.gfs.totalMm ?? null;
  const validModels = [aromeTotal, ecmwfTotal, gfsTotal].filter((v): v is number => typeof v === 'number');
  const anyModelWet3h = validModels.some((v) => v >= 0.05);

  let headline = '';
  let subtext = '';

  if (isRainingNow || (startSlot && startSlot.minutes === 0)) {
    const activeRate = Math.max(currentPrecip, slots[0]?.rainRateMmH || 0);
    const activePhase = slots[0]?.precipPhaseId;
    const phaseName =
      activePhase === 'VERGLAS'
        ? 'Pluie verglaçante'
        : activePhase === 'GRESIL'
        ? 'Grésil'
        : activePhase === 'NEIGE'
        ? 'Neige'
        : activePhase === 'PLUIE_NEIGE'
        ? 'Pluie-neige'
        : 'Précipitations';
    const rateLabel = activeRate >= 0.02 ? `${activeRate >= 0.1 ? activeRate.toFixed(1) : activeRate.toFixed(2)} mm/h` : 'bruine / fines gouttes';
    if (endSlot && endSlot.minutes < 180) {
      headline = `${phaseName} en cours (${rateLabel}) — Accalmie prévue vers ${endSlot.timeLabel}`;
      subtext = `Cumul attendu sur les 3 prochaines heures : ${totalAccumulation3hMm} mm (${totalAccumulation3hMm} L/m²) sur ~${totalRainDurationMinutes} min. Pic vers ${peakSlot.timeLabel} (${peakSlot.rainRateMmH} mm/h).`;
    } else {
      headline = `${phaseName} en cours (${rateLabel}) — Maintien possible sur 3 heures`;
      subtext = `Humidité précipitante sur ${station.name}. Cumul estimé : ${totalAccumulation3hMm} mm d'ici ${slots[slots.length - 1].timeLabel}.`;
    }
  } else if (hasPrecip && startSlot) {
    const durationText = totalRainDurationMinutes >= 60
      ? `${Math.floor(totalRainDurationMinutes / 60)}h${String(totalRainDurationMinutes % 60).padStart(2, '0')}`
      : `${totalRainDurationMinutes} min`;
    const totalSnow3h = Number(slots.reduce((sum, s) => sum + (s.snowfallCm || 0), 0).toFixed(1));
    const hasVerglas = slots.some((s) => s.precipPhaseId === 'VERGLAS');
    const hasGresil = slots.some((s) => s.precipPhaseId === 'GRESIL');
    const leadWord = hasVerglas
      ? 'Risque de verglas / pluie verglaçante'
      : hasGresil
      ? 'Averses de grésil attendues'
      : totalSnow3h >= 0.1
      ? `Neige attendue (~${totalSnow3h} cm)`
      : 'Précipitations attendues';
    headline = `${leadWord} vers ${startSlot.timeLabel} (dans ${startSlot.minutes} min)`;
    subtext = `Durée estimée ~${durationText} (cumul ${totalAccumulation3hMm} mm${totalSnow3h >= 0.1 ? ` / ~${totalSnow3h} cm de neige` : ''}). Intensité maximale prévue vers ${peakSlot.timeLabel} : ${peakSlot.rainRateMmH} mm/h (${peakSlot.microphysicsPhase.toLowerCase()}).`;
  } else if (maxProbability3hPct >= 60 || hasWetWmoIn3h) {
    headline = hasDrizzleWmoIn3h
      ? `Bruine / pluie fine probable (${maxProbability3hPct} %)`
      : `Averses ou pluie faible probables (${maxProbability3hPct} %)`;
    subtext = `Des signaux humides sont présents sur ${station.name} jusqu'à ${slots[slots.length - 1].timeLabel} : bruine, crachin ou passage pluvieux léger probables même avec un cumul faible.`;
  } else if (maxProbability3hPct >= 35 || anyModelWet3h) {
    headline = `Risque d'ondées ou de bruine (${maxProbability3hPct} %)`;
    subtext = `Au moins un modèle ou signal local détecte de l'humidité précipitante sur ${station.name} d'ici ${slots[slots.length - 1].timeLabel} : fines gouttes ou averses brèves possibles.`;
  } else if (maxProbability3hPct >= 20) {
    headline = `Temps variable — Risque faible de bruine / ondée (${maxProbability3hPct} %)`;
    subtext = `Pas de cumul important prévu sur ${station.name} jusqu'à ${slots[slots.length - 1].timeLabel}, mais quelques gouttes ou une bruine locale ne sont pas exclues.`;
  } else {
    headline = `Temps sec prévu sur les 3 prochaines heures`;
    subtext = `Aucune précipitation mesurable attendue sur ${station.name} jusqu'à ${slots[slots.length - 1].timeLabel} (probabilité maximale : ${maxProbability3hPct} %).`;
  }

  // Honest cell displacement computed directly from current wind speed
  const windDir = cur?.wind_direction_10m ?? 230;
  const windSpd = Math.max(0, Number(cur?.wind_speed_10m ?? 10));
  const cellVelocityKmh = Math.round(windSpd * 1.35 + (windSpd > 2 ? 4 : 0));
  const cellDirectionLabel = getCompassDirection(windDir);
  const cellMovementSummary =
    cellVelocityKmh < 12
      ? 'Flux très faible : d’éventuelles averses stagneraient plus longtemps au même endroit.'
      : cellVelocityKmh < 28
        ? 'Déplacement modéré des masses nuageuses selon le vent dominant.'
        : 'Flux dynamique : les averses circulent rapidement sans stagnation prolongée.';

  // Convective indices (honest defaults when API omits CAPE/LI)
  const cape = Math.round(nextHoursCape[0] ?? 0);
  const liftedIdx = Number((nextHoursLiftedIndex[0] ?? 3.0).toFixed(1));
  const hailRisk = cape > 1500 && liftedIdx < -4 ? 55 : cape > 800 && liftedIdx < -2 ? 25 : cape > 400 ? 10 : 0;

  let consensusSummary = 'Comparatif multi-modèles indisponible pour ce point (donnée principale utilisée ci-dessus).';
  let reliabilityLevel: 'Haute' | 'Moyenne' | 'Indicative' = hasMinutely15Data ? 'Haute' : 'Moyenne';

  if (validModels.length >= 2) {
    const spread = Math.max(...validModels) - Math.min(...validModels);
    const allDry = validModels.every((v) => v < 0.05);
    const allWet = validModels.every((v) => v >= 0.1);
    if (allDry) {
      consensusSummary = `Accord entre ${validModels.length} modèles numériques sur un temps sec au cours des 3 prochaines heures.`;
      reliabilityLevel = 'Haute';
    } else if (allWet && spread <= 1.5) {
      consensusSummary = `Bon accord entre ${validModels.length} modèles sur l'arrivée de pluie ou bruine (écart limité à ${spread.toFixed(1)} mm sur 3h).`;
      reliabilityLevel = 'Haute';
    } else {
      consensusSummary = `Divergence entre modèles (écart de ${spread.toFixed(1)} mm sur 3h) : des bruines ou averses locales restent possibles.`;
      reliabilityLevel = 'Moyenne';
    }
  } else if (!hasMinutely15Data) {
    reliabilityLevel = 'Indicative';
  }

  return {
    statusHeadline: headline,
    statusSubtext: subtext,
    isRainingNow,
    hasPrecipitationIn3h: hasPrecip,
    currentIntensityMmH: currentPrecip,
    currentRadarDbz: currentPrecip >= 0.02 ? Math.min(65, Math.max(8, Math.round(10 * Math.log10(200 * Math.pow(currentPrecip, 1.6))))) : 0,
    totalAccumulation3hMm,
    totalRainDurationMinutes,
    startMinuteOffset: startSlot ? startSlot.minutes : null,
    startTimeFormatted: startSlot ? startSlot.timeLabel : null,
    endMinuteOffset: endSlot ? endSlot.minutes : null,
    endTimeFormatted: endSlot ? endSlot.timeLabel : null,
    peakMinuteOffset: hasPrecip && peakSlot ? peakSlot.minutes : null,
    peakTimeFormatted: hasPrecip && peakSlot ? peakSlot.timeLabel : null,
    peakIntensityMmH: hasPrecip && peakSlot ? peakSlot.rainRateMmH : 0,
    peakRadarDbz: hasPrecip && peakSlot ? peakSlot.radarDbz : 0,
    dominantPrecipType: hasPrecip ? (peakSlot?.microphysicsPhase || 'Pluie') : 'Sec',
    cellVelocityKmh,
    cellDirectionLabel,
    cellMovementSummary,
    capeConvectiveJkg: cape,
    liftedIndex: liftedIdx,
    hailRiskPercent: hailRisk,
    snowRainLimitMeters: snowRainLimit,
    isothermieRisk: currentPrecip > 3.0 && altitude >= snowRainLimit - 400,
    maxProbability3hPct,
    hasMinutely15Data,
    dataSourceLabel: hasMinutely15Data ? 'Prévision haute résolution 15 min + horaire' : 'Interpolation horaire Open-Meteo',
    reliabilityLevel,
    referenceTimeFormatted,
    slots,
    multiModelComparison: {
      aromeOnsetFormatted: realMultiModel?.arome.onsetFormatted ?? 'Non disponible',
      arome3hTotalMm: aromeTotal,
      ecmwfOnsetFormatted: realMultiModel?.ecmwf.onsetFormatted ?? 'Non disponible',
      ecmwf3hTotalMm: ecmwfTotal,
      gfsOnsetFormatted: realMultiModel?.gfs.onsetFormatted ?? 'Non disponible',
      gfs3hTotalMm: gfsTotal,
      consensusSummary,
      isRealMultiModel: Boolean(realMultiModel?.hasAnyRealModel),
    },
  };
}

const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes pour réactualisation haute fréquence des précipitations radar
const memoryCache = new Map<string, { timestamp: number; data: any }>();

function getCachedData<T>(key: string): T | null {
  try {
    const mem = memoryCache.get(key);
    if (mem && Date.now() - mem.timestamp < CACHE_TTL_MS) {
      return mem.data as T;
    }
    const stored = localStorage.getItem(key);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Date.now() - parsed.timestamp < CACHE_TTL_MS) {
        memoryCache.set(key, parsed);
        return parsed.data as T;
      }
      // On conserve l'entrée dans localStorage (sans la supprimer) afin de pouvoir
      // servir la dernière météo enregistrée en mode hors-ligne si la connexion coupe.
    }
  } catch (e) {
    // Ignore storage exceptions
  }
  return null;
}

function getOfflineCachedData<T>(key: string, stationId?: string): { data: T; timestamp: number } | null {
  try {
    const mem = memoryCache.get(key);
    if (mem && mem.data) {
      return { data: mem.data as T, timestamp: mem.timestamp };
    }
    const stored = localStorage.getItem(key);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && parsed.data) {
        return { data: parsed.data as T, timestamp: parsed.timestamp || Date.now() };
      }
    }
    if (stationId) {
      const lastGlobal = localStorage.getItem('instant_meteo_last_recorded_weather');
      if (lastGlobal) {
        const parsedGlobal = JSON.parse(lastGlobal);
        if (parsedGlobal && parsedGlobal.stationId === stationId && parsedGlobal.data) {
          return { data: parsedGlobal.data as T, timestamp: parsedGlobal.timestamp || Date.now() };
        }
      }
    }
  } catch (e) {
    // Ignore storage exceptions
  }
  return null;
}

function setCachedData<T>(key: string, data: T, stationId?: string): void {
  try {
    const entry = { timestamp: Date.now(), data };
    memoryCache.set(key, entry);
    localStorage.setItem(key, JSON.stringify(entry));
    if (stationId) {
      localStorage.setItem(
        'instant_meteo_last_recorded_weather',
        JSON.stringify({ stationId, timestamp: entry.timestamp, data })
      );
    }
  } catch (e) {
    // Ignore storage quota limits
  }
}

const inFlightWeatherRequests = new Map<string, Promise<{
  current: CurrentWeather;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
  anomaly: ClimateAnomaly;
  isFromCache?: boolean;
  cachedAt?: string;
}>>();

async function fetchJsonWithTimeoutResilient(url: string, timeoutMs = 10000): Promise<any | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    const json = await res.json();
    if (
      !json ||
      json.error ||
      !json.current ||
      !Array.isArray(json.hourly?.time) ||
      !Array.isArray(json.daily?.time)
    ) {
      return null;
    }
    return json;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchPrimaryOpenMeteoWeather(
  lat: number,
  lon: number,
  alt: number
): Promise<any> {
  const pressureSoundingVars = [
    1000, 950, 925, 900, 850, 800, 700, 600, 500,
  ]
    .map((p) => `temperature_${p}hPa,geopotential_height_${p}hPa,relative_humidity_${p}hPa`)
    .join(',');
  const fullQuery = `latitude=${lat}&longitude=${lon}&elevation=${alt}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,snowfall,snow_depth,weather_code,surface_pressure,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m&minutely_15=precipitation,precipitation_probability,weather_code,rain,snowfall&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,snowfall,snow_depth,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,pressure_msl,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,direct_radiation,diffuse_radiation,uv_index,freezing_level_height,${pressureSoundingVars},cape,lifted_index,convective_inhibition,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration,precipitation_sum,precipitation_probability_max,uv_index_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunshine_duration,et0_fao_evapotranspiration&timezone=auto&forecast_days=16&past_days=2`;
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?${fullQuery}`;

  const isHttpOrigin = typeof window !== 'undefined' && window.location.protocol.startsWith('http');
  const liteQuery = `latitude=${lat}&longitude=${lon}&elevation=${alt}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,snowfall,snow_depth,weather_code,surface_pressure,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,snowfall,snow_depth,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,pressure_msl,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,direct_radiation,diffuse_radiation,uv_index,freezing_level_height,${pressureSoundingVars},cape,lifted_index,convective_inhibition,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration,precipitation_sum,precipitation_probability_max,uv_index_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunshine_duration,et0_fao_evapotranspiration&timezone=auto&forecast_days=7`;

  let data: any = null;

  // 1. Cached same-origin server proxy FIRST (5-min cache, dedup, stale fallback against 429!)
  if (isHttpOrigin) {
    data = await fetchJsonWithTimeoutResilient(`/api/open-meteo/forecast?${fullQuery}`, 9000);
    if (data) return data;
  }

  // 2. Single direct Open-Meteo fallback (e.g. if APK/standalone or proxy unreachable)
  data = await fetchJsonWithTimeoutResilient(weatherUrl, 9000);
  if (data) return data;

  // 3. Lite fallback via cached proxy first, then direct
  if (isHttpOrigin) {
    data = await fetchJsonWithTimeoutResilient(`/api/open-meteo/forecast?${liteQuery}`, 9000);
    if (data) return data;
  }
  data = await fetchJsonWithTimeoutResilient(`https://api.open-meteo.com/v1/forecast?${liteQuery}`, 9000);
  if (data) return data;

  throw new Error('Erreur Open-Meteo: toutes les tentatives ont échoué');
}

/**
 * Fetch full weather data + altitude metrics + air quality + climate anomalies
 */
export async function fetchWeatherData(station: LocationPoint): Promise<{
  current: CurrentWeather;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
  anomaly: ClimateAnomaly;
  isFromCache?: boolean;
  cachedAt?: string;
}> {
  const safeLat = Number.isFinite(station.latitude) ? station.latitude : 48.8566;
  const safeLon = Number.isFinite(station.longitude) ? station.longitude : 2.3522;
  const cacheKey = `meteo_cache_v2_${station.id}_${safeLat.toFixed(3)}_${safeLon.toFixed(3)}`;

  // Si l'utilisateur est hors-ligne ou réseau coupé : consultation instantanée via IndexedDB puis localStorage
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const idbEntry = await getWeatherFromIndexedDB(cacheKey, station.id).catch(() => null);
    if (idbEntry && idbEntry.data) {
      return {
        ...idbEntry.data,
        isFromCache: true,
        cachedAt: idbEntry.savedAtFormatted || new Date(idbEntry.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      };
    }
    const globalIdb = await getLatestAnyWeatherFromIndexedDB().catch(() => null);
    if (globalIdb && globalIdb.data) {
      return {
        ...globalIdb.data,
        isFromCache: true,
        cachedAt: globalIdb.savedAtFormatted || new Date(globalIdb.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      };
    }
    const offlineEntry = getOfflineCachedData<{
      current: CurrentWeather;
      hourly: HourlyForecast[];
      daily: DailyForecast[];
      anomaly: ClimateAnomaly;
    }>(cacheKey, station.id);
    if (offlineEntry) {
      const cachedAt = new Date(offlineEntry.timestamp).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return { ...offlineEntry.data, isFromCache: true, cachedAt };
    }
  }

  const cached = getCachedData<{
    current: CurrentWeather;
    hourly: HourlyForecast[];
    daily: DailyForecast[];
    anomaly: ClimateAnomaly;
  }>(cacheKey);

  if (cached) {
    const freshEph = calculateSolarEphemeris(station.latitude, station.longitude, new Date());
    const freshIsDay = freshEph.isSunAboveHorizon ?? cached.current.isDay ?? true;
    const refreshedCurrent: CurrentWeather = {
      ...cached.current,
      solarEphemeris: freshEph,
      isDay: freshIsDay,
      weatherDescription: getWeatherDescription(cached.current.weatherCode, freshIsDay).label,
    };
    return { ...cached, current: refreshedCurrent, isFromCache: false };
  }

  const existingInFlight = inFlightWeatherRequests.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const runFetchPromise = (async (): Promise<{
    current: CurrentWeather;
    hourly: HourlyForecast[];
    daily: DailyForecast[];
    anomaly: ClimateAnomaly;
    isFromCache?: boolean;
    cachedAt?: string;
  }> => {
  try {
    const lat = safeLat;
    const lon = safeLon;
    const altEntry = await resolveAndRecordLocalityAltitude({
      lat,
      lon,
      name: station.name,
      country: station.country,
      knownAltitude: station.altitude
    }).catch(() => ({
      alt: station.altitude ?? 0,
      coastal: 0,
      relief: undefined,
      exposure: undefined
    }));
    const alt = Math.round(Number.isFinite(altEntry.alt) ? altEntry.alt : 0);
    const terrainMeta: TerrainMeta = {
      alt,
      coastal: typeof altEntry.coastal === 'number' ? altEntry.coastal : 0,
      relief: typeof altEntry.relief === 'number' ? altEntry.relief : Math.min(1, Math.max(0, alt / 1500)),
      exposure: typeof altEntry.exposure === 'number' ? altEntry.exposure : Math.min(1.4, Math.max(0.2, 0.25 + alt / 2500))
    };
    const htmlRegion = regionForLocation(
      station.countryCode || (station.isFrench ? 'FR' : ''),
      lat,
      lon
    );

    const inArome = lat >= 38 && lat <= 53.5 && lon >= -5.5 && lon <= 10.5;
    const inIconD2 = lat >= 43.2 && lat <= 55.5 && lon >= 1.5 && lon <= 17.5;
    const isEuroZone = lat >= 34 && lat <= 72 && lon >= -15 && lon <= 32;
    const inNordic = lat >= 54 && lat <= 72 && lon >= 3 && lon <= 32;
    const inHrrrConus = lat >= 24 && lat <= 51 && lon >= -130 && lon <= -60;
    const inJapanAsia = lat >= 24 && lat <= 47 && lon >= 122 && lon <= 149;

    let worldZoneLabel = 'Modèles globaux (ECMWF · ICON · GFS · UKMO · GEM)';
    const regionalUpperList: string[] = [];
    if (inArome && inIconD2) {
      regionalUpperList.push('meteofrance_arome_france_hd', 'icon_d2', 'meteofrance_seamless');
      worldZoneLabel = 'Alpes / France (AROME HD 1,3 km · ICON-D2 2 km · ECMWF · ICON-EU)';
    } else if (inArome) {
      regionalUpperList.push('meteofrance_arome_france_hd', 'meteofrance_seamless');
      worldZoneLabel = 'France / Pyrénées / Ibérie (AROME HD 1,3 km · ARPEGE · ECMWF)';
    } else if (inIconD2) {
      regionalUpperList.push('icon_d2');
      worldZoneLabel = 'Alpes centrales / Europe (ICON-D2 2 km · ICON-EU · ECMWF)';
    } else if (inNordic) {
      regionalUpperList.push('metno_seamless');
      worldZoneLabel = 'Scandinavie / Nordique (MET Nordic 2,5 km · ICON-EU · ECMWF)';
    } else if (inHrrrConus) {
      regionalUpperList.push('ncep_hrrr_conus');
      worldZoneLabel = 'Amérique du Nord (NOAA HRRR 3 km · GEM · GFS · ECMWF)';
    } else if (inJapanAsia) {
      regionalUpperList.push('jma_seamless');
      worldZoneLabel = 'Japon / Asie-Pacifique (JMA 5 km · ECMWF · ICON · GFS)';
    } else if (isEuroZone) {
      worldZoneLabel = 'Europe (ICON-EU 7 km · ECMWF · GFS · UKMO)';
    }

    regionalUpperList.push('ecmwf_ifs025');
    if (isEuroZone) regionalUpperList.push('icon_eu');
    regionalUpperList.push('icon_seamless', 'gfs_seamless', 'ukmo_seamless', 'gem_seamless');

    const mmSurfaceModels = inArome
      ? 'meteofrance_seamless,meteofrance_arome_france,ecmwf_ifs025,icon_seamless,icon_eu,gfs_seamless,ukmo_seamless'
      : isEuroZone
      ? 'ecmwf_ifs025,icon_eu,icon_seamless,gfs_seamless,ukmo_seamless,gem_seamless'
      : 'ecmwf_ifs025,icon_seamless,gfs_seamless,ukmo_seamless,gem_seamless';
    const mmUpperModels = Array.from(new Set(regionalUpperList)).join(',');
    const fullSoundingQuery = [1000, 950, 925, 900, 850, 800, 700, 600, 500]
      .map((p) => `temperature_${p}hPa,geopotential_height_${p}hPa,relative_humidity_${p}hPa`)
      .join(',');

    const clampLatN = (v: number) => Math.max(-89.9, Math.min(89.9, v));
    const wrapLonN = (v: number) => ((((v + 180) % 360) + 360) % 360) - 180;
    const neighborSpecs = [
      { id: 'reg-north', name: 'Secteur Nord (~20 km)', roleLabel: 'Secteur régional Nord', lat: clampLatN(lat + 0.18), lon: wrapLonN(lon), distanceKm: 20 },
      { id: 'reg-south', name: 'Secteur Sud (~20 km)', roleLabel: 'Secteur régional Sud', lat: clampLatN(lat - 0.18), lon: wrapLonN(lon), distanceKm: 20 },
      { id: 'reg-west', name: 'Secteur Ouest (~20 km)', roleLabel: 'Secteur régional Ouest', lat: clampLatN(lat), lon: wrapLonN(lon - 0.25), distanceKm: 20 },
      { id: 'reg-east', name: 'Secteur Est (~20 km)', roleLabel: 'Secteur régional Est', lat: clampLatN(lat), lon: wrapLonN(lon + 0.25), distanceKm: 20 },
    ];

    const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen&timezone=auto`;
    const multiModelLiveUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&elevation=${alt}&hourly=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m&models=${mmSurfaceModels}&past_days=1&forecast_days=2&timezone=auto`;
    const multiModelUpperUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=surface_pressure,temperature_2m,relative_humidity_2m,freezing_level_height,${fullSoundingQuery}&models=${mmUpperModels}&forecast_days=1&timezone=auto`;
    const neighborValleysUrl = `https://api.open-meteo.com/v1/forecast?latitude=${neighborSpecs.map((n) => n.lat.toFixed(4)).join(',')}&longitude=${neighborSpecs.map((n) => n.lon.toFixed(4)).join(',')}&hourly=freezing_level_height,temperature_2m,relative_humidity_2m,precipitation,surface_pressure,temperature_925hPa,geopotential_height_925hPa,temperature_850hPa,geopotential_height_850hPa,temperature_700hPa,geopotential_height_700hPa,temperature_600hPa,geopotential_height_600hPa&forecast_days=1&timezone=auto`;

    const [weatherData, aqiRes, multiModelLiveRes, multiModelUpperRes, multiConsensus, neighborValleysRes, liveRadarPixels] = await Promise.all([
      fetchPrimaryOpenMeteoWeather(lat, lon, alt),
      fetch(aqiUrl).catch(() => null),
      fetch(multiModelLiveUrl).catch(() => null),
      fetch(multiModelUpperUrl).catch(() => null),
      fetchMultiModelConsensusForStation({ ...station, altitude: alt }).catch(() => null),
      fetch(neighborValleysUrl).catch(() => null),
      analyzeLiveRadarPixelsWeb(lat, lon).catch((): LiveRadarPixelResult | null => null),
    ]);
    
    // Parse Air Quality & CAMS Pollen
    let aqiValue = 25;
    let rawCamsPollen: RawCamsPollenInput | null = null;
    let detailedAqi: DetailedAirQuality = {
      aqi: 25,
      label: "Bonne",
      color: "text-green-400",
      advice: "Air pur, conditions favorables.",
      pm25: 8.2,
      pm10: 14.5,
      no2: 12.0,
      o3: 45.0,
      so2: 2.1,
      uvIndex: 4.5
    };

    if (aqiRes && aqiRes.ok) {
      const aqiData = await aqiRes.json();
      if (aqiData.current) {
        const curAqi = aqiData.current;
        aqiValue = Math.round(curAqi.european_aqi ?? 25);
        rawCamsPollen = {
          alder_pollen: curAqi.alder_pollen ?? null,
          birch_pollen: curAqi.birch_pollen ?? null,
          grass_pollen: curAqi.grass_pollen ?? null,
          mugwort_pollen: curAqi.mugwort_pollen ?? null,
          olive_pollen: curAqi.olive_pollen ?? null,
          ragweed_pollen: curAqi.ragweed_pollen ?? null
        };
        const aqiInfo = getAirQualityLabel(aqiValue);
        detailedAqi = {
          aqi: aqiValue,
          label: aqiInfo.label,
          color: aqiInfo.color,
          advice: aqiInfo.advice,
          pm25: Math.round((curAqi.pm2_5 ?? 8.2) * 10) / 10,
          pm10: Math.round((curAqi.pm10 ?? 14.5) * 10) / 10,
          no2: Math.round((curAqi.nitrogen_dioxide ?? 12.0) * 10) / 10,
          o3: Math.round((curAqi.ozone ?? 45.0) * 10) / 10,
          so2: Math.round((curAqi.sulphur_dioxide ?? 2.1) * 10) / 10,
          uvIndex: 4.5
        };
      }
    }

    const cur = weatherData.current;
    const dailyData = weatherData.daily;
    const hourlyData = weatherData.hourly;

    const weatherDesc = getWeatherDescription(cur.weather_code, cur.is_day === 1);
    const aqiInfo = getAirQualityLabel(aqiValue);

    // Precise Local Station Time alignment (Handles timezones and past_days accurately)
    const curLocalTimeStr: string = cur.time || new Date().toISOString();
    const todayDateStr = curLocalTimeStr.split('T')[0];
    const curHourPrefix = curLocalTimeStr.slice(0, 13);

    // Find exact index of today in dailyData.time
    let todayDailyIndex = dailyData.time ? dailyData.time.findIndex((t: string) => t === todayDateStr) : 0;
    if (todayDailyIndex === -1) {
      // With past_days=2, today is typically at index 2, or index 0 if no past_days
      todayDailyIndex = Math.min(2, Math.max(0, (dailyData.time?.length || 1) - 1));
    }

    // Find index of current hour in hourlyData.time
    let currentHourIndexInHourly = -1;
    if (hourlyData.time && Array.isArray(hourlyData.time)) {
      currentHourIndexInHourly = hourlyData.time.findIndex((t: string) => t.startsWith(curHourPrefix));
      if (currentHourIndexInHourly === -1) {
        currentHourIndexInHourly = hourlyData.time.findIndex((t: string) => t.startsWith(todayDateStr));
      }
    }
    if (currentHourIndexInHourly === -1) {
      currentHourIndexInHourly = Math.min(48, Math.max(0, (hourlyData.time?.length || 50) - 25));
    }

    // Altitude & Mountain calculations
    const baseUv = dailyData.uv_index_max?.[todayDailyIndex] ?? 4.0;
    // UV increases by ~10% per 1000m altitude
    const uvElevationFactor = Number((1 + (alt / 1000) * 0.10).toFixed(2));
    const uvAdjustedAltitude = Number((baseUv * uvElevationFactor).toFixed(1));
    detailedAqi.uvIndex = uvAdjustedAltitude;

    // Freezing level (Isotherme 0°C) with advanced atmospheric physics & isothermie
    const nowTime = new Date();
    const currentMonthIndex = nowTime.getMonth();
    const normals = getNormalsForStation(station.id, station.latitude, station.altitude, station.name, station.country, station.longitude);

    const currentPrecip = cur.precipitation || 0;
    const currentHum = cur.relative_humidity_2m ?? 65;
    const modelFreezingLevel = hourlyData.freezing_level_height?.[currentHourIndexInHourly] ?? null;
    const currentSoundingLevels = extractOpenMeteoSoundingAt(hourlyData, currentHourIndexInHourly);

    // Pressures: QFE (surface) and QNH (sea-level MSL)
    const qfe = Math.round(cur.surface_pressure ?? (1013.25 * Math.pow(1 - (0.0065 * alt) / 288.15, 5.255)));
    const qnh = Math.round(cur.pressure_msl ?? 1015);

    let isoDiag = getIsothermComprehensiveDiagnostic({
      stationAltitude: alt,
      temperature: cur.temperature_2m,
      relativeHumidity: currentHum,
      precipitationMm: currentPrecip,
      surfacePressureHpa: cur.surface_pressure ?? qfe,
      modelFreezingHeight: modelFreezingLevel,
      soundingLevels: currentSoundingLevels,
      isNight: !cur.is_day,
      month: currentMonthIndex
    });

    // Mountain inversion and slope warming
    const isValley = (alt < 700 && (station.region || '').includes('Alpes')) || (station.name || '').includes('Mouthe') || (station.department || '').includes('Jura');
    const thermalInversion: 'Nulle' | 'Modérée' | 'Forte (Lac d\'air froid en vallée)' = 
      (isValley && cur.temperature_2m <= 2 && !cur.is_day) ? 'Forte (Lac d\'air froid en vallée)' : (isValley && cur.temperature_2m <= 5) ? 'Modérée' : 'Nulle';
    const slopeWarmingBonus = (cur.is_day && cur.temperature_2m > 5 && alt >= 600) ? 2.5 : 0;

    // Dew point & Frost risk level
    const dewPoint = cur.dew_point_2m ? Math.round(cur.dew_point_2m * 10) / 10 : Math.round((cur.temperature_2m - ((100 - cur.relative_humidity_2m) / 5)) * 10) / 10;
    const minTempToday = dailyData.temperature_2m_min?.[todayDailyIndex] ?? cur.temperature_2m;
    const maxTempToday = dailyData.temperature_2m_max?.[todayDailyIndex] ?? cur.temperature_2m;
    let frostRiskLevel: 'AUCUN' | 'FAIBLE' | 'MODÉRÉ' | 'ÉLEVÉ' | 'CRITIQUE' = 'AUCUN';
    if (minTempToday <= -5 || cur.temperature_2m <= -5) {
      frostRiskLevel = 'CRITIQUE';
    } else if (minTempToday <= 0 || cur.temperature_2m <= 0) {
      frostRiskLevel = 'ÉLEVÉ';
    } else if (minTempToday <= 3) {
      frostRiskLevel = 'MODÉRÉ';
    } else if (minTempToday <= 6) {
      frostRiskLevel = 'FAIBLE';
    }

    // Degree days DJU (base 18°C heating, base 24°C cooling)
    const meanTempToday = (maxTempToday + minTempToday) / 2;
    const djuHeat = Number(Math.max(0, 18 - meanTempToday).toFixed(1));
    const djuCool = Number(Math.max(0, meanTempToday - 24).toFixed(1));
    const et0 = Math.round((dailyData.et0_fao_evapotranspiration?.[todayDailyIndex] ?? 3.5) * 10) / 10;

    let altitudeMetrics: MountainAltitudeMetrics = {
      altitudeMeters: alt,
      bioclimaticStage: getBioclimaticStage(alt),
      isotherm0Altitude: isoDiag.isotherm0Meters,
      snowRainLimitAltitude: isoDiag.snowRainLimitMeters,
      wetBulbZeroAltitudeMeters: isoDiag.wetBulbZeroMeters,
      groundSnowLimitAltitude: isoDiag.groundSnowLimitMeters,
      isothermStationDeltaMeters: isoDiag.deltaStationMeters,
      isothermieRisk: isoDiag.isothermieRisk,
      isothermieDropMeters: isoDiag.isothermieDropMeters,
      isothermStatusLabel: isoDiag.isothermStatusLabel,
      freezingLevelAltitudeMeters: isoDiag.isotherm0Meters,
      thermalInversionStrength: thermalInversion,
      slopeWarmingBonusC: slopeWarmingBonus,
      lapseRate: -Number((computeHumidityCalibratedLapseRate(currentHum, currentPrecip, cur.temperature_2m, cur.cloud_cover) * 100).toFixed(2)),
      qfePressure: qfe,
      qnhPressure: qnh,
      uvElevationFactor,
      uvSnowReflectanceIndex: alt > 1500 ? 1.8 : 1.0,
      frostRiskLevel,
      dewPoint,
      evapotranspirationEt0: et0,
      djuHeat,
      djuCool
    };

    let snowRainLimit = isoDiag.snowRainLimitMeters;
    let isotherm0 = isoDiag.isotherm0Meters;

    const utcOffsetSec: number | undefined =
      typeof weatherData.utc_offset_seconds === 'number'
        ? weatherData.utc_offset_seconds
        : undefined;
    const todaySunriseIso: string | undefined = dailyData.sunrise?.[todayDailyIndex];
    const todaySunsetIso: string | undefined = dailyData.sunset?.[todayDailyIndex];

    const solarEphemeris = calculateSolarEphemeris(lat, lon, nowTime, {
      sunriseIso: todaySunriseIso,
      sunsetIso: todaySunsetIso,
      utcOffsetSeconds: utcOffsetSec,
      localTimeIso: curLocalTimeStr
    });
    const moonPhase = calculateMoonPhase(nowTime, lat, lon, utcOffsetSec);
    const barometricTrend = calculateBarometricTrend(qfe, qnh);

    // ==========================================
    // 1. EXTRACT EXACT LAST 24 HOURS (Past Hours)
    // ==========================================
    const pastHourly: PastHourObservation[] = [];
    const pastStartIndex = Math.max(0, currentHourIndexInHourly - 24);
    for (let p = pastStartIndex; p < currentHourIndexInHourly; p++) {
      const pTimeStr = hourlyData.time[p];
      const pDate = new Date(pTimeStr);
      const pHour = pDate.getHours();
      const pTemp = Math.round(hourlyData.temperature_2m[p] * 10) / 10;
      const pRain = Math.round((hourlyData.precipitation[p] || 0) * 10) / 10;
      const pHum = Math.round(hourlyData.relative_humidity_2m[p] || 65);
      const pDew = hourlyData.dew_point_2m ? Math.round(hourlyData.dew_point_2m[p] * 10) / 10 : Math.round(pTemp - (100 - pHum) / 5);
      const pWind = Math.round(hourlyData.wind_speed_10m[p] || 10);
      const pApparent = calculateReliableFeelsLike(pTemp, pHum, pWind, 0, hourlyData.apparent_temperature?.[p]);
      const pGust = Math.round(hourlyData.wind_gusts_10m?.[p] ?? pWind * 1.3);
      const pPress = Math.round(hourlyData.surface_pressure?.[p] ?? qfe);
      const pCode = hourlyData.weather_code[p];
      const isPastDay = hourlyData.is_day?.[p] !== undefined ? hourlyData.is_day[p] === 1 : (pHour >= 8 && pHour <= 18);
      const pDesc = getWeatherDescription(pCode, isPastDay).label;
      const hoursAgo = currentHourIndexInHourly - p;

      // 3-hour diurnal slot normal for that hour
      const slotNormalInfo = getThreeHourSlotNormal(station.id, lat, alt, currentMonthIndex, pHour, station.name, station.country, station.longitude);
      const tempAnomalyVsSlot = Number((pTemp - slotNormalInfo.slotNormalTemp).toFixed(1));

      const isYesterday = pDate.getDate() !== nowTime.getDate();
      const hourLabel = isYesterday ? `${pHour.toString().padStart(2, '0')}h (hier)` : `${pHour.toString().padStart(2, '0')}h`;

      pastHourly.push({
        timestamp: pTimeStr,
        hourLabel,
        hoursAgo,
        temperature: pTemp,
        apparentTemperature: pApparent,
        rainMm: pRain,
        humidity: pHum,
        dewPoint: pDew,
        windSpeed: pWind,
        windGust: pGust,
        windDirectionDeg: hourlyData.wind_direction_10m?.[p],
        pressureHpa: pPress,
        weatherCode: pCode,
        weatherDescription: pDesc,
        isDay: isPastDay,
        normal3hSlotTemp: slotNormalInfo.slotNormalTemp,
        tempAnomalyVsSlot
      });
    }

    // ==========================================
    // 2. ULTRA-PRECISE DAILY PRECIPITATION DIAGNOSTIC (FOR TODAY)
    // ==========================================
    // Find today 00h index
    let today00hIndex = hourlyData.time.findIndex((t: string) => t.startsWith(todayDateStr + "T00"));
    if (today00hIndex === -1) {
      today00hIndex = Math.max(0, currentHourIndexInHourly - nowTime.getHours());
    }

    let rainFallenSoFarTodayMm = 0;
    let rainExpectedRestOfDayMm = 0;
    let peakHourFormatted: string | null = null;
    let peakIntensityMmH = 0;
    let startTimeFormatted: string | null = null;
    let endTimeFormatted: string | null = null;
    let precipDurationHours = 0;

    const hourlyPrecipBreakdown: HourlyPrecipitationSlot[] = [];

    for (let h = 0; h < 24; h++) {
      const idxInHourly = today00hIndex + h;
      if (idxInHourly < hourlyData.time.length) {
        const hourRain = Math.round((hourlyData.precipitation[idxInHourly] || 0) * 10) / 10;
        const hourProb = hourlyData.precipitation_probability ? hourlyData.precipitation_probability[idxInHourly] || 0 : (hourRain > 0 ? 80 : 10);
        const isPast = h < nowTime.getHours();
        const isCurrent = h === nowTime.getHours();
        const isFuture = h > nowTime.getHours();

        if (isPast || isCurrent) {
          rainFallenSoFarTodayMm += hourRain;
        } else {
          rainExpectedRestOfDayMm += hourRain;
        }

        if (hourRain > 0) {
          precipDurationHours++;
          if (!startTimeFormatted) {
            startTimeFormatted = `${h.toString().padStart(2, '0')}h00`;
          }
          endTimeFormatted = `${((h + 1) % 24).toString().padStart(2, '0')}h00`;
          if (hourRain > peakIntensityMmH) {
            peakIntensityMmH = hourRain;
            peakHourFormatted = `${h.toString().padStart(2, '0')}h00`;
          }
        }

        let intensityCat: 'SEC' | 'BRUINE_FAIBLE' | 'PLUIE_MODEREE' | 'FORTE_PLUIE' | 'ORAGE_TORRENTIEL' = 'SEC';
        let intensityLabel = "Sec";
        if (hourRain > 15) {
          intensityCat = 'ORAGE_TORRENTIEL';
          intensityLabel = `Orage torrentiel (${hourRain} mm/h = ${hourRain} L/m²)`;
        } else if (hourRain >= 5) {
          intensityCat = 'FORTE_PLUIE';
          intensityLabel = `Pluie forte soutenue (${hourRain} mm/h = ${hourRain} L/m²)`;
        } else if (hourRain >= 1.5) {
          intensityCat = 'PLUIE_MODEREE';
          intensityLabel = `Pluie modérée (${hourRain} mm/h = ${hourRain} L/m²)`;
        } else if (hourRain > 0) {
          intensityCat = 'BRUINE_FAIBLE';
          intensityLabel = `Bruine / Pluie fine (${hourRain} mm/h = ${hourRain} L/m²)`;
        }

        hourlyPrecipBreakdown.push({
          hour: h,
          hourLabel: `${h.toString().padStart(2, '0')}h`,
          rainMm: hourRain,
          intensityCategory: intensityCat,
          intensityLabel,
          isPast,
          isCurrent,
          isFuture,
          probabilityPercent: hourProb
        });
      }
    }

    rainFallenSoFarTodayMm = Number(rainFallenSoFarTodayMm.toFixed(1));
    rainExpectedRestOfDayMm = Number(rainExpectedRestOfDayMm.toFixed(1));
    const totalExpected24hMm = Number((rainFallenSoFarTodayMm + rainExpectedRestOfDayMm).toFixed(1));
    const normalDailyPrecipMm = Number((normals.monthly[currentMonthIndex].precipitationMm / 30).toFixed(1));
    const dailyAnomalyMm = Number((totalExpected24hMm - normalDailyPrecipMm).toFixed(1));
    const dailyAnomalyPercent = normalDailyPrecipMm > 0 ? Math.round(((totalExpected24hMm - normalDailyPrecipMm) / normalDailyPrecipMm) * 100) : 0;

    // Microphysics classification
    let precipType = "Temps sec sans précipitations notables";
    if (totalExpected24hMm > 0) {
      if (cur.temperature_2m <= 1.5 || alt >= snowRainLimit) {
        precipType = "Chutes de neige continues avec tenue au sol";
      } else if (cur.temperature_2m <= 3.5 || alt >= snowRainLimit - 250) {
        precipType = "Pluie et neige mêlées / Isothermie active";
      } else if (peakIntensityMmH >= 10) {
        precipType = "Averses orageuses convectives violentes";
      } else if (peakIntensityMmH >= 4) {
        precipType = "Pluies modérées à soutenues continues";
      } else {
        precipType = "Pluies fines ou bruines stratiformes régulières";
      }
    }

    // 8 Three-Hour slots
    const threeHourSlots: ThreeHourPrecipSlot[] = [
      { timeSlot: "00h - 03h", probabilityPct: 0, accumulatedMm: 0, riskDescription: "Nuit" },
      { timeSlot: "03h - 06h", probabilityPct: 0, accumulatedMm: 0, riskDescription: "Fin de nuit" },
      { timeSlot: "06h - 09h", probabilityPct: 0, accumulatedMm: 0, riskDescription: "Matinée" },
      { timeSlot: "09h - 12h", probabilityPct: 0, accumulatedMm: 0, riskDescription: "Midi" },
      { timeSlot: "12h - 15h", probabilityPct: 0, accumulatedMm: 0, riskDescription: "Début après-midi" },
      { timeSlot: "15h - 18h", probabilityPct: 0, accumulatedMm: 0, riskDescription: "Après-midi" },
      { timeSlot: "18h - 21h", probabilityPct: 0, accumulatedMm: 0, riskDescription: "Soirée" },
      { timeSlot: "21h - 00h", probabilityPct: 0, accumulatedMm: 0, riskDescription: "Début de nuit" },
    ];

    threeHourSlots.forEach((slot, sIdx) => {
      const startH = sIdx * 3;
      const subItems = hourlyPrecipBreakdown.slice(startH, startH + 3);
      const sumSlotRain = subItems.reduce((acc, it) => acc + it.rainMm, 0);
      const maxProb = Math.max(...subItems.map(it => it.probabilityPercent), 0);
      slot.accumulatedMm = Number(sumSlotRain.toFixed(1));
      slot.probabilityPct = maxProb;
      slot.riskDescription = sumSlotRain >= 5 ? "Fortes pluies" : sumSlotRain > 0.5 ? "Pluie modérée" : sumSlotRain > 0 ? "Bruine légère" : "Temps sec";
    });

    const netWaterBalanceMm = Number((totalExpected24hMm - et0).toFixed(1));
    const soilMoistureStatus = netWaterBalanceMm >= 4 ? 'Recharge hydrique active' : netWaterBalanceMm >= -1 ? 'Équilibre hydrique' : netWaterBalanceMm >= -3.5 ? 'Déficit hydrique modéré' : 'Stress hydrique sévère';
    const agriculturalAdvice = netWaterBalanceMm > 0 
      ? `Recharge hydrique favorable (+${netWaterBalanceMm} mm = +${netWaterBalanceMm} L/m²). Arrosage inutile aujourd'hui.`
      : `Évapotranspiration supérieure aux pluies (${et0} mm d'ET0 vs ${totalExpected24hMm} mm de pluie). Surveillance des cultures recommandée.`;

    const dailyPrecipDiagnostic: DailyPrecipitationDiagnostic = {
      rainFallenSoFarTodayMm,
      rainExpectedRestOfDayMm,
      totalExpected24hMm,
      normalDailyPrecipMm,
      dailyAnomalyMm,
      dailyAnomalyPercent,
      isRainDay: totalExpected24hMm >= 0.5,
      precipitationType: precipType,
      rainTiming: {
        hasPrecipitation: totalExpected24hMm > 0,
        startTimeFormatted,
        peakHourFormatted,
        peakIntensityMmH,
        endTimeFormatted,
        durationHours: precipDurationHours
      },
      waterBalance: {
        evapotranspirationEt0Mm: et0,
        netWaterBalanceMm,
        soilMoistureStatus,
        agriculturalWaterAdvice: agriculturalAdvice
      },
      hourlyBreakdown: hourlyPrecipBreakdown,
      threeHourSlots
    };

    // Physical calculations for advanced thermo-hygrometric metrics
    const curTemp = cur.temperature_2m ?? 15;
    const curHum = cur.relative_humidity_2m ?? 65;
    const curWindSpd = cur.wind_speed_10m ?? 10;
    
    // 1. Exact Dew point (Magnus-Tetens formula or API)
    const exactDewPoint = cur.dew_point_2m !== undefined && cur.dew_point_2m !== null
      ? Math.round(cur.dew_point_2m * 10) / 10
      : calculateExactDewPoint(curTemp, curHum);
    
    // 2. Real vapor pressure e (hPa)
    const vaporPressureHpa = calculateVaporPressureHpa(exactDewPoint);
    
    // 3. Exact Certified Humidex (Canadian standard MSC)
    const humidexVal = calculateExactHumidex(curTemp, curHum, exactDewPoint);
    
    // 4. Exact Wind Chill (NOAA / JAG/TI / Environment Canada formula)
    const windChillVal = calculateExactWindChill(curTemp, curWindSpd);
    
    // 5. Cloud base LCL (Lifting Condensation Level in meters above ground)
    const cloudBaseLcl = Math.max(50, Math.round(125 * (curTemp - exactDewPoint)));
    
    // 6. Cloud covers by layer
    const cloudCoverTotal = hourlyData.cloud_cover?.[currentHourIndexInHourly] ?? (cur.weather_code === 0 ? 0 : 35);
    const cloudCoverLow = hourlyData.cloud_cover_low?.[currentHourIndexInHourly] ?? Math.min(100, Math.round(cloudCoverTotal * 0.6));
    const cloudCoverMid = hourlyData.cloud_cover_mid?.[currentHourIndexInHourly] ?? Math.min(100, Math.round(cloudCoverTotal * 0.4));
    const cloudCoverHigh = hourlyData.cloud_cover_high?.[currentHourIndexInHourly] ?? Math.min(100, Math.round(cloudCoverTotal * 0.3));
    
    // 7. Solar radiation & Sunshine hours
    const dirRad = hourlyData.direct_radiation?.[currentHourIndexInHourly] ?? 0;
    const diffRad = hourlyData.diffuse_radiation?.[currentHourIndexInHourly] ?? 0;
    const solarRadiationTotal = Math.round(dirRad + diffRad);
    const sunshineDurationTodayHours = dailyData.sunshine_duration?.[todayDailyIndex] 
      ? Number((dailyData.sunshine_duration[todayDailyIndex] / 3600).toFixed(1)) 
      : (cur.is_day ? 7.5 : 0);

    // 7b. Ultra-reliable Perceived Temperature (Apparent Temperature)
    const reliableFeelsLike = calculateReliableFeelsLike(
      curTemp,
      curHum,
      curWindSpd,
      solarRadiationTotal,
      cur.apparent_temperature,
      cur.wind_direction_10m,
      station.department,
      station.latitude,
      station.longitude
    );
      
    // 8. Horizontal Visibility
    let estimatedVisibilityKm = 25;
    if (cur.weather_code === 45 || cur.weather_code === 48) {
      estimatedVisibilityKm = 0.4;
    } else if (cur.precipitation > 5) {
      estimatedVisibilityKm = 3.5;
    } else if (cur.precipitation > 1) {
      estimatedVisibilityKm = 7.0;
    } else if (curHum > 90) {
      estimatedVisibilityKm = 12.0;
    }
    
    // 9. 3-Hour Barometric Tendency (ΔP)
    const p3hAgoIdx = Math.max(0, currentHourIndexInHourly - 3);
    const p3hAgo = hourlyData.surface_pressure?.[p3hAgoIdx] ?? qfe;
    const baroDelta3h = Number((qfe - p3hAgo).toFixed(1));
    let baroTendencyLabel = `${baroDelta3h >= 0 ? '+' : ''}${baroDelta3h} hPa / 3h (Stable)`;
    if (baroDelta3h >= 2.0) baroTendencyLabel = `+${baroDelta3h} hPa / 3h (Hausse rapide)`;
    else if (baroDelta3h >= 0.8) baroTendencyLabel = `+${baroDelta3h} hPa / 3h (En hausse)`;
    else if (baroDelta3h <= -2.0) baroTendencyLabel = `${baroDelta3h} hPa / 3h (Chute rapide)`;
    else if (baroDelta3h <= -0.8) baroTendencyLabel = `${baroDelta3h} hPa / 3h (En baisse)`;
    
    // 10. Convective Indices
    const curCape = hourlyData.cape?.[currentHourIndexInHourly] ?? 40;
    const curLiftedIndex = hourlyData.lifted_index?.[currentHourIndexInHourly] ?? (curCape > 500 ? -2.0 : 4.0);

    // 11. Multi-Model Real-Time Verification & Reliability Analysis (ECMWF, Météo-France, ICON, GFS)
    let multiModelRealtime: CurrentWeather['multiModelRealtime'] | undefined;
    let mfTemp: number | undefined;
    let ecTemp: number | undefined;
    let iconTemp: number | undefined;
    let gfsTemp: number | undefined;
    let weightedConsensus: number = Math.round(cur.temperature_2m * 10) / 10;
    let morningInversionText: string | undefined;
    const multiModelIso0s: number[] = [];

    const modelCandidatesList: Array<{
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

    const UPPER_MODEL_META: Array<{ id: string; name: string; res: string; weight: number }> = [
      { id: 'meteofrance_arome_france_hd', name: 'Météo-France AROME HD', res: '1,3 km · France/Alpes', weight: 1.3 },
      { id: 'icon_d2', name: 'DWD ICON-D2', res: '2 km · Alpes/Europe centrale', weight: 1.3 },
      { id: 'meteofrance_seamless', name: 'Météo-France (AROME / ARPEGE)', res: '1,3–5 km', weight: 1.25 },
      { id: 'metno_seamless', name: 'MET Norway Nordic', res: '2,5 km · Nordique', weight: 1.25 },
      { id: 'ncep_hrrr_conus', name: 'NOAA HRRR', res: '3 km · Amérique du Nord', weight: 1.25 },
      { id: 'jma_seamless', name: 'JMA MSM / GSM', res: '5 km · Japon / Asie', weight: 1.2 },
      { id: 'ecmwf_ifs025', name: 'ECMWF IFS HRES', res: '9–25 km', weight: 1.25 },
      { id: 'icon_eu', name: 'DWD ICON-EU', res: '7 km · Europe', weight: 1.15 },
      { id: 'icon_seamless', name: 'DWD ICON Seamless', res: '2–13 km', weight: 1.1 },
      { id: 'gfs_seamless', name: 'NOAA GFS', res: '13–25 km', weight: 1.0 },
      { id: 'ukmo_seamless', name: 'UK Met Office', res: '10–17 km', weight: 1.05 },
      { id: 'gem_seamless', name: 'CMC GEM Global', res: '15–25 km', weight: 1.0 },
    ];

    if (multiModelUpperRes && multiModelUpperRes.ok) {
      try {
        const upperData = await multiModelUpperRes.json();
        const upperGridElev = typeof upperData?.elevation === 'number' && Number.isFinite(upperData.elevation)
          ? Math.round(upperData.elevation)
          : alt;
        const uHourly = upperData?.hourly;
        if (uHourly && Array.isArray(uHourly.time)) {
          let uIdx = uHourly.time.findIndex((t: string) => t.startsWith(curHourPrefix));
          if (uIdx === -1) uIdx = Math.min(12, uHourly.time.length - 1);
          if (uIdx >= 0) {
            for (const mMeta of UPPER_MODEL_META) {
              const mFlh = uHourly[`freezing_level_height_${mMeta.id}`]?.[uIdx];
              const mSounding = extractOpenMeteoSoundingAt(uHourly, uIdx, mMeta.id);
              const mTemp = uHourly[`temperature_2m_${mMeta.id}`]?.[uIdx];
              const mSp = uHourly[`surface_pressure_${mMeta.id}`]?.[uIdx];
              const isHyperLocal =
                mMeta.id === 'meteofrance_arome_france_hd' ||
                mMeta.id === 'ncep_hrrr_conus' ||
                mMeta.id === 'metno_seamless' ||
                mMeta.id === 'jma_seamless';
              const hasSurfaceOnlyTemp = isHyperLocal && typeof mTemp === 'number' && Number.isFinite(mTemp);
              const hasData =
                (typeof mFlh === 'number' && Number.isFinite(mFlh) && mFlh >= 0) ||
                mSounding.length >= 2 ||
                hasSurfaceOnlyTemp;
              if (!hasData) continue;

              modelCandidatesList.push({
                modelId: mMeta.id,
                modelName: mMeta.name,
                resolutionLabel: mMeta.res,
                weight: mMeta.weight,
                surfaceTempC: typeof mTemp === 'number' && Number.isFinite(mTemp) ? mTemp : null,
                rawGridTempC: typeof mTemp === 'number' && Number.isFinite(mTemp) ? mTemp : null,
                nativeGridElevationM: upperGridElev,
                surfacePressureHpa: typeof mSp === 'number' && Number.isFinite(mSp) ? mSp : qfe,
                nativeFlhM: typeof mFlh === 'number' && Number.isFinite(mFlh) && mFlh >= 0 ? mFlh : null,
                soundingLevels: mSounding,
              });

              if ((typeof mFlh === 'number' && Number.isFinite(mFlh)) || mSounding.length >= 2) {
                const mIso = reconcileReliableIsotherm0({
                  stationAltitude: alt,
                  temperature: typeof mTemp === 'number' && Number.isFinite(mTemp) ? mTemp : cur.temperature_2m,
                  relativeHumidity: currentHum,
                  precipitationMm: currentPrecip,
                  surfacePressureHpa: typeof mSp === 'number' && Number.isFinite(mSp) ? mSp : qfe,
                  modelFreezingHeight: typeof mFlh === 'number' && Number.isFinite(mFlh) ? mFlh : null,
                  soundingLevels: mSounding
                });
                if (Number.isFinite(mIso) && mIso >= 0) {
                  multiModelIso0s.push(mIso);
                }
              }
            }
          }
        }
      } catch (e) {
        console.warn('Multi-model upper-air parsing skipped:', e);
      }
    }

    const mmHourlyConsensusByHour = new Map<string, number>();
    const mmHourlyTempSpreadByHour = new Map<string, number>();
    const mmHourlyModelCountByHour = new Map<string, number>();
    const mmHourlyConfidenceByHour = new Map<string, number>();
    const mmHourlyPrecipConsensusByHour = new Map<string, number>();
    const mmHourlyWetCountByHour = new Map<string, { wet: number; total: number }>();
    const mmHourlyWindConsensusByHour = new Map<string, number>();
    const mmHourlyGustConsensusByHour = new Map<string, number>();
    let realMultiModelPrecip3h: RealMultiModelPrecip3h | undefined;

    if (multiModelLiveRes && multiModelLiveRes.ok) {
      try {
        const mmData = await multiModelLiveRes.json();
        const mmHourly = mmData?.hourly;
        if (mmHourly && mmHourly.time && Array.isArray(mmHourly.time)) {
          const summarizeModel3h = (keys: string[]) => {
            const pStart = mmHourly.time.findIndex((t: string) => t.startsWith(curHourPrefix));
            if (pStart === -1) return { totalMm: null as number | null, onsetFormatted: 'Non disponible' };
            for (const key of keys) {
              const arr = mmHourly[key];
              if (!Array.isArray(arr)) continue;
              const vals = [0, 1, 2].map((o) => arr[pStart + o]).filter((v: any): v is number => typeof v === 'number' && Number.isFinite(v));
              if (vals.length === 0) continue;
              const total = Number(vals.reduce((a, b) => a + Math.max(0, b), 0).toFixed(1));
              const onsetIdx = [0, 1, 2].find((o) => typeof arr[pStart + o] === 'number' && arr[pStart + o] >= 0.1);
              let onsetFormatted = 'Temps sec';
              if (onsetIdx !== undefined && mmHourly.time[pStart + onsetIdx]) {
                const tStr: string = mmHourly.time[pStart + onsetIdx];
                onsetFormatted = onsetIdx === 0 ? 'En cours / cette heure' : `Vers ${tStr.slice(11, 13)}h00`;
              }
              return { totalMm: total, onsetFormatted };
            }
            return { totalMm: null as number | null, onsetFormatted: 'Non disponible' };
          };
          const aromeP = summarizeModel3h(['precipitation_meteofrance_arome_france', 'precipitation_meteofrance_seamless']);
          const ecmwfP = summarizeModel3h(['precipitation_ecmwf_ifs025']);
          const gfsP = summarizeModel3h(['precipitation_gfs_seamless']);
          realMultiModelPrecip3h = {
            arome: aromeP,
            ecmwf: ecmwfP,
            gfs: gfsP,
            hasAnyRealModel: aromeP.totalMm !== null || ecmwfP.totalMm !== null || gfsP.totalMm !== null,
          };
          const modelIdsForHourly = [
            'meteofrance_arome_france',
            'meteofrance_seamless',
            'ecmwf_ifs025',
            'icon_eu',
            'icon_seamless',
            'gfs_seamless',
            'ukmo_seamless',
            'gem_seamless',
          ];

          const robustWeightedMean = (samples: Array<{ val: number; w: number }>, trimThreshold = 4.0): number | null => {
            if (samples.length === 0) return null;
            if (samples.length >= 4) {
              const sorted = [...samples].sort((a, b) => a.val - b.val);
              const mid = sorted[Math.floor(sorted.length / 2)].val;
              const filtered = samples.filter((s) => Math.abs(s.val - mid) <= trimThreshold);
              const active = filtered.length >= 2 ? filtered : samples;
              const wSum = active.reduce((acc, s) => acc + s.w, 0);
              return wSum > 0 ? active.reduce((acc, s) => acc + s.val * s.w, 0) / wSum : null;
            }
            const wSum = samples.reduce((acc, s) => acc + s.w, 0);
            return wSum > 0 ? samples.reduce((acc, s) => acc + s.val * s.w, 0) / wSum : null;
          };

          for (let hIdx = 0; hIdx < mmHourly.time.length; hIdx++) {
            const tStr: string = mmHourly.time[hIdx];
            if (!tStr) continue;
            const hourKey = tStr.slice(0, 13);

            const tempSamples: Array<{ val: number; w: number }> = [];
            const precipSamples: Array<{ val: number; w: number }> = [];
            const windSamples: Array<{ val: number; w: number }> = [];
            const gustSamples: Array<{ val: number; w: number }> = [];
            let wetModels = 0;

            for (const id of modelIdsForHourly) {
              const w = computeHtmlModelRawWeight(id, terrainMeta, htmlRegion);
              const tv = mmHourly[`temperature_2m_${id}`]?.[hIdx];
              if (typeof tv === 'number' && Number.isFinite(tv)) {
                tempSamples.push({ val: tv, w });
              }
              const pv = mmHourly[`precipitation_${id}`]?.[hIdx];
              if (typeof pv === 'number' && Number.isFinite(pv) && pv >= 0) {
                precipSamples.push({ val: pv, w });
                if (pv >= 0.02) wetModels++;
              }
              const wv = mmHourly[`wind_speed_10m_${id}`]?.[hIdx];
              if (typeof wv === 'number' && Number.isFinite(wv) && wv >= 0) {
                windSamples.push({ val: wv, w });
              }
              const gv = mmHourly[`wind_gusts_10m_${id}`]?.[hIdx];
              if (typeof gv === 'number' && Number.isFinite(gv) && gv >= 0) {
                gustSamples.push({ val: gv, w });
              }
            }

            if (tempSamples.length > 0) {
              const robustT = robustWeightedMean(tempSamples, 3.8);
              if (robustT !== null) {
                mmHourlyConsensusByHour.set(hourKey, Number(robustT.toFixed(1)));
              }
              const tVals = tempSamples.map((s) => s.val);
              const spread = Number((Math.max(...tVals) - Math.min(...tVals)).toFixed(1));
              mmHourlyTempSpreadByHour.set(hourKey, spread);
              mmHourlyModelCountByHour.set(hourKey, tempSamples.length);

              // Transparent confidence score combining temperature spread, model coverage, and rain agreement
              const coverageBonus = Math.min(8, Math.max(0, (tempSamples.length - 3) * 2));
              const spreadPenalty = Math.min(35, spread * 6.2);
              let rainPenalty = 0;
              if (precipSamples.length >= 3) {
                const wetRatio = wetModels / precipSamples.length;
                if (wetRatio > 0.15 && wetRatio < 0.85) {
                  rainPenalty = 10 * (1 - Math.abs(wetRatio - 0.5) * 2);
                }
              }
              const conf = Math.max(42, Math.min(97, Math.round(92 + coverageBonus - spreadPenalty - rainPenalty)));
              mmHourlyConfidenceByHour.set(hourKey, conf);
            }

            if (precipSamples.length > 0) {
              const robustP = robustWeightedMean(precipSamples, 6.0);
              if (robustP !== null) {
                const wetRatio = wetModels / precipSamples.length;
                const preservedP =
                  robustP >= 0.02 && robustP < 0.1
                    ? Number(robustP.toFixed(2))
                    : robustP < 0.02 && wetRatio >= 0.25
                      ? 0.05
                      : Number(Math.max(0, robustP).toFixed(1));
                mmHourlyPrecipConsensusByHour.set(hourKey, preservedP);
              }
              mmHourlyWetCountByHour.set(hourKey, { wet: wetModels, total: precipSamples.length });
            }

            if (windSamples.length > 0) {
              const robustW = robustWeightedMean(windSamples, 25);
              if (robustW !== null) {
                mmHourlyWindConsensusByHour.set(hourKey, Math.round(Math.max(0, robustW)));
              }
            }

            if (gustSamples.length > 0) {
              const robustG = robustWeightedMean(gustSamples, 35);
              if (robustG !== null) {
                mmHourlyGustConsensusByHour.set(hourKey, Math.round(Math.max(0, robustG)));
              }
            }
          }

          let mmIdx = mmHourly.time.findIndex((t: string) => t.startsWith(curHourPrefix));
          if (mmIdx === -1) mmIdx = Math.min(12, mmHourly.time.length - 1);
          if (mmIdx >= 0) {
            mfTemp = mmHourly['temperature_2m_meteofrance_seamless']?.[mmIdx] ?? undefined;
            const aromeTemp = mmHourly['temperature_2m_meteofrance_arome_france']?.[mmIdx] ?? undefined;
            ecTemp = mmHourly['temperature_2m_ecmwf_ifs025']?.[mmIdx] ?? undefined;
            iconTemp = mmHourly['temperature_2m_icon_seamless']?.[mmIdx] ?? undefined;
            const iconEuTemp = mmHourly['temperature_2m_icon_eu']?.[mmIdx] ?? undefined;
            gfsTemp = mmHourly['temperature_2m_gfs_seamless']?.[mmIdx] ?? undefined;
            const ukmoTemp = mmHourly['temperature_2m_ukmo_seamless']?.[mmIdx] ?? undefined;
            const gemTemp = mmHourly['temperature_2m_gem_seamless']?.[mmIdx] ?? undefined;

            const candidatePairs: Array<{ id: string; val: number | undefined }> = [
              { id: 'meteofrance_arome_france', val: aromeTemp },
              { id: 'meteofrance_seamless', val: mfTemp },
              { id: 'ecmwf_ifs025', val: ecTemp },
              { id: 'icon_eu', val: iconEuTemp },
              { id: 'icon_seamless', val: iconTemp },
              { id: 'gfs_seamless', val: gfsTemp },
              { id: 'ukmo_seamless', val: ukmoTemp },
              { id: 'gem_seamless', val: gemTemp },
            ];
            const activePairs = candidatePairs.filter(
              (p): p is { id: string; val: number } => typeof p.val === 'number' && !isNaN(p.val)
            );
            if (activePairs.length > 0) {
              const validTemps = activePairs.map(p => p.val);
              const minT = Math.min(...validTemps);
              const maxT = Math.max(...validTemps);
              const spread = Number((maxT - minT).toFixed(1));

              const preComputed = mmHourlyConsensusByHour.get(mmHourly.time[mmIdx].slice(0, 13));
              if (typeof preComputed === 'number') {
                weightedConsensus = preComputed;
              } else {
                let wSum = 0;
                let vSum = 0;
                for (const p of activePairs) {
                  const w = computeHtmlModelRawWeight(p.id, terrainMeta, htmlRegion);
                  vSum += p.val * w;
                  wSum += w;
                }
                weightedConsensus = wSum > 0
                  ? Number((vSum / wSum).toFixed(1))
                  : Number((validTemps.reduce((a, b) => a + b, 0) / validTemps.length).toFixed(1));
              }

              // Detect morning thermal inversion / radiative gradient
              const currentHour = nowTime.getHours();
              if (currentHour >= 5 && currentHour <= 10 && cur.wind_speed_10m < 15 && cur.relative_humidity_2m > 65) {
                morningInversionText = `Inversion thermique matinale active (${spread}°C d'écart entre modèles). Contrastes marqués entre cuvettes froides et coteaux/villes.`;
              }

              multiModelRealtime = {
                meteoFrance: typeof mfTemp === 'number' ? Number(mfTemp.toFixed(1)) : (typeof aromeTemp === 'number' ? Number(aromeTemp.toFixed(1)) : undefined),
                ecmwf: typeof ecTemp === 'number' ? Number(ecTemp.toFixed(1)) : undefined,
                icon: typeof iconTemp === 'number' ? Number(iconTemp.toFixed(1)) : undefined,
                gfs: typeof gfsTemp === 'number' ? Number(gfsTemp.toFixed(1)) : undefined,
                consensusTemp: weightedConsensus,
                spreadC: spread,
                morningInversionEffect: morningInversionText
              };
            }
          }
        }
      } catch (e) {
        console.warn("Multi-model realtime parsing skipped:", e);
      }
    }

    // 12. Local Ground-Truth Temperature Recalibration (User Observation / Thermometer Offset)
    const userRecalibOffset = getRecalibrationOffsetForStation(station.id);
    let finalCurTemp = weightedConsensus;
    if (userRecalibOffset !== 0) {
      finalCurTemp = Number((weightedConsensus + userRecalibOffset).toFixed(1));
    } else {
      finalCurTemp = weightedConsensus;
    }

    // Uniform resolver ensuring every hour uses the exact same weighted multi-model consensus & user calibration
    const rawCurPrimaryTemp = typeof cur.temperature_2m === 'number' && Number.isFinite(cur.temperature_2m) ? cur.temperature_2m : weightedConsensus;
    const primaryToConsensusShift = Number((weightedConsensus - rawCurPrimaryTemp).toFixed(1));
    const resolveCoherentHourlyTemp = (timeStr: string | undefined, rawHourlyTemp: number): number => {
      const safeRaw = typeof rawHourlyTemp === 'number' && Number.isFinite(rawHourlyTemp) ? rawHourlyTemp : rawCurPrimaryTemp;
      const prefix = timeStr ? timeStr.slice(0, 13) : '';
      const mmVal = prefix ? mmHourlyConsensusByHour.get(prefix) : undefined;
      if (typeof mmVal === 'number' && Number.isFinite(mmVal)) {
        return Number((mmVal + userRecalibOffset).toFixed(1));
      }
      return Number((safeRaw + primaryToConsensusShift + userRecalibOffset).toFixed(1));
    };

    // Harmonize pastHourly so "Aujourd'hui vs Hier" and 24h past curves share the exact same consensus baseline
    for (let pIdx = 0; pIdx < pastHourly.length; pIdx++) {
      const pObj = pastHourly[pIdx];
      const coherentPastT = resolveCoherentHourlyTemp(pObj.timestamp, pObj.temperature);
      pObj.temperature = coherentPastT;
      pObj.apparentTemperature = calculateReliableFeelsLike(coherentPastT, pObj.humidity, pObj.windSpeed, 0);
      pObj.dewPoint = Number(Math.min(coherentPastT, calculateExactDewPoint(coherentPastT, pObj.humidity)).toFixed(1));
      pObj.tempAnomalyVsSlot = Number((coherentPastT - pObj.normal3hSlotTemp).toFixed(1));
    }

    // Recompute current thermo-hygrometric indices directly from finalCurTemp (not uncalibrated raw curTemp)
    const calibratedDewPoint = Number(
      Math.min(
        finalCurTemp,
        Math.abs(primaryToConsensusShift) <= 0.5 && cur.dew_point_2m !== undefined && cur.dew_point_2m !== null
          ? Number((cur.dew_point_2m + userRecalibOffset).toFixed(1))
          : calculateExactDewPoint(finalCurTemp, curHum)
      ).toFixed(1)
    );
    const calibratedVaporPressureHpa = calculateVaporPressureHpa(calibratedDewPoint);
    const calibratedHumidexVal = calculateExactHumidex(finalCurTemp, curHum, calibratedDewPoint);
    const calibratedWindChillVal = calculateExactWindChill(finalCurTemp, curWindSpd);
    const calibratedCloudBaseLcl = Math.max(50, Math.round(125 * (finalCurTemp - calibratedDewPoint)));

    const neighborValleys: NeighborValleyIsotherm[] = [];
    if (neighborValleysRes && neighborValleysRes.ok) {
      try {
        const nvRaw = await neighborValleysRes.json();
        const nvList = Array.isArray(nvRaw) ? nvRaw : nvRaw && nvRaw.hourly ? [nvRaw] : [];
        neighborSpecs.forEach((spec, idx) => {
          const item = nvList[idx];
          const h = item?.hourly;
          const times: string[] = Array.isArray(h?.time) ? h.time : [];
          if (!h || times.length === 0) return;
          let hIdx = times.findIndex((t) => t.startsWith(curHourPrefix));
          if (hIdx === -1) hIdx = Math.min(12, times.length - 1);
          if (hIdx < 0) return;

          const nvAlt = Math.round(item.elevation ?? alt);
          const nvSurfTemp = typeof h.temperature_2m?.[hIdx] === 'number' ? Number(h.temperature_2m[hIdx].toFixed(1)) : finalCurTemp;
          const nvRh = typeof h.relative_humidity_2m?.[hIdx] === 'number' ? Math.round(h.relative_humidity_2m[hIdx]) : currentHum;
          const nvPrecip = typeof h.precipitation?.[hIdx] === 'number' ? Number(h.precipitation[hIdx].toFixed(1)) : 0;
          const nvSp = typeof h.surface_pressure?.[hIdx] === 'number' ? Math.round(h.surface_pressure[hIdx]) : undefined;
          const nvFlh = typeof h.freezing_level_height?.[hIdx] === 'number' ? Math.round(h.freezing_level_height[hIdx]) : null;
          const sLevels = [925, 850, 700, 600]
            .map((p) => ({
              pressureHpa: p,
              geopotentialMeters: h[`geopotential_height_${p}hPa`]?.[hIdx],
              tempC: h[`temperature_${p}hPa`]?.[hIdx],
            }))
            .filter(
              (pt): pt is { pressureHpa: number; geopotentialMeters: number; tempC: number } =>
                typeof pt.geopotentialMeters === 'number' &&
                Number.isFinite(pt.geopotentialMeters) &&
                typeof pt.tempC === 'number' &&
                Number.isFinite(pt.tempC)
            );
          const { iso0M } = reconcileSingleModelIso0({
            stationAltitude: nvAlt,
            surfaceTempC: nvSurfTemp,
            surfacePressureHpa: nvSp,
            nativeFlhM: nvFlh,
            soundingLevels: sLevels,
          });
          const resolvedIso0 =
            typeof iso0M === 'number' && Number.isFinite(iso0M)
              ? Math.max(0, Math.min(6000, Math.round(iso0M)))
              : nvFlh !== null
              ? Math.max(0, Math.min(6000, nvFlh))
              : null;
          if (resolvedIso0 === null) return;
          const nvTw0 = calculateWetBulbZero(resolvedIso0, nvSurfTemp, nvRh, nvAlt);
          const nvLpn = calculateSnowRainLimit(resolvedIso0, nvTw0, nvPrecip, nvSurfTemp, nvAlt, nvAlt > 350);
          neighborValleys.push({
            id: spec.id,
            name: spec.name,
            roleLabel: spec.roleLabel,
            distanceKm: spec.distanceKm,
            altitudeM: nvAlt,
            iso0M: resolvedIso0,
            lpnM: nvLpn,
            deltaVsHereM: 0,
            temp850C: typeof h.temperature_850hPa?.[hIdx] === 'number' ? Number(h.temperature_850hPa[hIdx].toFixed(1)) : null,
            surfaceTempC: nvSurfTemp,
            sourceLabel: sLevels.length >= 2 ? 'NWP sondage + gel' : 'NWP direct',
          });
        });
      } catch (e) {
        console.warn('Regional neighbor valleys parsing skipped:', e);
      }
    }

    // Re-reconcile 0°C Isotherm using full 9-level pressure sounding + 5-7 global/regional NWP models + thermodynamic diagnostics
    const isoAnalysis: IsothermMultiAnalysisReport = analyzeIsotherm0MultiMethod({
      stationAltitude: alt,
      temperature: finalCurTemp,
      relativeHumidity: currentHum,
      precipitationMm: currentPrecip,
      cloudCoverPct: hourlyData.cloud_cover?.[currentHourIndexInHourly] ?? undefined,
      surfacePressureHpa: cur.surface_pressure ?? qfe,
      modelFreezingHeight: modelFreezingLevel,
      soundingLevels: currentSoundingLevels,
      windSpeedKmh: typeof cur.wind_speed_10m === 'number' ? cur.wind_speed_10m : null,
      windDirectionDeg: typeof cur.wind_direction_10m === 'number' ? cur.wind_direction_10m : null,
      latitude: station.latitude,
      isDay: Boolean(cur.is_day),
      worldZoneLabel,
      neighborValleys,
      modelCandidates: modelCandidatesList,
    });

    isoDiag = getIsothermComprehensiveDiagnostic({
      stationAltitude: alt,
      temperature: finalCurTemp,
      relativeHumidity: currentHum,
      precipitationMm: currentPrecip,
      surfacePressureHpa: cur.surface_pressure ?? qfe,
      modelFreezingHeight: modelFreezingLevel,
      soundingLevels: currentSoundingLevels,
      multiModelIso0s,
      isNight: !cur.is_day,
      month: currentMonthIndex
    });
    // Anchor all downstream metrics on the unified multi-method consensus
    isoDiag = {
      ...isoDiag,
      isotherm0Meters: isoAnalysis.finalIso0M,
      wetBulbZeroMeters: isoAnalysis.wetBulbZeroM,
      snowRainLimitMeters: isoAnalysis.lpnActiveM,
      groundSnowLimitMeters: isoAnalysis.ltnM,
      deltaStationMeters: Math.round(isoAnalysis.finalIso0M - alt),
      isothermieDropMeters: isoAnalysis.isothermieDropM,
      meltingLayerThicknessMeters: Math.max(50, isoAnalysis.finalIso0M - isoAnalysis.lpnActiveM),
    };
    snowRainLimit = isoAnalysis.lpnActiveM;
    isotherm0 = isoAnalysis.finalIso0M;
    altitudeMetrics = {
      ...altitudeMetrics,
      isotherm0Altitude: isoAnalysis.finalIso0M,
      snowRainLimitAltitude: isoAnalysis.lpnActiveM,
      wetBulbZeroAltitudeMeters: isoAnalysis.wetBulbZeroM,
      groundSnowLimitAltitude: isoAnalysis.ltnM,
      isothermStationDeltaMeters: Math.round(isoAnalysis.finalIso0M - alt),
      isothermieRisk: isoDiag.isothermieRisk,
      isothermieDropMeters: isoAnalysis.isothermieDropM,
      isothermStatusLabel: isoDiag.isothermStatusLabel,
      freezingLevelAltitudeMeters: isoAnalysis.finalIso0M,
      isothermAnalysis: isoAnalysis,
    };

    const regionalWindDiagnostic = detectRegionalWindAndImpact(
      cur.wind_direction_10m,
      cur.wind_speed_10m,
      finalCurTemp,
      station.department,
      station.latitude,
      station.longitude
    );

    const calibratedFeelsLike = calculateReliableFeelsLike(
      finalCurTemp,
      cur.relative_humidity_2m,
      cur.wind_speed_10m,
      solarRadiationTotal,
      cur.apparent_temperature,
      cur.wind_direction_10m,
      station.department,
      station.latitude,
      station.longitude
    );

    // Calibration fidèle du code météo et RÉCONCILIATION RADAR DES PRÉCIPITATIONS
    // Si le radar ou les capteurs minute par minute détectent des précipitations,
    // interdiction d'afficher un code non pluvieux ("Couvert", "Éclaircies", "Ensoleillé")
    let calibratedWeatherCode = cur.weather_code;
    const rawHourlyCloud = hourlyData.cloud_cover?.[currentHourIndexInHourly];
    const effectiveCloudCover = (rawHourlyCloud !== undefined && rawHourlyCloud !== null)
      ? rawHourlyCloud
      : Math.max(cloudCoverTotal, cloudCoverLow, cloudCoverMid, cloudCoverHigh);

    // Extraction du taux de précipitation immédiat (alignement exact au quart d'heure local)
    let immediateMin15PrecipRate = 0;
    if (weatherData.minutely_15?.precipitation && Array.isArray(weatherData.minutely_15.precipitation)) {
      const mIdx = findMinutely15IndexForLocalTime(weatherData.minutely_15.time, cur?.time);
      if (mIdx >= 0) {
        const val15 = weatherData.minutely_15.precipitation[mIdx] || 0;
        immediateMin15PrecipRate = Number((val15 * 4).toFixed(1)); // Convertir 15min en mm/h
      }
    }

    const curInstantPrecip = cur.precipitation || 0;
    const modelEffectivePrecipRate = Math.max(curInstantPrecip, immediateMin15PrecipRate);
    const radarCalib = computeRadarCalibrationFor24h(liveRadarPixels, modelEffectivePrecipRate);
    const radarInstantMmH =
      liveRadarPixels?.available && liveRadarPixels.radarHasRainNow
        ? liveRadarPixels.overStation.estimatedMmH
        : 0;
    const effectivePrecipRate = Number(Math.max(modelEffectivePrecipRate, radarInstantMmH).toFixed(1));
    let isRadarReconciled = false;
    let radarReconciliationNotice: string | undefined;

    if (effectivePrecipRate >= 0.02) {
      // Précipitations détectées par le radar Doppler RainViewer en direct ou les capteurs au sol
      const radarStrongerThanModel = radarInstantMmH >= Math.max(0.4, modelEffectivePrecipRate * 1.4 + 0.3);
      if (calibratedWeatherCode <= 3 || calibratedWeatherCode === 45 || calibratedWeatherCode === 48 || radarStrongerThanModel) {
        const isSnow = alt >= isoDiag.snowRainLimitMeters || cur.temperature_2m <= 1.0;
        const isStorm = curCape >= 600 || curLiftedIndex <= -1.5 || (liveRadarPixels?.overStation.maxDbzEstimate ?? 0) >= 50;

        if (isStorm) {
          calibratedWeatherCode = effectivePrecipRate >= 4.0 ? 96 : 95; // Averses orageuses
        } else if (isSnow) {
          calibratedWeatherCode = effectivePrecipRate >= 2.0 ? 75 : effectivePrecipRate >= 0.8 ? 73 : 71; // Neige
        } else {
          // Pluies liquides
          if (effectivePrecipRate >= 4.0) {
            calibratedWeatherCode = 65; // Pluie forte / soutenue
          } else if (effectivePrecipRate >= 1.0) {
            calibratedWeatherCode = 63; // Pluie modérée
          } else if (effectivePrecipRate >= 0.25) {
            calibratedWeatherCode = 61; // Pluie faible
          } else {
            calibratedWeatherCode = 51; // Bruine légère
          }
        }
        isRadarReconciled = true;
        radarReconciliationNotice =
          radarInstantMmH > 0 && liveRadarPixels?.available
            ? `Radar Doppler en direct : ${liveRadarPixels.overStation.intensityLabel.toLowerCase()} (~${radarInstantMmH} mm/h, ${liveRadarPixels.overStation.wetRatioPct}% de la zone sous pluie) — temps actuel et prévisions 24h recalibrés sur le radar.`
            : `Écho radar actif : précipitations détectées (${effectivePrecipRate} mm/h) — réactualisation temps réel appliquée.`;
      }
    } else if (curInstantPrecip < 0.2) {
      if (calibratedWeatherCode <= 1) {
        // Ne dégrader en couvert que si la couverture nuageuse est réellement massive (>85%) et sans soleil direct
        if (effectiveCloudCover >= 85 && solarRadiationTotal < 80) {
          calibratedWeatherCode = 3; // Ciel très nuageux à couvert
        } else if (effectiveCloudCover >= 60 && solarRadiationTotal < 180) {
          calibratedWeatherCode = 2; // Éclaircies et passages nuageux
        }
        // Sinon (y compris ciel bleu ou quelques cumulus décoratifs), conserver Plein Soleil (0) ou Ensoleillé (1)
      } else if (calibratedWeatherCode === 2 && effectiveCloudCover <= 20) {
        // Rehausser vers Plein Soleil si les nuages sont minimes
        calibratedWeatherCode = 0;
      }
    }
    const isTrueDaytime = solarEphemeris.isSunAboveHorizon ?? (cur.is_day === 1);
    const finalWeatherDesc = getWeatherDescription(calibratedWeatherCode, isTrueDaytime);

    const pollenData = computeRealtimePollenTracking(
      station,
      {
        temperature: finalCurTemp,
        humidity: Math.round(cur.relative_humidity_2m),
        windSpeed: Math.round(cur.wind_speed_10m),
        precipitation: Number(effectivePrecipRate.toFixed(1)),
        uvIndex: uvAdjustedAltitude,
        isDay: isTrueDaytime
      },
      rawCamsPollen
    );
    detailedAqi.pollenData = pollenData;

    const currentPartial: CurrentWeather = {
      temperature: finalCurTemp,
      feelsLike: calibratedFeelsLike,
      tempMin: Math.round(minTempToday * 10) / 10,
      tempMax: Math.round(maxTempToday * 10) / 10,
      humidity: Math.round(cur.relative_humidity_2m),
      windSpeed: Math.round(cur.wind_speed_10m),
      windGust: Math.round(cur.wind_gusts_10m || cur.wind_speed_10m * 1.3),
      windDirection: cur.wind_direction_10m,
      windDirectionCompass: regionalWindDiagnostic.compass,
      regionalWindName: regionalWindDiagnostic.regionalName,
      windDirectionImpactC: regionalWindDiagnostic.impactC,
      windDirectionExplanation: regionalWindDiagnostic.notice,
      pressure: qfe,
      pressureMsl: qnh,
      uvIndex: uvAdjustedAltitude,
      precipitation: Number(effectivePrecipRate.toFixed(1)),
      weatherCode: calibratedWeatherCode,
      weatherDescription: finalWeatherDesc.label,
      airQualityAqi: aqiValue,
      airQualityLabel: aqiInfo.label,
      airQualityDetails: detailedAqi,
      pollenData,
      dewPoint: calibratedDewPoint,
      humidex: calibratedHumidexVal,
      windChill: calibratedWindChillVal,
      isRadarReconciled,
      radarReconciliationNotice,
      radarDetectedPrecipRateMmH: effectivePrecipRate >= 0.05 ? effectivePrecipRate : 0,
      lastRadarSyncTimestamp: Date.now(),
      vaporPressureHpa: calibratedVaporPressureHpa,
      cloudBaseLclMeters: calibratedCloudBaseLcl,
      cloudCoverLowPct: cloudCoverLow,
      cloudCoverMidPct: cloudCoverMid,
      cloudCoverHighPct: cloudCoverHigh,
      cloudCoverTotalPct: cloudCoverTotal,
      solarRadiationWm2: solarRadiationTotal,
      sunshineDurationTodayHours,
      soilMoisturePct: Math.round(Math.min(95, Math.max(15, (curHum * 0.4) + (currentPrecip * 10)))),
      soilTemperatureC: Number((finalCurTemp - (cur.is_day ? 0.5 : 2.0)).toFixed(1)),
      visibilityKm: estimatedVisibilityKm,
      barometricTendency3hHpa: baroDelta3h,
      barometricTendencyLabel: baroTendencyLabel,
      evapotranspirationEt0Mm: et0,
      djuHeating: djuHeat,
      djuCooling: djuCool,
      capeJkg: curCape,
      liftedIndex: curLiftedIndex,
      isotherm0Meters: isoDiag.isotherm0Meters,
      freezingLevelHeight: isoDiag.isotherm0Meters,
      snowRainLimitMeters: isoDiag.snowRainLimitMeters,
      snowDepth: typeof cur.snow_depth === 'number' ? cur.snow_depth : (hourlyData.snow_depth?.[currentHourIndexInHourly] ?? 0),
      snowDepthCm: (() => {
        const rawSnowM = typeof cur.snow_depth === 'number'
          ? cur.snow_depth
          : (hourlyData.snow_depth?.[currentHourIndexInHourly] ?? 0);
        let stableSnowM = Math.max(0, rawSnowM);
        // Si aucune chute de neige sur les 6 dernières heures, éviter toute hausse parasite de snow_depth
        const lookbackStart = Math.max(0, currentHourIndexInHourly - 6);
        const recentSnowfall = (hourlyData.snowfall || [])
          .slice(lookbackStart, currentHourIndexInHourly + 1)
          .reduce((acc: number, v: number) => acc + (typeof v === 'number' ? Math.max(0, v) : 0), 0);
        if (recentSnowfall < 0.2) {
          const prevDepths = (hourlyData.snow_depth || [])
            .slice(lookbackStart, currentHourIndexInHourly)
            .filter((v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0);
          if (prevDepths.length > 0) {
            const minRecentM = Math.min(...prevDepths);
            if (stableSnowM > minRecentM) {
              stableSnowM = minRecentM;
            }
          }
        }
        const rawCm = Math.round(stableSnowM * 100);
        if (rawCm > 0 && alt >= 1000) {
          // Légère correction orographique sub-maille plafonnée pour stations d'altitude
          const oroMult = 1 + Math.min(0.30, Math.max(0, (alt - 1000) * 0.0002));
          return Math.round(rawCm * oroMult);
        }
        return rawCm;
      })(),
      snowfall: typeof cur.snowfall === 'number' ? cur.snowfall : 0,
      snowFresh24hCm: (() => {
        const sIdxStart = Math.max(0, currentHourIndexInHourly - 24);
        const hSnow = (hourlyData.snowfall || []).slice(sIdxStart, currentHourIndexInHourly + 1);
        return Number(hSnow.reduce((acc: number, v: number) => acc + (v || 0), 0).toFixed(1));
      })(),
      altitudeMetrics: {
        ...altitudeMetrics,
        dewPoint: calibratedDewPoint,
      },
      solarEphemeris,
      moonPhase,
      barometricTrend,
      pastHourly,
      dailyPrecipitationDiagnostic: dailyPrecipDiagnostic,
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      isDay: isTrueDaytime,
      multiModelRealtime,
      recalibrationOffsetApplied: userRecalibOffset !== 0 ? userRecalibOffset : undefined,
      recalibrationSource: userRecalibOffset !== 0 ? "Thermomètre réel local" : undefined
    };

    const outdoorIndices = calculateOutdoorIndices(currentPartial, station);
    const synopticConditions = calculateSynopticConditions(
      currentPartial.temperature,
      currentPartial.humidity,
      currentPartial.windSpeed,
      qfe,
      alt,
      cur.weather_code,
      isTrueDaytime,
      hourlyData.cloud_cover?.[currentHourIndexInHourly] ?? (cur.weather_code === 0 ? 0 : 25),
      hourlyData.cloud_cover_low?.[currentHourIndexInHourly] ?? 0,
      hourlyData.cloud_cover_mid?.[currentHourIndexInHourly] ?? 0,
      hourlyData.cloud_cover_high?.[currentHourIndexInHourly] ?? 0
    );
    const upcomingRainSlots = (hourlyData.precipitation || []).slice(currentHourIndexInHourly + 1, currentHourIndexInHourly + 7);
    const capeVal = hourlyData.cape?.[currentHourIndexInHourly] ?? 0;

    const radarProximity = calculateRadarProximity(
      station,
      cur.precipitation || 0,
      cur.weather_code,
      cur.wind_speed_10m,
      cur.wind_direction_10m,
      capeVal,
      upcomingRainSlots
    );

    const nowcasting3h = calculateNowcastingThreeHour(
      cur,
      hourlyData,
      currentHourIndexInHourly,
      weatherData.minutely_15,
      station,
      alt,
      snowRainLimit,
      realMultiModelPrecip3h
    );

    // Recalibrer le nowcasting 0–3h lorsque le radar Doppler en direct détecte de la pluie au-dessus de la station
    if (liveRadarPixels?.available && liveRadarPixels.radarHasRainNow && radarCalib?.applyNow) {
      const obsMmH = liveRadarPixels.overStation.estimatedMmH;
      const obsDbz = liveRadarPixels.overStation.p90DbzEstimate || liveRadarPixels.overStation.maxDbzEstimate;
      const isHeavyObs = obsMmH >= 4.0;
      const isModObs = obsMmH >= 1.0;
      const trendDecayPerHour =
        liveRadarPixels.trend === 'intensifying'
          ? 0.9
          : liveRadarPixels.trend === 'steady'
          ? 0.65
          : 0.35;

      nowcasting3h.isRainingNow = true;
      nowcasting3h.hasPrecipitationIn3h = true;
      nowcasting3h.currentIntensityMmH = Math.max(nowcasting3h.currentIntensityMmH, obsMmH);
      nowcasting3h.currentRadarDbz = Math.max(nowcasting3h.currentRadarDbz, obsDbz);
      nowcasting3h.peakIntensityMmH = Math.max(nowcasting3h.peakIntensityMmH, obsMmH);
      nowcasting3h.peakRadarDbz = Math.max(nowcasting3h.peakRadarDbz, obsDbz);
      nowcasting3h.maxProbability3hPct = Math.max(nowcasting3h.maxProbability3hPct ?? 0, radarCalib.h0ProbPct);
      nowcasting3h.statusHeadline = `${liveRadarPixels.overStation.intensityLabel} en cours sur le radar (~${obsMmH} mm/h)`;
      nowcasting3h.statusSubtext = `${liveRadarPixels.overStation.wetRatioPct}% de la zone immédiate touchée · ${liveRadarPixels.trendLabel}.`;

      nowcasting3h.slots = nowcasting3h.slots.map((slot) => {
        if (slot.minutes > 120) return slot;
        const hrsAhead = slot.minutes / 60;
        const radarProjectedMmH = Number((obsMmH * Math.pow(trendDecayPerHour, hrsAhead)).toFixed(1));
        if (radarProjectedMmH <= slot.rainRateMmH) return slot;
        const stepHours = slot.minutes <= 60 ? 5 / 60 : 15 / 60;
        const slotProb = Math.max(slot.probabilityPct, Math.round(radarCalib.h0ProbPct - hrsAhead * 18));
        const slotDbz = Math.max(slot.radarDbz, Math.round(obsDbz - hrsAhead * 4));
        const cat =
          radarProjectedMmH >= 8
            ? 'AVERSE_VIOLENTE'
            : radarProjectedMmH >= 4
            ? 'PLUIE_FORTE'
            : radarProjectedMmH >= 1
            ? 'PLUIE_MODEREE'
            : 'PLUIE_FAIBLE';
        const lbl = isHeavyObs && hrsAhead < 0.7
          ? 'Pluie forte (radar)'
          : isModObs && hrsAhead < 1.0
          ? 'Pluie modérée (radar)'
          : 'Pluie (radar)';
        return {
          ...slot,
          rainRateMmH: radarProjectedMmH,
          accumulatedMm: Number(Math.max(slot.accumulatedMm, radarProjectedMmH * stepHours).toFixed(2)),
          probabilityPct: Math.min(100, Math.max(0, slotProb)),
          radarDbz: Math.min(65, Math.max(0, slotDbz)),
          intensityCategory: cat,
          intensityLabel: lbl,
          microphysicsPhase: slot.microphysicsPhase === 'Sec' || slot.microphysicsPhase === 'Bruine' ? 'Pluie' : slot.microphysicsPhase,
          radarSummary: `Écho radar Doppler en direct (${obsMmH} mm/h).`,
        };
      });
      nowcasting3h.totalAccumulation3hMm = Number(
        Math.max(
          nowcasting3h.totalAccumulation3hMm,
          nowcasting3h.slots.reduce((s, sl) => s + sl.accumulatedMm, 0)
        ).toFixed(1)
      );
    }

    const current: CurrentWeather = {
      ...currentPartial,
      nowcasting3h,
      outdoorIndices,
      synopticConditions,
      radarProximity
    };

    // ==========================================
    // 3. COMPLETE 7-DAY (168 HOURS) ULTRA-PRECISE HOURLY FORECAST MATRIX
    // ==========================================
    const hourly: HourlyForecast[] = [];
    const totalHourlyCount = Math.min(hourlyData.time.length, currentHourIndexInHourly + 168);
    const dayNames = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
    const dayShort = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
    const monthNames = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

    for (let i = currentHourIndexInHourly; i < totalHourlyCount; i++) {
      const timeStr = hourlyData.time[i];
      const localParts = parseStationLocalParts(timeStr);
      const date = new Date(localParts.year, localParts.month - 1, localParts.day, localParts.hour, localParts.minute);
      const isDirectCurrentHour = i === currentHourIndexInHourly;
      const temp = isDirectCurrentHour
        ? current.temperature
        : resolveCoherentHourlyTemp(timeStr, hourlyData.temperature_2m[i]);
      const hum = isDirectCurrentHour
        ? current.humidity
        : (hourlyData.relative_humidity_2m?.[i] ? Math.round(hourlyData.relative_humidity_2m[i]) : 65);
      const hourKey = timeStr.slice(0, 13);
      const rawWindSpd = Math.round(hourlyData.wind_speed_10m[i]);
      const mmWind = mmHourlyWindConsensusByHour.get(hourKey);
      const windSpd = isDirectCurrentHour ? current.windSpeed : (mmWind !== undefined ? Math.round(mmWind * 0.65 + rawWindSpd * 0.35) : rawWindSpd);
      const windDir = hourlyData.wind_direction_10m?.[i] ?? 220;
      const windCompass = getCompassDirection(windDir);
      const radDirect = Math.round(hourlyData.direct_radiation?.[i] ?? 0);
      const radDiffuse = Math.round(hourlyData.diffuse_radiation?.[i] ?? 0);
      const apparentTemp = isDirectCurrentHour
        ? current.feelsLike
        : calculateReliableFeelsLike(
            temp,
            hum,
            windSpd,
            radDirect + radDiffuse,
            undefined,
            windDir,
            station.department,
            station.latitude,
            station.longitude
          );
      const rawRainVal = Math.max(0, Number(hourlyData.precipitation[i] || 0));
      const rawRainMm = rawRainVal >= 0.02 && rawRainVal < 0.1
        ? Number(rawRainVal.toFixed(2))
        : Math.round(rawRainVal * 10) / 10;
      const mmPrecip = mmHourlyPrecipConsensusByHour.get(hourKey);
      const mmWetInfo = mmHourlyWetCountByHour.get(hourKey);
      const isShortRange24h = (i - currentHourIndexInHourly) >= 0 && (i - currentHourIndexInHourly) <= 24;
      const rainMmRaw = isDirectCurrentHour
        ? rawRainMm
        : (mmPrecip !== undefined
            ? isShortRange24h
              // Short-range (<24h): protect local high-res rain/drizzle from being smoothed away by global dry models
              ? Math.max(mmPrecip * 0.5 + rawRainMm * 0.5, rawRainMm >= 0.02 ? Math.max(mmPrecip, rawRainMm * 0.8) : mmPrecip)
              : (mmPrecip * 0.7 + rawRainMm * 0.3)
            : rawRainMm);
      const rainMm = rainMmRaw >= 0.02 && rainMmRaw < 0.1
        ? Number(rainMmRaw.toFixed(2))
        : Number(rainMmRaw.toFixed(1));
      const rawProba = hourlyData.precipitation_probability?.[i] ?? (rainMm >= 0.02 ? 75 : 5);
      const wetPct = mmWetInfo && mmWetInfo.total >= 2 ? (mmWetInfo.wet / mmWetInfo.total) * 100 : null;
      const proba = wetPct !== null
        ? Math.max(0, Math.min(100, Math.round(
            isShortRange24h
              // Short-range (<24h): avoid slashing a 70% probability in half when some global models stay dry
              ? Math.max(rawProba, wetPct) * 0.75 + Math.min(rawProba, wetPct) * 0.25
              : rawProba * 0.5 + wetPct * 0.5
          )))
        : rawProba;
      const rawWindGst = Math.round(hourlyData.wind_gusts_10m?.[i] ?? windSpd * 1.3);
      const mmGust = mmHourlyGustConsensusByHour.get(hourKey);
      const windGst = isDirectCurrentHour
        ? Math.round(current.windGust ?? rawWindGst)
        : Math.max(windSpd, mmGust !== undefined ? Math.round(mmGust * 0.65 + rawWindGst * 0.35) : rawWindGst);
      const cloudC = hourlyData.cloud_cover?.[i] ?? 40;
      const cloudLow = hourlyData.cloud_cover_low?.[i] ?? Math.min(100, Math.round(cloudC * 0.6));
      const cloudMid = hourlyData.cloud_cover_mid?.[i] ?? Math.min(100, Math.round(cloudC * 0.5));
      const cloudHigh = hourlyData.cloud_cover_high?.[i] ?? Math.min(100, Math.round(cloudC * 0.4));

      let weatherC = hourlyData.weather_code[i];
      const isDryCode = weatherC <= 3 || weatherC === 45 || weatherC === 48;
      const isSaturatedLowStratus = isShortRange24h && cloudLow >= 85 && hum >= 90 && (proba >= 30 || rawRainMm > 0);
      if (isDryCode && (rainMm >= 0.02 || rawRainMm >= 0.03 || isSaturatedLowStratus)) {
        if (temp <= 0.5) {
          weatherC = rainMm >= 1.5 ? 73 : 71;
        } else if (rainMm >= 1.5) {
          weatherC = 63;
        } else if (rainMm >= 0.25) {
          weatherC = 61;
        } else {
          weatherC = 51; // Bruine légère / crachin
        }
      } else if (rainMm < 0.02 && !isSaturatedLowStratus) {
        if (weatherC <= 1) {
          if (cloudC >= 85) {
            weatherC = 3; // Couvert uniquement sous forte chape nuageuse
          } else if (cloudC >= 60) {
            weatherC = 2; // Éclaircies et passages nuageux
          }
          // Sinon conserver Plein Soleil (0) ou Ensoleillé (1)
        } else if (weatherC === 2 && cloudC <= 20) {
          weatherC = 0; // Ciel bien dégagé
        }
      }
      const weatherCResolved = isDirectCurrentHour ? current.weatherCode : weatherC;
      const isDayHour = isDirectCurrentHour
        ? Boolean(current.isDay)
        : (hourlyData.is_day?.[i] !== undefined ? hourlyData.is_day[i] === 1 : (date.getHours() >= 8 && date.getHours() <= 18));
      const weatherD = getWeatherDescription(weatherCResolved, isDayHour).label;
      const dewP = isDirectCurrentHour
        ? calibratedDewPoint
        : Number(Math.min(temp, calculateExactDewPoint(temp, hum)).toFixed(1));
      weatherC = weatherCResolved;
      const pressureSurface = Math.round(hourlyData.surface_pressure?.[i] ?? qfe);
      const pressureSea = Math.round(hourlyData.pressure_msl?.[i] ?? qnh);
      const uv = Math.round((hourlyData.uv_index?.[i] ?? 0) * uvElevationFactor * 10) / 10;
      const capeVal = hourlyData.cape?.[i] ?? (proba > 50 && temp > 20 ? 650 : 50);
      const liftIdx = hourlyData.lifted_index?.[i] ?? (capeVal > 500 ? -2.5 : 3.0);
      const cinVal = hourlyData.convective_inhibition?.[i] ?? 20;
      const stormProb = proba > 40 && temp > 18 ? Math.min(95, Math.round(proba * 0.9 + (capeVal > 500 ? 25 : 0))) : 5;

      // Wet bulb temperature calculation (Stull formula)
      const wetBulb = Math.round((temp * Math.atan(0.151977 * Math.pow(hum + 8.313659, 0.5)) + Math.atan(temp + hum) - Math.atan(hum - 1.676331) + 0.00391838 * Math.pow(hum, 1.5) * Math.atan(0.023101 * hum) - 4.686035) * 10) / 10;

      // Freezing level altitude (Isotherme 0°C) with upper-air pressure sounding & atmospheric physics
      const hourModelFreezing = hourlyData.freezing_level_height?.[i] ?? null;
      const hourSoundingLevels = extractOpenMeteoSoundingAt(hourlyData, i);
      const hourIsoDiag =
        i === currentHourIndexInHourly
          ? isoDiag
          : getIsothermComprehensiveDiagnostic({
              stationAltitude: alt,
              temperature: temp,
              relativeHumidity: hum,
              precipitationMm: rainMm,
              surfacePressureHpa: hourlyData.surface_pressure?.[i] ?? pressureSurface,
              modelFreezingHeight: hourModelFreezing,
              soundingLevels: hourSoundingLevels,
              isNight: !(hourlyData.is_day?.[i] === 1 || (date.getHours() >= 6 && date.getHours() <= 21)),
              month: date.getMonth()
            });

      const thermalTier = getThermalTierForTemp(temp);
      const rainDiag = getRainIntensityDiagnostic(rainMm, proba);

      // Honest rain duration: 0 min when no measurable precipitation is forecast
      let durationMin = 0;
      if (rainMm >= 0.02) {
        if (rainMm >= 5) durationMin = 55;
        else if (rainMm >= 2) durationMin = 45;
        else if (rainMm >= 0.8) durationMin = 30;
        else if (rainMm >= 0.25) durationMin = 20;
        else durationMin = 10;
      }

      // Exact day index relative to today's date
      const hourDayStr = timeStr.split('T')[0];
      const dateParts = hourDayStr.split('-');
      const hourDateObj = new Date(parseInt(dateParts[0]), parseInt(dateParts[1]) - 1, parseInt(dateParts[2]));
      const todayParts = todayDateStr.split('-');
      const todayDateObj = new Date(parseInt(todayParts[0]), parseInt(todayParts[1]) - 1, parseInt(todayParts[2]));
      const diffDays = Math.round((hourDateObj.getTime() - todayDateObj.getTime()) / (1000 * 60 * 60 * 24));
      const dayIdx = Math.max(0, diffDays);
      const dayL = dayIdx === 0 ? "Aujourd'hui" : dayIdx === 1 ? "Demain" : `${dayShort[hourDateObj.getDay()]} ${hourDateObj.getDate()}`;

      const rawSnowCmHour = Math.max(0, Number(hourlyData.snowfall?.[i] ?? 0));
      const hourPhase = classifyPrecipitationPhase({
        rainMm,
        snowfallCm: rawSnowCmHour,
        temperature: temp,
        dewPoint: dewP,
        wetBulbTemperature: wetBulb,
        humidity: hum,
        weatherCode: weatherC,
        stationAltitude: alt,
        isotherm0Meters: hourIsoDiag.isotherm0Meters,
        snowRainLimitMeters: hourIsoDiag.snowRainLimitMeters,
        capeJkg: capeVal,
        liftedIndex: liftIdx,
        isWarmLayerAloft: hourIsoDiag.isotherm0Meters > alt + 450 && temp <= 0.2 && rawSnowCmHour <= 0.02 && rainMm >= 0.05,
        isDark: true,
      });

      const cloudDetail = getDetailedCloudCover(cloudC, cloudLow, cloudMid, cloudHigh, isDayHour);
      const rainRisk = getRainRiskExplanation(proba, rainMm, 1);

      hourly.push({
        time: timeStr,
        hourLabel: `${String(localParts.hour).padStart(2, '0')}h`,
        hourNumber: localParts.hour,
        dayIndex: dayIdx,
        dayDate: hourDayStr,
        dayLabel: dayL,
        temperature: temp,
        feelsLike: apparentTemp,
        apparentTemperature: apparentTemp,
        weatherCode: weatherC,
        weatherDescription: weatherD,
        precipitationProbability: proba,
        rainMm,
        precipitationMm: rainMm,
        snowfallCm: hourPhase.estimatedSnowCm,
        precipPhaseId: hourPhase.id,
        precipPhaseLabel: hourPhase.label,
        precipVolumeLitersM2: rainMm,
        rainIntensityLabel: hourPhase.id !== 'SEC' && hourPhase.id !== 'PLUIE' ? hourPhase.label : rainDiag.label,
        rainDurationMinutes: durationMin,
        rainRiskSummary: rainRisk.shortSummaryBadge,
        windSpeed: windSpd,
        windGust: windGst,
        windDirectionDeg: windDir,
        windDirectionCompass: windCompass,
        dewPoint: dewP,
        wetBulbTemperature: wetBulb,
        humidity: hum,
        pressureHpa: pressureSurface,
        pressureMsl: pressureSea,
        cloudCover: cloudC,
        cloudCoverLow: cloudLow,
        cloudCoverMid: cloudMid,
        cloudCoverHigh: cloudHigh,
        cloudCoverLabel: `${cloudDetail.emoji} ${cloudDetail.shortLabel} (${cloudC}%) • ${cloudDetail.octasLabel}`,
        solarRadiationDirectWm2: radDirect,
        solarRadiationDiffuseWm2: radDiffuse,
        uvIndex: uv,
        isotherm0Meters: hourIsoDiag.isotherm0Meters,
        wetBulbZeroMeters: hourIsoDiag.wetBulbZeroMeters,
        snowRainLimitMeters: hourIsoDiag.snowRainLimitMeters,
        groundSnowLimitMeters: hourIsoDiag.groundSnowLimitMeters,
        isothermStationDelta: hourIsoDiag.deltaStationMeters,
        isothermStatusLabel: hourIsoDiag.isothermStatusLabel,
        convectiveCape: capeVal,
        liftedIndex: liftIdx,
        convectiveCin: cinVal,
        thunderstormProbability: stormProb,
        thermalTierLabel: `${thermalTier.iconEmoji} ${thermalTier.name}`,
        thermalTierColor: thermalTier.colorHex,
        thermalTierId: thermalTier.tierId,
        isDay: isDayHour,
        modelSpreadC: mmHourlyTempSpreadByHour.get(hourKey),
        modelCount: mmHourlyModelCountByHour.get(hourKey),
        consensusConfidencePct: mmHourlyConfidenceByHour.get(hourKey),
        wetModelsCount: mmWetInfo?.wet,
        modelsWithRainCount: mmWetInfo?.total,
      });
    }

    // Recalibrer les 3 premières heures (H+0, H+1, H+2) de la prévision 24h sur les vrais pixels Doppler RainViewer
    if (radarCalib) {
      const targets: Array<{ idx: number; mm: number; prob: number }> = [
        { idx: 0, mm: radarCalib.h0MmH, prob: radarCalib.h0ProbPct },
        { idx: 1, mm: radarCalib.h1MmH, prob: radarCalib.h1ProbPct },
        { idx: 2, mm: radarCalib.h2MmH, prob: radarCalib.h2ProbPct },
      ];
      for (const t of targets) {
        const h = hourly[t.idx];
        if (!h || t.mm <= 0 || t.prob <= 0) continue;
        if (t.mm <= h.rainMm && t.prob <= h.precipitationProbability) continue;
        const newRainMm = Number(Math.max(h.rainMm, t.mm).toFixed(1));
        const newProb = Math.max(h.precipitationProbability, t.prob);
        const isColdSnow = h.temperature <= 1.0 && alt >= (h.snowRainLimitMeters ?? snowRainLimit);
        let newCode = h.weatherCode;
        if (newRainMm > h.rainMm + 0.25 || newCode <= 3 || newCode === 45 || newCode === 48) {
          if (isColdSnow) {
            newCode = newRainMm >= 2.0 ? 75 : newRainMm >= 0.8 ? 73 : 71;
          } else if ((h.convectiveCape ?? 0) >= 800 || (t.idx === 0 && (liveRadarPixels?.overStation.maxDbzEstimate ?? 0) >= 50)) {
            newCode = newRainMm >= 4.0 ? 96 : 95;
          } else if (newRainMm >= 4.0) {
            newCode = 65;
          } else if (newRainMm >= 1.0) {
            newCode = 63;
          } else if (newRainMm >= 0.25) {
            newCode = 61;
          } else {
            newCode = 51;
          }
        }
        const newDesc = getWeatherDescription(newCode, h.isDay).label;
        const newDur = newRainMm >= 5 ? 55 : newRainMm >= 2 ? 45 : newRainMm >= 0.8 ? 35 : newRainMm >= 0.25 ? 25 : 15;
        h.rainMm = newRainMm;
        h.precipitationMm = newRainMm;
        h.precipVolumeLitersM2 = newRainMm;
        h.precipitationProbability = newProb;
        h.weatherCode = newCode;
        h.weatherDescription = newDesc;
        h.rainDurationMinutes = Math.max(h.rainDurationMinutes ?? 0, newDur);
        h.rainIntensityLabel =
          newRainMm >= 4.0
            ? 'Pluie forte (calibrée radar)'
            : newRainMm >= 1.0
            ? 'Pluie modérée (calibrée radar)'
            : 'Pluie faible (calibrée radar)';
        if (!isColdSnow) {
          h.snowfallCm = 0;
          h.precipPhaseId = newCode >= 95 ? 'ORAGE' : newRainMm >= 0.25 ? 'PLUIE' : 'BRUINE';
          h.precipPhaseLabel = newCode >= 95 ? 'Averse orageuse' : newRainMm >= 4.0 ? 'Pluie forte' : newRainMm >= 1.0 ? 'Pluie modérée' : 'Pluie faible';
        }
        h.rainRiskSummary = `Radar direct : ${radarCalib.intensityLabel.toLowerCase()} (~${newRainMm} mm/h)`;
      }
    }

    // Compute hourly micro-trends for all hours in sequence
    for (let idx = 0; idx < hourly.length; idx++) {
      const prev = idx > 0 ? hourly[idx - 1] : undefined;
      const next = idx < hourly.length - 1 ? hourly[idx + 1] : undefined;
      const trend = computeHourlyTrend(hourly[idx], prev, next);
      hourly[idx].trendTag = trend.trendTag;
      hourly[idx].trendText = trend.trendFullText;
      hourly[idx].trendEmoji = trend.trendEmoji;
    }

    // Thunderstorm convective risk calculation
    const thunderstormAnalysis = calculateThunderstormAnalysis(station, current, hourly);
    current.thunderstormAnalysis = thunderstormAnalysis;

    // ==========================================
    // 4. PRECISE MULTI-DAY FORECAST MATRIX (UP TO 16 DAYS)
    // ==========================================
    const daily: DailyForecast[] = [];
    const daysAvailable = Math.min(16, (dailyData.time?.length || 0) - todayDailyIndex);

    for (let d = 0; d < (daysAvailable > 0 ? daysAvailable : 16); d++) {
      const srcDailyIdx = todayDailyIndex + d;
      const dayDateStr = dailyData.time?.[srcDailyIdx] || todayDateStr;
      const dateParts = dayDateStr.split('-');
      const dateObj = new Date(parseInt(dateParts[0]), parseInt(dateParts[1]) - 1, parseInt(dateParts[2]));
      
      const isToday = d === 0;
      const isTomorrow = d === 1;
      const dayLabel = isToday ? "Aujourd'hui" : isTomorrow ? "Demain" : `${dayShort[dateObj.getDay()]} ${dateObj.getDate()}`;
      const fullDateFormatted = `${dayNames[dateObj.getDay()]} ${dateObj.getDate()} ${monthNames[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
      
      const consensusDay =
        multiConsensus?.daysByDate.get(dayDateStr) ??
        (d < (multiConsensus?.days.length ?? 0) ? multiConsensus?.days[d] : undefined);

      let tMin = consensusDay
        ? Number((consensusDay.consensusTMin + (isToday ? userRecalibOffset : 0)).toFixed(1))
        : Number((((dailyData.temperature_2m_min?.[srcDailyIdx] ?? cur.temperature_2m - 4) + (isToday ? userRecalibOffset : 0))).toFixed(1));
      let tMax = consensusDay
        ? Number((consensusDay.consensusTMax + (isToday ? userRecalibOffset : 0)).toFixed(1))
        : Number((((dailyData.temperature_2m_max?.[srcDailyIdx] ?? cur.temperature_2m + 5) + (isToday ? userRecalibOffset : 0))).toFixed(1));
      if (isToday) {
        tMin = Number(Math.min(tMin, current.temperature).toFixed(1));
        tMax = Number(Math.max(tMax, current.temperature).toFixed(1));
      }
      let tMean = Math.round(((tMin + tMax) / 2) * 10) / 10;
      const rawRainSum = Math.round((dailyData.precipitation_sum?.[srcDailyIdx] ?? 0) * 10) / 10;
      const rainSum = consensusDay ? consensusDay.consensusRainMm : rawRainSum;
      const probaMax = consensusDay?.consensusProbPct ?? (dailyData.precipitation_probability_max?.[srcDailyIdx] ?? (rainSum > 0 ? 70 : 10));
      const windMax = consensusDay?.consensusWindMaxKmh ?? Math.round(dailyData.wind_speed_10m_max?.[srcDailyIdx] ?? 20);
      const windGustMax = consensusDay?.consensusGustMaxKmh ?? Math.round(dailyData.wind_gusts_10m_max?.[srcDailyIdx] ?? windMax * 1.35);
      const dominantDir = getCompassDirection(dailyData.wind_direction_10m_dominant?.[srcDailyIdx] ?? 225);
      const rawUvMax = dailyData.uv_index_max?.[srcDailyIdx] ?? 3;
      const uvMax = Math.round(((consensusDay?.consensusUvMax ?? rawUvMax)) * uvElevationFactor * 10) / 10;
      const sunshineSec = dailyData.sunshine_duration?.[srcDailyIdx] ?? (dailyData.weather_code?.[srcDailyIdx] <= 1 ? 32400 : 18000);
      const sunshineH = consensusDay?.consensusSunHours ?? Math.round((sunshineSec / 3600) * 10) / 10;
      const et0Day = Math.round((dailyData.et0_fao_evapotranspiration?.[srcDailyIdx] ?? 3.5) * 10) / 10;

      // Extract the 24 hours of this specific calendar day
      const dayHourlyList: HourlyForecast[] = [];
      const dayStartHourIdx = hourlyData.time.findIndex((t: string) => t.startsWith(dayDateStr));
      
      if (dayStartHourIdx !== -1) {
        for (let h = 0; h < 24; h++) {
          const hIdx = dayStartHourIdx + h;
          if (hIdx < hourlyData.time.length) {
            const hDate = new Date(hourlyData.time[hIdx]);
            const isCurHourInDay = isToday && hourlyData.time[hIdx].startsWith(curHourPrefix);
            const hTemp = isCurHourInDay
              ? current.temperature
              : d <= 1
              ? resolveCoherentHourlyTemp(hourlyData.time[hIdx], hourlyData.temperature_2m[hIdx])
              : Math.round(hourlyData.temperature_2m[hIdx] * 10) / 10;
            const hHum = isCurHourInDay ? current.humidity : (hourlyData.relative_humidity_2m?.[hIdx] ?? 65);
            const hWind = isCurHourInDay ? current.windSpeed : Math.round(hourlyData.wind_speed_10m[hIdx]);
            const hRadDirect = Math.round(hourlyData.direct_radiation?.[hIdx] ?? 0);
            const hRadDiffuse = Math.round(hourlyData.diffuse_radiation?.[hIdx] ?? 0);
            const hApparent = isCurHourInDay
              ? current.feelsLike
              : calculateReliableFeelsLike(
                  hTemp,
                  hHum,
                  hWind,
                  hRadDirect + hRadDiffuse,
                  undefined,
                  hourlyData.wind_direction_10m?.[hIdx],
                  station.department,
                  station.latitude,
                  station.longitude
                );
            const hRain = Math.round((hourlyData.precipitation[hIdx] || 0) * 10) / 10;
            const hProba = hourlyData.precipitation_probability?.[hIdx] ?? (hRain > 0 ? 80 : 10);
            const hGust = Math.round(hourlyData.wind_gusts_10m?.[hIdx] ?? hWind * 1.3);
            const hWindDir = hourlyData.wind_direction_10m?.[hIdx] ?? 220;
            let hWeatherCode = hourlyData.weather_code[hIdx];
            const hTier = getThermalTierForTemp(hTemp);
            const hRainDiag = getRainIntensityDiagnostic(hRain, hProba);
            const hWetBulb = Math.round((hTemp * Math.atan(0.151977 * Math.pow(hHum + 8.313659, 0.5)) + Math.atan(hTemp + hHum) - Math.atan(hHum - 1.676331) + 0.00391838 * Math.pow(hHum, 1.5) * Math.atan(0.023101 * hHum) - 4.686035) * 10) / 10;

            const hModelFreezing = hourlyData.freezing_level_height?.[hIdx] ?? null;
            const hSoundingLevels = extractOpenMeteoSoundingAt(hourlyData, hIdx);
            const hIsoDiag = getIsothermComprehensiveDiagnostic({
              stationAltitude: alt,
              temperature: hTemp,
              relativeHumidity: hHum,
              precipitationMm: hRain,
              surfacePressureHpa: hourlyData.surface_pressure?.[hIdx] ?? qfe,
              modelFreezingHeight: hModelFreezing,
              soundingLevels: hSoundingLevels,
              isNight: !(h >= 6 && h <= 21),
              month: hDate.getMonth()
            });

            // Automatic snow/drizzle/rain consistency correction
            const liquidRainCodes = [51, 53, 55, 61, 63, 65, 80, 81, 82];
            const hCloudLow = hourlyData.cloud_cover_low?.[hIdx] ?? 0;
            const hIsDryCode = hWeatherCode <= 3 || hWeatherCode === 45 || hWeatherCode === 48;
            const hIsSaturatedStratus = d <= 1 && hCloudLow >= 85 && hHum >= 90 && hProba >= 30;
            if (hRain > 0 && (hTemp <= 1.5 || alt >= hIsoDiag.snowRainLimitMeters)) {
              if (liquidRainCodes.includes(hWeatherCode) || hTemp <= 1.0) {
                if (hTemp <= 0.0) {
                  hWeatherCode = hRain >= 2.5 ? 75 : hRain >= 0.8 ? 73 : 71;
                } else {
                  hWeatherCode = 68; // Pluie et neige mêlées
                }
              }
            } else if (hIsDryCode && (hRain >= 0.02 || hIsSaturatedStratus)) {
              if (hTemp <= 0.5) {
                hWeatherCode = hRain >= 1.5 ? 73 : 71;
              } else if (hRain >= 1.5) {
                hWeatherCode = 63;
              } else if (hRain >= 0.25) {
                hWeatherCode = 61;
              } else {
                hWeatherCode = 51; // Bruine légère
              }
            } else if (hRain < 0.02 && !hIsSaturatedStratus) {
              // Respecter le modèle sans dégrader le soleil
              const hTotalCloud = hourlyData.cloud_cover?.[hIdx] ?? 0;
              if (hWeatherCode <= 1) {
                if (hTotalCloud >= 85) {
                  hWeatherCode = 3;
                } else if (hTotalCloud >= 60) {
                  hWeatherCode = 2;
                }
              } else if (hWeatherCode === 2 && hTotalCloud <= 20) {
                hWeatherCode = 0;
              }
            }

            const hRawSnowCm = Math.max(0, Number(hourlyData.snowfall?.[hIdx] ?? 0));
            const hDewPointVal = hourlyData.dew_point_2m?.[hIdx] !== undefined
              ? Math.round(hourlyData.dew_point_2m[hIdx] * 10) / 10
              : undefined;
            const hPhase = classifyPrecipitationPhase({
              rainMm: hRain,
              snowfallCm: hRawSnowCm,
              temperature: hTemp,
              dewPoint: hDewPointVal,
              wetBulbTemperature: hWetBulb,
              humidity: hHum,
              weatherCode: hWeatherCode,
              stationAltitude: alt,
              isotherm0Meters: hIsoDiag.isotherm0Meters,
              snowRainLimitMeters: hIsoDiag.snowRainLimitMeters,
              capeJkg: hourlyData.cape?.[hIdx] ?? 50,
              liftedIndex: hourlyData.lifted_index?.[hIdx] ?? 3.0,
              isWarmLayerAloft: hIsoDiag.isotherm0Meters > alt + 450 && hTemp <= 0.2 && hRawSnowCm <= 0.02 && hRain >= 0.05,
              isDark: true,
            });
            const hSnowfallCm = hPhase.estimatedSnowCm;

            if (hPhase.id === 'VERGLAS' && ![56, 57, 66, 67].includes(hWeatherCode)) {
              hWeatherCode = hRain >= 1.5 ? 67 : 66;
            } else if (hPhase.id === 'NEIGE' && hWeatherCode < 70) {
              hWeatherCode = hSnowfallCm >= 2.0 ? 75 : hSnowfallCm >= 0.7 ? 73 : 71;
            } else if (hPhase.id === 'PLUIE_NEIGE' && hWeatherCode !== 68 && hWeatherCode !== 69) {
              hWeatherCode = hRain >= 1.5 ? 69 : 68;
            }

            const hIsDay = h >= 6 && h <= 21;
            const hCloudDetail = getDetailedCloudCover(
              hourlyData.cloud_cover?.[hIdx] ?? 40,
              hourlyData.cloud_cover_low?.[hIdx] ?? 20,
              hourlyData.cloud_cover_mid?.[hIdx] ?? 20,
              hourlyData.cloud_cover_high?.[hIdx] ?? 20,
              hIsDay
            );
            const hRainRisk = getRainRiskExplanation(hProba, hRain, 1);

            dayHourlyList.push({
              time: hourlyData.time[hIdx],
              hourLabel: `${h.toString().padStart(2, '0')}h`,
              dayIndex: d,
              dayDate: dayDateStr,
              dayLabel,
              temperature: hTemp,
              feelsLike: hApparent,
              apparentTemperature: hApparent,
              weatherCode: hWeatherCode,
              weatherDescription: getWeatherDescription(hWeatherCode, hIsDay).label,
              precipitationProbability: hProba,
              rainMm: hRain,
              precipitationMm: hRain,
              precipVolumeLitersM2: hRain,
              snowfallCm: hSnowfallCm,
              precipPhaseId: hPhase.id,
              precipPhaseLabel: hPhase.label,
              rainIntensityLabel: hPhase.id !== 'SEC' && hPhase.id !== 'PLUIE' ? hPhase.label : hRainDiag.label,
              rainRiskSummary: hRainRisk.shortSummaryBadge,
              windSpeed: hWind,
              windGust: hGust,
              windDirectionDeg: hWindDir,
              windDirectionCompass: getCompassDirection(hWindDir),
              dewPoint: hourlyData.dew_point_2m?.[hIdx] ? Math.round(hourlyData.dew_point_2m[hIdx] * 10) / 10 : undefined,
              wetBulbTemperature: hWetBulb,
              humidity: hHum,
              pressureHpa: Math.round(hourlyData.surface_pressure?.[hIdx] ?? qfe),
              pressureMsl: Math.round(hourlyData.pressure_msl?.[hIdx] ?? qnh),
              uvIndex: Math.round((hourlyData.uv_index?.[hIdx] ?? 0) * uvElevationFactor * 10) / 10,
              cloudCover: hourlyData.cloud_cover?.[hIdx] ?? 40,
              cloudCoverLow: hourlyData.cloud_cover_low?.[hIdx] ?? 20,
              cloudCoverMid: hourlyData.cloud_cover_mid?.[hIdx] ?? 20,
              cloudCoverHigh: hourlyData.cloud_cover_high?.[hIdx] ?? 20,
              cloudCoverLabel: `${hCloudDetail.emoji} ${hCloudDetail.shortLabel} (${hourlyData.cloud_cover?.[hIdx] ?? 40}%) • ${hCloudDetail.octasLabel}`,
              isotherm0Meters: hIsoDiag.isotherm0Meters,
              wetBulbZeroMeters: hIsoDiag.wetBulbZeroMeters,
              snowRainLimitMeters: hIsoDiag.snowRainLimitMeters,
              groundSnowLimitMeters: hIsoDiag.groundSnowLimitMeters,
              isothermStationDelta: hIsoDiag.deltaStationMeters,
              isothermStatusLabel: hIsoDiag.isothermStatusLabel,
              convectiveCape: hourlyData.cape?.[hIdx] ?? 50,
              liftedIndex: hourlyData.lifted_index?.[hIdx] ?? 3.0,
              thunderstormProbability: hProba > 40 && hTemp > 18 ? 45 : 5,
              thermalTierLabel: `${hTier.iconEmoji} ${hTier.name}`,
              thermalTierColor: hTier.colorHex,
              thermalTierId: hTier.tierId,
              isDay: hIsDay
            });
          }
        }

        // Harmonize Today (d === 0) AND future days (J+1..J+15) so every hourly value stays 100% consistent
        // with daily[d].tempMin, daily[d].tempMax, AND (for today) current.temperature & current.feelsLike
        if (isToday && dayHourlyList.length >= 2) {
          const curHourPosInDay = dayHourlyList.findIndex(h => h.time.startsWith(curHourPrefix));
          const rawDayTemps = dayHourlyList.map(h => h.temperature);
          const rawMin = Math.min(...rawDayTemps);
          const rawMax = Math.max(...rawDayTemps);
          const rawCur = curHourPosInDay !== -1 ? rawDayTemps[curHourPosInDay] : current.temperature;

          const effectiveTMin = Number(Math.min(tMin, current.temperature).toFixed(1));
          const effectiveTMax = Number(Math.max(tMax, current.temperature).toFixed(1));

          for (let hIdxLocal = 0; hIdxLocal < dayHourlyList.length; hIdxLocal++) {
            const hObj = dayHourlyList[hIdxLocal];
            const isExactCurHour = hIdxLocal === curHourPosInDay;
            let harmonizedT = hObj.temperature;

            if (isExactCurHour) {
              harmonizedT = current.temperature;
            } else if (hObj.temperature <= rawCur) {
              const downSpan = rawCur - rawMin;
              if (downSpan >= 0.1) {
                harmonizedT = effectiveTMin + ((hObj.temperature - rawMin) / downSpan) * (current.temperature - effectiveTMin);
              } else {
                harmonizedT = effectiveTMin + 0.5 * (current.temperature - effectiveTMin);
              }
            } else {
              const upSpan = rawMax - rawCur;
              if (upSpan >= 0.1) {
                harmonizedT = current.temperature + ((hObj.temperature - rawCur) / upSpan) * (effectiveTMax - current.temperature);
              } else {
                harmonizedT = current.temperature;
              }
            }

            harmonizedT = Number(Math.max(effectiveTMin, Math.min(effectiveTMax, harmonizedT)).toFixed(1));
            hObj.temperature = isExactCurHour ? current.temperature : harmonizedT;

            const hGlobalIdx = dayStartHourIdx + hIdxLocal;
            const hRadDirect = Math.round(hourlyData.direct_radiation?.[hGlobalIdx] ?? 0);
            const hRadDiffuse = Math.round(hourlyData.diffuse_radiation?.[hGlobalIdx] ?? 0);
            const hWindDir = hourlyData.wind_direction_10m?.[hGlobalIdx] ?? hObj.windDirectionDeg;

            const safeHum = typeof hObj.humidity === 'number' && Number.isFinite(hObj.humidity) ? hObj.humidity : 65;
            if (isExactCurHour) {
              hObj.feelsLike = current.feelsLike;
              hObj.apparentTemperature = current.feelsLike;
              hObj.dewPoint = current.dewPoint;
              hObj.weatherCode = current.weatherCode;
              hObj.weatherDescription = current.weatherDescription;
              hObj.isDay = current.isDay;
            } else {
              const recomputedFeels = calculateReliableFeelsLike(
                hObj.temperature,
                safeHum,
                hObj.windSpeed,
                hRadDirect + hRadDiffuse,
                undefined,
                hWindDir,
                station.department,
                station.latitude,
                station.longitude
              );
              hObj.feelsLike = recomputedFeels;
              hObj.apparentTemperature = recomputedFeels;
              hObj.dewPoint = Number(Math.min(hObj.temperature, calculateExactDewPoint(hObj.temperature, safeHum)).toFixed(1));
            }
            hObj.wetBulbTemperature = Math.round((hObj.temperature * Math.atan(0.151977 * Math.pow(safeHum + 8.313659, 0.5)) + Math.atan(hObj.temperature + safeHum) - Math.atan(safeHum - 1.676331) + 0.00391838 * Math.pow(safeHum, 1.5) * Math.atan(0.023101 * safeHum) - 4.686035) * 10) / 10;

            const hTierUpdated = getThermalTierForTemp(hObj.temperature);
            hObj.thermalTierLabel = `${hTierUpdated.iconEmoji} ${hTierUpdated.name}`;
            hObj.thermalTierColor = hTierUpdated.colorHex;
            hObj.thermalTierId = hTierUpdated.tierId;

            const matchingRollIdx = hourly.findIndex(r => r.time === hObj.time);
            if (matchingRollIdx !== -1) {
              hourly[matchingRollIdx].temperature = hObj.temperature;
              hourly[matchingRollIdx].feelsLike = hObj.feelsLike;
              hourly[matchingRollIdx].apparentTemperature = hObj.feelsLike;
              hourly[matchingRollIdx].dewPoint = hObj.dewPoint;
              hourly[matchingRollIdx].wetBulbTemperature = hObj.wetBulbTemperature;
              hourly[matchingRollIdx].thermalTierLabel = hObj.thermalTierLabel;
              hourly[matchingRollIdx].thermalTierColor = hObj.thermalTierColor;
              hourly[matchingRollIdx].thermalTierId = hObj.thermalTierId;
              if (isExactCurHour) {
                hourly[matchingRollIdx].weatherCode = current.weatherCode;
                hourly[matchingRollIdx].weatherDescription = current.weatherDescription;
                hourly[matchingRollIdx].isDay = current.isDay;
              }
            }
          }

          // Final envelope lock: ensure daily[0].tempMin/tempMax EXACTLY match Today's 24h series & current.temperature
          tMin = Number(Math.min(...dayHourlyList.map(h => h.temperature), current.temperature).toFixed(1));
          tMax = Number(Math.max(...dayHourlyList.map(h => h.temperature), current.temperature).toFixed(1));
          tMean = Math.round(((tMin + tMax) / 2) * 10) / 10;
          current.tempMin = tMin;
          current.tempMax = tMax;
        } else if (!isToday && dayHourlyList.length >= 2) {
          const rawMin = Math.min(...dayHourlyList.map(h => h.temperature));
          const rawMax = Math.max(...dayHourlyList.map(h => h.temperature));
          const rawSpan = rawMax - rawMin;
          const targetSpan = Math.max(0.5, tMax - tMin);
          for (let hIdxLocal = 0; hIdxLocal < dayHourlyList.length; hIdxLocal++) {
            const hObj = dayHourlyList[hIdxLocal];
            const ratio = rawSpan >= 0.4 ? (hObj.temperature - rawMin) / rawSpan : 0.5;
            const harmonizedT = Number((tMin + ratio * targetSpan).toFixed(1));
            const hGlobalIdx = dayStartHourIdx + hIdxLocal;
            const hRadDirect = Math.round(hourlyData.direct_radiation?.[hGlobalIdx] ?? 0);
            const hRadDiffuse = Math.round(hourlyData.diffuse_radiation?.[hGlobalIdx] ?? 0);
            const hWindDir = hourlyData.wind_direction_10m?.[hGlobalIdx] ?? hObj.windDirectionDeg;
            const safeHum = typeof hObj.humidity === 'number' && Number.isFinite(hObj.humidity) ? hObj.humidity : 65;

            hObj.temperature = harmonizedT;
            const recomputedFeels = calculateReliableFeelsLike(
              harmonizedT,
              safeHum,
              hObj.windSpeed,
              hRadDirect + hRadDiffuse,
              undefined,
              hWindDir,
              station.department,
              station.latitude,
              station.longitude
            );
            hObj.feelsLike = recomputedFeels;
            hObj.apparentTemperature = recomputedFeels;
            hObj.dewPoint = Number(Math.min(harmonizedT, calculateExactDewPoint(harmonizedT, safeHum)).toFixed(1));
            hObj.wetBulbTemperature = Math.round((harmonizedT * Math.atan(0.151977 * Math.pow(safeHum + 8.313659, 0.5)) + Math.atan(harmonizedT + safeHum) - Math.atan(safeHum - 1.676331) + 0.00391838 * Math.pow(safeHum, 1.5) * Math.atan(0.023101 * safeHum) - 4.686035) * 10) / 10;

            const hTierUpdated = getThermalTierForTemp(harmonizedT);
            hObj.thermalTierLabel = `${hTierUpdated.iconEmoji} ${hTierUpdated.name}`;
            hObj.thermalTierColor = hTierUpdated.colorHex;
            hObj.thermalTierId = hTierUpdated.tierId;

            const matchingRollIdx = hourly.findIndex(r => r.time === hObj.time);
            if (matchingRollIdx !== -1) {
              hourly[matchingRollIdx].temperature = harmonizedT;
              hourly[matchingRollIdx].feelsLike = recomputedFeels;
              hourly[matchingRollIdx].apparentTemperature = recomputedFeels;
              hourly[matchingRollIdx].dewPoint = hObj.dewPoint;
              hourly[matchingRollIdx].wetBulbTemperature = hObj.wetBulbTemperature;
              hourly[matchingRollIdx].thermalTierLabel = hObj.thermalTierLabel;
              hourly[matchingRollIdx].thermalTierColor = hObj.thermalTierColor;
              hourly[matchingRollIdx].thermalTierId = hObj.thermalTierId;
            }
          }

          tMin = Number(Math.min(...dayHourlyList.map(h => h.temperature)).toFixed(1));
          tMax = Number(Math.max(...dayHourlyList.map(h => h.temperature)).toFixed(1));
          tMean = Math.round(((tMin + tMax) / 2) * 10) / 10;
        }

        // Reconcile hourly precipitation values with daily rainSum (single-model hourly vs multi-model daily consensus)
        if (dayHourlyList.length >= 6) {
          const targetRain = Math.max(0, Number((rainSum || 0).toFixed(1)));
          const rawHourlyRainSum = dayHourlyList.reduce((acc, h) => acc + Math.max(0, h.rainMm || 0), 0);
          const diff = Math.abs(rawHourlyRainSum - targetRain);
          let nextRains: number[] | null = null;

          if (targetRain < 0.05 && rawHourlyRainSum > 0.05) {
            nextRains = dayHourlyList.map(() => 0);
          } else if (diff > 0.25 && targetRain >= 0.05) {
            if (rawHourlyRainSum > 0.05) {
              const scaleFactor = targetRain / rawHourlyRainSum;
              if (scaleFactor <= 4) {
                nextRains = dayHourlyList.map(h => Math.max(0, h.rainMm || 0) * scaleFactor);
              } else {
                // Avoid turning a single drizzle hour into a fake wall of rain: blend existing shape with prob/humidity weights
                const probWeights = dayHourlyList.map(h => {
                  const p = Math.max(0, (h.precipitationProbability || 0) / 100);
                  const hum = Math.max(0, ((h.humidity || 60) - 50) / 50);
                  const cloud = Math.max(0, (h.cloudCover || 40) / 100);
                  const base = (h.rainMm || 0) > 0.02 ? 1.8 : 0.2 + p * 0.9 + hum * 0.4 + cloud * 0.3;
                  return Math.max(0.05, base);
                });
                const wTotal = probWeights.reduce((a, b) => a + b, 0) || 1;
                nextRains = probWeights.map(w => (targetRain * w) / wTotal);
              }
            } else {
              // Raw hourly series is completely dry while daily consensus indicates rain: distribute by probability/humidity/cloud
              const probWeights = dayHourlyList.map(h => {
                const p = Math.max(0, (h.precipitationProbability || 0) / 100);
                const hum = Math.max(0, ((h.humidity || 60) - 55) / 45);
                const cloud = Math.max(0, (h.cloudCover || 40) / 100);
                return Math.max(0.02, p * 1.4 + hum * 0.5 + cloud * 0.3);
              });
              const wTotal = probWeights.reduce((a, b) => a + b, 0) || 1;
              nextRains = probWeights.map(w => (targetRain * w) / wTotal);
            }
          }

          if (nextRains) {
            // Round to 0.1 mm and assign any tiny rounding remainder to the wettest hour
            const rounded = nextRains.map(v => Math.max(0, Math.round(v * 10) / 10));
            const roundedSum = rounded.reduce((a, b) => a + b, 0);
            const remainder = Number((targetRain - roundedSum).toFixed(1));
            if (Math.abs(remainder) >= 0.1 && targetRain >= 0.1) {
              let peakIdx = 0;
              for (let i = 1; i < rounded.length; i++) {
                if (rounded[i] > rounded[peakIdx]) peakIdx = i;
              }
              rounded[peakIdx] = Math.max(0, Number((rounded[peakIdx] + remainder).toFixed(1)));
            }

            for (let i = 0; i < dayHourlyList.length; i++) {
              const hObj = dayHourlyList[i];
              const prevRain = Math.max(0, hObj.rainMm || 0);
              const newRain = rounded[i];
              hObj.rainMm = newRain;
              hObj.precipitationMm = newRain;
              hObj.precipVolumeLitersM2 = newRain;

              const changedSignificantly = Math.abs(newRain - prevRain) >= 0.2;
              if (changedSignificantly) {
                const hRainDiag = getRainIntensityDiagnostic(newRain, hObj.precipitationProbability || 0);
                const hRainRisk = getRainRiskExplanation(hObj.precipitationProbability || 0, newRain, 1);
                const scaledRawSnow =
                  newRain < 0.05
                    ? 0
                    : prevRain > 0.05
                    ? Math.max(0, (hObj.snowfallCm || 0) * (newRain / prevRain))
                    : 0;
                const hPhase = classifyPrecipitationPhase({
                  rainMm: newRain,
                  snowfallCm: scaledRawSnow,
                  temperature: hObj.temperature,
                  dewPoint: hObj.dewPoint,
                  wetBulbTemperature: hObj.wetBulbTemperature,
                  humidity: hObj.humidity ?? 70,
                  weatherCode: hObj.weatherCode,
                  stationAltitude: alt,
                  isotherm0Meters: hObj.isotherm0Meters,
                  snowRainLimitMeters: hObj.snowRainLimitMeters,
                  capeJkg: hObj.convectiveCape ?? 50,
                  liftedIndex: hObj.liftedIndex ?? 3.0,
                  isWarmLayerAloft:
                    typeof hObj.isotherm0Meters === 'number' &&
                    hObj.isotherm0Meters > alt + 450 &&
                    hObj.temperature <= 0.2 &&
                    scaledRawSnow <= 0.02 &&
                    newRain >= 0.05,
                  isDark: true,
                });
                hObj.snowfallCm = hPhase.estimatedSnowCm;
                hObj.precipPhaseId = hPhase.id;
                hObj.precipPhaseLabel = hPhase.label;
                hObj.rainIntensityLabel =
                  hPhase.id !== 'SEC' && hPhase.id !== 'PLUIE' ? hPhase.label : hRainDiag.label;
                hObj.rainRiskSummary = hRainRisk.shortSummaryBadge;
                if (hPhase.id === 'VERGLAS' && ![56, 57, 66, 67].includes(hObj.weatherCode)) {
                  hObj.weatherCode = newRain >= 1.5 ? 67 : 66;
                } else if (hPhase.id === 'NEIGE' && hObj.weatherCode < 70) {
                  hObj.weatherCode = hObj.snowfallCm >= 2.0 ? 75 : hObj.snowfallCm >= 0.7 ? 73 : 71;
                } else if (hPhase.id === 'PLUIE_NEIGE' && hObj.weatherCode !== 68 && hObj.weatherCode !== 69) {
                  hObj.weatherCode = newRain >= 1.5 ? 69 : 68;
                } else if (hPhase.id === 'GRESIL' && hObj.weatherCode < 70) {
                  hObj.weatherCode = 77;
                } else if (hPhase.id === 'PLUIE' && (hObj.weatherCode <= 3 || hObj.weatherCode === 45 || hObj.weatherCode === 48)) {
                  hObj.weatherCode = newRain >= 1.5 ? 63 : newRain >= 0.25 ? 61 : 51;
                } else if (newRain < 0.05 && [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 68, 69, 71, 73, 75, 77, 80, 81, 82].includes(hObj.weatherCode)) {
                  hObj.weatherCode = (hObj.cloudCover ?? 50) >= 80 ? 3 : (hObj.cloudCover ?? 50) >= 45 ? 2 : 1;
                }
                hObj.weatherDescription = getWeatherDescription(hObj.weatherCode, hObj.isDay ?? true).label;
              }

              const matchingRollIdx = hourly.findIndex(r => r.time === hObj.time);
              if (matchingRollIdx !== -1) {
                hourly[matchingRollIdx].rainMm = hObj.rainMm;
                hourly[matchingRollIdx].precipitationMm = hObj.precipitationMm;
                hourly[matchingRollIdx].precipVolumeLitersM2 = hObj.precipVolumeLitersM2;
                hourly[matchingRollIdx].snowfallCm = hObj.snowfallCm;
                hourly[matchingRollIdx].precipPhaseId = hObj.precipPhaseId;
                hourly[matchingRollIdx].precipPhaseLabel = hObj.precipPhaseLabel;
                hourly[matchingRollIdx].rainIntensityLabel = hObj.rainIntensityLabel;
                hourly[matchingRollIdx].rainRiskSummary = hObj.rainRiskSummary;
                hourly[matchingRollIdx].weatherCode = hObj.weatherCode;
                hourly[matchingRollIdx].weatherDescription = hObj.weatherDescription;
              }
            }
          }
        }

        // Compute hourly micro-trends for this day using finalized harmonized temperatures
        for (let idx = 0; idx < dayHourlyList.length; idx++) {
          const prev = idx > 0 ? dayHourlyList[idx - 1] : undefined;
          const next = idx < dayHourlyList.length - 1 ? dayHourlyList[idx + 1] : undefined;
          const trend = computeHourlyTrend(dayHourlyList[idx], prev, next);
          dayHourlyList[idx].trendTag = trend.trendTag;
          dayHourlyList[idx].trendText = trend.trendFullText;
          dayHourlyList[idx].trendEmoji = trend.trendEmoji;
        }
      }

      const dayIso0List = dayHourlyList.map(h => h.isotherm0Meters).filter((v): v is number => typeof v === 'number');
      const iso0Min = dayIso0List.length > 0 ? Math.min(...dayIso0List) : isoDiag.isotherm0Meters;
      const iso0Max = dayIso0List.length > 0 ? Math.max(...dayIso0List) : isoDiag.isotherm0Meters;
      const iso0Day = dayIso0List.length > 0 
        ? Math.round(dayIso0List.reduce((a, b) => a + b, 0) / dayIso0List.length)
        : isoDiag.isotherm0Meters;

      const dayLpnList = dayHourlyList.map(h => h.snowRainLimitMeters).filter((v): v is number => typeof v === 'number');
      const snowLimitDay = dayLpnList.length > 0 ? Math.min(...dayLpnList) : isoDiag.snowRainLimitMeters;

      const dayWetBulbList = dayHourlyList.map(h => h.wetBulbZeroMeters).filter((v): v is number => typeof v === 'number');
      const wetBulbDay = dayWetBulbList.length > 0 ? Math.round(dayWetBulbList.reduce((a, b) => a + b, 0) / dayWetBulbList.length) : isoDiag.wetBulbZeroMeters;

      const minTier = getThermalTierForTemp(tMin);
      const maxTier = getThermalTierForTemp(tMax);
      const thermalTierSummary = minTier.tierId === maxTier.tierId
        ? minTier.name
        : `${minTier.iconEmoji} ${minTier.name} (${tMin}°C) → ${maxTier.iconEmoji} ${maxTier.name} (${tMax}°C)`;

      const dayRainRisk = getRainRiskExplanation(probaMax, rainSum, dayHourlyList.filter(h => h.rainMm > 0.1).length);
      const dayCloudCoverMean = dayHourlyList.length > 0 
        ? Math.round(dayHourlyList.reduce((acc, h) => acc + (h.cloudCover || 0), 0) / dayHourlyList.length) 
        : (dailyData.weather_code?.[srcDailyIdx] <= 1 ? 15 : 60);

      // =========================================================================
      // SYNTHÈSE SCIENTIFIQUE DE LA MÉTÉO DOMINANTE DU JOUR (DIURNE & INTENSITÉ)
      // ET STRICTE VÉRIFICATION SCIENTIFIQUE DU SEUIL DE NEIGE (HONNÊTETÉ ABSOLUE)
      // =========================================================================
      const dayHoursDiurnal = dayHourlyList.filter(h => {
        const hourNum = parseInt(h.hourLabel.replace('h', ''), 10);
        return hourNum >= 7 && hourNum <= 21;
      });
      const hoursToAnalyze = dayHoursDiurnal.length >= 8 ? dayHoursDiurnal : dayHourlyList;

      // 1. Analyse thermique scientifique pour la neige au sol
      // Règle physique stricte : pas de neige si T > 2.5°C ou si le bulbe humide Tw > 0.8°C ou si alt << LPN
      const wetHourlyList = dayHourlyList.filter(h => (h.rainMm || 0) > 0.05 || (h.snowfallCm || 0) > 0.02);
      const minTempDuringRain = wetHourlyList.map(h => h.temperature);
      const minRainTemp = minTempDuringRain.length > 0 ? Math.min(...minTempDuringRain) : tMin;
      const hasColdWetHour = wetHourlyList.some(
        h => h.temperature <= 2.2 || (h.snowfallCm || 0) >= 0.05 || [71, 73, 75, 77, 85, 86, 68, 69].includes(h.weatherCode)
      );
      const isScientificallyColdEnoughForSnow = (
        rainSum > 0 &&
        (dayHourlyList.length === 0 || hasColdWetHour) &&
        (
          (tMax <= 2.2 && minRainTemp <= 1.2) ||
          (alt >= (snowLimitDay - 100) && minRainTemp <= 1.8) ||
          (wetBulbDay <= 0.5 && minRainTemp <= 2.0)
        )
      );

      // Si les températures sont trop douces (ex: 4°C, 7°C, 10°C), AUCUN indicateur neige n'est toléré (honnêteté scientifique garantie)
      let totalDaySnowfallCm = 0;
      const snowHours = dayHourlyList.filter(
        h => (h.snowfallCm || 0) >= 0.05 || [71, 73, 75, 77, 85, 86, 68, 69].includes(h.weatherCode)
      );
      if (isScientificallyColdEnoughForSnow) {
        if (dayHourlyList.length > 0) {
          // Strictement la somme réelle des chutes de neige horaires (aucun gonflement sur les heures de bruine/pluie douces)
          totalDaySnowfallCm = Number(dayHourlyList.reduce((acc, h) => acc + (h.snowfallCm || 0), 0).toFixed(1));
        } else {
          if (consensusDay?.consensusSnowCm && consensusDay.consensusSnowCm > 0) {
            totalDaySnowfallCm = consensusDay.consensusSnowCm;
          } else if (rainSum > 0) {
            totalDaySnowfallCm = Number((rainSum * (minRainTemp <= -2 ? 1.3 : 0.9)).toFixed(1));
          }
        }
      }

      // 2. Détermination de la météo la plus présente de la journée (phénomène dominant)
      let dailyWCode = dailyData.weather_code?.[srcDailyIdx] ?? 0;
      const stormHours = dayHourlyList.filter(h => [95, 96, 99].includes(h.weatherCode) || (h.thunderstormProbability || 0) >= 50);
      const rainHours = dayHourlyList.filter(h => h.rainMm >= 0.02 || [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(h.weatherCode));
      const maxHourlyRainMm = dayHourlyList.reduce((max, h) => Math.max(max, h.rainMm || 0), 0);
      const hasMeaningfulSnow =
        totalDaySnowfallCm >= 0.3 &&
        (dayHourlyList.length === 0 || snowHours.length >= 2 || snowHours.length >= Math.ceil(wetHourlyList.length / 2));

      if (stormHours.length > 0 || (dailyWCode >= 95 && dailyWCode <= 99)) {
        // Orages avérés
        dailyWCode = stormHours.some(h => h.weatherCode === 99) || maxHourlyRainMm >= 10 ? 99 : 95;
      } else if (isScientificallyColdEnoughForSnow && hasMeaningfulSnow) {
        // Vraie neige vérifiée par conditions froides
        dailyWCode = totalDaySnowfallCm >= 10 ? 75 : totalDaySnowfallCm >= 3 ? 73 : 71;
      } else if (rainSum >= 0.8 || rainHours.length >= 3) {
        // Précipitations liquides dominantes : échelonnage scientifique selon intensité réelle
        if (maxHourlyRainMm >= 5.0 || rainSum >= 15) {
          dailyWCode = 65; // Pluie forte continue / soutenue
        } else if (maxHourlyRainMm >= 1.8 || rainSum >= 4.0) {
          dailyWCode = 63; // Pluie modérée
        } else if (rainHours.length >= 5 || rainSum >= 1.5) {
          dailyWCode = 61; // Pluie faible régulière
        } else {
          dailyWCode = 80; // Averses passagères avec éclaircies
        }
      } else if (rainSum >= 0.03 || rainHours.length >= 1 || (d <= 1 && probaMax >= 35)) {
        // Faibles ondées ou bruine / crachin
        dailyWCode = 51; // Bruine légère
      } else {
        // Temps sec : sélection selon la couverture nuageuse diurne dominante
        const diurnalClouds = hoursToAnalyze.map(h => h.cloudCover ?? 30);
        const meanDiurnalCloud = diurnalClouds.length > 0 
          ? Math.round(diurnalClouds.reduce((a, b) => a + b, 0) / diurnalClouds.length)
          : dayCloudCoverMean;

        const fogHours = hoursToAnalyze.filter(h => [45, 48].includes(h.weatherCode));
        if (fogHours.length >= 3 && sunshineH < 3) {
          dailyWCode = 45; // Brouillard
        } else if (meanDiurnalCloud >= 85 || sunshineH < 2.0) {
          dailyWCode = 3; // Ciel couvert dense
        } else if (meanDiurnalCloud >= 50 || sunshineH < 6.0) {
          dailyWCode = 2; // Belles éclaircies & passages nuageux
        } else if (meanDiurnalCloud >= 20) {
          dailyWCode = 1; // Ciel principalement ensoleillé / peu nuageux
        } else {
          dailyWCode = 0; // Plein soleil / ciel parfaitement dégagé
        }
      }

      // Si le code initial d'Open-Meteo indiquait de la neige MAIS que les températures sont trop douces (tMean > 2.5°C ou tMax > 3°C),
      // forcer la conversion honnête en pluie liquide
      if ([71, 73, 75, 77, 85, 86, 68, 69].includes(dailyWCode) && !isScientificallyColdEnoughForSnow) {
        dailyWCode = rainSum >= 6 ? 63 : rainSum >= 1.5 ? 61 : 80;
        totalDaySnowfallCm = 0;
      }

      let rainTimingSummary = "Temps sec stable sur l'ensemble de la journée.";
      if (rainSum >= 0.02 || probaMax >= 25) {
        const wetHours = dayHourlyList.filter(h => h.rainMm >= 0.02 || h.precipitationProbability >= 20);
        if (wetHours.length > 0) {
          const firstH = wetHours[0].hourLabel;
          const lastH = wetHours[wetHours.length - 1].hourLabel;
          const peakH = wetHours.reduce((max, h) => (h.rainMm > max.rainMm ? h : max), wetHours[0]);
          if (totalDaySnowfallCm > 0 && isScientificallyColdEnoughForSnow) {
            rainTimingSummary = `Passages neigeux entre ${firstH} et ${lastH} (cumul estimé : ${totalDaySnowfallCm} cm de neige, pic vers ${peakH.hourLabel}).`;
          } else if (peakH.rainMm >= 0.02) {
            rainTimingSummary = `Passages pluvieux ou bruine entre ${firstH} et ${lastH} (pic de ${peakH.rainMm} mm = ${peakH.rainMm} L/m² vers ${peakH.hourLabel}).`;
          } else {
            rainTimingSummary = `Risque de bruine ou d'ondées isolées entre ${firstH} et ${lastH} (proba max ${probaMax}%).`;
          }
        }
      }

      const dayItem: DailyForecast = {
        date: dayDateStr,
        dayLabel,
        fullDateFormatted,
        tempMin: tMin,
        tempMax: tMax,
        tempMean: tMean,
        weatherCode: dailyWCode,
        weatherDescription: getWeatherDescription(dailyWCode).label,
        snowfallCm: totalDaySnowfallCm,
        precipitationProbability: probaMax,
        rainMm: rainSum,
        precipitationSumMm: rainSum,
        precipitationHours: dayHourlyList.filter(h => h.rainMm >= 0.02 || h.precipitationProbability >= 25).length,
        rainTimingSummary,
        rainRiskShortBadge: dayRainRisk.shortSummaryBadge,
        rainRiskExplanation: dayRainRisk.combinedExplanation,
        cloudCoverMean: dayCloudCoverMean,
        uvIndexMax: uvMax,
        windSpeedMax: windMax,
        windGustMax,
        dominantWindDir: dominantDir,
        sunshineHours: sunshineH,
        et0Mm: et0Day,
        isotherm0Altitude: iso0Day,
        isotherm0MinMeters: iso0Min,
        isotherm0MaxMeters: iso0Max,
        snowRainLimitAltitude: snowLimitDay,
        wetBulbZeroAltitude: wetBulbDay,
        thermalTierSummary,
        hourlyList: dayHourlyList,
        consensusConfidencePct: consensusDay?.consensusConfidencePct,
        confidenceLabelPlain: consensusDay?.confidenceLabelPlain,
        tempMaxSpreadC: consensusDay?.maxSpreadC,
        tempMinSpreadC: consensusDay?.minSpreadC,
        weightedStdTMax: consensusDay?.weightedStdTMax,
        weightedStdTMin: consensusDay?.weightedStdTMin,
        ensembleP10TMax: consensusDay?.ensembleP10TMax,
        ensembleP90TMax: consensusDay?.ensembleP90TMax,
        rainP10Mm: consensusDay?.rainP10Mm,
        rainP50Mm: consensusDay?.rainP50Mm,
        rainP90Mm: consensusDay?.rainP90Mm,
        modelsWetCount: consensusDay?.modelsWetCount,
        modelsWithRainTotal: consensusDay?.modelsWithRainTotal,
        activeModelsCount: consensusDay?.activeDeterministicCount,
        totalScenariosCount: consensusDay?.totalScenariosCount,
        runToRunSwingC: consensusDay?.runToRunSwingC,
        warmestModelName: consensusDay?.warmestModelName,
        coldestModelName: consensusDay?.coldestModelName,
      };

      const dayVigilances = computeDayVigilanceAlerts(dayItem, dayHourlyList, station);
      const dominantVigilance = getDominantVigilance(dayVigilances);
      dayItem.vigilanceAlerts = dayVigilances;
      dayItem.dominantVigilanceLevel = dominantVigilance.level;
      dayItem.dominantVigilanceEmoji = dominantVigilance.emoji;
      dayItem.dominantVigilanceLabel = dominantVigilance.label;
      dayItem.vigilanceSlotSummary = dominantVigilance.slotSummary;

      daily.push(dayItem);
    }

    // Recompute continuous rolling hourly micro-trends, thunderstorm analysis, and today's DJU/frost metrics after full harmonization
    for (let idx = 0; idx < hourly.length; idx++) {
      const prev = idx > 0 ? hourly[idx - 1] : (pastHourly.length > 0 ? {
        ...hourly[idx],
        temperature: pastHourly[pastHourly.length - 1].temperature,
        windSpeed: pastHourly[pastHourly.length - 1].windSpeed,
        rainMm: pastHourly[pastHourly.length - 1].rainMm,
      } : undefined);
      const next = idx < hourly.length - 1 ? hourly[idx + 1] : undefined;
      const trend = computeHourlyTrend(hourly[idx], prev, next);
      hourly[idx].trendTag = trend.trendTag;
      hourly[idx].trendText = trend.trendFullText;
      hourly[idx].trendEmoji = trend.trendEmoji;
    }
    current.thunderstormAnalysis = calculateThunderstormAnalysis(station, current, hourly);
    if (daily[0]) {
      current.tempMin = daily[0].tempMin;
      current.tempMax = daily[0].tempMax;
      const syncedMeanToday = (daily[0].tempMin + daily[0].tempMax) / 2;
      current.djuHeating = Number(Math.max(0, 18 - syncedMeanToday).toFixed(1));
      current.djuCooling = Number(Math.max(0, syncedMeanToday - 24).toFixed(1));
      if (current.altitudeMetrics) {
        current.altitudeMetrics.djuHeat = current.djuHeating;
        current.altitudeMetrics.djuCool = current.djuCooling;
        if (daily[0].tempMin <= -5 || current.temperature <= -5) {
          current.altitudeMetrics.frostRiskLevel = 'CRITIQUE';
        } else if (daily[0].tempMin <= 0 || current.temperature <= 0) {
          current.altitudeMetrics.frostRiskLevel = 'ÉLEVÉ';
        } else if (daily[0].tempMin <= 3) {
          current.altitudeMetrics.frostRiskLevel = 'MODÉRÉ';
        } else if (daily[0].tempMin <= 6) {
          current.altitudeMetrics.frostRiskLevel = 'FAIBLE';
        } else {
          current.altitudeMetrics.frostRiskLevel = 'AUCUN';
        }
      }
    }

    // Calculate Climate Anomalies against 1991-2020 normals adapted to location & altitude
    const currentHour = nowTime.getHours();
    const slot3hNormal = getThreeHourSlotNormal(station.id, station.latitude, station.altitude, currentMonthIndex, currentHour, station.name, station.country, station.longitude);
    const monthNormal = normals.monthly[currentMonthIndex];
    
    // Anomaly compared to the 3-hour time slot normal (for short-term high precision)
    const slotTempAnomaly = Number((current.temperature - slot3hNormal.slotNormalTemp).toFixed(1));
    // Anomaly compared to the 24h monthly mean (for long-term balance)
    const tempAnomaly = Math.round((current.temperature - monthNormal.tMean) * 10) / 10;
    const isWarmAnomaly = slotTempAnomaly >= 0;
    const normalPrecipMonth = monthNormal.precipitationMm;
    const estRainSoFar = Math.min(normalPrecipMonth * 0.9, Math.max(2, (current.precipitation * 3) + 14));
    const precipAnomalyPct = Math.round(((estRainSoFar - (normalPrecipMonth / 2)) / (normalPrecipMonth / 2)) * 100);

    const heatwaveAlert = current.tempMax >= normals.heatwaveThresholdMax || current.temperature >= normals.heatwaveThresholdMax;
    const frostAlert = current.temperature <= 0 || current.tempMin <= 0;
    const tropicalNightAlert = current.tempMin >= normals.heatwaveThresholdMin;

    let severity: 'NORMAL' | 'MODERATE' | 'SEVERE' | 'CRITICAL' = 'NORMAL';
    let statusLabel = "Dans les moyennes de saison";
    let summaryText = `La température de ${current.temperature}°C est conforme à la normale 1991-2020 pour le créneau ${slot3hNormal.slotLabel} (${slot3hNormal.slotNormalTemp}°C).`;

    if (Math.abs(slotTempAnomaly) >= 4.0 || heatwaveAlert) {
      severity = 'CRITICAL';
      statusLabel = isWarmAnomaly ? "Anomalie thermique critique (Chaleur extrême)" : "Anomalie thermique critique (Grand froid)";
      summaryText = isWarmAnomaly 
        ? `Écart exceptionnel de +${slotTempAnomaly}°C au-dessus de la normale du créneau ${slot3hNormal.slotLabel} (${slot3hNormal.slotNormalTemp}°C).`
        : `Écart exceptionnel de ${slotTempAnomaly}°C en dessous de la normale du créneau ${slot3hNormal.slotLabel} (${slot3hNormal.slotNormalTemp}°C).`;
    } else if (Math.abs(slotTempAnomaly) >= 2.0) {
      severity = 'SEVERE';
      statusLabel = isWarmAnomaly ? "Anomalie thermique marquée (Chaleur)" : "Anomalie thermique marquée (Froid)";
      summaryText = isWarmAnomaly
        ? `Température supérieure de +${slotTempAnomaly}°C au créneau horaire de référence (${slot3hNormal.slotNormalTemp}°C).`
        : `Température inférieure de ${slotTempAnomaly}°C au créneau horaire de référence (${slot3hNormal.slotNormalTemp}°C).`;
    } else if (Math.abs(slotTempAnomaly) >= 0.8) {
      severity = 'MODERATE';
      statusLabel = isWarmAnomaly ? "Léger excédent de température" : "Léger déficit de température";
      summaryText = `Léger écart de ${slotTempAnomaly > 0 ? '+' : ''}${slotTempAnomaly}°C par rapport à la normale du créneau ${slot3hNormal.slotLabel} (${slot3hNormal.slotNormalTemp}°C).`;
    }

    const anomaly: ClimateAnomaly = {
      currentTemp: current.temperature,
      normalTemp: slot3hNormal.slotNormalTemp,
      tempAnomaly: slotTempAnomaly,
      isWarmAnomaly,
      normalPrecip: normalPrecipMonth,
      monthRainSoFar: estRainSoFar,
      precipAnomalyPercentage: precipAnomalyPct,
      precipDiffMm: Math.round((estRainSoFar - normalPrecipMonth) * 10) / 10,
      heatwaveAlert,
      frostAlert,
      tropicalNightAlert,
      severity,
      statusLabel,
      summaryText
    };

    const result = { current, hourly, daily, anomaly };
    setCachedData(cacheKey, result, station.id);
    try {
      localStorage.setItem(`instant_meteo_last_station_${station.id}`, JSON.stringify({
        data: result,
        savedAt: Date.now(),
        savedAtFormatted: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      }));
    } catch (_) {}
    saveWeatherToIndexedDB(cacheKey, station, result).catch(() => {});
    return { ...result, isFromCache: false };
  } catch {
    // 1. Recherche prioritaire dans le stockage local spécifique à cette station
    try {
      const localStationCache = localStorage.getItem(`instant_meteo_last_station_${station.id}`);
      if (localStationCache) {
        const parsed = JSON.parse(localStationCache);
        if (parsed && parsed.data) {
          return {
            ...parsed.data,
            isFromCache: true,
            cachedAt: parsed.savedAtFormatted || new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
          };
        }
      }
    } catch (_) {}

    // 2. Recherche spécifique dans IndexedDB pour cette station uniquement (pas de pollution par d'autres villes)
    const idbEntry = await getWeatherFromIndexedDB(cacheKey, station.id).catch(() => null);
    if (idbEntry && idbEntry.data) {
      return {
        ...idbEntry.data,
        isFromCache: true,
        cachedAt: idbEntry.savedAtFormatted || new Date(idbEntry.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      };
    }

    const offlineEntry = getOfflineCachedData<{
      current: CurrentWeather;
      hourly: HourlyForecast[];
      daily: DailyForecast[];
      anomaly: ClimateAnomaly;
    }>(cacheKey, station.id);
    if (offlineEntry) {
      const cachedAt = new Date(offlineEntry.timestamp).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return { ...offlineEntry.data, isFromCache: true, cachedAt };
    }

    // 3. Fallback réaliste calculé d'après les normales climatiques 1991-2020 du mois et de l'heure actuelle
    const fallback = getFallbackWeatherData(station);
    return {
      ...fallback,
      isFromCache: true,
      cachedAt: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    };
  }
  })();

  inFlightWeatherRequests.set(cacheKey, runFetchPromise);
  try {
    return await runFetchPromise;
  } finally {
    inFlightWeatherRequests.delete(cacheKey);
  }
}

export function getFallbackWeatherData(station: LocationPoint): {
  current: CurrentWeather;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
  anomaly: ClimateAnomaly;
} {
  const alt = station.altitude ?? 0;
  const normals = getNormalsForStation(station.id, station.latitude, station.altitude, station.name, station.country, station.longitude);
  const currentMonthIndex = new Date().getMonth();
  const currentHour = new Date().getHours();
  const monthNormal = normals.monthly[currentMonthIndex];
  const slotNormal = getThreeHourSlotNormal(station.id, station.latitude, station.altitude, currentMonthIndex, currentHour, station.name, station.country, station.longitude);
  
  // Température de base fidèle calculée à partir de la normale climatique du créneau de 3h actuel et de l'altitude réelle
  const tempBase = Number(slotNormal.slotNormalTemp.toFixed(1));
  const delta = 0.0;

  const isotherm = calculatePhysicalIsotherm0({ stationAltitude: alt, temperature: tempBase });

  const fallbackPastHourly: PastHourObservation[] = Array.from({ length: 24 }).map((_, i) => {
    const hoursAgo = 24 - i;
    const h = (currentHour - hoursAgo + 24) % 24;
    const sNorm = getThreeHourSlotNormal(station.id, station.latitude, station.altitude, currentMonthIndex, h, station.name, station.country, station.longitude);
    const temp = Math.round((tempBase - 2 + Math.sin(h / 3.5) * 3) * 10) / 10;
    return {
      timestamp: new Date(Date.now() - hoursAgo * 3600000).toISOString(),
      hourLabel: `${h.toString().padStart(2, '0')}h`,
      hoursAgo,
      temperature: temp,
      apparentTemperature: temp - 0.5,
      rainMm: 0,
      humidity: 60,
      dewPoint: temp - 6,
      windSpeed: 14,
      windGust: 22,
      pressureHpa: Math.round(1013 - (alt * 0.12)),
      weatherCode: 1,
      weatherDescription: "Ensoleillé",
      isDay: h >= 7 && h <= 20,
      normal3hSlotTemp: sNorm.slotNormalTemp,
      tempAnomalyVsSlot: Number((temp - sNorm.slotNormalTemp).toFixed(1))
    };
  });

  const fallbackPrecipDiag: DailyPrecipitationDiagnostic = {
    rainFallenSoFarTodayMm: 0,
    rainExpectedRestOfDayMm: 0,
    totalExpected24hMm: 0,
    normalDailyPrecipMm: Number((monthNormal.precipitationMm / 30).toFixed(1)),
    dailyAnomalyMm: Number((-monthNormal.precipitationMm / 30).toFixed(1)),
    dailyAnomalyPercent: -100,
    isRainDay: false,
    precipitationType: "Temps sec stable",
    rainTiming: {
      hasPrecipitation: false,
      startTimeFormatted: null,
      peakHourFormatted: null,
      peakIntensityMmH: 0,
      endTimeFormatted: null,
      durationHours: 0
    },
    waterBalance: {
      evapotranspirationEt0Mm: 3.8,
      netWaterBalanceMm: -3.8,
      soilMoistureStatus: "Déficit hydrique modéré",
      agriculturalWaterAdvice: "Temps sec. Évapotranspiration normale de saison."
    },
    hourlyBreakdown: Array.from({ length: 24 }).map((_, h) => ({
      hour: h,
      hourLabel: `${h.toString().padStart(2, '0')}h`,
      rainMm: 0,
      intensityCategory: 'SEC',
      intensityLabel: 'Sec',
      isPast: h < currentHour,
      isCurrent: h === currentHour,
      isFuture: h > currentHour,
      probabilityPercent: 5
    })),
    threeHourSlots: [
      { timeSlot: "00h - 03h", probabilityPct: 5, accumulatedMm: 0, riskDescription: "Temps sec" },
      { timeSlot: "03h - 06h", probabilityPct: 5, accumulatedMm: 0, riskDescription: "Temps sec" },
      { timeSlot: "06h - 09h", probabilityPct: 5, accumulatedMm: 0, riskDescription: "Temps sec" },
      { timeSlot: "09h - 12h", probabilityPct: 5, accumulatedMm: 0, riskDescription: "Temps sec" },
      { timeSlot: "12h - 15h", probabilityPct: 5, accumulatedMm: 0, riskDescription: "Temps sec" },
      { timeSlot: "15h - 18h", probabilityPct: 5, accumulatedMm: 0, riskDescription: "Temps sec" },
      { timeSlot: "18h - 21h", probabilityPct: 5, accumulatedMm: 0, riskDescription: "Temps sec" },
      { timeSlot: "21h - 00h", probabilityPct: 5, accumulatedMm: 0, riskDescription: "Temps sec" }
    ]
  };

  const fallbackEph = calculateSolarEphemeris(station.latitude, station.longitude, new Date());
  const fallbackIsDay = fallbackEph.isSunAboveHorizon ?? true;

  const fallbackCurrent: CurrentWeather = {
    temperature: tempBase,
    feelsLike: calculateReliableFeelsLike(tempBase, 55, 16, 0),
    tempMin: tempBase - 4.5,
    tempMax: tempBase + 5.5,
    humidity: 55,
    windSpeed: 16,
    windGust: 28,
    windDirection: 230,
    pressure: Math.round(1013 - (alt * 0.12)),
    pressureMsl: 1018,
    uvIndex: fallbackIsDay ? Number((5.0 * (1 + (alt / 1000) * 0.1)).toFixed(1)) : 0,
    precipitation: 0,
    weatherCode: 1,
    weatherDescription: getWeatherDescription(1, fallbackIsDay).label,
    airQualityAqi: 22,
    airQualityLabel: "Très Bonne",
    airQualityDetails: {
      aqi: 22,
      label: "Très Bonne",
      color: "text-emerald-400",
      advice: "Air très pur.",
      pm25: 6.5,
      pm10: 12.0,
      no2: 8.5,
      o3: 42.0,
      so2: 1.5,
      uvIndex: fallbackIsDay ? 5.5 : 0
    },
    altitudeMetrics: {
      altitudeMeters: alt,
      bioclimaticStage: getBioclimaticStage(alt),
      isotherm0Altitude: isotherm,
      snowRainLimitAltitude: Math.max(0, isotherm - 300),
      wetBulbZeroAltitudeMeters: isotherm,
      thermalInversionStrength: 'Nulle',
      slopeWarmingBonusC: 0,
      lapseRate: -0.65,
      qfePressure: Math.round(1013 - (alt * 0.12)),
      qnhPressure: 1018,
      uvElevationFactor: 1 + (alt / 1000) * 0.1,
      uvSnowReflectanceIndex: 1.0,
      frostRiskLevel: tempBase <= 2 ? 'MODÉRÉ' : 'AUCUN',
      dewPoint: tempBase - 7,
      evapotranspirationEt0: 3.8,
      djuHeat: Math.max(0, 18 - tempBase),
      djuCool: 0
    },
    synopticConditions: calculateSynopticConditions(tempBase, 55, 16, Math.round(1013 - (alt * 0.12)), alt, 1, fallbackIsDay),
    radarProximity: calculateRadarProximity(station, 0, 1, 16, 230),
    solarEphemeris: fallbackEph,
    moonPhase: calculateMoonPhase(new Date(), station.latitude, station.longitude),
    barometricTrend: calculateBarometricTrend(Math.round(1013 - (alt * 0.12)), 1018),
    pastHourly: fallbackPastHourly,
    dailyPrecipitationDiagnostic: fallbackPrecipDiag,
    timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    isDay: fallbackIsDay
  };
  fallbackCurrent.outdoorIndices = calculateOutdoorIndices(fallbackCurrent, station);

  const fallbackHourly: HourlyForecast[] = Array.from({ length: 168 }).map((_, i) => {
    const timeDate = new Date(Date.now() + i * 3600000);
    const h = timeDate.getHours();
    const dayIdx = Math.floor(i / 24);
    const rawSineT = Math.round((tempBase - 2 + Math.sin(h / 3.5) * 4) * 10) / 10;
    const temp = i === 0 ? tempBase : rawSineT;
    const tier = getThermalTierForTemp(temp);
    const rainDiag = getRainIntensityDiagnostic(0, 5);
    const iso0 = calculatePhysicalIsotherm0({ stationAltitude: alt, temperature: temp });
    const isoDelta = Math.round(iso0 - alt);
    const wetBulb = Math.round((temp - 2.5) * 10) / 10;

    return {
      time: timeDate.toISOString(),
      hourLabel: `${h.toString().padStart(2, '0')}h`,
      dayIndex: dayIdx,
      dayDate: timeDate.toISOString().split('T')[0],
      dayLabel: dayIdx === 0 ? "Aujourd'hui" : dayIdx === 1 ? "Demain" : `J+${dayIdx}`,
      temperature: temp,
      feelsLike: i === 0 ? fallbackCurrent.feelsLike : calculateReliableFeelsLike(temp, 60, 14, 0),
      apparentTemperature: i === 0 ? fallbackCurrent.feelsLike : calculateReliableFeelsLike(temp, 60, 14, 0),
      weatherCode: 1,
      weatherDescription: "Ensoleillé avec passages nuageux",
      precipitationProbability: 10,
      rainMm: 0,
      precipitationMm: 0,
      precipVolumeLitersM2: 0,
      rainIntensityLabel: rainDiag.label,
      rainDurationMinutes: 0,
      windSpeed: 14,
      windGust: 22,
      windDirectionDeg: 230,
      windDirectionCompass: "SO",
      dewPoint: temp - 6,
      wetBulbTemperature: wetBulb,
      humidity: 60,
      pressureHpa: Math.round(1013 - (alt * 0.12)),
      pressureMsl: 1018,
      uvIndex: 4.5,
      cloudCover: 30,
      cloudCoverLow: 15,
      cloudCoverMid: 15,
      cloudCoverHigh: 10,
      solarRadiationDirectWm2: h >= 7 && h <= 19 ? 450 : 0,
      solarRadiationDiffuseWm2: h >= 7 && h <= 19 ? 120 : 0,
      isotherm0Meters: iso0,
      snowRainLimitMeters: Math.max(0, iso0 - 300),
      isothermStationDelta: isoDelta,
      isothermStatusLabel: `+${isoDelta} m au-dessus de la station`,
      convectiveCape: 50,
      liftedIndex: 3.5,
      convectiveCin: 10,
      thunderstormProbability: 5,
      thermalTierLabel: `${tier.iconEmoji} ${tier.name}`,
      thermalTierColor: tier.colorHex,
      thermalTierId: tier.tierId,
      isDay: h >= 7 && h <= 21
    };
  });

  fallbackCurrent.thunderstormAnalysis = calculateThunderstormAnalysis(station, fallbackCurrent, fallbackHourly);

  const fallbackDaily = Array.from({ length: 7 }).map((_, d) => {
    const dDate = new Date(Date.now() + d * 86400000);
    const dayHours = fallbackHourly.filter(h => h.dayIndex === d);
    const seriesTemps = dayHours.length > 0 ? dayHours.map(h => h.temperature) : [tempBase - 4, tempBase + 5];
    const tMin = Number(Math.min(...seriesTemps, ...(d === 0 ? [tempBase] : [])).toFixed(1));
    const tMax = Number(Math.max(...seriesTemps, ...(d === 0 ? [tempBase] : [])).toFixed(1));
    const minTier = getThermalTierForTemp(tMin);
    const maxTier = getThermalTierForTemp(tMax);

    const fItem: DailyForecast = {
      date: dDate.toISOString(),
      dayLabel: d === 0 ? "Aujourd'hui" : d === 1 ? "Demain" : `J+${d}`,
      fullDateFormatted: dDate.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      tempMin: tMin,
      tempMax: tMax,
      tempMean: Math.round(((tMin + tMax) / 2) * 10) / 10,
      weatherCode: d % 2 === 0 ? 0 : 2,
      weatherDescription: d % 2 === 0 ? "Ensoleillé" : "Partiellement nuageux",
      precipitationProbability: 15,
      rainMm: 0,
      precipitationSumMm: 0,
      precipitationHours: 0,
      rainTimingSummary: "Temps sec stable sans pluie attendue.",
      uvIndexMax: 5.5,
      windSpeedMax: 20,
      windGustMax: 28,
      dominantWindDir: "SO",
      sunshineHours: 8.5,
      et0Mm: 3.8,
      isotherm0Altitude: isotherm,
      thermalTierSummary: `${minTier.iconEmoji} ${minTier.name} → ${maxTier.iconEmoji} ${maxTier.name}`,
      hourlyList: dayHours.length > 0 ? dayHours : fallbackHourly.slice(0, 24)
    };

    const vig = computeDayVigilanceAlerts(fItem, dayHours, station);
    const dom = getDominantVigilance(vig);
    fItem.vigilanceAlerts = vig;
    fItem.dominantVigilanceLevel = dom.level;
    fItem.dominantVigilanceEmoji = dom.emoji;
    fItem.dominantVigilanceLabel = dom.label;
    fItem.vigilanceSlotSummary = dom.slotSummary;

    return fItem;
  });

  if (fallbackDaily[0]) {
    fallbackCurrent.tempMin = fallbackDaily[0].tempMin;
    fallbackCurrent.tempMax = fallbackDaily[0].tempMax;
  }

  return {
    current: fallbackCurrent,
    hourly: fallbackHourly,
    daily: fallbackDaily,
    anomaly: {
      currentTemp: tempBase,
      normalTemp: slotNormal.slotNormalTemp,
      tempAnomaly: delta,
      isWarmAnomaly: delta >= 0,
      normalPrecip: monthNormal.precipitationMm,
      monthRainSoFar: 30,
      precipAnomalyPercentage: -10,
      precipDiffMm: -5,
      heatwaveAlert: false,
      frostAlert: false,
      tropicalNightAlert: false,
      severity: Math.abs(delta) > 2 ? 'SEVERE' : 'MODERATE',
      statusLabel: delta > 0 ? "Excédent thermique modéré" : "Déficit thermique modéré",
      summaryText: `Température de ${tempBase}°C présentant un écart de ${delta > 0 ? '+' : ''}${delta}°C avec la normale du créneau (${slotNormal.slotNormalTemp}°C).`
    }
  };
}
