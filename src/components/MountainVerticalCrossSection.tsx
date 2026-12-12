import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Layers, Thermometer } from 'lucide-react';
import { MountainTelemetrySnapshot } from '../types/mountain';
import { formatAgeLabel } from '../services/mountainStore';

interface MountainVerticalCrossSectionProps {
  snapshot: MountainTelemetrySnapshot;
  isLightMode?: boolean;
  highlightedAltitudeM?: number | null;
}

export const MountainVerticalCrossSection: React.FC<MountainVerticalCrossSectionProps> = ({
  snapshot,
  isLightMode = false,
  highlightedAltitudeM = null,
}) => {
  const [showTable, setShowTable] = useState<boolean>(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const profile = useMemo(
    () =>
      [...snapshot.verticalProfile]
        .filter((p) => p.tempC !== null)
        .sort((a, b) => a.altitudeM - b.altitudeM),
    [snapshot.verticalProfile]
  );

  const hasBraSnow = useMemo(
    () => profile.some((p) => p.officialNorthSnowCm !== null || p.officialSouthSnowCm !== null),
    [profile]
  );

  const hasStationGauges = useMemo(
    () => profile.some((p) => p.stationGaugeCm !== null && p.stationGaugeCm !== undefined),
    [profile]
  );

  const inversionsCount = useMemo(
    () => profile.filter((p) => p.isInversionLayer).length,
    [profile]
  );

  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/90';
  const cardCls = isLightMode ? 'bg-white text-slate-900 shadow-sm' : 'bg-[#0b1324] text-slate-100';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  if (profile.length < 2) {
    return (
      <section className={`rounded-xl border ${borderCls} ${cardCls} p-5`}>
        <div className="flex items-center gap-2 text-sm font-bold">
          <Thermometer className="h-4 w-4 text-sky-400" />
          <span>Coupe verticale par paliers de 100 m</span>
        </div>
        <p className={`mt-2 text-xs ${mutedCls}`}>
          Profil vertical multi-altitudes indisponible (données N/D).
        </p>
      </section>
    );
  }

  // Compute SVG geometry
  const W = 720;
  const H = 290;
  const PAD = { top: 20, right: 26, bottom: 30, left: 56 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const minAlt = profile[0].altitudeM;
  const maxAlt = Math.max(profile[profile.length - 1].altitudeM, snapshot.resort.altitudePeak + 200);
  const altSpan = Math.max(300, maxAlt - minAlt);

  const allTemps: number[] = [];
  for (const p of profile) {
    if (p.tempC !== null) allTemps.push(p.tempC);
    if (p.wetBulbC !== null) allTemps.push(p.wetBulbC);
  }
  const minT = Math.floor(Math.min(-10, ...allTemps) - 2);
  const maxT = Math.ceil(Math.max(4, ...allTemps) + 2);
  const tSpan = Math.max(6, maxT - minT);

  const xOfT = (t: number) => PAD.left + ((t - minT) / tSpan) * innerW;
  const yOfAlt = (alt: number) => PAD.top + innerH - ((alt - minAlt) / altSpan) * innerH;

  const tPoints = profile.map((p) => `${xOfT(p.tempC!).toFixed(1)},${yOfAlt(p.altitudeM).toFixed(1)}`).join(' ');
  const twPoints = profile
    .filter((p) => p.wetBulbC !== null)
    .map((p) => `${xOfT(p.wetBulbC!).toFixed(1)},${yOfAlt(p.altitudeM).toFixed(1)}`)
    .join(' ');

  const iso0 = snapshot.isotherm0.value;
  const lpn = snapshot.rainSnowLimit.value;
  const activeSample = hoverIdx !== null ? profile[hoverIdx] : null;
  const hasQfe = profile.some((p) => p.pressureQfeHpa !== null && p.pressureQfeHpa !== undefined);

  const holdingBadgeCls = (tone?: 'cold' | 'hold' | 'mixed' | 'melt') => {
    if (tone === 'cold') return 'text-cyan-400';
    if (tone === 'hold') return 'text-emerald-400';
    if (tone === 'melt') return 'text-rose-400';
    return 'text-amber-400';
  };

  return (
    <section className={`rounded-xl border ${borderCls} ${cardCls} overflow-hidden`}>
      <div className={`px-5 py-3.5 border-b ${borderCls} flex flex-wrap items-center justify-between gap-2`}>
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
            <Thermometer className="h-4 w-4" />
            <span>Coupe verticale réelle par paliers de 100 m</span>
          </div>
          <h3 className="text-base font-bold mt-0.5">
            Profil vertical air, Tw et tenue au sol
          </h3>
          <p className={`text-xs ${mutedCls} mt-0.5`}>
            {profile.length} paliers d’altitude issus du modèle (sans gradient linéaire fixe) ·{' '}
            {inversionsCount > 0 ? (
              <span className="text-amber-400 font-semibold">
                {inversionsCount} couche{inversionsCount > 1 ? 's' : ''} d’inversion thermique détectée{inversionsCount > 1 ? 's' : ''}
              </span>
            ) : (
              'Pas d’inversion marquée sur la colonne'
            )}{' '}
            · {formatAgeLabel(snapshot.isotherm0.ageMinutes)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className={`px-3 py-1.5 rounded-lg border ${borderCls} text-xs font-semibold flex items-center gap-1.5 hover:border-sky-500 transition cursor-pointer`}
        >
          <Layers className="h-3.5 w-3.5 text-sky-400" />
          <span>{showTable ? 'Réduire le tableau 100 m' : `Afficher les ${profile.length} paliers`}</span>
          {showTable ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* SVG Cross-section Curve */}
      <div className="p-4">
        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto max-h-[290px] select-none"
            role="img"
            aria-label="Courbe verticale de température et de thermomètre mouillé selon l'altitude"
          >
            {/* Domain altitude band */}
            <rect
              x={PAD.left}
              y={yOfAlt(Math.min(maxAlt, snapshot.resort.altitudePeak))}
              width={innerW}
              height={Math.max(
                4,
                yOfAlt(Math.max(minAlt, snapshot.resort.altitudeBase)) -
                  yOfAlt(Math.min(maxAlt, snapshot.resort.altitudePeak))
              )}
              fill={isLightMode ? 'rgba(14,165,233,0.08)' : 'rgba(56,189,248,0.08)'}
            />

            {/* Grid lines (Altitudes) */}
            {Array.from({ length: 5 }, (_, idx) => {
              const alt = Math.round(minAlt + (altSpan * idx) / 4);
              const y = yOfAlt(alt);
              return (
                <g key={`alt-grid-${idx}`}>
                  <line
                    x1={PAD.left}
                    y1={y}
                    x2={W - PAD.right}
                    y2={y}
                    stroke={isLightMode ? '#e2e8f0' : '#1e293b'}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={PAD.left - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px]"
                  >
                    {alt} m
                  </text>
                </g>
              );
            })}

            {/* 0°C vertical axis */}
            {minT <= 0 && maxT >= 0 && (
              <g>
                <line
                  x1={xOfT(0)}
                  y1={PAD.top}
                  x2={xOfT(0)}
                  y2={H - PAD.bottom}
                  stroke="#38bdf8"
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                />
                <text
                  x={xOfT(0)}
                  y={H - PAD.bottom + 14}
                  textAnchor="middle"
                  className="fill-sky-400 text-[10px] font-bold"
                >
                  0 °C
                </text>
              </g>
            )}

            {/* Horizontal Iso 0°C & LPN lines */}
            {iso0 !== null && iso0 >= minAlt && iso0 <= maxAlt && (
              <g>
                <line
                  x1={PAD.left}
                  y1={yOfAlt(iso0)}
                  x2={W - PAD.right}
                  y2={yOfAlt(iso0)}
                  stroke="#22d3ee"
                  strokeWidth="1.2"
                  strokeDasharray="5 4"
                />
                <text
                  x={W - PAD.right - 4}
                  y={yOfAlt(iso0) - 4}
                  textAnchor="end"
                  className="fill-cyan-400 text-[10px] font-bold"
                >
                  Iso 0 °C · {iso0} m
                </text>
              </g>
            )}

            {lpn !== null && lpn >= minAlt && lpn <= maxAlt && (
              <g>
                <line
                  x1={PAD.left}
                  y1={yOfAlt(lpn)}
                  x2={W - PAD.right}
                  y2={yOfAlt(lpn)}
                  stroke="#60a5fa"
                  strokeWidth="1.2"
                  strokeDasharray="2 3"
                />
                <text
                  x={PAD.left + 6}
                  y={yOfAlt(lpn) - 4}
                  textAnchor="start"
                  className="fill-blue-400 text-[10px] font-bold"
                >
                  LPN · {lpn} m
                </text>
              </g>
            )}

            {/* Optional Map click or slider probe line */}
            {highlightedAltitudeM !== null &&
              highlightedAltitudeM >= minAlt &&
              highlightedAltitudeM <= maxAlt && (
                <g>
                  <line
                    x1={PAD.left}
                    y1={yOfAlt(highlightedAltitudeM)}
                    x2={W - PAD.right}
                    y2={yOfAlt(highlightedAltitudeM)}
                    stroke="#f59e0b"
                    strokeWidth="1.5"
                  />
                  <text
                    x={W - PAD.right - 4}
                    y={yOfAlt(highlightedAltitudeM) + 11}
                    textAnchor="end"
                    className="fill-amber-400 text-[10px] font-bold"
                  >
                    Sonde · {highlightedAltitudeM} m
                  </text>
                </g>
              )}

            {/* Tw curve */}
            {twPoints && (
              <polyline
                fill="none"
                stroke="#06b6d4"
                strokeWidth="1.8"
                strokeDasharray="4 3"
                points={twPoints}
              />
            )}

            {/* Main Air Temp curve */}
            <polyline
              fill="none"
              stroke="#f97316"
              strokeWidth="2.4"
              points={tPoints}
            />

            {/* Highlight inversion segments */}
            {profile.map((p, idx) => {
              if (idx === 0 || !p.isInversionLayer) return null;
              const prev = profile[idx - 1];
              return (
                <line
                  key={`inv-${p.altitudeM}`}
                  x1={xOfT(prev.tempC!)}
                  y1={yOfAlt(prev.altitudeM)}
                  x2={xOfT(p.tempC!)}
                  y2={yOfAlt(p.altitudeM)}
                  stroke="#fbbf24"
                  strokeWidth="3.5"
                />
              );
            })}

            {/* Data nodes (interactive hover targets) */}
            {profile.map((p, idx) => {
              const cx = xOfT(p.tempC!);
              const cy = yOfAlt(p.altitudeM);
              const isHover = hoverIdx === idx;
              return (
                <g
                  key={p.altitudeM}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHover ? 6 : 3.5}
                    fill={p.isInversionLayer ? '#fbbf24' : '#f97316'}
                    stroke="#0b1220"
                    strokeWidth="1.5"
                  />
                  <circle cx={cx} cy={cy} r={12} fill="transparent" />
                </g>
              );
            })}

            {/* Min/Max T labels on X-axis */}
            <text x={PAD.left} y={H - 8} textAnchor="start" className="fill-slate-400 text-[10px]">
              {minT} °C
            </text>
            <text x={W - PAD.right} y={H - 8} textAnchor="end" className="fill-slate-400 text-[10px]">
              +{maxT} °C
            </text>
          </svg>
        </div>

        {/* Inline Legend & Hover Inspector */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-orange-500" />
              <span>T° air par palier</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-cyan-500" />
              <span>Tw°C (Thermomètre mouillé)</span>
            </span>
            {inversionsCount > 0 && (
              <span className="flex items-center gap-1.5 text-amber-400 font-medium">
                <span className="inline-block h-1 w-4 bg-amber-400" />
                <span>Inversion thermique</span>
              </span>
            )}
          </div>

          {activeSample ? (
            <div className="text-sky-400 font-semibold tabular-nums">
              {activeSample.altitudeM} m · T° {activeSample.tempC}° (ressenti {activeSample.windChillC ?? 'N/D'}°) · Vent{' '}
              {activeSample.windSpeedKmh ?? 'N/D'} km/h {activeSample.windCardinal ?? ''} · {activeSample.groundHoldingLabel}
            </div>
          ) : (
            <span className={mutedCls}>Survolez la courbe ou consultez le tableau par 100 m ci-dessous</span>
          )}
        </div>
      </div>

      {/* Detailed 100m step table */}
      {showTable && (
        <div className={`border-t ${borderCls} overflow-x-auto`}>
          <table className="w-full text-left text-xs tabular-nums">
            <thead
              className={`border-b ${borderCls} text-[11px] font-semibold ${
                isLightMode ? 'bg-slate-50 text-slate-600' : 'bg-slate-900/80 text-slate-400'
              }`}
            >
              <tr>
                <th className="px-3.5 py-2.5">Altitude</th>
                <th className="px-3.5 py-2.5">T° / Ressenti</th>
                <th className="px-3.5 py-2.5">Tw / Δ100m</th>
                <th className="px-3.5 py-2.5">Vent &amp; Secteur</th>
                <th className="px-3.5 py-2.5">HR / Visib.</th>
                {hasQfe && <th className="px-3.5 py-2.5">Pression QFE</th>}
                <th className="px-3.5 py-2.5">Tenue au sol &amp; phase</th>
                <th className="px-3.5 py-2.5">Neige (Modèle{hasStationGauges || hasBraSnow ? ' / Mesure' : ''})</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${borderCls}`}>
              {[...profile].reverse().map((row) => {
                const isBaseOrPeak =
                  Math.abs(row.altitudeM - snapshot.resort.altitudeBase) <= 60 ||
                  Math.abs(row.altitudeM - snapshot.resort.altitudePeak) <= 60;
                const isProbed =
                  highlightedAltitudeM !== null && Math.abs(row.altitudeM - highlightedAltitudeM) <= 60;
                const visKm =
                  row.visibilityM !== null && row.visibilityM !== undefined
                    ? row.visibilityM >= 1000
                      ? `${(row.visibilityM / 1000).toFixed(0)} km`
                      : `${row.visibilityM} m`
                    : null;

                return (
                  <tr
                    key={row.altitudeM}
                    className={
                      isProbed
                        ? 'bg-amber-500/15'
                        : row.isInversionLayer
                        ? 'bg-amber-500/10'
                        : isBaseOrPeak
                        ? isLightMode
                          ? 'bg-sky-50/70'
                          : 'bg-sky-950/25'
                        : undefined
                    }
                  >
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <div className="font-bold">{row.altitudeM} m</div>
                      <div className={`text-[11px] ${mutedCls}`}>{row.stageLabel}</div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className={row.tempC! <= 0 ? 'text-sky-400 font-semibold' : 'text-amber-400 font-semibold'}>
                        {row.tempC! > 0 ? `+${row.tempC}` : row.tempC}°C
                      </span>
                      {row.windChillC !== null && row.windChillC !== undefined && (
                        <span className={`ml-1.5 text-[11px] ${mutedCls}`}>
                          (res. {row.windChillC > 0 ? `+${row.windChillC}` : row.windChillC}°)
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span>{row.wetBulbC !== null ? `${row.wetBulbC}°` : 'N/D'}</span>
                      <span className={`ml-1.5 text-[11px] ${row.isInversionLayer ? 'text-amber-400 font-bold' : mutedCls}`}>
                        {row.localLapseRateCPer100m !== null
                          ? `${row.localLapseRateCPer100m > 0 ? `+${row.localLapseRateCPer100m}` : row.localLapseRateCPer100m}°${row.isInversionLayer ? ' Inv.' : ''}`
                          : 'Réf.'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {row.windSpeedKmh !== null ? (
                        <div>
                          <span className="font-semibold">{row.windSpeedKmh} km/h</span>
                          {row.windGustKmh !== null && (
                            <span className={`text-[11px] ${mutedCls}`}> (raf. {row.windGustKmh})</span>
                          )}
                          {row.windCardinal && row.windCardinal !== 'N/D' && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[10px] font-semibold">
                              {row.windCardinal}
                            </span>
                          )}
                        </div>
                      ) : (
                        'N/D'
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span>{row.humidityPct !== null ? `${row.humidityPct}%` : 'N/D'}</span>
                      {visKm && <span className={`ml-1.5 text-[11px] ${mutedCls}`}>· vis. {visKm}</span>}
                    </td>
                    {hasQfe && (
                      <td className={`px-3.5 py-2.5 whitespace-nowrap ${mutedCls}`}>
                        {row.pressureQfeHpa !== null && row.pressureQfeHpa !== undefined
                          ? `${row.pressureQfeHpa} hPa`
                          : '—'}
                      </td>
                    )}
                    <td className="px-3.5 py-2.5">
                      <div className={`text-xs font-semibold ${holdingBadgeCls(row.groundHoldingTone)}`}>
                        {row.groundHoldingLabel || row.precipPhaseLabel}
                      </div>
                      <div className={`text-[11px] ${mutedCls}`}>{row.precipPhaseLabel}</div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-xs">
                      <span>{row.snowDepthModelCm !== null ? `${row.snowDepthModelCm} cm mod.` : 'N/D'}</span>
                      {row.stationGaugeCm !== null && row.stationGaugeCm !== undefined && (
                        <span className="ml-1.5 text-emerald-400 font-bold">· {row.stationGaugeCm} cm nivôse</span>
                      )}
                      {hasBraSnow && (row.officialNorthSnowCm !== null || row.officialSouthSnowCm !== null) && (
                        <div className={`text-[11px] ${mutedCls}`}>
                          BRA N {row.officialNorthSnowCm ?? '—'} / S {row.officialSouthSnowCm ?? '—'} cm
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
