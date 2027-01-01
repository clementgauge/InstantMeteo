export type PrecipPhaseId =
  | 'SEC'
  | 'BRUINE'
  | 'PLUIE'
  | 'ORAGE'
  | 'PLUIE_NEIGE'
  | 'NEIGE'
  | 'GRESIL'
  | 'GRELE'
  | 'VERGLAS';

export interface PrecipPhaseInput {
  rainMm?: number;
  snowfallCm?: number;
  temperature?: number;
  dewPoint?: number;
  wetBulbTemperature?: number;
  humidity?: number;
  weatherCode?: number;
  stationAltitude?: number;
  isotherm0Meters?: number;
  snowRainLimitMeters?: number;
  radarDbz?: number;
  capeJkg?: number;
  liftedIndex?: number;
  probabilityPct?: number;
  /** True when a warm nose (> 0 °C) is detected aloft over sub-freezing surface air */
  isWarmLayerAloft?: boolean;
  /** Optional dark mode hint for bar color contrast */
  isDark?: boolean;
}

export interface PrecipPhaseInfo {
  id: PrecipPhaseId;
  label: string;
  shortLabel: string;
  barColor: string;
  barColorDark: string;
  barColorLight: string;
  barStroke: string;
  barStrokeDark: string;
  barStrokeLight: string;
  dotColor: string;
  textDarkCls: string;
  textLightCls: string;
  badgeDarkCls: string;
  badgeLightCls: string;
  estimatedSnowCm: number;
  radarDbz: number;
  radarNote: string;
  wetBulbC: number;
  intensityLabel: string;
}

export interface PrecipPhaseLegendItem {
  id: PrecipPhaseId;
  label: string;
  colorDark: string;
  colorLight: string;
  strokeDark: string;
  strokeLight: string;
}

export const PRECIP_PHASE_LEGEND: PrecipPhaseLegendItem[] = [
  {
    id: 'BRUINE',
    label: 'Bruine',
    colorDark: '#67e8f9',
    colorLight: '#06b6d4',
    strokeDark: '#cffafe',
    strokeLight: '#0e7490',
  },
  {
    id: 'PLUIE',
    label: 'Pluie',
    colorDark: '#0ea5e9',
    colorLight: '#0284c7',
    strokeDark: '#38bdf8',
    strokeLight: '#0369a1',
  },
  {
    id: 'ORAGE',
    label: 'Orage / Averse',
    colorDark: '#6366f1',
    colorLight: '#4f46e5',
    strokeDark: '#a5b4fc',
    strokeLight: '#3730a3',
  },
  {
    id: 'GRELE',
    label: 'Grêle',
    colorDark: '#f97316',
    colorLight: '#ea580c',
    strokeDark: '#fed7aa',
    strokeLight: '#9a3412',
  },
  {
    id: 'GRESIL',
    label: 'Grésil',
    colorDark: '#f59e0b',
    colorLight: '#d97706',
    strokeDark: '#fbbf24',
    strokeLight: '#b45309',
  },
  {
    id: 'PLUIE_NEIGE',
    label: 'Pluie-neige',
    colorDark: '#8b5cf6',
    colorLight: '#7c3aed',
    strokeDark: '#c4b5fd',
    strokeLight: '#5b21b6',
  },
  {
    id: 'NEIGE',
    label: 'Neige',
    colorDark: '#f8fafc',
    colorLight: '#ecfeff',
    strokeDark: '#22d3ee',
    strokeLight: '#0891b2',
  },
  {
    id: 'VERGLAS',
    label: 'Verglas',
    colorDark: '#f43f5e',
    colorLight: '#e11d48',
    strokeDark: '#fecdd3',
    strokeLight: '#881337',
  },
];

/**
 * Formule empirique de Stull (2011) pour la température du thermomètre mouillé (Tw).
 * Indispensable pour distinguer pluie, pluie-neige et neige près de 0 °C.
 */
export function computeWetBulbTemp(tempC: number, humidityPct: number): number {
  const T = Number.isFinite(tempC) ? tempC : 10;
  const RH = Math.max(5, Math.min(100, Number.isFinite(humidityPct) ? humidityPct : 70));
  const tw =
    T * Math.atan(0.151977 * Math.pow(RH + 8.313659, 0.5)) +
    Math.atan(T + RH) -
    Math.atan(RH - 1.676331) +
    0.00391838 * Math.pow(RH, 1.5) * Math.atan(0.023101 * RH) -
    4.686035;
  return Number(tw.toFixed(1));
}

/**
 * Estime la réflectivité radar équivalente (dBZ) à partir de l'intensité et de la phase.
 * Les flocons humides ou le grésil renvoient une bande brillante plus forte que la bruine.
 */
