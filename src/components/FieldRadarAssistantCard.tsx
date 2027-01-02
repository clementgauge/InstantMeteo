import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Radar,
  Satellite,
  Search,
  Send,
  MapPin,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Snowflake,
  Compass,
  ShieldAlert,
  Navigation,
  ExternalLink,
  X,
  Droplets,
  Sun,
  Wind,
  ThermometerSun,
  Layers,
  ArrowDownLeft,
  ArrowUpRight,
  MoveHorizontal,
  Zap,
  CloudRain,
  CloudDrizzle,
  CloudLightning,
  ThermometerSnowflake,
  Footprints,
  Shirt,
  ChevronDown,
  Scale,
} from 'lucide-react';
import { LocationPoint, CurrentWeather } from '../types/weather';
import {
  runLiveFieldRadarVerify,
  runLiveFieldEnsemble5d,
} from '../services/fieldAssistantEngine';

interface RobustRange {
  min: number;
  p10: number;
  p25: number;
  med: number;
  p75: number;
  p90: number;
  max: number;
  iqr: number;
  outlierCount: number;
  coreCount: number;
}

type AssistantMode = '24h' | '5d';

interface FieldRadarAssistantCardProps {
  station: LocationPoint;
  weather: CurrentWeather;
  onOpenRadar?: () => void;
  externalPrompt?: { text: string; nonce: number; mode?: AssistantMode } | null;
}

interface SearchLoc {
  name: string;
  label: string;
  lat: number;
  lon: number;
  altitude?: number;
}

// ---------- Mode 1: Radar & Terrain 300 km types ----------
interface RadarRingCell {
  distanceKm: number;
  distanceBand: '0-75 km' | '75-150 km' | '150-300 km';
  bearingDeg: number;
  bearingCompass: string;
  rainMmH: number;
  snowCmH: number;
  tempC: number;
  humidityPct: number;
  dewPointSpreadC: number;
  cloudLowPct: number;
  phaseLabel: string;
  phaseId: string;
  radarDbz: number;
  etaMinutes: number | null;
  motionStatus: 'approaching' | 'tangential' | 'receding';
  motionLabel: string;
  isDrizzleOrLight: boolean;
}

interface DrizzleAnalysis {
  dewPointSpreadC: number;
  isDrizzleCodeNow: boolean;
  isLightRainCodeNow: boolean;
  hasDrizzleSignature: boolean;
  radarBlindspotWarning: boolean;
  lightPrecipHours24h: number;
  upwindDrizzleCellsCount: number;
  statusLabel: string;
  explanation: string;
}

interface VerificationAnalysis {
  verdictTitle: string;
  verdictTone: 'confirmed' | 'possible' | 'unlikely' | 'watch' | 'danger' | 'calm';
  confidencePct: number;
  cautionNeeded: boolean;
  directAnswer: string;
  movementSummary: string;
  drizzleAssessment: string;
  radarAnalysis: string;
  satelliteAnalysis: string;
  arrivalEstimate: string;
  fieldAdvice: string;
  bestSlotBadge?: string;
}

interface VerificationEvidence {
  radiusKm: number;
  locationName: string;
  lat: number;
  lon: number;
  altitudeM: number;
  observedAt: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    dewPointC: number;
    wetBulbC: number;
    humidityPct: number;
    rainMmH: number;
    snowCmH: number;
    weatherLabel: string;
    cloudCoverPct: number;
    cloudLowPct: number;
    cloudMidPct: number;
    cloudHighPct: number;
    windSpeedKmh: number;
    windGustKmh: number;
    windDirCompass: string;
    steeringSpeedKmh: number;
    freezingLevelM: number | null;
    capeJkg: number;
    phaseLabel: string;
    radarDbz: number;
  };
  drizzleAnalysis: DrizzleAnalysis;
  forecastSummary24h: {
    precipHoursCount: number;
    precipDurationLabel: string;
    totalRainMm24h: number;
    totalSnowCm24h: number;
    nextOnsetTime: string | null;
    nextOnsetMinutesAway: number | null;
    endTimeIfRaining: string | null;
    maxGust24hKmh: number;
    maxCape24h: number;
    stormHoursCount: number;
    hasVerglasRisk: boolean;
    hasSnowRisk: boolean;
    hasGresilRisk: boolean;
    hasHailRisk?: boolean;
    dominantPhase24h: string;
    sunshineHours24h?: number;
    uvMax24h?: number;
    bestSunWindow?: string | null;
    bestOutingWindow?: string | null;
    snowWindow?: string | null;
    stormWindow?: string | null;
    hailWindow?: string | null;
    maxGustTime?: string | null;
    calmestWindWindow?: string | null;
    frostWindow?: string | null;
    verglasWindow?: string | null;
    laundryWindow?: string | null;
  };
  nearestDisturbance: RadarRingCell | null;
  activeEchoesCount: number;
  approachingEchoes: RadarRingCell[];
  tangentialEchoes: RadarRingCell[];
  recedingEchoes: RadarRingCell[];
  rainviewer: {
    available: boolean;
    radarTimeIso: string | null;
    radarTileUrl: string | null;
    satelliteTimeIso: string | null;
    satelliteTileUrl: string | null;
    zoom: number;
    approxSpanKm: number;
  };
  radarPixelAnalysis?: {
    available: boolean;
    frameCountUsed: number;
    latestTimeIso: string | null;
    tileUrl: string | null;
    zoom: number;
    kmPerPixel: number;
    overStation: {
      wetRatioPct: number;
      wetPixels: number;
      totalPixels: number;
      maxDbzEstimate: number;
      intensityLevel: 'none' | 'light' | 'moderate' | 'heavy' | 'severe';
      intensityLabel: string;
    };
    nearby25km: {
      wetRatioPct: number;
      wetPixels: number;
      totalPixels: number;
      maxDbzEstimate: number;
      intensityLevel: 'none' | 'light' | 'moderate' | 'heavy' | 'severe';
      intensityLabel: string;
    };
    ring60km: {
      wetRatioPct: number;
      intensityLabel: string;
    };
    ring120km: {
      wetRatioPct: number;
      intensityLabel: string;
    };
    nearestWetCell: {
      distanceKm: number;
      bearingDeg: number;
      bearingCompass: string;
      dbzEstimate: number;
      intensityLevel: 'none' | 'light' | 'moderate' | 'heavy' | 'severe';
      intensityLabel: string;
    } | null;
    trend: 'approaching' | 'intensifying' | 'steady' | 'clearing' | 'dry';
    trendLabel: string;
    radarHasRainNow: boolean;
    radarHasNearbyRain: boolean;
    summaryText: string;
    radarVsForecastMismatch: boolean;
    mismatchSummary: string | null;
  };
}

// ---------- Mode 2: Ensemble 5 jours types ----------
interface EnsembleDaySummary {
  date: string;
  dayLabel: string;
  modelsCount: number;
  tMinMed: number;
  tMinMin: number;
  tMinMax: number;
  tMinRange?: RobustRange;
  tMaxMed: number;
  tMaxMin: number;
  tMaxMax: number;
  tMaxRange?: RobustRange;
  rainMedMm: number;
  rainMinMm: number;
  rainMaxMm: number;
  rainRange?: RobustRange;
  rainProbModelsPct: number;
  rain5mmProbPct: number;
  drizzleRiskPct: number;
  snowProbPct: number;
  snowMedCm: number;
  snowMaxCm: number;
  snowRange?: RobustRange;
  frostProbPct: number;
  hardFrostProbPct: number;
  freezingRainRisk: boolean;
  warm20ProbPct: number;
  warm25ProbPct: number;
  hot30ProbPct: number;
  veryHot35ProbPct: number;
  sunshineHoursMed: number;
  sunshineHoursMin: number;
  sunshineHoursMax: number;
  sunRange?: RobustRange;
  cloudMeanPct: number;
  sunnyDayProbPct: number;
  greyDayProbPct: number;
  uvMax: number;
  gustMaxMedKmh: number;
  gustMaxMinKmh: number;
  gustMaxHighKmh: number;
  gustRange?: RobustRange;
  gust50ProbPct: number;
  gust70ProbPct: number;
  stormProbPct: number;
  capeMaxMed: number;
  outdoorScore: number;
  agreementPct: number;
  reliabilityLabel?: string;
  outlierCount?: number;
  dominantLabel: string;
}

interface Ensemble5dAnalysis {
  verdictTitle: string;
  confidencePct: number;
  directAnswer: string;
  rainAndSnowSummary: string;
  tempAndHeatSummary: string;
  sunAndOutdoorSummary: string;
  windAndStormSummary: string;
  bestDayAdvice: string;
  biggestWatchout: string;
}

