import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  CloudRain,
  Wind,
  ChevronRight,
  Sparkles,
  TrendingUp,
  Thermometer,
  ShieldCheck,
  Layers,
  List,
  LayoutGrid,
  Droplets,
  Gauge,
  Sun,
  Snowflake,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  Cell,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { LocationPoint, CurrentWeather, HourlyForecast, DailyForecast } from '../types/weather';
import { getNormalsForStation } from '../data/climateNormals';
import { getThermalTierForTemp } from '../utils/thermalTiers';
import { getRichWeatherInfo, getRainRiskExplanation, getHonestDayWeather } from '../utils/weatherIcons';
import {
  classifyPrecipitationPhase,
  estimateSnowCm,
  formatPrecipQuantity,
  PRECIP_PHASE_LEGEND,
  PrecipPhaseId,
  PrecipPhaseInfo,
  resolveCoherentPrecipRisk,
  resolveVisualWeatherCodeForPhase,
} from '../utils/precipitationPhase';
import { DynamicSkyHeroArt } from './DynamicSkyHeroArt';

interface GrandDayAndWeekDetailedForecastCardProps {
  station: LocationPoint;
  weather: CurrentWeather;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
  seniorMode: boolean;
  simplifiedMode?: boolean;
  tempUnit: 'C' | 'F';
  onOpenDayAnalyzer?: (dayIndex: number) => void;
}

type HourlyDisplayMode = 'table' | 'cards';
type CurveFocus = 'tempRain' | 'wind' | 'clouds';

function getRainMm(h: HourlyForecast): number {
  const val = h.precipitationMm ?? h.rainMm ?? 0;
  return Number.isFinite(val) ? Math.max(0, Number(val)) : 0;
}

function getHourNumberSafe(h: HourlyForecast): number {
  if (typeof h.hourNumber === 'number' && h.hourNumber >= 0 && h.hourNumber <= 23) {
    return h.hourNumber;
  }
  if (h.time && /^\d{4}-\d{2}-\d{2}T\d{2}/.test(h.time)) {
    const parsed = parseInt(h.time.slice(11, 13), 10);
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 23) return parsed;
  }
  if (h.hourLabel) {
    const match = h.hourLabel.match(/^(\d{1,2})/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (!isNaN(parsed) && parsed >= 0 && parsed <= 23) return parsed;
    }
  }
  return 0;
}

const PHASE_PRIORITY: Record<PrecipPhaseId, number> = {
  SEC: 0,
  BRUINE: 1,
  PLUIE: 2,
  PLUIE_NEIGE: 3,
  NEIGE: 4,
  ORAGE: 5,
  GRESIL: 6,
  GRELE: 7,
  VERGLAS: 8,
};

function resolveHourPhaseInfo(h: HourlyForecast, stationAltitude: number): PrecipPhaseInfo {
  const rainMm = getRainMm(h);
  const rawSnowCm = Math.max(0, Number(h.snowfallCm ?? 0));
  return classifyPrecipitationPhase({
    rainMm,
    snowfallCm: rawSnowCm,
    temperature: h.temperature,
    dewPoint: h.dewPoint,
    wetBulbTemperature: h.wetBulbTemperature,
    humidity: h.humidity,
    weatherCode: h.weatherCode,
    stationAltitude,
    isotherm0Meters: h.isotherm0Meters,
    snowRainLimitMeters: h.snowRainLimitMeters,
    capeJkg: h.convectiveCape ?? h.capeJkg,
    liftedIndex: h.liftedIndex,
    isWarmLayerAloft:
      typeof h.isotherm0Meters === 'number' &&
      h.isotherm0Meters > stationAltitude + 450 &&
      h.temperature <= 0.2 &&
      rawSnowCm <= 0.02 &&
      rainMm >= 0.05,
    isDark: true,
  });
}

function getPhaseCellBadgeClasses(phaseId: PrecipPhaseId): string {
  switch (phaseId) {
    case 'VERGLAS':
      return 'bg-rose-100 border-rose-500 text-rose-900 font-extrabold ring-1 ring-rose-400/40 dark:bg-rose-600/35 dark:border-rose-400 dark:text-rose-100 dark:ring-rose-400/35';
    case 'GRELE':
      return 'bg-orange-100 border-orange-500 text-orange-900 font-extrabold ring-1 ring-orange-400/40 dark:bg-orange-500/30 dark:border-orange-400 dark:text-orange-100 dark:ring-orange-400/35';
    case 'ORAGE':
      return 'bg-indigo-100 border-indigo-400 text-indigo-900 font-semibold dark:bg-indigo-500/30 dark:border-indigo-400/70 dark:text-indigo-100';
    case 'GRESIL':
      return 'bg-amber-100 border-amber-400 text-amber-900 dark:bg-amber-500/20 dark:border-amber-400/60 dark:text-amber-200';
    case 'NEIGE':
      return 'bg-cyan-50 border-cyan-600 text-cyan-950 font-extrabold ring-1 ring-cyan-500/30 dark:bg-white/25 dark:border-cyan-300 dark:text-white dark:ring-white/30';
    case 'PLUIE_NEIGE':
      return 'bg-violet-100 border-violet-400 text-violet-900 dark:bg-violet-500/25 dark:border-violet-400/60 dark:text-violet-200';
    case 'BRUINE':
      return 'bg-cyan-50 border-cyan-300 text-cyan-800 dark:bg-cyan-500/15 dark:border-cyan-400/40 dark:text-cyan-200';
    case 'PLUIE':
      return 'bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-500/15 dark:border-sky-500/35 dark:text-sky-200';
    default:
      return 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-400';
  }
}

function resolveDayPrecipSummary(
  d: DailyForecast,
  fallbackHours: HourlyForecast[],
  stationAltitude: number
) {
  const hrs = d.hourlyList && d.hourlyList.length > 0 ? d.hourlyList : fallbackHours;
  const rainMm = Math.max(0, Number((d.precipitationSumMm ?? d.rainMm ?? 0).toFixed(1)));
  let snowFromHours = 0;
  let dominantPhase: PrecipPhaseInfo | null = null;
  const presentPhases = new Set<PrecipPhaseId>();

  let hasColdWetHour = false;
  for (const h of hrs) {
    const p = resolveHourPhaseInfo(h, stationAltitude);
    const rainH = getRainMm(h);
    snowFromHours += p.estimatedSnowCm;
    if (
      p.id === 'NEIGE' ||
      p.id === 'PLUIE_NEIGE' ||
      p.id === 'GRESIL' ||
      ((rainH >= 0.02 || p.estimatedSnowCm >= 0.05) && h.temperature <= 2.2)
    ) {
      hasColdWetHour = true;
    }
    if (p.id !== 'SEC') {
      presentPhases.add(p.id);
      if (!dominantPhase || PHASE_PRIORITY[p.id] > PHASE_PRIORITY[dominantPhase.id]) {
        dominantPhase = p;
      }
    }
  }

  const rawSnow = hrs.length > 0 ? snowFromHours : Number(d.snowfallCm ?? 0);
  const isSubZeroDayWithPrecip =
    hrs.length === 0 &&
    rainMm >= 0.1 &&
    (d.tempMax <= 0.5 || (d.tempMin <= -1 && d.tempMax <= 2.2));
  const fallbackSnow =
    rawSnow < 0.1 && isSubZeroDayWithPrecip
      ? estimateSnowCm(rainMm, (d.tempMin + d.tempMax) / 2, d.tempMax <= 0.5 ? 'NEIGE' : 'PLUIE_NEIGE')
      : 0;
  const snowCm = Number(Math.max(rawSnow, fallbackSnow).toFixed(1));

  if (!dominantPhase) {
    dominantPhase = classifyPrecipitationPhase({
      rainMm,
      snowfallCm: snowCm,
      temperature: (d.tempMin + d.tempMax) / 2,
      stationAltitude,
      isotherm0Meters: d.isotherm0Meters,
      snowRainLimitMeters: d.snowRainLimitMeters,
      isDark: true,
    });
    if (dominantPhase.id !== 'SEC') presentPhases.add(dominantPhase.id);
  }

  if (snowCm >= 0.1 && dominantPhase.id === 'PLUIE' && (hasColdWetHour || hrs.length === 0)) {
    dominantPhase = classifyPrecipitationPhase({
      rainMm,
      snowfallCm: snowCm,
      temperature: Math.min(d.tempMin, 0),
      stationAltitude,
      isDark: true,
    });
    presentPhases.add(dominantPhase.id);
  }

  return {
    rainMm,
    snowCm,
    dominantPhase,
    presentPhases,
    hasVerglas: presentPhases.has('VERGLAS'),
    hasGresil: presentPhases.has('GRESIL'),
    hasRainSnow: presentPhases.has('PLUIE_NEIGE'),
  };
}

