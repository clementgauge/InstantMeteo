/**
 * Comprehensive Atmospheric & Mountain Isotherm Calculation Engine
 *
 * Implements WMO & Météo-France mountain thermodynamics and multi-model consensus:
 * - Strict subterranean pressure-level filtering (p > surface_pressure + 8 hPa or Z < Z_terrain - 30 m)
 * - Log-pressure hypsometric radiosounding interpolation (1000 / 950 / 925 / 900 / 850 / 800 / 700 / 600 / 500 hPa)
 * - Hypsometric layer thickness verification ΔZ = (R_d · T̄_v / g) · ln(p₁ / p₂)
 * - Surface cold-pool inversion & elevated warm-nose detection (exposes all 0 °C crossings)
 * - Multi-model freezing level cross-validation with MAD outlier rejection & model weighting
 * - Column Wet-Bulb Zero (Tw = 0 °C, Stull 2011) computed across actual upper-air RH levels
 * - Limite Pluie-Neige (LPN) with latent heat of fusion cooling (isothermie de précipitation)
 * - Limite de Tenue au Sol (LTN) & 100 m vertical thermodynamic profiling
 */

export interface PressureLevelSoundingPoint {
  pressureHpa: number;
  geopotentialMeters: number;
  tempC: number;
  relativeHumidityPct?: number;
}

export interface ElevationLadderPoint {
  altitudeM: number;
  tempC: number;
  humidityPct?: number;
  pressureHpa?: number;
}

export interface IsothermCalculationParams {
  stationAltitude: number;
  temperature: number;
  relativeHumidity?: number;
  precipitationMm?: number;
  cloudCoverPct?: number;
  surfacePressureHpa?: number;
  modelFreezingHeight?: number | null;
  soundingLevels?: PressureLevelSoundingPoint[];
  multiModelIso0s?: number[];
  elevationLadder?: ElevationLadderPoint[];
  isNight?: boolean;
  month?: number;
  isValleyEnclosed?: boolean; // Encaissement orographique en fond de vallée
}

export interface IsothermSoundingDiagnostics {
  primaryIso0M: number | null;
  lowestCrossingM: number | null;
  allCoolingCrossingsM: number[];
  hasSurfaceColdPoolInversion: boolean;
  hasElevatedWarmNose: boolean;
  warmNoseLayer: {
    baseAltM: number;
    peakAltM: number;
    peakTempC: number;
    topAltM: number;
  } | null;
  columnLapseRateCPer100m: number | null; // Signed, e.g. -0.62 °C/100m
  wetBulbZeroFromColumnM: number | null;
  validLevelsCount: number;
  filteredUndergroundCount: number;
  usedPressureRangeHpa: string | null;
  hypsometricCheckDiffM: number | null;
}

export interface IsothermModelEstimate {
  modelId: string;
  modelName: string;
  resolutionLabel?: string;
  soundingIso0M: number | null;
  nativeFlhM: number | null;
  reconciledIso0M: number | null;
  surfaceTempC: number | null;
  surfacePressureHpa: number | null;
  validSoundingLevels: number;
  hasWarmNose: boolean;
  hasSurfaceInversion: boolean;
  isOutlier: boolean;
  weight: number;
}

export type IsothermZoneType =
  | 'SYNOPTIQUE'
  | 'VALLEE_ENCAISSEE'
  | 'UBAC_OMBRE'
  | 'ADRET_SOLEIL'
  | 'AU_VENT_BLOCAGE'
  | 'SOUS_LE_VENT_FOEHN';

export interface SpatialZoneProbeInput {
  id: string;
  label: string;
  role: 'valley_floor' | 'sector_north' | 'sector_south' | 'sector_west' | 'sector_east';
  altitudeM: number;
  tempC: number | null;
  humidityPct?: number | null;
  precipMm?: number | null;
  windSpeedKmh?: number | null;
  windDirectionDeg?: number | null;
  cloudCoverPct?: number | null;
  pressureQfeHpa?: number | null;
}

export interface IsothermZoneEstimate {
  id: string;
  zoneName: string;
  zoneType: IsothermZoneType;
  iso0M: number;
  lpnM: number;
  deltaVsSynopticM: number;
  localTempRefC: number | null;
  exposureNote: string;
  mechanismSummary: string;
  tone: 'cold' | 'neutral' | 'warm';
}

export interface NeighborValleyIsotherm {
  id: string;
  name: string;
  roleLabel: string;
  distanceKm: number;
  altitudeM: number;
  iso0M: number;
  lpnM: number;
  deltaVsHereM: number;
  temp850C: number | null;
  surfaceTempC: number | null;
  sourceLabel: string;
}

export interface IsothermMultiAnalysisReport {
  finalIso0M: number;
  wetBulbZeroM: number;
  lpnNominalM: number;
  lpnActiveM: number;
  ltnM: number;
  isothermieDropM: number;
  confidencePct: number;
  confidenceLabel: 'Très élevée' | 'Élevée' | 'Modérée' | 'Contraste marqué';
  dominantMethodLabel: string;
  worldZoneLabel?: string;
  // Method breakdown (all real values)
  consensusModelsIso0M: number | null;
  soundingPrimaryIso0M: number | null;
  terrainLadderIso0M: number | null;
  calibratedSurfaceIso0M: number;
  standardOaciIso0M: number;
  calibratedLapseCPer100m: number;
  observedColumnLapseCPer100m: number | null;
  // Ensemble spread stats
  modelCount: number;
  inlierCount: number;
  spreadMinM: number | null;
  spreadMaxM: number | null;
  spreadWidthM: number | null;
  stdDevM: number | null;
  // Physical flags & notices
  hasSurfaceInversion: boolean;
  hasElevatedWarmNose: boolean;
  warmNoseSummary: string | null;
  lowestCrossingM: number | null;
  hypsometricDeltaM: number | null;
  diagnosticNotes: string[];
  modelBreakdown: IsothermModelEstimate[];
  // Spatial differentiation across valleys, slopes & wind sectors
  zoneIsotherms: IsothermZoneEstimate[];
  zoneSpreadMinM: number;
  zoneSpreadMaxM: number;
  // Real NWP comparison across nearby valleys / surrounding regions
  neighborValleys?: NeighborValleyIsotherm[];
}

export interface IsothermComprehensiveDiagnostic {
  isotherm0Meters: number; // Isotherme 0°C en atmosphère libre (m)
  wetBulbZeroMeters: number; // Isotherme 0°C thermomètre mouillé Tw=0°C (m)
  snowRainLimitMeters: number; // Limite Pluie-Neige LPN (m)
  groundSnowLimitMeters: number; // Limite de tenue au sol LTN (m)
  deltaStationMeters: number; // Écart vertical par rapport à la station (m)
  isothermStatusLabel: string; // Libellé diagnostique précis
  isothermieRisk: boolean; // Risque d'abaissement brutal sous fortes précipitations
  isothermieDropMeters: number; // Abaissement thermique par fusion (m)
  mountainStage: string; // Étage altitudinal (Plaine, Collinéen, Montagnard, etc.)
  explanationText: string; // Synthèse vulgarisée et pédagogique
  meltingLayerThicknessMeters: number; // Épaisseur de la zone de fusion des flocons (m)
}

export interface AltitudePrecipitationProbeResult {
  targetAltitudeMeters: number;
  airTemperatureC: number;
  wetBulbTemperatureC: number;
  relativeHumidityPct?: number;
  dewPointC?: number;
  localLapseRateCPer100m?: number;
  isInversionLayer?: boolean;
  phaseId:
    | 'PLUIE_LIQUIDE'
    | 'PLUIE_FROIDE'
    | 'PLUIE_NEIGE_MELEE'
    | 'NEIGE_LOURDE_HUMIDE'
    | 'NEIGE_DENSE'
    | 'NEIGE_SECHE_POUDREUSE'
    | 'GIVRE_RIME'
    | 'TEMPS_SEC';
  phaseLabel: string;
  phaseEmoji: string;
  phaseBadgeBg: string;
  phaseBadgeText: string;
  phaseBadgeBorder: string;
  snowWaterRatioCmPerMm: number;
  expectedSnowRateCmH: number;
  groundAccumulationRisk:
    | 'NUL'
    | 'FAIBLE_FONTE'
    | 'TEMPORAIRE'
    | 'TENUE_RAPIDE'
    | 'FORTE_ACCUMULATION';
  groundAccumulationLabel: string;
  roadConditionDiagnostic: string;
  isInsideMeltingLayer: boolean;
  deltaToLpnMeters: number;
  deltaToIso0Meters: number;
}

export interface AltitudeStepState {
  altitudeMeters: number;
  airTemperatureC: number;
  humidityPct: number;
  dewPointC: number;
  wetBulbTemperatureC: number;
  localLapseRateCPer100m: number; // Signed delta T per +100 m step
  isInversionLayer: boolean;
  isAtIsotherm0: boolean;
  localEvolutionNote: string;
}

const SOUNDING_PRESSURES_HPA = [1000, 950, 925, 900, 850, 800, 700, 600, 500] as const;

/**
 * Magnus-Tetens exact Dew Point (°C) from T (°C) and RH (%)
 */
export function computeDewPointC(tempC: number, rhPct: number): number {
  const rh = Math.max(5, Math.min(100, rhPct));
  const a = 17.625;
  const b = 243.04;
  const gamma = Math.log(rh / 100) + (a * tempC) / (b + tempC);
  return (b * gamma) / (a - gamma);
}

/**
 * Inverse Magnus-Tetens exact Relative Humidity (%) from T (°C) and Td (°C)
 */
export function computeRelativeHumidityFromDewPoint(tempC: number, dewPointC: number): number {
  const a = 17.625;
  const b = 243.04;
  const satTd = (a * dewPointC) / (b + dewPointC);
  const satT = (a * tempC) / (b + tempC);
  const rh = 100 * Math.exp(satTd - satT);
  return Math.max(15, Math.min(99, Math.round(rh)));
}

/**
 * Hypsometric equation: ΔZ = (R_d · T̄_v / g) · ln(p_lower / p_upper)
 * Computes geopotential thickness between two pressure levels accounting for moisture via virtual temperature T_v.
 */
export function computeHypsometricLayerMeters(
  pLowerHpa: number,
  pUpperHpa: number,
  tLowerC: number,
  tUpperC: number,
  rhLowerPct: number = 68,
  rhUpperPct: number = 68
): number {
  if (pLowerHpa <= pUpperHpa || pUpperHpa <= 0) return 0;
  const satVapor = (t: number) => 6.112 * Math.exp((17.67 * t) / (t + 243.5));
  const eLower = (Math.max(5, Math.min(100, rhLowerPct)) / 100) * satVapor(tLowerC);
  const eUpper = (Math.max(5, Math.min(100, rhUpperPct)) / 100) * satVapor(tUpperC);
  const qLower = (0.622 * eLower) / Math.max(100, pLowerHpa - eLower);
  const qUpper = (0.622 * eUpper) / Math.max(100, pUpperHpa - eUpper);
  const tvLowerK = (tLowerC + 273.15) * (1 + 0.61 * qLower);
  const tvUpperK = (tUpperC + 273.15) * (1 + 0.61 * qUpper);
  const tvMeanK = (tvLowerK + tvUpperK) / 2;
  const Rd = 287.058;
  const g = 9.80665;
  return (Rd * tvMeanK / g) * Math.log(pLowerHpa / pUpperHpa);
}

/**
 * Computes continuous humidity-calibrated atmospheric lapse rate (positive magnitude in °C/m, centered on 0.0065).
 * Physically calibrated over the meteorological envelope:
 * - Standard atmosphere (~65% RH, dry/moderate cloud): 0.65 °C / 100 m (0.0065 °C/m)
 * - Very humid, overcast or precipitating air: down to 0.50 °C / 100 m (0.0050 °C/m)
 * - Very dry clear air: up to 1.00 °C / 100 m (0.0100 °C/m)
 */
export function computeHumidityCalibratedLapseRate(
  rhPct: number = 65,
  precipMm: number = 0,
  tempC: number = 8,
  cloudCoverPct?: number
): number {
  const rh = Math.max(10, Math.min(100, rhPct));
  const isPrecip = precipMm > 0.15;
  const isCloudy = cloudCoverPct !== undefined && cloudCoverPct >= 75;

  if (isPrecip) {
    const precipLr =
      precipMm >= 1.2
        ? 0.0050
        : Math.max(0.0050, Math.min(0.0054, 0.0053 - Math.max(0, tempC) * 0.000015));
    return Number(precipLr.toFixed(5));
  }

  let lr: number;
  if (rh <= 65) {
    const dryRatio = (65 - rh) / 55;
    lr = 0.0065 + dryRatio * 0.0035;
  } else {
    const moistRatio = Math.min(1, (rh - 65) / 30);
    lr = 0.0065 - moistRatio * 0.0015;
  }

  if (isCloudy) {
    const cloudBlend = rh >= 75 ? 0.35 : 0.2;
    lr = lr * (1 - cloudBlend) + 0.0050 * cloudBlend;
  }

  return Number(Math.max(0.0050, Math.min(0.0100, lr)).toFixed(5));
}

