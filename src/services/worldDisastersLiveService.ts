import { LocationPoint } from '../types/weather';
import { getAllNasaFirmsHotspots, calculateFirmsDistanceKm } from './nasaFirmsService';

export type DataProvenanceType = 'Officiel' | 'Calculé' | 'Estimé';

export function formatFreshnessLabel(updatedAt?: string | Date | number): string {
  if (!updatedAt) return 'À l’instant';
  const ts = updatedAt instanceof Date ? updatedAt.getTime() : typeof updatedAt === 'number' ? updatedAt : Date.parse(updatedAt);
  if (!Number.isFinite(ts)) return String(updatedAt);
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'À l’instant';
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `Il y a ${diffH} h`;
  const diffD = Math.round(diffH / 24);
  return `Il y a ${diffD} j`;
}

export type DisasterCategory =
  | 'all'
  | 'recent_24h'
  | 'earthquake'
  | 'volcano'
  | 'tsunami'
  | 'cyclone'
  | 'fire'
  | 'flood'
  | 'landslide'
  | 'hail'
  | 'tornado'
  | 'pollution_smoke'
  | 'heat'
  | 'cold_snow'
  | 'other';

export interface CycloneTrackPoint {
  lat: number;
  lon: number;
  date: string;
}

export interface CycloneForecastConePoint {
  lat: number;
  lon: number;
  hours: number;
  radiusKm: number;
}

export interface DisasterTimelineItem {
  time: string;
  label: string;
}

export interface VerifiedDisasterEvent {
  id: string;
  type:
    | 'earthquake'
    | 'volcano'
    | 'tsunami'
    | 'cyclone'
    | 'fire'
    | 'flood'
    | 'landslide'
    | 'hail'
    | 'tornado'
    | 'pollution_smoke'
    | 'heat'
    | 'cold_snow'
    | 'ice'
    | 'other';
  title: string;
  region: string;
  country?: string;
  lat: number;
  lon: number;
  severity: 'Critique' | 'Extrême' | 'Majeur' | 'Élevé';
  badgeColor: string;
  metric: string;
  desc: string;
  updated: string;
  updatedAtIso?: string;
  timestampUtc: string;
  verifiedWithin24h: boolean;
  categoryLabel: string;
  source: string;
  provenance: DataProvenanceType;
  officialMeteoCentres: string[];
  verifiedMedia: string[];
  dataVerification: string;
  sourceUrl: string;
  exposedPopulationEstimate?: string;
  safetyInstructions?: string[];
  timeline?: DisasterTimelineItem[];
  cycloneTrack?: {
    points: CycloneTrackPoint[];
    forecastCone?: CycloneForecastConePoint[];
  };
  distanceFromStationKm?: number;
}

export interface SourceHealthStatus {
  ok: boolean;
  count: number;
  updatedAt: string;
  label: string;
}

export interface AnnualDisasterStatCategory {
  category: string;
  label: string;
  count12m: number;
  avgAnnual: number;
}

export interface LiveDisastersPayload {
  events: VerifiedDisasterEvent[];
  historicalRecords: VerifiedDisasterEvent[];
  isLiveApiConnected: boolean;
  isOfflineFallback: boolean;
  liveCount: number;
  lastFetchTime: Date;
  sourcesStatus: Record<string, SourceHealthStatus>;
  annualStats: {
    source: string;
    provenance: DataProvenanceType;
    totalEvents12m: number;
    byCategory: AnnualDisasterStatCategory[];
  };
}

export interface NearbyHazardAlert {
  id: string;
  eventId: string;
  category: VerifiedDisasterEvent['type'];
  severity: VerifiedDisasterEvent['severity'];
  headline: string;
  detail: string;
  distanceKm: number;
  source: string;
  provenance: DataProvenanceType;
}

