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
} from 'lucide-react';
import { LocationPoint, CurrentWeather } from '../types/weather';

type AssistantMode = 'both' | 'radar300' | 'ensemble5d';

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
    dominantPhase24h: string;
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
}

// ---------- Mode 2: Ensemble 5 jours types ----------
interface EnsembleDaySummary {
  date: string;
  dayLabel: string;
  modelsCount: number;
  tMinMed: number;
  tMinMin: number;
  tMinMax: number;
  tMaxMed: number;
  tMaxMin: number;
  tMaxMax: number;
  rainMedMm: number;
  rainMinMm: number;
  rainMaxMm: number;
  rainProbModelsPct: number;
  rain5mmProbPct: number;
  drizzleRiskPct: number;
  snowProbPct: number;
  snowMedCm: number;
  snowMaxCm: number;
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
  cloudMeanPct: number;
  sunnyDayProbPct: number;
  greyDayProbPct: number;
  uvMax: number;
  gustMaxMedKmh: number;
  gustMaxMinKmh: number;
  gustMaxHighKmh: number;
  gust50ProbPct: number;
  gust70ProbPct: number;
  stormProbPct: number;
  capeMaxMed: number;
  outdoorScore: number;
  agreementPct: number;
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
    maxTempPeakC: number;
    minTempLowC: number;
    anyRainRiskPct: number;
    totalRainMedMm: number;
    maxSnowRiskPct: number;
    totalSnowMaxCm: number;
    maxHot30ProbPct: number;
    maxWarm25ProbPct: number;
    maxFrostProbPct: number;
    maxStormProbPct: number;
    maxGustPeakKmh: number;
    sunniestDayLabel: string;
    wettestDayLabel: string;
    hottestDayLabel: string;
    coldestDayLabel: string;
  };
}

const RADAR_QUICK_PROMPTS = [
  {
    short: 'Pluie ou pluie-neige ?',
    text: "Les prévisions disent qu'il pleut mais j'ai l'impression qu'il y a de la pluie-neige : vérifie avec le radar, la température et l'altitude si c'est vrai.",
  },
  {
    short: 'Bruine / petite pluie ?',
    text: "Analyse finement s'il y a de la bruine ou des petites pluies (même faibles ou peu visibles sur le radar) actuellement et dans les prochaines heures.",
  },
  {
    short: 'Trajectoires 300 km',
    text: "Dans un rayon de 300 km, quelles perturbations se rapprochent, passent à côté ou s'éloignent, et dans combien de temps arrivent-elles ?",
  },
  {
    short: 'Nuages menaçants en rando',
    text: "Je vois des nuages menaçants en randonnée : faut-il s'en méfier selon le radar 300 km et le satellite, et quel risque d'orage ou de rafales ?",
  },
];

const ENSEMBLE_QUICK_PROMPTS = [
  {
    short: 'Résumé pratique 5 jours',
    text: 'Fais-moi un résumé pratique complet sur les 5 prochains jours : pluie, bruine, neige, chaleur, soleil, UV, vent, orages et meilleur jour pour sortir.',
  },
  {
    short: 'Risque pluie, bruine ou neige',
    text: 'Quel est le risque de pluie, de bruine, de neige ou de verglas sur les 5 prochains jours selon l’ensemble des modèles, avec les cumuls et probabilités ?',
  },
  {
    short: 'Risque de dépasser 30 °C ?',
    text: 'Quel est le risque de dépasser 25 °C, 30 °C ou 35 °C sur les 5 prochains jours, ou au contraire d’avoir des gelées ?',
  },
  {
    short: 'Soleil, UV & meilleur créneau',
    text: 'Quel sera l’ensoleillement, l’indice UV et quel est le meilleur jour sur les 5 prochains jours pour la randonnée ou les activités extérieures ?',
  },
];

