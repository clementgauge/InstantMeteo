import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  LocationPoint,
  DailyForecast,
  CurrentWeather,
  FourteenDayDayDetail,
  FourteenDayScenariosCollection,
  ModelForecastValue
} from '../types/weather';
import {
  generateFourteenDayScenarios,
  fetchAndGenerateFourteenDayMultiModelScenarios
} from '../services/fourteenDayScenariosService';
import { getCachedMultiModelConsensus } from '../services/multiModelConsensusService';
import { resolveAndRecordLocalityAltitude } from '../services/worldAltitudeService';
import { FourteenDayUncertaintyConeChart } from './FourteenDayUncertaintyConeChart';
import { CollapsibleMountainSection } from './CollapsibleMountainSection';
import { RichWeatherIcon, resolveNuancedDayWeather, NuancedWeatherProfile } from './RichWeatherIcon';
import { FourteenDaySubDayBreakdown } from './FourteenDaySubDayBreakdown';
import { estimateSnowCm } from '../utils/precipitationPhase';
import {
  Sun,
  Wind,
  Droplets,
  CloudRain,
  Thermometer,
  ThermometerSnowflake,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  Scale,
  CalendarRange,
  Sparkles,
  CheckCircle2,
  HelpCircle,
  ChevronsDownUp,
  ChevronsUpDown,
  ChevronDown,
  MapPin,
  TrendingUp,
  TrendingDown,
  Minus,
  BarChart3,
  Lightbulb,
  BookOpen,
  Layers,
  Globe,
  Clock,
  Compass,
  Umbrella,
  Shirt,
  Car,
  Home,
  Snowflake,
  Flame,
  Target,
  Eye,
  SlidersHorizontal,
  Zap,
  CloudFog,
  Mountain,
  ThermometerSun,
  AlertOctagon,
  X
} from 'lucide-react';

export interface FourteenDayDetailedTrendsCardProps {
  station: LocationPoint;
  currentTemp?: number;
  currentAnomaly?: number;
  dailyForecasts?: DailyForecast[];
  currentWeather?: CurrentWeather;
  seniorMode?: boolean;
  tempUnit?: 'C' | 'F';
  simplifiedMode?: boolean;
  embeddedHeightClassName?: string;
  isLightMode?: boolean;
}

interface DayAlertItem {
  id: string;
  label: string;
  shortLabel: string;
  severity: 1 | 2 | 3;
  detail: string;
  clsLight: string;
  clsDark: string;
  iconKey:
    | 'verglas'
    | 'orage'
    | 'gresil'
    | 'avalanche'
    | 'canicule'
    | 'grandFroid'
    | 'neige'
    | 'pluieNeige'
    | 'pluie'
    | 'vent'
    | 'secheresse'
    | 'brouillard'
    | 'amplitude'
    | 'uv'
    | 'gel';
}

interface DayRiskFlags {
  gel: number;
  verglas: number;
  pluie: number;
  vent: number;
  neige: number;
  douceur: number;
  orage: number;
  gresil: number;
  grandFroid: number;
  brouillard: number;
  amplitude: number;
  uv: number;
  avalanche: number;
  secheresse: number;
  alerts: DayAlertItem[];
  summary: string[];
}

interface PlainAdviceItem {
  icon: 'shirt' | 'umbrella' | 'car' | 'home' | 'sun' | 'snow' | 'wind';
  label: string;
  text: string;
}

function getDayVisual(day: FourteenDayDayDetail): NuancedWeatherProfile {
  return resolveNuancedDayWeather({
    weatherCode: day.dominantScenario.weatherCode ?? 2,
    precipitationMm: day.dominantScenario.precipitationMm,
    precipitationProbPct: day.dominantScenario.precipitationProbPct,
    sunshineHours: day.dominantScenario.sunshineHours,
    snowfallCm: day.dominantScenario.snowfallCm,
    tempMin: day.dominantScenario.tempMin,
    tempMax: day.dominantScenario.tempMax,
    windGustKmh: day.dominantScenario.windGustKmh,
    fallbackLabel: day.dominantScenario.weatherDescription
  });
}

function renderSkyBadgeBgByTone(tone: NuancedWeatherProfile['tone'], isLightMode: boolean): string {
  switch (tone) {
    case 'storm':
      return isLightMode ? 'bg-amber-50 border-amber-300' : 'bg-amber-500/15 border-amber-500/35';
    case 'snow':
      return isLightMode ? 'bg-sky-50 border-sky-200' : 'bg-sky-500/15 border-sky-500/30';
    case 'rain':
      return isLightMode ? 'bg-blue-50 border-blue-200' : 'bg-blue-500/15 border-blue-500/30';
    case 'wind':
      return isLightMode ? 'bg-teal-50 border-teal-200' : 'bg-teal-500/15 border-teal-500/30';
    case 'mist':
      return isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-800/80 border-slate-700';
    case 'cloud':
      return isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-800/60 border-slate-700/80';
    default:
      return isLightMode ? 'bg-amber-50/90 border-amber-200/80' : 'bg-amber-500/10 border-amber-500/25';
  }
}

function getShortDayName(day: FourteenDayDayDetail): { top: string; sub: string } {
  if (day.dayIndex === 0) return { top: "Auj.", sub: day.date.slice(8, 10) + '/' + day.date.slice(5, 7) };
  if (day.dayIndex === 1) return { top: "Dem.", sub: day.date.slice(8, 10) + '/' + day.date.slice(5, 7) };
  const m = day.dayLabel.match(/^([A-Za-zÀ-ÿ]{3})/);
  const dayNames = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  const dt = new Date(day.date + 'T12:00:00');
  const top = m ? m[1].charAt(0).toUpperCase() + m[1].slice(1, 3) : dayNames[dt.getDay()];
  return { top, sub: `${day.date.slice(8, 10)}/${day.date.slice(5, 7)}` };
}

function getPlainConfidenceMeta(score: number, isLightMode: boolean): {
  label: string;
  barCls: string;
  badgeCls: string;
  icon: React.ReactNode;
} {
  if (score >= 82) {
    return {
      label: 'Très fiable',
      barCls: 'bg-emerald-500',
      badgeCls: isLightMode
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      icon: <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
    };
  }
  if (score >= 68) {
    return {
      label: 'Fiable',
      barCls: 'bg-sky-500',
      badgeCls: isLightMode
        ? 'bg-sky-50 text-sky-700 border-sky-200'
        : 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
    };
  }
  if (score >= 52) {
    return {
      label: 'À confirmer',
      barCls: 'bg-amber-500',
      badgeCls: isLightMode
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      icon: <Clock className="h-3.5 w-3.5 shrink-0" />
    };
  }
  return {
    label: 'Tendance large',
    barCls: 'bg-orange-500',
    badgeCls: isLightMode
      ? 'bg-orange-50 text-orange-800 border-orange-200'
      : 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    icon: <Compass className="h-3.5 w-3.5 shrink-0" />
  };
}

function renderAlertIcon(iconKey: DayAlertItem['iconKey']) {
  switch (iconKey) {
    case 'verglas':
      return <ThermometerSnowflake className="h-3 w-3 shrink-0" />;
    case 'orage':
      return <Zap className="h-3 w-3 shrink-0" />;
    case 'gresil':
      return <AlertOctagon className="h-3 w-3 shrink-0" />;
    case 'avalanche':
      return <Mountain className="h-3 w-3 shrink-0" />;
    case 'canicule':
      return <ThermometerSun className="h-3 w-3 shrink-0" />;
    case 'grandFroid':
    case 'gel':
      return <Snowflake className="h-3 w-3 shrink-0" />;
    case 'neige':
      return <Snowflake className="h-3 w-3 shrink-0" />;
    case 'pluieNeige':
      return <CloudRain className="h-3 w-3 shrink-0" />;
    case 'pluie':
      return <Droplets className="h-3 w-3 shrink-0" />;
    case 'vent':
      return <Wind className="h-3 w-3 shrink-0" />;
    case 'secheresse':
      return <Flame className="h-3 w-3 shrink-0" />;
    case 'brouillard':
      return <CloudFog className="h-3 w-3 shrink-0" />;
    case 'amplitude':
      return <Thermometer className="h-3 w-3 shrink-0" />;
    case 'uv':
      return <Sun className="h-3 w-3 shrink-0" />;
  }
}

