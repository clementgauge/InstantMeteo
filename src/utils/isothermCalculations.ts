/**
 * Comprehensive Atmospheric & Mountain Isotherm Calculation Engine
 * 
 * Implements standard WMO and Météo-France mountain meteorology:
 * - Isotherme 0°C synoptique (Free-air Atmospheric Freezing Level, ASL)
 * - Radiosounding vertical profile interpolation (1000 / 925 / 850 / 700 / 600 / 500 hPa)
 * - Multi-model freezing level cross-validation & outlier rejection
 * - Isotherme 0°C du thermomètre mouillé (Tw = 0°C / Wet Bulb Freezing Level)
 * - Limite Pluie-Neige (LPN) avec effet d'isothermie de précipitation (latent heat of fusion)
 * - Limite de Tenue au Sol de la neige (LTN)
 * - Gradient thermique vertical (sec / saturé) & profil altimétrique ancré sur l'isotherme 0°C
 */

export interface PressureLevelSoundingPoint {
  pressureHpa: number;
  geopotentialMeters: number;
  tempC: number;
}

export interface IsothermCalculationParams {
  stationAltitude: number;
  temperature: number;
  relativeHumidity?: number;
  precipitationMm?: number;
  modelFreezingHeight?: number | null;
  soundingLevels?: PressureLevelSoundingPoint[];
  multiModelIso0s?: number[];
  isNight?: boolean;
  month?: number;
  isValleyEnclosed?: boolean; // Encaissement orographique en fond de vallée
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
  phaseId: 'PLUIE_LIQUIDE' | 'PLUIE_FROIDE' | 'PLUIE_NEIGE_MELEE' | 'NEIGE_LOURDE_HUMIDE' | 'NEIGE_DENSE' | 'NEIGE_SECHE_POUDREUSE' | 'GIVRE_RIME' | 'TEMPS_SEC';
  phaseLabel: string;
  phaseEmoji: string;
  phaseBadgeBg: string;
  phaseBadgeText: string;
  phaseBadgeBorder: string;
  snowWaterRatioCmPerMm: number; // Ex: 1.0 = 1mm donne 1cm, 1.3 = 1mm donne 1.3cm
  expectedSnowRateCmH: number; // Chute estimée en cm/h
  groundAccumulationRisk: 'NUL' | 'FAIBLE_FONTE' | 'TEMPORAIRE' | 'TENUE_RAPIDE' | 'FORTE_ACCUMULATION';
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
  localLapseRateCPer100m: number; // Signed delta T per +100 m step (e.g. -0.62 cooling, +0.35 inversion warming)
  isInversionLayer: boolean;
  isAtIsotherm0: boolean;
  localEvolutionNote: string;
}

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
 * Computes continuous humidity-calibrated atmospheric lapse rate (positive magnitude in °C/m, e.g. 0.0065)
 * Dry air cools faster (~0.75-0.88 °C/100m); saturated/precipitating air cools slower (~0.54-0.60 °C/100m)
 * due to latent heat release during condensation.
 */