const BOTH_QUICK_PROMPTS = [
  {
    short: 'Bilan complet (300 km + 5j)',
    text: 'Analyse complète : vérifie ce qui arrive dans un rayon de 300 km (pluie, bruine, pluie-neige, trajectoires et satellite) et résume les 5 prochains jours (risque >30°C, pluie, neige, soleil, UV, vent et orages).',
  },
  {
    short: 'Pluie, bruine ou pluie-neige ?',
    text: "Vérifie en direct s'il y a de la bruine, de la pluie ou de la pluie-neige autour de moi (rayon 300 km) et quel est le risque pluie/neige/verglas sur les 5 prochains jours.",
  },
  {
    short: 'Rando & meilleur créneau',
    text: "Faut-il se méfier des nuages ou dégradations actuellement dans un rayon de 300 km, et quel est le meilleur jour sur les 5 prochains jours pour sortir en extérieur ?",
  },
  {
    short: 'Chaleur >30 °C, soleil & vent',
    text: 'Fais un point sur les rafales, le soleil, l’UV et le risque de dépasser 25/30 °C sur 5 jours ainsi que la situation radar/satellite en direct.',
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
  if (phaseId === 'NEIGE') return 'bg-cyan-50 text-cyan-950 border-cyan-500 dark:bg-white/20 dark:text-white dark:border-cyan-300/70';
  if (phaseId === 'PLUIE_NEIGE') return 'bg-violet-500/20 text-violet-800 dark:text-violet-200 border-violet-400/60';
  if (phaseId === 'GRESIL') return 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-400/60';
  return 'bg-sky-500/15 text-sky-800 dark:text-sky-200 border-sky-400/40';
}

export const FieldRadarAssistantCard: React.FC<FieldRadarAssistantCardProps> = ({
  station,
  weather,
  onOpenRadar,
  externalPrompt,
}) => {
  const [mode, setMode] = useState<AssistantMode>('both');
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

  const targetLoc: SearchLoc = customLoc || {
    name: station.name,
    label: `${station.name}${station.department ? ` (${station.department})` : ''}`,
    lat: station.latitude,
    lon: station.longitude,
    altitude: station.altitude,
  };

  useEffect(() => {
    setCustomLoc(null);
    setAutoDetectedInfo(null);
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
      if (!q && targetMode === 'radar300') return;
      const initialLoc = overrideLoc || targetLoc;
      setLoading(true);
      setErrorMsg(null);
      setAutoDetectedInfo(null);
      setLastAsked(
        q ||
          (targetMode === 'both'
            ? 'Bilan complet : Radar 300 km + Ensemble multi-modèles 5 jours'
            : 'Résumé pratique multi-modèles sur 5 jours')
      );

      const runRadar = targetMode === 'both' || targetMode === 'radar300';
      const runEnsemble = targetMode === 'both' || targetMode === 'ensemble5d';

      if (runRadar) {
        setAnalysis(null);
        setEvidence(null);
      }
      if (runEnsemble) {
        setEnsembleAnalysis(null);
        setEnsembleEvidence(null);
      }

      // Resolve target city ONCE if the user explicitly mentioned another city in their question
      let activeLoc: SearchLoc = initialLoc;
      let switchedCity = false;
      if (q.length >= 3 && !overrideLoc) {
        try {
          const resolveRes = await fetch('/api/field-resolve-location', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: q,
              lat: initialLoc.lat,
              lon: initialLoc.lon,
              locationName: initialLoc.name,
              altitude: initialLoc.altitude,
            }),
          });
          if (resolveRes.ok) {
            const resolveData = await resolveRes.json();
            const rl = resolveData?.resolvedLocation;
            if (rl?.autoDetected && typeof rl.lat === 'number' && typeof rl.lon === 'number') {
              activeLoc = {
                name: rl.name,
                label: rl.label || rl.name,
                lat: rl.lat,
                lon: rl.lon,
                altitude: typeof rl.altitude === 'number' ? rl.altitude : undefined,
              };
              switchedCity = true;
              setCustomLoc(activeLoc);
              setAutoDetectedInfo({
                name: activeLoc.name,
                label: activeLoc.label,
                altitude: activeLoc.altitude,
                previousName: rl.previousName || initialLoc.name,
              });
            }
          }
        } catch {
          // Proceed cleanly with current location if resolver is unreachable
        }
      }

      const defaultRadarQ =
        q ||
        'Analyse radar 300 km (cellules qui approchent ou s’éloignent), bruine/petites pluies, phase pluie-neige et image satellite en direct.';
      const defaultEnsembleQ =
        q ||
        'Résumé pratique complet sur les 5 prochains jours : pluie, bruine, neige, verglas, gel, chaleur >30°C, soleil, UV, rafales, orages et meilleur jour.';

      const fetchRadar = async () => {
        const res = await fetch('/api/field-radar-verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: defaultRadarQ,
            lat: activeLoc.lat,
            lon: activeLoc.lon,
            locationName: activeLoc.name,
            altitude: activeLoc.altitude,
            skipAutoDetect: true,
            forecastClaim:
              !switchedCity && !overrideLoc && !customLoc
                ? `${weather.weatherDescription}, ${weather.temperature}°C, ${weather.precipitation} mm/h`
                : undefined,
          }),
        });
        const data = await res.json();
        if (data?.evidence) setEvidence(data.evidence);
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || 'Impossible d’obtenir l’analyse radar 300 km.');
        }
        setAnalysis(data.analysis);
      };

      const fetchEnsemble = async () => {
        const res = await fetch('/api/field-ensemble-5d', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: defaultEnsembleQ,
            lat: activeLoc.lat,
            lon: activeLoc.lon,
            locationName: activeLoc.name,
            altitude: activeLoc.altitude,
            skipAutoDetect: true,
          }),
        });
        const data = await res.json();
        if (data?.evidence) setEnsembleEvidence(data.evidence);
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || 'Impossible d’obtenir la synthèse multi-modèles 5 jours.');
        }
        setEnsembleAnalysis(data.analysis);
      };

      try {
        const tasks: Array<Promise<void>> = [];
        if (runRadar) tasks.push(fetchRadar());
        if (runEnsemble) tasks.push(fetchEnsemble());
        const results = await Promise.allSettled(tasks);
        const errors = results
          .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
          .map((r) => (r.reason instanceof Error ? r.reason.message : 'Erreur réseau.'));
        if (errors.length > 0) {
          setErrorMsg(errors.join(' • '));
        }
      } finally {
        setLoading(false);
      }
    },
    [mode, targetLoc, customLoc, weather.weatherDescription, weather.temperature, weather.precipitation]
  );

  useEffect(() => {
    if (!externalPrompt?.text) return;
    const desiredMode: AssistantMode = externalPrompt.mode || 'both';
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

  const quickPrompts =
    mode === 'both'
      ? BOTH_QUICK_PROMPTS
      : mode === 'radar300'
      ? RADAR_QUICK_PROMPTS
      : ENSEMBLE_QUICK_PROMPTS;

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
                Assistant météo IA — Unifié
              </h3>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                {mode === 'both'
                  ? '300 km + 5 jours réunis'
                  : mode === 'radar300'
                  ? 'Rayon 300 km & bruine'
                  : 'Multi-modèles 5 jours'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Une seule question pour croiser en même temps le direct radar/satellite sur 300 km (trajectoires, bruine, pluie-neige) et l’ensemble des modèles sur 5 jours (pluie, neige, &gt;30 °C, soleil, UV, vent, orages).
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

      {/* Unified Mode Switcher (Combined default + individual focused tabs) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-950/80 border border-slate-300/70 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            setMode('both');
            setErrorMsg(null);
          }}
          className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition cursor-pointer ${
            mode === 'both'
              ? 'bg-gradient-to-r from-cyan-600 via-indigo-600 to-violet-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black leading-tight truncate">
                Complet (300 km + 5j)
              </div>
              <div className={`text-[10px] truncate ${mode === 'both' ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                Les deux analyses réunies en 1 clic
              </div>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('radar300');
            setErrorMsg(null);
          }}
          className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition cursor-pointer ${
            mode === 'radar300'
              ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Radar className="h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black leading-tight truncate">
                Radar &amp; Terrain · 300 km
              </div>
              <div className={`text-[10px] truncate ${mode === 'radar300' ? 'text-cyan-100' : 'text-slate-500 dark:text-slate-400'}`}>
                Approche/éloigne, bruine, satellite
              </div>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('ensemble5d');
            setErrorMsg(null);
          }}
          className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition cursor-pointer ${
            mode === 'ensemble5d'
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black leading-tight truncate">
                Modèles · 5 jours
              </div>
              <div className={`text-[10px] truncate ${mode === 'ensemble5d' ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                Pluie, neige, &gt;30 °C, soleil, UV
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* Quick prompts */}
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
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 hover:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            {qp.short}
          </button>
        ))}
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
            mode === 'both'
              ? `Posez une question complète pour ${targetLoc.name} (direct radar 300 km + prévisions 5 jours…)`
              : mode === 'radar300'
              ? `Question terrain / radar 300 km pour ${targetLoc.name} (bruine, pluie-neige, cellule en approche…)`
              : `Question pratique 5 jours pour ${targetLoc.name} (risque >30°C, pluie, neige, soleil, vent…)`
          }
          className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          disabled={loading || (mode === 'radar300' && !question.trim())}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-4 py-2.5 text-sm font-bold transition cursor-pointer shrink-0 shadow-sm"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span>
            {loading
              ? mode === 'both'
                ? 'Analyse complète…'
                : mode === 'radar300'
                ? 'Scan 300 km…'
                : 'Analyse modèles…'
              : mode === 'both'
              ? 'Tout analyser'
              : mode === 'radar300'
              ? 'Analyser 300 km'
              : 'Lancer 5 jours'}
          </span>
        </button>
      </form>

      {/* Loading skeleton */}
      {loading && (
        <div className="rounded-xl border border-indigo-400/30 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 flex items-center gap-3 text-xs text-indigo-800 dark:text-indigo-200">
          <Loader2 className="h-5 w-5 animate-spin shrink-0" />
          <div>
            <div className="font-bold">
              {mode === 'both'
                ? 'Analyse simultanée : radar 300 km + satellite IR + ensemble multi-modèles 5 jours…'
                : mode === 'radar300'
                ? 'Scan radar 300 km, trajectoires approche/éloignement, bruine et satellite IR…'
                : 'Comparaison multi-modèles (Météo-France, ECMWF, ICON, GFS) sur les 5 prochains jours…'}
            </div>
            <div className="opacity-80 mt-0.5">Lieu analysé : {targetLoc.label}</div>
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

      {/* Auto-detected city banner */}
      {autoDetectedInfo && !loading && (
        <div className="rounded-xl border border-cyan-400/50 bg-cyan-50/80 dark:bg-cyan-950/30 px-3.5 py-2.5 text-xs text-cyan-950 dark:text-cyan-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span className="truncate">
              Lieu détecté dans votre question : <strong>{autoDetectedInfo.label}</strong>
              {autoDetectedInfo.altitude !== undefined ? ` (${autoDetectedInfo.altitude} m)` : ''}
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

      {/* ================= MODE 1 RESULTS: RADAR & TERRAIN 300 KM ================= */}
      {(mode === 'both' || mode === 'radar300') && (analysis || evidence) && !loading && (
        <div className="space-y-3.5 pt-1">
          {mode === 'both' && (
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-cyan-700 dark:text-cyan-400 pt-1">
              <Radar className="h-4 w-4" />
              <span>1 · Direct Radar &amp; Terrain (rayon 300 km)</span>
              <span className="h-px flex-1 bg-cyan-500/25" />
            </div>
          )}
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
                <div className="flex items-center gap-2 text-[11px] font-bold">
                  <span className="rounded-md border border-current/25 bg-white/40 dark:bg-black/25 px-2 py-0.5">
                    {analysis.cautionNeeded ? 'Prudence conseillée' : 'Risque limité'}
                  </span>
                  <span className="rounded-md border border-current/25 bg-white/40 dark:bg-black/25 px-2 py-0.5 tabular-nums">
                    Confiance {analysis.confidencePct}%
                  </span>
                </div>
              </div>

              {lastAsked && <div className="text-[11px] opacity-75 italic">« {lastAsked} »</div>}
              <p className="text-sm font-medium leading-relaxed">{analysis.directAnswer}</p>

              <div className="pt-2 border-t border-current/15 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Timing / Arrivée : {analysis.arrivalEstimate}
                </span>
              </div>
            </div>
          )}

          {/* Measured live telemetry grid */}
          {evidence && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Temp. / Tw</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {evidence.current.tempC}°C / {evidence.current.wetBulbC}°C
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Iso 0 °C / Alt.</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {evidence.current.freezingLevelM !== null ? `${evidence.current.freezingLevelM} m` : '—'} / {evidence.altitudeM} m
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Phase / T−Td</div>
                <div className="font-black text-slate-900 dark:text-white truncate mt-0.5 flex items-center gap-1">
                  {evidence.current.snowCmH >= 0.05 && <Snowflake className="h-3 w-3 text-cyan-400 shrink-0" />}
                  <span className="truncate">{evidence.current.phaseLabel} · {evidence.drizzleAnalysis.dewPointSpreadC}°</span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Durée (24h)</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {evidence.forecastSummary24h.precipDurationLabel}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Rayon 300 km</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                  {evidence.approachingEchoes.length} appr. · {evidence.recedingEchoes.length} éloig.
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-slate-500">Flux &amp; CAPE</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5 flex items-center gap-1">
                  <Compass className="h-3 w-3 text-teal-500 shrink-0" />
                  <span>{evidence.current.windDirCompass} · {evidence.current.capeJkg} J</span>
                </div>
              </div>
            </div>
          )}

          {/* 300 km Trajectory Breakdown (Approaching vs Tangential vs Receding) */}
          {evidence && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Radar className="h-4 w-4 text-cyan-500" />
                  Trajectoires des précipitations dans un rayon de 300 km (flux {evidence.current.windDirCompass} ~{evidence.current.steeringSpeedKmh} km/h)
                </div>
                <span className="text-[10px] font-mono text-slate-500">
                  {evidence.activeEchoesCount} écho(s) détecté(s)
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
                    Se rapproche ({evidence.approachingEchoes.length})
                  </div>
                  {evidence.approachingEchoes.length === 0 ? (
                    <div className="text-slate-500">Aucune cellule en approche directe.</div>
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
                    <div className="text-slate-500">Rien en passage tangentiel.</div>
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
                    <div className="text-slate-500">Aucune cellule en éloignement.</div>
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
          )}

          {/* Dedicated Drizzle & Light Rain box */}
          {evidence && (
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
                  Bruine &amp; petites pluies — {evidence.drizzleAnalysis.statusLabel}
                </span>
                <span className="text-[10px] font-mono opacity-80">
                  HR {evidence.current.humidityPct}% · T−Td {evidence.drizzleAnalysis.dewPointSpreadC}°C · Nuages bas {evidence.current.cloudLowPct}%
                </span>
              </div>
              <p className="leading-relaxed opacity-90">
                {analysis?.drizzleAssessment || evidence.drizzleAnalysis.explanation}
              </p>
            </div>
          )}

          {/* Detailed Radar + Satellite panels + Real live tiles (zoom 6 ~300 km) */}
          {analysis && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-cyan-700 dark:text-cyan-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Radar className="h-4 w-4" />
                    Analyse Radar 300 km Pluie / Neige
                  </span>
                  {evidence?.rainviewer.radarTimeIso && (
                    <span className="text-[10px] font-mono text-slate-500">
                      Capture {formatTimeFr(evidence.rainviewer.radarTimeIso)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {analysis.radarAnalysis}
                </p>
                {evidence?.rainviewer.radarTileUrl && (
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
                    Analyse Satellite Infrarouge &amp; Nuages
                  </span>
                  {evidence?.rainviewer.satelliteTimeIso && (
                    <span className="text-[10px] font-mono text-slate-500">
                      Capture {formatTimeFr(evidence.rainviewer.satelliteTimeIso)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {analysis.satelliteAnalysis}
                </p>
                {evidence?.rainviewer.satelliteTileUrl && (
                  <div className="relative h-32 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
                    <img
                      src={evidence.rainviewer.satelliteTileUrl}
                      alt={`Image satellite infrarouge pour ${evidence.locationName}`}
                      className="w-full h-full object-cover opacity-90"
                    />
                    <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-indigo-400 border-2 border-white shadow" />
                    {evidence && (
                      <div className="absolute left-2 bottom-2 rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-mono text-slate-200">
                        Bas {evidence.current.cloudLowPct}% · Moy {evidence.current.cloudMidPct}% · Haut {evidence.current.cloudHighPct}%
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Field advice */}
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

      {/* ================= MODE 2 RESULTS: ENSEMBLE MULTI-MODÈLES 5 JOURS ================= */}
      {(mode === 'both' || mode === 'ensemble5d') && (ensembleAnalysis || ensembleEvidence) && !loading && (
        <div className="space-y-3.5 pt-1">
          {mode === 'both' && (
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400 pt-3 border-t border-slate-200 dark:border-slate-800">
              <Layers className="h-4 w-4" />
              <span>2 · Ensemble multi-modèles sur 5 jours</span>
              <span className="h-px flex-1 bg-indigo-500/25" />
            </div>
          )}
          {/* Executive AI Summary */}
          {ensembleAnalysis && ensembleEvidence && (
            <div className="rounded-xl border border-indigo-400/50 bg-indigo-50/70 dark:bg-indigo-950/35 p-4 space-y-2.5 text-slate-900 dark:text-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-black text-sm sm:text-base">
                  <Layers className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>{ensembleAnalysis.verdictTitle}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span className="rounded-md border border-indigo-400/40 bg-white/60 dark:bg-black/30 px-2 py-0.5 tabular-nums">
                    {ensembleEvidence.modelsUsed.length} modèles · Accord {ensembleEvidence.periodHighlights.overallAgreementPct}%
                  </span>
                  <span className="rounded-md border border-indigo-400/40 bg-white/60 dark:bg-black/30 px-2 py-0.5 tabular-nums">
                    Confiance {ensembleAnalysis.confidencePct}%
                  </span>
                </div>
              </div>
              {lastAsked && <div className="text-[11px] opacity-75 italic">« {lastAsked} »</div>}
              <p className="text-sm font-medium leading-relaxed">{ensembleAnalysis.directAnswer}</p>
              <div className="text-[10px] opacity-75">
                Sources : {ensembleEvidence.modelsUsed.join(' · ')}
              </div>
            </div>
          )}

          {/* Period Highlights Strip */}
          {ensembleEvidence && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">Pluie (5j)</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ensembleEvidence.periodHighlights.totalRainMedMm} mm · {ensembleEvidence.periodHighlights.anyRainRiskPct}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">Neige / Gel</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ensembleEvidence.periodHighlights.maxSnowRiskPct}% · gel {ensembleEvidence.periodHighlights.maxFrostProbPct}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">Pic &gt; 30 °C</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ensembleEvidence.periodHighlights.maxHot30ProbPct}% (max {ensembleEvidence.periodHighlights.maxTempPeakC}°)
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-yellow-600 dark:text-yellow-400">Plus ensoleillé</div>
                <div className="font-black text-slate-900 dark:text-white truncate mt-0.5">
                  {ensembleEvidence.periodHighlights.sunniestDayLabel}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-teal-600 dark:text-teal-400">Rafale max</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ensembleEvidence.periodHighlights.maxGustPeakKmh} km/h
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-2.5">
                <div className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">Pic orage</div>
                <div className="font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ensembleEvidence.periodHighlights.maxStormProbPct}%
                </div>
              </div>
            </div>
          )}

          {/* 5-Day Multi-Model Practical Matrix */}
          {ensembleEvidence && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-2.5">
              {ensembleEvidence.days.map((d) => (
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
                    <div>
                      <div className="font-black text-slate-900 dark:text-white leading-tight">{d.dayLabel}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">{d.dominantLabel}</div>
                    </div>
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0">
                      {d.agreementPct}% acc.
                    </span>
                  </div>

                  {/* Temps */}
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-2 tabular-nums">
                    <div className="flex items-center justify-between font-black">
                      <span className="text-sky-600 dark:text-sky-400">{d.tMinMed}°</span>
                      <span className="text-amber-600 dark:text-amber-400">{d.tMaxMed}°</span>
                    </div>
                    <div className="text-[10px] text-slate-500 flex items-center justify-between">
                      <span>{d.tMinMin}–{d.tMinMax}°</span>
                      <span>{d.tMaxMin}–{d.tMaxMax}°</span>
                    </div>
                  </div>

                  {/* Practical metrics */}
                  <div className="space-y-1 text-[11px] tabular-nums">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 inline-flex items-center gap-1"><CloudRain className="h-3 w-3 text-sky-500" />Pluie</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {d.rainProbModelsPct}% · {d.rainMedMm} mm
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
                          {d.freezingRainRisk ? '⚠️ Verglas' : `${d.snowProbPct}% / ${d.frostProbPct}%`}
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
                      <span className="font-bold text-slate-900 dark:text-white">{d.gustMaxMedKmh} km/h</span>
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
              ))}
            </div>
          )}

          {/* Detailed AI practical breakdowns */}
          {ensembleAnalysis && (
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
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 text-emerald-950 dark:text-emerald-100">
                <span className="font-bold">Meilleur jour : </span>
                <span>{ensembleAnalysis.bestDayAdvice}</span>
              </div>
              <div className="rounded-xl border border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 p-3 text-amber-950 dark:text-amber-100">
                <span className="font-bold">Vigilance / incertitude : </span>
                <span>{ensembleAnalysis.biggestWatchout}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