/**
 * Stull (2011) exact psychometric formula for Wet-Bulb Temperature (Tw in °C)
 */
export function computeWetBulbTempC(tempC: number, rhPct: number): number {
  const rh = Math.max(5, Math.min(100, rhPct));
  return (
    tempC * Math.atan(0.151977 * Math.pow(rh + 8.313659, 0.5)) +
    Math.atan(tempC + rh) -
    Math.atan(rh - 1.676331) +
    0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh) -
    4.686035
  );
}

/**
 * Log-pressure hypsometric crossing altitude between two levels (lo -> hi) for threshold 0 °C.
 */
function interpolateIso0BetweenNodes(
  lo: { pressureHpa: number; geopotentialMeters: number; val: number },
  hi: { pressureHpa: number; geopotentialMeters: number; val: number }
): number {
  const span = lo.val - hi.val;
  const ratio = Math.abs(span) > 0.005 ? lo.val / span : 0.5;
  const clampedRatio = Math.max(0, Math.min(1, ratio));

  if (lo.pressureHpa > hi.pressureHpa && hi.pressureHpa > 50 && lo.pressureHpa <= 1080) {
    const lnLo = Math.log(lo.pressureHpa);
    const lnHi = Math.log(hi.pressureHpa);
    const lnTarget = lnLo + clampedRatio * (lnHi - lnLo);
    const zFrac = Math.max(0, Math.min(1, (lnLo - lnTarget) / (lnLo - lnHi)));
    return lo.geopotentialMeters + zFrac * (hi.geopotentialMeters - lo.geopotentialMeters);
  }

  return lo.geopotentialMeters + clampedRatio * (hi.geopotentialMeters - lo.geopotentialMeters);
}

/**
 * Complete physical analysis of a vertical radiosounding column:
 * - Filters out underground pressure levels (p > surfacePressure + 8 hPa or Z < terrainAlt - 30 m)
 * - Anchors the true surface station boundary node (terrainAlt, surfaceTempC, surfaceHumidityPct)
 * - Detects ALL 0 °C crossings (surface cold pools & elevated warm noses)
 * - Computes WMO highest free-atmosphere 0 °C isotherm + real-column Tw=0 °C + lapse rate + hypsometric QA
 */
export function analyzeSoundingColumn(params: {
  levels: PressureLevelSoundingPoint[];
  surfaceTempC?: number;
  stationAltitudeM?: number;
  surfaceHumidityPct?: number;
  surfacePressureHpa?: number;
}): IsothermSoundingDiagnostics {
  const levels = params.levels || [];
  const stationAlt =
    typeof params.stationAltitudeM === 'number' && Number.isFinite(params.stationAltitudeM)
      ? params.stationAltitudeM
      : undefined;
  const surfPressure =
    typeof params.surfacePressureHpa === 'number' &&
    Number.isFinite(params.surfacePressureHpa) &&
    params.surfacePressureHpa > 300
      ? params.surfacePressureHpa
      : undefined;

  const physicallyValid = levels.filter(
    (pt) =>
      Number.isFinite(pt.geopotentialMeters) &&
      Number.isFinite(pt.tempC) &&
      Number.isFinite(pt.pressureHpa) &&
      pt.geopotentialMeters >= -200 &&
      pt.geopotentialMeters <= 12000
  );

  const aboveGround = physicallyValid
    .filter((pt) => {
      if (surfPressure !== undefined && pt.pressureHpa > surfPressure + 8) return false;
      if (stationAlt !== undefined && pt.geopotentialMeters < stationAlt - 30) return false;
      return true;
    })
    .sort((a, b) => a.geopotentialMeters - b.geopotentialMeters);

  const filteredUndergroundCount = Math.max(0, physicallyValid.length - aboveGround.length);

  if (aboveGround.length === 0) {
    return {
      primaryIso0M: null,
      lowestCrossingM: null,
      allCoolingCrossingsM: [],
      hasSurfaceColdPoolInversion: false,
      hasElevatedWarmNose: false,
      warmNoseLayer: null,
      columnLapseRateCPer100m: null,
      wetBulbZeroFromColumnM: null,
      validLevelsCount: 0,
      filteredUndergroundCount,
      usedPressureRangeHpa: null,
      hypsometricCheckDiffM: null,
    };
  }

  // Hypsometric QA check between lowest and highest kept pressure levels
  let hypsometricCheckDiffM: number | null = null;
  if (aboveGround.length >= 2) {
    let hypsSum = 0;
    for (let i = 1; i < aboveGround.length; i++) {
      const a = aboveGround[i - 1];
      const b = aboveGround[i];
      hypsSum += computeHypsometricLayerMeters(
        a.pressureHpa,
        b.pressureHpa,
        a.tempC,
        b.tempC,
        a.relativeHumidityPct ?? 68,
        b.relativeHumidityPct ?? 68
      );
    }
    const actualDz =
      aboveGround[aboveGround.length - 1].geopotentialMeters - aboveGround[0].geopotentialMeters;
    hypsometricCheckDiffM = Math.round(Math.abs(hypsSum - actualDz));
  }

  // Column lapse rate from lowest free level up to ~700 hPa (or top level if higher)
  let columnLapseRateCPer100m: number | null = null;
  if (aboveGround.length >= 2) {
    const lowNode = aboveGround[0];
    const highRef =
      aboveGround.find((p) => p.pressureHpa <= 700 && p.geopotentialMeters - lowNode.geopotentialMeters >= 600) ??
      aboveGround[aboveGround.length - 1];
    const dz = highRef.geopotentialMeters - lowNode.geopotentialMeters;
    if (dz >= 300) {
      columnLapseRateCPer100m = Number((((highRef.tempC - lowNode.tempC) / dz) * 100).toFixed(2));
    }
  }

  // Build ordered column including surface node when it sits cleanly below first pressure level
  type ColumnNode = {
    pressureHpa: number;
    geopotentialMeters: number;
    tempC: number;
    relativeHumidityPct?: number;
    isSurface: boolean;
  };

  const column: ColumnNode[] = aboveGround.map((pt) => ({ ...pt, isSurface: false }));
  const hasSurfaceNode =
    stationAlt !== undefined &&
    typeof params.surfaceTempC === 'number' &&
    Number.isFinite(params.surfaceTempC) &&
    stationAlt < column[0].geopotentialMeters - 10;

  if (hasSurfaceNode) {
    const estSurfP =
      surfPressure ??
      Math.round(column[0].pressureHpa * Math.exp((column[0].geopotentialMeters - stationAlt!) / 8100));
    column.unshift({
      pressureHpa: estSurfP,
      geopotentialMeters: stationAlt!,
      tempC: params.surfaceTempC!,
      relativeHumidityPct: params.surfaceHumidityPct,
      isSurface: true,
    });
  }

  // Scan ALL bottom-to-top crossings across 0 °C
  const coolingCrossings: number[] = [];
  const warmingCrossings: Array<{ z: number; baseIdx: number }> = [];

  for (let i = 1; i < column.length; i++) {
    const lo = column[i - 1];
    const hi = column[i];
    if (lo.tempC > 0 && hi.tempC <= 0) {
      const zCross = interpolateIso0BetweenNodes(
        { pressureHpa: lo.pressureHpa, geopotentialMeters: lo.geopotentialMeters, val: lo.tempC },
        { pressureHpa: hi.pressureHpa, geopotentialMeters: hi.geopotentialMeters, val: hi.tempC }
      );
      coolingCrossings.push(Math.round(Math.max(0, Math.min(6000, zCross))));
    } else if (lo.tempC <= 0 && hi.tempC > 0) {
      const zWarm = interpolateIso0BetweenNodes(
        { pressureHpa: lo.pressureHpa, geopotentialMeters: lo.geopotentialMeters, val: lo.tempC },
        { pressureHpa: hi.pressureHpa, geopotentialMeters: hi.geopotentialMeters, val: hi.tempC }
      );
      warmingCrossings.push({ z: Math.round(Math.max(0, zWarm)), baseIdx: i });
    }
  }

  let hasSurfaceColdPoolInversion = false;
  let hasElevatedWarmNose = false;
  let warmNoseLayer: IsothermSoundingDiagnostics['warmNoseLayer'] = null;

  if (warmingCrossings.length > 0 && coolingCrossings.length > 0) {
    const firstWarm = warmingCrossings[0];
    if (firstWarm.baseIdx === 1 && column[0].isSurface && column[0].tempC <= 0) {
      hasSurfaceColdPoolInversion = true;
    } else {
      hasElevatedWarmNose = true;
      // Find peak >0 °C above warming crossing and subsequent cooling crossing
      let peakAltM = column[firstWarm.baseIdx].geopotentialMeters;
      let peakTempC = column[firstWarm.baseIdx].tempC;
      for (let k = firstWarm.baseIdx; k < column.length; k++) {
        if (column[k].tempC > peakTempC) {
          peakTempC = column[k].tempC;
          peakAltM = column[k].geopotentialMeters;
        }
        if (column[k].tempC <= 0) break;
      }
      const topCrossing = coolingCrossings[coolingCrossings.length - 1];
      warmNoseLayer = {
        baseAltM: firstWarm.z,
        peakAltM: Math.round(peakAltM),
        peakTempC: Number(peakTempC.toFixed(1)),
        topAltM: topCrossing,
      };
    }
  } else if (
    column[0].isSurface &&
    column[0].tempC <= 0 &&
    aboveGround.some((l) => l.tempC > 0)
  ) {
    hasSurfaceColdPoolInversion = true;
  }

  // Determine WMO primary 0 °C isotherm (highest permanent freezing crossing)
  let primaryIso0M: number | null = null;
  if (coolingCrossings.length > 0) {
    primaryIso0M = coolingCrossings[coolingCrossings.length - 1];
  } else {
    const top = column[column.length - 1];
    if (top.tempC > 0) {
      primaryIso0M = Math.round(Math.min(6000, top.geopotentialMeters + top.tempC / 0.0065));
    } else {
      // Entire column <= 0 °C down to lowest node
      const bottom = column[0];
      if (bottom.geopotentialMeters <= 120 && bottom.tempC <= 0) {
        primaryIso0M = 0;
      } else {
        const obsRate =
          columnLapseRateCPer100m !== null && columnLapseRateCPer100m < -0.35
            ? Math.min(0.0085, Math.max(0.0052, Math.abs(columnLapseRateCPer100m) / 100))
            : 0.0063;
        primaryIso0M = Math.round(Math.max(0, Math.min(6000, bottom.geopotentialMeters + bottom.tempC / obsRate)));
      }
    }
  }

  // Compute exact column Wet-Bulb 0 °C crossing when RH is available aloft
  let wetBulbZeroFromColumnM: number | null = null;
  const twNodes = column
    .filter((n) => typeof n.relativeHumidityPct === 'number' && Number.isFinite(n.relativeHumidityPct))
    .map((n) => ({
      pressureHpa: n.pressureHpa,
      geopotentialMeters: n.geopotentialMeters,
      twC: computeWetBulbTempC(n.tempC, n.relativeHumidityPct!),
    }));

  if (twNodes.length >= 2) {
    const twCrossings: number[] = [];
    for (let i = 1; i < twNodes.length; i++) {
      const lo = twNodes[i - 1];
      const hi = twNodes[i];
      if (lo.twC > 0 && hi.twC <= 0) {
        const zTw = interpolateIso0BetweenNodes(
          { pressureHpa: lo.pressureHpa, geopotentialMeters: lo.geopotentialMeters, val: lo.twC },
          { pressureHpa: hi.pressureHpa, geopotentialMeters: hi.geopotentialMeters, val: hi.twC }
        );
        twCrossings.push(Math.round(Math.max(0, Math.min(6000, zTw))));
      }
    }
    if (twCrossings.length > 0) {
      wetBulbZeroFromColumnM = twCrossings[twCrossings.length - 1];
    } else if (twNodes[0].twC <= 0 && primaryIso0M !== null) {
      // Entire column Tw <= 0 -> extrapolate downward symmetrically from bottom Tw
      const botTw = twNodes[0];
      if (botTw.geopotentialMeters <= 120) {
        wetBulbZeroFromColumnM = 0;
      } else {
        wetBulbZeroFromColumnM = Math.max(
          0,
          Math.min(primaryIso0M, Math.round(botTw.geopotentialMeters + botTw.twC / 0.0060))
        );
      }
    }
  }

  const lowestP = aboveGround[0].pressureHpa;
  const highestP = aboveGround[aboveGround.length - 1].pressureHpa;

  return {
    primaryIso0M,
    lowestCrossingM: coolingCrossings.length > 0 ? coolingCrossings[0] : null,
    allCoolingCrossingsM: coolingCrossings,
    hasSurfaceColdPoolInversion,
    hasElevatedWarmNose,
    warmNoseLayer,
    columnLapseRateCPer100m,
    wetBulbZeroFromColumnM,
    validLevelsCount: aboveGround.length,
    filteredUndergroundCount,
    usedPressureRangeHpa: `${lowestP}→${highestP} hPa`,
    hypsometricCheckDiffM,
  };
}