export function estimateRadarDbz(
  rateMmH: number,
  phase: PrecipPhaseId,
  providedDbz?: number
): number {
  if (typeof providedDbz === 'number' && Number.isFinite(providedDbz) && providedDbz > 0) {
    return Math.round(providedDbz);
  }
  if (rateMmH <= 0.01 && phase === 'SEC') return 0;
  const r = Math.max(0.05, rateMmH);
  // Relation Z-R de Marshall-Palmer adaptée à la phase
  const z =
    phase === 'GRELE'
      ? 600 * Math.pow(r, 1.8)
      : phase === 'ORAGE'
      ? 380 * Math.pow(r, 1.7)
      : phase === 'GRESIL'
      ? 350 * Math.pow(r, 1.7)
      : phase === 'VERGLAS'
      ? 240 * Math.pow(r, 1.6)
      : phase === 'PLUIE_NEIGE'
      ? 280 * Math.pow(r, 1.65)
      : phase === 'NEIGE'
      ? 140 * Math.pow(r, 2.0)
      : phase === 'BRUINE'
      ? 120 * Math.pow(r, 1.45)
      : 200 * Math.pow(r, 1.6);
  const dbz = 10 * Math.log10(Math.max(1, z));
  return Math.max(8, Math.min(68, Math.round(dbz)));
}

/**
 * Ratio neige / eau liquide (SLR) adapté à la température de l'air.
 * - <= -8 °C : poudreuse froide (1 mm ≈ 1,6 cm)
 * - <= -3 °C : neige sèche (1 mm ≈ 1,3 cm)
 * - <= 0 °C  : neige classique (1 mm ≈ 1,0 cm)
 * - > 0 °C   : neige humide / lourde (1 mm ≈ 0,7 cm)
 * - pluie-neige : faible tenue au sol (1 mm ≈ 0,3 cm)
 */
export function estimateSnowCm(
  rainMm: number,
  tempC: number,
  phase: PrecipPhaseId,
  providedSnowCm?: number
): number {
  const safeProvided =
    typeof providedSnowCm === 'number' && Number.isFinite(providedSnowCm) && providedSnowCm > 0
      ? providedSnowCm
      : 0;

  if (
    phase === 'SEC' ||
    phase === 'BRUINE' ||
    phase === 'PLUIE' ||
    phase === 'ORAGE' ||
    phase === 'GRELE' ||
    phase === 'VERGLAS'
  ) {
    return 0;
  }
  if (phase === 'GRESIL') {
    return safeProvided > 0 ? Number(safeProvided.toFixed(1)) : 0;
  }

  if (safeProvided > 0) {
    return Number(safeProvided.toFixed(1));
  }

  if (!Number.isFinite(rainMm) || rainMm <= 0.02) return 0;

  if (phase === 'PLUIE_NEIGE') {
    return tempC <= 1.5 ? Number((rainMm * 0.3).toFixed(1)) : 0;
  }

  const ratio =
    tempC <= -8 ? 1.6 : tempC <= -3 ? 1.3 : tempC <= 0 ? 1.0 : 0.7;
  return Number((rainMm * ratio).toFixed(1));
}

function getRainIntensityLabel(mm: number, isDrizzleCode: boolean): string {
  if (mm < 0.01) return 'Temps sec';
  if (mm < 0.05) return 'Traces / bruine';
  if (isDrizzleCode && mm < 0.35) return 'Bruine';
  if (mm < 0.25) return 'Bruine';
  if (mm < 1.0) return 'Pluie faible';
  if (mm < 3.5) return 'Pluie modérée';
  if (mm < 8.0) return 'Forte pluie';
  return 'Averse intense';
}

function getRainShortLabel(mm: number, isDrizzleCode: boolean): string {
  if (mm < 0.05) return 'Bruine';
  if (isDrizzleCode && mm < 0.35) return 'Bruine';
  if (mm < 0.25) return 'Bruine';
  if (mm < 1.0) return 'Pluie faible';
  if (mm < 3.5) return 'Pluie mod.';
  if (mm < 8.0) return 'Forte pluie';
  return 'Pluie forte';
}