export interface CommunityDisasterReport {
  id: string;
  category: 'weather' | 'flood' | 'fire' | 'earthquake' | 'hail' | 'tornado' | 'avalanche' | 'landslide' | 'ice';
  moderationStatus: 'approved' | 'pending' | 'rejected';
  city: string;
  department?: string;
  latitude: number;
  longitude: number;
  weatherCode: string;
  weatherLabel: string;
  temperature: number;
  intensity: string;
  comment: string;
  reporterPseudo: string;
  timestamp: string;
  confirmations: number;
}

const OFFLINE_CACHE_KEY = 'instant_meteo_disasters_offline_v1';

const CATEGORY_META: Record<
  string,
  { label: string; color: string; type: VerifiedDisasterEvent['type'] }
> = {
  earthquake: { label: 'Séisme (USGS / EMSC)', color: 'amber', type: 'earthquake' },
  volcano: { label: 'Volcan Actif (NASA / GDACS)', color: 'rose', type: 'volcano' },
  tsunami: { label: 'Séisme & Veille Tsunami', color: 'cyan', type: 'tsunami' },
  cyclone: { label: 'Cyclone / Ouragan / Typhon', color: 'rose', type: 'cyclone' },
  fire: { label: 'Feu Actif Satellite', color: 'orange', type: 'fire' },
  flood: { label: 'Crue & Inondation', color: 'blue', type: 'flood' },
  landslide: { label: 'Glissement de terrain', color: 'amber', type: 'landslide' },
  hail: { label: 'Orage de Grêle Sévère', color: 'indigo', type: 'hail' },
  tornado: { label: 'Tornade / Convection Europe (ESWD)', color: 'purple', type: 'tornado' },
  pollution_smoke: { label: 'Pollution & Panaches de Fumée', color: 'slate', type: 'pollution_smoke' },
  heat: { label: 'Chaleur Extrême & Sécheresse', color: 'amber', type: 'heat' },
  drought: { label: 'Sécheresse & Stress Hydrique', color: 'amber', type: 'heat' },
  cold_snow: { label: 'Froid Polaire & Glaces', color: 'cyan', type: 'cold_snow' },
  ice: { label: 'Glaces & Banquise', color: 'cyan', type: 'ice' },
  other: { label: 'Autre Phénomène Surveillé', color: 'slate', type: 'other' },
};

function safeIsoDate(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  if (typeof value === 'string' && !value.trim()) return undefined;
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return undefined;
  return new Date(ms).toISOString();
}