interface Ensemble5dEvidence {
  locationName: string;
  lat: number;
  lon: number;
  altitudeM: number;
  generatedAt: string;
  modelsUsed: string[];
  days: EnsembleDaySummary[];
  periodHighlights: {
    overallAgreementPct: number;
    reliabilityLabel?: string;
    maxOutlierCount?: number;
    maxTempPeakC: number;
    tMaxPeakRange?: RobustRange;
    minTempLowC: number;
    tMinLowRange?: RobustRange;
    anyRainRiskPct: number;
    totalRainMedMm: number;
    totalRainRange?: RobustRange;
    maxSnowRiskPct: number;
    totalSnowMaxCm: number;
    maxHot30ProbPct: number;
    maxWarm25ProbPct: number;
    maxFrostProbPct: number;
    maxStormProbPct: number;
    maxGustPeakKmh: number;
    gustPeakRange?: RobustRange;
    sunniestDayLabel: string;
    wettestDayLabel: string;
    hottestDayLabel: string;
    coldestDayLabel: string;
  };
}

interface QuickPromptItem {
  short: string;
  text: string;
  icon: React.ReactNode;
  accent?: string;
}

const RADAR_QUICK_PROMPTS: QuickPromptItem[] = [
  {
    short: 'Soleil aujourd’hui ?',
    text: "Y a-t-il du soleil aujourd'hui et quel est le meilleur créneau pour en profiter, ou pas du tout ?",
    icon: <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0" />,
    accent: 'hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30',
  },
  {
    short: 'Pluie ou bruine ?',
    text: "Est-ce qu'il va pleuvoir ou bruiner dans les prochaines 24h, quand ça commence et quand ça s'arrête ?",
    icon: <CloudDrizzle className="h-3.5 w-3.5 text-sky-500 shrink-0" />,
    accent: 'hover:border-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30',
  },
  {
    short: 'Neige ou pluie-neige ?',
    text: "Y aura-t-il de la neige ou de la pluie-neige dans les 24h, sur quel créneau et à quelle altitude ?",
    icon: <Snowflake className="h-3.5 w-3.5 text-cyan-500 shrink-0" />,
    accent: 'hover:border-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/30',
  },
  {
    short: 'Orages & grêle ?',
    text: "Y a-t-il un risque d'orage ou de grêle dans les prochaines 24h, et sur quel créneau horaire ?",
    icon: <CloudLightning className="h-3.5 w-3.5 text-violet-500 shrink-0" />,
    accent: 'hover:border-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/30',
  },
  {
    short: 'Qu’est-ce qui arrive ?',
    text: "Dans un rayon de 300 km, quelles averses arrivent vers moi, passent à côté ou s'éloignent, et dans combien de temps ?",
    icon: <Radar className="h-3.5 w-3.5 text-indigo-500 shrink-0" />,
    accent: 'hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30',
  },
  {
    short: 'Vent & rafales',
    text: "Quand aura lieu le pic de vent aujourd'hui et quel est le créneau le plus calme ?",
    icon: <Wind className="h-3.5 w-3.5 text-teal-500 shrink-0" />,
    accent: 'hover:border-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30',
  },
  {
    short: 'Gel & verglas ?',
    text: "Y a-t-il un risque de gel ou de verglas sur les routes d'ici demain matin, et sur quelles heures ?",
    icon: <ThermometerSnowflake className="h-3.5 w-3.5 text-blue-500 shrink-0" />,
    accent: 'hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30',
  },
  {
    short: 'Meilleur créneau sortie',
    text: "Quel est le meilleur créneau des prochaines 24h pour sortir, marcher ou faire du sport dehors ?",
    icon: <Footprints className="h-3.5 w-3.5 text-emerald-500 shrink-0" />,
    accent: 'hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30',
  },
  {
    short: 'Linge dehors ?',
    text: "Est-ce que je peux faire sécher du linge dehors aujourd'hui, et sur quel créneau ?",
    icon: <Shirt className="h-3.5 w-3.5 text-pink-500 shrink-0" />,
    accent: 'hover:border-pink-400 hover:bg-pink-50 dark:hover:bg-pink-950/30',
  },
];

const ENSEMBLE_QUICK_PROMPTS: QuickPromptItem[] = [
  {
    short: 'Résumé 5 jours',
    text: 'Quel temps va-t-il faire dans les 5 prochains jours ? Résume-moi tout simplement (pluie, neige, soleil, vent et meilleur jour).',
    icon: <Layers className="h-3.5 w-3.5 text-indigo-500 shrink-0" />,
  },
  {
    short: 'Soleil & UV',
    text: 'Quelles seront les journées les plus ensoleillées sur les 5 prochains jours et quel UV prévoir ?',
    icon: <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0" />,
  },
  {
    short: 'Pluie, neige & verglas',
    text: 'Est-ce qu’il va pleuvoir, neiger ou verglacer dans les 5 prochains jours, et quand ?',
    icon: <Snowflake className="h-3.5 w-3.5 text-cyan-500 shrink-0" />,
  },
  {
    short: 'Orages, grêle & vent',
    text: 'Y a-t-il un risque d’orages, de grêle ou de fortes rafales de vent sur les 5 prochains jours ?',
    icon: <CloudLightning className="h-3.5 w-3.5 text-violet-500 shrink-0" />,
  },
  {
    short: 'Chaud (>30 °C) ou gelées',
    text: 'Quel est le risque d’avoir chaud (25/30 °C) ou des gelées dans les 5 prochains jours ?',
    icon: <ThermometerSun className="h-3.5 w-3.5 text-rose-500 shrink-0" />,
  },
  {
    short: 'Meilleur jour sortie',
    text: 'Quel sera le meilleur jour sur les 5 prochains jours pour profiter dehors, marcher ou prévoir une sortie ?',
    icon: <Footprints className="h-3.5 w-3.5 text-emerald-500 shrink-0" />,
  },
];

function formatTimeFr(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}