export function classifyPrecipitationPhase(input: PrecipPhaseInput): PrecipPhaseInfo {
  const rainMm = Math.max(0, Number.isFinite(input.rainMm) ? (input.rainMm as number) : 0);
  const rawSnowCm = Math.max(
    0,
    Number.isFinite(input.snowfallCm) ? (input.snowfallCm as number) : 0
  );
  const tempC = Number.isFinite(input.temperature) ? (input.temperature as number) : 10;
  const hum = Number.isFinite(input.humidity) ? (input.humidity as number) : 75;
  const dewPoint = Number.isFinite(input.dewPoint)
    ? (input.dewPoint as number)
    : tempC - (100 - hum) / 5;
  const wetBulbC = Number.isFinite(input.wetBulbTemperature)
    ? Number((input.wetBulbTemperature as number).toFixed(1))
    : computeWetBulbTemp(tempC, hum);
  const code = typeof input.weatherCode === 'number' ? input.weatherCode : 0;
  const alt = Number.isFinite(input.stationAltitude) ? (input.stationAltitude as number) : 100;
  const iso0 =
    typeof input.isotherm0Meters === 'number' && Number.isFinite(input.isotherm0Meters)
      ? input.isotherm0Meters
      : undefined;
  const lpn =
    typeof input.snowRainLimitMeters === 'number' && Number.isFinite(input.snowRainLimitMeters)
      ? input.snowRainLimitMeters
      : iso0 !== undefined
      ? Math.max(0, iso0 - 300)
      : undefined;
  const cape = Number.isFinite(input.capeJkg) ? (input.capeJkg as number) : 0;
  const liftedIndex = Number.isFinite(input.liftedIndex) ? (input.liftedIndex as number) : 2;
  const isWarmLayerAloft = Boolean(input.isWarmLayerAloft);

  const isFreezingWmo = [56, 57, 66, 67].includes(code);
  const isHailWmo = [96, 99].includes(code);
  const isSleetWmo = [77, 87, 88].includes(code);
  const isSnowWmo = [71, 73, 75, 85, 86].includes(code);
  const isMixedWmo = [68, 69].includes(code);
  const isStormWmo = [95].includes(code);
  const isConvectiveWmo = [80, 81, 82, 95].includes(code);
  const isDrizzleWmo = [51, 53, 55].includes(code);
  const isWetWmo =
    isFreezingWmo ||
    isHailWmo ||
    isSleetWmo ||
    isSnowWmo ||
    isMixedWmo ||
    [51, 53, 55, 61, 63, 65, 80, 81, 82, 95].includes(code);

  const isDry = rainMm < 0.02 && rawSnowCm < 0.05 && !isWetWmo;
  const isDark = input.isDark !== false;

  if (isDry) {
    return {
      id: 'SEC',
      label: 'Sec',
      shortLabel: 'Sec',
      barColor: isDark ? 'rgba(51,65,85,0.45)' : 'rgba(203,213,225,0.65)',
      barColorDark: 'rgba(51,65,85,0.45)',
      barColorLight: 'rgba(203,213,225,0.65)',
      barStroke: isDark ? 'rgba(100,116,139,0.5)' : 'rgba(148,163,184,0.6)',
      barStrokeDark: 'rgba(100,116,139,0.5)',
      barStrokeLight: 'rgba(148,163,184,0.6)',
      dotColor: '#64748b',
      textDarkCls: 'text-slate-400',
      textLightCls: 'text-slate-500',
      badgeDarkCls: 'bg-slate-800/70 text-slate-300 border-slate-700/70',
      badgeLightCls: 'bg-slate-100 text-slate-600 border-slate-300',
      estimatedSnowCm: 0,
      radarDbz: 0,
      radarNote: 'Aucun écho radar significatif',
      wetBulbC,
      intensityLabel: 'Temps sec',
    };
  }

  const prelimDbz = estimateRadarDbz(Math.max(rainMm, rawSnowCm * 0.8), 'PLUIE', input.radarDbz);

  let id: PrecipPhaseId = 'PLUIE';

  // 1. VERGLAS / PLUIE VERGLAÇANTE (priorité sécurité maximale)
  const strongWarmNoseAloft =
    isWarmLayerAloft ||
    (iso0 !== undefined && iso0 > alt + 450 && tempC <= 0.2 && rawSnowCm <= 0.02 && rainMm >= 0.05);
  if (isFreezingWmo || (strongWarmNoseAloft && rainMm >= 0.05 && tempC <= 0.2)) {
    id = 'VERGLAS';
  }
  // 2. GRÊLE CONVECTIVE (code WMO 96/99 ou cellule convective très énergétique + fort écho)
  else if (
    isHailWmo ||
    ((cape >= 650 || liftedIndex <= -3.5) && (rainMm >= 4.0 || prelimDbz >= 48) && tempC >= 4) ||
    (isStormWmo && (cape >= 450 || liftedIndex <= -2.5) && rainMm >= 5.0)
  ) {
    id = 'GRELE';
  }
  // 3. GRÉSIL / GRANULES DE GLACE (neige roulée / billes de glace près de 0–2 °C)
  else if (
    isSleetWmo ||
    (rainMm >= 0.08 &&
      tempC >= -0.5 &&
      tempC <= 1.5 &&
      wetBulbC <= 0.2 &&
      iso0 !== undefined &&
      Math.abs(iso0 - alt) <= 220 &&
      rawSnowCm > 0 &&
      rawSnowCm < rainMm * 0.4) ||
    (isConvectiveWmo && tempC > 0.2 && tempC <= 2.5 && wetBulbC <= 1.2 && rainMm >= 0.25)
  ) {
    id = 'GRESIL';
  }
  // 4. NEIGE FRANCHE
  else if (
    isSnowWmo ||
    (rawSnowCm >= 0.08 && (rainMm <= 0.05 || rawSnowCm >= rainMm * 0.75 || tempC <= 0.3)) ||
    ((tempC <= 0.2 || wetBulbC <= 0.0 || (lpn !== undefined && alt >= lpn + 80 && tempC <= 1.2)) &&
      (rainMm >= 0.02 || rawSnowCm >= 0.02))
  ) {
    id = 'NEIGE';
  }
  // 5. PLUIE-NEIGE / NEIGE FONDANTE
  else if (
    isMixedWmo ||
    (rawSnowCm >= 0.05 && rainMm >= 0.05) ||
    (tempC > 0.2 &&
      tempC <= 2.5 &&
      ((wetBulbC <= 1.0 && (lpn === undefined || alt >= lpn - 140)) ||
        (lpn !== undefined && alt >= lpn - 80 && wetBulbC <= 1.4)) &&
      rainMm >= 0.03)
  ) {
    id = 'PLUIE_NEIGE';
  }
  // 6. ORAGE / FORTE AVERSE CONVECTIVE
  else if (
    isStormWmo ||
    (isConvectiveWmo && (rainMm >= 3.5 || cape >= 280)) ||
    (rainMm >= 8.0 && (cape >= 200 || liftedIndex <= -1))
  ) {
    id = 'ORAGE';
  }
  // 7. BRUINE / CRACHIN (précipitation très fine de nuages bas)
  else if ((isDrizzleWmo && rainMm < 0.5) || (rainMm < 0.22 && !isConvectiveWmo)) {
    id = 'BRUINE';
  } else {
    id = 'PLUIE';
  }

  const estimatedSnowCm = estimateSnowCm(rainMm, tempC, id, rawSnowCm);
  const radarDbz = estimateRadarDbz(Math.max(rainMm, estimatedSnowCm * 0.7), id, input.radarDbz);

  if (id === 'VERGLAS') {
    return {
      id,
      label: tempC <= -0.5 ? 'Pluie verglaçante' : 'Verglas probable',
      shortLabel: 'Verglas',
      barColor: isDark ? '#f43f5e' : '#e11d48',
      barColorDark: '#f43f5e',
      barColorLight: '#e11d48',
      barStroke: isDark ? '#fecdd3' : '#881337',
      barStrokeDark: '#fecdd3',
      barStrokeLight: '#881337',
      dotColor: '#f43f5e',
      textDarkCls: 'text-rose-200',
      textLightCls: 'text-rose-800',
      badgeDarkCls: 'bg-rose-600/35 text-rose-100 border-rose-400/80 ring-1 ring-rose-400/30',
      badgeLightCls: 'bg-rose-100 text-rose-900 border-rose-500 ring-1 ring-rose-400/40',
      estimatedSnowCm: 0,
      radarDbz,
      radarNote: 'Échos liquides sur sol gelé : risque élevé de chaussées glissantes.',
      wetBulbC,
      intensityLabel: rainMm >= 1.5 ? 'Pluie verglaçante marquée' : 'Bruine / pluie verglaçante',
    };
  }

  if (id === 'GRELE') {
    return {
      id,
      label: rainMm >= 8.0 ? 'Orage de grêle' : 'Risque de grêle',
      shortLabel: 'Grêle',
      barColor: isDark ? '#f97316' : '#ea580c',
      barColorDark: '#f97316',
      barColorLight: '#ea580c',
      barStroke: isDark ? '#fed7aa' : '#9a3412',
      barStrokeDark: '#fed7aa',
      barStrokeLight: '#9a3412',
      dotColor: '#f97316',
      textDarkCls: 'text-orange-200',
      textLightCls: 'text-orange-800',
      badgeDarkCls: 'bg-orange-500/30 text-orange-100 border-orange-400/80 ring-1 ring-orange-400/40',
      badgeLightCls: 'bg-orange-100 text-orange-900 border-orange-500 ring-1 ring-orange-400/40',
      estimatedSnowCm: 0,
      radarDbz,
      radarNote: 'Cellule convective très énergétique (fort dBZ) : risque sérieux de grêlons.',
      wetBulbC,
      intensityLabel: rainMm >= 8.0 ? 'Forte averse de grêle' : 'Averse à risque de grêle',
    };
  }

  if (id === 'ORAGE') {
    return {
      id,
      label: rainMm >= 8.0 ? 'Averse orageuse forte' : 'Orage / averse',
      shortLabel: 'Orage',
      barColor: isDark ? '#6366f1' : '#4f46e5',
      barColorDark: '#6366f1',
      barColorLight: '#4f46e5',
      barStroke: isDark ? '#a5b4fc' : '#3730a3',
      barStrokeDark: '#a5b4fc',
      barStrokeLight: '#3730a3',
      dotColor: '#6366f1',
      textDarkCls: 'text-indigo-200',
      textLightCls: 'text-indigo-800',
      badgeDarkCls: 'bg-indigo-500/30 text-indigo-100 border-indigo-400/70',
      badgeLightCls: 'bg-indigo-100 text-indigo-900 border-indigo-400',
      estimatedSnowCm: 0,
      radarDbz,
      radarNote: 'Convection active : averses soutenues, rafales et éclairs possibles.',
      wetBulbC,
      intensityLabel: rainMm >= 10.0 ? 'Orage violent' : 'Averse orageuse',
    };
  }

  if (id === 'BRUINE') {
    return {
      id,
      label: rainMm < 0.05 ? 'Traces / bruine' : 'Bruine',
      shortLabel: 'Bruine',
      barColor: isDark ? '#67e8f9' : '#06b6d4',
      barColorDark: '#67e8f9',
      barColorLight: '#06b6d4',
      barStroke: isDark ? '#cffafe' : '#0e7490',
      barStrokeDark: '#cffafe',
      barStrokeLight: '#0e7490',
      dotColor: '#67e8f9',
      textDarkCls: 'text-cyan-200',
      textLightCls: 'text-cyan-800',
      badgeDarkCls: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/40',
      badgeLightCls: 'bg-cyan-50 text-cyan-800 border-cyan-300',
      estimatedSnowCm: 0,
      radarDbz,
      radarNote: 'Gouttelettes très fines sous nuages bas : souvent sous-détectées par les radars.',
      wetBulbC,
      intensityLabel: rainMm < 0.05 ? 'Traces / crachin' : 'Bruine fine',
    };
  }

  if (id === 'GRESIL') {
    return {
      id,
      label: 'Grésil',
      shortLabel: 'Grésil',
      barColor: isDark ? '#f59e0b' : '#d97706',
      barColorDark: '#f59e0b',
      barColorLight: '#d97706',
      barStroke: isDark ? '#fbbf24' : '#b45309',
      barStrokeDark: '#fbbf24',
      barStrokeLight: '#b45309',
      dotColor: '#f59e0b',
      textDarkCls: 'text-amber-300',
      textLightCls: 'text-amber-700',
      badgeDarkCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
      badgeLightCls: 'bg-amber-100 text-amber-800 border-amber-300',
      estimatedSnowCm,
      radarDbz,
      radarNote: 'Échos granuleux en zone de regel : billes de glace ou neige roulée probables.',
      wetBulbC,
      intensityLabel: rainMm >= 2.0 ? 'Averses de grésil soutenues' : 'Averses de grésil',
    };
  }

  if (id === 'NEIGE') {
    const intensityLabel =
      estimatedSnowCm >= 2.5
        ? 'Neige forte'
        : estimatedSnowCm >= 0.8
        ? 'Neige modérée'
        : estimatedSnowCm >= 0.2
        ? 'Neige faible'
        : 'Quelques flocons';
    const snowShortLabel =
      estimatedSnowCm >= 2.5
        ? 'Neige forte'
        : estimatedSnowCm >= 0.8
        ? 'Neige mod.'
        : estimatedSnowCm >= 0.2
        ? 'Neige faible'
        : 'Flocons';
    return {
      id,
      label: intensityLabel,
      shortLabel: snowShortLabel,
      barColor: isDark ? '#f8fafc' : '#ecfeff',
      barColorDark: '#f8fafc',
      barColorLight: '#ecfeff',
      barStroke: isDark ? '#22d3ee' : '#0891b2',
      barStrokeDark: '#22d3ee',
      barStrokeLight: '#0891b2',
      dotColor: '#f8fafc',
      textDarkCls: 'text-white',
      textLightCls: 'text-cyan-950',
      badgeDarkCls: 'bg-white/25 text-white border-cyan-300/80 ring-1 ring-white/30',
      badgeLightCls: 'bg-cyan-50 text-cyan-950 border-cyan-600 ring-1 ring-cyan-500/30',
      estimatedSnowCm,
      radarDbz,
      radarNote:
        tempC <= -2
          ? 'Neige froide et légère : accroche rapide au sol.'
          : 'Flocons humides (bande brillante radar) : neige lourde possible.',
      wetBulbC,
      intensityLabel,
    };
  }

  if (id === 'PLUIE_NEIGE') {
    return {
      id,
      label: 'Pluie-neige',
      shortLabel: 'Pluie-neige',
      barColor: isDark ? '#8b5cf6' : '#7c3aed',
      barColorDark: '#8b5cf6',
      barColorLight: '#7c3aed',
      barStroke: isDark ? '#c4b5fd' : '#5b21b6',
      barStrokeDark: '#c4b5fd',
      barStrokeLight: '#5b21b6',
      dotColor: '#8b5cf6',
      textDarkCls: 'text-violet-300',
      textLightCls: 'text-violet-800',
      badgeDarkCls: 'bg-violet-500/25 text-violet-200 border-violet-400/60',
      badgeLightCls: 'bg-violet-100 text-violet-900 border-violet-400',
      estimatedSnowCm,
      radarDbz,
      radarNote:
        'Signature radar de fonte partielle (bande brillante) : flocons mêlés à la pluie.',
      wetBulbC,
      intensityLabel: rainMm >= 1.5 ? 'Pluie-neige soutenue' : 'Pluie et neige mêlées',
    };
  }

  // PLUIE (nuance de bleu selon l'intensité)
  const isHeavy = rainMm >= 3.5;
  const isLight = (isDrizzleWmo && rainMm < 0.35) || rainMm < 0.25;
  const intensityLabel = getRainIntensityLabel(rainMm, isDrizzleWmo);
  const shortLabel = getRainShortLabel(rainMm, isDrizzleWmo);
  const barColorDark = isHeavy ? '#2563eb' : isLight ? '#7dd3fc' : '#0ea5e9';
  const barColorLight = isHeavy ? '#1d4ed8' : isLight ? '#38bdf8' : '#0284c7';
  const barStrokeDark = isHeavy ? '#60a5fa' : isLight ? '#bae6fd' : '#38bdf8';
  const barStrokeLight = isHeavy ? '#1e40af' : isLight ? '#0284c7' : '#0369a1';

  return {
    id: 'PLUIE',
    label: intensityLabel,
    shortLabel,
    barColor: isDark ? barColorDark : barColorLight,
    barColorDark,
    barColorLight,
    barStroke: isDark ? barStrokeDark : barStrokeLight,
    barStrokeDark,
    barStrokeLight,
    dotColor: isDark ? barColorDark : barColorLight,
    textDarkCls: 'text-sky-300',
    textLightCls: 'text-sky-700',
    badgeDarkCls: 'bg-sky-500/15 text-sky-200 border-sky-400/40',
    badgeLightCls: 'bg-sky-50 text-sky-800 border-sky-300',
    estimatedSnowCm: 0,
    radarDbz,
    radarNote: isHeavy
      ? 'Cellule pluvieuse bien formée sur le radar.'
      : isLight
      ? 'Échos faibles et diffus (bruine ou pluie fine).'
      : 'Précipitations liquides régulières détectées au radar.',
    wetBulbC,
    intensityLabel,
  };
}