function parseValidCoords(rawLat: unknown, rawLon: unknown): { lat: number; lon: number } | null {
  if (rawLat === null || rawLat === undefined || rawLat === '') return null;
  if (rawLon === null || rawLon === undefined || rawLon === '') return null;
  const lat = Number(rawLat);
  const lon = Number(rawLon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  return calculateFirmsDistanceKm(lat1, lon1, lat2, lon2);
}

/**
 * Évalue les alertes actives autour de la station sélectionnée
 * (ex: séisme M5+ < 300 km, feu actif < 25 km, crue < 60 km, cyclone < 500 km).
 */
export function evaluateNearbyAlerts(
  station: LocationPoint,
  events: VerifiedDisasterEvent[]
): NearbyHazardAlert[] {
  const alerts: NearbyHazardAlert[] = [];
  for (const ev of events) {
    if (!ev.verifiedWithin24h || !Number.isFinite(ev.lat) || !Number.isFinite(ev.lon)) continue;
    const dist = haversineDistanceKm(station.latitude, station.longitude, ev.lat, ev.lon);

    if (ev.type === 'earthquake' || ev.type === 'tsunami') {
      const magMatch = ev.metric.match(/Mw\s*([\d.]+)/i);
      const mag = magMatch ? parseFloat(magMatch[1]) : 4.5;
      if ((mag >= 5.0 && dist <= 300) || (mag >= 2.5 && dist <= 120)) {
        alerts.push({
          id: `near-${ev.id}`,
          eventId: ev.id,
          category: ev.type,
          severity: ev.severity,
          headline: `Séisme Mw ${mag.toFixed(1)} détecté à ${Math.round(dist)} km de ${station.name}`,
          detail: ev.metric,
          distanceKm: dist,
          source: ev.source,
          provenance: ev.provenance,
        });
      }
    } else if (ev.type === 'fire' && dist <= 40) {
      alerts.push({
        id: `near-${ev.id}`,
        eventId: ev.id,
        category: 'fire',
        severity: ev.severity,
        headline: `Foyer de feu actif à ${Math.round(dist)} km de ${station.name}`,
        detail: ev.title,
        distanceKm: dist,
        source: ev.source,
        provenance: ev.provenance,
      });
    } else if (ev.type === 'flood' && dist <= 75) {
      alerts.push({
        id: `near-${ev.id}`,
        eventId: ev.id,
        category: 'flood',
        severity: ev.severity,
        headline: `Crue / Vigilance hydrologique à ${Math.round(dist)} km de ${station.name}`,
        detail: ev.title,
        distanceKm: dist,
        source: ev.source,
        provenance: ev.provenance,
      });
    } else if (ev.type === 'cyclone' && dist <= 500) {
      alerts.push({
        id: `near-${ev.id}`,
        eventId: ev.id,
        category: 'cyclone',
        severity: ev.severity,
        headline: `Système cyclonique à ${Math.round(dist)} km de ${station.name}`,
        detail: ev.metric,
        distanceKm: dist,
        source: ev.source,
        provenance: ev.provenance,
      });
    } else if ((ev.type === 'tornado' || ev.type === 'hail' || ev.type === 'landslide' || ev.type === 'pollution_smoke') && dist <= 120) {
      alerts.push({
        id: `near-${ev.id}`,
        eventId: ev.id,
        category: ev.type,
        severity: ev.severity,
        headline: `${ev.categoryLabel} à ${Math.round(dist)} km de ${station.name}`,
        detail: ev.title,
        distanceKm: dist,
        source: ev.source,
        provenance: ev.provenance,
      });
    }
  }
  return alerts.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 6);
}

/**
 * Catalogue des records et catastrophes majeures homologués OMM / USGS (archives de référence)
 */