function computeDayRisks(
  day: FourteenDayDayDetail,
  altitudeM: number,
  matchedDaily?: DailyForecast,
  resolvedSnowCm?: number
): DayRiskFlags {
  const tMin = day.dominantScenario.tempMin;
  const tMax = day.dominantScenario.tempMax;
  const rain = day.dominantScenario.precipitationMm ?? 0;
  const gust = day.dominantScenario.windGustKmh ?? 0;
  const sunH = day.dominantScenario.sunshineHours ?? 0;
  const snowRaw = day.dominantScenario.snowfallCm ?? 0;
  const snow = typeof resolvedSnowCm === 'number' ? resolvedSnowCm : snowRaw;
  const normalMax = day.previousYearComparison.normalTMax;
  const wmoCode = matchedDaily?.weatherCode ?? day.dominantScenario.weatherCode ?? 0;
  const hourlyList = matchedDaily?.hourlyList ?? [];

  const windAlert = altitudeM >= 1200 ? 60 : 50;
  const windStrong = altitudeM >= 1200 ? 85 : 70;
  const rainAlert = altitudeM >= 1000 ? 12 : 10;
  const rainStrong = altitudeM >= 1000 ? 28 : 22;

  const hasVerglasHour = hourlyList.some((h) => h.precipPhaseId === 'VERGLAS');
  const hasGresilHour = hourlyList.some((h) => h.precipPhaseId === 'GRESIL');
  const hasRainSnowHour = hourlyList.some((h) => h.precipPhaseId === 'PLUIE_NEIGE');
  const maxThunderProb = hourlyList.reduce((m, h) => Math.max(m, h.thunderstormProbability ?? 0), 0);
  const maxCape = hourlyList.reduce((m, h) => Math.max(m, h.convectiveCape ?? h.capeJkg ?? 0), 0);
  const hasFogHour = hourlyList.some(
    (h) => h.weatherCode === 45 || h.weatherCode === 48
  );
  const maxHumidity = hourlyList.reduce((m, h) => Math.max(m, h.humidity ?? 0), 0);
  const uvMax = matchedDaily?.uvIndexMax ?? hourlyList.reduce((m, h) => Math.max(m, h.uvIndex ?? 0), 0);

  const gel = tMin <= -10 ? 3 : tMin <= -5 ? 2 : tMin <= 0.5 ? 1 : 0;
  const grandFroid = tMin <= -10 || tMax <= -4 ? 3 : tMin <= -5 || tMax <= 0 ? 2 : 0;
  const verglas =
    hasVerglasHour || (rain >= 0.4 && tMin <= 1.2 && tMin >= -4 && snow < 0.5)
      ? tMin <= 0 && rain >= 1
        ? 3
        : 2
      : 0;
  const pluie = rain >= rainStrong + 15 ? 3 : rain >= rainStrong ? 2 : rain >= rainAlert ? 1 : 0;
  const vent = gust >= windStrong + 25 ? 3 : gust >= windStrong ? 2 : gust >= windAlert ? 1 : 0;
  const neige = snow >= 20 ? 3 : snow >= 8 ? 2 : snow >= 1 ? 1 : 0;
  const douceur = tMax >= 35 ? 3 : tMax >= 30 || tMax - normalMax >= 7 ? 2 : tMax >= 27 || tMax - normalMax >= 4.5 ? 1 : 0;
  const orage =
    wmoCode === 99 || wmoCode === 96 || maxThunderProb >= 65 || maxCape >= 1200
      ? 3
      : wmoCode === 95 || maxThunderProb >= 35 || maxCape >= 600
      ? 2
      : 0;
  const gresil = hasGresilHour || wmoCode === 96 || wmoCode === 99 ? 2 : 0;
  const brouillard =
    hasFogHour || wmoCode === 45 || wmoCode === 48 || (gust < 18 && maxHumidity >= 94 && tMin <= 10 && rain < 1.5)
      ? 1
      : 0;
  const amplitudeVal = tMax - tMin;
  const amplitude = amplitudeVal >= 17 ? 2 : amplitudeVal >= 14 ? 1 : 0;
  const uv = uvMax >= 8 ? 2 : uvMax >= 6 ? 1 : 0;
  const avalanche =
    altitudeM >= 1400 && (snow >= 20 || (snow >= 10 && gust >= 60) || (snow >= 5 && tMax >= 3))
      ? snow >= 25 || (snow >= 15 && gust >= 70)
        ? 3
        : 2
      : 0;
  const secheresse =
    tMax >= 30 && rain < 0.5 && (gust >= 30 || sunH >= 8)
      ? 2
      : tMax >= 27 && rain < 0.5 && (gust >= 25 || sunH >= 7)
      ? 1
      : 0;

  const alerts: DayAlertItem[] = [];

  if (verglas > 0) {
    alerts.push({
      id: 'verglas',
      label: 'Risque de verglas',
      shortLabel: 'Verglas',
      severity: verglas >= 3 ? 3 : 2,
      detail: 'Pluie ou humidité sur sol froid : chaussées localement très glissantes.',
      clsLight: 'bg-fuchsia-100 border-fuchsia-300 text-fuchsia-900',
      clsDark: 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-200',
      iconKey: 'verglas',
    });
  }
  if (orage > 0) {
    alerts.push({
      id: 'orage',
      label: orage >= 3 ? 'Orages marqués' : 'Risque orageux',
      shortLabel: orage >= 3 ? 'Orages' : 'Orage',
      severity: orage >= 3 ? 3 : 2,
      detail: `Instabilité convective${maxThunderProb >= 35 ? ` (${Math.round(maxThunderProb)}% max)` : ''} avec averses et rafales possibles.`,
      clsLight: 'bg-amber-100 border-amber-400 text-amber-950',
      clsDark: 'bg-amber-500/20 border-amber-400/55 text-amber-200',
      iconKey: 'orage',
    });
  }
  if (avalanche > 0) {
    alerts.push({
      id: 'avalanche',
      label: avalanche >= 3 ? 'Risque avalanche élevé' : 'Neige instable en altitude',
      shortLabel: 'Avalanche',
      severity: avalanche >= 3 ? 3 : 2,
      detail: `Secteur à ${altitudeM} m avec cumuls neigeux, vent ou redoux : prudence hors-piste.`,
      clsLight: 'bg-rose-100 border-rose-300 text-rose-900',
      clsDark: 'bg-rose-500/20 border-rose-400/50 text-rose-200',
      iconKey: 'avalanche',
    });
  }
  if (tMax >= 35 || tMax >= 30) {
    alerts.push({
      id: 'canicule',
      label: tMax >= 35 ? 'Chaleur extrême / Canicule' : 'Forte chaleur',
      shortLabel: tMax >= 35 ? 'Canicule' : 'Chaleur',
      severity: tMax >= 35 ? 3 : 2,
      detail: `Maximale prévue autour de ${Math.round(tMax)} °C : hydratez-vous et limitez les efforts aux heures chaudes.`,
      clsLight: tMax >= 35 ? 'bg-red-100 border-red-400 text-red-900' : 'bg-orange-100 border-orange-300 text-orange-900',
      clsDark: tMax >= 35 ? 'bg-red-500/20 border-red-400/55 text-red-200' : 'bg-orange-500/20 border-orange-400/50 text-orange-200',
      iconKey: 'canicule',
    });
  }
  if (gresil > 0) {
    alerts.push({
      id: 'gresil',
      label: 'Grésil / Grêle possible',
      shortLabel: 'Grésil',
      severity: 2,
      detail: 'Averses de granules de glace ou petite grêle possibles sous les noyaux actifs.',
      clsLight: 'bg-amber-100 border-amber-300 text-amber-900',
      clsDark: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
      iconKey: 'gresil',
    });
  }
  if (neige > 0) {
    alerts.push({
      id: 'neige',
      label: neige >= 3 ? `Fortes chutes de neige (~${snow.toFixed(0)} cm)` : neige === 2 ? `Neige marquée (~${snow.toFixed(1).replace('.', ',')} cm)` : `Chute de neige (~${snow.toFixed(1).replace('.', ',')} cm)`,
      shortLabel: `~${snow.toFixed(snow >= 10 ? 0 : 1).replace('.', ',')} cm`,
      severity: neige >= 3 ? 3 : neige === 2 ? 2 : 1,
      detail: 'Conditions hivernales : prévoyez des équipements adaptés et vérifiez la circulation.',
      clsLight: 'bg-sky-100 border-sky-400 text-sky-900',
      clsDark: 'bg-sky-100/20 border-sky-200/55 text-sky-50',
      iconKey: 'neige',
    });
  } else if (hasRainSnowHour) {
    alerts.push({
      id: 'pluieNeige',
      label: 'Pluie et neige mêlées',
      shortLabel: 'Pluie-neige',
      severity: 1,
      detail: 'Neige fondante temporaire selon l’altitude et la température.',
      clsLight: 'bg-indigo-100 border-indigo-300 text-indigo-800',
      clsDark: 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200',
      iconKey: 'pluieNeige',
    });
  }
  if (vent > 0) {
    alerts.push({
      id: 'vent',
      label: vent >= 3 ? `Vent violent (${gust} km/h)` : vent === 2 ? `Fortes rafales (${gust} km/h)` : `Vent soutenu (${gust} km/h)`,
      shortLabel: `${gust} km/h`,
      severity: vent >= 3 ? 3 : vent === 2 ? 2 : 1,
      detail: 'Rafales sensibles en extérieur : prudence sous les arbres et avec les objets légers.',
      clsLight: vent >= 2 ? 'bg-orange-100 border-orange-300 text-orange-900' : 'bg-teal-50 border-teal-200 text-teal-800',
      clsDark: vent >= 2 ? 'bg-orange-500/20 border-orange-400/45 text-orange-200' : 'bg-teal-500/15 border-teal-500/35 text-teal-300',
      iconKey: 'vent',
    });
  }
  if (pluie > 0) {
    alerts.push({
      id: 'pluie',
      label: pluie >= 3 ? `Cumul très important (${rain.toFixed(0)} mm)` : pluie === 2 ? `Forte pluie (${rain.toFixed(0)} mm)` : `Pluie notable (${rain.toFixed(0)} mm)`,
      shortLabel: `${rain.toFixed(0)} mm`,
      severity: pluie >= 3 ? 3 : pluie === 2 ? 2 : 1,
      detail: 'Accumulations d’eau possibles sur les points bas et visibilité réduite sur la route.',
      clsLight: 'bg-blue-100 border-blue-300 text-blue-900',
      clsDark: 'bg-blue-500/20 border-blue-400/45 text-blue-200',
      iconKey: 'pluie',
    });
  }
  if (grandFroid > 0) {
    alerts.push({
      id: 'grandFroid',
      label: grandFroid >= 3 ? `Froid intense (${Math.round(tMin)} °C)` : `Grand froid / Gel sévère (${Math.round(tMin)} °C)`,
      shortLabel: 'Grand froid',
      severity: grandFroid >= 3 ? 3 : 2,
      detail: 'Températures durablement négatives : protégez les canalisations, plantes et extrémités.',
      clsLight: 'bg-cyan-100 border-cyan-400 text-cyan-950',
      clsDark: 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200',
      iconKey: 'grandFroid',
    });
  } else if (gel === 1 && verglas === 0 && neige === 0) {
    alerts.push({
      id: 'gel',
      label: `Gelée matinale (${tMin.toFixed(0)} °C)`,
      shortLabel: 'Gel',
      severity: 1,
      detail: 'Gel faible possible en fin de nuit et au lever du jour (pare-brise, sols froids).',
      clsLight: 'bg-sky-50 border-sky-200 text-sky-800',
      clsDark: 'bg-sky-500/15 border-sky-500/30 text-sky-300',
      iconKey: 'gel',
    });
  }
  if (secheresse > 0) {
    alerts.push({
      id: 'secheresse',
      label: secheresse >= 2 ? 'Risque incendie / Air très sec' : 'Temps chaud et sec',
      shortLabel: 'Risque feu',
      severity: secheresse >= 2 ? 2 : 1,
      detail: 'Chaleur sèche combinée au vent : vigilance près de la végétation sensible.',
      clsLight: 'bg-orange-50 border-orange-300 text-orange-900',
      clsDark: 'bg-orange-500/15 border-orange-400/40 text-orange-200',
      iconKey: 'secheresse',
    });
  }
  if (brouillard > 0) {
    alerts.push({
      id: 'brouillard',
      label: 'Brouillard / Visibilité réduite',
      shortLabel: 'Brouillard',
      severity: 1,
      detail: 'Bancs de brume ou brouillard probables, surtout dans les vallées et tôt le matin.',
      clsLight: 'bg-slate-200/80 border-slate-300 text-slate-800',
      clsDark: 'bg-slate-700/60 border-slate-500/50 text-slate-200',
      iconKey: 'brouillard',
    });
  }
  if (uv > 0) {
    alerts.push({
      id: 'uv',
      label: uv >= 2 ? `Indice UV très élevé (${Math.round(uvMax)})` : `Indice UV élevé (${Math.round(uvMax)})`,
      shortLabel: `UV ${Math.round(uvMax)}`,
      severity: uv >= 2 ? 2 : 1,
      detail: 'Protection solaire, lunettes et casquette recommandées entre 11h et 16h.',
      clsLight: 'bg-amber-50 border-amber-300 text-amber-900',
      clsDark: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
      iconKey: 'uv',
    });
  }
  if (amplitude > 0) {
    alerts.push({
      id: 'amplitude',
      label: `Forte amplitude thermique (${Math.round(amplitudeVal)} °C)`,
      shortLabel: `Δ${Math.round(amplitudeVal)}°`,
      severity: 1,
      detail: `Écart important entre le matin (${Math.round(tMin)} °C) et l’après-midi (${Math.round(tMax)} °C).`,
      clsLight: 'bg-violet-100 border-violet-300 text-violet-900',
      clsDark: 'bg-violet-500/20 border-violet-400/45 text-violet-200',
      iconKey: 'amplitude',
    });
  }

  alerts.sort((a, b) => b.severity - a.severity);

  const summary = alerts.slice(0, 4).map((a) => a.label);

  return {
    gel,
    verglas,
    pluie,
    vent,
    neige,
    douceur,
    orage,
    gresil,
    grandFroid,
    brouillard,
    amplitude,
    uv,
    avalanche,
    secheresse,
    alerts,
    summary,
  };
}