/**
 * Synchronise le code météo WMO affiché (icône + libellé Conditions) avec la phase réelle
 * de précipitation pour éviter toute incohérence visuelle (ex. soleil/Variable sous pluie-neige).
 */
export function resolveVisualWeatherCodeForPhase(
  rawWeatherCode: number,
  phase: PrecipPhaseInfo,
  rainMm: number
): number {
  if (phase.id === 'VERGLAS') {
    return [56, 57, 66, 67].includes(rawWeatherCode)
      ? rawWeatherCode
      : rainMm >= 1.5
      ? 67
      : 66;
  }
  if (phase.id === 'PLUIE_NEIGE') {
    return rawWeatherCode === 68 || rawWeatherCode === 69
      ? rawWeatherCode
      : rainMm >= 1.5
      ? 69
      : 68;
  }
  if (phase.id === 'NEIGE') {
    if (rawWeatherCode >= 71 && rawWeatherCode <= 75) return rawWeatherCode;
    if (rawWeatherCode === 85 || rawWeatherCode === 86) return rawWeatherCode;
    return phase.estimatedSnowCm >= 2.5 ? 75 : phase.estimatedSnowCm >= 0.8 ? 73 : 71;
  }
  if (phase.id === 'GRELE') {
    return rawWeatherCode === 96 || rawWeatherCode === 99 ? rawWeatherCode : rainMm >= 8 ? 99 : 96;
  }
  if (phase.id === 'ORAGE') {
    return rawWeatherCode === 95 || [81, 82].includes(rawWeatherCode) ? rawWeatherCode : 95;
  }
  if (phase.id === 'GRESIL') {
    return [77, 87, 88].includes(rawWeatherCode) ? rawWeatherCode : 77;
  }
  if (phase.id === 'BRUINE') {
    return [51, 53, 55].includes(rawWeatherCode) ? rawWeatherCode : 51;
  }
  if (phase.id === 'PLUIE') {
    if ([80, 81, 82, 95].includes(rawWeatherCode) && rainMm >= 0.1) return rawWeatherCode;
    if (rainMm >= 3.5) return 65;
    if (rainMm >= 1.0) return 63;
    if (rainMm >= 0.25) return 61;
    return 51;
  }
  // SEC : ne jamais laisser traîner un code de précipitation
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 68, 69, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99].includes(rawWeatherCode)) {
    return 3;
  }
  return rawWeatherCode;
}