export function computeHumidityCalibratedLapseRate(
  rhPct: number = 65,
  precipMm: number = 0,
  tempC: number = 8,
  cloudCoverPct?: number
): number {
  const rh = Math.max(10, Math.min(100, rhPct));
  const isPrecip = precipMm > 0.15;
  const isCloudy = (cloudCoverPct ?? (rh >= 80 ? 75 : 35)) >= 75;

  // Pseudo-adiabatic saturated lapse rate around 0°C..10°C (~0.55 to 0.62 °C/100m, slightly steeper when very cold)
  const saturatedLr = Math.max(0.0052, Math.min(0.0064, 0.0057 - tempC * 0.00004));
  // Well-mixed unsaturated environmental lapse rate modulated smoothly by RH%
  const unsaturatedLr = 0.0086 - (rh / 100) * 0.0026; // 20% RH -> 0.81°C/100m, 65% RH -> 0.69°C/100m, 95% RH -> 0.61°C/100m

  if (isPrecip || rh >= 92) {
    return Number(saturatedLr.toFixed(5));
  }
  const moistWeight = Math.max(0, Math.min(1, ((rh - 65) / 30) * 0.65 + (isCloudy ? 0.25 : 0)));
  return Number((unsaturatedLr * (1 - moistWeight) + saturatedLr * moistWeight).toFixed(5));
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
 * Computes true free-atmosphere 0°C Isotherm (m ASL) from pressure-level radiosounding points
 * (e.g. 1000, 925, 850, 700, 600, 500 hPa geopotential height & temperature).
 * Walks top-down so a shallow surface cold pool / nocturnal inversion never drags
 * the free-atmosphere freezing level down to valley floor.
 */
export function computeSoundingIsotherm0(
  levels: PressureLevelSoundingPoint[],
  surfaceTempC?: number,
  stationAltitudeM?: number
): number | null {
  const valid = levels
    .filter(
      (pt) =>
        Number.isFinite(pt.geopotentialMeters) &&
        Number.isFinite(pt.tempC) &&
        pt.geopotentialMeters >= -200 &&
        pt.geopotentialMeters <= 12000
    )
    .sort((a, b) => a.geopotentialMeters - b.geopotentialMeters);

  if (valid.length < 2) return null;

  // Walk top-down to find the highest 0°C crossing in the free troposphere
  for (let i = valid.length - 1; i >= 1; i--) {
    const hi = valid[i];
    const lo = valid[i - 1];
    if (hi.tempC <= 0 && lo.tempC > 0) {
      const spanT = lo.tempC - hi.tempC;
      const ratio = spanT > 0.01 ? lo.tempC / spanT : 0.5;
      const crossing = lo.geopotentialMeters + ratio * (hi.geopotentialMeters - lo.geopotentialMeters);
      return Math.round(Math.max(0, Math.min(5800, crossing)));
    }
  }

  // If even the highest available level (e.g. 500 hPa) is > 0°C
  const top = valid[valid.length - 1];
  if (top.tempC > 0) {
    return Math.round(Math.min(5800, top.geopotentialMeters + top.tempC / 0.0065));
  }

  // All pressure levels are <= 0°C; check if warm boundary air exists near surface
  const bottom = valid[0];
  if (
    typeof surfaceTempC === 'number' &&
    Number.isFinite(surfaceTempC) &&
    typeof stationAltitudeM === 'number' &&
    Number.isFinite(stationAltitudeM) &&
    surfaceTempC > 0 &&
    stationAltitudeM < bottom.geopotentialMeters
  ) {
    const spanT = surfaceTempC - bottom.tempC;
    const ratio = spanT > 0.01 ? surfaceTempC / spanT : 0.5;
    return Math.round(
      Math.max(0, stationAltitudeM + ratio * (bottom.geopotentialMeters - stationAltitudeM))
    );
  }

  // Entire column <= 0°C down to bottom level -> extrapolate downward to 0 m ASL
  const lapseRate = 0.0062;
  const est = bottom.geopotentialMeters + bottom.tempC / lapseRate;
  return Math.round(Math.max(0, Math.min(5800, est)));
}

/**
 * Helper to extract PressureLevelSoundingPoint[] from an Open-Meteo hourly object at index `idx`
 */
export function extractOpenMeteoSoundingAt(
  hourlyData: any,
  idx: number,
  modelSuffix: string = ''
): PressureLevelSoundingPoint[] {
  if (!hourlyData || idx < 0) return [];
  const suffix = modelSuffix ? `_${modelSuffix}` : '';
  const pressures = [1000, 925, 850, 700, 600, 500];
  const out: PressureLevelSoundingPoint[] = [];
  for (const p of pressures) {
    const z = hourlyData[`geopotential_height_${p}hPa${suffix}`]?.[idx];
    const t = hourlyData[`temperature_${p}hPa${suffix}`]?.[idx];
    if (typeof z === 'number' && Number.isFinite(z) && typeof t === 'number' && Number.isFinite(t)) {
      out.push({ pressureHpa: p, geopotentialMeters: z, tempC: t });
    }
  }
  return out;
}

/**
 * Robustly reconciles model freezing_level_height, radiosounding pressure profile,
 * and multi-model upper-air estimates into a single physically reliable 0°C isotherm.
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
      ? Math.round(Math.min(5800, params.modelFreezingHeight))
      : null;

  const soundingIso =
    params.soundingLevels && params.soundingLevels.length >= 2
      ? computeSoundingIsotherm0(params.soundingLevels, temp, alt)
      : null;

  const validMulti = (params.multiModelIso0s || [])
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 5800)
    .sort((a, b) => a - b);

  // Compute trimmed median of multi-model upper-air estimates when available
  let multiMedian: number | null = null;
  if (validMulti.length >= 3) {
    // Drop lowest & highest outlier if >= 4 models, else take middle
    const core = validMulti.length >= 4 ? validMulti.slice(1, validMulti.length - 1) : validMulti;
    multiMedian = Math.round(core.reduce((a, b) => a + b, 0) / core.length);
  } else if (validMulti.length > 0) {
    multiMedian = Math.round(validMulti.reduce((a, b) => a + b, 0) / validMulti.length);
  }

  // Reference upper-air consensus (sounding + multi-model)
  const upperRef =
    soundingIso !== null && multiMedian !== null
      ? Math.round(soundingIso * 0.5 + multiMedian * 0.5)
      : soundingIso ?? multiMedian;

  if (upperRef !== null && modelFlh !== null) {
    const diff = upperRef - modelFlh;
    // Detect coarse-model cold-pool trap (e.g. GFS reporting surface 1090m while AROME/ECMWF/sounding = 2270m)
    if (diff > 400 && upperRef > alt + 300) {
      return upperRef;
    }
    // If modelFlh is unreasonably higher than sounding (> 500m), give upper-air sounding higher weight
    if (diff < -500) {
      return Math.round(upperRef * 0.7 + modelFlh * 0.3);
    }
    // Consistent agreement: smooth blend of model column & radiosonde levels
    return Math.round(modelFlh * 0.55 + upperRef * 0.45);
  }

  if (upperRef !== null) {
    return upperRef;
  }

  if (modelFlh !== null) {
    // Sanity guard against rare single-model surface inversion drop when station is well above 0°C
    if (temp >= 5.0 && modelFlh < alt + 250) {
      const moist = precip > 0.2 || humidity >= 82;
      const lr = moist ? 0.0058 : 0.0065;
      return Math.round(Math.min(5800, alt + temp / lr));
    }
    return modelFlh;
  }

  return calculatePhysicalIsotherm0(params);
}

/**
 * Calculates physical Isotherme 0°C (Freezing Level in free atmosphere, ASL)
 */
export function calculatePhysicalIsotherm0(params: IsothermCalculationParams): number {
  const alt = Math.max(0, params.stationAltitude || 0);
  const temp = params.temperature;
  const humidity = params.relativeHumidity ?? 65;
  const precip = params.precipitationMm ?? 0;

  // 1. If pressure-level radiosounding or model freezing height is supplied, reconcile reliably
  if (
    (params.soundingLevels && params.soundingLevels.length >= 2) ||
    (params.multiModelIso0s && params.multiModelIso0s.length > 0) ||
    (params.modelFreezingHeight !== undefined &&
      params.modelFreezingHeight !== null &&
      Number.isFinite(params.modelFreezingHeight) &&
      params.modelFreezingHeight >= 0)
  ) {
    return reconcileReliableIsotherm0(params);
  }

  // 2. Fallback thermodynamic calculation from station temperature (when no upper-air data exists)
  const isMoist = precip > 0.2 || humidity >= 82;
  const standardLapseRate = isMoist ? 0.0057 : 0.0065; // ~0.57°C/100m (moist) to 0.65°C/100m (standard WMO)

  if (temp <= 0) {
    // Extrapolate downward with standard gradient to find where 0°C lies between sea level and station
    const seaLevelEstimatedTemp = temp + alt * standardLapseRate;
    if (seaLevelEstimatedTemp <= 0) {
      return 0;
    }
    return Math.round(Math.max(0, Math.min(alt, seaLevelEstimatedTemp / standardLapseRate)));
  }

  const calculatedHeight = alt + temp / standardLapseRate;
  return Math.round(Math.min(5800, Math.max(0, calculatedHeight)));
}

/**
 * Calculates Wet-Bulb Zero Altitude (Tw = 0°C)
 * Uses exact Stull psychometric wet-bulb depression at T = 0°C rather than crude linear subtraction,
 * so dry air lowers Tw=0°C physically without collapsing to 0 m when surface air is mild.
 */
export function calculateWetBulbZero(
  isotherm0: number,
  temperature: number,
  relativeHumidity: number = 65,
  stationAltitude?: number
): number {
  const clampedRh = Math.min(100, Math.max(20, relativeHumidity));
  // Aloft near the freezing layer, RH is typically slightly more humid than dry afternoon ground air
  const columnRh = Math.min(98, Math.max(30, clampedRh * 0.72 + 24));
  const twAtZero = computeWetBulbTempC(0, columnRh);
  const depressionC = Math.max(0, -twAtZero);
  const depressionMeters = Math.round(depressionC / 0.0062);
  let tw0 = Math.max(0, isotherm0 - depressionMeters);

  // Physical guard: if surface Tw is well above 0°C and no deep inversion separates surface from iso0,
  // Tw=0°C cannot be lower than the station itself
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
 * Snowflakes melt gradually below Tw = 0°C (~200–300 m melting layer).
 * Under sustained precipitation, latent heat of fusion cools the column further (isothermie).
 */
export function calculateSnowRainLimit(
  isotherm0: number,
  wetBulbZero: number,
  precipitationMm: number = 0,
  temperature: number = 10,
  stationAltitude: number = 200,
  isValleyEnclosed: boolean = false
): number {
  // Only shortcut to ground snow if station is cold AND not under a deep warm-nose inversion
  const hasDeepWarmAloft = isotherm0 > stationAltitude + 500;
  if (temperature <= 1.2 && !hasDeepWarmAloft) {
    const subZeroOffset = temperature <= 0 ? 250 : 120;
    return Math.max(0, stationAltitude - subZeroOffset);
  }

  // Base melting layer in stable air: snowflakes survive ~200m to 280m below Tw=0°C before complete liquefaction
  const baseMeltingLayer = precipitationMm > 1.5 ? 210 : 260;
  let lpn = Math.max(0, wetBulbZero - baseMeltingLayer);

  // Isothermie de précipitation: latent heat cooling under moderate to heavy rain/snow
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

  // Orographic valley constriction amplification (air confinement in alpine valleys)
  if (isValleyEnclosed && isothermieDrop > 0) {
    isothermieDrop = Math.round(isothermieDrop * 1.3);
  }

  lpn = Math.max(0, lpn - isothermieDrop);

  return Math.min(isotherm0, lpn);
}

/**
 * Calculates Ground Snow Limit (LTN - Limite de Tenue au Sol)
 * For snow to accumulate on ground surfaces, ground/air temperature must be <= +0.5°C.
 * The LTN is usually situated ~120m to 180m above the LPN.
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
  const isEnclosed = params.isValleyEnclosed ?? (stationAlt > 300 && stationAlt < 1200);

  const isotherm0 = calculatePhysicalIsotherm0(params);
  const wetBulbZero = calculateWetBulbZero(isotherm0, temp, humidity, stationAlt);
  const snowRainLimit = calculateSnowRainLimit(isotherm0, wetBulbZero, precip, temp, stationAlt, isEnclosed);
  const groundSnowLimit = calculateGroundSnowLimit(snowRainLimit, isotherm0);

  const deltaStation = Math.round(isotherm0 - stationAlt);
  const isothermieDrop = precip >= 5.0 ? 400 : precip >= 2.5 ? 260 : precip >= 1.0 ? 150 : 0;
  const isIsothermieRisk = precip >= 1.5 && deltaStation > 0 && deltaStation < 1600;
  const meltingLayerThickness = Math.max(50, Math.round(isotherm0 - snowRainLimit));

  // Altitude Stage
  let mountainStage = "Étage de Plaine & Basse Vallée (< 300 m)";
  if (isotherm0 >= 4000) {
    mountainStage = "Au-dessus des très hauts sommets alpins (> 4 000 m)";
  } else if (isotherm0 >= 3000) {
    mountainStage = "Étage Nival / Hauts Sommets Alpins (3 000 - 4 000 m)";
  } else if (isotherm0 >= 2200) {
    mountainStage = "Étage Alpin / Grands Cols (2 200 - 3 000 m)";
  } else if (isotherm0 >= 1600) {
    mountainStage = "Étage Subalpin (1 600 - 2 200 m)";
  } else if (isotherm0 >= 1000) {
    mountainStage = "Moyenne Montagne (1 000 - 1 600 m)";
  } else if (isotherm0 >= 500) {
    mountainStage = "Étage Collinéen / Coteaux (500 - 1 000 m)";
  } else if (isotherm0 > 0) {
    mountainStage = "Basse Altitude / Vallées (< 500 m)";
  } else {
    mountainStage = "Gel généralisé jusqu'au niveau de la mer (0 m)";
  }

  // Precise French diagnostic status label
  let isothermStatusLabel = `+${deltaStation} m au-dessus de la station`;
  if (deltaStation <= -100) {
    isothermStatusLabel = `Sous 0°C (${Math.abs(deltaStation)} m sous le seuil de gel)`;
  } else if (deltaStation <= 50 && deltaStation >= -100) {
    isothermStatusLabel = "Au niveau du sol / Affleurant la station";
  } else if (deltaStation > 50 && deltaStation <= 300) {
    isothermStatusLabel = `Légèrement au-dessus (+${deltaStation} m sur les coteaux)`;
  } else if (isotherm0 >= 4000) {
    isothermStatusLabel = `Très haute altitude (+${deltaStation} m, sommets alpins)`;
  }

  // Educational synthetic explanation
  let explanationText = "";
  if (temp <= 0 && isotherm0 > stationAlt + 450) {
    explanationText = `Inversion thermique de basse couche : il gèle en surface (${temp}°C à ${stationAlt} m), mais la masse d'air libre reste positive jusqu'à l'isotherme 0°C situé à ${isotherm0} m.`;
  } else if (temp <= 0) {
    explanationText = `Masse d'air gelée au niveau du sol (${temp}°C). Le niveau 0°C se situe à ${isotherm0} m. Tout précipité tombera sous forme de neige seule dès ${groundSnowLimit} m avec tenue immédiate.`;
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
    meltingLayerThicknessMeters: meltingLayerThickness
  };
}

/**
 * Computes physically coherent local air temperature, relative humidity, dew point, wet-bulb
 * temperature, and 100m local gradient at any target altitude, strictly anchored at:
 * 1) Station observation at `stationAltitudeMeters` (when not inside a deeper inversion),
 * 2) Exact 0.0°C at `isotherm0Meters` in the free atmosphere,
 * 3) Moisture-modulated lapse rate & boundary-layer / LCL humidity evolution per 100 m step.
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
  const iso0 = Math.max(0, Math.min(5800, Math.round(params.isotherm0Meters)));
  const cloudCover = params.cloudCoverPct;

  const freeLapsePerM = computeHumidityCalibratedLapseRate(stationRh, precipMm, stationTemp, cloudCover);
  const upperMoistLapsePerM = computeHumidityCalibratedLapseRate(Math.max(stationRh, precipMm > 0.1 ? 92 : 70), precipMm, 0, cloudCover);

  // Free-air temperature strictly anchored so T_free(iso0) === 0.0°C
  const freeTempAt = (z: number): number => {
    if (Math.abs(z - iso0) < 0.5) return 0.0;
    if (z < iso0) {
      return (iso0 - z) * freeLapsePerM;
    }
    return -(z - iso0) * upperMoistLapsePerM;
  };

  const freeAtStation = freeTempAt(stationAlt);
  const coldPoolGap = freeAtStation - stationTemp; // Positive => station is colder than free-air column (inversion / cold pool)
  const hasColdPool = (coldPoolGap > 1.3 && iso0 > stationAlt + 120) || (Boolean(params.isValleyInversionActive) && coldPoolGap > 0.3);
  const hasWarmSurface = coldPoolGap < -1.4 && iso0 > stationAlt + 120;

  // Boundary-layer blending thickness where surface microclimate merges smoothly into free atmosphere
  const inversionTopAlt = Math.min(Math.max(stationAlt + 200, iso0 - 80), stationAlt + 450);

  const rawTempAt = (z: number): number => {
    if (z === iso0) return 0.0;
    if (z === stationAlt) return stationTemp;

    const freeT = freeTempAt(z);

    if (z < stationAlt) {
      // Below station (valley floor): if inversion active, valley bottom traps cold air
      if (params.isValleyInversionActive && typeof params.valleyBottomTempC === 'number') {
        const valleySpan = Math.max(100, Math.min(400, stationAlt));
        const frac = Math.min(1, (stationAlt - z) / valleySpan);
        return stationTemp + frac * (params.valleyBottomTempC - stationTemp);
      }
      if (hasColdPool) {
        // Colder or nearly isothermal down into lower basin
        const dropBelow = Math.min(2.5, (stationAlt - z) * 0.003);
        return stationTemp - dropBelow;
      }
      // Normal column descending toward sea level, keeping continuity with stationTemp & freeT
      return stationTemp + (stationAlt - z) * freeLapsePerM;
    }

    // Above station
    if (iso0 > stationAlt + 40) {
      if (z >= iso0) {
        return freeT; // Strictly anchored to 0°C at iso0 and cooling above
      }
      if (hasColdPool) {
        if (z >= inversionTopAlt) return freeT;
        const span = Math.max(100, inversionTopAlt - stationAlt);
        const blend = Math.min(1, (z - stationAlt) / span);
        // Smooth S-curve transition out of valley cold pool into free atmosphere
        const smooth = blend * blend * (3 - 2 * blend);
        return stationTemp + smooth * (freeT - stationTemp);
      }
      if (hasWarmSurface) {
        const superSpan = Math.min(350, Math.max(120, (iso0 - stationAlt) * 0.45));
        const blend = Math.min(1, (z - stationAlt) / superSpan);
        return stationTemp + blend * (freeT - stationTemp);
      }
      // Normal well-mixed column: linear/calibrated bridge from exact (stationAlt, stationTemp) to exact (iso0, 0.0°C)
      const frac = (z - stationAlt) / (iso0 - stationAlt);
      return stationTemp * (1 - frac);
    }

    // Freezing level already at or below station altitude
    if (stationTemp <= 0) {
      const span = 250;
      if (z - stationAlt >= span) return freeT;
      const blend = Math.min(1, (z - stationAlt) / span);
      return stationTemp + blend * (freeT - stationTemp);
    }
    return Math.min(stationTemp, freeT);
  };

  // Dew point at station & LCL height (m ASL)
  const tdStation = computeDewPointC(stationTemp, stationRh);
  const lclMeters = stationAlt + Math.max(0, Math.round(125 * Math.max(0, stationTemp - tdStation)));

  // Evolve local dew point and RH(z) physically with altitude
  const rawRhAt = (z: number, airT: number): { rh: number; td: number } => {
    if (z === stationAlt) {
      return { rh: stationRh, td: Number(tdStation.toFixed(1)) };
    }
    const dzFromStation = z - stationAlt;
    let td: number;
    if (dzFromStation < 0) {
      // Lower valley: slight moisture pooling, near-constant mixing ratio (Td lapse ~0.0018/m)
      td = tdStation - dzFromStation * 0.0018;
      if (hasColdPool || params.isValleyInversionActive) {
        // Humid cold air trapped in valley floor
        td = Math.min(airT - 0.3, td + 0.6);
      }
    } else if (hasColdPool && z <= inversionTopAlt) {
      // Climbing out of moist valley floor into drier mild inversion layer aloft
      const frac = Math.min(1, dzFromStation / Math.max(120, inversionTopAlt - stationAlt));
      const freeAirTdAtInv = freeTempAt(inversionTopAlt) - Math.max(1.8, (100 - stationRh) * 0.12 + 2.5);
      td = tdStation + frac * (freeAirTdAtInv - tdStation);
    } else if (precipMm > 0.15) {
      // Precipitating column stays near saturation up through cloud/freezing layer
      td = tdStation - dzFromStation * 0.0052;
      td = Math.max(td, airT - 1.4);
    } else if (z <= lclMeters) {
      // Rising toward LCL: Td decreases ~0.18°C/100m while T decreases ~0.65-0.85°C/100m => RH rises!
      td = tdStation - dzFromStation * 0.0018;
    } else {
      // Above LCL: inside cloud layer up to ~2600-3000m, then gradual free-tropospheric drying if dry weather
      const cloudTop = precipMm > 0 ? 4500 : stationRh >= 75 ? 2800 : lclMeters + 700;
      const tdAtLcl = tdStation - Math.max(0, lclMeters - stationAlt) * 0.0018;
      if (z <= cloudTop) {
        const spread = stationRh >= 78 ? 1.5 : 3.2;
        td = Math.min(airT - 0.5, Math.max(tdAtLcl - (z - lclMeters) * 0.0058, airT - spread));
      } else {
        // Above cloud deck in settled/anticyclonic air: air dries aloft
        const baseAbove = Math.min(freeTempAt(cloudTop) - 2.0, tdAtLcl - Math.max(0, cloudTop - lclMeters) * 0.0058);
        td = baseAbove - (z - cloudTop) * 0.0085;
      }
    }
    td = Math.min(airT - 0.1, td);
    const rh = computeRelativeHumidityFromDewPoint(airT, td);
    return { rh, td: Number(td.toFixed(1)) };
  };

  const tRaw = rawTempAt(targetAlt);
  const airTempC = Math.abs(tRaw) < 0.05 ? 0.0 : Number(tRaw.toFixed(1));

  // Local 100m evolution rate centered on [targetAlt - 100, targetAlt] (or [0, 100] at 0 m)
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
    localEvolutionNote = `Niveau isotherme 0°C (${airTempC.toFixed(1)}°C • HR ${humidityPct}%)`;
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
    localEvolutionNote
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
        targetAltitudeMeters: alt
      })
    );
  }
  return result;
}

/**
 * Interactive Altitude Precipitation Phase Prober
 * Anchors the upper-air profile cleanly on the verified 0°C isotherm, local humidity evolution,
 * and local 100 m lapse rate even during valley inversions.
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

  const iso0 = isotherm0Meters ?? calculatePhysicalIsotherm0({
    stationAltitude: stationAlt,
    temperature: stationTemp,
    relativeHumidity: stationHumidity,
    precipitationMm
  });

  const localState = computeLocalAltitudeState({
    targetAltitudeMeters: targetAlt,
    stationAltitudeMeters: stationAlt,
    stationTempC: stationTemp,
    stationHumidityPct: stationHumidity,
    precipitationMm,
    isotherm0Meters: iso0
  });

  const airTemp = localState.airTemperatureC;
  const targetHum = localState.humidityPct;
  const wetBulb = localState.wetBulbTemperatureC;

  const lpn = snowRainLimitMeters ?? calculateSnowRainLimit(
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
  let phaseLabel = "Temps sec (Pas de précipitation)";
  let phaseEmoji = "☀️";
  let phaseBadgeBg = "bg-slate-900";
  let phaseBadgeText = "text-slate-300";
  let phaseBadgeBorder = "border-slate-800";
  let snowRatio = 1.0;
  let groundRisk: AltitudePrecipitationProbeResult['groundAccumulationRisk'] = 'NUL';
  let groundLabel = "Pas de neige au sol";
  let roadDiag = "Chaussée sèche ou simplement humide";

  if (!hasPrecip) {
    if (airTemp <= -5.0) {
      phaseId = 'TEMPS_SEC';
      phaseLabel = `Temps sec et grand froid (${airTemp}°C)`;
      phaseEmoji = "🧊";
      phaseBadgeBg = "bg-indigo-950/80";
      phaseBadgeText = "text-indigo-200";
      phaseBadgeBorder = "border-indigo-500/40";
      groundRisk = 'NUL';
      groundLabel = "Sol sec et gelé";
      roadDiag = "Gelée blanche possible à l'ombre et sur ponts";
    } else if (airTemp <= 0.0) {
      phaseId = 'TEMPS_SEC';
      phaseLabel = `Temps sec sous 0°C (${airTemp}°C)`;
      phaseEmoji = "❄️";
      phaseBadgeBg = "bg-blue-950/80";
      phaseBadgeText = "text-blue-200";
      phaseBadgeBorder = "border-blue-500/30";
      groundRisk = 'NUL';
      groundLabel = "Sol froid / gelé";
      roadDiag = "Risque de verglas résiduel";
    } else {
      phaseId = 'TEMPS_SEC';
      phaseLabel = `Temps sec (${airTemp}°C)`;
      phaseEmoji = "🌤️";
      phaseBadgeBg = "bg-slate-900/80";
      phaseBadgeText = "text-slate-300";
      phaseBadgeBorder = "border-slate-800";
      groundRisk = 'NUL';
      groundLabel = "Sol sec";
      roadDiag = "Chaussée dégagée et sèche";
    }
  } else {
    // Precipitation is falling!
    if (airTemp > 3.5 && deltaToLpn < -250) {
      phaseId = 'PLUIE_LIQUIDE';
      phaseLabel = `Pluie liquide tiède (${airTemp}°C)`;
      phaseEmoji = "🌧️";
      phaseBadgeBg = "bg-blue-950/80";
      phaseBadgeText = "text-blue-300";
      phaseBadgeBorder = "border-blue-500/40";
      snowRatio = 0;
      groundRisk = 'NUL';
      groundLabel = "Aucune tenue de neige";
      roadDiag = "Chaussée détrempée / Risque d'aquaplaning";
    } else if (airTemp > 1.8 && deltaToLpn < 0) {
      phaseId = 'PLUIE_FROIDE';
      phaseLabel = `Pluie froide soutenue (${airTemp}°C)`;
      phaseEmoji = "🌧️💧";
      phaseBadgeBg = "bg-sky-950/80";
      phaseBadgeText = "text-sky-200";
      phaseBadgeBorder = "border-sky-500/40";
      snowRatio = 0;
      groundRisk = 'NUL';
      groundLabel = "Sol détrempé très froid";
      roadDiag = "Chaussée très froide et glissante";
    } else if (airTemp > 0.8 || (deltaToLpn >= -100 && deltaToLpn <= 100)) {
      phaseId = 'PLUIE_NEIGE_MELEE';
      phaseLabel = `Pluie et neige mêlées / Isothermie active (${airTemp}°C)`;
      phaseEmoji = "🌨️💧";
      phaseBadgeBg = "bg-cyan-950/90";
      phaseBadgeText = "text-cyan-200";
      phaseBadgeBorder = "border-cyan-400/50";
      snowRatio = 0.5;
      groundRisk = 'FAIBLE_FONTE';
      groundLabel = "Bouillie neigeuse temporaire / Fonte immédiate";
      roadDiag = "Pellicule grasse et boueuse, adhérence dégradée";
    } else if (airTemp > 0.0 || (deltaToLpn > 100 && deltaToLpn <= 300)) {
      phaseId = 'NEIGE_LOURDE_HUMIDE';
      phaseLabel = `Neige lourde, humide & collante (${airTemp}°C)`;
      phaseEmoji = "🌨️❄️";
      phaseBadgeBg = "bg-teal-950/90";
      phaseBadgeText = "text-teal-200";
      phaseBadgeBorder = "border-teal-400/50";
      snowRatio = 0.9;
      groundRisk = 'TEMPORAIRE';
      groundLabel = "Tenue progressive sur herbe et bas-côtés";
      roadDiag = "Neige fondante sur chaussée, pneus hiver vivement recommandés";
    } else if (airTemp >= -3.5) {
      phaseId = 'NEIGE_DENSE';
      phaseLabel = `Chutes de neige dense & tenue au sol (${airTemp}°C)`;
      phaseEmoji = "❄️⛄";
      phaseBadgeBg = "bg-blue-900/90";
      phaseBadgeText = "text-white font-bold";
      phaseBadgeBorder = "border-blue-400";
      snowRatio = 1.1;
      groundRisk = 'TENUE_RAPIDE';
      groundLabel = "Tenue immédiate sur toutes les surfaces";
      roadDiag = "Chaussée blanche enneigée, équipements spéciaux obligatoires";
    } else if (airTemp < -10.0 && targetAlt >= 2500) {
      phaseId = 'GIVRE_RIME';
      phaseLabel = `Neige poudreuse ultra-froide & givre de crête (${airTemp}°C)`;
      phaseEmoji = "❄️✨";
      phaseBadgeBg = "bg-purple-950/90";
      phaseBadgeText = "text-purple-200 font-bold";
      phaseBadgeBorder = "border-purple-400/60";
      snowRatio = 1.4;
      groundRisk = 'FORTE_ACCUMULATION';
      groundLabel = "Accumulation rapide de poudreuse volatile";
      roadDiag = "Conditions hivernales extrêmes / Congères et visibilité nulle";
    } else {
      phaseId = 'NEIGE_SECHE_POUDREUSE';
      phaseLabel = `Neige sèche, légère & poudreuse (${airTemp}°C)`;
      phaseEmoji = "❄️🏔️";
      phaseBadgeBg = "bg-indigo-950/90";
      phaseBadgeText = "text-cyan-100 font-bold";
      phaseBadgeBorder = "border-cyan-400/60";
      snowRatio = 1.3;
      groundRisk = 'FORTE_ACCUMULATION';
      groundLabel = "Excellente neige poudreuse de qualité supérieure";
      roadDiag = "Route totalement enneigée, chaînes ou chaussettes requises";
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
    deltaToIso0Meters: deltaToIso0
  };
}
