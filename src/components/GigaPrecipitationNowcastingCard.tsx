import React, { useMemo, useState } from 'react';
import {
  CloudRain,
  Clock,
  TrendingUp,
  Layers,
  Navigation,
  Zap,
  Waves,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Cell,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { LocationPoint, CurrentWeather, HourlyForecast, DailyForecast, NowcastingSlot } from '../types/weather';
import {
  classifyPrecipitationPhase,
  describePrecipVsLocalNormal,
  PRECIP_PHASE_LEGEND,
} from '../utils/precipitationPhase';
import { getNormalsForStation } from '../data/climateNormals';

interface GigaPrecipitationNowcastingCardProps {
  weather: CurrentWeather;
  station: LocationPoint;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
  seniorMode: boolean;
}

function getIntensityBarColor(rateMmH: number, slotBarColor?: string): string {
  if (slotBarColor && rateMmH >= 0.02) return slotBarColor;
  if (rateMmH >= 8.0) return '#e11d48'; // Violent / Orage
  if (rateMmH >= 3.5) return '#2563eb'; // Fort
  if (rateMmH >= 1.0) return '#0ea5e9'; // Modéré
  if (rateMmH >= 0.02) return '#7dd3fc'; // Bruine / Faible
  return '#64748b'; // Sec
}

function getIntensityBadgeText(rateMmH: number): string {
  if (rateMmH >= 20.0) return 'Extrême';
  if (rateMmH >= 8.0) return 'Violente';
  if (rateMmH >= 3.5) return 'Forte';
  if (rateMmH >= 1.0) return 'Modérée';
  if (rateMmH >= 0.1) return 'Faible';
  if (rateMmH >= 0.02) return 'Bruine';
  return 'Sec';
}

function formatDurationMinutes(minutes: number): string {
  if (minutes <= 0) return '0 min';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h00`;
}

export const GigaPrecipitationNowcastingCard: React.FC<GigaPrecipitationNowcastingCardProps> = ({
  weather,
  station,
  hourly,
  daily,
  seniorMode,
}) => {
  const [activeHorizon, setActiveHorizon] = useState<'3h' | '24h' | 'models'>('3h');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [showAll24Table, setShowAll24Table] = useState<boolean>(false);

  const nowcasting = weather.nowcasting3h;
  const currentPrecip = Number(Math.max(0, weather.precipitation || 0).toFixed(1));
  const allSlots = nowcasting?.slots || [];

  // Hour 1 (0..55 min, 12 x 5-min) and Hours 2–3 (60..180 min, 9 x 15-min)
  const slots5Min = useMemo(() => allSlots.filter((s) => s.minutes < 60), [allSlots]);
  const slots15Min = useMemo(() => allSlots.filter((s) => s.minutes >= 60), [allSlots]);

  const activeSelectedSlot: NowcastingSlot | null =
    selectedSlotIndex !== null && allSlots[selectedSlotIndex] ? allSlots[selectedSlotIndex] : null;

  const hasPrecip3h = Boolean(nowcasting?.hasPrecipitationIn3h);
  const maxProb3h = nowcasting?.maxProbability3hPct ?? Math.max(0, ...allSlots.map((s) => s.probabilityPct));
  const total3hMm = nowcasting?.totalAccumulation3hMm ?? Number(allSlots.reduce((sum, s) => sum + s.accumulatedMm, 0).toFixed(1));
  const rainDurationMin = nowcasting?.totalRainDurationMinutes ?? 0;
  const peakRate = nowcasting?.peakIntensityMmH ?? 0;
  const peakTime = nowcasting?.peakTimeFormatted ?? null;

  // Determine the clearest next-window KPI
  const windowSummary = useMemo(() => {
    if (!nowcasting) return { primary: 'Indisponible', secondary: 'Données en attente' };
    if (nowcasting.isRainingNow) {
      if (nowcasting.endTimeFormatted && (nowcasting.endMinuteOffset ?? 180) < 180) {
        return { primary: `Fin vers ${nowcasting.endTimeFormatted}`, secondary: `En cours · ~${formatDurationMinutes(rainDurationMin)}` };
      }
      return { primary: 'Pluie continue', secondary: 'Maintien probable sur 3h' };
    }
    if (nowcasting.hasPrecipitationIn3h && nowcasting.startTimeFormatted) {
      return {
        primary: `Vers ${nowcasting.startTimeFormatted}`,
        secondary: `Dans ${nowcasting.startMinuteOffset} min · ~${formatDurationMinutes(rainDurationMin)}`,
      };
    }
    if (maxProb3h >= 60) {
      return { primary: 'Bruine / pluie probable', secondary: `Risque max ${maxProb3h} %` };
    }
    if (maxProb3h >= 35) {
      return { primary: 'Ondées / bruine possibles', secondary: `Risque max ${maxProb3h} %` };
    }
    if (maxProb3h >= 20) {
      return { primary: 'Risque faible de bruine', secondary: `Risque max ${maxProb3h} %` };
    }
    return { primary: 'Sec sur 3h', secondary: `Risque max ${maxProb3h} %` };
  }, [nowcasting, rainDurationMin, maxProb3h]);

  // Chart data for 3-hour precipitation intensity + probability (phase-colored)
  const chart3hData = useMemo(
    () =>
      allSlots.map((s, idx) => ({
        idx,
        label: s.minutes === 0 ? 'Maint.' : s.timeLabel,
        minutes: s.minutes,
        rateMmH: s.rainRateMmH,
        accumulatedMm: s.accumulatedMm,
        snowfallCm: s.snowfallCm ?? 0,
        probabilityPct: s.probabilityPct,
        phase: s.microphysicsPhase,
        phaseId: s.precipPhaseId ?? 'SEC',
        barColor: s.barColor,
        barStroke: s.barStroke,
        temperature: s.temperature,
        wetBulbTemperature: s.wetBulbTemperature,
        radarDbz: s.radarDbz,
        radarSummary: s.radarSummary,
        windSpeedKmh: s.windSpeedKmh,
        windGustKmh: s.windGustKmh,
      })),
    [allSlots]
  );

  const maxChart3hRate = useMemo(
    () => Math.max(2, ...chart3hData.map((d) => d.rateMmH)),
    [chart3hData]
  );

  const boundary60Label = useMemo(() => {
    const slot60 = allSlots.find((s) => s.minutes === 60);
    return slot60?.timeLabel ?? null;
  }, [allSlots]);

  // Honest 24-hour breakdown derived strictly from hourly data with exact phase classification
  const hourly24hData = useMemo(
    () =>
      hourly.slice(0, 24).map((h, idx) => {
        const rawRain = Math.max(0, h.precipitationMm ?? h.rainMm ?? 0);
        const rainMm = rawRain >= 0.02 && rawRain < 0.1 ? Number(rawRain.toFixed(2)) : Number(rawRain.toFixed(1));
        const proba = Math.max(0, Math.min(100, Math.round(h.precipitationProbability ?? 0)));
        const hasWetCode = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(h.weatherCode);
        let durationMinutes = 0;
        if (typeof h.rainDurationMinutes === 'number' && rainMm >= 0.02) {
          durationMinutes = h.rainDurationMinutes;
        } else if (rainMm >= 5) {
          durationMinutes = 55;
        } else if (rainMm >= 2) {
          durationMinutes = 45;
        } else if (rainMm >= 0.8) {
          durationMinutes = 30;
        } else if (rainMm >= 0.25) {
          durationMinutes = 20;
        } else if (rainMm >= 0.02 || hasWetCode) {
          durationMinutes = 10;
        }

        const phaseInfo = classifyPrecipitationPhase({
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
          hour: idx === 0 ? 'Direct' : h.hourLabel,
          dayLabel: h.dayLabel || "Aujourd'hui",
          rainMm,
          snowCm: phaseInfo.estimatedSnowCm,
          durationMinutes,
          proba,
          temp: h.temperature,
          dewPoint: h.dewPoint,
          radarDbz: phaseInfo.radarDbz,
          radarNote: phaseInfo.radarNote,
          phaseId: phaseInfo.id,
          phaseLabel: phaseInfo.label,
          phaseShort: phaseInfo.shortLabel,
          barColor: phaseInfo.barColorDark,
          barStroke: phaseInfo.barStrokeDark,
          badgeCls: phaseInfo.badgeDarkCls,
        };
      }),
    [hourly, station.altitude]
  );

  const totalExpected24hMm = useMemo(
    () => Number(hourly24hData.reduce((acc, h) => acc + h.rainMm, 0).toFixed(1)),
    [hourly24hData]
  );
  const totalSnow24hCm = useMemo(
    () => Number(hourly24hData.reduce((acc, h) => acc + h.snowCm, 0).toFixed(1)),
    [hourly24hData]
  );
  const snowDominant24h = useMemo(() => {
    const snowH = hourly24hData.filter((h) => h.phaseId === 'NEIGE').length;
    const rainH = hourly24hData.filter((h) => h.phaseId === 'PLUIE').length;
    return totalSnow24hCm >= 0.1 && (snowH >= rainH || (snowH > 0 && totalSnow24hCm >= totalExpected24hMm * 0.4));
  }, [hourly24hData, totalSnow24hCm, totalExpected24hMm]);
  const localNormal24h = useMemo(() => {
    const now = new Date();
    const mIdx = now.getMonth();
    const daysInMonth = new Date(now.getFullYear(), mIdx + 1, 0).getDate();
    const normals = getNormalsForStation(
      station.id,
      station.latitude,
      station.altitude ?? 50,
      station.name,
      station.country
    );
    const curM = normals.monthly[mIdx];
    return describePrecipVsLocalNormal({
      total24hMm: totalExpected24hMm,
      totalSnow24hCm,
      monthlyNormalMm: curM?.precipitationMm ?? 60,
      daysInMonth,
      monthName: curM?.monthName ?? 'ce mois',
      stationName: station.name,
      isPredominantlySnow: snowDominant24h,
    });
  }, [station, totalExpected24hMm, totalSnow24hCm, snowDominant24h]);
  const totalRainMinutes24h = useMemo(
    () => hourly24hData.reduce((acc, h) => acc + h.durationMinutes, 0),
    [hourly24hData]
  );
  const maxProb24h = useMemo(
    () => hourly24hData.reduce((m, h) => Math.max(m, h.proba), 0),
    [hourly24hData]
  );
  const et0 = weather.altitudeMetrics?.evapotranspirationEt0 ?? daily[0]?.et0Mm ?? 0;
  const hydricBalance = Number((totalExpected24hMm - et0).toFixed(1));
  const visible24Rows = showAll24Table ? hourly24hData : hourly24hData.slice(0, 12);

  // Verdict tone
  const verdictTone =
    nowcasting?.isRainingNow || peakRate >= 3.5
      ? 'border-blue-300 dark:border-blue-500/40 bg-blue-50/70 dark:bg-blue-950/25'
      : hasPrecip3h
        ? 'border-cyan-300 dark:border-cyan-500/40 bg-cyan-50/60 dark:bg-cyan-950/20'
        : maxProb3h >= 20
          ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/60 dark:bg-amber-950/20'
          : 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50/60 dark:bg-emerald-950/20';

  const render3hTooltip = ({ active, payload }: any) => {
    if (!active || !payload || payload.length === 0) return null;
    const d = payload[0]?.payload;
    if (!d) return null;
    return (
      <div className="rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs text-slate-100 shadow-lg space-y-1 font-mono tabular-nums max-w-[240px]">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-1">
          <span className="font-sans font-semibold text-white">
            {d.label === 'Maint.' ? 'Maintenant (+0 min)' : `${d.label} (+${d.minutes} min)`}
          </span>
          <span className="font-sans text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-100">
            {d.phase}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="font-sans text-cyan-300">Intensité</span>
          <span className="font-bold">
            {d.rateMmH > 0 ? `${d.rateMmH} mm/h` : 'Sec (0 mm/h)'}
          </span>
        </div>
        {d.snowfallCm >= 0.05 && (
          <div className="flex justify-between gap-4 text-sky-100">
            <span className="font-sans">Neige estimée</span>
            <span className="font-bold">~{d.snowfallCm.toFixed(1).replace('.', ',')} cm</span>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <span className="font-sans text-slate-300">Probabilité</span>
          <span>{d.probabilityPct} %</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="font-sans text-slate-300">Signal radar</span>
          <span>{d.radarDbz > 0 ? `~${d.radarDbz} dBZ` : '—'}</span>
        </div>
        {d.temperature !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="font-sans text-slate-300">Air / Tw</span>
            <span>{d.temperature}°C{d.wetBulbTemperature !== undefined ? ` / ${d.wetBulbTemperature}°C` : ''}</span>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <span className="font-sans text-slate-300">Vent (raf.)</span>
          <span>{d.windSpeedKmh} ({d.windGustKmh}) km/h</span>
        </div>
        {d.radarSummary && d.phaseId !== 'SEC' && (
          <div className="font-sans text-[10.5px] text-slate-400 pt-1 border-t border-slate-800/80">
            {d.radarSummary}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      id="giga-precipitation-nowcasting-card"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-4 sm:p-6 shadow-sm space-y-5"
    >
      {/* Header & Horizon Switcher */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-50 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 shrink-0">
            <CloudRain className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className={`font-semibold text-slate-900 dark:text-white tracking-tight ${seniorMode ? 'text-xl' : 'text-base sm:text-lg'}`}>
              Prévisions de précipitations — 3 prochaines heures &amp; 24h
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {station.name}
              <span aria-hidden="true"> · </span>
              {nowcasting?.dataSourceLabel || 'Prévision locale 15 min + horaire'}
              {nowcasting?.referenceTimeFormatted && (
                <>
                  <span aria-hidden="true"> · </span>
                  Réf. {nowcasting.referenceTimeFormatted}
                </>
              )}
              {nowcasting?.reliabilityLevel && (
                <>
                  <span aria-hidden="true"> · </span>
                  Fiabilité : {nowcasting.reliabilityLevel}
                </>
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200 dark:border-slate-800 self-start lg:self-auto w-full lg:w-auto">
          <button
            id="tab-nowcast-3h"
            type="button"
            onClick={() => setActiveHorizon('3h')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
              activeHorizon === '3h'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            3 prochaines h
          </button>
          <button
            id="tab-nowcast-24h"
            type="button"
            onClick={() => setActiveHorizon('24h')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
              activeHorizon === '24h'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Détail 24h
          </button>
          <button
            id="tab-nowcast-models"
            type="button"
            onClick={() => setActiveHorizon('models')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
              activeHorizon === 'models'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Multi-modèles
          </button>
        </div>
      </div>

      {/* Executive Verdict Banner (Always visible for immediate comprehension) */}
      <div className={`rounded-xl border p-4 space-y-1.5 ${verdictTone}`}>
        <div className="flex items-start gap-2.5">
          {hasPrecip3h || nowcasting?.isRainingNow ? (
            <CloudRain className="h-5 w-5 text-cyan-700 dark:text-cyan-300 shrink-0 mt-0.5" />
          ) : maxProb3h >= 20 ? (
            <AlertTriangle className="h-5 w-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-snug">
              {nowcasting?.statusHeadline || 'Données de précipitations en cours de chargement'}
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
              {nowcasting?.statusSubtext || "Les prévisions détaillées à 5 et 15 minutes s'affichent dès la synchronisation avec les modèles."}
            </p>
          </div>
        </div>
      </div>

      {/* 4-Metric KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800">
        <div className="bg-slate-50 dark:bg-slate-950/90 px-3.5 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">En ce moment</div>
          <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {currentPrecip > 0 ? `${currentPrecip} mm/h` : 'Sec'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {currentPrecip > 0 ? `${getIntensityBadgeText(currentPrecip)} · ` : ''}
            Proba {allSlots[0]?.probabilityPct ?? 0} %
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-950/90 px-3.5 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Fenêtre sur 3h</div>
          <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-cyan-700 dark:text-cyan-300">
            {windowSummary.primary}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {windowSummary.secondary}
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-950/90 px-3.5 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Cumul prévu (3h)</div>
          <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {total3hMm} <span className="text-xs font-normal text-slate-500">mm</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {total3hMm} L/m² · {rainDurationMin > 0 ? `~${formatDurationMinutes(rainDurationMin)}` : '0 min de pluie'}
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-950/90 px-3.5 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Pic d'intensité</div>
          <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-blue-700 dark:text-blue-300">
            {peakRate > 0 ? `${peakRate} mm/h` : '0 mm/h'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {peakRate > 0 && peakTime ? `${getIntensityBadgeText(peakRate)} · vers ${peakTime}` : 'Aucun pic attendu'}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1 : 3 PROCHAINES HEURES (GRAPHIQUE + TIMELINE INTERACTIVE)            */}
      {/* ========================================================================= */}
      {activeHorizon === '3h' && (
        <div className="space-y-5">
          {/* Visual Intensity + Probability Chart */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                <span>Intensité (mm/h) et probabilité (%) sur 180 minutes</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                {PRECIP_PHASE_LEGEND.map((item) => (
                  <span key={item.id} className="inline-flex items-center gap-1">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.colorDark, border: `1px solid ${item.strokeDark}` }}
                    />
                    {item.label}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 border-t-2 border-dashed border-amber-500" /> Proba (%)</span>
              </div>
            </div>

            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chart3hData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.22} vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748b"
                    tick={{ fontSize: 10 }}
                    interval={1}
                    minTickGap={16}
                  />
                  <YAxis
                    yAxisId="rate"
                    stroke="#0891b2"
                    tick={{ fontSize: 10 }}
                    domain={[0, maxChart3hRate]}
                    unit=""
                  />
                  <YAxis
                    yAxisId="prob"
                    orientation="right"
                    stroke="#f59e0b"
                    tick={{ fontSize: 10 }}
                    domain={[0, 100]}
                    unit="%"
                  />
                  {boundary60Label && (
                    <ReferenceLine
                      yAxisId="rate"
                      x={boundary60Label}
                      stroke="#64748b"
                      strokeDasharray="3 3"
                      label={{ value: '+1h', position: 'top', fill: '#64748b', fontSize: 10 }}
                    />
                  )}
                  <Bar yAxisId="rate" dataKey="rateMmH" radius={[3, 3, 0, 0]} maxBarSize={20}>
                    {chart3hData.map((entry, idx) => (
                      <Cell
                        key={`cell-${idx}`}
                        fill={getIntensityBarColor(entry.rateMmH, entry.barColor)}
                        stroke={entry.rateMmH >= 0.02 && entry.barStroke ? entry.barStroke : 'none'}
                        strokeWidth={
                          entry.rateMmH >= 0.02
                            ? entry.phaseId === 'NEIGE' || entry.phaseId === 'VERGLAS' || entry.phaseId === 'GRELE'
                              ? 2.4
                              : 1.2
                            : 0
                        }
                      />
                    ))}
                  </Bar>
                  <Line
                    yAxisId="prob"
                    type="monotone"
                    dataKey="probabilityPct"
                    stroke="#f59e0b"
                    strokeWidth={1.8}
                    strokeDasharray="4 3"
                    dot={false}
                    activeDot={{ r: 3.5, fill: '#f59e0b' }}
                  />
                  <Tooltip content={render3hTooltip} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 0–55 min (5 min step) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                Prochaine heure (0 à 55 min · pas de 5 min)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Cliquez pour inspecter</span>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
              {slots5Min.map((slot, i) => {
                const isSelected = selectedSlotIndex === i;
                return (
                  <button
                    key={slot.minutes}
                    type="button"
                    onClick={() => setSelectedSlotIndex(isSelected ? null : i)}
                    className={`rounded-lg border p-2 text-center transition cursor-pointer flex flex-col items-center justify-between min-h-[72px] font-mono tabular-nums ${
                      isSelected ? 'ring-2 ring-cyan-500' : ''
                    } ${slot.colorClass}`}
                  >
                    <span className="text-[11px] font-semibold">{i === 0 ? 'Maint.' : slot.timeLabel}</span>
                    <span className="text-[11px] font-semibold leading-tight">
                      {(slot.snowfallCm ?? 0) >= 0.05
                        ? `~${(slot.snowfallCm ?? 0).toFixed(1)}`
                        : slot.rainRateMmH > 0
                        ? `${slot.rainRateMmH}`
                        : 'Sec'}
                    </span>
                    <span className="text-[10px] opacity-90 font-semibold">
                      {(slot.snowfallCm ?? 0) >= 0.05
                        ? 'cm neige'
                        : slot.precipPhaseId === 'VERGLAS'
                        ? 'Verglas'
                        : slot.precipPhaseId === 'GRELE'
                        ? 'Grêle'
                        : slot.precipPhaseId === 'ORAGE'
                        ? 'Orage'
                        : slot.precipPhaseId === 'GRESIL'
                        ? 'Grésil'
                        : slot.precipPhaseId === 'PLUIE_NEIGE'
                        ? 'Pluie-n.'
                        : slot.precipPhaseId === 'BRUINE'
                        ? 'Bruine'
                        : slot.rainRateMmH > 0
                        ? 'mm/h'
                        : `${slot.probabilityPct}%`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 60–180 min (15 min step, NO missing +60m!) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                Heures 2 et 3 (+1h à +3h · pas de 15 min)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{slots15Min.length} créneaux continus</span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5">
              {slots15Min.map((slot, i) => {
                const actualIdx = slots5Min.length + i;
                const isSelected = selectedSlotIndex === actualIdx;
                return (
                  <button
                    key={slot.minutes}
                    type="button"
                    onClick={() => setSelectedSlotIndex(isSelected ? null : actualIdx)}
                    className={`rounded-lg border p-2 text-center transition cursor-pointer flex flex-col items-center justify-between min-h-[74px] font-mono tabular-nums ${
                      isSelected ? 'ring-2 ring-blue-500' : ''
                    } ${slot.colorClass}`}
                  >
                    <span className="text-[11px] font-semibold">{slot.timeLabel}</span>
                    <span className="text-[11px] font-semibold leading-tight">
                      {slot.rainRateMmH > 0 ? `${slot.rainRateMmH} mm/h` : 'Sec'}
                    </span>
                    <span className="text-[10px] opacity-90 font-semibold">
                      {slot.precipPhaseId === 'VERGLAS'
                        ? 'Verglas'
                        : slot.precipPhaseId === 'GRELE'
                        ? 'Grêle'
                        : slot.precipPhaseId === 'ORAGE'
                        ? 'Orage'
                        : slot.precipPhaseId === 'GRESIL'
                        ? 'Grésil'
                        : slot.precipPhaseId === 'PLUIE_NEIGE'
                        ? 'Pluie-n.'
                        : slot.precipPhaseId === 'NEIGE'
                        ? 'Neige'
                        : slot.precipPhaseId === 'BRUINE'
                        ? 'Bruine'
                        : `${slot.probabilityPct}% · +${slot.minutes}m`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Slot Detail Inspector */}
          {activeSelectedSlot && (
            <div className="rounded-xl border border-cyan-400/60 bg-cyan-50/50 dark:bg-slate-950/90 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                <div>
                  <h5 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Créneau {activeSelectedSlot.timeLabel} (+{activeSelectedSlot.minutes} min)
                  </h5>
                  <p className="text-xs text-cyan-700 dark:text-cyan-300 mt-0.5">
                    {activeSelectedSlot.intensityLabel} · Phase : {activeSelectedSlot.microphysicsPhase}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSlotIndex(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
                  aria-label="Fermer le détail"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Intensité</span>
                  <span className="text-sm font-semibold text-cyan-700 dark:text-cyan-300">{activeSelectedSlot.rainRateMmH} mm/h</span>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Cumul sur le pas : {activeSelectedSlot.accumulatedMm} mm</span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Probabilité</span>
                  <span className="text-sm font-semibold text-amber-700 dark:text-amber-300">{activeSelectedSlot.probabilityPct} %</span>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    {activeSelectedSlot.rainRateMmH > 0 ? `Signal estimé : ${activeSelectedSlot.radarDbz} dBZ` : 'Pas de signal précipitant'}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Type &amp; épaisseur</span>
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{activeSelectedSlot.microphysicsPhase}</span>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    {(activeSelectedSlot.snowfallCm ?? 0) >= 0.05
                      ? `Neige : ~${(activeSelectedSlot.snowfallCm ?? 0).toFixed(1)} cm · `
                      : ''}
                    LPN : {nowcasting?.snowRainLimitMeters ?? '--'} m
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Vent &amp; thermique</span>
                  <span className="text-sm font-semibold text-teal-700 dark:text-teal-300">{activeSelectedSlot.windSpeedKmh} km/h</span>
                  <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">
                    Raf. {activeSelectedSlot.windGustKmh} km/h
                    {activeSelectedSlot.temperature !== undefined ? ` · ${activeSelectedSlot.temperature}°C` : ''}
                  </span>
                </div>
              </div>
              {activeSelectedSlot.radarSummary && activeSelectedSlot.precipPhaseId !== 'SEC' && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800 pt-2">
                  {activeSelectedSlot.radarSummary}
                </p>
              )}
            </div>
          )}

          {/* Honest Physical Analysis Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3.5 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-semibold">
                <Waves className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                <span>Nature des précipitations</span>
              </div>
              <div className="font-semibold text-cyan-700 dark:text-cyan-300">
                {nowcasting?.dominantPrecipType || 'Sec'}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {peakRate >= 4
                  ? 'Averses soutenues : ruissellement rapide possible localement.'
                  : peakRate >= 0.5
                    ? 'Pluie faible à modérée, humidification régulière.'
                    : peakRate >= 0.02
                      ? 'Bruine fine, crachin ou traces passagères.'
                      : maxProb3h >= 20
                        ? `Risque localisé de bruine ou d'ondée (${maxProb3h} %).`
                        : 'Aucune précipitation mesurable attendue.'}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3.5 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-semibold">
                <Navigation className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Déplacement estimé</span>
              </div>
              <div className="font-semibold text-blue-700 dark:text-blue-300 font-mono tabular-nums">
                {nowcasting?.cellVelocityKmh ?? 0} km/h · Flux {nowcasting?.cellDirectionLabel || 'var.'}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {nowcasting?.cellMovementSummary || 'Estimation basée sur le vent mesuré en surface.'}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3.5 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-semibold">
                <Zap className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>Instabilité &amp; orage</span>
              </div>
              <div className="font-semibold text-amber-700 dark:text-amber-300 font-mono tabular-nums">
                CAPE {nowcasting?.capeConvectiveJkg ?? 0} J/kg · LI {nowcasting?.liftedIndex ?? 3}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Risque de grêle : {nowcasting?.hailRiskPercent ?? 0} % · Isothermie : {nowcasting?.isothermieRisk ? 'possible' : 'faible/nul'}.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2 : DÉTAIL 24 HEURES (TOUTES LES 24 HEURES, DURÉES HONNÊTES)          */}
      {/* ========================================================================= */}
      {activeHorizon === '24h' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800">
            <div className="bg-slate-50 dark:bg-slate-950/90 p-3.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Cumul 24h</span>
              <span className="text-lg font-semibold font-mono tabular-nums text-cyan-700 dark:text-cyan-300 mt-0.5 block">
                {totalSnow24hCm >= 0.1 ? `~${totalSnow24hCm.toFixed(1).replace('.', ',')} cm` : `${totalExpected24hMm} mm`}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {totalSnow24hCm >= 0.1 ? `Éq. eau : ${totalExpected24hMm} mm` : `${totalExpected24hMm} litres / m²`}
              </span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950/90 p-3.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                {snowDominant24h ? 'Durée de neige estimée' : 'Durée de pluie estimée'}
              </span>
              <span className="text-lg font-semibold font-mono tabular-nums text-blue-700 dark:text-blue-300 mt-0.5 block">
                {formatDurationMinutes(totalRainMinutes24h)}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Sur les 24 prochaines h</span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950/90 p-3.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Probabilité max 24h</span>
              <span className="text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-0.5 block">{maxProb24h} %</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Risque horaire maximal</span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950/90 p-3.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Bilan hydrique (P - ET0)</span>
              <span className={`text-lg font-semibold font-mono tabular-nums mt-0.5 block ${hydricBalance >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                {hydricBalance > 0 ? `+${hydricBalance}` : hydricBalance} mm
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">ET0 : {et0.toFixed(1)} mm/j</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/75 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
              {localNormal24h.sentence}
            </span>
            <span className="rounded-md border border-cyan-300/60 dark:border-cyan-500/40 bg-cyan-50 dark:bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 dark:text-cyan-200 shrink-0">
              {localNormal24h.shortLabel} · ~{localNormal24h.dailyNormalMm} mm/j habituel
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-100">Chronologie 24h par type de précipitation &amp; probabilité (%)</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Ligne pointillée = %</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              {PRECIP_PHASE_LEGEND.map((item) => (
                <span key={item.id} className="inline-flex items-center gap-1">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: item.colorDark, border: `1px solid ${item.strokeDark}` }}
                  />
                  {item.label}
                </span>
              ))}
            </div>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={hourly24hData} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.22} vertical={false} />
                  <XAxis dataKey="hour" stroke="#64748b" tick={{ fontSize: 10 }} minTickGap={16} />
                  <YAxis yAxisId="rain" stroke="#0891b2" tick={{ fontSize: 10 }} />
                  <YAxis yAxisId="prob" orientation="right" stroke="#f59e0b" tick={{ fontSize: 10 }} domain={[0, 100]} unit="%" />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs text-slate-100 shadow-lg space-y-1 max-w-[230px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold">{d.hour}</span>
                            <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${d.badgeCls}`}>
                              {d.phaseLabel}
                            </span>
                          </div>
                          <div>Cumul : <strong>{d.rainMm} mm</strong> · Proba <strong>{d.proba}%</strong></div>
                          {d.snowCm >= 0.05 && (
                            <div className="text-sky-100 font-semibold">Neige : ~{d.snowCm.toFixed(1).replace('.', ',')} cm</div>
                          )}
                          <div className="text-[11px] text-slate-400">
                            {d.temp}°C{d.radarDbz > 0 ? ` · ~${d.radarDbz} dBZ` : ''}
                          </div>
                          {d.phaseId !== 'SEC' && (
                            <div className="text-[10.5px] text-slate-400">{d.radarNote}</div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Bar yAxisId="rain" dataKey="rainMm" radius={[3, 3, 0, 0]} maxBarSize={18}>
                    {hourly24hData.map((entry, idx) => (
                      <Cell
                        key={`h24-cell-${idx}`}
                        fill={entry.barColor}
                        stroke={entry.rainMm > 0.01 ? entry.barStroke : 'none'}
                        strokeWidth={entry.rainMm > 0.01 ? 1 : 0}
                      />
                    ))}
                  </Bar>
                  <Line yAxisId="prob" type="monotone" dataKey="proba" stroke="#f59e0b" strokeWidth={1.8} strokeDasharray="4 3" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70">
            <table className="w-full min-w-[540px] text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60">
                  <th className="py-2 pl-3.5 pr-2 font-medium">Créneau</th>
                  <th className="py-2 px-2 font-medium text-right">Cumul / neige</th>
                  <th className="py-2 px-2 font-medium text-right">Durée estimée</th>
                  <th className="py-2 px-2 font-medium text-right">Probabilité</th>
                  <th className="py-2 pl-2 pr-3.5 font-medium">Type &amp; radar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono tabular-nums">
                {visible24Rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-900/50">
                    <td className="py-2 pl-3.5 pr-2 font-semibold text-slate-900 dark:text-white">
                      {row.hour} <span className="font-sans text-[10px] font-normal text-slate-500">{idx === 0 ? '' : row.dayLabel === "Aujourd'hui" ? '' : `· ${row.dayLabel}`}</span>
                    </td>
                    <td className={`py-2 px-2 text-right font-semibold ${row.snowCm >= 0.05 ? 'text-sky-100' : row.rainMm > 0 ? 'text-cyan-700 dark:text-cyan-300' : 'text-slate-500 dark:text-slate-400'}`}>
                      {row.snowCm >= 0.05
                        ? `~${row.snowCm.toFixed(1).replace('.', ',')} cm (${row.rainMm} mm)`
                        : `${row.rainMm} mm`}
                    </td>
                    <td className="py-2 px-2 text-right text-slate-700 dark:text-slate-300">
                      {row.durationMinutes > 0 ? `${row.durationMinutes} min` : '0 min'}
                    </td>
                    <td className={`py-2 px-2 text-right ${row.proba >= 20 ? 'text-amber-700 dark:text-amber-300 font-semibold' : 'text-slate-500 dark:text-slate-400'}`}>
                      {row.proba} %
                    </td>
                    <td className="py-2 pl-2 pr-3.5 font-sans">
                      {row.phaseId !== 'SEC' ? (
                        <span className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-[10.5px] font-semibold ${row.badgeCls}`}>
                          <span className="h-2 w-2 rounded-sm shrink-0" style={{ backgroundColor: row.barColor }} />
                          {row.phaseLabel}
                          {row.radarDbz > 0 ? ` · ~${row.radarDbz} dBZ` : ''}
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          {row.proba >= 35 ? 'Ondée / bruine possible' : row.proba >= 20 ? 'Risque faible de bruine' : 'Sec'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {hourly24hData.length > 12 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setShowAll24Table((v) => !v)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 transition cursor-pointer"
              >
                {showAll24Table ? 'Réduire aux 12 prochaines heures' : 'Afficher les 24 heures complètes'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3 : COMPARATIF MULTI-MODÈLES RÉEL (SANS VALEURS INVENTÉES)            */}
      {/* ========================================================================= */}
      {activeHorizon === 'models' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-4 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <Layers className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <span>Consensus multi-modèles sur 3 heures</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {nowcasting?.multiModelComparison?.consensusSummary || 'Comparatif en attente de synchronisation.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                name: 'AROME / Météo-France',
                meta: 'Haute résolution · 1,3 km',
                onset: nowcasting?.multiModelComparison?.aromeOnsetFormatted,
                total: nowcasting?.multiModelComparison?.arome3hTotalMm,
                desc: 'Référence maille fine pour les averses locales, les orages et le relief français.',
              },
              {
                name: 'ECMWF IFS',
                meta: 'CEPMMT Europe · 9–25 km',
                onset: nowcasting?.multiModelComparison?.ecmwfOnsetFormatted,
                total: nowcasting?.multiModelComparison?.ecmwf3hTotalMm,
                desc: 'Modèle européen de référence pour les fronts organisés et la synoptique.',
              },
              {
                name: 'NOAA GFS',
                meta: 'Global américain · 13–25 km',
                onset: nowcasting?.multiModelComparison?.gfsOnsetFormatted,
                total: nowcasting?.multiModelComparison?.gfs3hTotalMm,
                desc: "Utile pour évaluer la divergence d'ensemble à court terme.",
              },
            ].map((m) => (
              <div
                key={m.name}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/80 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{m.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{m.meta}</div>
                </div>

                <div className="space-y-2 font-mono tabular-nums">
                  <div>
                    <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Début estimé</span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {m.onset || 'Non disponible'}
                    </span>
                  </div>
                  <div>
                    <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400 block">Cumul réel prévu sur 3h</span>
                    <span className="text-xl font-semibold text-cyan-700 dark:text-cyan-300">
                      {typeof m.total === 'number' ? `${m.total} mm` : '—'}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2">
                  {m.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