export function formatMmFr(val: number): string {
  const safe = Math.max(0, Number.isFinite(val) ? val : 0);
  if (safe > 0 && safe < 0.1) return `${safe.toFixed(2).replace('.', ',')} mm`;
  return `${safe.toFixed(1).replace('.', ',')} mm`;
}

export function formatCmFr(val: number): string {
  const safe = Math.max(0, Number.isFinite(val) ? val : 0);
  return `${safe.toFixed(1).replace('.', ',')} cm`;
}

export interface FormattedPrecipQuantity {
  primary: string;
  secondary: string | null;
  compact: string;
}

/**
 * Formate précisément la quantité de précipitation selon le type (pluie, bruine, neige + éq. eau,
 * pluie-neige avec neige fondante estimée, grésil, verglas).
 */
export function formatPrecipQuantity(
  phase: PrecipPhaseInfo,
  rainMm: number
): FormattedPrecipQuantity {
  const r = Math.max(0, Number.isFinite(rainMm) ? rainMm : 0);
  const s = Math.max(0, phase.estimatedSnowCm || 0);

  if (phase.id === 'SEC') {
    return { primary: 'Sec', secondary: null, compact: 'Sec' };
  }
  if (phase.id === 'NEIGE') {
    const primary = s >= 0.1 ? `~${formatCmFr(s)}` : 'Flocons';
    const secondary = r >= 0.05 ? `${formatMmFr(r)} éq.` : null;
    return { primary, secondary, compact: primary };
  }
  if (phase.id === 'PLUIE_NEIGE') {
    const primary = r >= 0.02 ? formatMmFr(r) : 'Traces';
    const secondary = s >= 0.1 ? `~${formatCmFr(s)} neige` : 'flocons mêlés';
    return { primary, secondary, compact: s >= 0.1 ? `${primary} · ~${formatCmFr(s)}` : primary };
  }
  if (phase.id === 'VERGLAS') {
    const primary = r >= 0.02 ? formatMmFr(r) : 'Traces';
    return { primary, secondary: 'risque glissant', compact: primary };
  }
  if (phase.id === 'GRELE') {
    const primary = r >= 0.02 ? formatMmFr(r) : 'Traces';
    return { primary, secondary: 'risque grêlons', compact: primary };
  }
  if (phase.id === 'ORAGE') {
    const primary = r >= 0.02 ? formatMmFr(r) : 'Traces';
    return { primary, secondary: 'averse convective', compact: primary };
  }
  if (phase.id === 'GRESIL') {
    const primary = r >= 0.02 ? formatMmFr(r) : 'Traces';
    const secondary = s >= 0.1 ? `~${formatCmFr(s)}` : 'bill. glace';
    return { primary, secondary, compact: primary };
  }
  // PLUIE / BRUINE
  const primary = r >= 0.02 ? formatMmFr(r) : 'Traces';
  return { primary, secondary: null, compact: primary };
}