/**
 * Computes true free-atmosphere 0°C Isotherm (m ASL) from pressure-level radiosounding points.
 * Strictly filters out subterranean levels when surfacePressureHpa or stationAltitudeM is supplied.
 */
export function computeSoundingIsotherm0(
  levels: PressureLevelSoundingPoint[],
  surfaceTempC?: number,
  stationAltitudeM?: number,
  surfacePressureHpa?: number
): number | null {
  const diag = analyzeSoundingColumn({
    levels,
    surfaceTempC,
    stationAltitudeM,
    surfacePressureHpa,
  });
  return diag.primaryIso0M;
}

/**
 * Helper to extract PressureLevelSoundingPoint[] from an Open-Meteo hourly object at index `idx`
 * Supports full mandatory & significant levels: 1000, 950, 925, 900, 850, 800, 700, 600, 500 hPa
 * including optional relative humidity at each level.
 */
export function extractOpenMeteoSoundingAt(
  hourlyData: any,
  idx: number,
  modelSuffix: string = ''
): PressureLevelSoundingPoint[] {
  if (!hourlyData || idx < 0) return [];
  const suffix = modelSuffix ? `_${modelSuffix}` : '';
  const out: PressureLevelSoundingPoint[] = [];
  for (const p of SOUNDING_PRESSURES_HPA) {
    const z = hourlyData[`geopotential_height_${p}hPa${suffix}`]?.[idx];
    const t = hourlyData[`temperature_${p}hPa${suffix}`]?.[idx];
    const rh = hourlyData[`relative_humidity_${p}hPa${suffix}`]?.[idx];
    if (typeof z === 'number' && Number.isFinite(z) && typeof t === 'number' && Number.isFinite(t)) {
      out.push({
        pressureHpa: p,
        geopotentialMeters: z,
        tempC: t,
        relativeHumidityPct: typeof rh === 'number' && Number.isFinite(rh) ? rh : undefined,
      });
    }
  }
  return out;
}

/**
 * Finds 0 °C crossing across a multi-elevation terrain DEM surface ladder (e.g. resort 100 m steps).
 */
export function computeElevationLadderIso0(
  ladder: ElevationLadderPoint[] | undefined
): number | null {
  if (!ladder || ladder.length < 2) return null;
  const sorted = [...ladder]
    .filter((pt) => Number.isFinite(pt.altitudeM) && Number.isFinite(pt.tempC))
    .sort((a, b) => a.altitudeM - b.altitudeM);
  if (sorted.length < 2) return null;

  for (let i = sorted.length - 1; i >= 1; i--) {
    const hi = sorted[i];
    const lo = sorted[i - 1];
    if (lo.tempC > 0 && hi.tempC <= 0) {
      const span = lo.tempC - hi.tempC;
      const ratio = span > 0.01 ? lo.tempC / span : 0.5;
      return Math.round(Math.max(0, lo.altitudeM + ratio * (hi.altitudeM - lo.altitudeM)));
    }
  }
  return null;
}

function weightedMedianAndStats(
  items: Array<{ value: number; weight: number }>
): {
  consensus: number;
  inliers: Array<{ value: number; weight: number; isOutlier: boolean }>;
  minM: number;
  maxM: number;
  stdDevM: number;
} {
  const sorted = [...items].sort((a, b) => a.value - b.value);
  const vals = sorted.map((s) => s.value);
  const mid = Math.floor(vals.length / 2);
  const rawMedian =
    vals.length % 2 === 1 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;

  const absDevs = vals.map((v) => Math.abs(v - rawMedian)).sort((a, b) => a - b);
  const mad =
    absDevs.length % 2 === 1
      ? absDevs[Math.floor(absDevs.length / 2)]
      : (absDevs[Math.floor(absDevs.length / 2) - 1] + absDevs[Math.floor(absDevs.length / 2)]) / 2;

  // Threshold: reject genuine outliers (> max(350 m, 2.5 * 1.4826 * MAD)) when at least 3 models exist
  const threshold = Math.max(350, 2.5 * 1.4826 * mad);
  const tagged = items.map((it) => ({
    ...it,
    isOutlier: items.length >= 3 && Math.abs(it.value - rawMedian) > threshold,
  }));

  const kept = tagged.filter((t) => !t.isOutlier);
  const active = kept.length >= 2 ? kept : tagged;

  let wSum = 0;
  let vSum = 0;
  for (const item of active) {
    vSum += item.value * item.weight;
    wSum += item.weight;
  }
  const consensus = Math.round(wSum > 0 ? vSum / wSum : rawMedian);
  const activeVals = active.map((a) => a.value);
  const mean = activeVals.reduce((a, b) => a + b, 0) / activeVals.length;
  const variance =
    activeVals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / activeVals.length;

  return {
    consensus,
    inliers: tagged,
    minM: Math.min(...activeVals),
    maxM: Math.max(...activeVals),
    stdDevM: Math.round(Math.sqrt(variance)),
  };
}

/**
 * Reconciles a single model's sounding 0 °C isotherm with its native freezing_level_height.
 * Respects surface cold pools / elevated warm noses while preventing coarse underground artifacts.
 */
export function reconcileSingleModelIso0(params: {
  stationAltitude: number;
  surfaceTempC: number;
  surfacePressureHpa?: number;
  nativeFlhM: number | null;
  soundingLevels: PressureLevelSoundingPoint[];
}): {
  iso0M: number | null;
  soundingDiag: IsothermSoundingDiagnostics;
} {
  const diag = analyzeSoundingColumn({
    levels: params.soundingLevels,
    surfaceTempC: params.surfaceTempC,
    stationAltitudeM: params.stationAltitude,
    surfacePressureHpa: params.surfacePressureHpa,
  });
  const flh =
    params.nativeFlhM !== null &&
    Number.isFinite(params.nativeFlhM) &&
    params.nativeFlhM >= 0
      ? Math.round(Math.min(6000, params.nativeFlhM))
      : null;
  const snd = diag.primaryIso0M;

  if (snd !== null && flh !== null) {
    // Reject freezing_level_height artifacts on high mountains when ground & all aloft levels are clearly sub-zero
    if (
      params.surfaceTempC <= -2.0 &&
      snd < params.stationAltitude - 200 &&
      flh > params.stationAltitude - 150 &&
      !diag.hasSurfaceColdPoolInversion &&
      !diag.hasElevatedWarmNose
    ) {
      return { iso0M: snd, soundingDiag: diag };
    }
    // If radiosonde detects an elevated warm nose or cold-pool inversion that coarse FLH misses (> 350 m drop)
    if ((diag.hasElevatedWarmNose || diag.hasSurfaceColdPoolInversion) && snd - flh > 300) {
      return { iso0M: snd, soundingDiag: diag };
    }
    // If FLH is clearly below sounding during a coarse-model cold-pool trap (> 350 m below sounding)
    if (snd - flh > 350 && snd > params.stationAltitude + 250) {
      return { iso0M: snd, soundingDiag: diag };
    }
    // When sounding has fine resolution (>= 4 above-ground levels including 950/900/800), weight sounding strongly (65/35)
    const sndWeight = diag.validLevelsCount >= 5 ? 0.65 : 0.48;
    return {
      iso0M: Math.round(snd * sndWeight + flh * (1 - sndWeight)),
      soundingDiag: diag,
    };
  }

  return { iso0M: snd ?? flh, soundingDiag: diag };
}

/**
 * Runs a full multi-method atmospheric, thermodynamic and multi-model consensus analysis
 * for the 0 °C isotherm, Wet-Bulb 0 °C (Tw=0 °C), LPN, and LTN at ANY location worldwide.
 */