export const CERTIFIED_HISTORICAL_DISASTERS: VerifiedDisasterEvent[] = [
  {
    id: 'hist-cold-vostok',
    type: 'cold_snow',
    title: 'Record Mondial Absolu de Froid Terrestre : -89,2 °C',
    region: 'Base Vostok, Plateau Antarctique (Altitude 3 488 m)',
    lat: -78.46,
    lon: 106.83,
    severity: 'Extrême',
    badgeColor: 'cyan',
    metric: '-89,2 °C mesuré sous abri standard OMM • 21 juillet 1983',
    desc: 'Plus basse température naturelle enregistrée à la surface terrestre sous abri météorologique normalisé pendant la nuit polaire australe.',
    updated: '21 juillet 1983 (Homologation OMM)',
    timestampUtc: 'Archive OMM',
    verifiedWithin24h: false,
    categoryLabel: 'Record Mondial Froid',
    source: 'OMM / WMO & AARI',
    provenance: 'Officiel',
    officialMeteoCentres: ['Organisation Météorologique Mondiale (OMM / WMO)', 'AARI'],
    verifiedMedia: ['WMO Archive of Weather & Climate Extremes'],
    dataVerification: 'Station Synoptique OMM 89606',
    sourceUrl: 'https://wmo.int/',
  },
  {
    id: 'hist-heat-death-valley',
    type: 'heat',
    title: 'Record Mondial Officiel de Chaleur : +56,7 °C',
    region: 'Furnace Creek, Vallée de la Mort (Californie, États-Unis)',
    lat: 36.46,
    lon: -116.87,
    severity: 'Extrême',
    badgeColor: 'amber',
    metric: '+56,7 °C (134 °F) sous abri • 10 juillet 1913 (+54,4 °C USCRN 2020/2021)',
    desc: 'Température maximale sous abri normalisé reconnue par l’OMM.',
    updated: '10 juillet 1913 / Août 2020 (Homologué OMM/NOAA)',
    timestampUtc: 'Archive OMM',
    verifiedWithin24h: false,
    categoryLabel: 'Record Chaleur Monde',
    source: 'NOAA / OMM Archive',
    provenance: 'Officiel',
    officialMeteoCentres: ['NOAA / NWS', 'OMM / WMO Archive'],
    verifiedMedia: ['NOAA Climate.gov', 'WMO World Weather Records'],
    dataVerification: 'Station de référence USCRN',
    sourceUrl: 'https://www.weather.gov/',
  },
  {
    id: 'hist-heat-france-verargues',
    type: 'heat',
    title: 'Record National Absolu de Chaleur en France : +46,0 °C',
    region: 'Vérargues / Gallargues-le-Montueux (Hérault / Gard, France)',
    country: 'France',
    lat: 43.71,
    lon: 4.10,
    severity: 'Critique',
    badgeColor: 'amber',
    metric: '+46,0 °C sous abri ventilé • 28 juin 2019',
    desc: 'Épisode caniculaire historique provoqué par une advection saharienne exceptionnelle.',
    updated: '28 juin 2019 (Homologué Météo-France)',
    timestampUtc: 'Archive Nationale',
    verifiedWithin24h: false,
    categoryLabel: 'Record Chaleur France',
    source: 'Météo-France',
    provenance: 'Officiel',
    officialMeteoCentres: ['Météo-France', 'OMM / WMO'],
    verifiedMedia: ['Météo-France Bulletin Climatique'],
    dataVerification: 'Station classe 1 Météo-France',
    sourceUrl: 'https://meteofrance.com/',
  },
  {
    id: 'hist-rain-foc-foc',
    type: 'flood',
    title: 'Record Mondial de Précipitations en 24h : 1 825 mm',
    region: 'Foc-Foc, Île de La Réunion (France)',
    country: 'France',
    lat: -21.24,
    lon: 55.66,
    severity: 'Extrême',
    badgeColor: 'blue',
    metric: '1 825 mm en 24h (Cyclone Denise, 7-8 janvier 1966)',
    desc: 'Record mondial absolu de pluviométrie en 24 heures homologué par l’OMM.',
    updated: '7-8 janvier 1966 (Homologué OMM)',
    timestampUtc: 'Archive OMM',
    verifiedWithin24h: false,
    categoryLabel: 'Record Mondial Pluie 24h',
    source: 'Météo-France Réunion / OMM',
    provenance: 'Officiel',
    officialMeteoCentres: ['Météo-France Océan Indien', 'OMM / WMO'],
    verifiedMedia: ['WMO Archive of Weather Extremes'],
    dataVerification: 'Pluviomètres certifiés',
    sourceUrl: 'https://wmo.int/',
  },
  {
    id: 'hist-wind-barrow-island',
    type: 'cyclone',
    title: 'Record Mondial de Rafale de Vent (Hors Tornade) : 408 km/h',
    region: 'Île de Barrow, Australie-Occidentale',
    lat: -20.79,
    lon: 115.40,
    severity: 'Extrême',
    badgeColor: 'rose',
    metric: '408 km/h (113,3 m/s) • Cyclone tropical Olivia, 10 avril 1996',
    desc: 'La plus puissante rafale de vent naturelle mesurée par anémomètre.',
    updated: '10 avril 1996 (Homologué OMM)',
    timestampUtc: 'Archive OMM',
    verifiedWithin24h: false,
    categoryLabel: 'Record Mondial Vent',
    source: 'BoM Australie / OMM',
    provenance: 'Officiel',
    officialMeteoCentres: ['Bureau of Meteorology', 'OMM / WMO'],
    verifiedMedia: ['WMO World Extremes Evaluation'],
    dataVerification: 'Anémomètre triaxial BoM',
    sourceUrl: 'https://wmo.int/',
  },
  {
    id: 'hist-quake-valdivia',
    type: 'tsunami',
    title: 'Plus Puissant Séisme Mesuré : Magnitude Mw 9.5',
    region: 'Valdivia & Fosse du Chili (Chili)',
    lat: -38.14,
    lon: -73.41,
    severity: 'Extrême',
    badgeColor: 'cyan',
    metric: 'Magnitude Mw 9.5 • 22 mai 1960 • Tsunami transpacifique',
    desc: 'Rupture cosismique sur plus de 1 000 km le long de la zone de subduction Nazca.',
    updated: '22 mai 1960 (Homologué USGS)',
    timestampUtc: 'Archive USGS',
    verifiedWithin24h: false,
    categoryLabel: 'Séisme & Tsunami Mw 9.5',
    source: 'USGS / UNESCO IOC',
    provenance: 'Officiel',
    officialMeteoCentres: ['USGS Earthquake Hazards Program', 'NOAA PTWC'],
    verifiedMedia: ['USGS Historic Earthquakes'],
    dataVerification: 'Réseau sismologique WWSSN',
    sourceUrl: 'https://earthquake.usgs.gov/',
  },
  {
    id: 'hist-quake-tohoku',
    type: 'tsunami',
    title: 'Séisme & Tsunami du Tōhoku : Magnitude Mw 9.1',
    region: 'Côte Pacifique du Tōhoku, Japon',
    lat: 38.30,
    lon: 142.37,
    severity: 'Extrême',
    badgeColor: 'cyan',
    metric: 'Magnitude Mw 9.1 • Vague maximale 40,5 m • 11 mars 2011',
    desc: 'Glissement de faille sous-marine suivi par les bouées DART et le réseau JMA.',
    updated: '11 mars 2011 (Certifié JMA / USGS)',
    timestampUtc: 'Archive JMA/USGS',
    verifiedWithin24h: false,
    categoryLabel: 'Séisme & Tsunami Tōhoku',
    source: 'JMA / USGS',
    provenance: 'Officiel',
    officialMeteoCentres: ['JMA', 'USGS', 'NOAA PTWC'],
    verifiedMedia: ['JMA Official Disaster Report'],
    dataVerification: 'Réseau Kyoshin Net & DART',
    sourceUrl: 'https://earthquake.usgs.gov/',
  },
];

