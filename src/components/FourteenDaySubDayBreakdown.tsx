import React, { useMemo } from 'react';
import {
  DailyForecast,
  FourteenDayDayDetail,
  HourlyForecast,
} from '../types/weather';
import {
  classifyPrecipitationPhase,
  formatPrecipQuantity,
  PRECIP_PHASE_LEGEND,
  PrecipPhaseId,
  PrecipPhaseInfo,
  resolveCoherentPrecipRisk,
} from '../utils/precipitationPhase';
import { Clock, CloudRain, Snowflake, Wind } from 'lucide-react';

interface FourteenDaySubDayBreakdownProps {
  day: FourteenDayDayDetail;
  dailyForecast?: DailyForecast;
  altitudeM: number;
  isLightMode: boolean;
  formatTemp: (c: number) => string;
}

interface ResolvedSlot {
  key: string;
  label: string;
  shortLabel: string;
  tempC: number;
  rainMm: number;
  snowCm: number;
  probPct: number;
  windGustKmh: number;
  phase: PrecipPhaseInfo;
  isIndicative: boolean;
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

function buildIndicativeHourly(
  day: FourteenDayDayDetail,
  dailyForecast: DailyForecast | undefined,
  altitudeM: number,
  isLightMode: boolean
): ResolvedSlot[] {
  const tMin = day.dominantScenario.tempMin;
  const tMax = day.dominantScenario.tempMax;
  const totalRain = Math.max(0, day.dominantScenario.precipitationMm ?? 0);
  const totalSnowRaw = Math.max(0, dailyForecast?.snowfallCm ?? 0);
  const probPeak = Math.max(0, day.dominantScenario.precipitationProbPct ?? 0);
  const maxGust = Math.max(8, day.dominantScenario.windGustKmh ?? 22);

  // Subtle diurnal temperature wave (min around 05h, max around 15h)
  const rawWeights: number[] = [];
  for (let h = 0; h < 24; h++) {
    const precipWeight =
      totalRain > 0.05 || totalSnowRaw > 0.05
        ? Math.max(0.25, 0.5 + 0.5 * Math.sin(((h - 6) / 18) * Math.PI))
        : 0;
    rawWeights.push(precipWeight);
  }
  const weightSum = rawWeights.reduce((a, b) => a + b, 0) || 1;

  const slots: ResolvedSlot[] = [];
  for (let h = 0; h < 24; h++) {
    const wave = 0.5 - 0.5 * Math.cos(((h - 5) / 24) * 2 * Math.PI);
    const tempC = Number((tMin + (tMax - tMin) * wave).toFixed(1));
    const precipWeight = rawWeights[h];
    const normRain =
      totalRain > 0.05 ? Number(((totalRain * precipWeight) / weightSum).toFixed(2)) : 0;
    const normSnow =
      totalSnowRaw > 0.05 ? Number(((totalSnowRaw * precipWeight) / weightSum).toFixed(2)) : 0;
    const gust = Math.round(maxGust * (0.68 + 0.32 * wave));
    const probPct =
      probPeak > 0
        ? Math.round(Math.max(10, probPeak * (0.65 + 0.35 * Math.max(0, precipWeight))))
        : 0;

    const phase = classifyPrecipitationPhase({
      rainMm: normRain,
      snowfallCm: normSnow,
      temperature: tempC,
      humidity: normRain > 0 ? 88 : 65,
      stationAltitude: altitudeM,
      isotherm0Meters: dailyForecast?.isotherm0Meters,
      snowRainLimitMeters: dailyForecast?.snowRainLimitMeters,
      isDark: !isLightMode,
    });

    slots.push({
      key: `ind-${day.date}-${h}`,
      label: `${String(h).padStart(2, '0')}h`,
      shortLabel: `${String(h).padStart(2, '0')}h`,
      tempC,
      rainMm: normRain,
      snowCm: phase.estimatedSnowCm,
      probPct,
      windGustKmh: gust,
      phase,
      isIndicative: true,
    });
  }
  return slots;
}

function buildRealHourly(
  hourlyList: HourlyForecast[],
  altitudeM: number,
  isLightMode: boolean
): ResolvedSlot[] {
  return hourlyList.map((h, idx) => {
    const label = h.hourLabel || `${String(h.hourNumber ?? idx).padStart(2, '0')}h`;
    const rainMm = Math.max(0, Number(h.rainMm ?? 0), Number(h.precipitationMm ?? 0));
    const rawSnowCm = Math.max(0, Number(h.snowfallCm ?? 0));
    const phase = classifyPrecipitationPhase({
      rainMm,
      snowfallCm: rawSnowCm,
      temperature: h.temperature,
      dewPoint: h.dewPoint,
      wetBulbTemperature: h.wetBulbTemperature,
      humidity: h.humidity,
      weatherCode: h.weatherCode,
      stationAltitude: altitudeM,
      isotherm0Meters: h.isotherm0Meters,
      snowRainLimitMeters: h.snowRainLimitMeters,
      capeJkg: h.convectiveCape ?? h.capeJkg,
      liftedIndex: h.liftedIndex,
      isWarmLayerAloft:
        typeof h.isotherm0Meters === 'number' &&
        h.isotherm0Meters > altitudeM + 450 &&
        h.temperature <= 0.2 &&
        rawSnowCm <= 0.02 &&
        rainMm >= 0.05,
      isDark: !isLightMode,
    });

    return {
      key: `${h.time || label}-${idx}`,
      label,
      shortLabel: label,
      tempC: h.temperature,
      rainMm: Number(rainMm.toFixed(rainMm >= 1 ? 1 : 2)),
      snowCm: phase.estimatedSnowCm,
      probPct: Math.round(h.precipitationProbability ?? 0),
      windGustKmh: Math.round(h.windGust ?? h.windSpeed ?? 0),
      phase,
      isIndicative: false,
    };
  });
}

function aggregateToThreeHour(hourlySlots: ResolvedSlot[]): ResolvedSlot[] {
  const out: ResolvedSlot[] = [];
  for (let start = 0; start < 24; start += 3) {
    const chunk = hourlySlots.slice(start, start + 3);
    if (chunk.length === 0) continue;
    const end = Math.min(24, start + 3);
    const label = `${String(start).padStart(2, '0')}h–${String(end).padStart(2, '0')}h`;
    const shortLabel = `${String(start).padStart(2, '0')}h`;
    const avgTemp = Number(
      (chunk.reduce((s, c) => s + c.tempC, 0) / chunk.length).toFixed(1)
    );
    const sumRain = Number(chunk.reduce((s, c) => s + c.rainMm, 0).toFixed(1));
    const sumSnow = Number(chunk.reduce((s, c) => s + c.snowCm, 0).toFixed(1));
    const maxProb = chunk.reduce((m, c) => Math.max(m, c.probPct), 0);
    const maxGust = chunk.reduce((m, c) => Math.max(m, c.windGustKmh), 0);

    // Choose dominant phase with safety priority (verglas > grésil > neige > pluie-neige > pluie > sec)
    let dominant = chunk[0].phase;
    for (const item of chunk) {
      if (PHASE_PRIORITY[item.phase.id] > PHASE_PRIORITY[dominant.id]) {
        dominant = item.phase;
      }
    }

    out.push({
      key: `3h-${start}-${end}`,
      label,
      shortLabel,
      tempC: avgTemp,
      rainMm: sumRain,
      snowCm: sumSnow >= 0.05 ? sumSnow : 0,
      probPct: maxProb,
      windGustKmh: maxGust,
      phase: { ...dominant, estimatedSnowCm: sumSnow },
      isIndicative: chunk.every((c) => c.isIndicative),
    });
  }
  return out;
}

function reconcileHourlySlotsToDailyRain(
  hourlySlots: ResolvedSlot[],
  targetRainMm: number,
  altitudeM: number,
  dailyForecast: DailyForecast | undefined,
  isLightMode: boolean
): { slots: ResolvedSlot[]; adjustedSignificantly: boolean } {
  const targetRain = Math.max(0, Number(targetRainMm.toFixed(1)));
  const rawSum = hourlySlots.reduce((s, x) => s + Math.max(0, x.rainMm), 0);
  const diff = Math.abs(rawSum - targetRain);
  if (diff <= 0.3 || hourlySlots.length === 0) {
    return { slots: hourlySlots, adjustedSignificantly: false };
  }

  const adjustedSignificantly =
    targetRain >= 0.5 && (rawSum <= 0.05 || diff / Math.max(targetRain, rawSum) > 0.25);

  let nextRains: number[];
  if (targetRain < 0.05) {
    nextRains = hourlySlots.map(() => 0);
  } else if (rawSum > 0.05 && targetRain / rawSum <= 4) {
    const factor = targetRain / rawSum;
    nextRains = hourlySlots.map((x) => Math.max(0, x.rainMm) * factor);
  } else {
    const weights = hourlySlots.map((x, idx) => {
      const wave = 0.5 + 0.5 * Math.sin(((idx - 6) / 18) * Math.PI);
      const probW = Math.max(0, x.probPct / 100);
      const wetBoost = x.rainMm > 0.02 ? 1.5 : 0.25;
      return Math.max(0.05, wetBoost + probW * 0.9 + Math.max(0, wave) * 0.4);
    });
    const wSum = weights.reduce((a, b) => a + b, 0) || 1;
    nextRains = weights.map((w) => (targetRain * w) / wSum);
  }

  const rounded = nextRains.map((v) => Math.max(0, Math.round(v * 10) / 10));
  const roundedSum = rounded.reduce((a, b) => a + b, 0);
  const rem = Number((targetRain - roundedSum).toFixed(1));
  if (Math.abs(rem) >= 0.1 && targetRain >= 0.1) {
    let peakIdx = 0;
    for (let i = 1; i < rounded.length; i++) {
      if (rounded[i] > rounded[peakIdx]) peakIdx = i;
    }
    rounded[peakIdx] = Math.max(0, Number((rounded[peakIdx] + rem).toFixed(1)));
  }

  const reconciled = hourlySlots.map((slot, idx) => {
    const newRain = rounded[idx];
    const scaledSnow =
      newRain < 0.05
        ? 0
        : slot.rainMm > 0.05
        ? Math.max(0, slot.snowCm * (newRain / slot.rainMm))
        : 0;
    const phase = classifyPrecipitationPhase({
      rainMm: newRain,
      snowfallCm: scaledSnow,
      temperature: slot.tempC,
      humidity: newRain > 0.05 ? 88 : 65,
      stationAltitude: altitudeM,
      isotherm0Meters: dailyForecast?.isotherm0Meters,
      snowRainLimitMeters: dailyForecast?.snowRainLimitMeters,
      isDark: !isLightMode,
    });
    return {
      ...slot,
      rainMm: Number(newRain.toFixed(newRain >= 1 ? 1 : 2)),
      snowCm: phase.estimatedSnowCm,
      phase,
    };
  });

  return { slots: reconciled, adjustedSignificantly };
}

export const FourteenDaySubDayBreakdown: React.FC<FourteenDaySubDayBreakdownProps> = ({
  day,
  dailyForecast,
  altitudeM,
  isLightMode,
  formatTemp,
}) => {
  const isHourlyMode = day.dayIndex <= 4; // J+0 to J+4 (5 next days) -> heure par heure

  const { slots, isIndicative, adjustedToDailyTotal, totalSnowCm, totalRainMm, presentPhases } = useMemo(() => {
    const baseHourly =
      dailyForecast?.hourlyList && dailyForecast.hourlyList.length >= 12
        ? buildRealHourly(dailyForecast.hourlyList.slice(0, 24), altitudeM, isLightMode)
        : buildIndicativeHourly(day, dailyForecast, altitudeM, isLightMode);

    const targetRain = Math.max(0, day.dominantScenario.precipitationMm ?? 0);
    const { slots: reconciledHourly, adjustedSignificantly } = reconcileHourlySlotsToDailyRain(
      baseHourly,
      targetRain,
      altitudeM,
      dailyForecast,
      isLightMode
    );

    const finalSlots = isHourlyMode ? reconciledHourly : aggregateToThreeHour(reconciledHourly);
    const snowSum = Number(finalSlots.reduce((s, x) => s + x.snowCm, 0).toFixed(1));
    const rainSum = Number(finalSlots.reduce((s, x) => s + x.rainMm, 0).toFixed(1));
    const phases = new Set<PrecipPhaseId>();
    for (const s of finalSlots) {
      if (s.phase.id !== 'SEC') phases.add(s.phase.id);
    }

    return {
      slots: finalSlots,
      isIndicative: baseHourly.every((s) => s.isIndicative),
      adjustedToDailyTotal: adjustedSignificantly,
      totalSnowCm: snowSum,
      totalRainMm: rainSum,
      presentPhases: phases,
    };
  }, [day, dailyForecast, altitudeM, isLightMode, isHourlyMode]);

  const maxPrecipVisual = useMemo(() => {
    let m = 0.5;
    for (const s of slots) {
      const val = Math.max(s.rainMm, s.snowCm * 0.9);
      if (val > m) m = val;
    }
    return m;
  }, [slots]);

  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const cardCls = isLightMode
    ? 'bg-white border-slate-200'
    : 'bg-slate-900/60 border-slate-800';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  return (
    <div className={`rounded-xl border p-3.5 space-y-3 ${cardCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Clock className="h-4 w-4 text-sky-500 shrink-0" />
          <span className="text-xs font-bold">
            {isHourlyMode
              ? 'Détail heure par heure (24 créneaux)'
              : 'Détail toutes les 3 heures (8 créneaux)'}
          </span>
          {isIndicative && (
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                isLightMode
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-200'
              }`}
            >
              Courbe indicative
            </span>
          )}
          {!isIndicative && adjustedToDailyTotal && (
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                isLightMode
                  ? 'bg-sky-50 border-sky-200 text-sky-800'
                  : 'bg-sky-500/15 border-sky-500/30 text-sky-200'
              }`}
            >
              Répartition ajustée sur le cumul du jour
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          {totalRainMm >= 0.1 && (
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                isLightMode
                  ? 'bg-sky-50 border-sky-200 text-sky-800'
                  : 'bg-sky-500/15 border-sky-500/30 text-sky-200'
              }`}
            >
              <CloudRain className="h-3 w-3" />
              {totalRainMm.toFixed(1).replace('.', ',')} mm
            </span>
          )}
          {totalSnowCm >= 0.1 && (
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                isLightMode
                  ? 'bg-sky-100 border-sky-400 text-sky-900'
                  : 'bg-sky-100/20 border-sky-200/50 text-sky-50'
              }`}
            >
              <Snowflake className="h-3 w-3" />
              ~{totalSnowCm.toFixed(1).replace('.', ',')} cm de neige
            </span>
          )}
          {presentPhases.has('VERGLAS') && (
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-extrabold ${
                isLightMode
                  ? 'bg-rose-100 border-rose-500 text-rose-900'
                  : 'bg-rose-600/35 border-rose-400 text-rose-100'
              }`}
            >
              ⚠️ Verglas
            </span>
          )}
          {presentPhases.has('GRESIL') && (
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                isLightMode
                  ? 'bg-amber-100 border-amber-300 text-amber-800'
                  : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
              }`}
            >
              Grésil
            </span>
          )}
        </div>
      </div>

      {/* Mini histogramme coloré par type de précipitation */}
      <div className={`rounded-lg border p-2.5 ${borderCls} ${isLightMode ? 'bg-slate-50/70' : 'bg-slate-950/50'}`}>
        <div className="flex items-end gap-[3px] h-14">
          {slots.map((slot) => {
            const val = Math.max(slot.rainMm, slot.snowCm * 0.9);
            const heightPct = val > 0.01 ? Math.max(14, Math.round((val / maxPrecipVisual) * 100)) : 4;
            const fill = isLightMode ? slot.phase.barColorLight : slot.phase.barColorDark;
            const stroke = isLightMode ? slot.phase.barStrokeLight : slot.phase.barStrokeDark;
            const title = `${slot.label} · ${slot.phase.label} · ${formatTemp(slot.tempC)} · ${slot.rainMm} mm${
              slot.snowCm >= 0.1 ? ` / ~${slot.snowCm} cm neige` : ''
            }`;
            return (
              <div
                key={`bar-${slot.key}`}
                title={title}
                className="flex-1 flex flex-col items-center justify-end h-full min-w-[6px]"
              >
                <div
                  className="w-full rounded-t-sm transition-all duration-200"
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: fill,
                    border:
                      val > 0.01
                        ? `${slot.phase.id === 'NEIGE' || slot.phase.id === 'VERGLAS' ? 2 : 1}px solid ${stroke}`
                        : undefined,
                    boxShadow:
                      val > 0.01 && slot.phase.id === 'VERGLAS'
                        ? '0 0 8px rgba(244,63,94,0.65)'
                        : val > 0.01 && slot.phase.id === 'NEIGE'
                        ? '0 0 6px rgba(103,232,249,0.55)'
                        : undefined,
                  }}
                />
              </div>
            );
          })}
        </div>
        <div className={`mt-1.5 flex items-center justify-between text-[10px] ${mutedCls}`}>
          <span>{slots[0]?.shortLabel}</span>
          <span>{slots[Math.floor(slots.length / 2)]?.shortLabel}</span>
          <span>{slots[slots.length - 1]?.shortLabel}</span>
        </div>

        {/* Légende compacte des phases */}
        <div className={`mt-2 pt-2 border-t flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] ${borderCls} ${mutedCls}`}>
          {PRECIP_PHASE_LEGEND.map((item) => (
            <span key={item.id} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{
                  backgroundColor: isLightMode ? item.colorLight : item.colorDark,
                  border: `1px solid ${isLightMode ? item.strokeLight : item.strokeDark}`,
                }}
              />
              <span>{item.label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Grille horizontale déroulable des créneaux */}
      <div className="flex gap-2 overflow-x-auto pb-1.5">
        {slots.map((slot) => {
          const isPureSnow = slot.phase.id === 'NEIGE';
          const isVerglas = slot.phase.id === 'VERGLAS';
          const isSnow = isPureSnow || slot.phase.id === 'PLUIE_NEIGE';
          const isWet = slot.phase.id !== 'SEC';
          const badgeCls = isLightMode ? slot.phase.badgeLightCls : slot.phase.badgeDarkCls;
          const borderActive = isVerglas
            ? isLightMode
              ? 'border-rose-500 ring-1 ring-rose-400/40 bg-rose-50/90'
              : 'border-rose-400 ring-1 ring-rose-500/40 bg-rose-950/45'
            : isPureSnow
            ? isLightMode
              ? 'border-cyan-600 ring-1 ring-cyan-500/30 bg-cyan-50/70'
              : 'border-cyan-300/80 ring-1 ring-white/25 bg-cyan-950/40'
            : isWet
            ? isLightMode
              ? 'border-slate-300 bg-white'
              : 'border-slate-700 bg-slate-950/60'
            : `${borderCls} ${isLightMode ? 'bg-white' : 'bg-slate-950/60'}`;

          return (
            <div
              key={slot.key}
              className={`shrink-0 ${
                isHourlyMode ? 'w-[94px]' : 'flex-1 min-w-[118px]'
              } rounded-lg border p-2 flex flex-col justify-between gap-1.5 ${borderActive}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold tabular-nums">{slot.label}</span>
                <span className="text-xs font-extrabold tabular-nums">{formatTemp(slot.tempC)}</span>
              </div>

              <div className={`inline-flex items-center justify-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold truncate ${badgeCls}`}>
                {isVerglas && <span>⚠️</span>}
                {isPureSnow && <Snowflake className="h-2.5 w-2.5 shrink-0" />}
                <span className="truncate">{slot.phase.shortLabel}</span>
              </div>

              <div className="space-y-0.5 text-[10.5px] tabular-nums">
                {(() => {
                  const qty = formatPrecipQuantity(slot.phase, slot.rainMm);
                  const risk = resolveCoherentPrecipRisk(slot.probPct, slot.phase, slot.rainMm);
                  return (
                    <>
                      <div className="flex items-center justify-between gap-1">
                        <span className={`font-bold ${slot.phase.id === 'NEIGE' ? (isLightMode ? 'text-sky-800' : 'text-sky-100') : slot.phase.id === 'VERGLAS' ? (isLightMode ? 'text-rose-800' : 'text-rose-200') : mutedCls}`}>
                          {qty.primary}
                        </span>
                        {risk.pct >= 15 && (
                          <span className={`text-[9.5px] font-sans ${risk.toneCls}`}>
                            {risk.pct}%
                          </span>
                        )}
                      </div>
                      {qty.secondary && (
                        <div className={`text-[9.5px] font-sans ${mutedCls}`}>
                          {qty.secondary}
                        </div>
                      )}
                    </>
                  );
                })()}

                <div className={`flex items-center gap-1 text-[10px] ${mutedCls}`}>
                  <Wind className="h-2.5 w-2.5 shrink-0" />
                  <span>{slot.windGustKmh} km/h</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