export function analyzeIsotherm0MultiMethod(params: {
  stationAltitude: number;
  temperature: number;
  relativeHumidity?: number;
  precipitationMm?: number;
  cloudCoverPct?: number;
  surfacePressureHpa?: number;
  modelFreezingHeight?: number | null;
  soundingLevels?: PressureLevelSoundingPoint[];
  elevationLadder?: ElevationLadderPoint[];
  isValleyEnclosed?: boolean;
  windSpeedKmh?: number | null;
  windDirectionDeg?: number | null;
  latitude?: number | null;
  isDay?: boolean | null;
  worldZoneLabel?: string;
  spatialZones?: SpatialZoneProbeInput[];
  neighborValleys?: NeighborValleyIsotherm[];
  modelCandidates?: Array<{
    modelId: string;
    modelName: string;
    resolutionLabel?: string;
    weight?: number;
    surfaceTempC?: number | null;
    rawGridTempC?: number | null;
    nativeGridElevationM?: number | null;
    surfacePressureHpa?: number | null;
    nativeFlhM?: number | null;
    soundingLevels?: PressureLevelSoundingPoint[];
  }>;
}): IsothermMultiAnalysisReport {
  const alt = Math.max(0, Math.round(params.stationAltitude || 0));
  const temp = Number.isFinite(params.temperature) ? params.temperature : 0;
  const rh = Math.max(10, Math.min(100, Math.round(params.relativeHumidity ?? 68)));
  const precip = Math.max(0, params.precipitationMm ?? 0);
  const cloud = params.cloudCoverPct;
  const isEnclosed = params.isValleyEnclosed ?? (alt > 350 && alt < 1600);

  // 1. Primary Sounding Analysis
  const primarySoundingDiag = analyzeSoundingColumn({
    levels: params.soundingLevels || [],
    surfaceTempC: temp,
    stationAltitudeM: alt,
    surfaceHumidityPct: rh,
    surfacePressureHpa: params.surfacePressureHpa,
  });

  // 2. Terrain DEM Multi-Elevation Ladder crossing (when available, e.g. Mountain 100 m bands)
  const terrainLadderIso0M = computeElevationLadderIso0(params.elevationLadder);

  // 3. Theoretical Surface Formulas (Calibrated & OACI standard)
  const calibratedLrPerM = computeHumidityCalibratedLapseRate(rh, precip, temp, cloud);
  const calibratedLapseCPer100m = Number((calibratedLrPerM * 100).toFixed(2));
  const calibratedSurfaceIso0M = Math.round(
    Math.max(0, Math.min(6000, alt + temp / calibratedLrPerM))
  );
  const standardOaciIso0M = Math.round(Math.max(0, Math.min(6000, alt + temp / 0.0065)));

  // 4. Multi-Model NWP Per-Model Evaluation & MAD Outlier Rejection
  const modelBreakdown: IsothermModelEstimate[] = [];
  const candidateStatsList: Array<{ idx: number; value: number; weight: number }> = [];

  for (const cand of params.modelCandidates || []) {
    const mLevels = cand.soundingLevels || [];
    const mSurfTemp =
      typeof cand.surfaceTempC === 'number' && Number.isFinite(cand.surfaceTempC)
        ? cand.surfaceTempC
        : temp;
    const mFlh =
      typeof cand.nativeFlhM === 'number' && Number.isFinite(cand.nativeFlhM) && cand.nativeFlhM >= 0
        ? Math.round(Math.min(6000, cand.nativeFlhM))
        : null;
    const { iso0M: rawModelIso, soundingDiag } = reconcileSingleModelIso0({
      stationAltitude: alt,
      surfaceTempC: mSurfTemp,
      surfacePressureHpa: cand.surfacePressureHpa ?? params.surfacePressureHpa,
      nativeFlhM: mFlh,
      soundingLevels: mLevels,
    });

    // High-resolution surface-only models (e.g. Météo-France AROME HD 1.3 km) lack upper-air pressure levels/FLH
    // in Open-Meteo; reconstruct their local 0°C level from their native 1.3 km grid T2m + grid elevation.
    let iso0M = rawModelIso;
    let isGridSurfaceColdPool = false;
    if (
      iso0M === null &&
      typeof cand.rawGridTempC === 'number' &&
      Number.isFinite(cand.rawGridTempC) &&
      typeof cand.nativeGridElevationM === 'number' &&
      Number.isFinite(cand.nativeGridElevationM)
    ) {
      iso0M = Math.max(
        0,
        Math.min(6000, Math.round(cand.nativeGridElevationM + cand.rawGridTempC / calibratedLrPerM))
      );
      if (
        cand.rawGridTempC <= 0.3 &&
        primarySoundingDiag.primaryIso0M !== null &&
        cand.nativeGridElevationM < primarySoundingDiag.primaryIso0M - 200
      ) {
        isGridSurfaceColdPool = true;
      }
    }

    const rowIdx = modelBreakdown.length;
    const weight = cand.weight ?? 1.0;
    modelBreakdown.push({
      modelId: cand.modelId,
      modelName: cand.modelName,
      resolutionLabel: cand.resolutionLabel,
      soundingIso0M: soundingDiag.primaryIso0M,
      nativeFlhM: mFlh,
      reconciledIso0M: iso0M,
      surfaceTempC:
        typeof cand.surfaceTempC === 'number' && Number.isFinite(cand.surfaceTempC)
          ? Number(cand.surfaceTempC.toFixed(1))
          : null,
      surfacePressureHpa:
        typeof cand.surfacePressureHpa === 'number' && Number.isFinite(cand.surfacePressureHpa)
          ? Math.round(cand.surfacePressureHpa)
          : null,
      validSoundingLevels: soundingDiag.validLevelsCount,
      hasWarmNose: soundingDiag.hasElevatedWarmNose,
      hasSurfaceInversion: soundingDiag.hasSurfaceColdPoolInversion || isGridSurfaceColdPool,
      isOutlier: false,
      weight,
    });

    if (iso0M !== null && !isGridSurfaceColdPool) {
      candidateStatsList.push({ idx: rowIdx, value: iso0M, weight });
    }
  }

  let consensusModelsIso0M: number | null = null;
  let spreadMinM: number | null = null;
  let spreadMaxM: number | null = null;
  let spreadWidthM: number | null = null;
  let stdDevM: number | null = null;
  let inlierCount = candidateStatsList.length;

  if (candidateStatsList.length > 0) {
    const stats = weightedMedianAndStats(candidateStatsList);
    consensusModelsIso0M = stats.consensus;
    spreadMinM = stats.minM;
    spreadMaxM = stats.maxM;
    spreadWidthM = stats.maxM - stats.minM;
    stdDevM = stats.stdDevM;
    inlierCount = stats.inliers.filter((i) => !i.isOutlier).length;
    stats.inliers.forEach((entry, k) => {
      const targetRowIdx = candidateStatsList[k].idx;
      modelBreakdown[targetRowIdx].isOutlier = entry.isOutlier;
    });
  }

  // 5. Reconcile Primary Sounding + Primary Model FLH + Multi-Model Consensus + Terrain Ladder
  const primaryModelFlh =
    typeof params.modelFreezingHeight === 'number' &&
    Number.isFinite(params.modelFreezingHeight) &&
    params.modelFreezingHeight >= 0
      ? Math.round(Math.min(6000, params.modelFreezingHeight))
      : null;

  const primaryReconciled = reconcileSingleModelIso0({
    stationAltitude: alt,
    surfaceTempC: temp,
    surfacePressureHpa: params.surfacePressureHpa,
    nativeFlhM: primaryModelFlh,
    soundingLevels: params.soundingLevels || [],
  });

  const warmNoseDetected =
    primarySoundingDiag.hasElevatedWarmNose ||
    modelBreakdown.some((m) => !m.isOutlier && m.hasWarmNose);
  const surfaceInversionDetected =
    primarySoundingDiag.hasSurfaceColdPoolInversion ||
    modelBreakdown.some((m) => !m.isOutlier && m.hasSurfaceInversion) ||
    (temp <= 1.2 &&
      (consensusModelsIso0M ?? primarySoundingDiag.primaryIso0M ?? 0) > alt + 380);

  let finalIso0M = calibratedSurfaceIso0M;
  let dominantMethodLabel = 'Thermodynamique calibrée HR/Nuages (repli)';

  if (consensusModelsIso0M !== null && primarySoundingDiag.primaryIso0M !== null) {
    if (terrainLadderIso0M !== null && Math.abs(terrainLadderIso0M - consensusModelsIso0M) <= 350 && !warmNoseDetected) {
      finalIso0M = Math.round(
        consensusModelsIso0M * 0.55 +
          primarySoundingDiag.primaryIso0M * 0.25 +
          terrainLadderIso0M * 0.2
      );
      dominantMethodLabel = 'Consensus Multi-Modèles NWP + Radiosondage + Profil MNT';
    } else {
      finalIso0M = Math.round(consensusModelsIso0M * 0.72 + primarySoundingDiag.primaryIso0M * 0.28);
      dominantMethodLabel =
        modelBreakdown.length >= 3
          ? `Consensus Multi-Modèles (${inlierCount} modèles) & Radiosondage`
          : 'Radiosondage multi-niveaux & NWP';
    }
  } else if (consensusModelsIso0M !== null) {
    finalIso0M = consensusModelsIso0M;
    dominantMethodLabel = `Consensus Multi-Modèles (${inlierCount} modèles)`;
  } else if (primaryReconciled.iso0M !== null) {
    finalIso0M = primaryReconciled.iso0M;
    dominantMethodLabel =
      primarySoundingDiag.primaryIso0M !== null
        ? `Radiosondage libre (${primarySoundingDiag.usedPressureRangeHpa})`
        : 'Hauteur de gel NWP native';
  } else if (terrainLadderIso0M !== null) {
    finalIso0M = terrainLadderIso0M;
    dominantMethodLabel = 'Profil altimétrique MNT';
  }

  finalIso0M = Math.max(0, Math.min(6000, Math.round(finalIso0M)));

  // 6. Wet-Bulb Zero (Tw = 0 °C), LPN (Nominal + Isothermie), LTN
  let wetBulbZeroM = calculateWetBulbZero(finalIso0M, temp, rh, alt);
  if (
    primarySoundingDiag.wetBulbZeroFromColumnM !== null &&
    primarySoundingDiag.wetBulbZeroFromColumnM <= finalIso0M
  ) {
    // Blend exact column Tw=0 °C with surface-guarded psychometric Tw=0 °C
    wetBulbZeroM = Math.round(
      primarySoundingDiag.wetBulbZeroFromColumnM * 0.7 + wetBulbZeroM * 0.3
    );
  }
  wetBulbZeroM = Math.max(0, Math.min(finalIso0M, wetBulbZeroM));

  const lpnNominalM = calculateSnowRainLimit(finalIso0M, wetBulbZeroM, 0, temp, alt, isEnclosed);
  const lpnActiveM = calculateSnowRainLimit(finalIso0M, wetBulbZeroM, precip, temp, alt, isEnclosed);
  const isothermieDropM = Math.max(0, lpnNominalM - lpnActiveM);
  const ltnM = calculateGroundSnowLimit(lpnActiveM, finalIso0M);

  // 7. Confidence score & honest meteorological notes
  let confidencePct = 58;
  if (inlierCount >= 4) confidencePct += 24;
  else if (inlierCount >= 2) confidencePct += 15;
  else if (primarySoundingDiag.validLevelsCount >= 4) confidencePct += 10;

  if (spreadWidthM !== null) {
    if (spreadWidthM <= 150) confidencePct += 12;
    else if (spreadWidthM <= 300) confidencePct += 6;
    else if (spreadWidthM >= 600) confidencePct -= 16;
    else if (spreadWidthM >= 450) confidencePct -= 8;
  }
  if (primarySoundingDiag.validLevelsCount >= 6) confidencePct += 4;
  if (warmNoseDetected) confidencePct -= 6;
  confidencePct = Math.max(42, Math.min(98, Math.round(confidencePct)));

  const confidenceLabel: IsothermMultiAnalysisReport['confidenceLabel'] =
    confidencePct >= 86
      ? 'Très élevée'
      : confidencePct >= 72
      ? 'Élevée'
      : confidencePct >= 58
      ? 'Modérée'
      : 'Contraste marqué';

  const warmNoseLayer = primarySoundingDiag.warmNoseLayer;
  const warmNoseSummary = warmNoseLayer
    ? `Nez chaud d'altitude (+${warmNoseLayer.peakTempC} °C vers ${warmNoseLayer.peakAltM} m) entre deux couches négatives (${warmNoseLayer.baseAltM} m → ${warmNoseLayer.topAltM} m).`
    : warmNoseDetected
    ? "Stratification avec poche tiède en moyenne troposphère (subsidence) : croisement 0 °C retenu au niveau supérieur permanent."
    : null;

  const diagnosticNotes: string[] = [];
  if (primarySoundingDiag.filteredUndergroundCount > 0) {
    diagnosticNotes.push(
      `${primarySoundingDiag.filteredUndergroundCount} niveau(x) isobare(s) souterrain(s) (> ${
        params.surfacePressureHpa ? Math.round(params.surfacePressureHpa) : 'Psol'
      } hPa) exclu(s) du sondage.`
    );
  }
  if (surfaceInversionDetected) {
    diagnosticNotes.push(
      `Inversion thermique en basse couche : air froid au sol (${temp.toFixed(1)} °C à ${alt} m) sous une masse d'air libre à 0 °C vers ${finalIso0M} m.`
    );
  }
  if (warmNoseSummary) {
    diagnosticNotes.push(warmNoseSummary);
  }
  if (spreadWidthM !== null && inlierCount >= 2) {
    diagnosticNotes.push(
      `Dispersion inter-modèles maîtrisée : ${spreadMinM}–${spreadMaxM} m (±${stdDevM ?? 0} m sur ${inlierCount} modèle${
        inlierCount > 1 ? 's' : ''
      }).`
    );
  }
  if (isothermieDropM >= 100) {
    diagnosticNotes.push(
      `Effet d'isothermie actif (-${isothermieDropM} m sous ${precip.toFixed(1)} mm/h) abaissant la LPN à ${lpnActiveM} m.`
    );
  }

  // 8. Valley, slope aspect & windward/leeward spatial differentiation of the 0 °C isotherm
  const toCardinalFrLocal = (deg: number): string => {
    const dirs = ['Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest', 'Ouest', 'Nord-Ouest'];
    return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
  };

  const spatialZones = params.spatialZones || [];
  const pValley = spatialZones.find((z) => z.role === 'valley_floor');
  const pNorth = spatialZones.find((z) => z.role === 'sector_north');
  const pSouth = spatialZones.find((z) => z.role === 'sector_south');
  const pWest = spatialZones.find((z) => z.role === 'sector_west');
  const pEast = spatialZones.find((z) => z.role === 'sector_east');

  const zoneIsotherms: IsothermZoneEstimate[] = [];

  // 8a. Synoptic / free-air reference
  zoneIsotherms.push({
    id: 'synoptique',
    zoneName: 'Massif ouvert & crêtes (référence)',
    zoneType: 'SYNOPTIQUE',
    iso0M: finalIso0M,
    lpnM: lpnActiveM,
    deltaVsSynopticM: 0,
    localTempRefC: Number(temp.toFixed(1)),
    exposureNote: 'Atmosphère libre / altitude de référence',
    mechanismSummary:
      'Niveau 0 °C en air libre (consensus multi-modèles et radiosondage), avant effets locaux de confinement ou d’exposition.',
    tone: 'neutral',
  });

  // 8b. Enclosed / narrow valley floor (cold-air pooling + latent-heat isothermie)
  let valleyProbeShiftM = 0;
  if (pValley && typeof pValley.tempC === 'number' && Number.isFinite(pValley.tempC)) {
    const expectedValleyT = temp + (alt - pValley.altitudeM) * calibratedLrPerM;
    const tempDiff = pValley.tempC - expectedValleyT;
    valleyProbeShiftM = Math.max(-420, Math.min(140, Math.round(tempDiff / calibratedLrPerM)));
  }
  const valleyPrecipIsoDrop =
    precip >= 0.4 ? Math.round(Math.min(340, (isEnclosed ? 125 : 70) + precip * 34)) : 0;
  let valleyInversionDrop = 0;
  if (surfaceInversionDetected) {
    if (
      primarySoundingDiag.lowestCrossingM !== null &&
      primarySoundingDiag.lowestCrossingM < finalIso0M - 120
    ) {
      valleyInversionDrop = Math.max(-520, primarySoundingDiag.lowestCrossingM - finalIso0M);
    } else {
      valleyInversionDrop = -Math.round(isEnclosed ? 210 : 140);
    }
  }
  const valleyBaseBias = isEnclosed ? -75 : -40;
  const rawValleyDelta =
    valleyProbeShiftM < 0
      ? Math.round(valleyProbeShiftM * 0.75) - valleyPrecipIsoDrop + Math.round(valleyInversionDrop * 0.45) + valleyBaseBias
      : valleyBaseBias - valleyPrecipIsoDrop + valleyInversionDrop + Math.round(valleyProbeShiftM * 0.35);
  const clampedValleyDelta = Math.max(-560, Math.min(110, rawValleyDelta));
  const valleyIso0M = Math.max(0, Math.min(6000, finalIso0M + clampedValleyDelta));
  const valleyDeltaReal = valleyIso0M - finalIso0M;
  const valleyLpnM = Math.max(
    0,
    Math.min(valleyIso0M, lpnActiveM + valleyDeltaReal - (precip >= 0.4 && isEnclosed ? 60 : 0))
  );

  const valleyReasons: string[] = [];
  if (valleyPrecipIsoDrop > 0) {
    valleyReasons.push(`isothermie renforcée en vallée étroite sous ${precip.toFixed(1)} mm/h`);
  }
  if (surfaceInversionDetected) {
    valleyReasons.push("lac d'air froid piégé par inversion thermique");
  }
  if (pValley && typeof pValley.tempC === 'number') {
    valleyReasons.push(
      `sonde vallée ${pValley.tempC > 0 ? '+' : ''}${pValley.tempC.toFixed(1)} °C à ${pValley.altitudeM} m`
    );
  }
  if (valleyReasons.length === 0) {
    valleyReasons.push(
      isEnclosed
        ? 'confinement orographique en fond de vallée abrité du brassage'
        : 'drainage nocturne et moindre brassage en fond de vallée'
    );
  }

  zoneIsotherms.push({
    id: 'vallee-encaissee',
    zoneName: isEnclosed ? 'Vallée étroite / fond encaissé' : 'Fond de vallée / cuvette abritée',
    zoneType: 'VALLEE_ENCAISSEE',
    iso0M: valleyIso0M,
    lpnM: valleyLpnM,
    deltaVsSynopticM: valleyDeltaReal,
    localTempRefC: pValley?.tempC ?? null,
    exposureNote: pValley ? `Réf. fond à ${pValley.altitudeM} m` : 'Fonds abrités',
    mechanismSummary: `${valleyReasons.join(' · ')}.`,
    tone: valleyDeltaReal <= -80 ? 'cold' : valleyDeltaReal >= 80 ? 'warm' : 'neutral',
  });

  // 8c. Shaded North / Ubac slope vs Sunny South / Adret slope
  const effectiveCloud = typeof cloud === 'number' && Number.isFinite(cloud) ? cloud : 45;
  const sunClarity = Math.max(0.18, 1 - effectiveCloud / 120);
  const dayFactor = params.isDay === false ? 0.52 : 1.0;
  const nsTempGradient =
    pNorth && pSouth && typeof pNorth.tempC === 'number' && typeof pSouth.tempC === 'number'
      ? pNorth.tempC - pSouth.tempC
      : 0;
  const nsSpatialShiftM = Math.max(
    -170,
    Math.min(110, Math.round((nsTempGradient * 0.55) / calibratedLrPerM))
  );

  const ubacDeltaTarget = Math.max(
    -320,
    Math.min(
      -40,
      -Math.round((85 + (isEnclosed ? 25 : 0)) * sunClarity * dayFactor + 35) +
        Math.min(0, nsSpatialShiftM)
    )
  );
  const ubacIso0M = Math.max(0, Math.min(6000, finalIso0M + ubacDeltaTarget));
  const ubacDeltaReal = ubacIso0M - finalIso0M;
  const ubacLpnM = Math.max(0, Math.min(ubacIso0M, lpnActiveM + ubacDeltaReal));

  zoneIsotherms.push({
    id: 'ubac-nord',
    zoneName: 'Versants Nord / Ubac (ombragés)',
    zoneType: 'UBAC_OMBRE',
    iso0M: ubacIso0M,
    lpnM: ubacLpnM,
    deltaVsSynopticM: ubacDeltaReal,
    localTempRefC: pNorth?.tempC ?? Number((temp - 0.8).toFixed(1)),
    exposureNote: 'Exposition N / NE / NO · peu de rayonnement',
    mechanismSummary: `Déficit radiatif à l’ombre (${Math.round(effectiveCloud)}% nébulosité) préservant le gel et la neige sèche plus bas${
      pNorth && typeof pNorth.tempC === 'number'
        ? ` (secteur Nord ${pNorth.tempC > 0 ? '+' : ''}${pNorth.tempC.toFixed(1)} °C)`
        : ''
    }.`,
    tone: ubacDeltaReal <= -60 ? 'cold' : 'neutral',
  });

  const adretRadiativeDelta = Math.round(
    (params.isDay === false ? 35 : 145) * sunClarity + 35
  );
  const adretDeltaTarget = Math.max(
    35,
    Math.min(340, adretRadiativeDelta + Math.max(0, -nsSpatialShiftM))
  );
  const adretIso0M = Math.max(0, Math.min(6000, finalIso0M + adretDeltaTarget));
  const adretDeltaReal = adretIso0M - finalIso0M;
  const adretLpnM = Math.max(0, Math.min(adretIso0M, lpnActiveM + Math.round(adretDeltaReal * 0.72)));

  zoneIsotherms.push({
    id: 'adret-sud',
    zoneName: 'Versants Sud / Adret (ensoleillés)',
    zoneType: 'ADRET_SOLEIL',
    iso0M: adretIso0M,
    lpnM: adretLpnM,
    deltaVsSynopticM: adretDeltaReal,
    localTempRefC: pSouth?.tempC ?? Number((temp + 1.0).toFixed(1)),
    exposureNote: 'Exposition S / SE / SO · fort réchauffement diurne',
    mechanismSummary: `${
      params.isDay === false
        ? 'Inertie thermique des pentes sud avant le regel nocturne complet'
        : `Apport solaire direct en adret (${Math.round(effectiveCloud)}% nébulosité) relevant la limite de fonte en surface`
    }${
      pSouth && typeof pSouth.tempC === 'number'
        ? ` (secteur Sud ${pSouth.tempC > 0 ? '+' : ''}${pSouth.tempC.toFixed(1)} °C)`
        : ''
    }.`,
    tone: adretDeltaReal >= 70 ? 'warm' : 'neutral',
  });

  // 8d. Windward orographic blocking vs Leeward Foehn effect (or East/West spatial gradient)
  const wSpeed = typeof params.windSpeedKmh === 'number' && Number.isFinite(params.windSpeedKmh) ? params.windSpeedKmh : null;
  const wDir = typeof params.windDirectionDeg === 'number' && Number.isFinite(params.windDirectionDeg) ? params.windDirectionDeg : null;

  if (wSpeed !== null && wDir !== null && wSpeed >= 10) {
    const windCard = toCardinalFrLocal(wDir);
    const leeCard = toCardinalFrLocal((wDir + 180) % 360);
    const isZonal = Math.abs(Math.sin((wDir * Math.PI) / 180)) >= Math.abs(Math.cos((wDir * Math.PI) / 180));
    const windProbe = isZonal ? (Math.sin((wDir * Math.PI) / 180) < 0 ? pWest : pEast) : (Math.cos((wDir * Math.PI) / 180) > 0 ? pNorth : pSouth);
    const leeProbe = isZonal ? (Math.sin((wDir * Math.PI) / 180) < 0 ? pEast : pWest) : (Math.cos((wDir * Math.PI) / 180) > 0 ? pSouth : pNorth);

    const crossTempDiff =
      windProbe?.tempC !== null && windProbe?.tempC !== undefined && leeProbe?.tempC !== null && leeProbe?.tempC !== undefined
        ? leeProbe.tempC - windProbe.tempC
        : 0;

    const windwardDrop = -Math.round(
      Math.min(240, Math.max(50, wSpeed * 2.4 + (precip >= 0.3 ? 55 : 20) + (crossTempDiff > 0.5 ? 25 : 0)))
    );
    const windwardIso0M = Math.max(0, Math.min(6000, finalIso0M + windwardDrop));
    const windwardDelta = windwardIso0M - finalIso0M;
    const windwardLpnM = Math.max(0, Math.min(windwardIso0M, lpnActiveM + windwardDelta));

    zoneIsotherms.push({
      id: 'secteur-au-vent',
      zoneName: `Vallées au vent (secteur ${windCard})`,
      zoneType: 'AU_VENT_BLOCAGE',
      iso0M: windwardIso0M,
      lpnM: windwardLpnM,
      deltaVsSynopticM: windwardDelta,
      localTempRefC: windProbe?.tempC ?? null,
      exposureNote: `Flux ${windCard} (${Math.round(wSpeed)} km/h) · ascendance forcée`,
      mechanismSummary: `Blocage orographique au vent du massif (${windCard}) : soulèvement humide refroidissant la masse d'air et abaissant la neige.`,
      tone: 'cold',
    });

    const leewardRise = Math.round(
      Math.min(360, Math.max(70, wSpeed * 3.1 + (crossTempDiff > 0 ? crossTempDiff * 85 : 0)))
    );
    const leewardIso0M = Math.max(0, Math.min(6000, finalIso0M + leewardRise));
    const leewardDelta = leewardIso0M - finalIso0M;
    const leewardLpnM = Math.max(0, Math.min(leewardIso0M, lpnActiveM + Math.round(leewardDelta * 0.85)));

    zoneIsotherms.push({
      id: 'secteur-sous-le-vent',
      zoneName: `Vallées sous le vent / Foehn (${leeCard})`,
      zoneType: 'SOUS_LE_VENT_FOEHN',
      iso0M: leewardIso0M,
      lpnM: leewardLpnM,
      deltaVsSynopticM: leewardDelta,
      localTempRefC: leeProbe?.tempC ?? null,
      exposureNote: `Abri ${leeCard} · subsidence sèche`,
      mechanismSummary: `Compression adiabatique sous le vent (${leeCard}) : assèchement et réchauffement par effet de Foehn relevant nettement l'isotherme 0 °C.`,
      tone: 'warm',
    });
  } else if (pWest && pEast && pWest.tempC !== null && pEast.tempC !== null) {
    const ewDiff = pEast.tempC - pWest.tempC;
    const westShift = Math.max(-180, Math.min(180, Math.round((-ewDiff * 0.5) / calibratedLrPerM))) - 35;
    const eastShift = Math.max(-180, Math.min(180, Math.round((ewDiff * 0.5) / calibratedLrPerM))) + 35;
    const westIso = Math.max(0, Math.min(6000, finalIso0M + westShift));
    const eastIso = Math.max(0, Math.min(6000, finalIso0M + eastShift));
    zoneIsotherms.push({
      id: 'secteur-ouest',
      zoneName: 'Vallées côté Ouest du massif',
      zoneType: westShift <= 0 ? 'AU_VENT_BLOCAGE' : 'SOUS_LE_VENT_FOEHN',
      iso0M: westIso,
      lpnM: Math.max(0, Math.min(westIso, lpnActiveM + (westIso - finalIso0M))),
      deltaVsSynopticM: westIso - finalIso0M,
      localTempRefC: pWest.tempC,
      exposureNote: `Sonde Ouest à ${pWest.altitudeM} m`,
      mechanismSummary: `Gradient horizontal mesuré côté Ouest (${pWest.tempC > 0 ? '+' : ''}${pWest.tempC.toFixed(1)} °C) avec vent faible en crête.`,
      tone: westIso - finalIso0M <= -50 ? 'cold' : westIso - finalIso0M >= 50 ? 'warm' : 'neutral',
    });
    zoneIsotherms.push({
      id: 'secteur-est',
      zoneName: 'Vallées côté Est du massif',
      zoneType: eastShift >= 0 ? 'SOUS_LE_VENT_FOEHN' : 'AU_VENT_BLOCAGE',
      iso0M: eastIso,
      lpnM: Math.max(0, Math.min(eastIso, lpnActiveM + (eastIso - finalIso0M))),
      deltaVsSynopticM: eastIso - finalIso0M,
      localTempRefC: pEast.tempC,
      exposureNote: `Sonde Est à ${pEast.altitudeM} m`,
      mechanismSummary: `Gradient horizontal mesuré côté Est (${pEast.tempC > 0 ? '+' : ''}${pEast.tempC.toFixed(1)} °C) selon l’abri local.`,
      tone: eastIso - finalIso0M >= 50 ? 'warm' : eastIso - finalIso0M <= -50 ? 'cold' : 'neutral',
    });
  }

  const zoneSpreadMinM = Math.min(...zoneIsotherms.map((z) => z.iso0M));
  const zoneSpreadMaxM = Math.max(...zoneIsotherms.map((z) => z.iso0M));

  if (zoneSpreadMaxM - zoneSpreadMinM >= 100) {
    diagnosticNotes.push(
      `Écart géographique selon les vallées et versants : de ${zoneSpreadMinM} m (vallées abritées / ubacs) à ${zoneSpreadMaxM} m (adrets / vallées foehnées).`
    );
  }

  const neighborValleys = (params.neighborValleys || []).map((nv) => ({
    ...nv,
    deltaVsHereM: nv.iso0M - finalIso0M,
  }));

  return {
    finalIso0M,
    wetBulbZeroM,
    lpnNominalM,
    lpnActiveM,
    ltnM,
    isothermieDropM,
    confidencePct,
    confidenceLabel,
    dominantMethodLabel,
    worldZoneLabel: params.worldZoneLabel,
    consensusModelsIso0M,
    soundingPrimaryIso0M: primarySoundingDiag.primaryIso0M,
    terrainLadderIso0M,
    calibratedSurfaceIso0M,
    standardOaciIso0M,
    calibratedLapseCPer100m,
    observedColumnLapseCPer100m: primarySoundingDiag.columnLapseRateCPer100m,
    modelCount: modelBreakdown.length,
    inlierCount,
    spreadMinM,
    spreadMaxM,
    spreadWidthM,
    stdDevM,
    hasSurfaceInversion: surfaceInversionDetected,
    hasElevatedWarmNose: warmNoseDetected,
    warmNoseSummary,
    lowestCrossingM: primarySoundingDiag.lowestCrossingM,
    hypsometricDeltaM: primarySoundingDiag.hypsometricCheckDiffM,
    diagnosticNotes,
    modelBreakdown,
    zoneIsotherms,
    zoneSpreadMinM,
    zoneSpreadMaxM,
    neighborValleys,
  };
}

