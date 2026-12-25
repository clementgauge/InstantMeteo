import type { SnowTypeDiagnostic } from '../utils/snowTypeAnalysis';
import type { SnowDepthReliabilityAnalysis } from '../utils/mountainSnowPhysics';
import type { IsothermMultiAnalysisReport } from '../utils/isothermCalculations';
import type { ExpectedAltitudeAccumulation, PrecipPhase } from '../utils/altitudePrecipPartition';
export type { ExpectedAltitudeAccumulation, PrecipPhase };

export type DataNature =
  | 'MESURE'
  | 'BULLETIN_OFFICIEL'
  | 'MODÈLE_NWP'
  | 'DÉRIVÉ_PHYSIQUE'
  | 'N/D';

export interface MeasuredDatum<T = number> {
  value: T | null;
  unit: string;
  source: string;
  nature: DataNature;
  observedAt: string | null;
  validFor: string | null;
  ageMinutes: number | null;
  note?: string;
}

export type AspectDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export type EuropeanMountainRegion =
  | 'FRANCE_ALPES_NORD'
  | 'FRANCE_ALPES_SUD'
  | 'FRANCE_PYRENEES'
  | 'FRANCE_VOSGES_JURA_MASSIF_CENTRAL'
  | 'SUISSE'
  | 'AUTRICHE_ALLEMAGNE'
  | 'ITALIE'
  | 'ESPAGNE_ANDORRE'
  | 'SCANDINAVIE_EUROPE_EST'
  | 'MONDE';

export interface CuratedSkiResort {
  id: string;
  name: string;
  aliases?: string[];
  range: string;
  euroRegion: EuropeanMountainRegion;
  country: string;
  countryCode: string;
  department: string;
  altitudeBase: number;
  altitudeMid: number;
  altitudePeak: number;
  latitude: number;
  longitude: number;
  massifBeraId?: string; // e.g. 'FR-10', 'CH-4110', 'AT-07'
  massifBeraName?: string;
  officialBulletinUrl?: string;
  officialWebcamsUrl?: string;
  websiteUrl?: string;
  openskimapId?: string;
  activities?: string[];
  panomaxUrl?: string;
  roundshotUrl?: string;
  meteoFranceStationId?: string;
  liftradarCountry?: string;
  liftradarId?: string;
  topographicRegime: string;
  isInternalMassif: boolean;
}

export interface OfficialAvalancheBandRating {
  dangerLevel: 1 | 2 | 3 | 4 | 5;
  dangerLabel: string;
  lowerBoundM: number | null;
  upperBoundM: number | null;
  period: string;
}

export interface OfficialAvalancheProblem {
  problemType: string;
  aspects: AspectDirection[];
  elevationLowerM: number | null;
  elevationUpperM: number | null;
}

export interface OfficialAvalancheBulletin {
  available: boolean;
  source: string;
  regionId: string | null;
  regionName: string | null;
  dangerLevel: 1 | 2 | 3 | 4 | 5 | null;
  dangerLabel: string | null;
  subdivision?: string | null; // e.g. '+' | '=' | '-' (SLF)
  bandRatings: OfficialAvalancheBandRating[];
  problems: OfficialAvalancheProblem[];
  highlights: string | null;
  comment: string | null;
  snowpackText: string | null;
  northSouthSnowByAltitude?: Array<{
    altitudeM: number;
    northCm: number | null;
    southCm: number | null;
  }>;
  publishedAt: string | null;
  validFrom: string | null;
  validUntil: string | null;
  ageMinutes: number | null;
  officialUrl: string;
  unavailableReason?: string;
}

export interface VerticalElevationSample {
  altitudeM: number;
  stageLabel: string;
  source: string;
  nature: DataNature;
  tempC: number | null;
  wetBulbC: number | null;
  dewPointC: number | null;
  humidityPct: number | null;
  windSpeedKmh: number | null;
  windGustKmh: number | null;
  windDirectionDeg: number | null;
  windCardinal?: string | null;
  windChillC?: number | null;
  cloudCoverPct?: number | null;
  visibilityM?: number | null;
  localLapseRateCPer100m: number | null;
  isInversionLayer: boolean;
  precipPhaseLabel: string;
  groundHoldingLabel?: string;
  groundHoldingTone?: 'cold' | 'hold' | 'mixed' | 'melt';
  snowDepthModelCm: number | null;
  precipitationMmH?: number | null;
  snowfallCmH?: number | null;
  pressureQfeHpa?: number | null;
  stationGaugeCm?: number | null;
  officialNorthSnowCm: number | null;
  officialSouthSnowCm: number | null;
}