function buildEuropeanConvectiveReferenceEvents(): VerifiedDisasterEvent[] {
  const firmsHotspots = getAllNasaFirmsHotspots();
  const activeEuroFires = firmsHotspots
    .filter((h) => h.continent === 'Europe' && (h.status === 'ACTIF' || h.status === 'MÉGAFEU_NON_CONTRÔLÉ'))
    .slice(0, 6)
    .map<VerifiedDisasterEvent>((h) => ({
      id: `firms-ref-${h.id}`,
      type: 'fire',
      title: `Panache thermique & foyer : ${h.zoneName}`,
      region: `${h.department}`,
      country: h.department.includes('France') ? 'France' : 'Europe',
      lat: h.latitude,
      lon: h.longitude,
      severity: h.frpMw >= 200 ? 'Critique' : 'Majeur',
      badgeColor: 'orange',
      metric: `FRP ${h.frpMw} MW • Surface estimée ${h.estimatedSurfaceHa} ha • ${h.instrument}`,
      desc: `Signature thermique issue du catalogue de référence NASA FIRMS (${h.satellite} ${h.instrument}). Couche satellite GIBS en temps réel disponible sur la carte.`,
      updated: `${h.acqDate} ${h.acqTime} UTC`,
      timestampUtc: `${h.acqDate} ${h.acqTime} UTC`,
      verifiedWithin24h: false,
      categoryLabel: 'Catalogue Référence Incendie (Estimé)',
      source: `Catalogue FIRMS (${h.satellite})`,
      provenance: 'Estimé',
      officialMeteoCentres: ['NASA FIRMS', 'EFFIS Copernicus'],
      verifiedMedia: ['NASA Earthdata GIBS'],
      dataVerification: `Résolution ${h.scanKm * 1000}m — Confiance ${h.confidencePercent}%`,
      sourceUrl: 'https://firms.modaps.eosdis.nasa.gov/',
      safetyInstructions: [
        'Respecter l’interdiction de pénétration en massif forestier par vent fort.',
        'En cas de panache de fumée proche, confinez-vous et fermez les aérations.',
      ],
    }));

  const smokeAndEswdBaseline: VerifiedDisasterEvent[] = [
    {
      id: 'eswd-eu-hail-baseline',
      type: 'hail',
      title: 'Couloir Orageux & Grêle Sévère (Surveillance ESWD Europe)',
      region: 'Arc Alpin, Nord Italie, Sud-Ouest & Est France',
      country: 'Europe',
      lat: 45.75,
      lon: 6.20,
      severity: 'Majeur',
      badgeColor: 'indigo',
      metric: 'Surveillance grêle >= 2 cm • Base European Severe Weather Database',
      desc: 'Secteur européen identifié pour son activité supercellulaire saisonnière nécessitant un suivi radar et CAPE en continu.',
      updated: 'Référentiel ESWD / ESSL',
      timestampUtc: 'Veille Climatologique Europe',
      verifiedWithin24h: false,
      categoryLabel: 'Orages de Grêle Europe (ESWD)',
      source: 'ESSL / ESWD Climatologie',
      provenance: 'Estimé',
      officialMeteoCentres: ['ESSL (European Severe Storms Laboratory)', 'ESTofEX'],
      verifiedMedia: ['ESWD Severe Weather Reports'],
      dataVerification: 'Référentiel européen grêle et rafales convectives',
      sourceUrl: 'https://eswd.eu/',
      safetyInstructions: [
        'Mettre les véhicules à l’abri dès le passage en vigilance orange orages.',
        'Éviter toute sortie en montagne ou sous les arbres lors de cellules grêligènes.',
      ],
    },
    {
      id: 'eswd-eu-tornado-baseline',
      type: 'tornado',
      title: 'Veille Tornades & Tourbillons Europe Occidentale (ESWD / Keraunos)',
      region: 'Façade Manche, Mer du Nord & Couloir Rhodanien',
      country: 'Europe',
      lat: 49.45,
      lon: 2.15,
      severity: 'Élevé',
      badgeColor: 'purple',
      metric: 'Cisaillement basses couches surveillé • Référentiel EF0-EF4 Europe',
      desc: 'Axe suivi par les observatoires européens (ESWD, Keraunos) lors des situations dépressionnaires actives à fort cisaillement.',
      updated: 'Référentiel ESWD / Keraunos',
      timestampUtc: 'Veille Convection Europe',
      verifiedWithin24h: false,
      categoryLabel: 'Tornades Europe (ESWD)',
      source: 'ESWD / Observatoire Français des Tornades',
      provenance: 'Estimé',
      officialMeteoCentres: ['ESSL / ESWD', 'Keraunos'],
      verifiedMedia: ['European Severe Weather Database'],
      dataVerification: 'Catalogue historique et suivi convectif',
      sourceUrl: 'https://eswd.eu/',
      safetyInstructions: [
        'En cas de phénomène tourbillonnaire proche, réfugiez-vous dans une pièce centrale au rez-de-chaussée ou en cave.',
      ],
    },
  ];

  return [...activeEuroFires, ...smokeAndEswdBaseline];
}

