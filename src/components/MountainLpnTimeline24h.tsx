import React, { useMemo, useState } from 'react';
import { CloudRain, Snowflake, Thermometer, TrendingDown, TrendingUp, Wind, Eye, Sun } from 'lucide-react';
import { MountainTelemetrySnapshot, Timeline24hSlot } from '../types/mountain';

interface MountainLpnTimeline24hProps {
  snapshot: MountainTelemetrySnapshot;
  isLightMode?: boolean;
}

type PeriodFilter = 'ALL' | 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';

function getHourFromSlot(slot: Timeline24hSlot): number {
  const m = slot.slotLabel.match(/^(\d{1,2})/);
  if (m) return Number(m[1]);
  const d = new Date(slot.isoTime);
  return Number.isFinite(d.getTime()) ? d.getHours() : 0;
}

function classifyPeriod(h: number): Exclude<PeriodFilter, 'ALL'> {
  if (h >= 6 && h < 12) return 'MORNING';
  if (h >= 12 && h < 18) return 'AFTERNOON';
  if (h >= 18 && h < 23) return 'EVENING';
  return 'NIGHT';
}

export const MountainLpnTimeline24h: React.FC<MountainLpnTimeline24hProps> = ({
  snapshot,
  isLightMode = false,
}) => {
  const slots = snapshot.timeline24h || [];
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('ALL');

  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/90';
  const cardCls = isLightMode ? 'bg-white border-slate-200 shadow-sm' : 'bg-[#0b1324] border-slate-800/90';
  const subCardCls = isLightMode ? 'bg-slate-50 border-slate-200/90' : 'bg-slate-900/65 border-slate-800/80';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const summary = useMemo(() => {
    const validLpn = slots
      .map((s, idx) => ({ idx, val: s.lpnM, label: s.slotLabel }))
      .filter((x): x is { idx: number; val: number; label: string } => x.val !== null);

    if (validLpn.length === 0) {
      return null;
    }

    let minItem = validLpn[0];
    let maxItem = validLpn[0];
    for (const item of validLpn) {
      if (item.val < minItem.val) minItem = item;
      if (item.val > maxItem.val) maxItem = item;
    }

    const first = validLpn[0].val;
    const last = validLpn[validLpn.length - 1].val;
    const delta = last - first;
    const trendKind: 'up' | 'down' | 'flat' =
      delta >= 120 ? 'up' : delta <= -120 ? 'down' : 'flat';
    const trendLabel =
      trendKind === 'down'
        ? `En baisse (-${Math.abs(delta)} m sur 24 h)`
        : trendKind === 'up'
        ? `En hausse (+${delta} m sur 24 h)`
        : `Stable (±${Math.abs(delta)} m)`;

    const totalSnowPeakCm = Number(
      slots.reduce((acc, s) => acc + (s.snowfallPeakCm ?? s.snowfallCm ?? 0), 0).toFixed(1)
    );
    const totalSnowMidCm = Number(
      slots.reduce((acc, s) => acc + (s.snowfallMidCm ?? 0), 0).toFixed(1)
    );
    const totalSnowBaseCm = Number(
      slots.reduce((acc, s) => acc + (s.snowfallBaseCm ?? 0), 0).toFixed(1)
    );
    const totalRainPeakMm = Number(
      slots.reduce((acc, s) => acc + (s.rainPeakMm ?? 0), 0).toFixed(1)
    );
    const totalRainMidMm = Number(
      slots.reduce((acc, s) => acc + (s.rainMidMm ?? 0), 0).toFixed(1)
    );
    const totalRainBaseMm = Number(
      slots.reduce((acc, s) => acc + (s.rainBaseMm ?? s.precipMm ?? 0), 0).toFixed(1)
    );
    const totalPrecipMm = Number(
      slots.reduce((acc, s) => acc + (s.precipMm ?? 0), 0).toFixed(1)
    );
    const wetHours = slots.filter((s) => (s.precipMm ?? 0) >= 0.1 || (s.snowfallCm ?? 0) >= 0.1).length;

    const altBase = snapshot.resort.altitudeBase;
    const altPeak = snapshot.resort.altitudePeak;

    let domainVerdict = `Neige possible sur tout le domaine (LPN max ${maxItem.val} m)`;
    if (minItem.val > altPeak) {
      domainVerdict = `Limite pluie-neige au-dessus des sommets toute la journée (> ${altPeak} m)`;
    } else if (maxItem.val > altBase && minItem.val <= altBase) {
      domainVerdict = `Fluctuation en cours de journée entre bas de station et mi-pente`;
    } else if (minItem.val > altBase) {
      domainVerdict = `Transition pluie/neige sur le haut du domaine (> ${minItem.val} m)`;
    }

    return {
      minItem,
      maxItem,
      trendKind,
      trendLabel,
      totalSnowCm: totalSnowPeakCm,
      totalSnowMidCm,
      totalSnowBaseCm,
      totalRainPeakMm,
      totalRainMidMm,
      totalRainBaseMm,
      totalPrecipMm,
      wetHours,
      domainVerdict,
    };
  }, [slots, snapshot.resort.altitudeBase, snapshot.resort.altitudePeak]);

  const safeIdx = slots.length > 0 ? Math.max(0, Math.min(slots.length - 1, selectedIdx)) : 0;
  const activeSlot = slots[safeIdx] || null;

  // Geometry for SVG chart (760 x 230)
  const chart = useMemo(() => {
    if (slots.length === 0) return null;
    const W = 760;
    const H = 230;
    const padL = 52;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const altVals: number[] = [
      snapshot.resort.altitudeBase,
      snapshot.resort.altitudePeak,
    ];
    for (const s of slots) {
      if (s.lpnM !== null) altVals.push(s.lpnM);
      if (s.isoZeroM !== null) altVals.push(s.isoZeroM);
      if (s.ltnM !== null && s.ltnM !== undefined) altVals.push(s.ltnM);
      if (s.wetBulbZeroM !== null && s.wetBulbZeroM !== undefined) altVals.push(s.wetBulbZeroM);
    }

    const rawMin = Math.min(...altVals);
    const rawMax = Math.max(...altVals);
    const yMin = Math.max(0, Math.floor((rawMin - 180) / 200) * 200);
    const yMax = Math.ceil((rawMax + 180) / 200) * 200;
    const ySpan = Math.max(400, yMax - yMin);

    const xAt = (i: number) =>
      slots.length <= 1 ? padL + plotW / 2 : padL + (i / (slots.length - 1)) * plotW;
    const yAt = (altM: number) => padT + ((yMax - altM) / ySpan) * plotH;

    const buildPath = (extractor: (s: Timeline24hSlot) => number | null | undefined) => {
      let d = '';
      slots.forEach((s, i) => {
        const v = extractor(s);
        if (v === null || v === undefined) return;
        const x = xAt(i).toFixed(1);
        const y = yAt(v).toFixed(1);
        d += d === '' ? `M ${x} ${y}` : ` L ${x} ${y}`;
      });
      return d;
    };

    const maxPrecip = Math.max(
      2,
      ...slots.map((s) => Math.max(s.precipMm ?? 0, s.snowfallCm ?? 0))
    );

    const yTicks: number[] = [];
    const step = ySpan > 1600 ? 400 : 200;
    for (let z = yMin; z <= yMax; z += step) {
      yTicks.push(z);
    }

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      yMin,
      yMax,
      xAt,
      yAt,
      yTicks,
      maxPrecip,
      lpnPath: buildPath((s) => s.lpnM),
      isoPath: buildPath((s) => s.isoZeroM),
      twPath: buildPath((s) => s.wetBulbZeroM),
      ltnPath: buildPath((s) => s.ltnM),
    };
  }, [slots, snapshot.resort.altitudeBase, snapshot.resort.altitudePeak]);

  const filteredIndexedSlots = useMemo(() => {
    return slots
      .map((s, idx) => ({ s, idx, hour: getHourFromSlot(s) }))
      .filter((item) => periodFilter === 'ALL' || classifyPeriod(item.hour) === periodFilter);
  }, [slots, periodFilter]);

  return (
    <section className={`rounded-xl border ${cardCls} overflow-hidden`}>
      {/* Header */}
      <div className={`px-5 py-4 border-b ${borderCls} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
            <Thermometer className="h-4 w-4" />
            <span>Évolution horaire 24 h · Limite Pluie-Neige &amp; Isotherme 0 °C</span>
          </div>
          <h3 className="text-base sm:text-lg font-bold mt-0.5">
            Progression heure par heure de la limite pluie-neige sur la journée
          </h3>
          {summary && (
            <p className={`text-xs ${mutedCls} mt-0.5`}>
              {summary.domainVerdict}
            </p>
          )}
        </div>

        {/* Summary KPI strip */}
        {summary && (
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <div className={`rounded-lg border ${subCardCls} px-3 py-1.5`}>
              <span className={mutedCls}>LPN 24 h : </span>
              <strong className="text-orange-400">
                {summary.minItem.val}–{summary.maxItem.val} m
              </strong>
              <span className={`ml-1.5 text-[11px] ${mutedCls}`}>
                (min {summary.minItem.label} · max {summary.maxItem.label})
              </span>
            </div>
            <div className={`rounded-lg border ${subCardCls} px-3 py-1.5 flex items-center gap-1.5`}>
              {summary.trendKind === 'down' ? (
                <TrendingDown className="h-3.5 w-3.5 text-sky-400" />
              ) : summary.trendKind === 'up' ? (
                <TrendingUp className="h-3.5 w-3.5 text-amber-400" />
              ) : null}
              <span className="font-semibold">{summary.trendLabel}</span>
            </div>
            <div className={`rounded-lg border ${subCardCls} px-3 py-1.5 font-mono`}>
              {summary.totalSnowCm >= 0.2 || summary.totalRainBaseMm >= 0.2 || summary.totalPrecipMm >= 0.2 ? (
                <span className="font-semibold">
                  <span className={summary.totalSnowCm >= 0.2 ? 'text-sky-400' : 'text-blue-400'}>
                    Haut {summary.totalSnowCm >= 0.2 ? `+${summary.totalSnowCm} cm` : `${summary.totalRainPeakMm || summary.totalPrecipMm} mm`}
                    {summary.totalSnowCm >= 0.2 && summary.totalRainPeakMm >= 0.2 ? `/${summary.totalRainPeakMm}mm` : ''}
                  </span>
                  <span className={mutedCls}> · </span>
                  <span className={summary.totalSnowMidCm >= 0.2 && summary.totalRainMidMm >= 0.2 ? 'text-amber-400' : summary.totalSnowMidCm >= 0.2 ? 'text-sky-400' : 'text-blue-400'}>
                    Mil. {summary.totalSnowMidCm >= 0.2 ? `+${summary.totalSnowMidCm} cm` : `${summary.totalRainMidMm} mm`}
                    {summary.totalSnowMidCm >= 0.2 && summary.totalRainMidMm >= 0.2 ? `/${summary.totalRainMidMm}mm` : ''}
                  </span>
                  <span className={mutedCls}> · </span>
                  <span className={summary.totalSnowBaseCm >= 0.2 && summary.totalRainBaseMm >= 0.2 ? 'text-amber-400' : summary.totalSnowBaseCm >= 0.2 ? 'text-sky-400' : 'text-blue-400'}>
                    Bas {summary.totalSnowBaseCm >= 0.2 ? `+${summary.totalSnowBaseCm} cm` : `${summary.totalRainBaseMm} mm`}
                    {summary.totalSnowBaseCm >= 0.2 && summary.totalRainBaseMm >= 0.2 ? `/${summary.totalRainBaseMm}mm` : ''}
                  </span>
                  <span className={`ml-1.5 font-sans text-[11px] ${mutedCls}`}>({summary.wetHours} h)</span>
                </span>
              ) : (
                <span className={mutedCls}>Temps sec (0 mm)</span>
              )}
            </div>
          </div>
        )}
      </div>

      {slots.length === 0 || !chart ? (
        <div className={`p-5 text-xs ${mutedCls}`}>Prévision horaire 24 h non disponible.</div>
      ) : (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Interactive SVG Chart */}
          <div className={`rounded-xl border ${subCardCls} p-3 sm:p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] tabular-nums">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-semibold text-orange-400">
                  <span className="h-0.5 w-4 bg-orange-400 inline-block" />
                  Limite pluie-neige (LPN)
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-400">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-indigo-400 inline-block" />
                  Tenue au sol (LTN)
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-400">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-cyan-400 inline-block" />
                  Iso 0 °C
                </span>
                <span className={`inline-flex items-center gap-1.5 ${mutedCls}`}>
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/20 border border-emerald-500/40 inline-block" />
                  Domaine ({snapshot.resort.altitudeBase}–{snapshot.resort.altitudePeak} m)
                </span>
              </div>
              <span className={mutedCls}>Survolez ou touchez une heure pour détailler</span>
            </div>

            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${chart.W} ${chart.H}`}
                className="w-full h-[210px] sm:h-[235px] select-none touch-pan-y"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = ((e.clientX - rect.left) / rect.width) * chart.W;
                  const frac = Math.max(0, Math.min(1, (relX - chart.padL) / chart.plotW));
                  const idx = Math.round(frac * (slots.length - 1));
                  if (idx !== safeIdx) setSelectedIdx(idx);
                }}
              >
                {/* Resort altitude band */}
                {(() => {
                  const yTop = Math.max(chart.padT, chart.yAt(snapshot.resort.altitudePeak));
                  const yBot = Math.min(chart.H - chart.padB, chart.yAt(snapshot.resort.altitudeBase));
                  const hBand = Math.max(0, yBot - yTop);
                  return (
                    <rect
                      x={chart.padL}
                      y={yTop}
                      width={chart.plotW}
                      height={hBand}
                      fill={isLightMode ? 'rgba(16,185,129,0.09)' : 'rgba(16,185,129,0.12)'}
                    />
                  );
                })()}

                {/* Horizontal Y ticks */}
                {chart.yTicks.map((alt) => {
                  const y = chart.yAt(alt);
                  return (
                    <g key={alt}>
                      <line
                        x1={chart.padL}
                        y1={y}
                        x2={chart.W - chart.padR}
                        y2={y}
                        stroke={isLightMode ? 'rgba(148,163,184,0.3)' : 'rgba(51,65,85,0.55)'}
                        strokeWidth={1}
                        strokeDasharray="3 3"
                      />
                      <text
                        x={chart.padL - 6}
                        y={y + 3.5}
                        textAnchor="end"
                        fontSize="10"
                        fill={isLightMode ? '#475569' : '#94a3b8'}
                      >
                        {alt}m
                      </text>
                    </g>
                  );
                })}

                {/* Resort top & base reference labels */}
                <line
                  x1={chart.padL}
                  y1={chart.yAt(snapshot.resort.altitudePeak)}
                  x2={chart.W - chart.padR}
                  y2={chart.yAt(snapshot.resort.altitudePeak)}
                  stroke="rgba(16,185,129,0.5)"
                  strokeWidth={1}
                />
                <line
                  x1={chart.padL}
                  y1={chart.yAt(snapshot.resort.altitudeBase)}
                  x2={chart.W - chart.padR}
                  y2={chart.yAt(snapshot.resort.altitudeBase)}
                  stroke="rgba(16,185,129,0.5)"
                  strokeWidth={1}
                />

                {/* Hourly precipitation / snowfall bars at bottom */}
                {slots.map((s, i) => {
                  const precip = s.precipMm ?? 0;
                  const snow = s.snowfallCm ?? 0;
                  const metric = Math.max(precip, snow);
                  if (metric < 0.08) return null;
                  const barH = Math.max(5, Math.min(chart.plotH * 0.34, (metric / chart.maxPrecip) * chart.plotH * 0.34));
                  const barW = Math.max(6, chart.plotW / Math.max(24, slots.length) - 4);
                  const x = chart.xAt(i) - barW / 2;
                  const y = chart.H - chart.padB - barH;
                  const isSnow = snow >= 0.08 || (s.lpnM !== null && s.lpnM <= snapshot.resort.altitudePeak);
                  return (
                    <rect
                      key={`bar-${s.isoTime}`}
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={2}
                      fill={isSnow ? 'rgba(217,70,239,0.52)' : 'rgba(56,189,248,0.45)'}
                    />
                  );
                })}

                {/* Curves: Iso 0°C, LTN, LPN */}
                {chart.isoPath && (
                  <path
                    d={chart.isoPath}
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                  />
                )}
                {chart.ltnPath && (
                  <path
                    d={chart.ltnPath}
                    fill="none"
                    stroke="#818cf8"
                    strokeWidth={1.75}
                    strokeDasharray="3 3"
                  />
                )}
                {chart.lpnPath && (
                  <path
                    d={chart.lpnPath}
                    fill="none"
                    stroke="#f97316"
                    strokeWidth={2.75}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}

                {/* Highlight dots on precipitation slots + selected crosshair */}
                {slots.map((s, i) => {
                  const x = chart.xAt(i);
                  const isSel = i === safeIdx;
                  const hasSnow = (s.snowfallCm ?? 0) >= 0.1;
                  return (
                    <g key={`pt-${s.isoTime}`} className="cursor-pointer" onClick={() => setSelectedIdx(i)}>
                      {/* Invisible wider click target */}
                      <rect
                        x={x - chart.plotW / (slots.length * 2)}
                        y={chart.padT}
                        width={chart.plotW / slots.length}
                        height={chart.plotH}
                        fill="transparent"
                      />
                      {isSel && (
                        <line
                          x1={x}
                          y1={chart.padT}
                          x2={x}
                          y2={chart.H - chart.padB}
                          stroke={isLightMode ? '#0284c7' : '#38bdf8'}
                          strokeWidth={1.5}
                          strokeDasharray="2 2"
                        />
                      )}
                      {s.lpnM !== null && (hasSnow || isSel) && (
                        <circle
                          cx={x}
                          cy={chart.yAt(s.lpnM)}
                          r={isSel ? 5 : 3.2}
                          fill={hasSnow ? '#e879f9' : '#f97316'}
                          stroke="#fff"
                          strokeWidth={isSel ? 2 : 1.2}
                        />
                      )}
                      {s.isoZeroM !== null && isSel && (
                        <circle
                          cx={x}
                          cy={chart.yAt(s.isoZeroM)}
                          r={4}
                          fill="#22d3ee"
                          stroke="#fff"
                          strokeWidth={1.5}
                        />
                      )}
                      {/* X axis every 3h */}
                      {(i % 3 === 0 || i === slots.length - 1) && (
                        <text
                          x={x}
                          y={chart.H - 8}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight={isSel ? '700' : '500'}
                          fill={isSel ? '#38bdf8' : isLightMode ? '#475569' : '#94a3b8'}
                        >
                          {s.slotLabel}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Active Hour Detailed Inspector Bar */}
            {activeSlot && (
              <div
                className={`mt-2.5 rounded-lg border ${borderCls} ${
                  isLightMode ? 'bg-white' : 'bg-slate-950/75'
                } px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="px-2 py-0.5 rounded bg-sky-600 text-white font-bold">
                    {safeIdx === 0 ? `${activeSlot.slotLabel} (actuel)` : activeSlot.slotLabel}
                  </span>
                  <span>
                    LPN :{' '}
                    <strong className="text-orange-400">
                      {activeSlot.lpnM !== null ? `${activeSlot.lpnM} m` : 'N/D'}
                    </strong>
                  </span>
                  <span>
                    Tenue sol :{' '}
                    <strong className="text-indigo-400">
                      {activeSlot.ltnM != null ? `${activeSlot.ltnM} m` : 'N/D'}
                    </strong>
                  </span>
                  <span>
                    Tw = 0 :{' '}
                    <strong>
                      {activeSlot.wetBulbZeroM != null ? `${activeSlot.wetBulbZeroM} m` : 'N/D'}
                    </strong>
                  </span>
                  <span>
                    Iso 0 °C :{' '}
                    <strong className="text-cyan-400">
                      {activeSlot.isoZeroM !== null ? `${activeSlot.isoZeroM} m` : 'N/D'}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span>
                    T° bas / mil. / som. :{' '}
                    <strong>
                      {activeSlot.tempBaseC ?? '—'}° / {activeSlot.tempMidC ?? '—'}° / {activeSlot.tempPeakC ?? '—'}°
                    </strong>
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1.5 font-mono">
                    {((activeSlot.snowfallPeakCm ?? activeSlot.snowfallCm ?? 0) >= 0.1 ||
                      (activeSlot.precipMm ?? 0) >= 0.1) ? (
                      <>
                        {(activeSlot.snowfallPeakCm ?? activeSlot.snowfallCm ?? 0) >= 0.1 ? (
                          <Snowflake className="h-3.5 w-3.5 text-fuchsia-400" />
                        ) : (
                          <CloudRain className="h-3.5 w-3.5 text-sky-400" />
                        )}
                        <span className="text-sky-400 font-bold">
                          Haut {(activeSlot.snowfallPeakCm ?? activeSlot.snowfallCm ?? 0) >= 0.1
                            ? `+${activeSlot.snowfallPeakCm ?? activeSlot.snowfallCm} cm`
                            : `${activeSlot.rainPeakMm ?? activeSlot.precipMm ?? 0} mm`}
                          {(activeSlot.snowfallPeakCm ?? activeSlot.snowfallCm ?? 0) >= 0.1 && (activeSlot.rainPeakMm ?? 0) >= 0.1
                            ? `/${activeSlot.rainPeakMm}mm`
                            : ''}
                        </span>
                        <span className={mutedCls}>·</span>
                        <span className={(activeSlot.snowfallMidCm ?? 0) >= 0.1 && (activeSlot.rainMidMm ?? 0) >= 0.1 ? 'text-amber-400' : (activeSlot.snowfallMidCm ?? 0) >= 0.1 ? 'text-sky-400' : 'text-blue-400'}>
                          Mil. {(activeSlot.snowfallMidCm ?? 0) >= 0.1
                            ? `+${activeSlot.snowfallMidCm} cm`
                            : `${activeSlot.rainMidMm ?? 0} mm`}
                          {(activeSlot.snowfallMidCm ?? 0) >= 0.1 && (activeSlot.rainMidMm ?? 0) >= 0.1
                            ? `/${activeSlot.rainMidMm}mm`
                            : ''}
                        </span>
                        <span className={mutedCls}>·</span>
                        <span className={(activeSlot.snowfallBaseCm ?? 0) >= 0.1 && (activeSlot.rainBaseMm ?? 0) >= 0.1 ? 'text-amber-400' : (activeSlot.snowfallBaseCm ?? 0) >= 0.1 ? 'text-sky-400' : 'text-blue-400'}>
                          Bas {(activeSlot.snowfallBaseCm ?? 0) >= 0.1
                            ? `+${activeSlot.snowfallBaseCm} cm`
                            : `${activeSlot.rainBaseMm ?? activeSlot.precipMm ?? 0} mm`}
                          {(activeSlot.snowfallBaseCm ?? 0) >= 0.1 && (activeSlot.rainBaseMm ?? 0) >= 0.1
                            ? `/${activeSlot.rainBaseMm}mm`
                            : ''}
                        </span>
                      </>
                    ) : (
                      <span className={mutedCls}>Sec (0 mm)</span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Wind className="h-3.5 w-3.5 text-sky-400" />
                    <span>
                      {activeSlot.windPeakKmh ?? '—'} km/h
                      {activeSlot.windGustKmh ? ` (raf. ${activeSlot.windGustKmh})` : ''}
                    </span>
                  </span>
                  {activeSlot.visibilityM != null && (
                    <span className={`inline-flex items-center gap-1 ${mutedCls}`}>
                      <Eye className="h-3.5 w-3.5" />
                      <span>
                        {activeSlot.visibilityM >= 1000
                          ? `${(activeSlot.visibilityM / 1000).toFixed(0)} km`
                          : `${activeSlot.visibilityM} m`}
                      </span>
                    </span>
                  )}
                  {activeSlot.cloudCoverPct != null && (
                    <span className={`inline-flex items-center gap-1 ${mutedCls}`}>
                      <Sun className="h-3.5 w-3.5" />
                      <span>Nuages {activeSlot.cloudCoverPct}%</span>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Period filter tabs + 24-hour chronological grid */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(
                  [
                    { id: 'ALL', label: 'Toutes les 24 h' },
                    { id: 'MORNING', label: 'Matin (6h–12h)' },
                    { id: 'AFTERNOON', label: 'Après-midi (12h–18h)' },
                    { id: 'EVENING', label: 'Soirée (18h–23h)' },
                    { id: 'NIGHT', label: 'Nuit (23h–6h)' },
                  ] as Array<{ id: PeriodFilter; label: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriodFilter(p.id)}
                    className={`px-2.5 py-1 rounded-md border font-medium transition cursor-pointer ${
                      periodFilter === p.id
                        ? 'border-sky-500 bg-sky-600 text-white'
                        : `${borderCls} ${isLightMode ? 'bg-slate-50 text-slate-700 hover:bg-slate-100' : 'bg-slate-900/50 text-slate-300 hover:border-slate-700'}`
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <span className={`text-[11px] ${mutedCls}`}>
                Code couleur LPN : sous la station (neige totale) · sur les pistes · au-dessus des sommets
              </span>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1.5 tabular-nums text-xs">
              {filteredIndexedSlots.map(({ s, idx }) => {
                const isSelected = idx === safeIdx;
                const lpn = s.lpnM;
                const altBase = snapshot.resort.altitudeBase;
                const altPeak = snapshot.resort.altitudePeak;
                const lpnTone =
                  lpn === null
                    ? mutedCls
                    : lpn <= altBase
                    ? 'text-emerald-400'
                    : lpn <= altPeak
                    ? 'text-orange-400'
                    : 'text-rose-400';
                const snowPeak = s.snowfallPeakCm ?? s.snowfallCm ?? 0;
                const snowMid = s.snowfallMidCm ?? 0;
                const snowBase = s.snowfallBaseCm ?? 0;
                const rainBase = s.rainBaseMm ?? s.precipMm ?? 0;
                const hasSnow = snowPeak >= 0.1;
                const hasRain = rainBase >= 0.1;
                const isMixedColumn = hasSnow && hasRain && snowBase < 0.1;

                return (
                  <button
                    key={s.isoTime}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`shrink-0 w-[124px] rounded-lg border p-2.5 text-left transition cursor-pointer space-y-1 ${
                      isSelected
                        ? 'border-sky-500 bg-sky-500/15 ring-1 ring-sky-500/40'
                        : `${subCardCls} hover:border-sky-500/60`
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">
                        {s.slotLabel}
                        {idx === 0 ? ' ·' : ''}
                      </span>
                      {hasSnow ? (
                        <Snowflake className="h-3.5 w-3.5 text-fuchsia-400" />
                      ) : hasRain ? (
                        <CloudRain className="h-3.5 w-3.5 text-sky-400" />
                      ) : null}
                    </div>
                    <div className={`text-sm font-bold ${lpnTone}`}>
                      {lpn !== null ? `${lpn} m` : 'N/D'}
                    </div>
                    <div className={`text-[10px] ${mutedCls}`}>
                      Iso {s.isoZeroM !== null ? `${s.isoZeroM} m` : '—'}
                    </div>
                    <div className={`text-[10px] ${mutedCls}`}>
                      {s.tempPeakC ?? '—'}° / {s.tempBaseC ?? '—'}°
                    </div>
                    <div className="text-[10px] font-medium font-mono leading-tight">
                      {isMixedColumn ? (
                        <div className="space-y-0.5">
                          <div className="text-fuchsia-400">
                            Haut +{snowPeak} cm{snowMid >= 0.1 ? ` · Mil +${snowMid}` : ''}
                          </div>
                          <div className="text-sky-400">Bas {rainBase} mm</div>
                        </div>
                      ) : hasSnow ? (
                        <span className="text-fuchsia-400">
                          +{snowPeak} cm{snowBase >= 0.1 ? ` (bas +${snowBase})` : ''}
                        </span>
                      ) : hasRain ? (
                        <span className="text-sky-400">{rainBase} mm pluie</span>
                      ) : (
                        <span className={`font-sans ${mutedCls}`}>Vent {s.windPeakKmh ?? '—'}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