export interface CoherentPrecipRisk {
  pct: number;
  tierLabel: string;
  riskLabel: string;
  isUncertainDry: boolean;
  toneCls: string;
}

/**
 * Calcule un pourcentage et un libellé de risque strictement cohérents avec la phase et
 * la quantité prévues (ex. fini "Pluie modérée 2,9 mm · 10%" ou "Sec · 70%" sans explication).
 */
export function resolveCoherentPrecipRisk(
  rawProbPct: number | undefined,
  phase: PrecipPhaseInfo,
  rainMm: number
): CoherentPrecipRisk {
  const raw = Number.isFinite(rawProbPct) ? Math.max(0, Math.min(100, Math.round(rawProbPct as number))) : 0;
  const r = Math.max(0, Number.isFinite(rainMm) ? rainMm : 0);
  const s = Math.max(0, phase.estimatedSnowCm || 0);

  if (phase.id === 'SEC') {
    if (raw >= 40) {
      return {
        pct: raw,
        tierLabel: 'Averse isolée possible',
        riskLabel: `Incert. ${raw}%`,
        isUncertainDry: true,
        toneCls: 'text-amber-600 dark:text-amber-400',
      };
    }
    if (raw >= 15) {
      return {
        pct: raw,
        tierLabel: 'Faible',
        riskLabel: `Risque ${raw}%`,
        isUncertainDry: false,
        toneCls: 'text-slate-500 dark:text-slate-400',
      };
    }
    return {
      pct: raw,
      tierLabel: 'Très faible',
      riskLabel: raw > 0 ? `≤ ${Math.max(10, raw)}%` : '0%',
      isUncertainDry: false,
      toneCls: 'text-slate-400 dark:text-slate-500',
    };
  }

  let floor = 20;
  if (r >= 3.0 || s >= 2.0) floor = 85;
  else if (r >= 1.0 || s >= 0.7) floor = 70;
  else if (r >= 0.3 || s >= 0.2) floor = 55;
  else if (r >= 0.05 || s >= 0.05) floor = 35;

  const pct = Math.max(floor, raw);
  const tierLabel =
    pct >= 85 ? 'Quasi certain' : pct >= 65 ? 'Probable' : pct >= 40 ? 'Modéré' : 'Faible';

  const typeNoun =
    phase.id === 'VERGLAS'
      ? 'Verglas'
      : phase.id === 'GRELE'
      ? 'Grêle'
      : phase.id === 'ORAGE'
      ? 'Orage'
      : phase.id === 'GRESIL'
      ? 'Grésil'
      : phase.id === 'NEIGE'
      ? 'Neige'
      : phase.id === 'PLUIE_NEIGE'
      ? 'Mixte'
      : phase.id === 'BRUINE'
      ? 'Bruine'
      : 'Pluie';

  const toneCls =
    phase.id === 'VERGLAS'
      ? 'text-rose-700 dark:text-rose-300 font-semibold'
      : phase.id === 'GRELE'
      ? 'text-orange-700 dark:text-orange-300 font-semibold'
      : phase.id === 'ORAGE'
      ? 'text-indigo-700 dark:text-indigo-300 font-semibold'
      : phase.id === 'GRESIL'
      ? 'text-amber-700 dark:text-amber-300 font-semibold'
      : phase.id === 'NEIGE'
      ? 'text-cyan-700 dark:text-cyan-200 font-semibold'
      : phase.id === 'PLUIE_NEIGE'
      ? 'text-violet-700 dark:text-violet-300 font-semibold'
      : phase.id === 'BRUINE'
      ? 'text-cyan-600 dark:text-cyan-300 font-medium'
      : pct >= 70
      ? 'text-sky-700 dark:text-sky-300 font-semibold'
      : 'text-slate-600 dark:text-slate-300';

  return {
    pct,
    tierLabel,
    riskLabel: `${typeNoun} ${pct}%`,
    isUncertainDry: false,
    toneCls,
  };
}

