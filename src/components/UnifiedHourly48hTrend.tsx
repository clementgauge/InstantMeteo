import React, { useState, useRef } from 'react';
import { 
  Clock, 
  ChevronLeft, 
  ChevronRight, 
  CloudRain, 
  Wind, 
  Droplets, 
  Sun, 
  Moon, 
  Activity, 
  Thermometer, 
  Sparkles,
  TrendingUp,
  LineChart as ChartIcon,
  LayoutGrid,
  ShieldCheck
} from 'lucide-react';
import { HourlyForecast, CurrentWeather, LocationPoint } from '../types/weather';
import { getRichWeatherInfo } from '../utils/weatherIcons';
import { DynamicSkyHeroArt } from './DynamicSkyHeroArt';
import {
  classifyPrecipitationPhase,
  PRECIP_PHASE_LEGEND,
} from '../utils/precipitationPhase';

interface UnifiedHourly48hTrendProps {
  station: LocationPoint;
  currentWeather: CurrentWeather;
  hourly: HourlyForecast[];
  tempUnit: 'C' | 'F';
  onNavigateTab?: (tabId: string) => void;
}

export const UnifiedHourly48hTrend: React.FC<UnifiedHourly48hTrendProps> = ({
  station,
  currentWeather,
  hourly,
  tempUnit,
  onNavigateTab
}) => {
  const [activeFilter, setActiveFilter] = useState<'all48h' | 'day1' | 'day2' | 'curve' | 'trend'>('all48h');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const formatTemp = (celsius: number) => {
    if (tempUnit === 'F') {
      return `${Math.round(celsius * 9/5 + 32)}°`;
    }
    const sign = celsius > 0 ? '+' : '';
    return `${sign}${Math.round(celsius * 10) / 10}°`;
  };

  const formatTempSimple = (celsius: number) => {
    if (tempUnit === 'F') {
      return `${Math.round(celsius * 9/5 + 32)}°`;
    }
    return `${Math.round(celsius)}°`;
  };

  // Get full 48 hours (or all available if < 48)
  const all48Slots = hourly.slice(0, 48);
  const today24Slots = all48Slots.slice(0, 24);
  const todayMin = today24Slots.length > 0 ? Math.min(...today24Slots.map(s => s.temperature), currentWeather.temperature) : currentWeather.temperature;
  const todayMax = today24Slots.length > 0 ? Math.max(...today24Slots.map(s => s.temperature), currentWeather.temperature) : currentWeather.temperature;
  const reliable24Slots = today24Slots.filter(s => typeof s.consensusConfidencePct === 'number');
  const avg24Confidence = reliable24Slots.length > 0
    ? Math.round(reliable24Slots.reduce((acc, s) => acc + (s.consensusConfidencePct ?? 0), 0) / reliable24Slots.length)
    : null;
  const max24Models = today24Slots.reduce((m, s) => Math.max(m, s.modelCount ?? 0), 0);
  const avg24Spread = reliable24Slots.length > 0
    ? Number((reliable24Slots.reduce((acc, s) => acc + (s.modelSpreadC ?? 0), 0) / reliable24Slots.length).toFixed(1))
    : null;

  // Filter slots based on activeFilter
  const displayedSlots = activeFilter === 'day1' 
    ? all48Slots.slice(0, 24)
    : activeFilter === 'day2'
    ? all48Slots.slice(24, 48)
    : all48Slots;

  const scroll = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      const scrollAmount = direction === 'left' ? -380 : 380;
      scrollContainerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Peak temperature and precipitation over the 48 hours for graph scaling
  const maxTemp = Math.max(...all48Slots.map(s => s.temperature), currentWeather.temperature);
  const minTemp = Math.min(...all48Slots.map(s => s.temperature), currentWeather.temperature);
  const tempRange = Math.max(1, maxTemp - minTemp);
  const maxRain = Math.max(1, ...all48Slots.map(s => s.rainMm || 0));

  // Real dynamic trend series for the next 24h (temp vs feelsLike)
  const trendSlots = today24Slots.length >= 2 ? today24Slots : all48Slots;
  const trendTemps = trendSlots.map(s => s.temperature);
  const trendFeels = trendSlots.map(s => s.feelsLike ?? s.temperature);
  const trendMin = trendSlots.length > 0 ? Math.min(...trendTemps, ...trendFeels, currentWeather.temperature, currentWeather.feelsLike) : currentWeather.temperature - 2;
  const trendMax = trendSlots.length > 0 ? Math.max(...trendTemps, ...trendFeels, currentWeather.temperature, currentWeather.feelsLike) : currentWeather.temperature + 2;
  const trendRange = Math.max(1, trendMax - trendMin);
  const buildTrendPath = (values: number[]) => {
    if (values.length === 0) return '';
    const denom = Math.max(1, values.length - 1);
    return values
      .map((val, idx) => {
        const x = (idx / denom) * 200;
        const y = 78 - ((val - trendMin) / trendRange) * 66;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };
  const trendTempPath = buildTrendPath(trendTemps);
  const trendFeelsPath = buildTrendPath(trendFeels);
  const trendFirstYTemp = trendTemps.length > 0 ? 78 - ((trendTemps[0] - trendMin) / trendRange) * 66 : 45;
  const trendFirstYFeels = trendFeels.length > 0 ? 78 - ((trendFeels[0] - trendMin) / trendRange) * 66 : 50;
  const trendAxisLabels = trendSlots.filter((_, idx) => idx % 4 === 0 || idx === trendSlots.length - 1);

  return (
    <div id="unified-48h-hourly-trend" className="rounded-[24px] border border-slate-800/90 bg-[#0c1424]/95 p-4 sm:p-5 shadow-xl space-y-4">
      {/* Header with Title and Mode Toggles */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/30 text-sky-400 flex items-center justify-center shadow-inner shrink-0">
            <Clock className="w-4 h-4 text-sky-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-white tracking-wide">
                Prévisions Heure par Heure
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-blue-600/20 text-sky-300 border border-blue-400/30 text-[10px] font-black uppercase tracking-wider">
                48 Heures en Continu
              </span>
              {avg24Confidence !== null && (
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold tabular-nums ${
                  avg24Confidence >= 82
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                    : avg24Confidence >= 68
                    ? 'bg-sky-500/15 border-sky-400/35 text-sky-300'
                    : 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                }`}>
                  <ShieldCheck className="w-3 h-3" />
                  Fiabilité 24h : {avg24Confidence}%
                  {max24Models > 0 ? ` · ${max24Models} modèles` : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 font-medium">
              Évolution continue sur 2 jours complets • {station.name}
              {avg24Spread !== null ? ` • Écart moyen inter-modèles ±${(avg24Spread / 2).toFixed(1).replace('.', ',')}°C` : ''}
            </p>
          </div>
        </div>

        {/* View Switcher Controls */}
        <div className="flex items-center gap-1.5 self-start sm:self-auto flex-wrap">
          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-bold shadow-inner flex-wrap">
            <button
              onClick={() => setActiveFilter('all48h')}
              className={`px-3 py-1 rounded-lg transition ${
                activeFilter === 'all48h'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Tout (48h)
            </button>
            <button
              onClick={() => setActiveFilter('day1')}
              className={`px-3 py-1 rounded-lg transition ${
                activeFilter === 'day1'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              24h (J1)
            </button>
            <button
              onClick={() => setActiveFilter('day2')}
              className={`px-3 py-1 rounded-lg transition ${
                activeFilter === 'day2'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              +24h (J2)
            </button>
            <button
              onClick={() => setActiveFilter('curve')}
              className={`flex items-center gap-1 px-3 py-1 rounded-lg transition ${
                activeFilter === 'curve'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ChartIcon className="w-3 h-3" />
              <span>Courbe</span>
            </button>
            <button
              onClick={() => setActiveFilter('trend')}
              className={`flex items-center gap-1 px-3 py-1 rounded-lg transition ${
                activeFilter === 'trend'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <TrendingUp className="w-3 h-3" />
              <span>Tendance de la journée</span>
            </button>
          </div>

          {/* Desktop Left / Right Scroll Arrows */}
          <div className="hidden sm:flex items-center gap-1">
            <button
              onClick={() => scroll('left')}
              className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition active:scale-95"
              title="Défiler vers la gauche"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => scroll('right')}
              className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition active:scale-95"
              title="Défiler vers la droite"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main 48H Timeline Content */}
      {activeFilter === 'trend' ? (
        /* Tendance de la journée (Température vs Ressenti) */
        <div className="rounded-2xl border border-slate-800/90 bg-slate-950/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-blue-500/20 text-sky-400">
                <TrendingUp className="h-4 w-4" />
              </div>
              <h4 className="text-sm font-black text-white tracking-wide">
                Tendance de la journée
              </h4>
            </div>
            <div className="flex items-center gap-4 text-[10px] text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <span>Température (°{tempUnit})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                <span>Ressenti (°{tempUnit})</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-4 items-center">
            <div className="col-span-12 sm:col-span-8 relative h-36 flex flex-col justify-between">
              <div className="absolute left-0 top-0 bottom-6 flex flex-col justify-between text-[9px] text-slate-500 font-mono tabular-nums">
                <span>{formatTempSimple(trendMax)}</span>
                <span>{formatTempSimple((trendMax + trendMin) / 2)}</span>
                <span>{formatTempSimple(trendMin)}</span>
              </div>

              <div className="ml-8 mr-1 h-28 relative">
                {trendSlots.length >= 2 ? (
                  <svg viewBox="0 0 200 90" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                    <line x1="0" y1="12" x2="200" y2="12" stroke="#1e293b" strokeDasharray="3 3" />
                    <line x1="0" y1="45" x2="200" y2="45" stroke="#1e293b" strokeDasharray="3 3" />
                    <line x1="0" y1="78" x2="200" y2="78" stroke="#1e293b" strokeDasharray="3 3" />
                    <line x1="0" y1="4" x2="0" y2="85" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="2 2" />
                    <path d={trendTempPath} fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    <path d={trendFeelsPath} fill="none" stroke="#0284c7" strokeWidth="2" strokeDasharray="4 2" strokeLinecap="round" strokeLinejoin="round" />
                    <circle cx="0" cy={trendFirstYTemp} r="3.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
                    <circle cx="0" cy={trendFirstYFeels} r="3" fill="#0284c7" stroke="#ffffff" strokeWidth="1" />
                  </svg>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Données horaires insuffisantes
                  </div>
                )}

                <div className="absolute -top-2 left-0 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold shadow">
                  Départ
                </div>
              </div>

              <div className="ml-8 flex items-center justify-between text-[9px] text-slate-400 font-mono tabular-nums">
                {trendAxisLabels.map((slot, i) => (
                  <span key={`axis-${i}`}>{slot.hourLabel}</span>
                ))}
              </div>
            </div>

            <div className="col-span-12 sm:col-span-4 grid grid-cols-2 sm:grid-cols-1 gap-2 border-t sm:border-t-0 sm:border-l border-slate-800/80 pt-3 sm:pt-0 sm:pl-4">
              <div>
                <div className="text-[10px] text-slate-400">Temp. actuelle</div>
                <div className="text-sm font-black text-white">{formatTemp(currentWeather.temperature)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Ressenti</div>
                <div className="text-sm font-black text-sky-400">{formatTemp(currentWeather.feelsLike)}</div>
              </div>
              <div className="flex items-center gap-4 col-span-2 sm:col-span-1">
                <div>
                  <div className="text-[10px] text-slate-400">Min</div>
                  <div className="text-xs font-black text-blue-400">{formatTemp(todayMin)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Max</div>
                  <div className="text-xs font-black text-amber-400">{formatTemp(todayMax)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : activeFilter === 'curve' ? (
        /* High-Definition 48h SVG Temperature & Precipitation Curve + Tendance de la journée */
        <div className="space-y-3 pt-2">
          <div className="relative h-44 w-full bg-slate-950/90 rounded-2xl border border-slate-800 p-3 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400 mb-1 px-1">
              <span className="flex items-center gap-1 text-amber-300 font-bold">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block rounded" /> Température (°C)
              </span>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {PRECIP_PHASE_LEGEND.map((item) => (
                  <span key={item.id} className="inline-flex items-center gap-1 text-[10px] text-slate-300">
                    <span
                      className="w-2 h-2 rounded-sm inline-block"
                      style={{ backgroundColor: item.colorDark, border: `1px solid ${item.strokeDark}` }}
                    />
                    {item.label}
                  </span>
                ))}
              </div>
            </div>

            {/* SVG Interactive Curve */}
            <svg viewBox="0 0 960 120" className="w-full h-28 overflow-visible" preserveAspectRatio="none">
              <defs>
                <linearGradient id="tempGradient48" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Phase-colored Precipitation Bars at bottom */}
              {all48Slots.map((slot, idx) => {
                const denom = Math.max(1, all48Slots.length - 1);
                const x = (idx / denom) * 940 + 10;
                const phase = classifyPrecipitationPhase({
                  rainMm: slot.rainMm,
                  snowfallCm: slot.snowfallCm,
                  temperature: slot.temperature,
                  dewPoint: slot.dewPoint,
                  wetBulbTemperature: slot.wetBulbTemperature,
                  humidity: slot.humidity,
                  weatherCode: slot.weatherCode,
                  stationAltitude: station.altitude ?? 100,
                  isotherm0Meters: slot.isotherm0Meters,
                  snowRainLimitMeters: slot.snowRainLimitMeters,
                  capeJkg: slot.convectiveCape ?? slot.capeJkg,
                  liftedIndex: slot.liftedIndex,
                  isWarmLayerAloft:
                    typeof slot.isotherm0Meters === 'number' &&
                    slot.isotherm0Meters > (station.altitude ?? 100) + 450 &&
                    slot.temperature <= 0.2 &&
                    (slot.snowfallCm ?? 0) <= 0.02 &&
                    (slot.rainMm ?? 0) >= 0.05,
                  isDark: true,
                });
                const isDrizzleRisk = slot.rainMm < 0.02 && (slot.snowfallCm ?? 0) < 0.05 && slot.precipitationProbability >= 25;
                const visualAmount = Math.max(slot.rainMm || 0, phase.estimatedSnowCm * 0.85);
                const rawRainH = (visualAmount / maxRain) * 42;
                const rainH = visualAmount >= 0.02
                  ? Math.max(5, Math.min(42, rawRainH))
                  : isDrizzleRisk
                    ? Math.max(3, Math.min(10, (slot.precipitationProbability / 100) * 12))
                    : 0;
                if (rainH <= 0) return null;
                return (
                  <rect
                    key={`rain-${idx}`}
                    x={x - 6}
                    y={110 - rainH}
                    width={12}
                    height={rainH}
                    fill={isDrizzleRisk ? '#7dd3fc' : phase.barColorDark}
                    stroke={isDrizzleRisk ? 'none' : phase.barStrokeDark}
                    strokeWidth={isDrizzleRisk ? 0 : 0.8}
                    opacity={isDrizzleRisk ? '0.45' : '0.88'}
                    rx="2"
                  >
                    <title>{`${slot.hourLabel} · ${phase.label} · ${slot.rainMm} mm${phase.estimatedSnowCm >= 0.05 ? ` (~${phase.estimatedSnowCm} cm neige)` : ''}`}</title>
                  </rect>
                );
              })}

              {/* Temperature Area & Line */}
              {(() => {
                const points = all48Slots.map((slot, idx) => {
                  const x = (idx / 47) * 940 + 10;
                  const y = 95 - ((slot.temperature - minTemp) / tempRange) * 80;
                  return `${x},${y}`;
                });
                const dPath = `M ${points.join(' L ')}`;
                const areaPath = `M ${points[0]} L ${points.join(' L ')} L 950,115 L 10,115 Z`;
                return (
                  <>
                    <path d={areaPath} fill="url(#tempGradient48)" />
                    <path d={dPath} fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    {all48Slots.filter((_, idx) => idx % 4 === 0).map((slot, i) => {
                      const idx = i * 4;
                      const x = (idx / 47) * 940 + 10;
                      const y = 95 - ((slot.temperature - minTemp) / tempRange) * 80;
                      return (
                        <g key={`pt-${idx}`}>
                          <circle cx={x} cy={y} r="3.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
                          <text x={x} y={y - 8} textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                            {formatTempSimple(slot.temperature)}
                          </text>
                        </g>
                      );
                    })}
                  </>
                );
              })()}
            </svg>

            {/* Time labels below graph */}
            <div className="flex justify-between text-[9px] text-slate-400 font-bold px-1 pt-1 border-t border-slate-800">
              {all48Slots.filter((_, idx) => idx % 6 === 0).map((slot, idx) => (
                <span key={idx}>
                  {slot.dayLabel === "Aujourd'hui" ? '' : `${slot.dayLabel} `}{slot.hourLabel}
                </span>
              ))}
            </div>
          </div>

          {/* Tendance de la journée placée directement après la courbe */}
          <div className="rounded-2xl border border-slate-800/90 bg-slate-950/80 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-blue-500/20 text-sky-400">
                  <TrendingUp className="h-3.5 w-3.5" />
                </div>
                <h4 className="text-xs font-black text-white tracking-wide">
                  Tendance de la journée
                </h4>
              </div>
              <div className="flex items-center gap-3 text-[10px] text-slate-400">
                <div className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  <span>Température</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-sky-500" />
                  <span>Ressenti</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-3 items-center">
              <div className="col-span-8 relative h-28 flex flex-col justify-between">
                <div className="ml-1 mr-1 h-20 relative">
                  {trendSlots.length >= 2 ? (
                    <svg viewBox="0 0 200 90" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                      <line x1="0" y1="12" x2="200" y2="12" stroke="#1e293b" strokeDasharray="3 3" />
                      <line x1="0" y1="45" x2="200" y2="45" stroke="#1e293b" strokeDasharray="3 3" />
                      <line x1="0" y1="78" x2="200" y2="78" stroke="#1e293b" strokeDasharray="3 3" />
                      <path d={trendTempPath} fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      <path d={trendFeelsPath} fill="none" stroke="#0284c7" strokeWidth="2" strokeDasharray="4 2" strokeLinecap="round" strokeLinejoin="round" />
                      <circle cx="0" cy={trendFirstYTemp} r="3.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
                      <circle cx="0" cy={trendFirstYFeels} r="3" fill="#0284c7" stroke="#ffffff" strokeWidth="1" />
                    </svg>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500">
                      Données insuffisantes
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between text-[9px] text-slate-400 font-mono tabular-nums px-1">
                  {trendAxisLabels.map((slot, i) => (
                    <span key={`curve-axis-${i}`}>{slot.hourLabel}</span>
                  ))}
                </div>
              </div>
              <div className="col-span-4 space-y-1.5 border-l border-slate-800/80 pl-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-[10px] text-slate-400">Actuel</span>
                  <span className="font-black text-white">{formatTemp(currentWeather.temperature)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[10px] text-slate-400">Ressenti</span>
                  <span className="font-black text-sky-400">{formatTemp(currentWeather.feelsLike)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[10px] text-slate-400">Min / Max</span>
                  <span className="font-black text-amber-300">{formatTemp(todayMin)} / {formatTemp(todayMax)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Unified 48-Hour Horizontal Scrollable Feed */
        <div className="relative">
          <div
            ref={scrollContainerRef}
            className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-2 pt-1 px-1 scroll-smooth"
            tabIndex={0}
            role="region"
            aria-label="Défilement des prévisions heure par heure sur 48 heures"
          >
            {/* Slot 0: Maintenant */}
            {activeFilter !== 'day2' && (
              <div className="flex flex-col items-center justify-between min-w-[85px] sm:min-w-[95px] p-3 rounded-2xl bg-gradient-to-b from-blue-600 via-blue-700 to-blue-900 border-2 border-blue-400 shadow-xl shadow-blue-600/30 text-white shrink-0">
                <div className="flex flex-col items-center">
                  <span className="text-[10px] font-black uppercase tracking-wider text-blue-100">
                    Maintenant
                  </span>
                  <span className="text-[9px] text-blue-200">En direct</span>
                </div>

                <div className="my-1.5 flex flex-col items-center">
                  <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center shadow-inner">
                    <DynamicSkyHeroArt
                      weatherCode={currentWeather.weatherCode}
                      isDay={currentWeather.isDay ?? true}
                      size="xs"
                    />
                  </div>
                  <span className="text-sm sm:text-base font-black tracking-tight text-white mt-1 tabular-nums">
                    {formatTemp(currentWeather.temperature)}
                  </span>
                </div>

                <div className="flex flex-col items-center text-[10px] text-blue-200 font-medium">
                  <span className="text-center font-bold truncate max-w-[80px]">
                    {getRichWeatherInfo(currentWeather.weatherCode).shortLabel}
                  </span>
                  <span className="text-[9px] opacity-80">Vent {Math.round(currentWeather.windSpeed)} km/h</span>
                </div>
              </div>
            )}

            {/* 48 Hours Cards */}
            {displayedSlots.map((slot, idx) => {
              const hourNum = slot.hourNumber !== undefined 
                ? slot.hourNumber 
                : parseInt(slot.hourLabel.replace('h', '')) || 0;
              const isNight = hourNum >= 22 || hourNum <= 5;
              const richInfo = getRichWeatherInfo(slot.weatherCode, !isNight, slot.rainMm, slot.windGust);
              const isRain =
                slot.rainMm >= 0.02 ||
                (slot.snowfallCm ?? 0) >= 0.05 ||
                slot.precipitationProbability >= 20 ||
                [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 68, 69, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99].includes(slot.weatherCode);
              const slotPhase = classifyPrecipitationPhase({
                rainMm: slot.rainMm,
                snowfallCm: slot.snowfallCm,
                temperature: slot.temperature,
                dewPoint: slot.dewPoint,
                wetBulbTemperature: slot.wetBulbTemperature,
                humidity: slot.humidity,
                weatherCode: slot.weatherCode,
                stationAltitude: station.altitude ?? 100,
                isotherm0Meters: slot.isotherm0Meters,
                snowRainLimitMeters: slot.snowRainLimitMeters,
                capeJkg: slot.convectiveCape ?? slot.capeJkg,
                liftedIndex: slot.liftedIndex,
                isWarmLayerAloft:
                  typeof slot.isotherm0Meters === 'number' &&
                  slot.isotherm0Meters > (station.altitude ?? 100) + 450 &&
                  slot.temperature <= 0.2 &&
                  (slot.snowfallCm ?? 0) <= 0.02 &&
                  (slot.rainMm ?? 0) >= 0.05,
                isDark: true,
              });

              return (
                <div
                  key={`h-${idx}`}
                  onClick={() => setSelectedSlotIndex(idx === selectedSlotIndex ? null : idx)}
                  className={`flex flex-col items-center justify-between min-w-[85px] sm:min-w-[95px] p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer select-none shrink-0 ${
                    isNight 
                      ? 'bg-[#090e1a] border-slate-800/90 text-slate-200 hover:border-indigo-500/50 hover:bg-[#0c1424]' 
                      : 'bg-[#0c1424] border-slate-800 text-slate-100 hover:border-blue-500/50 hover:bg-[#0e182c]'
                  } ${selectedSlotIndex === idx ? 'ring-2 ring-blue-400 border-transparent shadow-lg shadow-blue-500/20' : ''}`}
                >
                  {/* Top: Day Label & Hour */}
                  <div className="flex flex-col items-center">
                    <span className="text-[9px] font-bold text-slate-400 truncate max-w-[80px]">
                      {slot.dayLabel || (idx < 24 ? "Aujourd'hui" : "Demain")}
                    </span>
                    <span className="text-xs font-black text-white tracking-wide">
                      {slot.hourLabel}
                    </span>
                  </div>

                  {/* Weather Symbol / Icon */}
                  <div className="my-1.5 flex flex-col items-center">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-inner ${
                      isNight ? 'bg-indigo-950/50 text-indigo-300' : 'bg-slate-900/80 text-amber-300'
                    }`}>
                      <DynamicSkyHeroArt
                        weatherCode={slot.weatherCode}
                        isDay={!isNight}
                        size="xs"
                      />
                    </div>
                    <span className="text-sm sm:text-base font-black tracking-tight text-white mt-1 tabular-nums">
                      {formatTempSimple(slot.temperature)}
                    </span>
                  </div>

                  {/* Bottom: Phase-colored Precipitation Badge & Short Label */}
                  <div className="flex flex-col items-center gap-0.5 w-full">
                    {slotPhase.id !== 'SEC' ? (
                      <div className={`flex flex-col items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold w-full text-center ${slotPhase.badgeDarkCls}`}>
                        <span className="truncate max-w-[82px]">
                          {slotPhase.estimatedSnowCm >= 0.05
                            ? `~${slotPhase.estimatedSnowCm.toFixed(1).replace('.', ',')} cm`
                            : slotPhase.shortLabel}
                        </span>
                        <span className="text-[9px] opacity-85 tabular-nums">{slot.precipitationProbability}%</span>
                      </div>
                    ) : isRain ? (
                      <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/30 text-sky-300 text-[10px] font-bold">
                        <Droplets className="w-2.5 h-2.5 shrink-0" />
                        <span>{slot.precipitationProbability}%</span>
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-400 truncate max-w-[80px] text-center font-medium">
                        {richInfo.shortLabel}
                      </span>
                    )}

                    {/* Wind Gust / Speed */}
                    <div className="flex items-center gap-0.5 text-[9px] text-slate-400">
                      <Wind className="w-2.5 h-2.5 shrink-0 text-slate-400" />
                      <span>{Math.round(slot.windSpeed)} km/h</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Slot Detailed Panel (if clicked) */}
      {selectedSlotIndex !== null && displayedSlots[selectedSlotIndex] && (
        <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-blue-500/40 text-xs text-slate-300 grid grid-cols-2 sm:grid-cols-4 gap-3 animate-in fade-in duration-150">
          <div>
            <span className="text-slate-400 block text-[10px]">Heure &amp; Ciel</span>
            <span className="font-bold text-white text-sm">
              {displayedSlots[selectedSlotIndex].dayLabel} à {displayedSlots[selectedSlotIndex].hourLabel}
            </span>
            <span className="text-sky-300 block text-[11px]">
              {displayedSlots[selectedSlotIndex].weatherDescription}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">Température &amp; Ressenti</span>
            <span className="font-bold text-white text-sm">
              {formatTemp(displayedSlots[selectedSlotIndex].temperature)}
            </span>
            <span className="text-slate-400 block text-[11px]">
              Ressenti {displayedSlots[selectedSlotIndex].feelsLike !== undefined ? formatTemp(displayedSlots[selectedSlotIndex].feelsLike) : '--'}
            </span>
          </div>
          <div>
            {(() => {
              const sel = displayedSlots[selectedSlotIndex];
              const selPhase = classifyPrecipitationPhase({
                rainMm: sel.rainMm,
                snowfallCm: sel.snowfallCm,
                temperature: sel.temperature,
                dewPoint: sel.dewPoint,
                wetBulbTemperature: sel.wetBulbTemperature,
                humidity: sel.humidity,
                weatherCode: sel.weatherCode,
                stationAltitude: station.altitude ?? 100,
                isotherm0Meters: sel.isotherm0Meters,
                snowRainLimitMeters: sel.snowRainLimitMeters,
                capeJkg: sel.convectiveCape ?? sel.capeJkg,
                liftedIndex: sel.liftedIndex,
                isWarmLayerAloft:
                  typeof sel.isotherm0Meters === 'number' &&
                  sel.isotherm0Meters > (station.altitude ?? 100) + 450 &&
                  sel.temperature <= 0.2 &&
                  (sel.snowfallCm ?? 0) <= 0.02 &&
                  (sel.rainMm ?? 0) >= 0.05,
                isDark: true,
              });
              return (
                <>
                  <span className="text-slate-400 block text-[10px]">Précipitations &amp; Type</span>
                  <span className={`font-bold text-sm ${selPhase.id !== 'SEC' ? selPhase.textDarkCls : 'text-sky-400'}`}>
                    {selPhase.estimatedSnowCm >= 0.05
                      ? `~${selPhase.estimatedSnowCm.toFixed(1).replace('.', ',')} cm neige`
                      : sel.rainMm > 0
                      ? `${sel.rainMm} mm`
                      : '0 mm (Sec)'}
                  </span>
                  <span className="text-slate-400 block text-[11px]">
                    {selPhase.id !== 'SEC' ? `${selPhase.label} · ` : ''}Proba : {sel.precipitationProbability}%
                    {selPhase.radarDbz > 0 ? ` · ~${selPhase.radarDbz} dBZ` : ''}
                  </span>
                </>
              );
            })()}
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">Vent &amp; Rafales</span>
            <span className="font-bold text-white text-sm">
              {Math.round(displayedSlots[selectedSlotIndex].windSpeed)} km/h
            </span>
            <span className="text-amber-300 block text-[11px]">
              Rafales {Math.round(displayedSlots[selectedSlotIndex].windGust || displayedSlots[selectedSlotIndex].windSpeed * 1.3)} km/h
            </span>
          </div>
          {typeof displayedSlots[selectedSlotIndex].consensusConfidencePct === 'number' && (
            <div className="col-span-2 sm:col-span-4 pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Consensus multi-modèles : {displayedSlots[selectedSlotIndex].consensusConfidencePct}%
                {displayedSlots[selectedSlotIndex].modelCount ? ` (${displayedSlots[selectedSlotIndex].modelCount} modèles pondérés)` : ''}
              </span>
              <span className="text-slate-400 tabular-nums">
                {typeof displayedSlots[selectedSlotIndex].modelSpreadC === 'number'
                  ? `Dispersion therm. : ${displayedSlots[selectedSlotIndex].modelSpreadC?.toFixed(1).replace('.', ',')}°C`
                  : ''}
                {typeof displayedSlots[selectedSlotIndex].modelsWithRainCount === 'number' && displayedSlots[selectedSlotIndex].modelsWithRainCount! > 0
                  ? ` · Pluie : ${displayedSlots[selectedSlotIndex].wetModelsCount ?? 0}/${displayedSlots[selectedSlotIndex].modelsWithRainCount} modèles humides`
                  : ''}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
