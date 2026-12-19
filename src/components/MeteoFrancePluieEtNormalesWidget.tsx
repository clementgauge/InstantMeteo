import React, { useState, useMemo } from 'react';
import { CloudRain, RefreshCw, TrendingUp, TrendingDown, Droplets, CheckCircle2 } from 'lucide-react';
import { LocationPoint, CurrentWeather, DailyForecast, HourlyForecast } from '../types/weather';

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

    return targetMinutes.map((targetMin) => {
      const matched = nowSlots.reduce<(typeof nowSlots)[number] | null>((best, s) => {
        if (!best) return s;
        return Math.abs(s.minutes - targetMin) < Math.abs(best.minutes - targetMin) ? s : best;
      }, null);

      const rate = matched?.rainRateMmH ?? (weather.precipitation || 0);
      const proba = matched?.probabilityPct ?? (hourly[0]?.precipitationProbability || 0);

      let level: 'none' | 'light' | 'moderate' | 'heavy' = 'none';
      if (rate >= 3.5) level = 'heavy';
      else if (rate >= 1.0) level = 'moderate';
      else if (rate >= 0.05) level = 'light';

      return {
        label: matched ? matched.timeLabel : `${targetMin} min`,
        offsetLabel: `+${targetMin} min`,
        key: targetMin,
        level,
        rate,
        proba,
      };
    });
  }, [weather.nowcasting3h, weather.precipitation, hourly]);

  const hasAnyPrecipitation = rainSlots.some((s) => s.level !== 'none');
  const maxHourProba = Math.max(0, ...rainSlots.map((s) => s.proba));
  const rainSummaryText = useMemo(() => {
    if (hasAnyPrecipitation) {
      const firstWet = rainSlots.find((s) => s.level !== 'none');
      if (firstWet && firstWet.key <= 10) {
        return `Précipitations en cours (${firstWet.rate.toFixed(1)} mm/h)`;
      }
      if (firstWet) {
        return `Pluie attendue vers ${firstWet.label} (${firstWet.rate.toFixed(1)} mm/h)`;
      }
      return 'Précipitations prévues dans l’heure';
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
        {/* Title with cyan rain icon */}
        <div className="flex items-center gap-2 mb-2">
          <CloudRain className="w-5 h-5 text-sky-400" />
          <h3 className="text-[17px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            Pluie dans l'heure
          </h3>
        </div>

        {/* Card Frame */}
        <div className="flex-1 bg-white dark:bg-[#0c1424] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-4 sm:p-5 flex flex-col justify-between">
          {/* Header row: Status + Button METTRE À JOUR */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-base sm:text-[17px] font-bold text-slate-800 dark:text-slate-100">
              {rainSummaryText}
            </span>

            <button
              type="button"
              onClick={handleUpdate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-500/20 hover:bg-sky-100 dark:hover:bg-sky-500/30 border border-sky-300 dark:border-sky-500/40 active:scale-95 text-sky-700 dark:text-sky-300 text-xs font-black tracking-wide uppercase transition shadow-sm cursor-pointer"
            >
              <span>METTRE À JOUR</span>
              <RefreshCw className={`w-3 h-3 ${isUpdating ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Time range: Start (ex: 14 : 55) and End (ex: 15 : 55) */}
          <div className="flex items-center justify-between text-sky-600 dark:text-sky-400 font-bold text-sm mt-4 px-1">
            <span>{timeLabels.startTime}</span>
            <span>{timeLabels.endTime}</span>
          </div>

          {/* 6 Interval Icons Row */}
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2 mt-2">
            {rainSlots.map((slot) => {
              const isHeavy = slot.level === 'heavy';
              const isModerate = slot.level === 'moderate';
              const isLight = slot.level === 'light';
              const tileClass = isHeavy
                ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-500/60'
                : isModerate
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-500/50'
                  : isLight
                    ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-500/40'
                    : 'bg-slate-50 dark:bg-slate-900/90 border-slate-200 dark:border-slate-800';
              const dropClass = isHeavy
                ? 'fill-indigo-600 stroke-indigo-500 dark:fill-indigo-400 dark:stroke-indigo-300'
                : isModerate
                  ? 'fill-blue-600 stroke-blue-500 dark:fill-blue-400 dark:stroke-blue-300'
                  : 'fill-sky-500 stroke-sky-400';

              return (
                <div
                  key={slot.key}
                  title={`${slot.label} (${slot.offsetLabel}) · ${slot.rate.toFixed(1)} mm/h · ${slot.proba} %`}
                  className={`flex flex-col items-center justify-center p-2 rounded-xl border transition ${tileClass}`}
                >
                  {slot.level === 'none' ? (
                    <div className="relative w-6 h-6 flex items-center justify-center text-slate-400 dark:text-slate-500">
                      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-slate-300 dark:fill-slate-700/60 stroke-slate-400 dark:stroke-slate-500 stroke-1">
                        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                      </svg>
                      <div className="absolute w-5 h-0.5 bg-slate-400 rotate-45 rounded-full" />
                    </div>
                  ) : (
                    <div className="relative w-6 h-6 flex items-center justify-center">
                      <svg viewBox="0 0 24 24" className={`w-5 h-5 stroke-1 drop-shadow-sm ${dropClass}`}>
                        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                      </svg>
                    </div>
                  )}
                  <span className={`mt-1 text-[10px] font-bold tabular-nums leading-none ${
                    slot.level === 'none'
                      ? slot.proba >= 35
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-400 dark:text-slate-500'
                      : isHeavy
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : isModerate
                          ? 'text-blue-700 dark:text-blue-300'
                          : 'text-sky-700 dark:text-sky-300'
                  }`}>
                    {slot.level === 'none' ? `${slot.proba}%` : `${slot.rate.toFixed(1)}`}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 6 Interval Time Labels + legend */}
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2 mt-2 text-center">
            {rainSlots.map((slot) => (
              <span key={slot.key} className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-tight tabular-nums">
                {slot.label}
              </span>
            ))}
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
            <span>Sec : probabilité (%) · Pluie : intensité (mm/h)</span>
            <span className="tabular-nums">Source : {weather.nowcasting3h?.dataSourceLabel || '15 min'}</span>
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
