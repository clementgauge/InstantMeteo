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
    text: "On dirait qu'il y a de la pluie-neige dehors alors que l'appli annonce de la pluie : tu peux vérifier ?",
  },
  {
    short: 'Bruine ou petite pluie ?',
    text: "Est-ce qu'il y a de la bruine ou une petite pluie fine autour de moi ou dans les prochaines heures ?",
  },
  {
    short: 'Qu’est-ce qui arrive ?',
    text: "Dans un rayon de 300 km, quelles averses arrivent vers moi, passent à côté ou s'éloignent, et dans combien de temps ?",
  },
  {
    short: 'Nuages menaçants en balade',
    text: "Je vois de gros nuages : est-ce que je dois m'inquiéter pour une sortie maintenant ?",
  },
];

const ENSEMBLE_QUICK_PROMPTS = [
  {
    short: 'Résumé simple 5 jours',
    text: 'Quel temps va-t-il faire dans les 5 prochains jours ? Résume-moi tout simplement (pluie, neige, soleil, vent et meilleur jour).',
  },
  {
    short: 'Pluie, neige ou verglas ?',
    text: 'Est-ce qu’il va pleuvoir, neiger ou verglacer dans les 5 prochains jours, et quand ?',
  },
  {
    short: 'Chaud (>30 °C) ou gelées ?',
    text: 'Quel est le risque d’avoir chaud (25/30 °C) ou des gelées dans les 5 prochains jours ?',
  },
  {
    short: 'Meilleur jour pour sortir',
    text: 'Quel sera le meilleur jour sur les 5 prochains jours pour profiter dehors, marcher ou prévoir une sortie ?',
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

      try {
        if (targetMode === '24h') {
          setAnalysis(null);
          setEvidence(null);
          const res = await fetch('/api/field-radar-verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
          if (data?.resolvedLocation) applyResolvedLocation(data.resolvedLocation);
          if (data?.evidence) setEvidence(data.evidence);
          if (!res.ok || !data?.success) {
            throw new Error(
              data?.error ||
                (res.status >= 500
                  ? 'Le serveur météo met trop de temps à répondre. Réessayez dans un instant.'
                  : 'Impossible d’analyser la situation en direct.')
            );
          }
          setAnalysis(data.analysis);
        } else {
          setEnsembleAnalysis(null);
          setEnsembleEvidence(null);
          const res = await fetch('/api/field-ensemble-5d', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question:
                q ||
                'Résume-moi simplement les 5 prochains jours : pluie, bruine, neige, verglas, chaleur, soleil, vent et meilleur jour pour sortir.',
              lat: initialLoc.lat,
              lon: initialLoc.lon,
              locationName: initialLoc.name,
              altitude: initialLoc.altitude,
              skipAutoDetect: Boolean(overrideLoc),
            }),
          });
          const data: any = await res.json().catch(() => null);
          if (reqId !== requestSeqRef.current) return;
          if (data?.resolvedLocation) applyResolvedLocation(data.resolvedLocation);
          if (data?.evidence) setEnsembleEvidence(data.evidence);
          if (!res.ok || !data?.success) {
            throw new Error(
              data?.error ||
                (res.status >= 500
                  ? 'Le serveur météo met trop de temps à répondre. Réessayez dans un instant.'
                  : 'Impossible d’obtenir le résumé des 5 prochains jours.')
            );
          }
          setEnsembleAnalysis(data.analysis);
        }
      } catch (err: any) {
        if (reqId !== requestSeqRef.current) return;
        setErrorMsg(err?.message || 'Erreur réseau. Veuillez réessayer.');
      } finally {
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
        <div className="space-y-3.5 pt-1">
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

          {/* Measured live telemetry grid — human-friendly labels */}
          {evidence && (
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
                <div className="text-[10px] font-semibold text-slate-500">Pluie sur 24h</div>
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
                    {evidence.current.windGustKmh} km/h · {evidence.forecastSummary24h.stormHoursCount > 0 ? 'Orage possible' : 'Calme'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* 300 km Trajectory Breakdown */}
          {evidence && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Radar className="h-4 w-4 text-cyan-500" />
                  Ce qui bouge autour de vous (rayon 300 km · vent d’{evidence.current.windDirCompass})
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
          )}

          {/* Detailed Radar + Satellite panels + Real live tiles (zoom 6 ~300 km) */}
          {analysis && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-cyan-700 dark:text-cyan-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Radar className="h-4 w-4" />
                    Radar pluie / neige (300 km)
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
                    Nuages &amp; image satellite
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

      {/* ================= MODE 2 RESULTS: 5 JOURS PRÉVISIONS ================= */}
      {mode === '5d' && (ensembleAnalysis || ensembleEvidence) && !loading && (
        <div className="space-y-3.5 pt-1">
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
                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200">
                        Fiable {d.agreementPct}%
                      </span>
                      {d.modelsCount < ensembleEvidence.modelsUsed.length && (
                        <span className="text-[9px] font-mono text-slate-400 dark:text-slate-500">
                          {d.modelsCount}/{ensembleEvidence.modelsUsed.length} sources
                        </span>
                      )}
                    </div>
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