export interface NwpModelComparisonRow {
  modelId: string;
  modelName: string;
  resolutionLabel: string;
  gridElevationM: number | null;
  snowDepthCm: number | null;
  snowfall24hCm: number | null;
  snowfall48hCm: number | null;
  freezingLevelM: number | null;
  tempPeakC: number | null;
  windPeakKmh?: number | null;
  cloudCoverPct?: number | null;
  visibilityM?: number | null;
  deltaFromStationCm: number | null;
  availableVars?: {
    snowDepth: boolean;
    snowfall: boolean;
    freezingLevel: boolean;
    cloudCover: boolean;
    visibility: boolean;
  };
  nature: DataNature;
  observedAt: string | null;
  ageMinutes: number | null;
}

export interface SlfImisObservation {
  stationCode: string;
  stationName: string;
  elevationM: number;
  distanceKm: number;
  elevationDeltaM?: number | null;
  measureDate: string | null;
  ageMinutes: number | null;
  snowDepthCm: number | null;
  airTempC: number | null;
  humidityPct: number | null;
  snowSurfaceTempC: number | null;
  windSpeedKmh: number | null;
  windGustKmh: number | null;
  windDirectionDeg: number | null;
}

export interface DpObsObservation {
  available: boolean;
  stationId: string | null;
  stationName: string | null;
  elevationM: number | null;
  distanceKm?: number | null;
  elevationDeltaM?: number | null;
  observedAt: string | null;
  ageMinutes: number | null;
  tempC: number | null;
  humidityPct: number | null;
  windSpeedKmh: number | null;
  windGustKmh: number | null;
  pressureHpa: number | null;
  unavailableReason?: string;
}

export interface StationSnowGaugeObservation {
  name: string;
  elevationM: number | null;
  depthCm: number | null;
  freshCm: number | null;
  tempC: number | null;
  condition: string | null;
}

export interface Timeline24hSlot {
  isoTime: string;
  slotLabel: string;
  isoZeroM: number | null;
  wetBulbZeroM?: number | null;
  lpnM: number | null;
  ltnM?: number | null;
  tempBaseC: number | null;
  tempMidC?: number | null;
  tempPeakC: number | null;
  precipMm: number | null;
  snowfallCm: number | null;
  snowfallBaseCm?: number | null;
  snowfallMidCm?: number | null;
  snowfallPeakCm?: number | null;
  rainBaseMm?: number | null;
  rainMidMm?: number | null;
  rainPeakMm?: number | null;
  phaseBase?: PrecipPhase;
  phaseMid?: PrecipPhase;
  phasePeak?: PrecipPhase;
  windPeakKmh?: number | null;
  windGustKmh?: number | null;
  cloudCoverPct?: number | null;
  visibilityM?: number | null;
}

export interface AspectSnowProfile {
  dir: AspectDirection;
  label: string;
  azimuthDeg: number;
  baseCm: number;
  midCm: number;
  peakCm: number;
  solarHours: number;
  windRelation: 'AU_VENT' | 'SOUS_LE_VENT' | 'TRAVERSIER' | 'INDETERMINE';
  source: 'BRA_OFFICIEL' | 'SYNTHESE_PHYSIQUE';
}

export interface MountainBulletinPeriod {
  id: 'morning' | 'afternoon' | 'evening' | 'night';
  label: string;
  timeRange: string;
  iso0RangeM: string;
  iso0MinM: number | null;
  iso0MaxM: number | null;
  iso0TrendLabel: string;
  lpnRangeM: string;
  tempBasePeakLabel: string;
  expectedPrecipLabel: string;
  snowBaseMidPeakLabel?: string;
  windLabel: string;
  weatherSummary: string;
}

export interface MountainBulletinBrief {
  headline: string;
  expectedTodaySummary: string;
  isothermEvolutionSummary: string;
  periods?: MountainBulletinPeriod[];
  skyAndPrecip: string;
  thermalAndLpn: string;
  windAndSurface: string;
  safetyAndDomain: string;
}

export interface DailyForecast7dItem {
  dateIso: string;
  dayLabel: string;
  tempMinBaseC: number | null;
  tempMaxBaseC: number | null;
  tempMinMidC?: number | null;
  tempMaxMidC?: number | null;
  tempMinPeakC: number | null;
  tempMaxPeakC: number | null;
  snowfallPeakCm: number | null;
  snowfallMidCm?: number | null;
  snowfallBaseCm?: number | null;
  rainPeakMm?: number | null;
  rainMidMm?: number | null;
  rainBaseMm?: number | null;
  precipSumMm: number | null;
  windSpeedMaxKmh: number | null;
  windGustMaxKmh: number | null;
  windDirectionDeg: number | null;
  windCardinal: string | null;
  sunshineHours: number | null;
  daylightHours: number | null;
  cloudCoverMeanPct: number | null;
  visibilityMinM: number | null;
  lpnMinM: number | null;
  lpnMaxM: number | null;
  uvIndexMax: number | null;
  sunriseIso: string | null;
  sunsetIso: string | null;
}