function buildPlainDailyAdvice(day: FourteenDayDayDetail, risks: DayRiskFlags): PlainAdviceItem[] {
  const tips: PlainAdviceItem[] = [];
  const tMin = day.dominantScenario.tempMin;
  const tMax = day.dominantScenario.tempMax;
  const rain = day.dominantScenario.precipitationMm ?? 0;
  const sunH = day.dominantScenario.sunshineHours ?? 0;

  if (risks.vent >= 2) {
    tips.push({ icon: 'wind', label: 'Vent', text: `Sécurisez les objets légers dehors (rafales vers ${day.dominantScenario.windGustKmh} km/h).` });
  }
  if (risks.verglas > 0) {
    tips.push({ icon: 'car', label: 'Route', text: 'Prudence tôt le matin : chaussées localement glissantes.' });
  }
  if (risks.neige > 0) {
    tips.push({ icon: 'snow', label: 'Neige', text: 'Équipement d’hiver et vêtements bien chauds conseillés.' });
  }
  if (risks.gel >= 2) {
    tips.push({ icon: 'shirt', label: 'Froid', text: 'Tenue chaude dès le lever du jour, protégez les plantes sensibles.' });
  } else if (risks.gel === 1) {
    tips.push({ icon: 'shirt', label: 'Matin', text: 'Gants et écharpe utiles tôt le matin (petit gel possible).' });
  }

  if (risks.pluie >= 2) {
    tips.push({ icon: 'umbrella', label: 'Pluie', text: 'Imperméable ou grand parapluie indispensable pour la journée.' });
  } else if (rain >= 1.5) {
    tips.push({ icon: 'umbrella', label: 'Pluie', text: 'Glissez un parapluie dans le sac avant de sortir.' });
  }

  if (tMax >= 27) {
    tips.push({ icon: 'home', label: 'Maison', text: 'Aérez tôt le matin et buvez régulièrement l’après-midi.' });
  } else if (tips.length === 0) {
    if (sunH >= 5 && rain < 0.5) {
      tips.push({ icon: 'sun', label: 'Sorties', text: 'Belle journée lumineuse, idéale pour les activités en extérieur.' });
    } else if (rain < 0.5 && tMax <= 12) {
      tips.push({ icon: 'shirt', label: 'Tenue', text: 'Temps sec et frais : une veste légère ou un manteau suffisent.' });
    } else if (rain < 0.5) {
      tips.push({ icon: 'sun', label: 'Journée', text: 'Conditions calmes et stables pour vos déplacements.' });
    } else {
      tips.push({ icon: 'umbrella', label: 'Averses', text: 'Temps changeant : gardez un œil sur l’heure des averses.' });
    }
  }

  if (tips.length < 2 && tMax - tMin >= 10) {
    tips.push({ icon: 'shirt', label: 'Écart', text: 'Grand écart matin/après-midi : superposez les couches.' });
  }
  return tips.slice(0, 3);
}

function renderAdviceIcon(kind: PlainAdviceItem['icon']): React.ReactNode {
  switch (kind) {
    case 'umbrella': return <Umbrella className="h-3.5 w-3.5 text-blue-500 shrink-0" />;
    case 'car': return <Car className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
    case 'home': return <Home className="h-3.5 w-3.5 text-orange-500 shrink-0" />;
    case 'sun': return <Sun className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
    case 'snow': return <Snowflake className="h-3.5 w-3.5 text-sky-400 shrink-0" />;
    case 'wind': return <Wind className="h-3.5 w-3.5 text-teal-500 shrink-0" />;
    default: return <Shirt className="h-3.5 w-3.5 text-sky-500 shrink-0" />;
  }
}

function getTempBarColor(tMax: number): string {
  if (tMax <= 2) return 'from-sky-500 to-cyan-400';
  if (tMax <= 10) return 'from-sky-400 to-emerald-400';
  if (tMax <= 18) return 'from-emerald-400 to-amber-400';
  if (tMax <= 25) return 'from-amber-400 to-orange-500';
  return 'from-orange-500 to-rose-500';
}