export interface LocalPrecipNormalComparison {
  monthlyNormalMm: number;
  dailyNormalMm: number;
  anomalyPct: number;
  shortLabel: string;
  sentence: string;
  zoneLabel: string;
}

/**
 * Qualifie les précipitations des prochaines 24h par rapport à la vraie normale
 * mensuelle/quotidienne de la station locale (climat sec, tempéré, humide ou montagnard).
 */
export function describePrecipVsLocalNormal(params: {
  total24hMm: number;
  totalSnow24hCm: number;
  monthlyNormalMm: number;
  daysInMonth: number;
  monthName: string;
  stationName: string;
  isPredominantlySnow: boolean;
}): LocalPrecipNormalComparison {
  const {
    total24hMm,
    totalSnow24hCm,
    monthlyNormalMm,
    daysInMonth,
    monthName,
    stationName,
    isPredominantlySnow,
  } = params;

  const safeMonthly = Math.max(5, Number.isFinite(monthlyNormalMm) ? monthlyNormalMm : 60);
  const safeDays = Math.max(28, Math.min(31, daysInMonth || 30));
  const dailyNormalMm = Number((safeMonthly / safeDays).toFixed(1));
  const ratio = dailyNormalMm > 0 ? total24hMm / dailyNormalMm : 0;
  const anomalyPct = Math.round(((total24hMm - dailyNormalMm) / Math.max(0.1, dailyNormalMm)) * 100);
  const pctOfMonth = Math.round((total24hMm / safeMonthly) * 100);

  const zoneLabel =
    safeMonthly < 32
      ? 'climat sec ce mois-ci'
      : safeMonthly < 68
      ? 'régime modéré'
      : safeMonthly < 110
      ? 'zone bien arrosée'
      : 'secteur très humide / montagnard';

  const noun = isPredominantlySnow ? 'neige' : 'pluie';
  const monthLabel = monthName.toLowerCase();

  let shortLabel = 'Dans la normale';
  let sentence = '';

  if (total24hMm < 0.1 && totalSnow24hCm < 0.1) {
    shortLabel = safeMonthly < 32 ? 'Sec (habituel ici)' : 'Plus sec que la normale';
    sentence =
      safeMonthly < 32
        ? `Temps sec, tout à fait habituel pour ${stationName} en ${monthLabel} (normale mensuelle faible : ${Math.round(safeMonthly)} mm, soit ~${dailyNormalMm} mm/j).`
        : safeMonthly >= 110
        ? `Journée sèche, nettement plus calme que l'habitude à ${stationName} en ${monthLabel} (secteur humide : ${Math.round(safeMonthly)} mm/mois, ~${dailyNormalMm} mm/j).`
        : `Journée sèche sous la normale quotidienne de ${stationName} en ${monthLabel} (~${dailyNormalMm} mm/j).`;
  } else if (total24hMm < Math.max(0.8, dailyNormalMm * 0.65)) {
    shortLabel = isPredominantlySnow ? 'Neige faible' : 'Moins humide que la normale';
    sentence = isPredominantlySnow
      ? `Chutes de neige modestes (~${totalSnow24hCm.toFixed(1).replace('.', ',')} cm, éq. ${total24hMm} mm), sous la normale quotidienne locale de ${monthLabel} (~${dailyNormalMm} mm/j).`
      : `Précipitations discrètes (${total24hMm} mm), inférieures à la moyenne quotidienne de ${stationName} en ${monthLabel} (~${dailyNormalMm} mm/j).`;
  } else if (ratio <= 1.8) {
    shortLabel = 'Proche de la normale locale';
    sentence = isPredominantlySnow
      ? `Épisode neigeux conforme aux normales de ${stationName} en ${monthLabel} (~${totalSnow24hCm.toFixed(1).replace('.', ',')} cm, éq. ${total24hMm} mm contre ~${dailyNormalMm} mm/j).`
      : `Arrosage habituel pour ${stationName} en ${monthLabel} (${total24hMm} mm contre ~${dailyNormalMm} mm/j en moyenne, ${zoneLabel}).`;
  } else if (ratio <= 4.0) {
    shortLabel = isPredominantlySnow ? 'Neige soutenue' : 'Plus arrosé que la normale';
    sentence = isPredominantlySnow
      ? `Épisode neigeux marqué (~${totalSnow24hCm.toFixed(1).replace('.', ',')} cm, éq. ${total24hMm} mm) : près de ${ratio.toFixed(1).replace('.', ',')} fois la moyenne quotidienne de ${stationName} en ${monthLabel}.`
      : `Journée bien arrosée (${total24hMm} mm), soit ${ratio.toFixed(1).replace('.', ',')} fois la moyenne quotidienne locale de ${monthLabel} (${pctOfMonth}% du mois habituel en 24h).`;
  } else {
    shortLabel = isPredominantlySnow ? 'Forte chute de neige' : 'Épisode très marqué';
    sentence =
      safeMonthly < 32
        ? `Épisode remarquable pour cette zone sèche (${total24hMm} mm${isPredominantlySnow ? `, ~${totalSnow24hCm.toFixed(1).replace('.', ',')} cm de ${noun}` : ''}) : ${pctOfMonth}% de la normale de ${monthLabel} (${Math.round(safeMonthly)} mm) en une seule journée.`
        : `Cumul très important pour ${stationName} (${total24hMm} mm${isPredominantlySnow ? `, ~${totalSnow24hCm.toFixed(1).replace('.', ',')} cm de ${noun}` : ''}) : ~${pctOfMonth}% de la normale de ${monthLabel} en 24h.`;
  }

  return {
    monthlyNormalMm: Math.round(safeMonthly),
    dailyNormalMm,
    anomalyPct,
    shortLabel,
    sentence,
    zoneLabel,
  };
}