export async function fetchLiveWorldDisasters(station?: LocationPoint): Promise<LiveDisastersPayload> {
  const defaultSources: Record<string, SourceHealthStatus> = {
    usgs: { ok: false, count: 0, updatedAt: new Date().toISOString(), label: 'USGS Earthquakes' },
    eonet: { ok: false, count: 0, updatedAt: new Date().toISOString(), label: 'NASA EONET v3' },
    gdacs: { ok: false, count: 0, updatedAt: new Date().toISOString(), label: 'GDACS (ONU / JRC)' },
    nhc: { ok: false, count: 0, updatedAt: new Date().toISOString(), label: 'NOAA NHC & JTWC' },
    vigicrues: { ok: false, count: 0, updatedAt: new Date().toISOString(), label: 'Vigicrues France' },
  };

  try {
    const res = await fetch('/api/disasters/live', {
      signal: AbortSignal.timeout(10000),
    });

    if (res.ok) {
      const data = await res.json();
      const rawEvents = Array.isArray(data?.events) ? data.events : [];
      const fallbackNowIso = safeIsoDate(data?.updatedAt) || new Date().toISOString();
      const mappedLive: VerifiedDisasterEvent[] = [];

      for (const ev of rawEvents) {
        if (!ev || typeof ev !== 'object') continue;
        const coords = parseValidCoords(ev.lat, ev.lon);
        if (!coords) continue;

        const rawCategory = typeof ev.category === 'string' ? ev.category.trim() : '';
        const meta = CATEGORY_META[rawCategory] || {
          label: rawCategory ? `Phénomène (${rawCategory})` : 'Autre Phénomène Actif',
          color: 'slate',
          type: 'other' as const,
        };
        const distKm = station
          ? haversineDistanceKm(station.latitude, station.longitude, coords.lat, coords.lon)
          : undefined;

        const updatedIso =
          safeIsoDate(ev.updatedAt) ||
          safeIsoDate(ev.fetchedAt) ||
          fallbackNowIso;

        const safeTimeline = Array.isArray(ev.timeline)
          ? ev.timeline
              .filter((item: any) => item && typeof item.label === 'string')
              .map((item: any) => ({
                time: safeIsoDate(item.time) || updatedIso,
                label: String(item.label),
              }))
          : undefined;

        const safeCycloneTrack =
          ev.cycloneTrack && Array.isArray(ev.cycloneTrack.points)
            ? {
                points: ev.cycloneTrack.points
                  .map((p: any) => {
                    const pCoords = parseValidCoords(p?.lat, p?.lon);
                    if (!pCoords) return null;
                    return {
                      lat: pCoords.lat,
                      lon: pCoords.lon,
                      date: typeof p?.date === 'string' && p.date.trim() ? p.date : updatedIso,
                    };
                  })
                  .filter(Boolean) as CycloneTrackPoint[],
                forecastCone: Array.isArray(ev.cycloneTrack.forecastCone)
                  ? ev.cycloneTrack.forecastCone.filter(
                      (cp: any) => parseValidCoords(cp?.lat, cp?.lon) !== null
                    )
                  : undefined,
              }
            : undefined;

        mappedLive.push({
          id: String(ev.id || `live-${coords.lat.toFixed(2)}-${coords.lon.toFixed(2)}-${mappedLive.length}`),
          type: meta.type,
          title: String(ev.title || 'Événement surveillé'),
          region: String(ev.region || 'Zone surveillée'),
          country: ev.country,
          lat: coords.lat,
          lon: coords.lon,
          severity:
            ev.severity === 'Extrême' || ev.severity === 'Critique' || ev.severity === 'Majeur' || ev.severity === 'Élevé'
              ? ev.severity
              : 'Majeur',
          badgeColor: meta.color,
          metric: String(ev.metric || 'Donnée temps réel'),
          desc: String(ev.description || ''),
          updated: updatedIso,
          updatedAtIso: updatedIso,
          timestampUtc: `${updatedIso.replace('T', ' ').slice(0, 16)} UTC`,
          verifiedWithin24h: true,
          categoryLabel: meta.label,
          source: String(ev.source || 'Réseau Officiel'),
          provenance: ev.provenance === 'Calculé' || ev.provenance === 'Estimé' ? ev.provenance : 'Officiel',
          officialMeteoCentres: [String(ev.source || 'Organisme Officiel')],
          verifiedMedia: [String(ev.source || 'Flux Direct')],
          dataVerification: `Flux direct actualisé (${ev.source || 'Officiel'})`,
          sourceUrl: String(ev.officialUrl || 'https://www.gdacs.org/'),
          exposedPopulationEstimate: ev.exposedPopulationEstimate,
          safetyInstructions: Array.isArray(ev.safetyInstructions) ? ev.safetyInstructions : undefined,
          timeline: safeTimeline && safeTimeline.length > 0 ? safeTimeline : undefined,
          cycloneTrack:
            safeCycloneTrack && safeCycloneTrack.points.length >= 2 ? safeCycloneTrack : undefined,
          distanceFromStationKm: distKm,
        });
      }

      // Ajouter un éventuel indicateur de fumée/pollution local à la station si AQI élevé ou foyer proche
      const baselineEuro = buildEuropeanConvectiveReferenceEvents().map((ev) => ({
        ...ev,
        distanceFromStationKm: station
          ? haversineDistanceKm(station.latitude, station.longitude, ev.lat, ev.lon)
          : undefined,
      }));

      const combinedLive = [...mappedLive, ...baselineEuro];

      // Persist offline snapshot
      try {
        localStorage.setItem(
          OFFLINE_CACHE_KEY,
          JSON.stringify({
            savedAt: new Date().toISOString(),
            events: combinedLive.slice(0, 80),
            sourcesStatus: data.sourcesStatus || defaultSources,
            annualStats: data.annualStats,
          })
        );
      } catch {
        // Ignore quota errors
      }

      const parsedFetchIso = safeIsoDate(data?.updatedAt);
      return {
        events: combinedLive,
        historicalRecords: CERTIFIED_HISTORICAL_DISASTERS,
        isLiveApiConnected: true,
        isOfflineFallback: false,
        liveCount: mappedLive.length,
        lastFetchTime: parsedFetchIso ? new Date(parsedFetchIso) : new Date(),
        sourcesStatus: data.sourcesStatus || defaultSources,
        annualStats: data.annualStats || {
          source: 'NASA EONET 365j',
          provenance: 'Calculé',
          totalEvents12m: mappedLive.length,
          byCategory: [],
        },
      };
    }
  } catch (err) {
    console.warn('Disasters live endpoint notice:', err);
  }

  // Fallback vers le cache hors-ligne localStorage
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.events)) {
        const cachedSavedIso = safeIsoDate(parsed.savedAt);
        const validCachedEvents = parsed.events.filter(
          (e: any) => e && parseValidCoords(e.lat, e.lon) !== null
        );
        return {
          events: validCachedEvents,
          historicalRecords: CERTIFIED_HISTORICAL_DISASTERS,
          isLiveApiConnected: false,
          isOfflineFallback: true,
          liveCount: validCachedEvents.filter((e: VerifiedDisasterEvent) => e.verifiedWithin24h).length,
          lastFetchTime: cachedSavedIso ? new Date(cachedSavedIso) : new Date(),
          sourcesStatus: parsed.sourcesStatus || defaultSources,
          annualStats: parsed.annualStats || {
            source: 'Cache hors-ligne local',
            provenance: 'Estimé',
            totalEvents12m: parsed.events.length,
            byCategory: [],
          },
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  const fallbackEvents = buildEuropeanConvectiveReferenceEvents();
  return {
    events: fallbackEvents,
    historicalRecords: CERTIFIED_HISTORICAL_DISASTERS,
    isLiveApiConnected: false,
    isOfflineFallback: true,
    liveCount: 0,
    lastFetchTime: new Date(),
    sourcesStatus: defaultSources,
    annualStats: {
      source: 'Référentiel OMM / ESWD (mode dégradé hors-ligne)',
      provenance: 'Estimé',
      totalEvents12m: fallbackEvents.length,
      byCategory: [
        { category: 'fire', label: 'Feux de forêt', count12m: 92, avgAnnual: 95 },
        { category: 'cyclone', label: 'Cyclones & Tempêtes', count12m: 81, avgAnnual: 78 },
        { category: 'earthquake', label: 'Séismes M4.5+', count12m: 44, avgAnnual: 42 },
        { category: 'flood', label: 'Crues & Inondations', count12m: 51, avgAnnual: 48 },
      ],
    },
  };
}