export const FourteenDayDetailedTrendsCard: React.FC<FourteenDayDetailedTrendsCardProps> = ({
  station,
  currentTemp,
  currentAnomaly,
  dailyForecasts,
  currentWeather,
  tempUnit = 'C',
  isLightMode = false
}) => {
  const [collection, setCollection] = useState<FourteenDayScenariosCollection>(() =>
    generateFourteenDayScenarios(
      station,
      currentTemp,
      currentAnomaly,
      dailyForecasts,
      currentWeather,
      getCachedMultiModelConsensus(station)
    )
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasLiveEnsemble, setHasLiveEnsemble] = useState(
    () => Boolean(getCachedMultiModelConsensus(station))
  );
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({ 0: true });
  const [expandedDayTech, setExpandedDayTech] = useState<Record<number, boolean>>({});
  const [guideOpen, setGuideOpen] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    models: false,
    ensemble: false,
    synoptic: false,
    risks: false,
    periods: false,
    normals: false
  });
  const [modelFilter, setModelFilter] = useState<'active' | 'fine' | 'global' | 'ensemble' | 'all'>('active');
  const dayRowRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const formatTemp = useCallback(
    (celsius?: number | null) => {
      if (celsius === null || celsius === undefined || isNaN(celsius)) return '—';
      const val = tempUnit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
      const rounded = Math.round(val * 10) / 10;
      const display = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
      return `${display}°${tempUnit === 'F' ? 'F' : 'C'}`;
    },
    [tempUnit]
  );

  const loadData = useCallback(
    async (forceRefresh = false) => {
      setIsRefreshing(true);
      try {
        resolveAndRecordLocalityAltitude({
          lat: station.latitude,
          lon: station.longitude,
          name: station.name,
          country: station.country,
          knownAltitude: station.altitude
        }).catch(() => {});

        const enriched = await fetchAndGenerateFourteenDayMultiModelScenarios(
          station,
          currentTemp,
          currentAnomaly,
          dailyForecasts,
          currentWeather,
          forceRefresh
        );
        setCollection(enriched);
        setHasLiveEnsemble(Boolean(getCachedMultiModelConsensus(station)));
      } finally {
        setIsRefreshing(false);
      }
    },
    [station, currentTemp, currentAnomaly, dailyForecasts, currentWeather]
  );

  useEffect(() => {
    setCollection(
      generateFourteenDayScenarios(
        station,
        currentTemp,
        currentAnomaly,
        dailyForecasts,
        currentWeather,
        getCachedMultiModelConsensus(station)
      )
    );
    setHasLiveEnsemble(Boolean(getCachedMultiModelConsensus(station)));
    setSelectedDayIdx(0);
    setExpandedDays({ 0: true });
    loadData(false);
  }, [station.id, station.latitude, station.longitude, loadData]);

  const toggleDayExpand = (dayIdx: number) => {
    setSelectedDayIdx(dayIdx);
    setExpandedDays(prev => ({ ...prev, [dayIdx]: !prev[dayIdx] }));
  };

  const focusAndOpenDay = (dayIdx: number, scroll = false) => {
    setSelectedDayIdx(dayIdx);
    setExpandedDays(prev => ({ ...prev, [dayIdx]: true }));
    if (scroll) {
      window.setTimeout(() => {
        dayRowRefs.current[dayIdx]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  };

  const days = collection.days;
  const allDaysExpanded = days.length > 0 && days.every(d => expandedDays[d.dayIndex]);
  const toggleAllDays = () => {
    if (allDaysExpanded) {
      setExpandedDays({ 0: true });
    } else {
      const next: Record<number, boolean> = {};
      days.forEach(d => { next[d.dayIndex] = true; });
      setExpandedDays(next);
    }
  };

  const toggleSection = (id: string) => {
    setExpandedSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const allSectionsExpanded = Object.values(expandedSections).every(Boolean);
  const toggleAllSections = () => {
    const next = !allSectionsExpanded;
    setExpandedSections({ models: next, ensemble: next, synoptic: next, risks: next, periods: next, normals: next });
  };

  const selectedDay = days.find(d => d.dayIndex === selectedDayIdx) || days[0];
  const altitudeM = collection.altitudeMeters ?? station.altitude ?? 50;

  const globalTempBounds = useMemo(() => {
    if (days.length === 0) return { min: 0, max: 20 };
    const mins = days.map(d => d.dominantScenario.tempMin);
    const maxs = days.map(d => d.dominantScenario.tempMax);
    const min = Math.floor(Math.min(...mins));
    const max = Math.ceil(Math.max(...maxs));
    return { min, max: Math.max(min + 2, max) };
  }, [days]);

  const brief = useMemo(() => {
    const today = days[0];
    if (!today) return null;

    const earlySlice = days.slice(1, 5);
    const lateSlice = days.slice(8, 14);
    const earlyAvg = earlySlice.reduce((s, d) => s + d.dominantScenario.tempMax, 0) / Math.max(1, earlySlice.length);
    const lateAvg = lateSlice.reduce((s, d) => s + d.dominantScenario.tempMax, 0) / Math.max(1, lateSlice.length);
    const trendDelta = lateAvg - earlyAvg;
    const trendLabel =
      trendDelta >= 2.2
        ? 'Redoux progressif'
        : trendDelta <= -2.2
        ? 'Rafraîchissement progressif'
        : 'Températures stables';

    const avgVsNormal =
      days.reduce((s, d) => s + d.previousYearComparison.deltaTMeanVsNormal, 0) / Math.max(1, days.length);
    const normalNote =
      avgVsNormal >= 1.5
        ? `+${avgVsNormal.toFixed(1).replace('.', ',')}°C au-dessus des moyennes`
        : avgVsNormal <= -1.5
        ? `${avgVsNormal.toFixed(1).replace('.', ',')}°C sous les moyennes`
        : 'Proche des moyennes de saison';

    const risksByDay = days.slice(0, 11).map(d => {
      const r = computeDayRisks(d, altitudeM);
      const severity = r.verglas * 4 + r.pluie * 3 + r.vent * 3 + r.neige * 3 + r.gel * 2 + r.douceur * 2;
      return { day: d, risks: r, severity };
    });
    const topRisk = [...risksByDay].sort((a, b) => b.severity - a.severity)[0];

    const bestCandidates = days.slice(1, 11).map(d => {
      const rain = d.dominantScenario.precipitationMm ?? 0;
      const gust = d.dominantScenario.windGustKmh ?? 0;
      const sun = d.dominantScenario.sunshineHours ?? 0;
      const prob = d.dominantScenario.precipitationProbPct ?? 0;
      const score =
        (rain < 0.4 ? 40 : rain < 2 ? 15 : -rain * 3) +
        sun * 2.5 -
        prob * 0.35 -
        Math.max(0, gust - 35) * 0.6 +
        d.modelConsensusScorePct * 0.25;
      return { day: d, score };
    });
    const bestDay = [...bestCandidates].sort((a, b) => b.score - a.score)[0]?.day || days[1] || today;

    const verdict =
      topRisk && topRisk.severity >= 6 && topRisk.risks.summary.length > 0
        ? `À retenir : ${trendLabel.toLowerCase()} sur deux semaines (${normalNote.toLowerCase()}). Le moment le plus marqué s’annonce ${topRisk.day.dayIndex === 0 ? "aujourd'hui" : topRisk.day.dayLabel.toLowerCase()} (${topRisk.risks.summary[0].toLowerCase()}).`
        : `${trendLabel} sur les deux prochaines semaines (${normalNote.toLowerCase()}), sans épisode extrême net sur la période.`;

    return { today, trendLabel, trendDelta, normalNote, topRisk, bestDay, verdict };
  }, [days, altitudeM]);

  const selectedModelsData = useMemo(() => {
    const mc = selectedDay?.multiModelConsensus;
    if (!mc) return { sorted: [] as ModelForecastValue[], familyShares: [] as Array<{ label: string; pct: number; isEnsemble: boolean }> };
    const all = Object.values(mc.models);
    const filtered = all.filter(m => {
      if (modelFilter === 'all') return true;
      if (modelFilter === 'active') return m.isAvailable && !m.isExcludedOutsideAsia;
      if (modelFilter === 'fine') return m.isAvailable && m.modelCategory === 'REGIONAL_FINE';
      if (modelFilter === 'global') return m.isAvailable && m.runStatus === 'DIRECT_RUN' && m.modelCategory !== 'REGIONAL_FINE';
      if (modelFilter === 'ensemble') return m.isAvailable && m.runStatus === 'ENSEMBLE_TREND';
      return true;
    });
    const sorted = [...filtered].sort((a, b) => {
      if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1;
      return (b.effectiveWeightPct ?? 0) - (a.effectiveWeightPct ?? 0);
    });

    const famMap = new Map<string, { label: string; pct: number; isEnsemble: boolean }>();
    for (const m of all) {
      if (!m.isAvailable || m.isExcludedOutsideAsia) continue;
      const isEns = m.runStatus === 'ENSEMBLE_TREND';
      const key = isEns ? 'Ensembles probabilistes (8 systèmes)' : m.familyLabel || m.countryOrOrg;
      const existing = famMap.get(key) || { label: key, pct: 0, isEnsemble: isEns };
      existing.pct += m.effectiveWeightPct ?? 0;
      famMap.set(key, existing);
    }
    const familyShares = [...famMap.values()]
      .map(f => ({ ...f, pct: Number(f.pct.toFixed(1)) }))
      .sort((a, b) => b.pct - a.pct);

    return { sorted, familyShares };
  }, [selectedDay, modelFilter]);

  const refDayStats = days[0]?.multiModelConsensus || days[1]?.multiModelConsensus;
  const totalScenariosBadge = refDayStats?.totalScenariosAnalyzed || 0;
  const activeDetCount = refDayStats
    ? Object.values(refDayStats.models).filter(m => m.isAvailable && m.runStatus === 'DIRECT_RUN').length
    : 0;
  const terrainSummary = refDayStats?.terrainSummary || (altitudeM >= 1200 ? `Montagne (${altitudeM} m)` : altitudeM >= 500 ? `Relief (${altitudeM} m)` : `Plaine (${altitudeM} m)`);

  // Theme tokens
  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : 'bg-[#0b1324] border-slate-800/90 text-white';
  const subCardCls = isLightMode
    ? 'bg-slate-50 border-slate-200/90'
    : 'bg-slate-900/70 border-slate-800';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';
  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const hoverCls = isLightMode ? 'hover:bg-slate-100/80' : 'hover:bg-slate-800/60';
  const btnGhostCls = isLightMode
    ? 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-700'
    : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-200';

  if (!selectedDay || !brief) return null;

  const riskDaysList = days
    .map(d => ({ day: d, risks: computeDayRisks(d, altitudeM) }))
    .filter(x => x.risks.summary.length > 0);

  return (
    <div id="fourteen-day-native-trends" className="w-full space-y-4">
      {/* 1. En-tête compact & actions claires */}
      <div className={`rounded-xl border p-4 sm:p-5 ${cardCls}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                  isLightMode
                    ? 'bg-sky-50 border-sky-200 text-sky-600'
                    : 'bg-sky-500/15 border-sky-500/30 text-sky-400'
                }`}
              >
                <CalendarRange className="h-5 w-5" />
              </span>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                Tendances à 14 jours — {station.name}
              </h2>
              <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${subCardCls} ${mutedCls}`}>
                <MapPin className="h-3 w-3 text-sky-500" />
                {terrainSummary}
              </span>
              {hasLiveEnsemble && totalScenariosBadge > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                    isLightMode
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  }`}
                >
                  <Layers className="h-3 w-3" />
                  {activeDetCount} modèles · {totalScenariosBadge} scénarios
                </span>
              )}
            </div>
            <p className={`text-sm leading-relaxed ${mutedCls}`}>{brief.verdict}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setGuideOpen(v => !v)}
              aria-expanded={guideOpen}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                guideOpen
                  ? 'bg-sky-600 border-sky-500 text-white'
                  : isLightMode
                  ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-800'
                  : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-300'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{guideOpen ? 'Fermer le guide' : 'Guide de lecture'}</span>
            </button>
            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={isRefreshing}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${btnGhostCls}`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isRefreshing ? 'Mise à jour…' : 'Actualiser'}</span>
            </button>
          </div>
        </div>

        {/* Dépliant pédagogique interactif ("Comment lire cette météo en 30 secondes") */}
        {guideOpen && (
          <div className={`mt-4 rounded-xl border p-4 space-y-4 ${isLightMode ? 'bg-sky-50/60 border-sky-200' : 'bg-slate-900/90 border-sky-500/30'}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-sky-500" />
                <h3 className="text-sm font-bold">Dépliant rapide : comprendre les prévisions en 30 secondes</h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Fermer le dépliant"
                className={`rounded-md p-1 transition cursor-pointer ${hoverCls} ${mutedCls}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
              <div className={`rounded-lg border p-3 space-y-1.5 ${cardCls}`}>
                <div className="flex items-center gap-2 font-bold">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/15 text-sky-500">
                    <Scale className="h-3.5 w-3.5" />
                  </span>
                  <span>1. Tous les modèles croisés</span>
                </div>
                <p className={`leading-relaxed ${mutedCls}`}>
                  Nous croisons des modèles <strong>locaux à maille fine</strong> (1 à 2 km), des <strong>modèles mondiaux</strong> (dont AIFS et GraphCast) et jusqu’à <strong>8 ensembles probabilistes</strong> (270+ scénarios). Les modèles d’un même pays partagent leur poids pour rester équilibrés.
                </p>
              </div>

              <div className={`rounded-lg border p-3 space-y-1.5 ${cardCls}`}>
                <div className="flex items-center gap-2 font-bold">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-500">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </span>
                  <span>2. Lire la fiabilité</span>
                </div>
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> <strong>Très fiable (82 %+)</strong> <span className={mutedCls}>: accord solide</span></div>
                  <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-500" /> <strong>Fiable (68–81 %)</strong> <span className={mutedCls}>: bons repères</span></div>
                  <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" /> <strong>À confirmer (52–67 %)</strong> <span className={mutedCls}>: détails ouverts</span></div>
                  <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-orange-500" /> <strong>Tendance large</strong> <span className={mutedCls}>: grande prudence</span></div>
                </div>
              </div>

              <div className={`rounded-lg border p-3 space-y-1.5 ${cardCls}`}>
                <div className="flex items-center gap-2 font-bold">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-500/15 text-indigo-500">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </span>
                  <span>3. La fourchette possible</span>
                </div>
                <p className={`leading-relaxed ${mutedCls}`}>
                  Plutôt que de promettre un chiffre exact impossible, la <strong>fourchette</strong> montre où tombent <strong>8 scénarios sur 10</strong>. Plus elle est étroite, plus la température est sûre.
                </p>
              </div>

              <div className={`rounded-lg border p-3 space-y-1.5 ${cardCls}`}>
                <div className="flex items-center gap-2 font-bold">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/15 text-amber-500">
                    <Eye className="h-3.5 w-3.5" />
                  </span>
                  <span>4. Selon l’échéance</span>
                </div>
                <ul className={`space-y-1 ${mutedCls}`}>
                  <li><strong>J+0 à J+2 :</strong> 70 % modèles fins · 30 % ensembles</li>
                  <li><strong>J+3 à J+6 :</strong> 50 % modèles · 50 % ensembles</li>
                  <li><strong>J+7 à J+14 :</strong> 28 % modèles · 72 % ensembles</li>
                </ul>
              </div>
            </div>

            {/* Galerie lisible des icônes météo nuancées */}
            <div className={`rounded-lg border px-3.5 py-3 space-y-2 text-[11px] ${cardCls} ${mutedCls}`}>
              <div className={`font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>
                Galerie des icônes (calculées sur toute la journée : soleil, pluie, vent, gel, neige)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-3 gap-y-2">
                {[
                  { c: 'sunny', l: 'Grand soleil' },
                  { c: 'sun-haze', l: 'Soleil voilé' },
                  { c: 'frost-sun', l: 'Soleil froid / gel' },
                  { c: 'mostly-sunny', l: 'Peu nuageux' },
                  { c: 'partly-cloudy', l: 'Éclaircies' },
                  { c: 'mostly-cloudy', l: 'Très nuageux' },
                  { c: 'overcast', l: 'Gris couvert' },
                  { c: 'fog-sun', l: 'Brume puis soleil' },
                  { c: 'drizzle', l: 'Bruine / crachin' },
                  { c: 'sun-shower-light', l: 'Éclaircies & averse' },
                  { c: 'sun-shower', l: 'Soleil & ondées' },
                  { c: 'rain-light', l: 'Pluie faible' },
                  { c: 'rain-moderate', l: 'Pluie modérée' },
                  { c: 'rain-heavy', l: 'Pluie soutenue' },
                  { c: 'rain-wind', l: 'Pluie & rafales' },
                  { c: 'sun-wind', l: 'Soleil & vent' },
                  { c: 'sleet', l: 'Pluie & neige' },
                  { c: 'snow-sun', l: 'Giboulées / soleil' }
                ].map(item => (
                  <span key={item.c} className="inline-flex items-center gap-1.5">
                    <RichWeatherIcon condition={item.c as NuancedWeatherProfile['condition']} size={22} />
                    <span className="truncate">{item.l}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Lexique rapide pour habitués météo */}
            <div className={`rounded-lg border px-3.5 py-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] ${cardCls} ${mutedCls}`}>
              <span><strong className={isLightMode ? 'text-slate-900' : 'text-white'}>P10 / P50 / P90 :</strong> déciles des scénarios (bas, médian, haut).</span>
              <span><strong className={isLightMode ? 'text-slate-900' : 'text-white'}>σ (écart-type) :</strong> dispersion pondérée entre modèles.</span>
              <span><strong className={isLightMode ? 'text-slate-900' : 'text-white'}>Dérive run-à-run :</strong> variation d’un calcul au suivant.</span>
              <span><strong className={isLightMode ? 'text-slate-900' : 'text-white'}>ISO 0°C / LPN :</strong> altitude du gel et limite pluie-neige.</span>
            </div>
          </div>
        )}

        {/* 2. L'essentiel en 4 cartes iconées */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => focusAndOpenDay(0, true)}
            className={`text-left rounded-lg border p-3 transition cursor-pointer ${subCardCls} ${hoverCls}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>Aujourd’hui</span>
              {(() => {
                const v = getDayVisual(brief.today);
                return (
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg border ${renderSkyBadgeBgByTone(v.tone, isLightMode)}`}>
                    <RichWeatherIcon condition={v.condition} size={24} />
                  </span>
                );
              })()}
            </div>
            <div className="mt-1 flex items-baseline gap-2 tabular-nums">
              <span className="text-lg font-bold">{formatTemp(brief.today.dominantScenario.tempMax)}</span>
              <span className={`text-xs font-medium ${mutedCls}`}>min {formatTemp(brief.today.dominantScenario.tempMin)}</span>
            </div>
            <p className={`mt-1 text-xs truncate ${mutedCls}`}>{getDayVisual(brief.today).label}</p>
          </button>

          <div className={`rounded-lg border p-3 ${subCardCls}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>Tendance 14 jours</span>
              <span className={`flex h-7 w-7 items-center justify-center rounded-lg border ${isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-800 border-slate-700'}`}>
                {brief.trendDelta >= 2.2 ? (
                  <TrendingUp className="h-4 w-4 text-orange-500" />
                ) : brief.trendDelta <= -2.2 ? (
                  <TrendingDown className="h-4 w-4 text-sky-500" />
                ) : (
                  <Minus className="h-4 w-4 text-slate-400" />
                )}
              </span>
            </div>
            <div className="mt-1.5 text-sm font-bold leading-snug">{brief.trendLabel}</div>
            <p className={`mt-1 text-xs truncate ${mutedCls}`}>{brief.normalNote}</p>
          </div>

          <button
            type="button"
            onClick={() => brief.topRisk && focusAndOpenDay(brief.topRisk.day.dayIndex, true)}
            className={`text-left rounded-lg border p-3 transition cursor-pointer ${subCardCls} ${hoverCls}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>À surveiller</span>
              <span className={`flex h-7 w-7 items-center justify-center rounded-lg border ${brief.topRisk && brief.topRisk.severity >= 3 ? (isLightMode ? 'bg-amber-50 border-amber-200' : 'bg-amber-500/15 border-amber-500/30') : (isLightMode ? 'bg-emerald-50 border-emerald-200' : 'bg-emerald-500/15 border-emerald-500/30')}`}>
                {brief.topRisk && brief.topRisk.severity >= 3 ? (
                  <ShieldAlert className="h-4 w-4 text-amber-500" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                )}
              </span>
            </div>
            <div className="mt-1.5 text-sm font-bold truncate">
              {brief.topRisk && brief.topRisk.risks.summary.length > 0 ? brief.topRisk.risks.summary[0] : 'Rien de marquant'}
            </div>
            <p className={`mt-1 text-xs truncate ${mutedCls}`}>
              {brief.topRisk && brief.topRisk.risks.summary.length > 0 ? brief.topRisk.day.dayLabel : 'Conditions globalement calmes'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => focusAndOpenDay(brief.bestDay.dayIndex, true)}
            className={`text-left rounded-lg border p-3 transition cursor-pointer ${subCardCls} ${hoverCls}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>Meilleur créneau</span>
              <span className={`flex h-7 w-7 items-center justify-center rounded-lg border ${isLightMode ? 'bg-emerald-50 border-emerald-200' : 'bg-emerald-500/15 border-emerald-500/30'}`}>
                <Sparkles className="h-4 w-4 text-emerald-500" />
              </span>
            </div>
            <div className="mt-1.5 text-sm font-bold truncate">{brief.bestDay.dayLabel}</div>
            <p className={`mt-1 text-xs truncate ${mutedCls}`}>
              {formatTemp(brief.bestDay.dominantScenario.tempMax)} ·{' '}
              {(brief.bestDay.dominantScenario.precipitationMm ?? 0) < 0.5
                ? 'Temps sec'
                : `${brief.bestDay.dominantScenario.precipitationMm.toFixed(1)} mm`}
            </p>
          </button>
        </div>
      </div>

      {/* 3. Frise rapide interactive 14 jours */}
      <div className={`rounded-xl border p-4 sm:p-5 space-y-3 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold tracking-tight flex items-center gap-2">
              <Sun className="h-4 w-4 text-amber-500" />
              <span>Vue rapide des 14 jours</span>
            </h3>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              Cliquez sur un jour pour ouvrir son détail complet juste en dessous.
            </p>
          </div>
          <div className={`flex flex-wrap items-center gap-3 text-[11px] ${mutedCls}`}>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Très fiable</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-500" /> Fiable</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> À confirmer</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-500" /> Tendance large</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1 -mx-1 px-1">
          <div className="grid grid-flow-col auto-cols-[minmax(88px,1fr)] gap-2 min-w-[1020px]">
            {days.map(day => {
              const isSelected = day.dayIndex === selectedDay.dayIndex;
              const { top, sub } = getShortDayName(day);
              const conf = getPlainConfidenceMeta(day.modelConsensusScorePct, isLightMode);
              const rain = day.dominantScenario.precipitationMm ?? 0;
              const gust = day.dominantScenario.windGustKmh ?? 0;
              const tMin = day.dominantScenario.tempMin;
              const tMax = day.dominantScenario.tempMax;
              const span = globalTempBounds.max - globalTempBounds.min;
              const leftPct = Math.max(0, Math.min(100, ((tMin - globalTempBounds.min) / span) * 100));
              const widthPct = Math.max(12, Math.min(100 - leftPct, ((tMax - tMin) / span) * 100));

              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => focusAndOpenDay(day.dayIndex, true)}
                  className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition cursor-pointer ${
                    isSelected
                      ? isLightMode
                        ? 'bg-sky-50 border-sky-400 ring-2 ring-sky-200'
                        : 'bg-sky-500/15 border-sky-400 ring-1 ring-sky-400/40'
                      : `${subCardCls} ${hoverCls}`
                  }`}
                >
                  <span className="text-xs font-bold leading-tight">{top}</span>
                  <span className={`text-[10px] ${mutedCls}`}>{sub}</span>

                  {(() => {
                    const v = getDayVisual(day);
                    return (
                      <>
                        <div className={`my-1.5 flex h-10 w-10 items-center justify-center rounded-xl border ${renderSkyBadgeBgByTone(v.tone, isLightMode)}`}>
                          <RichWeatherIcon condition={v.condition} size={30} />
                        </div>
                        <span className={`text-[9.5px] font-medium leading-tight h-6 flex items-center justify-center ${mutedCls}`}>
                          {v.shortLabel}
                        </span>
                      </>
                    );
                  })()}

                  {/* Mini weather indicator icons */}
                  <div className="mb-1.5 flex items-center justify-center gap-1 h-4">
                    {rain >= 0.5 && <Droplets className="h-3 w-3 text-blue-500" />}
                    {gust >= 45 && <Wind className="h-3 w-3 text-teal-500" />}
                    {tMin <= 0.5 && <Snowflake className="h-3 w-3 text-sky-400" />}
                    {(day.dominantScenario.sunshineHours ?? 0) >= 6 && rain < 0.5 && <Sun className="h-3 w-3 text-amber-500" />}
                  </div>

                  <div className="w-full space-y-1 tabular-nums">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className={mutedCls}>{Math.round(tMin)}°</span>
                      <span>{Math.round(tMax)}°</span>
                    </div>
                    <div className={`relative h-1.5 w-full rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div
                        className={`absolute top-0 bottom-0 rounded-full bg-gradient-to-r ${getTempBarColor(tMax)}`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-2 w-full space-y-1">
                    <div className={`h-1 w-full rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div className={`h-full rounded-full ${conf.barCls}`} style={{ width: `${day.modelConsensusScorePct}%` }} />
                    </div>
                    <div className={`text-[10px] font-semibold tabular-nums ${mutedCls}`}>
                      {day.modelConsensusScorePct}%
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. Courbe claire avec fourchette possible */}
      <FourteenDayUncertaintyConeChart
        days={days}
        selectedDayIdx={selectedDay.dayIndex}
        onSelectDay={idx => focusAndOpenDay(idx, false)}
        formatTemp={formatTemp}
        stationName={station.name}
        isLightMode={isLightMode}
      />

      {/* 5. Liste déroulante des 15 journées (chaque journée se déroule en 1 clic !) */}
      <div className={`rounded-xl border overflow-hidden ${cardCls}`}>
        <div className={`flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 border-b ${borderCls}`}>
          <div>
            <h3 className="text-base font-bold tracking-tight flex items-center gap-2">
              <CalendarRange className="h-4 w-4 text-sky-500" />
              <span>Détail déroulant jour par jour (J+0 à J+14)</span>
            </h3>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              Déroulez n’importe quelle journée pour voir la fourchette, les conseils pratiques et la comparaison directe entre modèles.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleAllDays}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${btnGhostCls}`}
          >
            {allDaysExpanded ? <ChevronsDownUp className="h-3.5 w-3.5" /> : <ChevronsUpDown className="h-3.5 w-3.5" />}
            <span>{allDaysExpanded ? 'Replier les journées' : 'Tout dérouler'}</span>
          </button>
        </div>

        <div className={`divide-y ${isLightMode ? 'divide-slate-200' : 'divide-slate-800/80'}`}>
          {days.map(day => {
            const isOpen = Boolean(expandedDays[day.dayIndex]);
            const isSelected = day.dayIndex === selectedDay.dayIndex;
            const conf = getPlainConfidenceMeta(day.modelConsensusScorePct, isLightMode);
            const mc = day.multiModelConsensus;
            const rain = day.dominantScenario.precipitationMm ?? 0;
            const rainProb = day.dominantScenario.precipitationProbPct ?? 0;
            const gust = day.dominantScenario.windGustKmh ?? 0;
            const sunH = day.dominantScenario.sunshineHours ?? 0;
            const tMin = day.dominantScenario.tempMin;
            const tMax = day.dominantScenario.tempMax;
            const matchedDaily =
              dailyForecasts?.find(df => df.date === day.date) ??
              dailyForecasts?.[day.dayIndex];
            const rawSnowCm =
              matchedDaily?.snowfallCm ??
              (matchedDaily?.hourlyList?.reduce((s, h) => s + (h.snowfallCm ?? 0), 0) ?? 0);
            const isSubZeroDayWithPrecip = rain >= 0.1 && (tMax <= 0.5 || (tMin <= -1 && tMax <= 2.2));
            const fallbackSnowCm =
              rawSnowCm < 0.1 && isSubZeroDayWithPrecip
                ? estimateSnowCm(rain, (tMin + tMax) / 2, tMax <= 0.5 ? 'NEIGE' : 'PLUIE_NEIGE')
                : 0;
            const snowCm = Number(Math.max(rawSnowCm, fallbackSnowCm).toFixed(1));
            const risks = computeDayRisks(day, altitudeM, matchedDaily, snowCm);
            const advice = buildPlainDailyAdvice(day, risks);
            const hasVerglasHour = Boolean(
              matchedDaily?.hourlyList?.some(h => h.precipPhaseId === 'VERGLAS')
            );
            const hasGresilHour = Boolean(
              matchedDaily?.hourlyList?.some(h => h.precipPhaseId === 'GRESIL')
            );
            const hasRainSnowHour = Boolean(
              matchedDaily?.hourlyList?.some(h => h.precipPhaseId === 'PLUIE_NEIGE')
            );
            const span = globalTempBounds.max - globalTempBounds.min;
            const leftPct = Math.max(0, Math.min(100, ((tMin - globalTempBounds.min) / span) * 100));
            const widthPct = Math.max(10, Math.min(100 - leftPct, ((tMax - tMin) / span) * 100));

            const dayModels = mc
              ? Object.values(mc.models)
                  .filter(m => m.isAvailable && !m.isExcludedOutsideAsia)
                  .sort((a, b) => (b.effectiveWeightPct ?? 0) - (a.effectiveWeightPct ?? 0))
              : [];

            return (
              <div
                key={`acc-${day.date}`}
                ref={el => { dayRowRefs.current[day.dayIndex] = el; }}
                className={isSelected && isOpen ? (isLightMode ? 'bg-sky-50/30' : 'bg-sky-950/20') : ''}
              >
                <button
                  type="button"
                  onClick={() => toggleDayExpand(day.dayIndex)}
                  aria-expanded={isOpen}
                  className={`w-full px-4 sm:px-5 py-3 text-left flex flex-wrap lg:flex-nowrap items-center gap-3 transition cursor-pointer ${hoverCls}`}
                >
                  {/* Icon & Day */}
                  <div className="flex items-center gap-3 min-w-[205px] flex-1">
                    {(() => {
                      const v = getDayVisual(day);
                      return (
                        <>
                          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${renderSkyBadgeBgByTone(v.tone, isLightMode)}`}>
                            <RichWeatherIcon condition={v.condition} size={32} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm truncate capitalize">{day.dayLabel}</div>
                            <div className={`text-xs truncate ${mutedCls}`}>{v.label}</div>
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  {/* Visual indicator alert pills (all rich alert types, top 3 priority shown in compact row) */}
                  <div className="hidden sm:flex items-center gap-1.5 flex-wrap max-w-[290px]">
                    {risks.alerts.slice(0, 3).map((alert) => (
                      <span
                        key={alert.id}
                        title={alert.label}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${isLightMode ? alert.clsLight : alert.clsDark}`}
                      >
                        {renderAlertIcon(alert.iconKey)}
                        <span>{alert.shortLabel}</span>
                      </span>
                    ))}
                    {risks.alerts.length > 3 && (
                      <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${isLightMode ? 'bg-slate-100 border-slate-300 text-slate-700' : 'bg-slate-800 border-slate-700 text-slate-300'}`}>
                        +{risks.alerts.length - 3}
                      </span>
                    )}
                    {risks.alerts.length === 0 && (rain >= 0.4 || rainProb >= 30) && (
                      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums ${isLightMode ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-blue-500/15 border-blue-500/30 text-sky-300'}`}>
                        <Droplets className="h-3 w-3" />
                        {rain >= 0.4 ? `${rain.toFixed(rain < 10 ? 1 : 0)} mm` : `${rainProb}%`}
                      </span>
                    )}
                    {risks.alerts.length < 3 && sunH >= 5 && rain < 0.5 && (
                      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${isLightMode ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-amber-500/15 border-amber-500/30 text-amber-300'}`}>
                        <Sun className="h-3 w-3" />
                        {sunH.toFixed(0)}h
                      </span>
                    )}
                  </div>

                  {/* Temp bar */}
                  <div className="flex items-center gap-2 min-w-[140px] tabular-nums">
                    <span className={`text-xs font-semibold w-8 text-right ${mutedCls}`}>{Math.round(tMin)}°</span>
                    <div className={`relative h-2 w-16 sm:w-20 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div
                        className={`absolute top-0 bottom-0 rounded-full bg-gradient-to-r ${getTempBarColor(tMax)}`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="text-sm font-bold w-8">{Math.round(tMax)}°</span>
                  </div>

                  {/* Models count badge */}
                  <div className={`hidden xl:flex items-center gap-1 text-[11px] font-medium min-w-[100px] justify-end tabular-nums ${mutedCls}`}>
                    <Layers className="h-3 w-3 shrink-0" />
                    <span>{dayModels.length} sources</span>
                  </div>

                  {/* Confidence + Chevron */}
                  <div className="flex items-center gap-2 ml-auto shrink-0">
                    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${conf.badgeCls}`}>
                      {conf.icon}
                      <span className="hidden sm:inline">{conf.label}</span>
                      <span>{day.modelConsensusScorePct}%</span>
                    </span>
                    <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${mutedCls} ${isOpen ? 'rotate-180' : ''}`} />
                  </div>
                </button>

                {isOpen && (
                  <div className={`px-4 sm:px-5 pb-5 pt-2 space-y-4 border-t ${borderCls}`}>
                    {/* 4 main metric tiles */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div className={`rounded-lg border p-3 ${subCardCls}`}>
                        <div className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>
                          <Flame className="h-3.5 w-3.5 text-rose-500" />
                          <span>Après-midi</span>
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums">{formatTemp(tMax)}</div>
                        <p className={`text-[11px] mt-0.5 tabular-nums ${mutedCls}`}>
                          Fourchette : {formatTemp(day.probableTxRange.min)} à {formatTemp(day.probableTxRange.max)}
                        </p>
                      </div>

                      <div className={`rounded-lg border p-3 ${subCardCls}`}>
                        <div className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>
                          <Snowflake className="h-3.5 w-3.5 text-sky-500" />
                          <span>Matin</span>
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums">{formatTemp(tMin)}</div>
                        <p className={`text-[11px] mt-0.5 tabular-nums ${mutedCls}`}>
                          Fourchette : {formatTemp(day.probableTnRange.min)} à {formatTemp(day.probableTnRange.max)}
                        </p>
                      </div>

                      <div className={`rounded-lg border p-3 ${subCardCls}`}>
                        <div className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>
                          {snowCm >= 0.1 ? (
                            <Snowflake className="h-3.5 w-3.5 text-sky-300" />
                          ) : (
                            <CloudRain className="h-3.5 w-3.5 text-blue-500" />
                          )}
                          <span>{snowCm >= 0.1 ? 'Neige & précip.' : 'Précipitations'}</span>
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums">
                          {snowCm >= 0.1
                            ? `~${snowCm.toFixed(1).replace('.', ',')} cm`
                            : rain >= 0.2
                            ? `${rain.toFixed(1).replace('.', ',')} mm`
                            : 'Sec'}
                        </div>
                        <p className={`text-[11px] mt-0.5 ${mutedCls}`}>
                          {snowCm >= 0.1 && rain >= 0.2 ? `Éq. eau ${rain.toFixed(1).replace('.', ',')} mm · ` : ''}
                          Risque {rainProb}%
                          {hasVerglasHour ? ' · Verglas' : ''}
                          {hasGresilHour ? ' · Grésil' : ''}
                          {mc?.modelsWithRainTotal && mc.modelsWithRainTotal > 0 && mc.modelsWetCount !== undefined
                            ? ` · ${mc.modelsWetCount}/${mc.modelsWithRainTotal} modèles humides`
                            : ''}
                        </p>
                      </div>

                      <div className={`rounded-lg border p-3 ${subCardCls}`}>
                        <div className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>
                          <Wind className="h-3.5 w-3.5 text-teal-500" />
                          <span>Vent &amp; soleil</span>
                        </div>
                        <div className="mt-1 text-xl font-bold tabular-nums">{gust} <span className="text-xs font-medium">km/h</span></div>
                        <p className={`text-[11px] mt-0.5 ${mutedCls}`}>
                          Rafales · ~{sunH.toFixed(1).replace('.', ',')} h de soleil
                        </p>
                      </div>
                    </div>

                    {/* Alertes & points de vigilance détaillés */}
                    {risks.alerts.length > 0 && (
                      <div className={`rounded-xl border p-3 space-y-2 ${subCardCls}`}>
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          <span>Points de vigilance ({risks.alerts.length})</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {risks.alerts.map((alert) => (
                            <div
                              key={`detail-${alert.id}`}
                              className={`rounded-lg border px-2.5 py-2 text-xs space-y-0.5 ${isLightMode ? alert.clsLight : alert.clsDark}`}
                            >
                              <div className="flex items-center gap-1.5 font-bold">
                                {renderAlertIcon(alert.iconKey)}
                                <span className="truncate">{alert.label}</span>
                              </div>
                              <p className="text-[11px] opacity-90 leading-snug">{alert.detail}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Détail créneau par créneau : heure par heure (J+0..J+4) puis toutes les 3h (J+5..J+14) */}
                    <FourteenDaySubDayBreakdown
                      day={day}
                      dailyForecast={matchedDaily}
                      altitudeM={altitudeM}
                      isLightMode={isLightMode}
                      formatTemp={formatTemp}
                    />

                    {/* Ce qui est sûr / Ce qui peut bouger */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className={`rounded-lg border p-3 ${isLightMode ? 'bg-emerald-50/70 border-emerald-200/80' : 'bg-emerald-500/5 border-emerald-500/25'}`}>
                        <div className={`flex items-center gap-1.5 text-xs font-bold mb-1 ${isLightMode ? 'text-emerald-800' : 'text-emerald-300'}`}>
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Ce qui est le plus solide</span>
                        </div>
                        <p className={`text-xs leading-relaxed ${isLightMode ? 'text-emerald-950/90' : 'text-slate-200'}`}>{day.whatIsCertain}</p>
                      </div>

                      <div className={`rounded-lg border p-3 ${isLightMode ? 'bg-amber-50/70 border-amber-200/80' : 'bg-amber-500/5 border-amber-500/25'}`}>
                        <div className={`flex items-center gap-1.5 text-xs font-bold mb-1 ${isLightMode ? 'text-amber-800' : 'text-amber-300'}`}>
                          <HelpCircle className="h-4 w-4 shrink-0" />
                          <span>Ce qui peut encore évoluer</span>
                        </div>
                        <p className={`text-xs leading-relaxed ${isLightMode ? 'text-amber-950/90' : 'text-slate-200'}`}>{day.whatIsUncertain}</p>
                      </div>
                    </div>

                    {/* Conseils avec icônes + 3 scénarios */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                      <div className={`lg:col-span-5 rounded-lg border p-3.5 ${subCardCls}`}>
                        <div className="flex items-center gap-1.5 text-xs font-bold mb-2">
                          <Lightbulb className="h-4 w-4 text-amber-500" />
                          <span>En pratique ce jour-là</span>
                        </div>
                        <ul className="space-y-2 text-xs">
                          {advice.map((tip, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${cardCls}`}>
                                {renderAdviceIcon(tip.icon)}
                              </span>
                              <span className={mutedCls}>
                                <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{tip.label} :</strong> {tip.text}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {[
                          {
                            title: 'Plus probable',
                            icon: <Target className="h-3.5 w-3.5 text-sky-500" />,
                            prob: day.dominantScenario.probabilityPct,
                            tMax: day.dominantScenario.tempMax,
                            tMin: day.dominantScenario.tempMin,
                            rain: day.dominantScenario.precipitationMm,
                            accent: 'bg-sky-500'
                          },
                          {
                            title: 'Plus frais',
                            icon: <TrendingDown className="h-3.5 w-3.5 text-blue-500" />,
                            prob: day.alternativeScenario1.probabilityPct,
                            tMax: day.alternativeScenario1.tempMax,
                            tMin: day.alternativeScenario1.tempMin,
                            rain: day.alternativeScenario1.precipitationMm,
                            accent: 'bg-blue-400'
                          },
                          day.alternativeScenario2
                            ? {
                                title: 'Plus doux',
                                icon: <TrendingUp className="h-3.5 w-3.5 text-amber-500" />,
                                prob: day.alternativeScenario2.probabilityPct,
                                tMax: day.alternativeScenario2.tempMax,
                                tMin: day.alternativeScenario2.tempMin,
                                rain: day.alternativeScenario2.precipitationMm,
                                accent: 'bg-amber-500'
                              }
                            : null
                        ]
                          .filter((x): x is NonNullable<typeof x> => Boolean(x))
                          .map(sc => (
                            <div key={sc.title} className={`rounded-lg border p-3 flex flex-col justify-between ${subCardCls}`}>
                              <div>
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="inline-flex items-center gap-1 text-xs font-bold">{sc.icon} {sc.title}</span>
                                  <span className={`text-[11px] font-bold tabular-nums ${mutedCls}`}>{sc.prob}%</span>
                                </div>
                                <div className={`mt-1.5 h-1.5 w-full rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                                  <div className={`h-full rounded-full ${sc.accent}`} style={{ width: `${Math.min(100, sc.prob)}%` }} />
                                </div>
                              </div>
                              <div className="mt-2.5 tabular-nums">
                                <div className="text-base font-bold">
                                  {formatTemp(sc.tMax)} <span className={`text-xs font-medium ${mutedCls}`}>/ {formatTemp(sc.tMin)}</span>
                                </div>
                                <div className={`text-[11px] flex items-center gap-1 ${mutedCls}`}>
                                  {sc.rain >= 0.4 ? <Droplets className="h-3 w-3 text-blue-500" /> : <Sun className="h-3 w-3 text-amber-500" />}
                                  <span>{sc.rain >= 0.4 ? `~${sc.rain.toFixed(1).replace('.', ',')} mm` : 'Plutôt sec'}</span>
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Aperçu direct des modèles croisés pour CETTE journée */}
                    {dayModels.length > 0 && (
                      <div className={`rounded-lg border p-3.5 space-y-2.5 ${subCardCls}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold">
                            <Scale className="h-4 w-4 text-sky-500" />
                            <span>Ce que disent les principaux modèles ({dayModels.length} sources actives)</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDayIdx(day.dayIndex);
                              setExpandedSections(prev => ({ ...prev, models: true }));
                              window.setTimeout(() => {
                                document.getElementById('mountain-section-models')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }, 60);
                            }}
                            className="text-xs font-semibold text-sky-500 hover:underline cursor-pointer"
                          >
                            Voir la pondération complète →
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                          {dayModels.slice(0, 6).map(m => (
                            <div key={`${day.date}-${m.modelId}`} className={`rounded-lg border p-2 text-xs ${cardCls}`}>
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-semibold truncate flex items-center gap-1">
                                  <span>{m.flag}</span>
                                  <span className="truncate">{m.shortName || m.name}</span>
                                </span>
                                {m.isOutlier && <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />}
                              </div>
                              <div className="mt-1 font-bold tabular-nums flex items-baseline justify-between gap-1">
                                <span>{formatTemp(m.tempMax)}</span>
                                <span className={`text-[10.5px] font-medium ${mutedCls}`}>
                                  {typeof m.effectiveWeightPct === 'number' ? `${m.effectiveWeightPct.toFixed(0)}%` : ''}
                                </span>
                              </div>
                              <div className={`text-[10.5px] tabular-nums flex items-center gap-1 ${mutedCls}`}>
                                <Droplets className="h-2.5 w-2.5 text-blue-500" />
                                <span>{m.precipitationMm !== null ? `${m.precipitationMm.toFixed(1).replace('.', ',')} mm` : '—'}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Dépliant technique par journée (replié par défaut) */}
                    {(() => {
                      const isTechOpen = Boolean(expandedDayTech[day.dayIndex]);
                      const estIso0M = Math.max(0, Math.round(altitudeM + (day.dominantScenario.tempMax / 0.0065)));
                      const estLpnM = Math.max(0, estIso0M - (rain >= 2 ? 350 : 250));
                      return (
                        <div className={`rounded-lg border overflow-hidden ${subCardCls}`}>
                          <button
                            type="button"
                            onClick={() => setExpandedDayTech(prev => ({ ...prev, [day.dayIndex]: !prev[day.dayIndex] }))}
                            aria-expanded={isTechOpen}
                            className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold transition cursor-pointer ${hoverCls}`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                              <span>Détails avancés : écarts, fourchettes P10/P50/P90 et bascules météo</span>
                            </span>
                            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${mutedCls} ${isTechOpen ? 'rotate-180' : ''}`} />
                          </button>

                          {isTechOpen && (
                            <div className={`px-3.5 pb-3.5 pt-2.5 border-t space-y-3 text-xs ${borderCls}`}>
                              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 tabular-nums">
                                <div className={`rounded-lg border p-2.5 ${cardCls}`}>
                                  <div className={`text-[10.5px] font-semibold uppercase ${mutedCls}`}>Enveloppe P10–P90</div>
                                  <div className="mt-1 font-bold">
                                    Tx : {formatTemp(mc?.ensembleP10Max ?? day.probableTxRange.min)} → {formatTemp(mc?.ensembleP90Max ?? day.probableTxRange.max)}
                                  </div>
                                  <div className={`text-[10.5px] ${mutedCls}`}>
                                    Tn : {formatTemp(mc?.ensembleP10Min ?? day.probableTnRange.min)} → {formatTemp(mc?.ensembleP90Min ?? day.probableTnRange.max)}
                                  </div>
                                </div>

                                <div className={`rounded-lg border p-2.5 ${cardCls}`}>
                                  <div className={`text-[10.5px] font-semibold uppercase ${mutedCls}`}>Dispersion &amp; Stabilité</div>
                                  <div className="mt-1 font-bold">
                                    σTx {typeof mc?.weightedStdTMax === 'number' ? `${mc.weightedStdTMax.toFixed(1).replace('.', ',')}°C` : `±${day.uncertaintyMarginC.toFixed(1).replace('.', ',')}°C`}
                                    {typeof mc?.weightedStdTMin === 'number' ? ` · σTn ${mc.weightedStdTMin.toFixed(1).replace('.', ',')}°C` : ''}
                                  </div>
                                  <div className={`text-[10.5px] ${mutedCls}`}>
                                    {typeof mc?.runToRunSwingC === 'number' ? `Dérive run-à-run : ${mc.runToRunSwingC.toFixed(1).replace('.', ',')}°C` : 'Run courant'}
                                    {mc?.runsAveragedCount ? ` (${mc.runsAveragedCount} runs)` : ''}
                                  </div>
                                </div>

                                <div className={`rounded-lg border p-2.5 ${cardCls}`}>
                                  <div className={`text-[10.5px] font-semibold uppercase ${mutedCls}`}>Quantiles pluie</div>
                                  <div className="mt-1 font-bold">
                                    P10 {(mc?.rainP10Mm ?? 0).toFixed(1).replace('.', ',')} · P50 {(mc?.rainP50Mm ?? rain).toFixed(1).replace('.', ',')} · P90 {(mc?.rainP90Mm ?? rain).toFixed(1).replace('.', ',')} mm
                                  </div>
                                  <div className={`text-[10.5px] ${mutedCls}`}>
                                    {mc?.modelsWithRainTotal
                                      ? `${mc.modelsWetCount ?? 0}/${mc.modelsWithRainTotal} modèles humides`
                                      : `Probabilité : ${rainProb}%`}
                                  </div>
                                </div>

                                <div className={`rounded-lg border p-2.5 ${cardCls}`}>
                                  <div className={`text-[10.5px] font-semibold uppercase ${mutedCls}`}>Masse d’air &amp; mixage</div>
                                  <div className="mt-1 font-bold">
                                    ISO 0°C ~{estIso0M} m · LPN ~{estLpnM} m
                                  </div>
                                  <div className={`text-[10.5px] ${mutedCls}`}>
                                    {typeof mc?.detBlendWeightPct === 'number' && typeof mc?.ensBlendWeightPct === 'number'
                                      ? `Mix : ${Math.round(mc.detBlendWeightPct)}% dét. / ${Math.round(mc.ensBlendWeightPct)}% ens.`
                                      : `Vent : ${day.dominantScenario.windDirection || '—'} · rafales ${gust} km/h`}
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                <div className={`rounded-lg border p-2.5 space-y-1 ${cardCls}`}>
                                  <div className="font-bold flex items-center gap-1.5">
                                    <Compass className="h-3.5 w-3.5 text-sky-500" />
                                    <span>Pivot synoptique &amp; cause de divergence</span>
                                  </div>
                                  <p className={`text-[11px] leading-relaxed ${mutedCls}`}>{day.synopticPivot}</p>
                                  {mc?.synopticDiscrepancyReason && (
                                    <p className={`text-[11px] leading-relaxed ${mutedCls}`}>{mc.synopticDiscrepancyReason}</p>
                                  )}
                                </div>

                                <div className={`rounded-lg border p-2.5 space-y-1 ${cardCls}`}>
                                  <div className="font-bold flex items-center gap-1.5">
                                    <Scale className="h-3.5 w-3.5 text-indigo-500" />
                                    <span>Extrêmes &amp; vote des familles</span>
                                  </div>
                                  <div className={`text-[11px] flex flex-wrap gap-x-3 gap-y-1 ${mutedCls}`}>
                                    {mc?.warmestModelName && <span>Plus doux : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{mc.warmestModelName}</strong></span>}
                                    {mc?.coldestModelName && <span>Plus frais : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{mc.coldestModelName}</strong></span>}
                                  </div>
                                  <div className={`grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] pt-1 ${mutedCls}`}>
                                    <span className="truncate"><strong>CEPMMT :</strong> {day.modelClusters.ecmwfVote}</span>
                                    <span className="truncate"><strong>GFS :</strong> {day.modelClusters.gfsVote}</span>
                                    <span className="truncate"><strong>ICON :</strong> {day.modelClusters.iconVote}</span>
                                    <span className="truncate"><strong>ARPEGE :</strong> {day.modelClusters.arpegeVote}</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 6. Sections avancées repliées par défaut */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className={`text-xs font-semibold uppercase tracking-wider ${mutedCls}`}>Analyses complémentaires</span>
        <button
          type="button"
          onClick={toggleAllSections}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${btnGhostCls}`}
        >
          {allSectionsExpanded ? <ChevronsDownUp className="h-3.5 w-3.5" /> : <ChevronsUpDown className="h-3.5 w-3.5" />}
          <span>{allSectionsExpanded ? 'Tout replier' : 'Tout déplier'}</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {/* A. Pondération complète de tous les modèles */}
        <CollapsibleMountainSection
          id="models"
          title="Tableau complet des modèles météo et pondérations"
          subtitle={`Toutes les sources croisées pour le ${selectedDay.dayLabel} — modèles locaux, mondiaux et ensembles`}
          summary={`${selectedModelsData.sorted.filter(m => m.isAvailable).length} sources actives`}
          icon={<Scale className="h-4 w-4" />}
          expanded={expandedSections.models}
          onToggle={toggleSection}
          isLightMode={isLightMode}
          bodyClassName="p-4 sm:p-5 space-y-4"
        >
          <div className={`rounded-lg border p-3.5 text-xs leading-relaxed ${subCardCls} ${mutedCls}`}>
            Jusqu’à <strong>24 modèles météo</strong> et <strong>8 systèmes d’ensemble (~272 scénarios)</strong> sont mis en relation selon votre zone (<strong>{terrainSummary}</strong>).
            Pour éviter qu’un même pays ne compte triple, les modèles d’une même famille (ex. Météo-France, DWD ICON) partagent leur poids de façon équilibrée.
          </div>

          {selectedModelsData.familyShares.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-sky-500" />
                <span>Part de poids par famille météo ({selectedDay.dayLabel})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {selectedModelsData.familyShares.map(fam => (
                  <div key={fam.label} className={`rounded-lg border p-2.5 ${subCardCls}`}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold truncate pr-2">{fam.label}</span>
                      <span className="font-bold tabular-nums">{fam.pct.toFixed(1).replace('.', ',')}%</span>
                    </div>
                    <div className={`h-1.5 w-full rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div
                        className={`h-full rounded-full ${fam.isEnsemble ? 'bg-indigo-500' : 'bg-sky-500'}`}
                        style={{ width: `${Math.min(100, fam.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filter pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold">Filtrer les sources</span>
            <div className={`flex flex-wrap rounded-lg border p-0.5 text-xs gap-0.5 ${subCardCls}`}>
              {[
                { id: 'active', label: 'Actifs' },
                { id: 'fine', label: 'Locaux HD' },
                { id: 'global', label: 'Mondiaux' },
                { id: 'ensemble', label: 'Ensembles' },
                { id: 'all', label: 'Voir tous' }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setModelFilter(f.id as typeof modelFilter)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${
                    modelFilter === f.id ? 'bg-sky-600 text-white' : mutedCls
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[680px]">
              <thead>
                <tr className={`border-b text-left ${borderCls} ${mutedCls}`}>
                  <th className="py-2 pr-3 font-semibold">Modèle</th>
                  <th className="py-2 px-2 font-semibold">Poids réel</th>
                  <th className="py-2 px-2 font-semibold">Pourquoi ce poids</th>
                  <th className="py-2 px-2 font-semibold text-right">Max / Min</th>
                  <th className="py-2 px-2 font-semibold text-right">Pluie</th>
                  <th className="py-2 px-2 font-semibold text-right">Écart</th>
                  <th className="py-2 pl-2 font-semibold text-right">Statut</th>
                </tr>
              </thead>
              <tbody>
                {selectedModelsData.sorted.map(m => {
                  const dev = m.deviationFromConsensusC;
                  const statusLabel = m.isExcludedOutsideAsia
                    ? 'Hors zone'
                    : !m.isAvailable
                    ? 'Horizon fini'
                    : m.isOutlier
                    ? 'À l’écart'
                    : m.runStatus === 'ENSEMBLE_TREND'
                    ? 'Ensemble'
                    : 'Actif';
                  const statusCls = m.isExcludedOutsideAsia || !m.isAvailable
                    ? isLightMode ? 'bg-slate-100 text-slate-500' : 'bg-slate-800 text-slate-400'
                    : m.isOutlier
                    ? isLightMode ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : m.runStatus === 'ENSEMBLE_TREND'
                    ? isLightMode ? 'bg-indigo-50 text-indigo-700' : 'bg-indigo-500/15 text-indigo-300'
                    : isLightMode ? 'bg-emerald-50 text-emerald-700' : 'bg-emerald-500/15 text-emerald-300';

                  return (
                    <tr key={m.modelId} className={`border-b last:border-b-0 ${borderCls}`}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold flex items-center gap-1.5">
                          <span>{m.flag}</span>
                          <span>{m.name}</span>
                        </div>
                        <div className={`text-[10.5px] ${mutedCls}`}>{m.countryOrOrg} · {m.resolutionKm}</div>
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">
                        {m.isAvailable && typeof m.effectiveWeightPct === 'number' ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold w-10">{m.effectiveWeightPct.toFixed(1).replace('.', ',')}%</span>
                            <div className={`h-1.5 w-14 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                              <div
                                className={`h-full rounded-full ${m.runStatus === 'ENSEMBLE_TREND' ? 'bg-indigo-500' : 'bg-sky-500'}`}
                                style={{ width: `${Math.min(100, m.effectiveWeightPct * 4)}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className={mutedCls}>—</span>
                        )}
                      </td>
                      <td className={`py-2.5 px-2 max-w-[210px] ${mutedCls}`}>
                        {m.exclusionReason || m.weightReason || (m.isAvailable ? 'Modèle météo' : 'Hors portée à cette date')}
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold tabular-nums whitespace-nowrap">
                        {m.isAvailable && m.tempMax !== null ? `${formatTemp(m.tempMax)} / ${formatTemp(m.tempMin)}` : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                        {m.isAvailable && m.precipitationMm !== null ? `${m.precipitationMm.toFixed(1).replace('.', ',')} mm` : '—'}
                      </td>
                      <td className={`py-2.5 px-2 text-right tabular-nums whitespace-nowrap ${m.isOutlier ? 'text-amber-500 font-bold' : mutedCls}`}>
                        {m.isAvailable && typeof dev === 'number' ? `${dev > 0 ? '+' : ''}${dev.toFixed(1).replace('.', ',')}°` : '—'}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        <span className={`inline-block rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${statusCls}`}>
                          {statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CollapsibleMountainSection>

        {/* A2. Matrice d'ensemble & dispersion (P10/P50/P90, σ, stabilité run-à-run) */}
        <CollapsibleMountainSection
          id="ensemble"
          title="Écarts entre les scénarios (J+0 à J+14)"
          subtitle="Dispersion entre modèles, fourchettes P10/P50/P90 pour la pluie et les températures, et stabilité d’un run à l’autre"
          summary="15 échéances"
          icon={<SlidersHorizontal className="h-4 w-4" />}
          expanded={Boolean(expandedSections.ensemble)}
          onToggle={toggleSection}
          isLightMode={isLightMode}
          bodyClassName="p-4 sm:p-5"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[760px]">
              <thead>
                <tr className={`border-b text-left ${borderCls} ${mutedCls}`}>
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 px-2 font-semibold text-right">Tx P10–P90</th>
                  <th className="py-2 px-2 font-semibold text-right">σ Tx / σ Tn</th>
                  <th className="py-2 px-2 font-semibold text-right">Pluie P10 / P50 / P90</th>
                  <th className="py-2 px-2 font-semibold text-right">Mod. humides</th>
                  <th className="py-2 px-2 font-semibold text-right">Mix dét./ens.</th>
                  <th className="py-2 pl-2 font-semibold text-right">Dérive run</th>
                </tr>
              </thead>
              <tbody>
                {days.map(d => {
                  const mc = d.multiModelConsensus;
                  const swing = mc?.runToRunSwingC;
                  const swingCls =
                    typeof swing === 'number' && swing >= 2.5
                      ? 'text-orange-500 font-bold'
                      : typeof swing === 'number' && swing >= 1.2
                      ? 'text-amber-500 font-semibold'
                      : mutedCls;
                  return (
                    <tr
                      key={`ens-${d.date}`}
                      onClick={() => focusAndOpenDay(d.dayIndex, true)}
                      className={`border-b last:border-b-0 cursor-pointer transition ${borderCls} ${hoverCls}`}
                    >
                      <td className="py-2 pr-3 font-medium whitespace-nowrap">{d.dayLabel}</td>
                      <td className="py-2 px-2 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatTemp(mc?.ensembleP10Max ?? d.probableTxRange.min)} → {formatTemp(mc?.ensembleP90Max ?? d.probableTxRange.max)}
                      </td>
                      <td className={`py-2 px-2 text-right tabular-nums whitespace-nowrap ${mutedCls}`}>
                        {typeof mc?.weightedStdTMax === 'number' ? `${mc.weightedStdTMax.toFixed(1).replace('.', ',')}°` : '—'} /{' '}
                        {typeof mc?.weightedStdTMin === 'number' ? `${mc.weightedStdTMin.toFixed(1).replace('.', ',')}°` : '—'}
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums whitespace-nowrap">
                        {(mc?.rainP10Mm ?? 0).toFixed(1).replace('.', ',')} /{' '}
                        <strong>{(mc?.rainP50Mm ?? d.dominantScenario.precipitationMm ?? 0).toFixed(1).replace('.', ',')}</strong> /{' '}
                        {(mc?.rainP90Mm ?? d.dominantScenario.precipitationMm ?? 0).toFixed(1).replace('.', ',')} mm
                      </td>
                      <td className={`py-2 px-2 text-right tabular-nums whitespace-nowrap ${mutedCls}`}>
                        {mc?.modelsWithRainTotal ? `${mc.modelsWetCount ?? 0}/${mc.modelsWithRainTotal}` : `${d.dominantScenario.precipitationProbPct ?? 0}%`}
                      </td>
                      <td className={`py-2 px-2 text-right tabular-nums whitespace-nowrap ${mutedCls}`}>
                        {typeof mc?.detBlendWeightPct === 'number' && typeof mc?.ensBlendWeightPct === 'number'
                          ? `${Math.round(mc.detBlendWeightPct)}/${Math.round(mc.ensBlendWeightPct)}`
                          : '—'}
                      </td>
                      <td className={`py-2 pl-2 text-right tabular-nums whitespace-nowrap ${swingCls}`}>
                        {typeof swing === 'number' ? `${swing.toFixed(1).replace('.', ',')}°C` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CollapsibleMountainSection>

        {/* A3. Accord synoptique inter-familles */}
        <CollapsibleMountainSection
          id="synoptic"
          title="Tendances générales & accord entre centres météo"
          subtitle="Comparaison directe entre ECMWF, GFS, ICON, Météo-France et GEM, et repérage des changements de temps"
          summary="4 phases météo"
          icon={<Compass className="h-4 w-4" />}
          expanded={Boolean(expandedSections.synoptic)}
          onToggle={toggleSection}
          isLightMode={isLightMode}
          bodyClassName="p-4 sm:p-5 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {collection.milestones.map(ms => {
              const conf = getPlainConfidenceMeta(ms.confidenceIndexPct, isLightMode);
              return (
                <div key={`syn-${ms.milestoneId}`} className={`rounded-lg border p-3.5 space-y-2 ${subCardCls}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold">{ms.dominantRegimeName || ms.title}</div>
                      <div className={`text-[11px] ${mutedCls}`}>{ms.daysRangeLabel}</div>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${conf.badgeCls}`}>
                      {conf.icon}
                      {ms.confidenceIndexPct}%
                    </span>
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedCls}`}>{ms.synopticConsensusOverview}</p>
                  {ms.keyDivergencePoints.length > 0 && (
                    <ul className={`text-[11px] space-y-1 list-disc pl-4 ${mutedCls}`}>
                      {ms.keyDivergencePoints.slice(0, 3).map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </CollapsibleMountainSection>

        {/* B. Risques pratiques */}
        <CollapsibleMountainSection
          id="risks"
          title="Risques pratiques à surveiller (14 jours)"
          subtitle="Gel, verglas, pluie soutenue, rafales ou neige — seuils adaptés à votre altitude"
          summary={riskDaysList.length > 0 ? `${riskDaysList.length} jour(s) à noter` : 'Aucun risque notable'}
          icon={<AlertTriangle className="h-4 w-4" />}
          expanded={expandedSections.risks}
          onToggle={toggleSection}
          isLightMode={isLightMode}
          bodyClassName="p-4 sm:p-5"
        >
          {riskDaysList.length === 0 ? (
            <p className={`text-sm flex items-center gap-2 ${mutedCls}`}>
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span>Aucun signal marquant de gel sévère, verglas, forte pluie, rafales ou neige sur les 14 prochains jours pour {station.name}.</span>
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {riskDaysList.map(({ day, risks }) => (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => focusAndOpenDay(day.dayIndex, true)}
                  className={`text-left rounded-lg border p-3 transition cursor-pointer ${subCardCls} ${hoverCls}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <RichWeatherIcon condition={getDayVisual(day).condition} size={20} />
                      {day.dayLabel}
                    </span>
                    <span className={`text-[10.5px] ${mutedCls}`}>{day.modelConsensusScorePct}%</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {risks.summary.map(tag => (
                      <span
                        key={tag}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          isLightMode ? 'bg-amber-50 border-amber-200 text-amber-800' : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                        }`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
        </CollapsibleMountainSection>

        {/* C. Grandes périodes */}
        <CollapsibleMountainSection
          id="periods"
          title="Résumé par grandes périodes"
          subtitle="Prochains 3 jours, fin de semaine et deuxième semaine"
          summary="4 phases"
          icon={<CalendarRange className="h-4 w-4" />}
          expanded={expandedSections.periods}
          onToggle={toggleSection}
          isLightMode={isLightMode}
          bodyClassName="p-4 sm:p-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {collection.milestones.map(ms => {
              const conf = getPlainConfidenceMeta(ms.confidenceIndexPct, isLightMode);
              return (
                <div key={ms.milestoneId} className={`rounded-lg border p-3.5 space-y-2 ${subCardCls}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold">{ms.title.split('(')[0].trim()}</h4>
                      <p className={`text-[11px] ${mutedCls}`}>{ms.daysRangeLabel}</p>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${conf.badgeCls}`}>
                      {conf.icon}
                      {conf.label} · {ms.confidenceIndexPct}%
                    </span>
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedCls}`}>{ms.synopticConsensusOverview}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                    <span className="inline-flex items-center gap-1"><Thermometer className="h-3 w-3 text-rose-500" /><strong>Températures :</strong> <span className={mutedCls}>{ms.temperatureTrendOverview}</span></span>
                    <span className="inline-flex items-center gap-1"><Droplets className="h-3 w-3 text-blue-500" /><strong>Pluie :</strong> <span className={mutedCls}>{ms.precipitationOverview}</span></span>
                  </div>
                </div>
              );
            })}
          </div>
        </CollapsibleMountainSection>

        {/* D. Comparaison aux moyennes de saison */}
        <CollapsibleMountainSection
          id="normals"
          title="Comparaison aux moyennes de saison (1991–2020)"
          subtitle="Repères climatiques réels pour savoir si la période est douce, normale ou fraîche"
          summary={brief.normalNote}
          icon={<BarChart3 className="h-4 w-4" />}
          expanded={expandedSections.normals}
          onToggle={toggleSection}
          isLightMode={isLightMode}
          bodyClassName="p-4 sm:p-5"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[520px]">
              <thead>
                <tr className={`border-b text-left ${borderCls} ${mutedCls}`}>
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 px-2 font-semibold text-right">Prévu (Max / Min)</th>
                  <th className="py-2 px-2 font-semibold text-right">Moyenne 1991–2020</th>
                  <th className="py-2 pl-2 font-semibold text-right">Écart</th>
                </tr>
              </thead>
              <tbody>
                {days.map(d => {
                  const delta = d.previousYearComparison.deltaTMeanVsNormal;
                  const deltaCls =
                    delta >= 2 ? 'text-orange-500 font-bold' : delta <= -2 ? 'text-sky-500 font-bold' : mutedCls;
                  return (
                    <tr
                      key={`norm-${d.date}`}
                      onClick={() => focusAndOpenDay(d.dayIndex, true)}
                      className={`border-b last:border-b-0 cursor-pointer transition ${borderCls} ${hoverCls}`}
                    >
                      <td className="py-2 pr-3 font-medium flex items-center gap-1.5">
                        <RichWeatherIcon condition={getDayVisual(d).condition} size={20} />
                        <span>{d.dayLabel}</span>
                      </td>
                      <td className="py-2 px-2 text-right font-semibold tabular-nums">
                        {formatTemp(d.dominantScenario.tempMax)} / {formatTemp(d.dominantScenario.tempMin)}
                      </td>
                      <td className={`py-2 px-2 text-right tabular-nums ${mutedCls}`}>
                        {formatTemp(d.previousYearComparison.normalTMax)} / {formatTemp(d.previousYearComparison.normalTMin)}
                      </td>
                      <td className={`py-2 pl-2 text-right tabular-nums ${deltaCls}`}>
                        {delta > 0 ? '+' : ''}{delta.toFixed(1).replace('.', ',')}°C
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CollapsibleMountainSection>
      </div>
    </div>
  );
};
