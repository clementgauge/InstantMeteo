import React, { useState, useMemo } from 'react';
import {
  CloudRain,
  CloudDrizzle,
  CloudLightning,
  CloudSnow,
  RefreshCw,
  TrendingUp,
  Snowflake,
  AlertTriangle,
  CircleDot,
} from 'lucide-react';
import { LocationPoint, CurrentWeather, DailyForecast, HourlyForecast } from '../types/weather';
import {
  classifyPrecipitationPhase,
  PRECIP_PHASE_LEGEND,
  PrecipPhaseId,
} from '../utils/precipitationPhase';

interface MeteoFrancePluieEtNormalesWidgetProps {
  station: LocationPoint;
  weather: CurrentWeather;
  hourly?: HourlyForecast[];
  daily?: DailyForecast[];
  tempUnit?: 'C' | 'F';
  onRefresh?: () => void;
}

export const MeteoFrancePluieEtNormalesWidget: React.FC<MeteoFrancePluieEtNormalesWidgetProps> = ({
  station,
  weather,
  hourly = [],
  daily,
  tempUnit = 'C',
  onRefresh
}) => {
  const [isUpdating, setIsUpdating] = useState(false);
  const [lastRefreshedTime, setLastRefreshedTime] = useState<Date>(new Date());

  // Handle refresh click
  const handleUpdate = () => {
    setIsUpdating(true);
    setLastRefreshedTime(new Date());
    if (onRefresh) {
      onRefresh();
    }
    setTimeout(() => {
      setIsUpdating(false);
    }, 600);
  };

  // -------------------------------------------------------------
  // 1. PLUIE DANS L'HEURE (BRANCHÉ SUR LES CRÉNEAUX RÉELS 5 MIN)
  // -------------------------------------------------------------
  const timeLabels = useMemo(() => {
    const slots = weather.nowcasting3h?.slots || [];
    const hourSlots = slots.filter((s) => s.minutes <= 55);
    if (hourSlots.length >= 2) {
      return {
        startTime: hourSlots[0].timeLabel.replace('h', ' : '),
        endTime: hourSlots[hourSlots.length - 1].timeLabel.replace('h', ' : '),
      };
    }
    const start = lastRefreshedTime;
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return {
      startTime: `${pad(start.getHours())} : ${pad(start.getMinutes())}`,
      endTime: `${pad(end.getHours())} : ${pad(end.getMinutes())}`,
    };
  }, [lastRefreshedTime, weather.nowcasting3h]);

  const rainSlots = useMemo(() => {
    const targetMinutes = [5, 10, 20, 30, 40, 50];
    const nowSlots = weather.nowcasting3h?.slots || [];

    return targetMinutes.map((targetMin, idx) => {
      const matched = nowSlots.reduce<(typeof nowSlots)[number] | null>((best, s) => {
        if (!best) return s;
        return Math.abs(s.minutes - targetMin) < Math.abs(best.minutes - targetMin) ? s : best;
      }, null);

      const rate = matched?.rainRateMmH ?? (idx === 0 ? (weather.precipitation || 0) : 0);
      const proba = matched?.probabilityPct ?? (hourly[0]?.precipitationProbability || 0);
      const snowCm = matched?.snowfallCm ?? 0;

      const phaseInfo = classifyPrecipitationPhase({
        rainMm: rate,
        snowfallCm: snowCm,
        temperature: matched?.temperature ?? weather.temperature,
        dewPoint: matched?.dewPoint ?? weather.dewPoint,
        wetBulbTemperature: matched?.wetBulbTemperature,
        humidity: weather.humidity,
        weatherCode: rate >= 0.02 ? (matched?.precipPhaseId === 'GRELE' ? 96 : matched?.precipPhaseId === 'ORAGE' ? 95 : matched?.precipPhaseId === 'VERGLAS' ? 66 : matched?.precipPhaseId === 'GRESIL' ? 77 : matched?.precipPhaseId === 'PLUIE_NEIGE' ? 68 : matched?.precipPhaseId === 'NEIGE' ? 71 : matched?.precipPhaseId === 'BRUINE' ? 51 : weather.weatherCode) : 3,
        stationAltitude: station.altitude ?? 100,
        isotherm0Meters: hourly[0]?.isotherm0Meters,
        snowRainLimitMeters: weather.nowcasting3h?.snowRainLimitMeters,
        capeJkg: hourly[0]?.convectiveCape ?? hourly[0]?.capeJkg,
        liftedIndex: hourly[0]?.liftedIndex,
        isDark: true,
      });

      const resolvedPhaseId: PrecipPhaseId =
        rate >= 0.02 || snowCm >= 0.05
          ? (matched?.precipPhaseId && matched.precipPhaseId !== 'SEC' ? matched.precipPhaseId : phaseInfo.id)
          : 'SEC';

      const displayColor =
        resolvedPhaseId === 'GRELE' ? '#f97316' :
        resolvedPhaseId === 'ORAGE' ? '#6366f1' :
        resolvedPhaseId === 'VERGLAS' ? '#f43f5e' :
        resolvedPhaseId === 'GRESIL' ? '#f59e0b' :
        resolvedPhaseId === 'PLUIE_NEIGE' ? '#8b5cf6' :
        resolvedPhaseId === 'NEIGE' ? '#22d3ee' :
        resolvedPhaseId === 'BRUINE' ? '#67e8f9' :
        resolvedPhaseId === 'PLUIE' ? (rate >= 3.5 ? '#2563eb' : '#0ea5e9') :
        '#64748b';

      const shortType =
        resolvedPhaseId === 'GRELE' ? 'Grêle' :
        resolvedPhaseId === 'ORAGE' ? 'Orage' :
        resolvedPhaseId === 'VERGLAS' ? 'Verglas' :
        resolvedPhaseId === 'GRESIL' ? 'Grésil' :
        resolvedPhaseId === 'PLUIE_NEIGE' ? 'Pluie-n.' :
        resolvedPhaseId === 'NEIGE' ? 'Neige' :
        resolvedPhaseId === 'BRUINE' ? 'Bruine' :
        resolvedPhaseId === 'PLUIE' ? (rate >= 3.5 ? 'Forte pl.' : 'Pluie') :
        'Sec';

      return {
        label: matched ? matched.timeLabel : `+${targetMin} min`,
        offsetLabel: `+${targetMin} min`,
        key: targetMin,
        rate,
        snowCm,
        proba,
        phaseId: resolvedPhaseId,
        phaseLabel: resolvedPhaseId === 'SEC' ? 'Sec' : (matched?.microphysicsPhase || phaseInfo.label),
        shortType,
        displayColor,
        badgeCls: phaseInfo.badgeDarkCls,
      };
    });
  }, [weather, hourly, station.altitude]);

  const maxHourRate = useMemo(() => Math.max(1.5, ...rainSlots.map((s) => s.rate)), [rainSlots]);
  const hasAnyPrecipitation = rainSlots.some((s) => s.phaseId !== 'SEC');
  const maxHourProba = Math.max(0, ...rainSlots.map((s) => s.proba));
  const rainSummaryText = useMemo(() => {
    if (hasAnyPrecipitation) {
      const firstWet = rainSlots.find((s) => s.phaseId !== 'SEC');
      if (!firstWet) return 'Précipitations prévues dans l’heure';
      const detail =
        firstWet.phaseId === 'NEIGE' && firstWet.snowCm >= 0.05
          ? `~${firstWet.snowCm.toFixed(1).replace('.', ',')} cm`
          : `${firstWet.rate.toFixed(1).replace('.', ',')} mm/h`;
      if (firstWet.key <= 10) {
        return `${firstWet.phaseLabel} en cours (${detail})`;
      }
      return `${firstWet.phaseLabel} vers ${firstWet.label} (${detail})`;
    }
    if (maxHourProba >= 35) {
      return `Globalement sec · Ondée possible (${maxHourProba} %)`;
    }
    return `Temps sec prévu (${maxHourProba} %)`;
  }, [hasAnyPrecipitation, rainSlots, maxHourProba]);

  // -------------------------------------------------------------
  // 2. COMPARAISON AUX NORMALES DE SAISON
  // -------------------------------------------------------------
  // Current month in French full lower case
  const currentMonthName = useMemo(() => {
    return new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(new Date());
  }, []);

  // Compute seasonal normals for the current station & month
  const climateComparison = useMemo(() => {
    const month = new Date().getMonth(); // 0..11
    // Approximate climatic standard normals for temperate France by month
    // Minima & Maxima standard averages (Jan..Dec)
    const franceNormalsMin = [2, 2, 4, 6, 10, 13, 15, 15, 12, 9, 5, 3];
    const franceNormalsMax = [7, 8, 12, 15, 19, 23, 26, 26, 21, 16, 11, 8];

    // Regional adjustments (South is warmer, mountains colder)
    const altitude = station.altitude || 0;
    const isSouth = station.latitude < 45.0;
    const altCorrection = Math.round(altitude / 200);

    const normalMin = franceNormalsMin[month] + (isSouth ? 2 : 0) - altCorrection;
    const normalMax = franceNormalsMax[month] + (isSouth ? 3 : 0) - altCorrection;

    // Today's exact harmonized min & max matching Hero & 7-day forecast (never mix tomorrow's hours)
    const todayHoursTemps = (daily?.[0]?.hourlyList && daily[0].hourlyList.length > 0)
      ? daily[0].hourlyList.map(h => h.temperature)
      : [];
    const actualMinC = Number(
      (
        daily?.[0]?.tempMin ??
        weather.tempMin ??
        (todayHoursTemps.length > 0 ? Math.min(...todayHoursTemps, weather.temperature) : weather.temperature - 3)
      ).toFixed(1)
    );
    const actualMaxC = Number(
      (
        daily?.[0]?.tempMax ??
        weather.tempMax ??
        (todayHoursTemps.length > 0 ? Math.max(...todayHoursTemps, weather.temperature) : weather.temperature + 3)
      ).toFixed(1)
    );

    const convertVal = (c: number) => tempUnit === 'F' ? Number((c * 9 / 5 + 32).toFixed(1)) : c;
    const actualMin = convertVal(actualMinC);
    const actualMax = convertVal(actualMaxC);

    const diffMin = Number((actualMinC - normalMin).toFixed(1));
    const diffMax = Number((actualMaxC - normalMax).toFixed(1));

    return {
      normalMin,
      normalMax,
      actualMin,
      actualMax,
      actualMinStr: `${actualMin > 0 ? '+' : ''}${actualMin}°`,
      actualMaxStr: `${actualMax > 0 ? '+' : ''}${actualMax}°`,
      diffMin,
      diffMax,
      diffMinStr: diffMin > 0 ? `+${diffMin}°` : diffMin === 0 ? `0°` : `${diffMin}°`,
      diffMaxStr: diffMax > 0 ? `+${diffMax}°` : diffMax === 0 ? `0°` : `${diffMax}°`
    };
  }, [station.latitude, station.altitude, weather.temperature, weather.tempMin, weather.tempMax, daily, tempUnit]);

  const cityName = station.name || 'Versailles';

  return (
    <div 
      id="meteo-france-pluie-et-normales-widget" 
      className="w-full grid grid-cols-1 md:grid-cols-2 gap-4 my-4 mb-8 pb-4 font-sans select-none"
    >
      {/* ========================================================= */}
      {/* CARD 1 : PLUIE DANS L'HEURE (Fond noir / dark design)    */}
      {/* ========================================================= */}
      <div className="flex flex-col">
        {/* Title with dynamic precipitation icon */}
        <div className="flex items-center gap-2 mb-2">
          <CloudRain className="w-5 h-5 text-sky-400" />
          <h3 className="text-[17px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            Précipitations dans l&apos;heure
          </h3>
        </div>

        {/* Card Frame */}
        <div className="flex-1 bg-white dark:bg-[#0c1424] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-4 sm:p-5 flex flex-col justify-between">
          {/* Header row: Status + Button METTRE À JOUR */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-base sm:text-[17px] font-bold text-slate-800 dark:text-slate-100 leading-snug">
              {rainSummaryText}
            </span>

            <button
              type="button"
              onClick={handleUpdate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-500/20 hover:bg-sky-100 dark:hover:bg-sky-500/30 border border-sky-300 dark:border-sky-500/40 active:scale-95 text-sky-700 dark:text-sky-300 text-xs font-black tracking-wide uppercase transition shadow-sm cursor-pointer shrink-0"
            >
              <span>METTRE À JOUR</span>
              <RefreshCw className={`w-3 h-3 ${isUpdating ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Time range */}
          <div className="flex items-center justify-between text-sky-600 dark:text-sky-400 font-bold text-sm mt-3 px-1">
            <span>{timeLabels.startTime}</span>
            <span>{timeLabels.endTime}</span>
          </div>

          {/* Faisceau continu 1H coloré selon le type exact de précipitation */}
          <div className="mt-1.5 h-3.5 w-full rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800/90 border border-slate-300/70 dark:border-slate-700/70 flex">
            {rainSlots.map((slot) => {
              const isDry = slot.phaseId === 'SEC';
              const opacity = isDry ? 0.25 : Math.min(1, Math.max(0.45, slot.rate / maxHourRate));
              return (
                <div
                  key={`beam-${slot.key}`}
                  title={`${slot.label} : ${slot.phaseLabel} (${isDry ? `${slot.proba}%` : `${slot.rate.toFixed(1)} mm/h`})`}
                  className="flex-1 h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full border-r border-slate-950/20 last:border-r-0"
                  style={{
                    backgroundColor: slot.displayColor,
                    opacity,
                  }}
                />
              );
            })}
          </div>

          {/* 6 Interval Tiles with type-specific icons, colors & bar height */}
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2 mt-2.5">
            {rainSlots.map((slot) => {
              const isDry = slot.phaseId === 'SEC';
              const barPct = isDry ? 8 : Math.max(20, Math.min(100, Math.round((slot.rate / maxHourRate) * 100)));

              const renderPhaseIcon = () => {
                if (isDry) {
                  return (
                    <div className="relative w-5 h-5 flex items-center justify-center text-slate-400 dark:text-slate-500">
                      <svg viewBox="0 0 24 24" className="w-4 h-4 fill-slate-300 dark:fill-slate-700/60 stroke-slate-400 dark:stroke-slate-500 stroke-1">
                        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                      </svg>
                      <div className="absolute w-4 h-0.5 bg-slate-400 rotate-45 rounded-full" />
                    </div>
                  );
                }
                if (slot.phaseId === 'GRELE') return <CircleDot className="w-4 h-4 text-orange-400" />;
                if (slot.phaseId === 'ORAGE') return <CloudLightning className="w-4 h-4 text-indigo-400" />;
                if (slot.phaseId === 'VERGLAS') return <AlertTriangle className="w-4 h-4 text-rose-400" />;
                if (slot.phaseId === 'GRESIL') return <Snowflake className="w-4 h-4 text-amber-400" />;
                if (slot.phaseId === 'NEIGE') return <CloudSnow className="w-4 h-4 text-cyan-200" />;
                if (slot.phaseId === 'PLUIE_NEIGE') return <CloudSnow className="w-4 h-4 text-violet-300" />;
                if (slot.phaseId === 'BRUINE') return <CloudDrizzle className="w-4 h-4 text-cyan-300" />;
                return <CloudRain className="w-4 h-4 text-sky-400" />;
              };

              return (
                <div
                  key={slot.key}
                  title={`${slot.label} (${slot.offsetLabel}) · ${slot.phaseLabel} · ${slot.rate.toFixed(1)} mm/h · ${slot.proba} %`}
                  className="flex flex-col items-center justify-between p-1.5 sm:p-2 rounded-xl border transition bg-slate-50 dark:bg-slate-900/90 border-slate-200 dark:border-slate-800"
                  style={!isDry ? { borderColor: `${slot.displayColor}99`, backgroundColor: `${slot.displayColor}18` } : undefined}
                >
                  {renderPhaseIcon()}
                  <div className="w-full h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden my-1">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${barPct}%`, backgroundColor: slot.displayColor }}
                    />
                  </div>
                  <span
                    className="text-[10px] font-bold tabular-nums leading-none"
                    style={{ color: isDry ? undefined : slot.displayColor }}
                  >
                    {isDry ? `${slot.proba}%` : slot.phaseId === 'NEIGE' && slot.snowCm >= 0.05 ? `${slot.snowCm.toFixed(1)}cm` : `${slot.rate.toFixed(1)}`}
                  </span>
                  <span
                    className="mt-0.5 text-[9px] font-bold leading-none truncate max-w-full"
                    style={{ color: isDry ? '#94a3b8' : slot.displayColor }}
                  >
                    {slot.shortType}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 6 Interval Time Labels */}
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2 mt-1.5 text-center">
            {rainSlots.map((slot) => (
              <span key={slot.key} className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-tight tabular-nums">
                {slot.label}
              </span>
            ))}
          </div>

          {/* Phase Legend */}
          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {PRECIP_PHASE_LEGEND.map((item) => (
                <span key={item.id} className="inline-flex items-center gap-1">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.colorDark }}
                  />
                  {item.label}
                </span>
              ))}
            </div>
            <span className="tabular-nums shrink-0">{weather.nowcasting3h?.dataSourceLabel || '15 min'}</span>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* CARD 2 : COMPARAISON AUX NORMALES                         */}
      {/* ========================================================= */}
      <div className="flex flex-col">
        {/* Title with cyan chart icon */}
        <div className="flex items-center gap-2 mb-2">
          <TrendingUp className="w-5 h-5 text-sky-500 dark:text-sky-400" />
          <h3 className="text-[17px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            Comparaison aux normales
          </h3>
        </div>

        {/* Card Frame */}
        <div className="flex-1 bg-white dark:bg-[#0c1424] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-4 sm:p-5 flex flex-col justify-between">
          {/* Dual Blocks Container */}
          <div className="grid grid-cols-2 gap-3">
            {/* Left Block: Minimale du jour */}
            <div className="bg-slate-50 dark:bg-slate-900/90 rounded-xl p-3 sm:p-3.5 flex flex-col justify-between border border-slate-200 dark:border-slate-800 shadow-inner">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[13px] font-bold text-slate-800 dark:text-slate-200 leading-tight">Minimale</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">du jour</div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-sky-600 dark:text-sky-400 tracking-tight">
                  {climateComparison.actualMinStr}
                </div>
              </div>

              {/* Ecart with colored pill */}
              <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Écart</span>
                <span 
                  className={`px-2 py-0.5 rounded-full text-xs font-black border ${
                    climateComparison.diffMin >= 0 
                      ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/40' 
                      : 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-500/40'
                  }`}
                >
                  {climateComparison.diffMinStr}
                </span>
              </div>
            </div>

            {/* Right Block: Maximale du jour */}
            <div className="bg-slate-50 dark:bg-slate-900/90 rounded-xl p-3 sm:p-3.5 flex flex-col justify-between border border-slate-200 dark:border-slate-800 shadow-inner">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[13px] font-bold text-slate-800 dark:text-slate-200 leading-tight">Maximale</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">du jour</div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
                  {climateComparison.actualMaxStr}
                </div>
              </div>

              {/* Ecart with colored pill */}
              <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Écart</span>
                <span 
                  className={`px-2 py-0.5 rounded-full text-xs font-black border ${
                    climateComparison.diffMax >= 0 
                      ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/40' 
                      : 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-500/40'
                  }`}
                >
                  {climateComparison.diffMaxStr}
                </span>
              </div>
            </div>
          </div>

          {/* Subtitle Explanatory Text */}
          <div className="mt-4 pt-2 text-center text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium border-t border-slate-200 dark:border-slate-800/60">
            Écarts avec les moyennes de températures minimales et maximales du mois de{' '}
            <strong className="font-bold text-slate-800 dark:text-slate-200">{currentMonthName}</strong> sur{' '}
            <strong className="font-bold text-slate-800 dark:text-slate-200">{cityName}</strong>
          </div>
        </div>
      </div>
    </div>
  );
};
