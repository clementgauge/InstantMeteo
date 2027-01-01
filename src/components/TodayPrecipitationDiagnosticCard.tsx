import React, { useState } from 'react';
import { 
  CloudRain, 
  Droplets, 
  TrendingUp, 
  Info, 
  Calendar, 
  Clock, 
  ShieldAlert, 
  Sparkles, 
  Waves,
  Sun,
  Activity,
  Layers,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  ArrowRight
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  Cell,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip
} from 'recharts';
import { LocationPoint, CurrentWeather, HourlyForecast, DailyForecast } from '../types/weather';
import { getRainRiskExplanation } from '../utils/weatherIcons';
import {
  classifyPrecipitationPhase,
  describePrecipVsLocalNormal,
  PRECIP_PHASE_LEGEND,
  PrecipPhaseId,
} from '../utils/precipitationPhase';
import { getNormalsForStation } from '../data/climateNormals';

interface TodayPrecipitationDiagnosticCardProps {
  weather: CurrentWeather;
  station: LocationPoint;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
  seniorMode: boolean;
}

export const TodayPrecipitationDiagnosticCard: React.FC<TodayPrecipitationDiagnosticCardProps> = ({
  weather,
  station,
  hourly,
  daily,
  seniorMode
}) => {
  const [showPedagogicalGuide, setShowPedagogicalGuide] = useState<boolean>(false);

  // Today's daily forecast entry
  const todayDaily = daily[0] || {
    precipitationSumMm: 0,
    precipitationProbability: 10,
    precipitationHours: 0,
    hourlyList: []
  };

  // Get today's actual 24-hour records (from todayDaily.hourlyList or first 24 items of hourly)
  const todayHourlyList: HourlyForecast[] = (todayDaily.hourlyList && todayDaily.hourlyList.length > 0)
    ? todayDaily.hourlyList
    : hourly.slice(0, 24);

  // Compute exact metrics:
  // 1. Fallen so far (from pastHourly since 00:00 or estimated)
  const currentHour = new Date().getHours();
  const pastHours = weather.pastHourly || [];
  
  // Calculate fallen since 00h00
  const fallenSinceMidnight = pastHours
    .filter(h => {
      const match = (h.hourLabel || '').match(/^(\d{1,2})/);
      const hNum = match ? parseInt(match[1], 10) : NaN;
      return !isNaN(hNum) && hNum <= currentHour;
    })
    .reduce((acc, h) => acc + (h.rainMm || 0), 0);

  const fallenSoFarMm = Number(Math.max(weather.precipitation, fallenSinceMidnight).toFixed(1));
  
  // Sum of rainfall for the full 24h of today directly from hourly list
  const realSumFromHourly = todayHourlyList.reduce((acc, h) => acc + (h.rainMm || 0), 0);
  const totalExpected24hMm = Number(Math.max(todayDaily.precipitationSumMm || 0, realSumFromHourly).toFixed(1));
  const remainingExpectedMm = Number(Math.max(0, totalExpected24hMm - fallenSoFarMm).toFixed(1));

  // Max probability across the 24 hours of today
  const maxProbaToday = Math.max(
    todayDaily.precipitationProbability || 0,
    todayHourlyList.reduce((max, h) => Math.max(max, h.precipitationProbability || 0), 0)
  );

  // Identify rain & drizzle timing windows during the day
  const wetWmoCodes = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99];
  const rainingHours = todayHourlyList.filter(
    h => (h.rainMm || 0) >= 0.03 || (h.precipitationProbability || 0) >= 20 || wetWmoCodes.includes(h.weatherCode)
  );
  let rainTimingLabel = "Temps sec stable sur l'ensemble de la journée (00h à 24h).";
  if (rainingHours.length > 0) {
    const firstH = rainingHours[0].hourLabel;
    const lastH = rainingHours[rainingHours.length - 1].hourLabel;
    rainTimingLabel = `Plage humide identifiée : de ${firstH} à ${lastH} (${rainingHours.length}h avec risque de bruine ou pluie).`;
  }

  // Local station climate normal for the current month (real zone reference)
  const nowDate = new Date();
  const curMonthIdx = nowDate.getMonth();
  const daysInMonth = new Date(nowDate.getFullYear(), curMonthIdx + 1, 0).getDate();
  const stationNormals = getNormalsForStation(
    station.id,
    station.latitude,
    station.altitude ?? 50,
    station.name,
    station.country
  );
  const currentMonthNormal = stationNormals.monthly[curMonthIdx];
  const normalMonthlyRain = currentMonthNormal?.precipitationMm ?? 60;
  const normalMonthName = currentMonthNormal?.monthName ?? 'ce mois';
  const normalDailyRainMm = Number((normalMonthlyRain / Math.max(28, daysInMonth)).toFixed(1));
  const rainfallAnomalyPercent = Math.round(((totalExpected24hMm - normalDailyRainMm) / Math.max(0.1, normalDailyRainMm)) * 100);

  // Evapotranspiration balance
  const et0 = weather.altitudeMetrics?.evapotranspirationEt0 ?? 3.2;
  const waterBalance = Number((totalExpected24hMm - et0).toFixed(1));

  // Complete Rain Risk Explanation Model
  const rainRiskModel = getRainRiskExplanation(maxProbaToday, totalExpected24hMm, todayDaily.precipitationHours ?? rainingHours.length);

  // 8 Three-Hour Sub-slots calculated from REAL 24h hourly data
  // Slots: 00-03h (idx 0,1,2), 03-06h (3,4,5), 06-09h (6,7,8), 09-12h (9,10,11), 12-15h (12,13,14), 15-18h (15,16,17), 18-21h (18,19,20), 21-24h (21,22,23)
  const slotRanges = [
    { label: "00h - 03h", start: 0, end: 3, name: "Nuit" },
    { label: "03h - 06h", start: 3, end: 6, name: "Aube" },
    { label: "06h - 09h", start: 6, end: 9, name: "Matinée" },
    { label: "09h - 12h", start: 9, end: 12, name: "Fin Matin" },
    { label: "12h - 15h", start: 12, end: 15, name: "Midi / Début AM" },
    { label: "15h - 18h", start: 15, end: 18, name: "Après-Midi" },
    { label: "18h - 21h", start: 18, end: 21, name: "Soirée" },
    { label: "21h - 24h", start: 21, end: 24, name: "Fin de Soirée" }
  ];

  const phasePriority: Record<PrecipPhaseId, number> = {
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

  // Hourly timeline for chart (24 hours of today) with exact phase classification
  const hourlyData = todayHourlyList.map((h) => {
    const rainMm = Number((h.rainMm ?? 0).toFixed(2));
    const phase = classifyPrecipitationPhase({
      rainMm,
      snowfallCm: h.snowfallCm,
      temperature: h.temperature,
      dewPoint: h.dewPoint,
      wetBulbTemperature: h.wetBulbTemperature,
      humidity: h.humidity,
      weatherCode: h.weatherCode,
      stationAltitude: station.altitude ?? 100,
      isotherm0Meters: h.isotherm0Meters,
      snowRainLimitMeters: h.snowRainLimitMeters,
      capeJkg: h.convectiveCape ?? h.capeJkg,
      liftedIndex: h.liftedIndex,
      isWarmLayerAloft:
        typeof h.isotherm0Meters === 'number' &&
        h.isotherm0Meters > (station.altitude ?? 100) + 450 &&
        h.temperature <= 0.2 &&
        (h.snowfallCm ?? 0) <= 0.02 &&
        rainMm >= 0.05,
      isDark: true,
    });
    return {
      hour: h.hourLabel,
      rainMm: Number(rainMm.toFixed(rainMm >= 1 ? 1 : 2)),
      snowCm: phase.estimatedSnowCm,
      proba: h.precipitationProbability ?? 0,
      temp: h.temperature,
      dewPoint: h.dewPoint,
      radarDbz: phase.radarDbz,
      phaseId: phase.id,
      phaseLabel: phase.label,
      phaseShort: phase.shortLabel,
      barColor: phase.barColorDark,
      barStroke: phase.barStrokeDark,
      badgeCls: phase.badgeDarkCls,
      radarNote: phase.radarNote,
      phase,
    };
  });

  const totalSnowTodayCm = Number(
    hourlyData.reduce((sum, h) => sum + (h.snowCm || 0), 0).toFixed(1)
  );
  const snowHoursCount = hourlyData.filter(
    (h) => h.phaseId === 'NEIGE' || h.phaseId === 'PLUIE_NEIGE'
  ).length;
  const verglasHoursCount = hourlyData.filter((h) => h.phaseId === 'VERGLAS').length;
  const gresilHoursCount = hourlyData.filter((h) => h.phaseId === 'GRESIL').length;

  const threeHourSlots = slotRanges.map((slot) => {
    const hoursInSlot = hourlyData.slice(slot.start, slot.end);
    const slotRain = Number(hoursInSlot.reduce((acc, h) => acc + (h.rainMm || 0), 0).toFixed(1));
    const slotSnow = Number(hoursInSlot.reduce((acc, h) => acc + (h.snowCm || 0), 0).toFixed(1));
    const slotProba =
      hoursInSlot.length > 0 ? Math.max(...hoursInSlot.map((h) => h.proba || 0)) : 0;

    let dominantPhase = hoursInSlot[0]?.phase;
    for (const h of hoursInSlot) {
      if (!dominantPhase || phasePriority[h.phase.id] > phasePriority[dominantPhase.id]) {
        dominantPhase = h.phase;
      }
    }

    const isWet = (dominantPhase && dominantPhase.id !== 'SEC') || slotRain >= 0.02 || slotProba >= 25;
    let typeDesc = dominantPhase?.shortLabel || 'Sec';
    if (!dominantPhase || dominantPhase.id === 'SEC') {
      typeDesc = slotProba >= 25 ? 'Ondée poss.' : 'Sec';
    } else if (dominantPhase.id === 'PLUIE') {
      if (slotRain >= 5 || slotProba >= 80) typeDesc = 'Fortes pluies';
      else if (slotRain >= 1 || slotProba >= 50) typeDesc = 'Averses';
      else typeDesc = slotRain >= 0.2 ? 'Pluie faible' : 'Bruine';
    }

    return {
      slot: slot.label,
      rain: slotRain,
      snowCm: dominantPhase && (dominantPhase.id === 'NEIGE' || dominantPhase.id === 'PLUIE_NEIGE') ? slotSnow : 0,
      proba: slotProba,
      type: typeDesc,
      phaseId: dominantPhase?.id || 'SEC',
      badgeCls: dominantPhase?.badgeDarkCls || 'bg-slate-900 text-slate-400 border-slate-800',
      barColor: dominantPhase?.barColorDark || '#334155',
      isWet,
      name: slot.name,
    };
  });

  const snowDominantToday =
    totalSnowTodayCm >= 0.1 &&
    (hourlyData.filter(h => h.phaseId === 'NEIGE').length >=
      hourlyData.filter(h => h.phaseId === 'PLUIE').length ||
      hourlyData.filter(h => h.phaseId === 'NEIGE').length > 0 && totalSnowTodayCm >= totalExpected24hMm * 0.4);

  const localNormalComparison = describePrecipVsLocalNormal({
    total24hMm: totalExpected24hMm,
    totalSnow24hCm: totalSnowTodayCm,
    monthlyNormalMm: normalMonthlyRain,
    daysInMonth,
    monthName: normalMonthName,
    stationName: station.name,
    isPredominantlySnow: snowDominantToday,
  });

  // Microphysics diagnosis adapted to local normality and snow/rain phase
  let microphysicsType = `Temps sec — ${localNormalComparison.shortLabel}`;
  let microphysicsDesc = localNormalComparison.sentence;
  let microphysicsBadge = "bg-emerald-950 text-emerald-300 border-emerald-800";

  if (snowDominantToday) {
    microphysicsType =
      totalSnowTodayCm >= 10
        ? `Fort épisode neigeux (~${totalSnowTodayCm.toFixed(1).replace('.', ',')} cm)`
        : totalSnowTodayCm >= 3
        ? `Chutes de neige régulières (~${totalSnowTodayCm.toFixed(1).replace('.', ',')} cm)`
        : `Neige faible à modérée (~${totalSnowTodayCm.toFixed(1).replace('.', ',')} cm)`;
    microphysicsDesc = localNormalComparison.sentence;
    microphysicsBadge = "bg-sky-100/20 text-sky-50 border-sky-200/50";
  } else if (totalExpected24hMm >= 25) {
    microphysicsType = `Épisode pluvieux majeur — ${localNormalComparison.shortLabel}`;
    microphysicsDesc = localNormalComparison.sentence;
    microphysicsBadge = "bg-rose-950 text-rose-300 border-rose-800";
  } else if (totalExpected24hMm >= 10) {
    microphysicsType = `Pluies modérées à soutenues — ${localNormalComparison.shortLabel}`;
    microphysicsDesc = localNormalComparison.sentence;
    microphysicsBadge = "bg-blue-950 text-blue-300 border-blue-800";
  } else if (totalExpected24hMm >= 2) {
    microphysicsType = `Averses intermittentes — ${localNormalComparison.shortLabel}`;
    microphysicsDesc = localNormalComparison.sentence;
    microphysicsBadge = "bg-cyan-950 text-cyan-300 border-cyan-800";
  } else if (totalExpected24hMm >= 0.02 || maxProbaToday >= 20 || rainingHours.length > 0) {
    microphysicsType = `Bruines / faibles ondées — ${localNormalComparison.shortLabel}`;
    microphysicsDesc = localNormalComparison.sentence;
    microphysicsBadge = "bg-indigo-950 text-indigo-300 border-indigo-800";
  }

  return (
    <div id="today-precipitation-diagnostic-card" className="rounded-lg border border-slate-800 bg-slate-900 p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-950 text-cyan-400 border border-slate-800">
            <CloudRain className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                Suivi des précipitations · {normalMonthName} ({localNormalComparison.zoneLabel})
              </span>
              <span className="rounded bg-slate-950 border border-slate-800 px-2 py-0.5 text-xs text-slate-300 font-semibold">
                {station.name} ({station.altitude ?? 0}m)
              </span>
            </div>
            <h3 className={`font-bold text-white ${seniorMode ? 'text-xl' : 'text-lg'}`}>
              {snowDominantToday
                ? 'Neige & précipitations du jour (00h00 à 23h59)'
                : 'Précipitations du jour (00h00 à 23h59)'}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-md px-2.5 py-1 text-xs font-bold uppercase border ${microphysicsBadge}`}>
            {snowDominantToday
              ? `~${totalSnowTodayCm.toFixed(1).replace('.', ',')} cm de neige (éq. ${totalExpected24hMm} mm)`
              : totalExpected24hMm > 0
              ? `${totalExpected24hMm} mm prévus (${totalExpected24hMm} L/m²)`
              : 'Temps Sec'}
          </span>
          <span className="rounded-md px-2.5 py-1 text-xs font-bold uppercase border border-cyan-800 bg-cyan-950 text-cyan-300">
            {localNormalComparison.shortLabel}
          </span>
        </div>
      </div>

      {/* Precipitation Diagnostic Banner & Exact Estimated Duration Timing Box */}
      <div className="rounded-md border border-slate-800 bg-slate-950 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs uppercase tracking-wider">
            <Sparkles className="h-4 w-4" />
            <span>Synthèse du Risque de Pluie & Quantités Prévues</span>
          </div>
          <div className="px-2.5 py-1 rounded text-xs font-mono font-semibold bg-slate-900 border border-slate-800 text-cyan-200">
            Durée Totale Estimée : <strong className="text-white">{todayDaily.precipitationHours ?? rainingHours.length} Heures</strong>
          </div>
        </div>

        {/* High-Precision Estimated Duration & Timing Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-md bg-slate-900 p-3 border border-slate-800 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Fenêtre Horaire Précise</span>
            <div className="text-xs font-mono font-bold text-white">
              {rainingHours.length > 0 ? (
                <>Début : <span className="text-cyan-300">{rainingHours[0].hourLabel}</span> ➔ Fin : <span className="text-cyan-300">{rainingHours[rainingHours.length - 1].hourLabel}</span></>
              ) : (
                <span className="text-emerald-400">Aucune pluie prévue (00h-24h)</span>
              )}
            </div>
            <p className="text-[10px] text-slate-400">
              {rainingHours.length > 0 ? `Durée active : ${rainingHours.length}h` : 'Condition sèche stable'}
            </p>
          </div>

          <div className="rounded-md bg-slate-900 p-3 border border-slate-800 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Pic d'Intensité</span>
            <div className="text-xs font-mono font-bold text-amber-300">
              {todayHourlyList.reduce((max, h) => (h.rainMm || 0) > (max.rainMm || 0) ? h : max, todayHourlyList[0])?.rainMm ?? 0} mm/h 
              <span className="text-slate-300"> à {todayHourlyList.reduce((max, h) => (h.rainMm || 0) > (max.rainMm || 0) ? h : max, todayHourlyList[0])?.hourLabel ?? '12h00'}</span>
            </div>
            <p className="text-[10px] text-slate-400">
              Intensité horaire crête calculée sur la journée
            </p>
          </div>

          <div className="rounded-md bg-slate-900 p-3 border border-slate-800 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Neige, verglas &amp; grésil</span>
            <div className="text-xs font-mono font-bold">
              {verglasHoursCount > 0 ? (
                <span className="text-fuchsia-300">Verglas : {verglasHoursCount}h à risque</span>
              ) : totalSnowTodayCm >= 0.1 ? (
                <span className="text-sky-100">Neige : ~{totalSnowTodayCm.toFixed(1).replace('.', ',')} cm ({snowHoursCount}h)</span>
              ) : gresilHoursCount > 0 ? (
                <span className="text-amber-300">Grésil : {gresilHoursCount}h</span>
              ) : snowHoursCount > 0 ? (
                <span className="text-indigo-300">Pluie-neige : {snowHoursCount}h</span>
              ) : (
                <span className="text-slate-400">Pas de neige ni verglas</span>
              )}
            </div>
            <p className="text-[10px] text-slate-400">
              {verglasHoursCount > 0 && totalSnowTodayCm >= 0.1
                ? `Neige aussi attendue : ~${totalSnowTodayCm.toFixed(1).replace('.', ',')} cm`
                : 'Analyse par phase (température, point de rosée, isotherme 0°C)'}
            </p>
          </div>
        </div>

        {/* Real Dynamic Diagnostic Text */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="rounded-md bg-slate-900 p-3 border border-slate-800 space-y-1">
            <span className="text-[11px] uppercase font-bold text-slate-400">Diagnostic Combiné Probabilité & Volume</span>
            <p className="text-xs font-semibold text-white leading-relaxed">
              {rainRiskModel.combinedExplanation}
            </p>
          </div>

          <div className="rounded-md bg-slate-900 p-3 border border-slate-800 space-y-1">
            <span className="text-[11px] uppercase font-bold text-slate-400">Conseil Pratique</span>
            <p className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-cyan-300">{rainTimingLabel}</strong>
            </p>
            <p className="text-[11px] text-slate-400">
              {rainRiskModel.dailyAdvice}
            </p>
          </div>
        </div>
      </div>

      {/* 4 Core Quantitative Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Déjà tombé */}
        <div className="rounded-md border border-slate-800 bg-slate-950 p-3.5">
          <span className="text-xs text-slate-400 font-medium">Déjà tombé depuis 00h00</span>
          <div className="mt-1 text-2xl sm:text-3xl font-bold text-cyan-400">
            {fallenSoFarMm} <span className="text-sm font-normal text-slate-400">mm</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {fallenSoFarMm > 0 ? `${fallenSoFarMm} L/m² mesurés` : 'Aucune pluie mesurée'}
          </p>
        </div>

        {/* Restant prévu */}
        <div className="rounded-md border border-slate-800 bg-slate-950 p-3.5">
          <span className="text-xs text-slate-400 font-medium">Restant prévu d'ici 23h59</span>
          <div className="mt-1 text-2xl sm:text-3xl font-bold text-blue-300">
            {remainingExpectedMm} <span className="text-sm font-normal text-slate-400">mm</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {remainingExpectedMm > 0 ? `${remainingExpectedMm} L/m² à venir` : 'Fin des précipitations'}
          </p>
        </div>

        {/* Cumul 24h & Écart Normale locale */}
        <div className="rounded-md border border-slate-800 bg-slate-950 p-3.5">
          <span className="text-xs text-slate-400 font-medium">
            {snowDominantToday ? 'Cumul neige / éq. eau 24h' : 'Cumul Total Prévu 24h'}
          </span>
          <div className="mt-1 text-2xl sm:text-3xl font-bold text-white">
            {snowDominantToday ? (
              <>~{totalSnowTodayCm.toFixed(1).replace('.', ',')} <span className="text-sm font-normal text-sky-200">cm</span></>
            ) : (
              <>{totalExpected24hMm} <span className="text-sm font-normal text-slate-400">mm</span></>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {snowDominantToday ? `Éq. eau ${totalExpected24hMm} mm · ` : ''}
            Normale {normalMonthName.toLowerCase()} ici : <strong className="text-slate-300">{normalDailyRainMm} mm/j</strong> ({Math.round(normalMonthlyRain)} mm/mois)
          </p>
        </div>

        {/* Bilan Hydrique (Pluie - ETP) */}
        <div className="rounded-md border border-slate-800 bg-slate-950 p-3.5">
          <span className="text-xs text-slate-400 font-medium">Bilan Hydrique (Pluie - ETP)</span>
          <div className={`mt-1 text-2xl sm:text-3xl font-bold ${waterBalance >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {waterBalance >= 0 ? `+${waterBalance}` : waterBalance} <span className="text-sm font-normal text-slate-400">mm</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {waterBalance >= 0 ? "Recharge hydrique des sols" : "Évapotranspiration dominante"}
          </p>
        </div>
      </div>

      {/* Microphysics Classification Banner */}
      <div className="rounded-md border border-slate-800 bg-slate-950 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="text-[11px] uppercase font-bold text-slate-400 tracking-wider">
            Régime Microphysique des Précipitations
          </span>
          <h4 className="text-base font-bold text-white mt-0.5">{microphysicsType}</h4>
          <p className="text-xs text-slate-300 mt-0.5">{microphysicsDesc}</p>
        </div>

        <div className="text-xs text-slate-400 bg-slate-900 p-2.5 rounded-md border border-slate-800 shrink-0">
          <div>Probabilité max du jour : <strong className="text-cyan-300">{maxProbaToday}%</strong></div>
          <div>Heures de pluie estimées : <strong className="text-white">{todayDaily.precipitationHours ?? rainingHours.length} heures</strong></div>
        </div>
      </div>

      {/* 8 Sub-slots 3-Hour Breakdown (00h-03h -> 21h-24h) calculated from REAL 24h data */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-cyan-400" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Découpage Réel par Créneaux de 3 Heures (00h à 24h)
            </h4>
          </div>
          <span className="text-[11px] text-slate-400">Intensités & Probabilités calculées heure par heure</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {threeHourSlots.map((slot, idx) => (
            <div
              key={idx}
              className={`rounded-md border p-2.5 text-center transition ${
                slot.isWet ? slot.badgeCls : 'border-slate-800 bg-slate-950'
              }`}
            >
              <span className="text-[11px] font-bold text-slate-200 block">{slot.slot}</span>
              <div className="my-1 flex items-center justify-center gap-1">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: slot.isWet ? slot.barColor : '#475569' }}
                />
                <span className="text-[10px] font-semibold truncate">{slot.type}</span>
              </div>
              {slot.snowCm >= 0.1 ? (
                <div className="text-sm font-bold text-sky-50">
                  ~{slot.snowCm.toFixed(1).replace('.', ',')} <span className="text-[10px] font-normal text-sky-200">cm</span>
                </div>
              ) : (
                <div className="text-sm font-bold text-white">
                  {slot.rain} <span className="text-[10px] font-normal text-slate-400">mm</span>
                </div>
              )}
              <span className={`text-[10px] font-bold block mt-0.5 ${slot.proba >= 50 ? 'text-cyan-200' : 'text-slate-400'}`}>
                {slot.proba}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Hourly Rainfall Chart for Today (00h to 23h) */}
      <div className="rounded-md border border-slate-800 bg-slate-950 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            Chronologie Horaire par Type de Précipitation (00h à 23h • mm/h)
          </h4>
          <span className="text-xs text-slate-400">Couleurs selon la phase radar prévue</span>
        </div>

        {/* Légende couleur par phase */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-slate-300">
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

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="hour" stroke="#94a3b8" fontSize={10} />
              <YAxis stroke="#94a3b8" fontSize={10} />
              <Tooltip
                cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const d = payload[0].payload;
                  return (
                    <div className="rounded-lg border border-slate-700 bg-slate-900/95 p-2.5 text-xs shadow-xl space-y-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-bold text-white">{d.hour}</span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${d.badgeCls}`}>
                          {d.phaseLabel}
                        </span>
                      </div>
                      <div className="text-slate-200 tabular-nums">
                        Intensité : <strong>{d.rainMm} mm/h</strong> · Risque <strong>{d.proba}%</strong>
                      </div>
                      {d.snowCm >= 0.1 && (
                        <div className="text-sky-100 font-semibold tabular-nums">
                          Neige attendue : ~{d.snowCm.toFixed(1).replace('.', ',')} cm
                        </div>
                      )}
                      <div className="text-slate-400 text-[11px] tabular-nums">
                        {d.temp}°C{d.dewPoint !== undefined ? ` · Rosée ${d.dewPoint}°C` : ''}
                        {d.radarDbz > 0 ? ` · ~${d.radarDbz} dBZ` : ''}
                      </div>
                      {d.phaseId !== 'SEC' && (
                        <div className="text-[10.5px] text-slate-400 max-w-[220px]">{d.radarNote}</div>
                      )}
                    </div>
                  );
                }}
              />
              <Bar dataKey="rainMm" radius={[3, 3, 0, 0]} name="rainMm">
                {hourlyData.map((entry, idx) => (
                  <Cell
                    key={`cell-${idx}`}
                    fill={entry.barColor}
                    stroke={entry.rainMm > 0.01 || entry.phaseId === 'NEIGE' || entry.phaseId === 'VERGLAS' ? entry.barStroke : 'none'}
                    strokeWidth={
                      entry.phaseId === 'NEIGE' || entry.phaseId === 'VERGLAS'
                        ? 2.2
                        : entry.rainMm > 0.01
                        ? 1
                        : 0
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