export interface AspectSolarWindInsight {
  dir: AspectDirection;
  label: string;
  azimuthDeg: number;
  directSunHours: number;
  effectiveSunHours: number | null;
  peakSunWindow: string;
  solarClass: 'Ombragé' | 'Modéré' | 'Ensoleillé';
  windRelation: 'AU_VENT' | 'SOUS_LE_VENT' | 'TRAVERSIER' | 'INDETERMINE';
  windRelationLabel: string;
  snowTransportLabel: string;
  groundHoldingBase: string;
  groundHoldingPeak: string;
  surfaceConditionLabel: string;
  officialFlaggedProblems: string[];
  officialNorthCm?: number | null;
  officialSouthCm?: number | null;
}

export interface EssentialSummaryBullet {
  id: string;
  text: string;
  sourceLabel: string;
  nature: DataNature;
  ageMinutes: number | null;
}

export interface MountainWebcamItem {
  id: string;
  title: string;
  provider: string;
  elevationM: number | null;
  direction: string | null;
  previewUrl: string | null;
  fullUrl: string | null;
  playerUrl: string | null;
  embedUrl: string | null;
  updatedAt: string | null;
  ageMinutes: number | null;
  licenseCredit: string;
  nature: 'WEBCAM_LIVE' | 'PANORAMA_EMBED' | 'LIEN_OFFICIEL';
}

export interface MountainSourceAge {
  id: string;
  label: string;
  provider: string;
  license: string;
  status: 'OK' | 'PARTIAL' | 'UNCONFIGURED' | 'UNAVAILABLE';
  updatedAt: string | null;
  ageMinutes: number | null;
  detail: string;
}