export const GrandDayAndWeekDetailedForecastCard: React.FC<GrandDayAndWeekDetailedForecastCardProps> = ({
  station,
  weather,
  hourly,
  daily,
  seniorMode,
  simplifiedMode = false,
  tempUnit,
  onOpenDayAnalyzer,
}) => {
  const [activeTab, setActiveTab] = useState<'day' | 'week' | 'curve' | 'all168h'>('day');
  const [hourlyDisplayMode, setHourlyDisplayMode] = useState<HourlyDisplayMode>('table');
  const [curveFocus, setCurveFocus] = useState<CurveFocus>('tempRain');
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);
  const [selectedHourIdx, setSelectedHourIdx] = useState<number | null>(null);
  const [hourlyMetricFilter, setHourlyMetricFilter] = useState<'all' | 'temp' | 'rain' | 'wind' | 'convection' | 'clouds' | 'trend'>('all');
  const [showRainGuide, setShowRainGuide] = useState<boolean>(false);
  const [showAll24Rows, setShowAll24Rows] = useState<boolean>(false);

  const toDisplayTemp = (celsius: number) =>
    tempUnit === 'F' ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius * 10) / 10;

  const formatTemp = (celsius: number) => {
    const val = toDisplayTemp(celsius);
    if (tempUnit === 'F') return `${val}°F`;
    return `${val > 0 ? `+${val}` : val}°C`;
  };

  const formatTempCompact = (celsius: number) => {
    const val = tempUnit === 'F' ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius);
    return `${val > 0 && tempUnit === 'C' ? `+${val}` : val}°`;
  };

  const normals = getNormalsForStation(station.id, station.latitude, station.altitude, station.name, station.country);
  const currentMonthNormal = normals.monthly[new Date().getMonth()];

  // Align the first rolling slot strictly to the live hero reading so there is zero contradiction
  const next24Hours: HourlyForecast[] = useMemo(() => {
    const base = hourly.slice(0, 24);
    if (base.length === 0) return [];
    return base.map((h, idx) => {
      if (idx === 0) {
        const livePrecip = weather.precipitation ?? getRainMm(h);
        return {
          ...h,
          temperature: weather.temperature,
          feelsLike: weather.feelsLike,
          apparentTemperature: weather.feelsLike,
          weatherCode: weather.weatherCode,
          isDay: weather.isDay ?? h.isDay,
          humidity: weather.humidity ?? h.humidity,
          windSpeed: Math.round(weather.windSpeed ?? h.windSpeed),
          windGust: Math.round(weather.windGust ?? h.windGust ?? (weather.windSpeed ?? 0) * 1.3),
          precipitationMm: livePrecip,
          rainMm: livePrecip,
          pressureHpa: weather.pressure ?? h.pressureHpa,
          pressureMsl: weather.pressureMsl ?? h.pressureMsl,
        };
      }
      return h;
    });
  }, [hourly, weather]);

  // Compute an honest, plain-French analysis of the next 24 hours from real hourly data
  const next24Summary = useMemo(() => {
    if (next24Hours.length === 0) return null;

    let minSlot = next24Hours[0];
    let maxSlot = next24Hours[0];
    let peakWindSlot = next24Hours[0];
    let peakRainSlot = next24Hours[0];
    let rainTotalMm = 0;
    let snowTotalCm = 0;
    let maxProbPct = 0;
    const rainyIndices: number[] = [];
    const phasesSet = new Set<PrecipPhaseId>();

    next24Hours.forEach((h, idx) => {
      if (h.temperature < minSlot.temperature) minSlot = h;
      if (h.temperature > maxSlot.temperature) maxSlot = h;
      const gust = h.windGust ?? h.windSpeed;
      const peakGust = peakWindSlot.windGust ?? peakWindSlot.windSpeed;
      if (gust > peakGust) peakWindSlot = h;
      const r = getRainMm(h);
      const p = resolveHourPhaseInfo(h, station.altitude);
      rainTotalMm += r;
      snowTotalCm += p.estimatedSnowCm;
      if (p.id !== 'SEC') phasesSet.add(p.id);
      if (r > getRainMm(peakRainSlot)) peakRainSlot = h;
      if ((h.precipitationProbability ?? 0) > maxProbPct) maxProbPct = h.precipitationProbability ?? 0;
      if (r >= 0.1 || p.estimatedSnowCm >= 0.1) rainyIndices.push(idx);
    });

    rainTotalMm = Number(rainTotalMm.toFixed(1));
    snowTotalCm = Number(snowTotalCm.toFixed(1));
    const maxRainMm = getRainMm(peakRainSlot);

    // Build contiguous main rain window description
    let rainWindowText = 'Temps sec sur 24h';
    if (rainyIndices.length > 0) {
      const startH = next24Hours[rainyIndices[0]];
      const endH = next24Hours[rainyIndices[rainyIndices.length - 1]];
      if (rainyIndices.length === 1) {
        rainWindowText = `Vers ${startH.hourLabel}`;
      } else {
        const startLbl = startH.dayIndex && startH.dayIndex > 0 ? `${startH.dayLabel} ${startH.hourLabel}` : startH.hourLabel;
        const endLbl = endH.dayIndex && endH.dayIndex > 0 && endH.dayIndex !== startH.dayIndex ? `${endH.dayLabel} ${endH.hourLabel}` : endH.hourLabel;
        rainWindowText = `${startLbl}–${endLbl} (${rainyIndices.length}h)`;
      }
    } else if (maxProbPct >= 35) {
      rainWindowText = `Ondées isolées possibles (${maxProbPct} %)`;
    }

    // Build concise one-line human forecast sentence
    const tempDelta = Number((maxSlot.temperature - minSlot.temperature).toFixed(1));
    const minPrefix = minSlot.dayIndex && minSlot.dayIndex > 0 ? `${minSlot.dayLabel} ` : '';
    const maxPrefix = maxSlot.dayIndex && maxSlot.dayIndex > 0 ? `${maxSlot.dayLabel} ` : '';
    const rainSentence =
      snowTotalCm >= 0.2
        ? `Neige prévue (~${snowTotalCm.toFixed(1).replace('.', ',')} cm${phasesSet.has('VERGLAS') ? ', risque de verglas' : ''}), principalement ${rainWindowText.toLowerCase()}.`
        : phasesSet.has('VERGLAS')
          ? `Risque de verglas / pluie verglaçante (${rainTotalMm} mm), principalement ${rainWindowText.toLowerCase()}.`
          : rainTotalMm >= 0.2
            ? `Précipitations prévues (${rainTotalMm} mm), principalement ${rainWindowText.toLowerCase()}.`
            : maxProbPct >= 35
              ? `Temps globalement sec, faible risque d'ondée isolée (${maxProbPct} % max).`
              : 'Aucune précipitation significative attendue sur les 24 prochaines heures.';
    const peakGustVal = Math.round(peakWindSlot.windGust ?? peakWindSlot.windSpeed);
    const windSentence =
      peakGustVal >= 50
        ? ` Vent soutenu : rafales jusqu'à ${peakGustVal} km/h vers ${peakWindSlot.hourLabel}.`
        : peakGustVal >= 30
          ? ` Rafales modérées jusqu'à ${peakGustVal} km/h.`
          : ' Vent calme à faible.';

    const confSlots = next24Hours.filter((h) => typeof h.consensusConfidencePct === 'number');
    const avgConfPct = confSlots.length > 0
      ? Math.round(confSlots.reduce((acc, h) => acc + (h.consensusConfidencePct ?? 0), 0) / confSlots.length)
      : null;
    const avgSpreadC = confSlots.length > 0
      ? Number((confSlots.reduce((acc, h) => acc + (h.modelSpreadC ?? 0), 0) / confSlots.length).toFixed(1))
      : null;
    const maxModels = next24Hours.reduce((m, h) => Math.max(m, h.modelCount ?? 0), 0);

    return {
      minSlot,
      maxSlot,
      minLabel: `${minPrefix}${minSlot.hourLabel}`,
      maxLabel: `${maxPrefix}${maxSlot.hourLabel}`,
      tempDelta,
      rainTotalMm,
      snowTotalCm,
      phasesSet,
      maxRainMm,
      maxProbPct,
      rainWindowText,
      peakWindSlot,
      peakGustVal,
      avgConfPct,
      avgSpreadC,
      maxModels,
      narrative: `Amplitude de ${tempDelta} °C (${formatTempCompact(minSlot.temperature)} → ${formatTempCompact(maxSlot.temperature)}). ${rainSentence}${windSentence}${avgConfPct !== null ? ` Fiabilité multi-modèles 24h : ${avgConfPct}% (${maxModels} modèles, écart moyen ±${((avgSpreadC ?? 0) / 2).toFixed(1).replace('.', ',')}°C).` : ''}`,
    };
  }, [next24Hours, tempUnit, station.altitude]);

  // Real chart data derived strictly from next24Hours with exact precipitation phase colors
  const chartData = useMemo(() => {
    return next24Hours.map((h, idx) => {
      const hourNum = getHourNumberSafe(h);
      const isMidnight = idx > 0 && hourNum === 0;
      const rainMm = getRainMm(h);
      const phase = resolveHourPhaseInfo(h, station.altitude);
      return {
        label: idx === 0 ? 'Direct' : isMidnight ? `${h.dayLabel} 00h` : h.hourLabel,
        shortLabel: idx === 0 ? 'Direct' : h.hourLabel,
        dayLabel: h.dayLabel || "Aujourd'hui",
        temp: toDisplayTemp(h.temperature),
        feelsLike: toDisplayTemp(h.feelsLike ?? h.temperature),
        rainMm: Number(rainMm.toFixed(1)),
        rainProb: h.precipitationProbability ?? 0,
        snowCm: phase.estimatedSnowCm,
        phaseId: phase.id,
        phaseLabel: phase.label,
        phaseShortLabel: phase.shortLabel,
        radarDbz: phase.radarDbz,
        barColor: phase.barColorDark,
        barStroke: phase.barStrokeDark,
        windSpeed: Math.round(h.windSpeed ?? 0),
        windGust: Math.round(h.windGust ?? h.windSpeed ?? 0),
        cloudCover: Math.round(h.cloudCover ?? 0),
        uvIndex: Number((h.uvIndex ?? 0).toFixed(1)),
      };
    });
  }, [next24Hours, tempUnit, station.altitude]);

  const maxChartRain = useMemo(() => Math.max(2, ...chartData.map((d) => d.rainMm)), [chartData]);
  const maxChartWind = useMemo(() => Math.max(25, ...chartData.map((d) => d.windGust)), [chartData]);

  // Selected Day data for Week view
  const selectedDay: DailyForecast = daily[selectedDayIdx] || daily[0];
  const selectedDayHours: HourlyForecast[] =
    selectedDay?.hourlyList && selectedDay.hourlyList.length > 0
      ? selectedDay.hourlyList
      : hourly.slice(selectedDayIdx * 24, (selectedDayIdx + 1) * 24);

  const selectedDayAnomalyTMin = selectedDay ? Math.round((selectedDay.tempMin - currentMonthNormal.tMin) * 10) / 10 : 0;
  const selectedDayAnomalyTMax = selectedDay ? Math.round((selectedDay.tempMax - currentMonthNormal.tMax) * 10) / 10 : 0;

  const inspectedHour: HourlyForecast | null =
    selectedHourIdx !== null && next24Hours[selectedHourIdx] ? next24Hours[selectedHourIdx] : null;
  const inspectedPrevHour: HourlyForecast | null =
    selectedHourIdx !== null && selectedHourIdx > 0 ? next24Hours[selectedHourIdx - 1] : null;

  const visibleTableRows = showAll24Rows ? next24Hours : next24Hours.slice(0, 12);

  // Clean Recharts tooltip for the real 24h curve
  const renderRealChartTooltip = ({ active, payload }: any) => {
    if (!active || !payload || payload.length === 0) return null;
    const d = payload[0]?.payload;
    if (!d) return null;
    return (
      <div className="rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs text-slate-100 shadow-lg space-y-1 font-mono tabular-nums">
        <div className="font-sans font-semibold text-white border-b border-slate-800 pb-1">
          {d.label === 'Direct' ? `Maintenant (${station.name})` : `${d.dayLabel} · ${d.shortLabel}`}
        </div>
        {curveFocus === 'tempRain' && (
          <>
            <div className="flex justify-between gap-4">
              <span className="text-amber-300 font-sans">Température</span>
              <span className="font-bold">{d.temp}°{tempUnit}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-sky-300 font-sans">Ressenti</span>
              <span>{d.feelsLike}°{tempUnit}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="font-sans" style={{ color: d.phaseId === 'SEC' ? '#94a3b8' : d.barStroke }}>
                {d.phaseId === 'SEC' ? 'Précipitations' : d.phaseLabel}
              </span>
              <span>
                {d.snowCm >= 0.05
                  ? `~${d.snowCm.toFixed(1).replace('.', ',')} cm (${d.rainMm} mm)`
                  : `${d.rainMm} mm`}{' '}
                · {d.rainProb} %
              </span>
            </div>
            {d.phaseId !== 'SEC' && d.radarDbz > 0 && (
              <div className="flex justify-between gap-4 text-[10px] text-slate-400">
                <span className="font-sans">Écho radar est.</span>
                <span>{d.radarDbz} dBZ</span>
              </div>
            )}
          </>
        )}
        {curveFocus === 'wind' && (
          <>
            <div className="flex justify-between gap-4">
              <span className="text-teal-300 font-sans">Vent moyen</span>
              <span className="font-bold">{d.windSpeed} km/h</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-amber-300 font-sans">Rafales</span>
              <span>{d.windGust} km/h</span>
            </div>
          </>
        )}
        {curveFocus === 'clouds' && (
          <>
            <div className="flex justify-between gap-4">
              <span className="text-slate-300 font-sans">Nuages</span>
              <span className="font-bold">{d.cloudCover} %</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-amber-300 font-sans">Indice UV</span>
              <span>{d.uvIndex}</span>
            </div>
          </>
        )}
      </div>
    );
  };

  // Shared real chart block used in both `day` and `curve` tabs
  const renderRealTrendChart = (heightClass = 'h-56') => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
          <TrendingUp className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <span>Évolution réelle sur les 24 prochaines heures</span>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-950 p-0.5 border border-slate-200 dark:border-slate-800 text-[11px]">
          <button
            type="button"
            onClick={() => setCurveFocus('tempRain')}
            className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer whitespace-nowrap ${
              curveFocus === 'tempRain'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Temp. &amp; Pluie
          </button>
          <button
            type="button"
            onClick={() => setCurveFocus('wind')}
            className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer whitespace-nowrap ${
              curveFocus === 'wind'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Vent &amp; Rafales
          </button>
          <button
            type="button"
            onClick={() => setCurveFocus('clouds')}
            className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer whitespace-nowrap ${
              curveFocus === 'clouds'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Nuages &amp; UV
          </button>
        </div>
      </div>

      {/* Explicit legend (non-hue-only) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
        {curveFocus === 'tempRain' && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 bg-amber-500" /> Température (°{tempUnit})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-sky-500" /> Ressenti (°{tempUnit})
            </span>
            {PRECIP_PHASE_LEGEND.map((item) => (
              <span key={item.id} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: item.colorDark, border: `1px solid ${item.strokeDark}` }}
                />
                {item.label}
              </span>
            ))}
          </>
        )}
        {curveFocus === 'wind' && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 bg-teal-500" /> Vent moyen (km/h)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-amber-500" /> Rafales (km/h)
            </span>
          </>
        )}
        {curveFocus === 'clouds' && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-400/70" /> Couverture nuageuse (%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 bg-amber-500" /> Indice UV
            </span>
          </>
        )}
      </div>

      <div className={`${heightClass} w-full`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 8, right: 6, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.22} vertical={false} />
            <XAxis
              dataKey="shortLabel"
              stroke="#64748b"
              tick={{ fontSize: 10 }}
              interval="preserveStartEnd"
              minTickGap={18}
            />
            {curveFocus === 'tempRain' && (
              <>
                <YAxis yAxisId="temp" stroke="#64748b" tick={{ fontSize: 10 }} unit="°" />
                <YAxis
                  yAxisId="rain"
                  orientation="right"
                  stroke="#0891b2"
                  tick={{ fontSize: 10 }}
                  domain={[0, maxChartRain]}
                  hide
                />
                <ReferenceLine yAxisId="temp" x="Direct" stroke="#0284c7" strokeDasharray="2 2" strokeOpacity={0.6} />
                <Bar yAxisId="rain" dataKey="rainMm" radius={[3, 3, 0, 0]} maxBarSize={18}>
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`phase-bar-${idx}`}
                      fill={entry.barColor}
                      fillOpacity={
                        entry.phaseId === 'SEC'
                          ? 0.2
                          : entry.phaseId === 'NEIGE' || entry.phaseId === 'VERGLAS'
                          ? 1
                          : 0.85
                      }
                      stroke={entry.phaseId === 'SEC' ? 'transparent' : entry.barStroke}
                      strokeWidth={
                        entry.phaseId === 'SEC'
                          ? 0
                          : entry.phaseId === 'NEIGE' || entry.phaseId === 'VERGLAS'
                          ? 2.2
                          : 1
                      }
                    />
                  ))}
                </Bar>
                <Area
                  yAxisId="temp"
                  type="monotone"
                  dataKey="temp"
                  stroke="#f59e0b"
                  strokeWidth={2.2}
                  fill="#f59e0b"
                  fillOpacity={0.12}
                  dot={{ r: 0 }}
                  activeDot={{ r: 4, fill: '#f59e0b', stroke: '#fff', strokeWidth: 1.5 }}
                />
                <Line
                  yAxisId="temp"
                  type="monotone"
                  dataKey="feelsLike"
                  stroke="#0ea5e9"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                  dot={false}
                  activeDot={{ r: 3.5, fill: '#0ea5e9' }}
                />
              </>
            )}
            {curveFocus === 'wind' && (
              <>
                <YAxis yAxisId="wind" stroke="#64748b" tick={{ fontSize: 10 }} domain={[0, maxChartWind]} unit="" />
                <Area
                  yAxisId="wind"
                  type="monotone"
                  dataKey="windSpeed"
                  stroke="#14b8a6"
                  strokeWidth={2}
                  fill="#14b8a6"
                  fillOpacity={0.15}
                  dot={false}
                />
                <Line
                  yAxisId="wind"
                  type="monotone"
                  dataKey="windGust"
                  stroke="#f59e0b"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                  dot={false}
                />
              </>
            )}
            {curveFocus === 'clouds' && (
              <>
                <YAxis yAxisId="cloud" stroke="#64748b" tick={{ fontSize: 10 }} domain={[0, 100]} unit="%" />
                <YAxis yAxisId="uv" orientation="right" stroke="#f59e0b" tick={{ fontSize: 10 }} domain={[0, 12]} />
                <Bar yAxisId="cloud" dataKey="cloudCover" fill="#64748b" fillOpacity={0.45} radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Line yAxisId="uv" type="monotone" dataKey="uvIndex" stroke="#f59e0b" strokeWidth={2.2} dot={false} />
              </>
            )}
            <Tooltip content={renderRealChartTooltip} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );

  // Executive 4-KPI Summary Strip shared by simplified and full views
  const renderKeyMomentsStrip = () => {
    if (!next24Summary) return null;
    return (
      <div className="space-y-3">
        <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed">
          {next24Summary.narrative}
        </p>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800">
          <div className="bg-slate-50 dark:bg-slate-950/90 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Minimale 24h</div>
            <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-sky-700 dark:text-sky-300">
              {formatTemp(next24Summary.minSlot.temperature)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Vers {next24Summary.minLabel}
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/90 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Maximale 24h</div>
            <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-300">
              {formatTemp(next24Summary.maxSlot.temperature)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Vers {next24Summary.maxLabel}
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/90 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Pluie cumulée 24h</div>
            <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-cyan-700 dark:text-cyan-300">
              {next24Summary.rainTotalMm} <span className="text-xs font-normal text-slate-500">mm</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={next24Summary.rainWindowText}>
              {next24Summary.rainWindowText}
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/90 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Rafales max 24h</div>
            <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-teal-700 dark:text-teal-300">
              {next24Summary.peakGustVal} <span className="text-xs font-normal text-slate-500">km/h</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {next24Summary.peakWindSlot.windDirectionCompass || 'Var'} · {next24Summary.peakWindSlot.hourLabel}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Inline detail panel when an hour row or card is clicked
  const renderInspectedHourPanel = () => {
    if (!inspectedHour) return null;
    const rich = getRichWeatherInfo(inspectedHour.weatherCode, inspectedHour.isDay, getRainMm(inspectedHour), inspectedHour.windGust);
    const rainMm = getRainMm(inspectedHour);
    const deltaTemp = inspectedPrevHour ? Number((inspectedHour.temperature - inspectedPrevHour.temperature).toFixed(1)) : null;
    const rainRisk = getRainRiskExplanation(inspectedHour.precipitationProbability, rainMm, 1);

    return (
      <div className="rounded-xl border border-sky-300 dark:border-sky-500/40 bg-sky-50/70 dark:bg-slate-950/90 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <DynamicSkyHeroArt weatherCode={inspectedHour.weatherCode} isDay={inspectedHour.isDay ?? true} size="xs" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {selectedHourIdx === 0 ? `Maintenant (${inspectedHour.hourLabel})` : `${inspectedHour.dayLabel} à ${inspectedHour.hourLabel}`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{rich.detailedLabel}</span>
              </div>
              <div className="mt-0.5 text-sm text-slate-700 dark:text-slate-300">
                {rainRisk.combinedExplanation}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedHourIdx(null)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
            aria-label="Fermer le détail horaire"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-sky-200/70 dark:border-slate-800 text-xs font-mono tabular-nums">
          <div>
            <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Temp. / Ressenti</span>
            <span className="text-slate-900 dark:text-white font-semibold">
              {formatTemp(inspectedHour.temperature)} / {formatTemp(inspectedHour.feelsLike ?? inspectedHour.temperature)}
            </span>
            {deltaTemp !== null && (
              <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                {deltaTemp > 0 ? `+${deltaTemp}` : deltaTemp} °C vs heure préc.
              </span>
            )}
          </div>
          <div>
            <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Humidité / Rosée</span>
            <span className="text-slate-900 dark:text-white font-semibold">
              {inspectedHour.humidity !== undefined ? `${Math.round(inspectedHour.humidity)}%` : '--'} · Td {inspectedHour.dewPoint !== undefined ? formatTemp(inspectedHour.dewPoint) : '--'}
            </span>
            <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
              Pression {inspectedHour.pressureMsl ?? inspectedHour.pressureHpa ?? '--'} hPa
            </span>
          </div>
          <div>
            <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Nébulosité (bas/moy/haut)</span>
            <span className="text-slate-900 dark:text-white font-semibold">
              {Math.round(inspectedHour.cloudCover ?? 0)} %
            </span>
            <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
              {Math.round(inspectedHour.cloudCoverLow ?? 0)}% / {Math.round(inspectedHour.cloudCoverMid ?? 0)}% / {Math.round(inspectedHour.cloudCoverHigh ?? 0)}%
            </span>
          </div>
          <div>
            <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">UV &amp; Instabilité</span>
            <span className="text-slate-900 dark:text-white font-semibold">
              UV {(inspectedHour.uvIndex ?? 0).toFixed(1)} · Orage {inspectedHour.thunderstormProbability ?? 0} %
            </span>
            <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
              CAPE {Math.round(inspectedHour.convectiveCape ?? 0)} J/kg
            </span>
          </div>
        </div>
      </div>
    );
  };

  // Ultra-clear Table View (default)
  const renderHourlyTable = (rows: HourlyForecast[], offset = 0) => (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70">
      <table className="w-full min-w-[680px] text-left text-xs border-collapse">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-900/60">
            <th className="py-2.5 pl-3.5 pr-2 font-medium">Heure</th>
            <th className="py-2.5 px-2 font-medium">Conditions</th>
            <th className="py-2.5 px-2 font-medium text-right">Temp.</th>
            <th className="py-2.5 px-2 font-medium text-right">Ressenti</th>
            <th className="py-2.5 px-2.5 font-medium">Précip. &amp; qté</th>
            <th className="py-2.5 px-2.5 font-medium">Risque</th>
            <th className="py-2.5 px-2 font-medium">Vent (raf.)</th>
            <th className="py-2.5 pl-2 pr-3.5 font-medium text-right">Nuages</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
          {rows.map((h, i) => {
            const globalIdx = offset + i;
            const prev = globalIdx > 0 ? next24Hours[globalIdx - 1] : null;
            const isNewDay = prev && h.dayIndex !== prev.dayIndex;
            const rainMm = getRainMm(h);
            const gust = Math.round(h.windGust ?? h.windSpeed);
            const phase = resolveHourPhaseInfo(h, station.altitude);
            const visualCode = resolveVisualWeatherCodeForPhase(h.weatherCode, phase, rainMm);
            const rich = getRichWeatherInfo(visualCode, h.isDay, rainMm, gust);
            const qty = formatPrecipQuantity(phase, rainMm);
            const risk = resolveCoherentPrecipRisk(h.precipitationProbability, phase, rainMm);
            const isActive = phase.id !== 'SEC';
            const isSelected = selectedHourIdx === globalIdx;
            const maxRainBar = Math.max(3, next24Summary?.maxRainMm ?? 3);
            const barVal = Math.max(rainMm, phase.estimatedSnowCm * 0.85);
            const barWidthPct = isActive
              ? Math.min(100, Math.max(12, (barVal / maxRainBar) * 100))
              : Math.min(35, Math.max(0, risk.pct * 0.35));

            return (
              <React.Fragment key={h.time || globalIdx}>
                {isNewDay && (
                  <tr className="bg-slate-100/90 dark:bg-slate-900/90">
                    <td colSpan={8} className="py-1.5 px-3.5 font-sans text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {h.dayLabel}
                    </td>
                  </tr>
                )}
                <tr
                  onClick={() => setSelectedHourIdx(isSelected ? null : globalIdx)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-sky-50 dark:bg-sky-950/50'
                      : globalIdx === 0
                        ? 'bg-sky-50/40 dark:bg-sky-950/20 hover:bg-sky-50 dark:hover:bg-sky-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                  }`}
                >
                  <td className="py-2 pl-3.5 pr-2 whitespace-nowrap">
                    <span className={`font-semibold ${globalIdx === 0 ? 'text-sky-700 dark:text-sky-300' : 'text-slate-900 dark:text-white'}`}>
                      {globalIdx === 0 ? 'Direct' : h.hourLabel}
                    </span>
                    {globalIdx === 0 && (
                      <span className="ml-1.5 text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        {h.hourLabel}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-2 font-sans">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0">
                        <DynamicSkyHeroArt weatherCode={visualCode} isDay={h.isDay ?? true} size="xs" />
                      </span>
                      <span className="text-slate-700 dark:text-slate-200 truncate max-w-[140px]" title={rich.detailedLabel}>
                        {rich.shortLabel}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 px-2 text-right font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {formatTemp(h.temperature)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatTempCompact(h.feelsLike ?? h.temperature)}
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap">
                    {isActive ? (
                      <div className="flex flex-col gap-0.5">
                        <span className={`inline-flex items-center gap-1.5 w-fit rounded border px-1.5 py-0.5 text-[10.5px] font-semibold font-sans ${getPhaseCellBadgeClasses(phase.id)}`}>
                          <span>{phase.shortLabel}</span>
                          <span className="font-mono">{qty.primary}</span>
                        </span>
                        {qty.secondary && (
                          <span className="text-[9.5px] text-slate-500 dark:text-slate-400 pl-0.5 font-sans">
                            {qty.secondary}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                        Sec · 0 mm
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-1.5">
                        <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden shrink-0">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${barWidthPct}%`,
                              backgroundColor: isActive ? phase.barColorDark : risk.isUncertainDry ? '#f59e0b' : '#64748b',
                              opacity: isActive ? 1 : risk.isUncertainDry ? 0.7 : 0.35,
                            }}
                          />
                        </div>
                        <span className={`text-[10.5px] font-sans ${risk.toneCls}`}>
                          {risk.riskLabel}
                        </span>
                      </div>
                      <span className="text-[9.5px] text-slate-500 dark:text-slate-400 font-sans">
                        {risk.tierLabel}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 px-2 whitespace-nowrap text-slate-700 dark:text-slate-300">
                    <span className={gust >= 50 ? 'font-semibold text-amber-700 dark:text-amber-300' : ''}>
                      {Math.round(h.windSpeed)} <span className="text-slate-400 dark:text-slate-500">({gust})</span>
                    </span>
                    <span className="ml-1 font-sans text-[10px] text-slate-500 dark:text-slate-400">
                      {h.windDirectionCompass || ''}
                    </span>
                  </td>
                  <td className="py-2 pl-2 pr-3.5 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {Math.round(h.cloudCover ?? 0)}%
                  </td>
                </tr>
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  // Clean horizontal card strip view (optional toggle)
  const renderHourlyCardsStrip = () => (
    <div className="flex gap-2 overflow-x-auto pb-2 pt-0.5 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 touch-pan-x snap-x">
      {next24Hours.map((h, i) => {
        const prev = i > 0 ? next24Hours[i - 1] : null;
        const isNewDay = prev && h.dayIndex !== prev.dayIndex;
        const rainMm = getRainMm(h);
        const phase = resolveHourPhaseInfo(h, station.altitude);
        const visualCode = resolveVisualWeatherCodeForPhase(h.weatherCode, phase, rainMm);
        const rich = getRichWeatherInfo(visualCode, h.isDay, rainMm, h.windGust);
        const qty = formatPrecipQuantity(phase, rainMm);
        const risk = resolveCoherentPrecipRisk(h.precipitationProbability, phase, rainMm);
        const isSelected = selectedHourIdx === i;
        const isWet = phase.id !== 'SEC';

        return (
          <React.Fragment key={h.time || i}>
            {isNewDay && (
              <div className="flex items-center px-1 shrink-0">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 [writing-mode:vertical-rl] rotate-180 tracking-wide">
                  {h.dayLabel}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSelectedHourIdx(isSelected ? null : i)}
              className={`snap-start min-w-[122px] flex-shrink-0 rounded-xl border p-2.5 text-left transition cursor-pointer flex flex-col justify-between gap-2 ${
                isSelected
                  ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50'
                  : i === 0
                    ? 'border-sky-400/70 bg-sky-50/60 dark:bg-sky-950/25'
                    : isWet
                      ? 'border-cyan-300/80 dark:border-cyan-700/60 bg-cyan-50/40 dark:bg-cyan-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`text-xs font-semibold font-mono tabular-nums ${i === 0 ? 'text-sky-700 dark:text-sky-300' : 'text-slate-900 dark:text-white'}`}>
                  {i === 0 ? 'Direct' : h.hourLabel}
                </span>
                <DynamicSkyHeroArt weatherCode={visualCode} isDay={h.isDay ?? true} size="xs" />
              </div>

              <div>
                <div className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white leading-tight">
                  {formatTemp(h.temperature)}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  Ress. {formatTempCompact(h.feelsLike ?? h.temperature)}
                </div>
                <div className="text-[10px] text-slate-600 dark:text-slate-300 truncate mt-0.5" title={rich.detailedLabel}>
                  {rich.shortLabel}
                </div>
              </div>

              <div className="space-y-1 pt-1.5 border-t border-slate-200/80 dark:border-slate-800 text-[10px] font-mono tabular-nums">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-sans text-slate-500 dark:text-slate-400 truncate">
                    {isWet ? phase.shortLabel : 'Sec'}
                  </span>
                  <span
                    className={isWet ? 'font-semibold' : 'text-slate-500 dark:text-slate-400'}
                    style={isWet ? { color: phase.barStrokeDark } : undefined}
                  >
                    {isWet ? qty.primary : risk.riskLabel}
                  </span>
                </div>
                {isWet && (
                  <div className="flex items-center justify-between text-[9.5px] font-sans">
                    <span className="text-slate-500 dark:text-slate-400 truncate">{qty.secondary || risk.tierLabel}</span>
                    <span className={risk.toneCls}>{risk.pct}%</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span className="font-sans">Vent</span>
                  <span>{Math.round(h.windSpeed)} km/h</span>
                </div>
              </div>
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );

  // =========================================================================
  // SIMPLIFIED MODE : CLEAR, RELIABLE, ZERO STATIC PLACEHOLDERS
  // =========================================================================
  if (simplifiedMode) {
    return (
      <div
        id="grand-day-week-detailed-card"
        className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-4 sm:p-5 shadow-sm flex flex-col justify-between space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
              Prévisions heure par heure &amp; 7 jours
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {station.name} · Alt. {station.altitude} m · Données locales alignées
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-950 p-0.5 border border-slate-200 dark:border-slate-800 text-[11px]">
            <button
              type="button"
              onClick={() => setHourlyDisplayMode('table')}
              className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                hourlyDisplayMode === 'table'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Tableau
            </button>
            <button
              type="button"
              onClick={() => setHourlyDisplayMode('cards')}
              className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                hourlyDisplayMode === 'cards'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Frise
            </button>
          </div>
        </div>

        {renderKeyMomentsStrip()}

        <div className="space-y-2">
          {hourlyDisplayMode === 'table' ? renderHourlyTable(next24Hours.slice(0, showAll24Rows ? 24 : 8)) : renderHourlyCardsStrip()}
          {hourlyDisplayMode === 'table' && next24Hours.length > 8 && (
            <button
              type="button"
              onClick={() => setShowAll24Rows((v) => !v)}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              {showAll24Rows ? 'Afficher seulement les 8 prochaines heures' : `Voir les ${next24Hours.length} prochaines heures`}
            </button>
          )}
        </div>

        {renderInspectedHourPanel()}

        {/* 7-day strip */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Tendances des 7 prochains jours
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Min / Max · Pluie</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {daily.slice(0, 7).map((d, dIdx) => {
              const isToday = dIdx === 0;
              const honest = getHonestDayWeather(d);
              const rainMm = d.precipitationSumMm ?? d.rainMm ?? 0;
              return (
                <div
                  key={dIdx}
                  className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${
                    isToday
                      ? 'border-sky-400/70 bg-sky-50/50 dark:bg-sky-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {isToday ? "Auj." : d.dayLabel}
                    </span>
                    <DynamicSkyHeroArt weatherCode={honest.weatherCode} isDay={true} size="xs" />
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate" title={honest.label}>
                    {honest.shortLabel}
                  </div>
                  <div className="flex items-baseline justify-between font-mono tabular-nums text-xs">
                    <span className="text-sky-700 dark:text-sky-300 font-medium">{formatTempCompact(d.tempMin)}</span>
                    <span className="text-slate-400">/</span>
                    <span className="text-amber-700 dark:text-amber-300 font-semibold">{formatTempCompact(d.tempMax)}</span>
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex justify-between">
                    <span>{rainMm > 0 ? `${rainMm} mm` : 'Sec'}</span>
                    <span>{d.precipitationProbability}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      id="grand-day-week-detailed-card"
      className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-4 sm:p-5 shadow-sm space-y-5"
    >
      {/* Header & Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
        <div className="min-w-0">
          <h2 className={`font-semibold text-slate-900 dark:text-white tracking-tight ${seniorMode ? 'text-xl' : 'text-base sm:text-lg'}`}>
            Prévisions heure par heure &amp; 7 jours
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {station.name} · Alt. {station.altitude} m · Heure locale · Données temps réel alignées
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex rounded-lg bg-slate-100 dark:bg-slate-950 p-1 border border-slate-200 dark:border-slate-800 gap-1 w-full md:w-auto">
          {[
            { id: 'day', label: 'Prochaines 24h', icon: Clock },
            { id: 'week', label: '7 jours', icon: Calendar },
            { id: 'curve', label: 'Courbes 24h', icon: TrendingUp },
            { id: 'all168h', label: 'Matrice 168h', icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1 : PROCHAINES 24H — SYNTHÈSE + TABLEAU / FRISE + COURBE RÉELLE       */}
      {/* ========================================================================= */}
      {activeTab === 'day' && (
        <div className="space-y-5">
          {renderKeyMomentsStrip()}

          {/* Controls row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Déroulé heure par heure
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                · Cliquez sur une heure pour l'analyse complète
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRainGuide((v) => !v)}
                className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
              >
                {showRainGuide ? 'Masquer l’aide' : 'Comprendre % vs mm'}
              </button>

              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 p-0.5 border border-slate-200 dark:border-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => setHourlyDisplayMode('table')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    hourlyDisplayMode === 'table'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <List className="h-3 w-3" />
                  <span>Tableau</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHourlyDisplayMode('cards')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    hourlyDisplayMode === 'cards'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <LayoutGrid className="h-3 w-3" />
                  <span>Frise</span>
                </button>
              </div>
            </div>
          </div>

          {showRainGuide && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p>
                <strong className="text-slate-900 dark:text-white">Probabilité (%) :</strong> risque qu'une précipitation se produise sur le secteur pendant cette heure.
              </p>
              <p>
                <strong className="text-slate-900 dark:text-white">Cumul (mm) :</strong> volume d'eau attendu au sol (1 mm = 1 litre d'eau par m²). Par exemple, 80 % avec 0,2 mm annonce une bruine légère presque certaine.
              </p>
            </div>
          )}

          {hourlyDisplayMode === 'table' ? (
            <div className="space-y-2">
              {renderHourlyTable(visibleTableRows)}
              {next24Hours.length > 12 && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAll24Rows((v) => !v)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 transition cursor-pointer"
                  >
                    {showAll24Rows ? 'Réduire aux 12 prochaines heures' : `Afficher les 24 heures (${next24Hours.length} créneaux)`}
                  </button>
                </div>
              )}
            </div>
          ) : (
            renderHourlyCardsStrip()
          )}

          {renderInspectedHourPanel()}

          {/* Single real multi-metric chart (replaces the two duplicate/hardcoded curves) */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            {renderRealTrendChart('h-52')}
          </div>

          {/* Compact 7-day preview */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Aperçu des 7 prochains jours
              </h4>
              <button
                type="button"
                onClick={() => setActiveTab('week')}
                className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span>Ouvrir le détail 7 jours</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {daily.slice(0, 7).map((d, dIdx) => {
                const isToday = dIdx === 0;
                const honest = getHonestDayWeather(d);
                const dayPrecip = resolveDayPrecipSummary(d, hourly.slice(dIdx * 24, (dIdx + 1) * 24), station.altitude);
                return (
                  <button
                    key={dIdx}
                    type="button"
                    onClick={() => {
                      setSelectedDayIdx(dIdx);
                      setActiveTab('week');
                    }}
                    className={`rounded-xl border p-2.5 text-left transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isToday
                        ? 'border-sky-400/70 bg-sky-50/50 dark:bg-sky-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {isToday ? "Auj." : d.dayLabel}
                      </span>
                      <DynamicSkyHeroArt weatherCode={honest.weatherCode} isDay={true} size="xs" />
                    </div>
                    <div className="flex items-baseline justify-between font-mono tabular-nums text-xs">
                      <span className="text-sky-700 dark:text-sky-300">{formatTempCompact(d.tempMin)}</span>
                      <span className="text-slate-400">/</span>
                      <span className="text-amber-700 dark:text-amber-300 font-semibold">{formatTempCompact(d.tempMax)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                      {dayPrecip.snowCm >= 0.1 ? (
                        <span className={`inline-flex items-center gap-0.5 rounded border px-1 py-0.5 font-semibold ${getPhaseCellBadgeClasses('NEIGE')}`}>
                          <Snowflake className="h-2.5 w-2.5" />
                          ~{dayPrecip.snowCm.toFixed(1).replace('.', ',')} cm
                        </span>
                      ) : dayPrecip.dominantPhase.id !== 'SEC' && dayPrecip.rainMm >= 0.1 ? (
                        <span className={`inline-flex items-center gap-0.5 rounded border px-1 py-0.5 font-semibold ${getPhaseCellBadgeClasses(dayPrecip.dominantPhase.id)}`}>
                          {dayPrecip.rainMm} mm
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">Sec</span>
                      )}
                      <span className="text-slate-500 dark:text-slate-400">{d.precipitationProbability}%</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2 : COURBES 24H (100% DONNÉES RÉELLES)                                */}
      {/* ========================================================================= */}
      {activeTab === 'curve' && (
        <div className="space-y-5">
          {renderKeyMomentsStrip()}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/70 p-4">
            {renderRealTrendChart('h-72')}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3 : SEMAINE 7 JOURS (AVEC DÉTAIL HORAIRE 00H–23H)                     */}
      {/* ========================================================================= */}
      {activeTab === 'week' && selectedDay && (
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Sélectionnez un jour (J+0 à J+6)
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Détail horaire 00h–23h</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {daily.slice(0, 7).map((d, dIdx) => {
                const isSelected = dIdx === selectedDayIdx;
                const isToday = dIdx === 0;
                const honestWeather = getHonestDayWeather(d);
                const dayPrecip = resolveDayPrecipSummary(d, hourly.slice(dIdx * 24, (dIdx + 1) * 24), station.altitude);
                return (
                  <button
                    key={dIdx}
                    type="button"
                    onClick={() => setSelectedDayIdx(dIdx)}
                    className={`rounded-xl border p-2.5 text-left transition cursor-pointer flex flex-col justify-between gap-2 ${
                      isSelected
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-slate-900 dark:text-white text-xs truncate">
                        {isToday ? "Auj." : d.dayLabel}
                      </span>
                      <DynamicSkyHeroArt weatherCode={honestWeather.weatherCode} isDay={true} size="xs" />
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate" title={honestWeather.label}>
                      {honestWeather.shortLabel}
                    </span>
                    <div className="flex justify-between items-baseline text-xs font-mono tabular-nums">
                      <span className="text-sky-700 dark:text-sky-300">{formatTempCompact(d.tempMin)}</span>
                      <span className="text-amber-700 dark:text-amber-300 font-semibold">{formatTempCompact(d.tempMax)}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                      {dayPrecip.snowCm >= 0.1 ? (
                        <span className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 font-semibold ${getPhaseCellBadgeClasses('NEIGE')}`}>
                          <Snowflake className="h-2.5 w-2.5" />
                          ~{dayPrecip.snowCm.toFixed(1).replace('.', ',')} cm
                        </span>
                      ) : dayPrecip.dominantPhase.id !== 'SEC' && dayPrecip.rainMm >= 0.1 ? (
                        <span className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 font-semibold ${getPhaseCellBadgeClasses(dayPrecip.dominantPhase.id)}`}>
                          {dayPrecip.rainMm} mm
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">Sec</span>
                      )}
                      <span className="text-slate-500 dark:text-slate-400">{d.precipitationProbability}%</span>
                    </div>
                    {(dayPrecip.hasVerglas || dayPrecip.hasGresil || (dayPrecip.hasRainSnow && dayPrecip.snowCm < 0.1)) && (
                      <div className="flex flex-wrap gap-1">
                        {dayPrecip.hasVerglas && (
                          <span className={`rounded border px-1 py-0.5 text-[9.5px] font-semibold ${getPhaseCellBadgeClasses('VERGLAS')}`}>
                            Verglas
                          </span>
                        )}
                        {dayPrecip.hasGresil && (
                          <span className={`rounded border px-1 py-0.5 text-[9.5px] font-semibold ${getPhaseCellBadgeClasses('GRESIL')}`}>
                            Grésil
                          </span>
                        )}
                        {dayPrecip.hasRainSnow && dayPrecip.snowCm < 0.1 && (
                          <span className={`rounded border px-1 py-0.5 text-[9.5px] font-semibold ${getPhaseCellBadgeClasses('PLUIE_NEIGE')}`}>
                            Pluie-neige
                          </span>
                        )}
                      </div>
                    )}
                    {typeof d.consensusConfidencePct === 'number' && (
                      <div className="space-y-0.5 pt-0.5">
                        <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              d.consensusConfidencePct >= 82
                                ? 'bg-emerald-500'
                                : d.consensusConfidencePct >= 68
                                ? 'bg-sky-500'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.min(100, d.consensusConfidencePct)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[9.5px] tabular-nums text-slate-500 dark:text-slate-400">
                          <span>Fiab. {d.consensusConfidencePct}%</span>
                          {typeof d.tempMaxSpreadC === 'number' && <span>±{(d.tempMaxSpreadC / 2).toFixed(1).replace('.', ',')}°</span>}
                        </div>
                      </div>
                    )}
                    {d.dominantVigilanceLevel && d.dominantVigilanceLevel !== 'VERT' && (
                      <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                        Vigilance {d.dominantVigilanceLevel}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedDay.fullDateFormatted || selectedDay.date}
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                  {selectedDayIdx === 0 ? "Aujourd'hui" : selectedDay.dayLabel} — {selectedDay.weatherDescription}
                </h3>
              </div>

              {onOpenDayAnalyzer && (
                <button
                  type="button"
                  onClick={() => onOpenDayAnalyzer(selectedDayIdx)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 px-3.5 py-1.5 text-xs font-medium text-white transition cursor-pointer self-start sm:self-auto whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Analyseur détaillé</span>
                </button>
              )}
            </div>

            {selectedDay.vigilanceAlerts && selectedDay.vigilanceAlerts.length > 0 && selectedDay.dominantVigilanceLevel !== 'VERT' && (
              <div className="rounded-xl border border-amber-400/50 bg-amber-50/80 dark:bg-amber-950/25 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Vigilance pour {selectedDay.dayLabel}</span>
                </div>
                {selectedDay.vigilanceAlerts.map((alert, aIdx) => (
                  <div key={aIdx} className="text-xs text-slate-800 dark:text-slate-200 space-y-1">
                    <div className="font-semibold">
                      {alert.level} — {alert.title} ({alert.startHourFormatted} à {alert.endHourFormatted})
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{alert.message}</p>
                  </div>
                ))}
              </div>
            )}

            {typeof selectedDay.consensusConfidencePct === 'number' && (
              <div className="rounded-xl border border-sky-200/80 dark:border-sky-500/30 bg-sky-50/60 dark:bg-sky-950/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 font-semibold text-sky-900 dark:text-sky-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                  <span>
                    Fiabilité {selectedDay.confidenceLabelPlain || 'consensus'} : {selectedDay.consensusConfidencePct}%
                    {selectedDay.totalScenariosCount ? ` (${selectedDay.activeModelsCount ?? '—'} modèles · ${selectedDay.totalScenariosCount} scénarios)` : ''}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 tabular-nums">
                  {typeof selectedDay.ensembleP10TMax === 'number' && typeof selectedDay.ensembleP90TMax === 'number' && (
                    <span>Tx P10–P90 : {formatTempCompact(selectedDay.ensembleP10TMax)} à {formatTempCompact(selectedDay.ensembleP90TMax)}</span>
                  )}
                  {typeof selectedDay.rainP90Mm === 'number' && (selectedDay.rainP90Mm > 0 || (selectedDay.modelsWetCount ?? 0) > 0) && (
                    <span>
                      Pluie P50/P90 : {(selectedDay.rainP50Mm ?? 0).toFixed(1).replace('.', ',')}/{selectedDay.rainP90Mm.toFixed(1).replace('.', ',')} mm
                      {selectedDay.modelsWithRainTotal ? ` (${selectedDay.modelsWetCount ?? 0}/${selectedDay.modelsWithRainTotal} humides)` : ''}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs">
              <div className="bg-white dark:bg-slate-950 p-3">
                <span className="text-slate-500 dark:text-slate-400 block">Minimale</span>
                <span className="text-base font-semibold font-mono tabular-nums text-sky-700 dark:text-sky-300 mt-0.5 block">
                  {formatTemp(selectedDay.tempMin)}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Écart {selectedDayAnomalyTMin >= 0 ? `+${selectedDayAnomalyTMin}` : selectedDayAnomalyTMin}°C vs normale
                </span>
              </div>
              <div className="bg-white dark:bg-slate-950 p-3">
                <span className="text-slate-500 dark:text-slate-400 block">Maximale</span>
                <span className="text-base font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-0.5 block">
                  {formatTemp(selectedDay.tempMax)}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Écart {selectedDayAnomalyTMax >= 0 ? `+${selectedDayAnomalyTMax}` : selectedDayAnomalyTMax}°C vs normale
                </span>
              </div>
              {(() => {
                const selectedPrecip = resolveDayPrecipSummary(selectedDay, selectedDayHours, station.altitude);
                return (
                  <div className="bg-white dark:bg-slate-950 p-3">
                    <span className="text-slate-500 dark:text-slate-400 block">
                      {selectedPrecip.snowCm >= 0.1 ? 'Neige & précip.' : 'Précipitations'}
                    </span>
                    <span className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5 block">
                      {selectedPrecip.snowCm >= 0.1
                        ? `~${selectedPrecip.snowCm.toFixed(1).replace('.', ',')} cm`
                        : selectedPrecip.rainMm >= 0.1
                        ? `${selectedPrecip.rainMm.toFixed(1).replace('.', ',')} mm`
                        : 'Sec'}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {selectedPrecip.snowCm >= 0.1 && selectedPrecip.rainMm >= 0.1
                        ? `Éq. eau ${selectedPrecip.rainMm.toFixed(1).replace('.', ',')} mm · `
                        : ''}
                      Risque {selectedDay.precipitationProbability}% · Durée {selectedDay.precipitationHours ?? 0}h
                    </span>
                  </div>
                );
              })()}
              <div className="bg-white dark:bg-slate-950 p-3">
                <span className="text-slate-500 dark:text-slate-400 block">Vent max (raf.)</span>
                <span className="text-base font-semibold font-mono tabular-nums text-teal-700 dark:text-teal-300 mt-0.5 block">
                  {selectedDay.windSpeedMax} ({selectedDay.windGustMax ?? Math.round(selectedDay.windSpeedMax * 1.35)}) km/h
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Dir. {selectedDay.dominantWindDir || 'Var'}
                </span>
              </div>
            </div>

            {/* Mini histogramme 00h–23h coloré par phase (identique à la vue 14 jours) */}
            {(() => {
              const selectedPrecip = resolveDayPrecipSummary(selectedDay, selectedDayHours, station.altitude);
              const hourEntries = selectedDayHours.map((h) => {
                const rainMm = getRainMm(h);
                const phase = resolveHourPhaseInfo(h, station.altitude);
                return { h, rainMm, phase, visualVal: Math.max(rainMm, phase.estimatedSnowCm * 0.9) };
              });
              const maxVal = Math.max(0.5, ...hourEntries.map((x) => x.visualVal));
              return (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-sky-500" />
                      Précipitations heure par heure (00h–23h)
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold">
                      {selectedPrecip.rainMm >= 0.1 && (
                        <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${getPhaseCellBadgeClasses('PLUIE')}`}>
                          {selectedPrecip.rainMm.toFixed(1).replace('.', ',')} mm
                        </span>
                      )}
                      {selectedPrecip.snowCm >= 0.1 && (
                        <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${getPhaseCellBadgeClasses('NEIGE')}`}>
                          <Snowflake className="h-3 w-3" />
                          ~{selectedPrecip.snowCm.toFixed(1).replace('.', ',')} cm de neige
                        </span>
                      )}
                      {selectedPrecip.hasVerglas && (
                        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 ${getPhaseCellBadgeClasses('VERGLAS')}`}>
                          Verglas
                        </span>
                      )}
                      {selectedPrecip.hasGresil && (
                        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 ${getPhaseCellBadgeClasses('GRESIL')}`}>
                          Grésil
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-end gap-[3px] h-14">
                    {hourEntries.map(({ h, rainMm, phase, visualVal }, idx) => {
                      const heightPct = visualVal > 0.01 ? Math.max(14, Math.round((visualVal / maxVal) * 100)) : 4;
                      const title = `${h.hourLabel} · ${phase.label} · ${formatTemp(h.temperature)} · ${rainMm} mm${
                        phase.estimatedSnowCm >= 0.1 ? ` / ~${phase.estimatedSnowCm} cm neige` : ''
                      }`;
                      return (
                        <div key={`w-bar-${h.time || idx}`} title={title} className="flex-1 flex flex-col items-center justify-end h-full min-w-[6px]">
                          <div
                            className="w-full rounded-t-sm transition-all duration-200"
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor: phase.barColorDark,
                              border: visualVal > 0.01 ? `1px solid ${phase.barStrokeDark}` : undefined,
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                    <span>{selectedDayHours[0]?.hourLabel || '00h'}</span>
                    <span>{selectedDayHours[Math.floor(selectedDayHours.length / 2)]?.hourLabel || '12h'}</span>
                    <span>{selectedDayHours[selectedDayHours.length - 1]?.hourLabel || '23h'}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                    {PRECIP_PHASE_LEGEND.map((item) => (
                      <span key={item.id} className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: item.colorDark, border: `1px solid ${item.strokeDark}` }}
                        />
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 overflow-hidden">
              {/* Mobile compact list — zero horizontal clipping */}
              <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800/70">
                {selectedDayHours.map((h, hIdx) => {
                  const rainMm = getRainMm(h);
                  const phase = resolveHourPhaseInfo(h, station.altitude);
                  const visualCode = resolveVisualWeatherCodeForPhase(h.weatherCode, phase, rainMm);
                  const rich = getRichWeatherInfo(visualCode, h.isDay, rainMm, h.windGust);
                  const qty = formatPrecipQuantity(phase, rainMm);
                  const risk = resolveCoherentPrecipRisk(h.precipitationProbability, phase, rainMm);
                  const isActive = phase.id !== 'SEC';
                  return (
                    <div key={`m-hr-${hIdx}`} className="px-3 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-8 shrink-0 text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                            {h.hourLabel}
                          </span>
                          <DynamicSkyHeroArt weatherCode={visualCode} isDay={h.isDay ?? true} size="xs" />
                          <span className="text-xs text-slate-700 dark:text-slate-200 truncate">
                            {rich.shortLabel}
                          </span>
                        </div>
                        <span className="shrink-0 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatTemp(h.temperature)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pl-10 text-[10.5px]">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          {isActive ? (
                            <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold font-sans ${getPhaseCellBadgeClasses(phase.id)}`}>
                              <span>{phase.shortLabel}</span>
                              <span className="font-mono">{qty.primary}</span>
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">Sec · 0 mm</span>
                          )}
                          <span className={`${risk.toneCls} leading-tight`}>
                            {risk.riskLabel}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            · {risk.tierLabel}
                          </span>
                        </div>
                        <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                          {Math.round(h.windSpeed)} km/h {h.windDirectionCompass || ''} · {Math.round(h.cloudCover ?? 0)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop / tablet full table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60">
                      <th className="py-2 pl-3 pr-2 font-medium">Heure</th>
                      <th className="py-2 px-2 font-medium">Ciel</th>
                      <th className="py-2 px-2 font-medium text-right">Temp.</th>
                      <th className="py-2 px-2.5 font-medium">Précip. &amp; qté</th>
                      <th className="py-2 px-2.5 font-medium">Risque</th>
                      <th className="py-2 px-2 font-medium">Vent</th>
                      <th className="py-2 pl-2 pr-3 font-medium text-right">Nuages</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono tabular-nums">
                    {selectedDayHours.map((h, hIdx) => {
                      const rainMm = getRainMm(h);
                      const phase = resolveHourPhaseInfo(h, station.altitude);
                      const visualCode = resolveVisualWeatherCodeForPhase(h.weatherCode, phase, rainMm);
                      const rich = getRichWeatherInfo(visualCode, h.isDay, rainMm, h.windGust);
                      const qty = formatPrecipQuantity(phase, rainMm);
                      const risk = resolveCoherentPrecipRisk(h.precipitationProbability, phase, rainMm);
                      const isActive = phase.id !== 'SEC';
                      return (
                        <tr key={hIdx} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                          <td className="py-1.5 pl-3 pr-2 font-semibold text-slate-900 dark:text-white">{h.hourLabel}</td>
                          <td className="py-1.5 px-2 font-sans">
                            <div className="flex items-center gap-1.5">
                              <DynamicSkyHeroArt weatherCode={visualCode} isDay={h.isDay ?? true} size="xs" />
                              <span className="text-slate-700 dark:text-slate-300 truncate max-w-[130px]">{rich.shortLabel}</span>
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-right font-semibold text-slate-900 dark:text-white">{formatTemp(h.temperature)}</td>
                          <td className="py-1.5 px-2.5 whitespace-nowrap">
                            {isActive ? (
                              <div className="flex flex-col gap-0.5">
                                <span className={`inline-flex items-center gap-1.5 w-fit rounded border px-1.5 py-0.5 text-[10px] font-semibold font-sans ${getPhaseCellBadgeClasses(phase.id)}`}>
                                  <span>{phase.shortLabel}</span>
                                  <span className="font-mono">{qty.primary}</span>
                                </span>
                                {qty.secondary && (
                                  <span className="text-[9.5px] text-slate-500 dark:text-slate-400 pl-0.5 font-sans">
                                    {qty.secondary}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">Sec · 0 mm</span>
                            )}
                          </td>
                          <td className="py-1.5 px-2.5 whitespace-nowrap font-sans">
                            <div className="flex flex-col leading-tight">
                              <span className={`text-[10.5px] ${risk.toneCls}`}>{risk.riskLabel}</span>
                              <span className="text-[9.5px] text-slate-500 dark:text-slate-400">{risk.tierLabel}</span>
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-slate-600 dark:text-slate-300">
                            {Math.round(h.windSpeed)} km/h {h.windDirectionCompass || ''}
                          </td>
                          <td className="py-1.5 pl-2 pr-3 text-right text-slate-500 dark:text-slate-400">{Math.round(h.cloudCover ?? 0)}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4 : MATRICE 168H                                                      */}
      {/* ========================================================================= */}
      {activeTab === 'all168h' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Matrice 168 heures (7 jours en continu)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Vue d'ensemble heure par heure filtrable par paramètre
              </p>
            </div>

            <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px]">
              {[
                { id: 'all', label: 'Tout' },
                { id: 'temp', label: 'Temp.' },
                { id: 'rain', label: 'Pluie' },
                { id: 'clouds', label: 'Nuages' },
                { id: 'wind', label: 'Vent' },
                { id: 'convection', label: 'Orage' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setHourlyMetricFilter(f.id as any)}
                  className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    hourlyMetricFilter === f.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <div className="min-w-[1040px] grid grid-cols-7 gap-2">
              {Array.from({ length: 7 }).map((_, dIdx) => {
                const daySlice = hourly.slice(dIdx * 24, (dIdx + 1) * 24);
                const dayObj = daily[dIdx] || { dayLabel: `J+${dIdx}`, date: '' };
                return (
                  <div key={dIdx} className="space-y-1">
                    <div className="rounded-lg bg-white dark:bg-slate-900 p-2 border border-slate-200 dark:border-slate-800 text-center">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">{dIdx === 0 ? "Aujourd'hui" : dayObj.dayLabel}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">{dayObj.date ? dayObj.date.split('T')[0] : ''}</div>
                    </div>

                    <div className="space-y-1">
                      {daySlice.map((h, hIdx) => {
                        const rainMm = getRainMm(h);
                        const phase = resolveHourPhaseInfo(h, station.altitude);
                        const visualCode = resolveVisualWeatherCodeForPhase(h.weatherCode, phase, rainMm);
                        const tier = getThermalTierForTemp(h.temperature);
                        const rich = getRichWeatherInfo(visualCode, h.isDay, rainMm, h.windGust);
                        const qty = formatPrecipQuantity(phase, rainMm);
                        const risk = resolveCoherentPrecipRisk(h.precipitationProbability, phase, rainMm);
                        const isActive = phase.id !== 'SEC';
                        const activeCardCls =
                          phase.id === 'VERGLAS'
                            ? 'border-rose-500 ring-1 ring-rose-400/40 bg-rose-50/90 dark:bg-rose-950/45'
                            : phase.id === 'GRESIL'
                              ? 'border-amber-400/70 bg-amber-50/75 dark:bg-amber-950/30'
                              : phase.id === 'NEIGE'
                                ? 'border-cyan-500 ring-1 ring-cyan-400/30 bg-cyan-50/85 dark:border-cyan-300/80 dark:bg-cyan-950/35'
                                : phase.id === 'PLUIE_NEIGE'
                                  ? 'border-violet-400/70 bg-violet-50/75 dark:bg-violet-950/30'
                                  : isActive
                                    ? 'border-sky-400/50 bg-sky-50/60 dark:bg-sky-950/25'
                                    : (h.thunderstormProbability ?? 0) >= 40
                                      ? 'border-amber-400/50 bg-amber-50/70 dark:bg-amber-950/25'
                                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70';
                        return (
                          <div
                            key={hIdx}
                            className={`rounded-lg p-1.5 border text-[11px] font-mono tabular-nums ${activeCardCls}`}
                          >
                            <div className="flex items-center justify-between font-semibold">
                              <span className="text-slate-600 dark:text-slate-400">{h.hourLabel}</span>
                              <span title={rich.detailedLabel}>{rich.emoji}</span>
                              <span className="text-slate-900 dark:text-white">{formatTempCompact(h.temperature)}</span>
                            </div>
                            {(hourlyMetricFilter === 'all' || hourlyMetricFilter === 'temp') && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate font-sans">
                                {tier.name.split('/')[0]}
                              </div>
                            )}
                            {(hourlyMetricFilter === 'all' || hourlyMetricFilter === 'rain') && (
                              <div className={`flex justify-between gap-1 text-[10px] ${isActive ? 'font-semibold' : 'text-slate-500 dark:text-slate-400'}`}>
                                <span
                                  className="truncate"
                                  style={isActive ? { color: phase.barStrokeDark } : undefined}
                                >
                                  {isActive
                                    ? `${phase.shortLabel} ${qty.primary}`
                                    : 'Sec'}
                                </span>
                                <span className={risk.toneCls}>{risk.pct}%</span>
                              </div>
                            )}
                            {(hourlyMetricFilter === 'all' || hourlyMetricFilter === 'wind') && (
                              <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400">
                                <span>Vent</span>
                                <span>{Math.round(h.windSpeed)} km/h</span>
                              </div>
                            )}
                            {(hourlyMetricFilter === 'clouds') && (
                              <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400">
                                <span>Nuages</span>
                                <span>{Math.round(h.cloudCover ?? 0)}%</span>
                              </div>
                            )}
                            {(hourlyMetricFilter === 'convection') && (
                              <div className="flex justify-between text-[10px] text-amber-700 dark:text-amber-300">
                                <span>Orage {h.thunderstormProbability ?? 0}%</span>
                                <span>{Math.round(h.convectiveCape ?? 0)} J</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
