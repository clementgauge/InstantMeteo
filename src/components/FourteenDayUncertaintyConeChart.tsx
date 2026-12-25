import React, { useState } from 'react';
import { FourteenDayDayDetail } from '../types/weather';
import { CloudRain, Flame, Snowflake } from 'lucide-react';

interface FourteenDayUncertaintyConeChartProps {
  days: FourteenDayDayDetail[];
  selectedDayIdx: number;
  onSelectDay: (dayIdx: number) => void;
  formatTemp: (celsius?: number | null) => string;
  stationName: string;
  isLightMode?: boolean;
}

function getShortXLabel(day: FourteenDayDayDetail): string {
  if (day.dayIndex === 0) return "Auj.";
  if (day.dayIndex === 1) return "Dem.";
  const m = day.dayLabel.match(/([A-Za-zÀ-ÿ]{3})\.?\s*(\d{1,2})/);
  if (m) return `${m[1]} ${m[2]}`;
  return `J+${day.dayIndex}`;
}

export const FourteenDayUncertaintyConeChart: React.FC<FourteenDayUncertaintyConeChartProps> = ({
  days,
  selectedDayIdx,
  onSelectDay,
  formatTemp,
  stationName,
  isLightMode = false
}) => {
  const [metric, setMetric] = useState<'tmax' | 'tmin' | 'rain'>('tmax');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!days || days.length === 0) return null;

  const width = 920;
  const height = 315;
  const padLeft = 52;
  const padRight = 24;
  const padTop = 32;
  const padBottom = 52;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const getX = (idx: number) =>
    days.length > 1 ? padLeft + (idx / (days.length - 1)) * chartW : padLeft + chartW / 2;

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 shadow-sm text-slate-900'
    : 'bg-[#0b1324] border-slate-800/90 text-white';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';
  const subBgCls = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/70 border-slate-800';
  const segWrapCls = isLightMode
    ? 'bg-slate-100 border-slate-200'
    : 'bg-slate-950 border-slate-800';
  const gridColor = isLightMode ? '#e2e8f0' : '#1e293b';
  const axisTextColor = isLightMode ? '#64748b' : '#94a3b8';
  const normalStroke = isLightMode ? '#94a3b8' : '#64748b';
  const dividerColor = isLightMode ? '#cbd5e1' : '#334155';

  const activeIdx =
    hoveredIdx !== null
      ? hoveredIdx
      : Math.max(0, days.findIndex(d => d.dayIndex === selectedDayIdx));
  const activeDay = days[activeIdx] || days[0];

  const isRain = metric === 'rain';
  const isTmax = metric === 'tmax';

  // Temperature points
  const tempPoints = days.map(d => {
    const dom = isTmax ? d.dominantScenario.tempMax : d.dominantScenario.tempMin;
    const ensLo = isTmax ? d.multiModelConsensus?.ensembleP10Max : d.multiModelConsensus?.ensembleP10Min;
    const ensHi = isTmax ? d.multiModelConsensus?.ensembleP90Max : d.multiModelConsensus?.ensembleP90Min;
    const rangeLo = isTmax ? d.probableTxRange?.min : d.probableTnRange?.min;
    const rangeHi = isTmax ? d.probableTxRange?.max : d.probableTnRange?.max;
    const lo = Math.min(dom, ensLo ?? rangeLo ?? dom, rangeLo ?? dom);
    const hi = Math.max(dom, ensHi ?? rangeHi ?? dom, rangeHi ?? dom);
    const normal = isTmax ? d.previousYearComparison.normalTMax : d.previousYearComparison.normalTMin;
    return { d, dom, lo, hi, normal };
  });

  const allTempVals = tempPoints.flatMap(p => [p.dom, p.lo, p.hi, p.normal]);
  const tMinScale = Math.floor(Math.min(...allTempVals) - 2);
  const tMaxScale = Math.ceil(Math.max(...allTempVals) + 2);
  const tSpan = Math.max(4, tMaxScale - tMinScale);
  const getTempY = (v: number) => padTop + chartH - ((v - tMinScale) / tSpan) * chartH;

  const tempTicks: number[] = [];
  const step = tSpan > 24 ? 6 : tSpan > 14 ? 4 : 2;
  for (let v = Math.ceil(tMinScale / step) * step; v <= tMaxScale; v += step) {
    tempTicks.push(v);
  }

  const lineColor = isTmax
    ? isLightMode ? '#e11d48' : '#fb7185'
    : isLightMode ? '#0284c7' : '#38bdf8';
  const bandFill = isTmax
    ? isLightMode ? 'rgba(225, 29, 72, 0.14)' : 'rgba(251, 113, 133, 0.17)'
    : isLightMode ? 'rgba(2, 132, 199, 0.14)' : 'rgba(56, 189, 248, 0.17)';
  const bandStroke = isTmax
    ? isLightMode ? 'rgba(225, 29, 72, 0.35)' : 'rgba(251, 113, 133, 0.35)'
    : isLightMode ? 'rgba(2, 132, 199, 0.35)' : 'rgba(56, 189, 248, 0.35)';

  const upperLine = tempPoints.map((p, i) => `${getX(i)},${getTempY(p.hi)}`);
  const lowerLineRev = [...tempPoints].reverse().map((p, i) => {
    const oi = tempPoints.length - 1 - i;
    return `${getX(oi)},${getTempY(p.lo)}`;
  });
  const conePath = `${upperLine.join(' ')} ${lowerLineRev.join(' ')}`;
  const domLinePath = tempPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getTempY(p.dom)}`)
    .join(' ');
  const normalLinePath = tempPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getTempY(p.normal)}`)
    .join(' ');

  // Rain points
  const rainPoints = days.map(d => {
    const val = d.dominantScenario.precipitationMm ?? 0;
    const hi = Math.max(val, d.multiModelConsensus?.rainP90Mm ?? val);
    const lo = Math.min(val, d.multiModelConsensus?.rainP10Mm ?? 0);
    const prob = d.dominantScenario.precipitationProbPct ?? 0;
    return { d, val, lo, hi, prob };
  });
  const rainMaxScale = Math.max(10, Math.ceil(Math.max(...rainPoints.map(p => Math.max(p.val, p.hi))) / 5) * 5);
  const getRainY = (v: number) => padTop + chartH - (v / rainMaxScale) * chartH;
  const rainTicks = [0, Math.round(rainMaxScale * 0.25), Math.round(rainMaxScale * 0.5), Math.round(rainMaxScale * 0.75), rainMaxScale];

  const j5Idx = days.findIndex(d => d.dayIndex === 5);

  const activeTempPt = tempPoints[activeIdx] || tempPoints[0];
  const activeRainPt = rainPoints[activeIdx] || rainPoints[0];

  const plainConf =
    activeDay.modelConsensusScorePct >= 82
      ? { text: 'Très fiable', cls: isLightMode ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35' }
      : activeDay.modelConsensusScorePct >= 68
      ? { text: 'Fiable', cls: isLightMode ? 'text-sky-700 bg-sky-50 border-sky-200' : 'text-sky-300 bg-sky-500/15 border-sky-500/35' }
      : activeDay.modelConsensusScorePct >= 52
      ? { text: 'À confirmer', cls: isLightMode ? 'text-amber-700 bg-amber-50 border-amber-200' : 'text-amber-300 bg-amber-500/15 border-amber-500/35' }
      : { text: 'Tendance large', cls: isLightMode ? 'text-orange-700 bg-orange-50 border-orange-200' : 'text-orange-300 bg-orange-500/15 border-orange-500/35' };

  return (
    <div className={`rounded-xl border p-4 sm:p-5 space-y-3.5 ${cardCls}`}>
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold tracking-tight">
            {isRain
              ? `Risque et cumuls de pluie — ${stationName}`
              : `Évolution des températures sur 14 jours — ${stationName}`}
          </h3>
          <p className={`text-xs mt-0.5 ${mutedCls}`}>
            {isRain
              ? 'Barres pleines : cumul probable. Trait vertical : fourchette possible selon les scénarios météo.'
              : 'Trait épais : valeur la plus probable. Zone colorée : fourchette possible (8 scénarios sur 10).'}
          </p>
        </div>

        <div className={`inline-flex items-center gap-1 rounded-lg border p-1 ${segWrapCls}`}>
          <button
            type="button"
            onClick={() => setMetric('tmax')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              metric === 'tmax'
                ? 'bg-rose-600 text-white shadow-sm'
                : `${mutedCls} hover:text-current`
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>Après-midi</span>
          </button>
          <button
            type="button"
            onClick={() => setMetric('tmin')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              metric === 'tmin'
                ? 'bg-sky-600 text-white shadow-sm'
                : `${mutedCls} hover:text-current`
            }`}
          >
            <Snowflake className="h-3.5 w-3.5" />
            <span>Matin</span>
          </button>
          <button
            type="button"
            onClick={() => setMetric('rain')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
              metric === 'rain'
                ? 'bg-blue-600 text-white shadow-sm'
                : `${mutedCls} hover:text-current`
            }`}
          >
            <CloudRain className="h-3.5 w-3.5" />
            <span>Pluie</span>
          </button>
        </div>
      </div>

      {/* Live readout strip */}
      <div className={`rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs ${subBgCls}`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-bold text-sm">{activeDay.dayLabel}</span>
          <span className={`px-2 py-0.5 rounded-md border font-semibold ${plainConf.cls}`}>
            {plainConf.text} · {activeDay.modelConsensusScorePct}%
          </span>
        </div>

        {!isRain ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
            <span>
              <span className={mutedCls}>Probable : </span>
              <strong style={{ color: lineColor }}>{formatTemp(activeTempPt.dom)}</strong>
            </span>
            <span>
              <span className={mutedCls}>Fourchette : </span>
              <strong>{formatTemp(activeTempPt.lo)} à {formatTemp(activeTempPt.hi)}</strong>
            </span>
            <span>
              <span className={mutedCls}>Moyenne de saison : </span>
              <strong>{formatTemp(activeTempPt.normal)}</strong>
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
            <span>
              <span className={mutedCls}>Cumul probable : </span>
              <strong className={isLightMode ? 'text-blue-700' : 'text-sky-300'}>{activeRainPt.val.toFixed(1)} mm</strong>
            </span>
            <span>
              <span className={mutedCls}>Fourchette : </span>
              <strong>{activeRainPt.lo.toFixed(1)} à {activeRainPt.hi.toFixed(1)} mm</strong>
            </span>
            <span>
              <span className={mutedCls}>Risque : </span>
              <strong>{activeRainPt.prob}%</strong>
            </span>
          </div>
        )}
      </div>

      {/* Responsive SVG */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[600px] h-auto select-none"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Grid & Y labels */}
          {!isRain
            ? tempTicks.map(tick => (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={getTempY(tick)}
                    x2={width - padRight}
                    y2={getTempY(tick)}
                    stroke={gridColor}
                    strokeWidth={1}
                    strokeDasharray={tick === 0 ? '4 3' : undefined}
                  />
                  <text
                    x={padLeft - 8}
                    y={getTempY(tick) + 4}
                    textAnchor="end"
                    fontSize={11}
                    fill={tick === 0 ? lineColor : axisTextColor}
                    fontWeight={tick === 0 ? 700 : 500}
                  >
                    {tick}°
                  </text>
                </g>
              ))
            : rainTicks.map(tick => (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={getRainY(tick)}
                    x2={width - padRight}
                    y2={getRainY(tick)}
                    stroke={gridColor}
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 8}
                    y={getRainY(tick) + 4}
                    textAnchor="end"
                    fontSize={11}
                    fill={axisTextColor}
                  >
                    {tick} mm
                  </text>
                </g>
              ))}

          {/* Honest horizon transition line at J+5 */}
          {j5Idx > 0 && (
            <g>
              <line
                x1={getX(j5Idx)}
                y1={padTop - 8}
                x2={getX(j5Idx)}
                y2={padTop + chartH}
                stroke={dividerColor}
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />
              <text
                x={getX(j5Idx) + 6}
                y={padTop - 10}
                fontSize={10.5}
                fontWeight={600}
                fill={axisTextColor}
              >
                Tendance plus ouverte →
              </text>
              <text
                x={getX(j5Idx) - 6}
                y={padTop - 10}
                textAnchor="end"
                fontSize={10.5}
                fontWeight={600}
                fill={axisTextColor}
              >
                ← Prévision cadrée
              </text>
            </g>
          )}

          {!isRain ? (
            <>
              {/* Uncertainty cone */}
              <polygon points={conePath} fill={bandFill} stroke={bandStroke} strokeWidth={1} />
              {/* Seasonal normal */}
              <path
                d={normalLinePath}
                fill="none"
                stroke={normalStroke}
                strokeWidth={1.6}
                strokeDasharray="5 5"
              />
              {/* Main probable line */}
              <path
                d={domLinePath}
                fill="none"
                stroke={lineColor}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Active guide line */}
              <line
                x1={getX(activeIdx)}
                y1={padTop}
                x2={getX(activeIdx)}
                y2={padTop + chartH}
                stroke={lineColor}
                strokeOpacity={0.35}
                strokeWidth={1.5}
              />
              {/* Data points */}
              {tempPoints.map((p, i) => {
                const isSelected = i === activeIdx;
                return (
                  <g
                    key={p.d.date}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onClick={() => onSelectDay(p.d.dayIndex)}
                  >
                    <circle cx={getX(i)} cy={getTempY(p.dom)} r={16} fill="transparent" />
                    <circle
                      cx={getX(i)}
                      cy={getTempY(p.dom)}
                      r={isSelected ? 5.5 : 3.5}
                      fill={isSelected ? lineColor : isLightMode ? '#ffffff' : '#0f172a'}
                      stroke={lineColor}
                      strokeWidth={isSelected ? 2.5 : 2}
                    />
                  </g>
                );
              })}
            </>
          ) : (
            <>
              {rainPoints.map((p, i) => {
                const x = getX(i);
                const barW = Math.min(28, (chartW / days.length) * 0.54);
                const yVal = getRainY(p.val);
                const yBase = getRainY(0);
                const barH = Math.max(p.val > 0 ? 3 : 0, yBase - yVal);
                const yHi = getRainY(p.hi);
                const yLo = getRainY(p.lo);
                const isSelected = i === activeIdx;
                return (
                  <g
                    key={p.d.date}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onClick={() => onSelectDay(p.d.dayIndex)}
                  >
                    <rect
                      x={x - barW}
                      y={padTop}
                      width={barW * 2}
                      height={chartH}
                      fill="transparent"
                    />
                    {/* Whisker for P10-P90 range */}
                    {p.hi > 0.2 && (
                      <>
                        <line
                          x1={x}
                          y1={yHi}
                          x2={x}
                          y2={yLo}
                          stroke={isLightMode ? '#3b82f6' : '#60a5fa'}
                          strokeWidth={1.8}
                          strokeOpacity={0.65}
                        />
                        <line
                          x1={x - 5}
                          y1={yHi}
                          x2={x + 5}
                          y2={yHi}
                          stroke={isLightMode ? '#3b82f6' : '#60a5fa'}
                          strokeWidth={1.8}
                          strokeOpacity={0.75}
                        />
                      </>
                    )}
                    {/* Probable rain bar */}
                    <rect
                      x={x - barW / 2}
                      y={yVal}
                      width={barW}
                      height={barH}
                      rx={4}
                      fill={isSelected ? '#2563eb' : isLightMode ? '#60a5fa' : '#3b82f6'}
                      fillOpacity={isSelected ? 1 : 0.85}
                    />
                    {p.prob >= 20 && (
                      <text
                        x={x}
                        y={Math.max(padTop + 10, Math.min(yVal, yHi) - 6)}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={600}
                        fill={isLightMode ? '#1d4ed8' : '#93c5fd'}
                      >
                        {p.prob}%
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}

          {/* X axis labels */}
          {days.map((d, i) => {
            const isSelected = i === activeIdx;
            const showLabel = days.length <= 15 || i % 2 === 0 || isSelected;
            if (!showLabel) return null;
            return (
              <g
                key={`x-${d.date}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onClick={() => onSelectDay(d.dayIndex)}
              >
                <text
                  x={getX(i)}
                  y={height - 22}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={isSelected ? 700 : 500}
                  fill={isSelected ? (isLightMode ? '#0f172a' : '#ffffff') : axisTextColor}
                >
                  {getShortXLabel(d)}
                </text>
                <text
                  x={getX(i)}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize={9.5}
                  fill={axisTextColor}
                  opacity={0.75}
                >
                  {d.modelConsensusScorePct}%
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Minimal clear legend */}
      <div className={`flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] ${mutedCls}`}>
        {!isRain ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full" style={{ backgroundColor: lineColor }} />
              Température la plus probable
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-4 rounded-sm border" style={{ backgroundColor: bandFill, borderColor: bandStroke }} />
              Fourchette possible (80 % des scénarios)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: normalStroke }} />
              Moyenne habituelle (1991–2020)
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-blue-500" />
              Cumul de pluie probable (mm/24 h)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-0.5 bg-blue-400" />
              Fourchette possible selon les scénarios
            </span>
          </>
        )}
      </div>
    </div>
  );
};