function formatEta(mins: number | null): string {
  if (mins === null) return '';
  if (mins < 60) return `~${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `~${h}h${String(m).padStart(2, '0')}` : `~${h}h`;
}

function phasePillCls(phaseId: string): string {
  if (phaseId === 'VERGLAS') return 'bg-rose-500/20 text-rose-700 dark:text-rose-200 border-rose-500/60';
  if (phaseId === 'GRELE') return 'bg-orange-500/25 text-orange-800 dark:text-orange-200 border-orange-500/60';
  if (phaseId === 'ORAGE') return 'bg-indigo-500/25 text-indigo-800 dark:text-indigo-200 border-indigo-400/60';
  if (phaseId === 'NEIGE') return 'bg-cyan-50 text-cyan-950 border-cyan-500 dark:bg-white/20 dark:text-white dark:border-cyan-300/70';
  if (phaseId === 'PLUIE_NEIGE') return 'bg-violet-500/20 text-violet-800 dark:text-violet-200 border-violet-400/60';
  if (phaseId === 'GRESIL') return 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400/60';
  if (phaseId === 'BRUINE') return 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 border-cyan-400/40';
  return 'bg-sky-500/15 text-sky-800 dark:text-sky-200 border-sky-400/40';
}

function fmtBandFr(p25: number, p75: number, unit: string): string {
  const a = String(p25).replace('.', ',');
  const b = String(p75).replace('.', ',');
  return p25 === p75 ? `${a}${unit}` : `${a}–${b}${unit}`;
}

function reliabilityBadgeCls(pct: number): string {
  if (pct >= 82) return 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-500/40';
  if (pct >= 68) return 'bg-sky-500/15 text-sky-800 dark:text-sky-200 border-sky-500/40';
  if (pct >= 52) return 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/40';
  return 'bg-rose-500/15 text-rose-800 dark:text-rose-200 border-rose-500/40';
}

function reliabilityTextFallback(pct: number): string {
  if (pct >= 82) return 'Très fiable';
  if (pct >= 68) return 'Bonne fiabilité';
  if (pct >= 52) return 'Fiabilité modérée';
  return 'Incertaine';
}

interface CrossCheckRangeBarProps {
  label: string;
  unit: string;
  range: RobustRange;
  accentClass: string;
  icon?: React.ReactNode;
  extraNote?: string;
}

const CrossCheckRangeBar: React.FC<CrossCheckRangeBarProps> = ({
  label,
  unit,
  range,
  accentClass,
  icon,
  extraNote,
}) => {
  const span = Math.max(range.max - range.min, 0.001);
  const pct = (v: number) => Math.max(0, Math.min(100, ((v - range.min) / span) * 100));
  const isFlat = range.max === range.min;

  const p10Left = isFlat ? 20 : pct(range.p10);
  const p90Width = isFlat ? 60 : Math.max(4, pct(range.p90) - p10Left);
  const p25Left = isFlat ? 35 : pct(range.p25);
  const p75Width = isFlat ? 30 : Math.max(8, pct(range.p75) - p25Left);
  const medLeft = isFlat ? 50 : pct(range.med);

  return (
    <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/75 p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300 truncate">
          {icon}
          <span className="truncate">{label}</span>
        </span>
        <span className="font-black text-slate-900 dark:text-white tabular-nums shrink-0">
          {fmtBandFr(range.p25, range.p75, unit)}
        </span>
      </div>

      {/* Track: faint P10-P90 envelope, bold P25-P75 reliable tranche, white median tick */}
      <div className="relative h-2.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
        <div
          className={`absolute top-0 bottom-0 rounded-full opacity-25 ${accentClass}`}
          style={{ left: `${p10Left}%`, width: `${p90Width}%` }}
        />
        <div
          className={`absolute top-0 bottom-0 rounded-full shadow-sm ${accentClass}`}
          style={{ left: `${p25Left}%`, width: `${p75Width}%` }}
        />
        <span
          className="absolute top-0 bottom-0 w-0.5 bg-white dark:bg-slate-950 ring-1 ring-slate-900/40 dark:ring-white/70"
          style={{ left: `calc(${medLeft}% - 1px)` }}
          title={`Médiane : ${String(range.med).replace('.', ',')}${unit}`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
        <span>
          Méd. <strong className="text-slate-700 dark:text-slate-200">{String(range.med).replace('.', ',')}{unit}</strong>
          {extraNote ? ` · ${extraNote}` : ''}
        </span>
        <span>
          Extr. {String(range.min).replace('.', ',')}–{String(range.max).replace('.', ',')}{unit}
          {range.outlierCount > 0 ? (
            <span className="ml-1 text-amber-700 dark:text-amber-300 font-semibold">
              ({range.outlierCount} écarté{range.outlierCount > 1 ? 's' : ''})
            </span>
          ) : null}
        </span>
      </div>
    </div>
  );
};

export const FieldRadarAssistantCard: React.FC<FieldRadarAssistantCardProps> = ({
  station,
  weather,
  onOpenRadar,
  externalPrompt,
}) => {
  const [mode, setMode] = useState<AssistantMode>('24h');
  const [question, setQuestion] = useState('');
  const [customLoc, setCustomLoc] = useState<SearchLoc | null>(null);
  const [locQuery, setLocQuery] = useState('');
  const [locResults, setLocResults] = useState<SearchLoc[]>([]);
  const [showLocPicker, setShowLocPicker] = useState(false);
  const [searchingLoc, setSearchingLoc] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Mode 1 state
  const [analysis, setAnalysis] = useState<VerificationAnalysis | null>(null);
  const [evidence, setEvidence] = useState<VerificationEvidence | null>(null);
  const [multiModel24h, setMultiModel24h] = useState<{
    modelsUsed: string[];
    modelsCount: number;
    coreModelsCount?: number;
    agreementPct: number;
    reliabilityLabel?: string;
    outlierCount?: number;
    rainMinMm: number;
    rainMedMm: number;
    rainMaxMm: number;
    rainRange?: RobustRange;
    rainModelsPct: number;
    snowMaxCm: number;
    snowRange?: RobustRange;
    snowModelsPct: number;
    tMinSpreadC: [number, number];
    tMinRange?: RobustRange;
    tMaxSpreadC: [number, number];
    tMaxRange?: RobustRange;
    gustMaxKmh: number;
    gustRange?: RobustRange;
    hailRiskModelsCount: number;
  } | null>(null);

  // Mode 2 state
  const [ensembleAnalysis, setEnsembleAnalysis] = useState<Ensemble5dAnalysis | null>(null);
  const [ensembleEvidence, setEnsembleEvidence] = useState<Ensemble5dEvidence | null>(null);

  const [lastAsked, setLastAsked] = useState<string>('');
  const [autoDetectedInfo, setAutoDetectedInfo] = useState<{
    name: string;
    label: string;
    altitude?: number;
    previousName?: string;
  } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const searchTimeoutRef = useRef<number | null>(null);
  const requestSeqRef = useRef(0);

  const targetLoc: SearchLoc = customLoc || {
    name: station.name,
    label: `${station.name}${station.department ? ` (${station.department})` : ''}`,
    lat: station.latitude,
    lon: station.longitude,
    altitude: station.altitude,
  };

  useEffect(() => {
    requestSeqRef.current += 1;
    setCustomLoc(null);
    setAutoDetectedInfo(null);
    setAnalysis(null);
    setEvidence(null);
    setMultiModel24h(null);
    setEnsembleAnalysis(null);
    setEnsembleEvidence(null);
    setErrorMsg(null);
    setLastAsked('');
    setLoading(false);
  }, [station.id]);

  useEffect(() => {
    if (!showLocPicker) return;
    if (searchTimeoutRef.current) window.clearTimeout(searchTimeoutRef.current);
    const q = locQuery.trim();
    if (q.length < 2) {
      setLocResults([]);
      return;
    }
    searchTimeoutRef.current = window.setTimeout(async () => {
      setSearchingLoc(true);
      try {
        const res = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=fr&format=json`
        );
        if (!res.ok) return;
        const data: any = await res.json();
        const raw: any[] = Array.isArray(data?.results) ? data.results : [];
        setLocResults(
          raw.slice(0, 5).map((r) => ({
            name: String(r.name),
            label: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
            lat: Number(r.latitude),
            lon: Number(r.longitude),
            altitude: typeof r.elevation === 'number' ? Math.round(r.elevation) : undefined,
          }))
        );
      } catch {
        setLocResults([]);
      } finally {
        setSearchingLoc(false);
      }
    }, 220);

    return () => {
      if (searchTimeoutRef.current) window.clearTimeout(searchTimeoutRef.current);
    };
  }, [locQuery, showLocPicker]);

  const runAssistant = useCallback(
    async (promptText: string, overrideMode?: AssistantMode, overrideLoc?: SearchLoc) => {
      const targetMode = overrideMode || mode;
      const q = promptText.trim();
      if (!q && targetMode === '24h') return;
      const reqId = ++requestSeqRef.current;
      const initialLoc = overrideLoc || targetLoc;
      setLoading(true);
      setErrorMsg(null);
      setLastAsked(
        q || 'Quel temps va-t-il faire dans les 5 prochains jours ?'
      );

      const applyResolvedLocation = (rl: any) => {
        if (rl?.autoDetected && typeof rl.lat === 'number' && typeof rl.lon === 'number') {
          const detected: SearchLoc = {
            name: rl.name,
            label: rl.label || rl.name,
            lat: rl.lat,
            lon: rl.lon,
            altitude: typeof rl.altitude === 'number' ? rl.altitude : undefined,
          };
          setCustomLoc(detected);
          setAutoDetectedInfo({
            name: detected.name,
            label: detected.label,
            altitude: detected.altitude,
            previousName: rl.previousName || initialLoc.name,
          });
        }
      };

      const controller = new AbortController();
      const abortTimer = window.setTimeout(() => controller.abort(), 5000);
      const effectiveQuestion =
        q ||
        'Résume-moi simplement les 5 prochains jours : pluie, bruine, neige, verglas, chaleur, soleil, vent et meilleur jour pour sortir.';

      try {
        if (targetMode === '24h') {
          setAnalysis(null);
          setEvidence(null);
          setMultiModel24h(null);

          let serverOk = false;
          try {
            const res = await fetch('/api/field-radar-verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                question: q,
                lat: initialLoc.lat,
                lon: initialLoc.lon,
                locationName: initialLoc.name,
                altitude: initialLoc.altitude,
                skipAutoDetect: Boolean(overrideLoc),
                forecastClaim:
                  !overrideLoc && !customLoc
                    ? `${weather.weatherDescription}, ${weather.temperature}°C, ${weather.precipitation} mm/h`
                    : undefined,
              }),
            });
            const data: any = await res.json().catch(() => null);
            if (reqId !== requestSeqRef.current) return;
            if (res.ok && data?.success && data?.analysis) {
              if (data.resolvedLocation) applyResolvedLocation(data.resolvedLocation);
              if (data.evidence) setEvidence(data.evidence);
              if (data.multiModel24h) setMultiModel24h(data.multiModel24h);
              setAnalysis(data.analysis);
              serverOk = true;
            }
          } catch {
            // Backend unreachable, 404 or timeout -> instant live Open-Meteo fallback below
          }

          if (!serverOk && reqId === requestSeqRef.current) {
            const fallbackRes = await runLiveFieldRadarVerify({
              question: q,
              lat: initialLoc.lat,
              lon: initialLoc.lon,
              locationName: initialLoc.name,
              altitude: initialLoc.altitude,
              skipAutoDetect: Boolean(overrideLoc),
            });
            if (reqId !== requestSeqRef.current) return;
            if (fallbackRes.resolvedLocation) applyResolvedLocation(fallbackRes.resolvedLocation);
            setEvidence(fallbackRes.evidence as VerificationEvidence);
            setMultiModel24h(fallbackRes.multiModel24h);
            setAnalysis(fallbackRes.analysis as VerificationAnalysis);
          }
        } else {
          setEnsembleAnalysis(null);
          setEnsembleEvidence(null);

          let serverOk = false;
          try {
            const res = await fetch('/api/field-ensemble-5d', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                question: effectiveQuestion,
                lat: initialLoc.lat,
                lon: initialLoc.lon,
                locationName: initialLoc.name,
                altitude: initialLoc.altitude,
                skipAutoDetect: Boolean(overrideLoc),
              }),
            });
            const data: any = await res.json().catch(() => null);
            if (reqId !== requestSeqRef.current) return;
            if (res.ok && data?.success && data?.analysis) {
              if (data.resolvedLocation) applyResolvedLocation(data.resolvedLocation);
              if (data.evidence) setEnsembleEvidence(data.evidence);
              setEnsembleAnalysis(data.analysis);
              serverOk = true;
            }
          } catch {
            // Backend unreachable, 404 or timeout -> instant live Open-Meteo fallback below
          }

          if (!serverOk && reqId === requestSeqRef.current) {
            const fallbackRes = await runLiveFieldEnsemble5d({
              question: effectiveQuestion,
              lat: initialLoc.lat,
              lon: initialLoc.lon,
              locationName: initialLoc.name,
              altitude: initialLoc.altitude,
              skipAutoDetect: Boolean(overrideLoc),
            });
            if (reqId !== requestSeqRef.current) return;
            if (fallbackRes.resolvedLocation) applyResolvedLocation(fallbackRes.resolvedLocation);
            setEnsembleEvidence(fallbackRes.evidence as Ensemble5dEvidence);
            setEnsembleAnalysis(fallbackRes.analysis as Ensemble5dAnalysis);
          }
        }
      } catch (err: any) {
        if (reqId !== requestSeqRef.current) return;
        const msg =
          err?.name === 'AbortError'
            ? 'La réponse a pris trop de temps. Réessayez dans un instant.'
            : 'Les données météo en direct sont temporairement inaccessibles. Réessayez dans un instant.';
        setErrorMsg(msg);
      } finally {
        window.clearTimeout(abortTimer);
        if (reqId === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [mode, targetLoc, customLoc, weather.weatherDescription, weather.temperature, weather.precipitation]
  );

  useEffect(() => {
    if (!externalPrompt?.text) return;
    const desiredMode: AssistantMode = externalPrompt.mode === '5d' ? '5d' : '24h';
    setMode(desiredMode);
    setQuestion(externalPrompt.text);
    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    runAssistant(externalPrompt.text, desiredMode);
  }, [externalPrompt?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const toneStyle = (tone: VerificationAnalysis['verdictTone']) => {
    switch (tone) {
      case 'confirmed':
        return 'border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200';
      case 'danger':
        return 'border-rose-500/60 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
      case 'watch':
        return 'border-amber-500/55 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200';
      case 'possible':
        return 'border-indigo-400/55 bg-indigo-50 dark:bg-indigo-950/35 text-indigo-900 dark:text-indigo-200';
      case 'unlikely':
        return 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200';
      default:
        return 'border-sky-400/50 bg-sky-50 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200';
    }
  };

  const quickPrompts = mode === '24h' ? RADAR_QUICK_PROMPTS : ENSEMBLE_QUICK_PROMPTS;

  return (
    <section
      ref={cardRef}
      id="field-radar-ai-assistant"
      className="w-full scroll-mt-24 rounded-2xl border-2 border-indigo-500/40 bg-gradient-to-br from-white via-slate-50 to-indigo-50/40 dark:from-[#0b1328] dark:via-[#0b1324] dark:to-indigo-950/30 p-4 sm:p-5 shadow-lg space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/25">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                Assistant météo
              </h3>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                {mode === '24h' ? 'Direct · 24h' : 'Tendance · 5 jours'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Posez votre question en toute simplicité — vous pouvez même citer une autre ville (ex. « bruine à Lille ? »).
            </p>
          </div>
        </div>

        {/* Location selector */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowLocPicker((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-500 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer max-w-[260px]"
          >
            <MapPin className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
            <span className="truncate">{targetLoc.name}</span>
            {targetLoc.altitude !== undefined && (
              <span className="text-[10px] font-mono text-slate-500 shrink-0">{targetLoc.altitude}m</span>
            )}
          </button>

          {showLocPicker && (
            <div className="absolute right-0 mt-2 w-72 z-30 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-2.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={locQuery}
                    onChange={(e) => setLocQuery(e.target.value)}
                    placeholder="Chercher un lieu, col, sommet…"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    autoFocus
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowLocPicker(false)}
                  className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {customLoc && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomLoc(null);
                    setAutoDetectedInfo(null);
                    setLocQuery('');
                    setLocResults([]);
                    setShowLocPicker(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="h-3 w-3" />
                  Revenir à {station.name}
                </button>
              )}

              {searchingLoc && (
                <div className="text-[11px] text-slate-500 px-2 py-1 flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Recherche en cours…
                </div>
              )}

              <div className="space-y-0.5 max-h-48 overflow-y-auto">
                {locResults.map((r, i) => (
                  <button
                    key={`${r.lat}-${r.lon}-${i}`}
                    type="button"
                    onClick={() => {
                      setCustomLoc(r);
                      setAutoDetectedInfo(null);
                      setShowLocPicker(false);
                      setLocQuery('');
                      setLocResults([]);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate font-medium text-slate-900 dark:text-slate-100">{r.label}</span>
                    {r.altitude !== undefined && (
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">{r.altitude}m</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Clean 2-Mode Switcher: 24h (Direct) vs 5 jours */}
      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-950/80 border border-slate-300/70 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            setMode('24h');
            setErrorMsg(null);
          }}
          className={`flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-left transition cursor-pointer ${
            mode === '24h'
              ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-900'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Radar className="h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black leading-tight truncate">
                24h · En direct
              </div>
              <div className={`text-[10px] sm:text-[11px] truncate ${mode === '24h' ? 'text-cyan-100' : 'text-slate-500 dark:text-slate-400'}`}>
                Radar 300 km, bruine, pluie/neige et satellite
              </div>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('5d');
            setErrorMsg(null);
          }}
          className={`flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-left transition cursor-pointer ${
            mode === '5d'
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-900'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Layers className="h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black leading-tight truncate">
                5 jours · Prévisions
              </div>
              <div className={`text-[10px] sm:text-[11px] truncate ${mode === '5d' ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                Pluie, neige, chaleur, soleil et meilleur jour
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* Quick prompts */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Raccourcis rapides ({mode === '24h' ? '24h' : '5 jours'})
        </div>
        <div className="flex flex-wrap gap-1.5">
          {quickPrompts.map((qp) => (
            <button
              key={qp.short}
              type="button"
              disabled={loading}
              onClick={() => {
                setQuestion(qp.text);
                runAssistant(qp.text, mode);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer disabled:opacity-50 ${
                qp.accent || 'hover:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
              }`}
            >
              {qp.icon}
              <span>{qp.short}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runAssistant(question, mode);
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={
            mode === '24h'
              ? `Posez une question sur les prochaines 24h pour ${targetLoc.name} (bruine, pluie-neige, nuages…)`
              : `Posez une question sur les 5 prochains jours pour ${targetLoc.name} (pluie, neige, soleil, chaleur…)`
          }
          className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          disabled={loading || (mode === '24h' && !question.trim())}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-4 py-2.5 text-sm font-bold transition cursor-pointer shrink-0 shadow-sm"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span>
            {loading
              ? mode === '24h'
                ? 'Vérification…'
                : 'Analyse…'
              : mode === '24h'
              ? 'Vérifier 24h'
              : 'Voir 5 jours'}
          </span>
        </button>
      </form>

      {/* Loading skeleton */}
      {loading && (
        <div className="rounded-xl border border-indigo-400/30 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 flex items-center gap-3 text-xs text-indigo-800 dark:text-indigo-200">
          <Loader2 className="h-5 w-5 animate-spin shrink-0" />
          <div>
            <div className="font-bold">
              {mode === '24h'
                ? 'On regarde le radar autour de vous, les nuages et les prochaines 24h…'
                : 'On compare plusieurs sources météo pour les 5 prochains jours…'}
            </div>
            <div className="opacity-80 mt-0.5">Lieu : {targetLoc.label}</div>
          </div>
        </div>
      )}

      {/* Error state */}
      {errorMsg && !loading && (
        <div className="rounded-xl border border-rose-400/50 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Active custom / auto-detected city banner */}
      {(autoDetectedInfo || customLoc) && !loading && (
        <div className="rounded-xl border border-cyan-400/50 bg-cyan-50/80 dark:bg-cyan-950/30 px-3.5 py-2.5 text-xs text-cyan-950 dark:text-cyan-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="truncate">
              {autoDetectedInfo ? 'Lieu détecté dans votre question : ' : 'Analyse sur un autre lieu : '}
              <strong>{(autoDetectedInfo || customLoc)?.label}</strong>
              {(autoDetectedInfo || customLoc)?.altitude !== undefined
                ? ` (${(autoDetectedInfo || customLoc)?.altitude} m)`
                : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setCustomLoc(null);
              setAutoDetectedInfo(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-white/70 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 cursor-pointer shrink-0"
          >
            <Navigation className="h-3 w-3" />
            Revenir à {station.name}
          </button>
        </div>
      )}

      {/* ================= MODE 1 RESULTS: 24H EN DIRECT ================= */}
      {mode === '24h' && (analysis || evidence) && !loading && (
        <div className="space-y-4 pt-1">
          {/* 1. Headline Verdict */}
          {analysis && (
            <div className={`rounded-xl border p-4 space-y-2.5 ${toneStyle(analysis.verdictTone)}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-black text-sm sm:text-base">
                  {analysis.cautionNeeded ? (
                    <ShieldAlert className="h-5 w-5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                  )}
                  <span>{analysis.verdictTitle}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  <span className="rounded-md border border-current/25 bg-white/45 dark:bg-black/25 px-2 py-0.5">
                    {analysis.cautionNeeded ? 'Prudence conseillée' : 'Risque limité'}
                  </span>
                  <span className="rounded-md border border-current/25 bg-white/45 dark:bg-black/25 px-2 py-0.5 tabular-nums">
                    Confiance {analysis.confidencePct}%
                  </span>
                </div>
              </div>

              {lastAsked && <div className="text-[11px] opacity-75 italic">« {lastAsked} »</div>}
              {analysis.bestSlotBadge && (
                <div className="rounded-lg border border-current/25 bg-white/60 dark:bg-black/30 px-3 py-1.5 text-xs font-black inline-flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>{analysis.bestSlotBadge}</span>
                </div>
              )}
              <p className="text-sm font-medium leading-relaxed">{analysis.directAnswer}</p>

              <div className="pt-2 border-t border-current/15 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Timing / Arrivée : {analysis.arrivalEstimate}
                </span>
              </div>
            </div>
          )}

          {/* 1b. Live Doppler Radar Pixel Verification vs 24h Forecast */}
          {evidence?.radarPixelAnalysis?.available && (() => {
            const rp = evidence.radarPixelAnalysis!;
            const isMismatch = rp.radarVsForecastMismatch;
            const isActive = rp.radarHasRainNow || rp.radarHasNearbyRain;
            const boxCls = isMismatch
              ? 'border-amber-500/70 bg-amber-50 dark:bg-amber-950/35 text-amber-950 dark:text-amber-100'
              : isActive
              ? 'border-sky-400/60 bg-sky-50/80 dark:bg-sky-950/30 text-sky-950 dark:text-sky-100'
              : 'border-emerald-400/45 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-950 dark:text-emerald-100';
            return (
              <div className={`rounded-xl border p-3.5 space-y-2.5 text-xs ${boxCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-black">
                    {isMismatch ? (
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    ) : (
                      <Radar className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    )}
                    <span>
                      {isMismatch
                        ? 'Radar en direct prioritaire : pluie vue sur le radar mais absente de la courbe 24h'
                        : isActive
                        ? 'Radar Doppler en direct : précipitations confirmées'
                        : 'Radar Doppler en direct : aucun écho au-dessus de vous'}
                    </span>
                  </div>
                  {rp.latestTimeIso && (
                    <span className="text-[10px] font-mono opacity-80 shrink-0">
                      Image {formatTimeFr(rp.latestTimeIso)} · {rp.frameCountUsed} frames
                    </span>
                  )}
                </div>

                <p className="leading-relaxed font-medium opacity-95">
                  {rp.mismatchSummary || rp.summaryText}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="rounded-lg bg-white/70 dark:bg-slate-950/60 border border-black/5 dark:border-white/10 p-2">
                    <div className="text-[10px] opacity-75">Sur la ville (0–12 km)</div>
                    <div className="font-black mt-0.5 tabular-nums">
                      {rp.radarHasRainNow ? `${rp.overStation.wetRatioPct}% · ${rp.overStation.intensityLabel}` : 'Sec (0 écho)'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/70 dark:bg-slate-950/60 border border-black/5 dark:border-white/10 p-2">
                    <div className="text-[10px] opacity-75">Proche (0–25 km)</div>
                    <div className="font-black mt-0.5 tabular-nums">
                      {rp.nearby25km.wetRatioPct > 0 ? `${rp.nearby25km.wetRatioPct}% humide` : 'Sec'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/70 dark:bg-slate-950/60 border border-black/5 dark:border-white/10 p-2">
                    <div className="text-[10px] opacity-75">Cellule la plus proche</div>
                    <div className="font-black mt-0.5 truncate">
                      {rp.nearestWetCell
                        ? `${rp.nearestWetCell.distanceKm} km ${rp.nearestWetCell.bearingCompass}`
                        : '> 120 km'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/70 dark:bg-slate-950/60 border border-black/5 dark:border-white/10 p-2">
                    <div className="text-[10px] opacity-75">Évolution ~20 min</div>
                    <div className="font-black mt-0.5 truncate" title={rp.trendLabel}>
                      {rp.trend === 'intensifying'
                        ? 'En arrivée'
                        : rp.trend === 'approaching'
                        ? 'En approche'
                        : rp.trend === 'clearing'
                        ? 'En évacuation'
                        : rp.trend === 'steady'
                        ? 'Stationnaire'
                        : 'Calme'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 2. Reliable Multi-Model Cross-Check (24h) */}
          {multiModel24h && (() => {
            const relLabel = multiModel24h.reliabilityLabel || reliabilityTextFallback(multiModel24h.agreementPct);
            const coreCount = multiModel24h.coreModelsCount ?? multiModel24h.modelsCount;
            const outlierCount = multiModel24h.outlierCount ?? 0;
            const fallbackRain: RobustRange = multiModel24h.rainRange ?? {
              min: multiModel24h.rainMinMm, p10: multiModel24h.rainMinMm, p25: multiModel24h.rainMinMm,
              med: multiModel24h.rainMedMm, p75: multiModel24h.rainMaxMm, p90: multiModel24h.rainMaxMm,
              max: multiModel24h.rainMaxMm, iqr: 0, outlierCount: 0, coreCount: multiModel24h.modelsCount,
            };
            const fallbackTMin: RobustRange = multiModel24h.tMinRange ?? {
              min: multiModel24h.tMinSpreadC[0], p10: multiModel24h.tMinSpreadC[0], p25: multiModel24h.tMinSpreadC[0],
              med: Number(((multiModel24h.tMinSpreadC[0] + multiModel24h.tMinSpreadC[1]) / 2).toFixed(1)),
              p75: multiModel24h.tMinSpreadC[1], p90: multiModel24h.tMinSpreadC[1], max: multiModel24h.tMinSpreadC[1],
              iqr: 0, outlierCount: 0, coreCount: multiModel24h.modelsCount,
            };
            const fallbackTMax: RobustRange = multiModel24h.tMaxRange ?? {
              min: multiModel24h.tMaxSpreadC[0], p10: multiModel24h.tMaxSpreadC[0], p25: multiModel24h.tMaxSpreadC[0],
              med: Number(((multiModel24h.tMaxSpreadC[0] + multiModel24h.tMaxSpreadC[1]) / 2).toFixed(1)),
              p75: multiModel24h.tMaxSpreadC[1], p90: multiModel24h.tMaxSpreadC[1], max: multiModel24h.tMaxSpreadC[1],
              iqr: 0, outlierCount: 0, coreCount: multiModel24h.modelsCount,
            };
            const fallbackGust: RobustRange = multiModel24h.gustRange ?? {
              min: Math.round(multiModel24h.gustMaxKmh * 0.7), p10: Math.round(multiModel24h.gustMaxKmh * 0.75),
              p25: Math.round(multiModel24h.gustMaxKmh * 0.8), med: Math.round(multiModel24h.gustMaxKmh * 0.9),
              p75: multiModel24h.gustMaxKmh, p90: multiModel24h.gustMaxKmh, max: multiModel24h.gustMaxKmh,
              iqr: 0, outlierCount: 0, coreCount: multiModel24h.modelsCount,
            };
            return (
              <div className="rounded-xl border border-indigo-400/35 bg-indigo-50/55 dark:bg-indigo-950/25 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-indigo-950 dark:text-indigo-100">
                    <Scale className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Cross-check fiable ({multiModel24h.modelsCount} modèles · 24h)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                    <span className={`rounded-md border px-2 py-0.5 tabular-nums ${reliabilityBadgeCls(multiModel24h.agreementPct)}`}>
                      {relLabel} · {multiModel24h.agreementPct}%
                    </span>
                    <span className="rounded-md border border-slate-300/70 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 px-2 py-0.5 text-slate-700 dark:text-slate-300 tabular-nums">
                      {coreCount}/{multiModel24h.modelsCount} cohérents
                    </span>
                  </div>
                </div>

                <div className="text-[10.5px] text-indigo-900/75 dark:text-indigo-200/75 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>La barre pleine indique la <strong>tranche fiable</strong> (cœur des modèles, hors valeurs isolées).</span>
                  {outlierCount > 0 && (
                    <span className="text-amber-700 dark:text-amber-300 font-semibold">
                      {outlierCount} modèle{outlierCount > 1 ? 's' : ''} hors tendance écarté{outlierCount > 1 ? 's' : ''}
                    </span>
                  )}
                  {multiModel24h.hailRiskModelsCount > 0 && (
                    <span className="text-orange-700 dark:text-orange-300 font-bold">
                      Risque grêle signalé ({multiModel24h.hailRiskModelsCount}/{multiModel24h.modelsCount})
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <CrossCheckRangeBar
                    label="Pluie 24h"
                    unit=" mm"
                    range={fallbackRain}
                    accentClass="bg-sky-500"
                    icon={<CloudRain className="h-3.5 w-3.5 text-sky-500 shrink-0" />}
                    extraNote={`${multiModel24h.rainModelsPct}% humides`}
                  />
                  <CrossCheckRangeBar
                    label="Temp. min"
                    unit="°C"
                    range={fallbackTMin}
                    accentClass="bg-cyan-500"
                    icon={<Snowflake className="h-3.5 w-3.5 text-cyan-500 shrink-0" />}
                  />
                  <CrossCheckRangeBar
                    label="Temp. max"
                    unit="°C"
                    range={fallbackTMax}
                    accentClass="bg-amber-500"
                    icon={<ThermometerSun className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                  />
                  <CrossCheckRangeBar
                    label="Rafales"
                    unit=" km/h"
                    range={fallbackGust}
                    accentClass="bg-teal-500"
                    icon={<Wind className="h-3.5 w-3.5 text-teal-500 shrink-0" />}
                  />
                </div>

                {multiModel24h.snowMaxCm >= 0.1 && multiModel24h.snowRange && (
                  <CrossCheckRangeBar
                    label="Neige 24h"
                    unit=" cm"
                    range={multiModel24h.snowRange}
                    accentClass="bg-indigo-400"
                    icon={<Snowflake className="h-3.5 w-3.5 text-indigo-400 shrink-0" />}
                    extraNote={`${multiModel24h.snowModelsPct}% des modèles`}
                  />
                )}

                <details className="group pt-0.5">
                  <summary className="list-none inline-flex items-center gap-1 text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer hover:underline select-none">
                    <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                    Voir les {multiModel24h.modelsCount} sources météo comparées
                  </summary>
                  <p className="mt-1.5 text-[10.5px] text-indigo-900/75 dark:text-indigo-200/75 leading-relaxed">
                    {multiModel24h.modelsUsed.join(' · ')}
                  </p>
                </details>
              </div>
            );
          })()}

          {/* 3. Live Snapshot (6 KPIs) */}
          {evidence && (
            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Repères en direct
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                  <div className="text-[10px] font-semibold text-slate-500">Temp. / Ressenti</div>
                  <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {evidence.current.tempC}°C / {evidence.current.feelsLikeC}°C
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                  <div className="text-[10px] font-semibold text-slate-500">Limite gel / Alt.</div>
                  <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {evidence.current.freezingLevelM !== null ? `${evidence.current.freezingLevelM} m` : '—'} / {evidence.altitudeM} m
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                  <div className="text-[10px] font-semibold text-slate-500">Ce qui tombe</div>
                  <div className="font-black text-slate-900 dark:text-white truncate mt-0.5 flex items-center gap-1">
                    {evidence.current.snowCmH >= 0.05 && <Snowflake className="h-3 w-3 text-cyan-400 shrink-0" />}
                    <span className="truncate">{evidence.current.phaseLabel}</span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                  <div className="text-[10px] font-semibold text-slate-500">Durée pluie 24h</div>
                  <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {evidence.forecastSummary24h.precipDurationLabel}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                  <div className="text-[10px] font-semibold text-slate-500">Dans les 300 km</div>
                  <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                    {evidence.approachingEchoes.length} vers vous · {evidence.recedingEchoes.length} loin
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                  <div className="text-[10px] font-semibold text-slate-500">Vent &amp; orage</div>
                  <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5 flex items-center gap-1 truncate">
                    <Compass className="h-3 w-3 text-teal-500 shrink-0" />
                    <span className="truncate">
                      {evidence.current.windGustKmh} km/h · {evidence.forecastSummary24h.hasHailRisk ? 'Grêle ?' : evidence.forecastSummary24h.stormHoursCount > 0 ? 'Orage possible' : 'Calme'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Practical 24h key windows strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1 text-[11px]">
                <div className="rounded-lg border border-amber-300/40 dark:border-amber-700/40 bg-amber-50/60 dark:bg-amber-950/20 px-3 py-2 flex items-start gap-2">
                  <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                      Soleil {evidence.forecastSummary24h.sunshineHours24h !== undefined ? `(~${evidence.forecastSummary24h.sunshineHours24h.toFixed(1).replace('.', ',')} h)` : ''}
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                      {evidence.forecastSummary24h.bestSunWindow || 'Aucune éclaircie franche sur 24h'}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-emerald-300/40 dark:border-emerald-700/40 bg-emerald-50/60 dark:bg-emerald-950/20 px-3 py-2 flex items-start gap-2">
                  <Footprints className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                      Meilleure sortie
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                      {evidence.forecastSummary24h.bestOutingWindow || 'Pas de long créneau sec idéal'}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-violet-300/40 dark:border-violet-700/40 bg-violet-50/60 dark:bg-violet-950/20 px-3 py-2 flex items-start gap-2">
                  <CloudLightning className="h-3.5 w-3.5 text-violet-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-violet-800 dark:text-violet-300">
                      Orages &amp; grêle
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                      {evidence.forecastSummary24h.hasHailRisk
                        ? `Grêle possible : ${evidence.forecastSummary24h.hailWindow || '24h'}`
                        : evidence.forecastSummary24h.stormHoursCount > 0
                        ? `Orages : ${evidence.forecastSummary24h.stormWindow || `${evidence.forecastSummary24h.stormHoursCount} h`}`
                        : 'Risque très faible sur 24h'}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-cyan-300/40 dark:border-cyan-700/40 bg-cyan-50/60 dark:bg-cyan-950/20 px-3 py-2 flex items-start gap-2">
                  <Snowflake className="h-3.5 w-3.5 text-cyan-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-cyan-800 dark:text-cyan-300">
                      Neige · Gel · Verglas
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                      {evidence.forecastSummary24h.hasVerglasRisk
                        ? `Verglas : ${evidence.forecastSummary24h.verglasWindow || '24h'}`
                        : evidence.forecastSummary24h.hasSnowRisk
                        ? `Neige : ${evidence.forecastSummary24h.snowWindow || 'possible'}`
                        : evidence.forecastSummary24h.frostWindow
                        ? `Gel : ${evidence.forecastSummary24h.frostWindow}`
                        : 'Ni neige, ni gel, ni verglas'}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-teal-300/40 dark:border-teal-700/40 bg-teal-50/60 dark:bg-teal-950/20 px-3 py-2 flex items-start gap-2">
                  <Wind className="h-3.5 w-3.5 text-teal-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-teal-800 dark:text-teal-300">
                      Vent calme &amp; pic
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                      {evidence.forecastSummary24h.calmestWindWindow
                        ? `${evidence.forecastSummary24h.calmestWindWindow}`
                        : `Pic ${evidence.forecastSummary24h.maxGust24hKmh} km/h`}
                      {evidence.forecastSummary24h.maxGustTime ? ` · pic ${evidence.forecastSummary24h.maxGustTime}` : ''}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-pink-300/40 dark:border-pink-700/40 bg-pink-50/60 dark:bg-pink-950/20 px-3 py-2 flex items-start gap-2">
                  <Shirt className="h-3.5 w-3.5 text-pink-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-pink-800 dark:text-pink-300">
                      Séchage linge
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                      {evidence.forecastSummary24h.laundryWindow
                        ? `Dehors : ${evidence.forecastSummary24h.laundryWindow}`
                        : 'À l’intérieur (air humide / averses)'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 4. Terrain & Radar Group */}
          {evidence && (
            <div className="space-y-3">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Terrain, bruine &amp; radar (300 km)
              </div>

              {/* 300 km Trajectory Breakdown */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Radar className="h-4 w-4 text-cyan-500" />
                    Trajectoires autour de vous (vent d’{evidence.current.windDirCompass})
                  </div>
                  <span className="text-[10px] font-mono text-slate-500">
                    {evidence.activeEchoesCount} zone(s) active(s)
                  </span>
                </div>

                {analysis?.movementSummary && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {analysis.movementSummary}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
                  {/* Approaching */}
                  <div className="rounded-lg border border-amber-400/40 bg-amber-50/60 dark:bg-amber-950/20 p-2.5 space-y-1.5">
                    <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <ArrowDownLeft className="h-3.5 w-3.5" />
                      Vient vers vous ({evidence.approachingEchoes.length})
                    </div>
                    {evidence.approachingEchoes.length === 0 ? (
                      <div className="text-slate-500">Rien ne fonce droit sur vous.</div>
                    ) : (
                      evidence.approachingEchoes.slice(0, 4).map((c, idx) => (
                        <div key={`app-${idx}`} className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {c.distanceKm} km {c.bearingCompass} ·{' '}
                            <span className={`px-1 rounded border text-[10px] ${phasePillCls(c.phaseId)}`}>{c.phaseLabel}</span>
                          </span>
                          <span className="font-mono text-amber-800 dark:text-amber-200 shrink-0">
                            {formatEta(c.etaMinutes)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Tangential */}
                  <div className="rounded-lg border border-slate-300/70 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-2.5 space-y-1.5">
                    <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <MoveHorizontal className="h-3.5 w-3.5" />
                      Passe à côté ({evidence.tangentialEchoes.length})
                    </div>
                    {evidence.tangentialEchoes.length === 0 ? (
                      <div className="text-slate-500">Rien qui passe à côté.</div>
                    ) : (
                      evidence.tangentialEchoes.slice(0, 4).map((c, idx) => (
                        <div key={`tan-${idx}`} className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {c.distanceKm} km {c.bearingCompass} ·{' '}
                            <span className={`px-1 rounded border text-[10px] ${phasePillCls(c.phaseId)}`}>{c.phaseLabel}</span>
                          </span>
                          <span className="font-mono text-slate-500 shrink-0">{c.rainMmH} mm/h</span>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Receding */}
                  <div className="rounded-lg border border-emerald-400/40 bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5 space-y-1.5">
                    <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      S’éloigne ({evidence.recedingEchoes.length})
                    </div>
                    {evidence.recedingEchoes.length === 0 ? (
                      <div className="text-slate-500">Rien qui s’éloigne.</div>
                    ) : (
                      evidence.recedingEchoes.slice(0, 4).map((c, idx) => (
                        <div key={`rec-${idx}`} className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {c.distanceKm} km {c.bearingCompass} ·{' '}
                            <span className={`px-1 rounded border text-[10px] ${phasePillCls(c.phaseId)}`}>{c.phaseLabel}</span>
                          </span>
                          <span className="font-mono text-emerald-700 dark:text-emerald-300 shrink-0">{c.rainMmH} mm/h</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Dedicated Drizzle & Light Rain box */}
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                  evidence.drizzleAnalysis.radarBlindspotWarning
                    ? 'border-sky-400/70 bg-sky-50/80 dark:bg-sky-950/35 text-sky-950 dark:text-sky-100'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                  <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
                    <Droplets className="h-4 w-4" />
                    Bruine et petites pluies — {evidence.drizzleAnalysis.statusLabel}
                  </span>
                  <span className="text-[10px] font-mono opacity-80">
                    Humidité {evidence.current.humidityPct}% · Nuages bas {evidence.current.cloudLowPct}%
                  </span>
                </div>
                <p className="leading-relaxed opacity-90">
                  {analysis?.drizzleAssessment || evidence.drizzleAnalysis.explanation}
                </p>
              </div>

              {/* Detailed Radar + Satellite panels + Real live tiles */}
              {analysis && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-cyan-700 dark:text-cyan-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Radar className="h-4 w-4" />
                        Radar pluie / neige (300 km)
                      </span>
                      {evidence.rainviewer.radarTimeIso && (
                        <span className="text-[10px] font-mono text-slate-500">
                          Capture {formatTimeFr(evidence.rainviewer.radarTimeIso)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {analysis.radarAnalysis}
                    </p>
                    {evidence.rainviewer.radarTileUrl && (
                      <div className="relative h-32 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
                        <img
                          src={evidence.rainviewer.radarTileUrl}
                          alt={`Radar précipitations RainViewer ~300 km pour ${evidence.locationName}`}
                          className="w-full h-full object-cover opacity-90"
                        />
                        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-24 w-24 rounded-full border border-dashed border-cyan-300/60 pointer-events-none" />
                        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-rose-500 border-2 border-white shadow" />
                        <span className="absolute left-2 top-2 rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-mono text-cyan-200">
                          Vue ~300 km
                        </span>
                        {onOpenRadar && (
                          <button
                            type="button"
                            onClick={onOpenRadar}
                            className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-slate-950/85 hover:bg-slate-900 border border-slate-700 px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                          >
                            <span>Giga Radar</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Satellite className="h-4 w-4" />
                        Nuages &amp; image satellite
                      </span>
                      {evidence.rainviewer.satelliteTimeIso && (
                        <span className="text-[10px] font-mono text-slate-500">
                          Capture {formatTimeFr(evidence.rainviewer.satelliteTimeIso)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {analysis.satelliteAnalysis}
                    </p>
                    {evidence.rainviewer.satelliteTileUrl && (
                      <div className="relative h-32 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
                        <img
                          src={evidence.rainviewer.satelliteTileUrl}
                          alt={`Image satellite infrarouge pour ${evidence.locationName}`}
                          className="w-full h-full object-cover opacity-90"
                        />
                        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-indigo-400 border-2 border-white shadow" />
                        <div className="absolute left-2 bottom-2 rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-mono text-slate-200">
                          Bas {evidence.current.cloudLowPct}% · Moy {evidence.current.cloudMidPct}% · Haut {evidence.current.cloudHighPct}%
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. Field advice */}
          {analysis && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5 text-xs text-emerald-950 dark:text-emerald-100 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Conseil terrain / randonnée : </span>
                <span>{analysis.fieldAdvice}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= MODE 2 RESULTS: 5 JOURS PRÉVISIONS ================= */}
      {mode === '5d' && (ensembleAnalysis || ensembleEvidence) && !loading && (
        <div className="space-y-4 pt-1">
          {/* 1. Headline Verdict */}
          {ensembleAnalysis && ensembleEvidence && (() => {
            const pct = ensembleEvidence.periodHighlights.overallAgreementPct;
            const relLabel = ensembleEvidence.periodHighlights.reliabilityLabel || reliabilityTextFallback(pct);
            return (
              <div className="rounded-xl border border-indigo-400/50 bg-indigo-50/70 dark:bg-indigo-950/35 p-4 space-y-2.5 text-slate-900 dark:text-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-black text-sm sm:text-base">
                    <Layers className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>{ensembleAnalysis.verdictTitle}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                    <span className={`rounded-md border px-2 py-0.5 tabular-nums ${reliabilityBadgeCls(pct)}`}>
                      {relLabel} · {pct}%
                    </span>
                    <span className="rounded-md border border-indigo-400/40 bg-white/60 dark:bg-black/30 px-2 py-0.5 tabular-nums">
                      Confiance {ensembleAnalysis.confidencePct}%
                    </span>
                  </div>
                </div>
                {lastAsked && <div className="text-[11px] opacity-75 italic">« {lastAsked} »</div>}
                <p className="text-sm font-medium leading-relaxed">{ensembleAnalysis.directAnswer}</p>
              </div>
            );
          })()}

          {/* 2. Reliable 5-Day Cross-Check Summary */}
          {ensembleEvidence && (() => {
            const h = ensembleEvidence.periodHighlights;
            const relLabel = h.reliabilityLabel || reliabilityTextFallback(h.overallAgreementPct);
            return (
              <div className="rounded-xl border border-indigo-400/35 bg-indigo-50/55 dark:bg-indigo-950/25 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-indigo-950 dark:text-indigo-100">
                    <Scale className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Cross-check fiable sur 5 jours ({ensembleEvidence.modelsUsed.length} modèles)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                    <span className={`rounded-md border px-2 py-0.5 tabular-nums ${reliabilityBadgeCls(h.overallAgreementPct)}`}>
                      {relLabel} · {h.overallAgreementPct}%
                    </span>
                    {(h.maxOutlierCount ?? 0) > 0 && (
                      <span className="rounded-md border border-amber-400/45 bg-amber-50/80 dark:bg-amber-950/40 px-2 py-0.5 text-amber-800 dark:text-amber-200 tabular-nums">
                        Scénarios isolés filtrés
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {h.totalRainRange && (
                    <CrossCheckRangeBar
                      label="Cumul pluie (5j)"
                      unit=" mm"
                      range={h.totalRainRange}
                      accentClass="bg-sky-500"
                      icon={<CloudRain className="h-3.5 w-3.5 text-sky-500 shrink-0" />}
                      extraNote={`pic ${h.anyRainRiskPct}%`}
                    />
                  )}
                  {h.tMinLowRange && (
                    <CrossCheckRangeBar
                      label="Point le plus froid"
                      unit="°C"
                      range={h.tMinLowRange}
                      accentClass="bg-cyan-500"
                      icon={<Snowflake className="h-3.5 w-3.5 text-cyan-500 shrink-0" />}
                      extraNote={h.coldestDayLabel}
                    />
                  )}
                  {h.tMaxPeakRange && (
                    <CrossCheckRangeBar
                      label="Pic le plus doux"
                      unit="°C"
                      range={h.tMaxPeakRange}
                      accentClass="bg-amber-500"
                      icon={<ThermometerSun className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                      extraNote={h.hottestDayLabel}
                    />
                  )}
                  {h.gustPeakRange && (
                    <CrossCheckRangeBar
                      label="Rafales max (5j)"
                      unit=" km/h"
                      range={h.gustPeakRange}
                      accentClass="bg-teal-500"
                      icon={<Wind className="h-3.5 w-3.5 text-teal-500 shrink-0" />}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-600 dark:text-slate-300 pt-0.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                    <span>Plus ensoleillé : <strong className="text-slate-900 dark:text-white">{h.sunniestDayLabel}</strong></span>
                    <span>Plus humide : <strong className="text-slate-900 dark:text-white">{h.wettestDayLabel}</strong></span>
                    {h.maxSnowRiskPct > 0 && (
                      <span>Neige max : <strong className="text-cyan-700 dark:text-cyan-300">{h.maxSnowRiskPct}%</strong></span>
                    )}
                    {h.maxFrostProbPct > 0 && (
                      <span>Gel : <strong className="text-cyan-700 dark:text-cyan-300">{h.maxFrostProbPct}%</strong></span>
                    )}
                    {h.maxHot30ProbPct > 0 && (
                      <span>&gt;30 °C : <strong className="text-amber-700 dark:text-amber-300">{h.maxHot30ProbPct}%</strong></span>
                    )}
                    {h.maxStormProbPct > 0 && (
                      <span>Orage : <strong className="text-rose-700 dark:text-rose-300">{h.maxStormProbPct}%</strong></span>
                    )}
                  </div>

                  <details className="group">
                    <summary className="list-none inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer hover:underline select-none">
                      <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
                      Sources ({ensembleEvidence.modelsUsed.length})
                    </summary>
                    <p className="mt-1.5 text-[10.5px] text-indigo-900/75 dark:text-indigo-200/75 leading-relaxed">
                      {ensembleEvidence.modelsUsed.join(' · ')}
                    </p>
                  </details>
                </div>
              </div>
            );
          })()}

          {/* 3. 5-Day Multi-Model Practical Matrix */}
          {ensembleEvidence && (
            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Jour par jour (tranches fiables)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-2.5">
                {ensembleEvidence.days.map((d) => {
                  const tMinP25 = d.tMinRange ? d.tMinRange.p25 : d.tMinMin;
                  const tMinP75 = d.tMinRange ? d.tMinRange.p75 : d.tMinMax;
                  const tMaxP25 = d.tMaxRange ? d.tMaxRange.p25 : d.tMaxMin;
                  const tMaxP75 = d.tMaxRange ? d.tMaxRange.p75 : d.tMaxMax;
                  const rainP25 = d.rainRange ? d.rainRange.p25 : d.rainMinMm;
                  const rainP75 = d.rainRange ? d.rainRange.p75 : d.rainMaxMm;
                  return (
                    <div
                      key={d.date}
                      className={`rounded-xl border p-3 text-xs space-y-2 ${
                        d.freezingRainRisk
                          ? 'border-rose-500 ring-1 ring-rose-400/40 bg-rose-50/75 dark:bg-rose-950/35'
                          : d.snowProbPct >= 40
                          ? 'border-cyan-500 ring-1 ring-cyan-400/30 bg-cyan-50/60 dark:bg-cyan-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-black text-slate-900 dark:text-white leading-tight truncate">{d.dayLabel}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{d.dominantLabel}</div>
                        </div>
                        <div className="flex flex-col items-end gap-0.5 shrink-0">
                          <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${reliabilityBadgeCls(d.agreementPct)}`}>
                            {d.agreementPct}%
                          </span>
                          {(d.outlierCount ?? 0) > 0 && (
                            <span className="text-[9px] text-amber-700 dark:text-amber-300 font-semibold">
                              {d.outlierCount} écarté{(d.outlierCount ?? 0) > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Temps: Median bold + P25–P75 reliable tranche */}
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-2 tabular-nums space-y-0.5">
                        <div className="flex items-center justify-between font-black text-sm">
                          <span className="text-sky-600 dark:text-sky-400">{String(d.tMinMed).replace('.', ',')}°</span>
                          <span className="text-amber-600 dark:text-amber-400">{String(d.tMaxMed).replace('.', ',')}°</span>
                        </div>
                        <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-between">
                          <span>{fmtBandFr(tMinP25, tMinP75, '°')}</span>
                          <span>{fmtBandFr(tMaxP25, tMaxP75, '°')}</span>
                        </div>
                      </div>

                      {/* Practical metrics */}
                      <div className="space-y-1 text-[11px] tabular-nums">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-slate-500 inline-flex items-center gap-1"><CloudRain className="h-3 w-3 text-sky-500" />Pluie</span>
                          <span className="font-bold text-slate-900 dark:text-white text-right">
                            {d.rainProbModelsPct}% · {fmtBandFr(rainP25, rainP75, ' mm')}
                          </span>
                        </div>
                        {d.drizzleRiskPct >= 25 && (
                          <div className="flex items-center justify-between text-sky-700 dark:text-sky-300">
                            <span>Bruine / fin</span>
                            <span className="font-bold">{d.drizzleRiskPct}%</span>
                          </div>
                        )}
                        {(d.snowProbPct > 0 || d.frostProbPct > 0 || d.freezingRainRisk) && (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 inline-flex items-center gap-1"><Snowflake className="h-3 w-3 text-cyan-500" />Neige / Gel</span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {d.freezingRainRisk ? 'Verglas' : `${d.snowProbPct}% / ${d.frostProbPct}%`}
                            </span>
                          </div>
                        )}
                        {(d.warm25ProbPct > 0 || d.hot30ProbPct > 0) && (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 inline-flex items-center gap-1"><ThermometerSun className="h-3 w-3 text-amber-500" />Chaleur</span>
                            <span className="font-bold text-amber-700 dark:text-amber-300">
                              {d.hot30ProbPct > 0 ? `>30°: ${d.hot30ProbPct}%` : `>25°: ${d.warm25ProbPct}%`}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 inline-flex items-center gap-1"><Sun className="h-3 w-3 text-yellow-500" />Soleil / UV</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {d.sunshineHoursMed}h · UV {d.uvMax}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 inline-flex items-center gap-1"><Wind className="h-3 w-3 text-teal-500" />Rafales</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {d.gustRange ? fmtBandFr(d.gustRange.p25, d.gustRange.p75, ' km/h') : `${d.gustMaxMedKmh} km/h`}
                          </span>
                        </div>
                        {d.stormProbPct > 0 && (
                          <div className="flex items-center justify-between text-rose-700 dark:text-rose-300">
                            <span className="inline-flex items-center gap-1"><Zap className="h-3 w-3" />Orage</span>
                            <span className="font-bold">{d.stormProbPct}%</span>
                          </div>
                        )}
                      </div>

                      {/* Outdoor score bar */}
                      <div className="pt-1 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-slate-500">Sortie plein air</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{d.outdoorScore}/100</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              d.outdoorScore >= 70
                                ? 'bg-emerald-500'
                                : d.outdoorScore >= 45
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${d.outdoorScore}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Organized 2×2 practical summary + footer pair */}
          {ensembleAnalysis && (
            <div className="space-y-2.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Détail pratique
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3 space-y-1">
                  <div className="font-bold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1.5">
                    <CloudRain className="h-4 w-4" />
                    Pluie, bruine, neige &amp; verglas
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{ensembleAnalysis.rainAndSnowSummary}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3 space-y-1">
                  <div className="font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5">
                    <ThermometerSun className="h-4 w-4" />
                    Températures, gel &amp; risque &gt; 30 °C
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{ensembleAnalysis.tempAndHeatSummary}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3 space-y-1">
                  <div className="font-bold text-yellow-700 dark:text-yellow-300 inline-flex items-center gap-1.5">
                    <Sun className="h-4 w-4" />
                    Soleil, UV &amp; créneaux pratiques
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{ensembleAnalysis.sunAndOutdoorSummary}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3 space-y-1">
                  <div className="font-bold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1.5">
                    <Wind className="h-4 w-4" />
                    Vent, rafales &amp; orages
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{ensembleAnalysis.windAndStormSummary}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 text-emerald-950 dark:text-emerald-100 flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Meilleur jour : </span>
                    <span>{ensembleAnalysis.bestDayAdvice}</span>
                  </div>
                </div>
                <div className="rounded-xl border border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 p-3 text-amber-950 dark:text-amber-100 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Vigilance / incertitude : </span>
                    <span>{ensembleAnalysis.biggestWatchout}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