export interface MountainTelemetrySnapshot {
  resort: CuratedSkiResort;
  fetchedAt: string;
  // Grandeurs uniques partagées par tous les écrans (garanties identiques)
  isotherm0: MeasuredDatum<number>;
  wetBulbZero: MeasuredDatum<number>;
  rainSnowLimit: MeasuredDatum<number>;
  groundSnowLimit: MeasuredDatum<number>;
  isothermAnalysis?: IsothermMultiAnalysisReport | null;
  tempBase: MeasuredDatum<number>;
  tempMid: MeasuredDatum<number>;
  tempPeak: MeasuredDatum<number>;
  windChillPeak?: MeasuredDatum<number>;
  windChillBase?: MeasuredDatum<number>;
  humidityPeak: MeasuredDatum<number>;
  cloudCoverPeak?: MeasuredDatum<number>;
  visibilityPeak?: MeasuredDatum<number>;
  pressureQfePeak?: MeasuredDatum<number>;
  pressureQfeBase?: MeasuredDatum<number>;
  pressureMslHpa?: MeasuredDatum<number>;
  windPeakSpeed: MeasuredDatum<number>;
  windPeakGust: MeasuredDatum<number>;
  windPeakDirectionDeg: MeasuredDatum<number>;
  precip24hMm: MeasuredDatum<number>;
  // Neige : séparation stricte Mesure/Bulletin station vs Modèles NWP vs Estimation physique
  snowStationBase: MeasuredDatum<number>;
  snowStationMid?: MeasuredDatum<number>;
  snowStationPeak: MeasuredDatum<number>;
  calibratedSnow?: {
    baseCm: number;
    midCm: number;
    peakCm: number;
    baseSource: string;
    midSource: string;
    peakSource: string;
    baseNature: DataNature;
    midNature: DataNature;
    peakNature: DataNature;
    snowlineEstM: number | null;
    anchorSummary: string;
  } | null;
  snowFresh24h: MeasuredDatum<number>;
  lastSnowfallDate?: string | null;
  snowPhysicsPeak?: SnowTypeDiagnostic | null;
  snowPhysicsBase?: SnowTypeDiagnostic | null;
  stationSnowGauges: StationSnowGaugeObservation[];
  slfObservation: SlfImisObservation | null;
  dpObsObservation: DpObsObservation;
  nwpModels: NwpModelComparisonRow[];
  multiModelSnowRange?: { minCm: number; maxCm: number; modelCount: number } | null;
  physicalEstimatePeakCm: MeasuredDatum<number>;
  physicalEstimateBaseCm: MeasuredDatum<number>;
  physicalSweMm: number | null;
  physicalBulkDensityKgM3: number | null;
  snowReliability?: SnowDepthReliabilityAnalysis | null;
  aspectSnowProfiles?: AspectSnowProfile[];
  snowBulletinBrief?: MountainBulletinBrief | null;
  // Bulletin avalanche officiel uniquement (jamais calculé)
  avalancheBulletin: OfficialAvalancheBulletin;
  // Profil vertical issu du modèle par altitude réelle (paliers 100 m) + coupe
  verticalProfile: VerticalElevationSample[];
  timeline24h: Timeline24hSlot[];
  expectedAccumulation?: ExpectedAltitudeAccumulation | null;
  forecast7d?: DailyForecast7dItem[];
  aspectInsights?: AspectSolarWindInsight[];
  essentialSummary?: EssentialSummaryBullet[];
  sunEvents?: {
    sunriseIso: string | null;
    sunsetIso: string | null;
    daylightHours: number | null;
    sunshineHoursToday: number | null;
    uvIndexMax: number | null;
  };
  // Exploitation pistes (LiftRadar officiel + détails par difficulté/remontée/activité)
  domainOperations: {
    status: 'open' | 'closed' | 'no_report';
    statusLabel: string;
    source: string;
    nature: DataNature;
    observedAt: string | null;
    ageMinutes: number | null;
    slopesOpen: number | null;
    slopesTotal: number | null;
    openKm: number | null;
    totalKm: number | null;
    liftsOpen: number | null;
    liftsTotal: number | null;
    linkedDomainName: string | null;
    linkedDomainKm: number | null;
    nordicKm?: number | null;
    hasSnowpark?: boolean | null;
    seasonOpens?: string | null;
    seasonCloses?: string | null;
    officialWebsite?: string | null;
    liftsByType?: {
      gondola?: { open: number | null; total: number | null } | null;
      chairlift?: { open: number | null; total: number | null } | null;
      drag_lift?: { open: number | null; total: number | null } | null;
      carpet?: { open: number | null; total: number | null } | null;
    } | null;
    slopesByDifficulty: {
      easy: { open: number | null; total: number | null; open_km?: number | null; total_km?: number | null } | null;
      intermediate: { open: number | null; total: number | null; open_km?: number | null; total_km?: number | null } | null;
      difficult: { open: number | null; total: number | null; open_km?: number | null; total_km?: number | null } | null;
      other?: { open: number | null; total: number | null; open_km?: number | null; total_km?: number | null } | null;
    } | null;
    individualSlopes?: Array<{
      id: string;
      name: string;
      difficulty: string | null;
      colour: string | null;
      status: 'open' | 'closed' | 'unknown';
      lengthM: number | null;
      bottomM: number | null;
      topM: number | null;
    }>;
    individualLifts?: Array<{
      id: string;
      name: string;
      type: string | null;
      status: 'open' | 'closed' | 'unknown';
      hours?: string | null;
      statusDetail?: 'open' | 'scheduled' | 'delayed' | 'on_hold' | 'closed' | 'out_period' | 'unknown' | null;
      officialWaitMin?: number | null;
      lengthM: number | null;
      bottomM: number | null;
      topM: number | null;
    }>;
  };
  // Pistes & Remontées géométriques (OpenStreetMap & OpenSkiMap multi-activités)
  pistesData?: {
    available: boolean;
    source: string;
    attribution?: string;
    officialWebsite?: string | null;
    pistesGeoJson: { type: 'FeatureCollection'; features: any[] };
    liftsGeoJson: { type: 'FeatureCollection'; features: any[] };
    summary: {
      pistesCount: number;
      liftsCount: number;
      activities: Array<{
        activity: string;
        label: string;
        color: string;
        count: number;
        lengthKm: number;
      }>;
      downhillByDifficulty: Record<
        'green' | 'blue' | 'red' | 'black' | 'other',
        { count: number; lengthKm: number }
      >;
      nordicByDifficulty?: Record<
        'green' | 'blue' | 'red' | 'black' | 'other',
        { count: number; lengthKm: number }
      >;
      groomingBreakdown?: {
        classicKm: number;
        skatingKm: number;
        bothKm: number;
        backcountryKm: number;
        mogulsKm: number;
      };
      snowmakingKm?: number;
      litCount?: number;
      liftsByType: Record<string, number>;
      openSkiMapStats?: any;
    } | null;
  } | null;
  // Webcams & Sources
  webcams: MountainWebcamItem[];
  webcamsStatus: string;
  resolvedWebcamsPageUrl?: string | null;
  sources: MountainSourceAge[];
}