/**
 * Robustly reconciles model freezing_level_height, radiosounding pressure profile,
 * surface pressure filtering, terrain elevation ladder, and multi-model upper-air estimates
 * into a single physically reliable 0°C isotherm.
 */
export function reconcileReliableIsotherm0(params: IsothermCalculationParams): number {
  const alt = Math.max(0, params.stationAltitude || 0);
  const temp = params.temperature;
  const humidity = params.relativeHumidity ?? 65;
  const precip = params.precipitationMm ?? 0;

  const modelFlh =
    params.modelFreezingHeight !== undefined &&
    params.modelFreezingHeight !== null &&
    Number.isFinite(params.modelFreezingHeight) &&
    params.modelFreezingHeight >= 0
      ? Math.round(Math.min(6000, params.modelFreezingHeight))
      : null;

  const soundingDiag =
    params.soundingLevels && params.soundingLevels.length >= 2
      ? analyzeSoundingColumn({
          levels: params.soundingLevels,
          surfaceTempC: temp,
          stationAltitudeM: alt,
          surfaceHumidityPct: humidity,
          surfacePressureHpa: params.surfacePressureHpa,
        })
      : null;
  const soundingIso = soundingDiag?.primaryIso0M ?? null;
  const ladderIso = computeElevationLadderIso0(params.elevationLadder);

  const validMulti = (params.multiModelIso0s || []).filter(
    (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 6000
  );

  let multiConsensus: number | null = null;
  if (validMulti.length >= 3) {
    multiConsensus = weightedMedianAndStats(
      validMulti.map((value) => ({ value, weight: 1 }))
    ).consensus;
  } else if (validMulti.length > 0) {
    multiConsensus = Math.round(validMulti.reduce((a, b) => a + b, 0) / validMulti.length);
  }

  const upperRef =
    soundingIso !== null && multiConsensus !== null
      ? Math.round(soundingIso * 0.4 + multiConsensus * 0.6)
      : multiConsensus ?? soundingIso;

  if (upperRef !== null && modelFlh !== null) {
    if (
      temp <= -2.0 &&
      soundingIso !== null &&
      soundingIso < alt - 200 &&
      modelFlh > alt - 150 &&
      !soundingDiag?.hasSurfaceColdPoolInversion &&
      !soundingDiag?.hasElevatedWarmNose
    ) {
      return multiConsensus ?? soundingIso;
    }
    const diff = upperRef - modelFlh;
    if (diff > 350 && upperRef > alt + 250) {
      return upperRef;
    }
    if (diff < -450) {
      return Math.round(upperRef * 0.72 + modelFlh * 0.28);
    }
    const base = Math.round(upperRef * 0.62 + modelFlh * 0.38);
    if (ladderIso !== null && Math.abs(ladderIso - base) <= 350 && !soundingDiag?.hasElevatedWarmNose) {
      return Math.round(base * 0.8 + ladderIso * 0.2);
    }
    return base;
  }

  if (upperRef !== null) {
    if (ladderIso !== null && Math.abs(ladderIso - upperRef) <= 350 && !soundingDiag?.hasElevatedWarmNose) {
      return Math.round(upperRef * 0.8 + ladderIso * 0.2);
    }
    return upperRef;
  }

  if (ladderIso !== null) {
    return ladderIso;
  }

  if (modelFlh !== null) {
    if (temp >= 5.0 && modelFlh < alt + 250) {
      const moist = precip > 0.2 || humidity >= 82;
      const lr = moist ? 0.0058 : 0.0065;
      return Math.round(Math.min(6000, alt + temp / lr));
    }
    return modelFlh;
  }

  const lr = computeHumidityCalibratedLapseRate(humidity, precip, temp, params.cloudCoverPct);
  if (temp <= 0) {
    const seaTemp = temp + alt * lr;
    return seaTemp <= 0 ? 0 : Math.round(Math.max(0, Math.min(alt, seaTemp / lr)));
  }
  return Math.round(Math.min(6000, Math.max(0, alt + temp / lr)));
}

/**
 * Calculates physical Isotherme 0°C (Freezing Level in free atmosphere, ASL)
 */
export function calculatePhysicalIsotherm0(params: IsothermCalculationParams): number {
  const alt = Math.max(0, params.stationAltitude || 0);
  const temp = params.temperature;
  const humidity = params.relativeHumidity ?? 65;
  const precip = params.precipitationMm ?? 0;

  if (
    (params.soundingLevels && params.soundingLevels.length >= 2) ||
    (params.multiModelIso0s && params.multiModelIso0s.length > 0) ||
    (params.elevationLadder && params.elevationLadder.length >= 2) ||
    (params.modelFreezingHeight !== undefined &&
      params.modelFreezingHeight !== null &&
      Number.isFinite(params.modelFreezingHeight) &&
      params.modelFreezingHeight >= 0)
  ) {
    return reconcileReliableIsotherm0(params);
  }

  const lapseRate = computeHumidityCalibratedLapseRate(humidity, precip, temp, params.cloudCoverPct);
  if (temp <= 0) {
    const seaLevelEstimatedTemp = temp + alt * lapseRate;
    if (seaLevelEstimatedTemp <= 0) return 0;
    return Math.round(Math.max(0, Math.min(alt, seaLevelEstimatedTemp / lapseRate)));
  }
  return Math.round(Math.min(6000, Math.max(0, alt + temp / lapseRate)));
}

export interface IsothermFormulaBreakdown {
  stationAltitudeMeters: number;
  temperatureC: number;
  relativeHumidityPct: number;
  precipitationMm: number;
  cloudCoverPct: number;
  standardLapsePer100m: number;
  standardIso0Meters: number;
  quickFieldIso0Meters: number;
  quickFieldDeltaMeters: number;
  humidityLapsePer100m: number;
  humidityCalibratedIso0Meters: number;
  airRegimeLabel: string;
  observedFreeAirIso0Meters: number | null;
  isThermalInversionDetected: boolean;
  inversionReasonText: string | null;
  recommendedIso0Meters: number;
  wetBulbZeroMeters: number;
  snowRainLimitNominalMeters: number;
  snowRainLimitActiveMeters: number;
  isothermieDropMeters: number;
  groundSnowLimitMeters: number;
  meltingLayerThicknessMeters: number;
}

/**
 * Evaluates the explicit 0°C isotherm formulas side by side
 */
export function computeIsothermFormulaBreakdown(params: {
  altitudeMeters: number;
  temperatureC: number;
  relativeHumidityPct?: number;
  precipitationMm?: number;
  cloudCoverPct?: number;
  observedFreeAirIso0Meters?: number | null;
  isSurfaceInversionActive?: boolean;
}): IsothermFormulaBreakdown {
  const z0 = Math.max(0, Math.round(params.altitudeMeters || 0));
  const t0 = Number.isFinite(params.temperatureC) ? params.temperatureC : 0;
  const rh = Math.max(10, Math.min(100, Math.round(params.relativeHumidityPct ?? 65)));
  const precip = Math.max(0, params.precipitationMm ?? 0);
  const cloud = Math.max(0, Math.min(100, Math.round(params.cloudCoverPct ?? (rh >= 80 ? 75 : 40))));

  const standardLapse = 0.0065;
  const standardRaw = z0 + (t0 / 0.65) * 100;
  const standardIso0 = Math.round(Math.max(0, Math.min(6000, standardRaw)));

  const quickFieldRaw = z0 + t0 * 150;
  const quickFieldIso0 = Math.round(Math.max(0, Math.min(6000, quickFieldRaw)));
  const quickFieldDelta = standardIso0 - quickFieldIso0;

  const humidityLrPerM = computeHumidityCalibratedLapseRate(rh, precip, t0, cloud);
  const humidityLapsePer100m = Number((humidityLrPerM * 100).toFixed(2));
  const humidityCalibratedRaw = z0 + (t0 / humidityLapsePer100m) * 100;
  const humidityCalibratedIso0 = Math.round(Math.max(0, Math.min(6000, humidityCalibratedRaw)));

  let airRegimeLabel = 'Atmosphère standard (~0,65 °C / 100 m)';
  if (precip > 0.15 || humidityLapsePer100m <= 0.55) {
    airRegimeLabel = 'Air très humide / nuageux (~0,50 – 0,55 °C / 100 m)';
  } else if (humidityLapsePer100m < 0.62) {
    airRegimeLabel = 'Air humide modéré (~0,56 – 0,61 °C / 100 m)';
  } else if (humidityLapsePer100m >= 0.85) {
    airRegimeLabel = 'Air très sec (~0,85 – 1,00 °C / 100 m)';
  } else if (humidityLapsePer100m > 0.68) {
    airRegimeLabel = 'Air sec bien mélangé (~0,69 – 0,84 °C / 100 m)';
  }

  const observed =
    typeof params.observedFreeAirIso0Meters === 'number' && Number.isFinite(params.observedFreeAirIso0Meters)
      ? Math.round(Math.max(0, Math.min(6000, params.observedFreeAirIso0Meters)))
      : null;

  const hasSubZeroInversion = observed !== null && t0 <= 1.5 && observed > z0 + 350;
  const hasGapInversion = observed !== null && observed - humidityCalibratedIso0 >= 350;
  const isThermalInversionDetected = Boolean(
    params.isSurfaceInversionActive || hasSubZeroInversion || hasGapInversion
  );

  let inversionReasonText: string | null = null;
  if (isThermalInversionDetected && observed !== null) {
    inversionReasonText =
      t0 <= 1.5
        ? `Inversion thermique détectée : air froid plaqué au sol (${t0.toFixed(1)}°C à ${z0} m) sous une masse d'air plus douce en altitude — le radiosondage situe l'isotherme 0°C libre à ${observed.toLocaleString('fr-FR')} m.`
        : `Écart significatif entre le calcul théorique de surface (${humidityCalibratedIso0.toLocaleString('fr-FR')} m) et le radiosondage libre (${observed.toLocaleString('fr-FR')} m) : couche d'inversion ou nez chaud en moyenne troposphère.`;
  } else if (params.isSurfaceInversionActive) {
    inversionReasonText =
      "Inversion thermique de basse couche active : la décroissance théorique depuis le sol est perturbée ; privilégiez la mesure par radiosondage multi-modèles.";
  }

  const recommendedIso0 = observed ?? humidityCalibratedIso0;

  const isValleyEnclosed = z0 > 300 && z0 < 1600;
  const wetBulbZero = calculateWetBulbZero(recommendedIso0, t0, rh, z0);
  const snowRainNominal = calculateSnowRainLimit(recommendedIso0, wetBulbZero, 0, t0, z0, isValleyEnclosed);
  const snowRainActive = calculateSnowRainLimit(recommendedIso0, wetBulbZero, precip, t0, z0, isValleyEnclosed);
  const isothermieDrop = Math.max(0, snowRainNominal - snowRainActive);
  const groundSnow = calculateGroundSnowLimit(snowRainActive, recommendedIso0);
  const meltingThickness = Math.max(50, Math.round(recommendedIso0 - snowRainActive));

  return {
    stationAltitudeMeters: z0,
    temperatureC: Number(t0.toFixed(1)),
    relativeHumidityPct: rh,
    precipitationMm: Number(precip.toFixed(1)),
    cloudCoverPct: cloud,
    standardLapsePer100m: Number((standardLapse * 100).toFixed(2)),
    standardIso0Meters: standardIso0,
    quickFieldIso0Meters: quickFieldIso0,
    quickFieldDeltaMeters: quickFieldDelta,
    humidityLapsePer100m,
    humidityCalibratedIso0Meters: humidityCalibratedIso0,
    airRegimeLabel,
    observedFreeAirIso0Meters: observed,
    isThermalInversionDetected,
    inversionReasonText,
    recommendedIso0Meters: recommendedIso0,
    wetBulbZeroMeters: wetBulbZero,
    snowRainLimitNominalMeters: snowRainNominal,
    snowRainLimitActiveMeters: snowRainActive,
    isothermieDropMeters: isothermieDrop,
    groundSnowLimitMeters: groundSnow,
    meltingLayerThicknessMeters: meltingThickness,
  };
}

/**
 * Calculates Wet-Bulb Zero Altitude (Tw = 0°C) using Stull (2011) psychometric depression.
 */
export function calculateWetBulbZero(
  isotherm0: number,
  temperature: number,
  relativeHumidity: number = 65,
  stationAltitude?: number
): number {
  const clampedRh = Math.min(100, Math.max(20, relativeHumidity));
  const columnRh = Math.min(98, Math.max(30, clampedRh * 0.72 + 24));
  const twAtZero = computeWetBulbTempC(0, columnRh);
  const depressionC = Math.max(0, -twAtZero);
  const depressionMeters = Math.round(depressionC / 0.0062);
  let tw0 = Math.max(0, isotherm0 - depressionMeters);

  if (typeof stationAltitude === 'number' && Number.isFinite(stationAltitude)) {
    const surfaceTw = computeWetBulbTempC(temperature, clampedRh);
    if (surfaceTw > 0.5 && isotherm0 - stationAltitude < 1200) {
      tw0 = Math.max(stationAltitude, tw0);
    }
  }
  return Math.min(isotherm0, Math.round(tw0));
}

/**
 * Calculates Snow-Rain Limit (LPN - Limite Pluie-Neige)
 */
export function calculateSnowRainLimit(
  isotherm0: number,
  wetBulbZero: number,
  precipitationMm: number = 0,
  temperature: number = 10,
  stationAltitude: number = 200,
  isValleyEnclosed: boolean = false
): number {
  const baseMeltingLayer = precipitationMm > 1.5 ? 210 : 260;
  let lpn = Math.max(0, wetBulbZero - baseMeltingLayer);

  let isothermieDrop = 0;
  if (precipitationMm >= 6.0) {
    isothermieDrop = 380;
  } else if (precipitationMm >= 3.0) {
    isothermieDrop = 260;
  } else if (precipitationMm >= 1.2) {
    isothermieDrop = 150;
  } else if (precipitationMm >= 0.4) {
    isothermieDrop = 70;
  }

  if (isValleyEnclosed && isothermieDrop > 0) {
    isothermieDrop = Math.round(isothermieDrop * 1.3);
  }

  lpn = Math.max(0, lpn - isothermieDrop);

  const hasDeepWarmAloft = isotherm0 > stationAltitude + 500;
  if (stationAltitude <= wetBulbZero + 100 && temperature <= 1.2 && !hasDeepWarmAloft) {
    const subZeroOffset = temperature <= 0 ? 250 : 120;
    const coldSurfaceLpn = Math.max(0, stationAltitude - subZeroOffset);
    lpn = Math.min(lpn, coldSurfaceLpn);
  }

  return Math.max(0, Math.min(isotherm0, wetBulbZero, Math.round(lpn)));
}

/**
 * Calculates Ground Snow Limit (LTN - Limite de Tenue au Sol)
 */
export function calculateGroundSnowLimit(
  snowRainLimit: number,
  isotherm0: number
): number {
  return Math.max(snowRainLimit, Math.min(isotherm0, snowRainLimit + 160));
}

/**
 * Returns comprehensive diagnostic object with French meteorological descriptions
 */
export function getIsothermComprehensiveDiagnostic(
  params: IsothermCalculationParams
): IsothermComprehensiveDiagnostic {
  const stationAlt = Math.max(0, params.stationAltitude || 0);
  const temp = params.temperature;
  const humidity = params.relativeHumidity ?? 65;
  const precip = params.precipitationMm ?? 0;
  const isEnclosed = params.isValleyEnclosed ?? (stationAlt > 300 && stationAlt < 1600);

  const isotherm0 = calculatePhysicalIsotherm0(params);
  let wetBulbZero = calculateWetBulbZero(isotherm0, temp, humidity, stationAlt);
  if (params.soundingLevels && params.soundingLevels.length >= 2) {
    const sDiag = analyzeSoundingColumn({
      levels: params.soundingLevels,
      surfaceTempC: temp,
      stationAltitudeM: stationAlt,
      surfaceHumidityPct: humidity,
      surfacePressureHpa: params.surfacePressureHpa,
    });
    if (sDiag.wetBulbZeroFromColumnM !== null && sDiag.wetBulbZeroFromColumnM <= isotherm0) {
      wetBulbZero = Math.round(sDiag.wetBulbZeroFromColumnM * 0.7 + wetBulbZero * 0.3);
    }
  }
  wetBulbZero = Math.max(0, Math.min(isotherm0, wetBulbZero));

  const snowRainLimit = calculateSnowRainLimit(isotherm0, wetBulbZero, precip, temp, stationAlt, isEnclosed);
  const groundSnowLimit = calculateGroundSnowLimit(snowRainLimit, isotherm0);

  const deltaStation = Math.round(isotherm0 - stationAlt);
  const isothermieDrop = precip >= 5.0 ? 400 : precip >= 2.5 ? 260 : precip >= 1.0 ? 150 : 0;
  const isIsothermieRisk = precip >= 1.5 && deltaStation > 0 && deltaStation < 1600;
  const meltingLayerThickness = Math.max(50, Math.round(isotherm0 - snowRainLimit));

  let mountainStage = 'Étage de Plaine & Basse Vallée (< 300 m)';
  if (isotherm0 >= 4000) {
    mountainStage = 'Au-dessus des très hauts sommets alpins (> 4 000 m)';
  } else if (isotherm0 >= 3000) {
    mountainStage = 'Étage Nival / Hauts Sommets Alpins (3 000 - 4 000 m)';
  } else if (isotherm0 >= 2200) {
    mountainStage = 'Étage Alpin / Grands Cols (2 200 - 3 000 m)';
  } else if (isotherm0 >= 1600) {
    mountainStage = 'Étage Subalpin (1 600 - 2 200 m)';
  } else if (isotherm0 >= 1000) {
    mountainStage = 'Moyenne Montagne (1 000 - 1 600 m)';
  } else if (isotherm0 >= 500) {
    mountainStage = 'Étage Collinéen / Coteaux (500 - 1 000 m)';
  } else if (isotherm0 > 0) {
    mountainStage = 'Basse Altitude / Vallées (< 500 m)';
  } else {
    mountainStage = 'Gel généralisé jusqu’au niveau de la mer (0 m)';
  }

  let isothermStatusLabel = `+${deltaStation} m au-dessus de la station`;
  if (deltaStation <= -100) {
    isothermStatusLabel = `Sous 0 °C (${Math.abs(deltaStation)} m sous le seuil de gel)`;
  } else if (deltaStation <= 50 && deltaStation >= -100) {
    isothermStatusLabel = 'Au niveau du sol / Affleurant la station';
  } else if (deltaStation > 50 && deltaStation <= 300) {
    isothermStatusLabel = `Légèrement au-dessus (+${deltaStation} m sur les coteaux)`;
  } else if (isotherm0 >= 4000) {
    isothermStatusLabel = `Très haute altitude (+${deltaStation} m, sommets alpins)`;
  }

  let explanationText = '';
  if (temp <= 0 && isotherm0 > stationAlt + 450) {
    explanationText = `Inversion thermique de basse couche : il gèle en surface (${temp}°C à ${stationAlt} m), mais la masse d'air libre reste positive jusqu'à l'isotherme 0°C situé à ${isotherm0} m.`;
  } else if (temp <= 0) {
    explanationText = `Masse d'air gelée au niveau du sol (${temp}°C). Le niveau 0°C se situe à ${isotherm0} m. Toute précipitation tombera sous forme de neige seule dès ${groundSnowLimit} m avec tenue immédiate.`;
  } else if (deltaStation > 2500) {
    explanationText = `Masse d'air très douce et chaude en altitude : isotherme 0°C haut perché à ${isotherm0} m (${mountainStage}). Fonte rapide des neiges résiduelles.`;
  } else if (isIsothermieRisk) {
    explanationText = `Attention : sous les fortes précipitations en cours (${precip} mm/h), le refroidissement par fusion (isothermie) abaisse la limite pluie-neige de ${isothermieDrop} m, touchant le secteur dès ${snowRainLimit} m (tenue au sol dès ${groundSnowLimit} m).`;
  } else {
    explanationText = `Isotherme 0°C synoptique calé à ${isotherm0} m (${deltaStation > 0 ? '+' : ''}${deltaStation} m par rapport au sol de ${stationAlt} m). Limite pluie-neige estimée à ${snowRainLimit} m et tenue au sol à ${groundSnowLimit} m.`;
  }

  return {
    isotherm0Meters: isotherm0,
    wetBulbZeroMeters: wetBulbZero,
    snowRainLimitMeters: snowRainLimit,
    groundSnowLimitMeters: groundSnowLimit,
    deltaStationMeters: deltaStation,
    isothermStatusLabel,
    isothermieRisk: isIsothermieRisk,
    isothermieDropMeters: isothermieDrop,
    mountainStage,
    explanationText,
    meltingLayerThicknessMeters: meltingLayerThickness,
  };
}

/**
 * Computes physically coherent local air temperature, relative humidity, dew point, wet-bulb
 * temperature, and 100m local gradient at any target altitude, anchored at station & iso0.
 */
export function computeLocalAltitudeState(params: {
  targetAltitudeMeters: number;
  stationAltitudeMeters: number;
  stationTempC: number;
  stationHumidityPct?: number;
  precipitationMm?: number;
  isotherm0Meters: number;
  cloudCoverPct?: number;
  isValleyInversionActive?: boolean;
  valleyBottomTempC?: number;
}): AltitudeStepState {
  const targetAlt = Math.max(0, Math.min(4800, Math.round(params.targetAltitudeMeters)));
  const stationAlt = Math.max(0, Math.round(params.stationAltitudeMeters || 0));
  const stationTemp = params.stationTempC;
  const stationRh = Math.max(15, Math.min(100, Math.round(params.stationHumidityPct ?? 68)));
  const precipMm = Math.max(0, params.precipitationMm ?? 0);
  const iso0 = Math.max(0, Math.min(6000, Math.round(params.isotherm0Meters)));
  const cloudCover = params.cloudCoverPct;

  const freeLapsePerM = computeHumidityCalibratedLapseRate(stationRh, precipMm, stationTemp, cloudCover);
  const upperMoistLapsePerM = computeHumidityCalibratedLapseRate(
    Math.max(stationRh, precipMm > 0.1 ? 92 : 70),
    precipMm,
    0,
    cloudCover
  );

  const freeTempAt = (z: number): number => {
    if (Math.abs(z - iso0) < 0.5) return 0.0;
    if (z < iso0) return (iso0 - z) * freeLapsePerM;
    return -(z - iso0) * upperMoistLapsePerM;
  };

  const freeAtStation = freeTempAt(stationAlt);
  const coldPoolGap = freeAtStation - stationTemp;
  const hasColdPool =
    (coldPoolGap > 1.3 && iso0 > stationAlt + 120) ||
    (Boolean(params.isValleyInversionActive) && coldPoolGap > 0.3);
  const hasWarmSurface = coldPoolGap < -1.4 && iso0 > stationAlt + 120;
  const inversionTopAlt = Math.min(Math.max(stationAlt + 200, iso0 - 80), stationAlt + 450);

  const rawTempAt = (z: number): number => {
    if (z === iso0) return 0.0;
    if (z === stationAlt) return stationTemp;

    const freeT = freeTempAt(z);

    if (z < stationAlt) {
      if (params.isValleyInversionActive && typeof params.valleyBottomTempC === 'number') {
        const valleySpan = Math.max(100, Math.min(400, stationAlt));
        const frac = Math.min(1, (stationAlt - z) / valleySpan);
        return stationTemp + frac * (params.valleyBottomTempC - stationTemp);
      }
      if (hasColdPool) {
        const dropBelow = Math.min(2.5, (stationAlt - z) * 0.003);
        return stationTemp - dropBelow;
      }
      return stationTemp + (stationAlt - z) * freeLapsePerM;
    }

    if (iso0 > stationAlt + 40) {
      if (z >= iso0) return freeT;
      if (hasColdPool) {
        if (z >= inversionTopAlt) return freeT;
        const span = Math.max(100, inversionTopAlt - stationAlt);
        const blend = Math.min(1, (z - stationAlt) / span);
        const smooth = blend * blend * (3 - 2 * blend);
        return stationTemp + smooth * (freeT - stationTemp);
      }
      if (hasWarmSurface) {
        const superSpan = Math.min(350, Math.max(120, (iso0 - stationAlt) * 0.45));
        const blend = Math.min(1, (z - stationAlt) / superSpan);
        return stationTemp + blend * (freeT - stationTemp);
      }
      const frac = (z - stationAlt) / (iso0 - stationAlt);
      return stationTemp * (1 - frac);
    }

    if (stationTemp <= 0) {
      const span = 250;
      if (z - stationAlt >= span) return freeT;
      const blend = Math.min(1, (z - stationAlt) / span);
      return stationTemp + blend * (freeT - stationTemp);
    }
    return Math.min(stationTemp, freeT);
  };

  const tdStation = computeDewPointC(stationTemp, stationRh);
  const lclMeters = stationAlt + Math.max(0, Math.round(125 * Math.max(0, stationTemp - tdStation)));

  const rawRhAt = (z: number, airT: number): { rh: number; td: number } => {
    if (z === stationAlt) {
      return { rh: stationRh, td: Number(tdStation.toFixed(1)) };
    }
    const dzFromStation = z - stationAlt;
    let td: number;
    if (dzFromStation < 0) {
      td = tdStation - dzFromStation * 0.0018;
      if (hasColdPool || params.isValleyInversionActive) {
        td = Math.min(airT - 0.3, td + 0.6);
      }
    } else if (hasColdPool && z <= inversionTopAlt) {
      const frac = Math.min(1, dzFromStation / Math.max(120, inversionTopAlt - stationAlt));
      const freeAirTdAtInv =
        freeTempAt(inversionTopAlt) - Math.max(1.8, (100 - stationRh) * 0.12 + 2.5);
      td = tdStation + frac * (freeAirTdAtInv - tdStation);
    } else if (precipMm > 0.15) {
      td = tdStation - dzFromStation * 0.0052;
      td = Math.max(td, airT - 1.4);
    } else if (z <= lclMeters) {
      td = tdStation - dzFromStation * 0.0018;
    } else {
      const cloudTop = precipMm > 0 ? 4500 : stationRh >= 75 ? 2800 : lclMeters + 700;
      const tdAtLcl = tdStation - Math.max(0, lclMeters - stationAlt) * 0.0018;
      if (z <= cloudTop) {
        const spread = stationRh >= 78 ? 1.5 : 3.2;
        td = Math.min(airT - 0.5, Math.max(tdAtLcl - (z - lclMeters) * 0.0058, airT - spread));
      } else {
        const baseAbove = Math.min(
          freeTempAt(cloudTop) - 2.0,
          tdAtLcl - Math.max(0, cloudTop - lclMeters) * 0.0058
        );
        td = baseAbove - (z - cloudTop) * 0.0085;
      }
    }
    td = Math.min(airT - 0.1, td);
    const rh = computeRelativeHumidityFromDewPoint(airT, td);
    return { rh, td: Number(td.toFixed(1)) };
  };

  const tRaw = rawTempAt(targetAlt);
  const airTempC = Math.abs(tRaw) < 0.05 ? 0.0 : Number(tRaw.toFixed(1));

  const lowerAlt = targetAlt >= 100 ? targetAlt - 100 : 0;
  const upperAlt = targetAlt >= 100 ? targetAlt : 100;
  const tLower = rawTempAt(lowerAlt);
  const tUpper = rawTempAt(upperAlt);
  const localLapse100 = Number((tUpper - tLower).toFixed(2));
  const isInversionLayer = localLapse100 > 0.05;

  const { rh: humidityPct, td: dewPointC } = rawRhAt(targetAlt, airTempC);
  const wetBulbTemperatureC = Number(computeWetBulbTempC(airTempC, humidityPct).toFixed(1));
  const isAtIsotherm0 = Math.abs(targetAlt - iso0) <= 50;

  let localEvolutionNote = `Évolution standard (${localLapse100 > 0 ? '+' : ''}${localLapse100.toFixed(2)}°C / 100m)`;
  if (isAtIsotherm0) {
    localEvolutionNote = `Niveau isotherme 0°C (${airTempC.toFixed(1)}°C · HR ${humidityPct}%)`;
  } else if (isInversionLayer) {
    localEvolutionNote = `Couche d'inversion (+${localLapse100.toFixed(2)}°C / 100m, air s'asséchant en pente)`;
  } else if (Math.abs(localLapse100) <= 0.59) {
    localEvolutionNote = `Gradient humide saturé (${localLapse100.toFixed(2)}°C / 100m, HR ${humidityPct}%)`;
  } else if (Math.abs(localLapse100) >= 0.76) {
    localEvolutionNote = `Air plus sec, refroidissement rapide (${localLapse100.toFixed(2)}°C / 100m)`;
  }

  return {
    altitudeMeters: targetAlt,
    airTemperatureC: airTempC,
    humidityPct,
    dewPointC,
    wetBulbTemperatureC,
    localLapseRateCPer100m: localLapse100,
    isInversionLayer,
    isAtIsotherm0,
    localEvolutionNote,
  };
}

/**
 * Generates exact 100 m step vertical profile between minAltitudeMeters and maxAltitudeMeters
 */
export function generate100mAltitudeProfile(params: {
  minAltitudeMeters?: number;
  maxAltitudeMeters?: number;
  stepMeters?: number;
  stationAltitudeMeters: number;
  stationTempC: number;
  stationHumidityPct?: number;
  precipitationMm?: number;
  isotherm0Meters: number;
  cloudCoverPct?: number;
  isValleyInversionActive?: boolean;
  valleyBottomTempC?: number;
}): AltitudeStepState[] {
  const step = Math.max(50, Math.round(params.stepMeters ?? 100));
  const minAlt = Math.max(0, Math.floor((params.minAltitudeMeters ?? 0) / step) * step);
  const maxAlt = Math.max(minAlt + step, Math.ceil((params.maxAltitudeMeters ?? 4000) / step) * step);
  const result: AltitudeStepState[] = [];
  for (let alt = minAlt; alt <= maxAlt; alt += step) {
    result.push(
      computeLocalAltitudeState({
        ...params,
        targetAltitudeMeters: alt,
      })
    );
  }
  return result;
}

/**
 * Interactive Altitude Precipitation Phase Prober
 */
export function probeAltitudePrecipitationPhase(
  targetAltitude: number,
  stationAltitude: number,
  stationTemp: number,
  stationHumidity: number = 65,
  precipitationMm: number = 0,
  isotherm0Meters?: number,
  snowRainLimitMeters?: number
): AltitudePrecipitationProbeResult {
  const targetAlt = Math.max(0, Math.min(4500, Math.round(targetAltitude)));
  const stationAlt = Math.max(0, Math.round(stationAltitude));

  const iso0 =
    isotherm0Meters ??
    calculatePhysicalIsotherm0({
      stationAltitude: stationAlt,
      temperature: stationTemp,
      relativeHumidity: stationHumidity,
      precipitationMm,
    });

  const localState = computeLocalAltitudeState({
    targetAltitudeMeters: targetAlt,
    stationAltitudeMeters: stationAlt,
    stationTempC: stationTemp,
    stationHumidityPct: stationHumidity,
    precipitationMm,
    isotherm0Meters: iso0,
  });

  const airTemp = localState.airTemperatureC;
  const targetHum = localState.humidityPct;
  const wetBulb = localState.wetBulbTemperatureC;

  const lpn =
    snowRainLimitMeters ??
    calculateSnowRainLimit(
      iso0,
      calculateWetBulbZero(iso0, stationTemp, stationHumidity, stationAlt),
      precipitationMm,
      stationTemp,
      stationAlt
    );

  const deltaToLpn = targetAlt - lpn;
  const deltaToIso0 = targetAlt - iso0;
  const hasPrecip = precipitationMm > 0.05;

  let phaseId: AltitudePrecipitationProbeResult['phaseId'] = 'TEMPS_SEC';
  let phaseLabel = 'Temps sec (Pas de précipitation)';
  let phaseEmoji = '☀️';
  let phaseBadgeBg = 'bg-slate-900';
  let phaseBadgeText = 'text-slate-300';
  let phaseBadgeBorder = 'border-slate-800';
  let snowRatio = 1.0;
  let groundRisk: AltitudePrecipitationProbeResult['groundAccumulationRisk'] = 'NUL';
  let groundLabel = 'Pas de neige au sol';
  let roadDiag = 'Chaussée sèche ou simplement humide';

  if (!hasPrecip) {
    if (airTemp <= -5.0) {
      phaseId = 'TEMPS_SEC';
      phaseLabel = `Temps sec et grand froid (${airTemp}°C)`;
      phaseEmoji = '🧊';
      phaseBadgeBg = 'bg-indigo-950/80';
      phaseBadgeText = 'text-indigo-200';
      phaseBadgeBorder = 'border-indigo-500/40';
      groundRisk = 'NUL';
      groundLabel = 'Sol sec et gelé';
      roadDiag = "Gelée blanche possible à l'ombre et sur ponts";
    } else if (airTemp <= 0.0) {
      phaseId = 'TEMPS_SEC';
      phaseLabel = `Temps sec sous 0°C (${airTemp}°C)`;
      phaseEmoji = '❄️';
      phaseBadgeBg = 'bg-blue-950/80';
      phaseBadgeText = 'text-blue-200';
      phaseBadgeBorder = 'border-blue-500/30';
      groundRisk = 'NUL';
      groundLabel = 'Sol froid / gelé';
      roadDiag = 'Risque de verglas résiduel';
    } else {
      phaseId = 'TEMPS_SEC';
      phaseLabel = `Temps sec (${airTemp}°C)`;
      phaseEmoji = '🌤️';
      phaseBadgeBg = 'bg-slate-900/80';
      phaseBadgeText = 'text-slate-300';
      phaseBadgeBorder = 'border-slate-800';
      groundRisk = 'NUL';
      groundLabel = 'Sol sec';
      roadDiag = 'Chaussée dégagée et sèche';
    }
  } else {
    if (airTemp > 3.5 && deltaToLpn < -250) {
      phaseId = 'PLUIE_LIQUIDE';
      phaseLabel = `Pluie liquide tiède (${airTemp}°C)`;
      phaseEmoji = '🌧️';
      phaseBadgeBg = 'bg-blue-950/80';
      phaseBadgeText = 'text-blue-300';
      phaseBadgeBorder = 'border-blue-500/40';
      snowRatio = 0;
      groundRisk = 'NUL';
      groundLabel = 'Aucune tenue de neige';
      roadDiag = "Chaussée détrempée / Risque d'aquaplaning";
    } else if (airTemp > 1.8 && deltaToLpn < 0) {
      phaseId = 'PLUIE_FROIDE';
      phaseLabel = `Pluie froide soutenue (${airTemp}°C)`;
      phaseEmoji = '🌧️💧';
      phaseBadgeBg = 'bg-sky-950/80';
      phaseBadgeText = 'text-sky-200';
      phaseBadgeBorder = 'border-sky-500/40';
      snowRatio = 0;
      groundRisk = 'NUL';
      groundLabel = 'Sol détrempé très froid';
      roadDiag = 'Chaussée très froide et glissante';
    } else if (airTemp > 0.8 || (deltaToLpn >= -100 && deltaToLpn <= 100)) {
      phaseId = 'PLUIE_NEIGE_MELEE';
      phaseLabel = `Pluie et neige mêlées / Isothermie active (${airTemp}°C)`;
      phaseEmoji = '🌨️💧';
      phaseBadgeBg = 'bg-cyan-950/90';
      phaseBadgeText = 'text-cyan-200';
      phaseBadgeBorder = 'border-cyan-400/50';
      snowRatio = 0.5;
      groundRisk = 'FAIBLE_FONTE';
      groundLabel = 'Bouillie neigeuse temporaire / Fonte immédiate';
      roadDiag = 'Pellicule grasse et boueuse, adhérence dégradée';
    } else if (airTemp > 0.0 || (deltaToLpn > 100 && deltaToLpn <= 300)) {
      phaseId = 'NEIGE_LOURDE_HUMIDE';
      phaseLabel = `Neige lourde, humide & collante (${airTemp}°C)`;
      phaseEmoji = '🌨️❄️';
      phaseBadgeBg = 'bg-teal-950/90';
      phaseBadgeText = 'text-teal-200';
      phaseBadgeBorder = 'border-teal-400/50';
      snowRatio = 0.9;
      groundRisk = 'TEMPORAIRE';
      groundLabel = 'Tenue progressive sur herbe et bas-côtés';
      roadDiag = 'Neige fondante sur chaussée, pneus hiver vivement recommandés';
    } else if (airTemp >= -3.5) {
      phaseId = 'NEIGE_DENSE';
      phaseLabel = `Chutes de neige dense & tenue au sol (${airTemp}°C)`;
      phaseEmoji = '❄️⛄';
      phaseBadgeBg = 'bg-blue-900/90';
      phaseBadgeText = 'text-white font-bold';
      phaseBadgeBorder = 'border-blue-400';
      snowRatio = 1.1;
      groundRisk = 'TENUE_RAPIDE';
      groundLabel = 'Tenue immédiate sur toutes les surfaces';
      roadDiag = 'Chaussée blanche enneigée, équipements spéciaux obligatoires';
    } else if (airTemp < -10.0 && targetAlt >= 2500) {
      phaseId = 'GIVRE_RIME';
      phaseLabel = `Neige poudreuse ultra-froide & givre de crête (${airTemp}°C)`;
      phaseEmoji = '❄️✨';
      phaseBadgeBg = 'bg-purple-950/90';
      phaseBadgeText = 'text-purple-200 font-bold';
      phaseBadgeBorder = 'border-purple-400/60';
      snowRatio = 1.4;
      groundRisk = 'FORTE_ACCUMULATION';
      groundLabel = 'Accumulation rapide de poudreuse volatile';
      roadDiag = 'Conditions hivernales extrêmes / Congères et visibilité nulle';
    } else {
      phaseId = 'NEIGE_SECHE_POUDREUSE';
      phaseLabel = `Neige sèche, légère & poudreuse (${airTemp}°C)`;
      phaseEmoji = '❄️🏔️';
      phaseBadgeBg = 'bg-indigo-950/90';
      phaseBadgeText = 'text-cyan-100 font-bold';
      phaseBadgeBorder = 'border-cyan-400/60';
      snowRatio = 1.3;
      groundRisk = 'FORTE_ACCUMULATION';
      groundLabel = 'Excellente neige poudreuse de qualité supérieure';
      roadDiag = 'Route totalement enneigée, chaînes ou chaussettes requises';
    }
  }

  const expectedSnowRate = Number((precipitationMm * snowRatio).toFixed(1));
  const isInsideMelting = Math.abs(deltaToIso0) <= 250;

  return {
    targetAltitudeMeters: targetAlt,
    airTemperatureC: airTemp,
    wetBulbTemperatureC: wetBulb,
    relativeHumidityPct: targetHum,
    dewPointC: localState.dewPointC,
    localLapseRateCPer100m: localState.localLapseRateCPer100m,
    isInversionLayer: localState.isInversionLayer,
    phaseId,
    phaseLabel,
    phaseEmoji,
    phaseBadgeBg,
    phaseBadgeText,
    phaseBadgeBorder,
    snowWaterRatioCmPerMm: snowRatio,
    expectedSnowRateCmH: expectedSnowRate,
    groundAccumulationRisk: groundRisk,
    groundAccumulationLabel: groundLabel,
    roadConditionDiagnostic: roadDiag,
    isInsideMeltingLayer: isInsideMelting,
    deltaToLpnMeters: deltaToLpn,
    deltaToIso0Meters: deltaToIso0,
  };
}
