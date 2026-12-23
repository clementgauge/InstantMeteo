import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Waves, Anchor, Wind, Sun, Table2, ChevronDown, ChevronUp } from 'lucide-react';
import type { BeachFullSnapshot } from '../services/beachWeatherService';

interface BeachMarineTimeline48hProps {
  snapshot: BeachFullSnapshot;
  isLightMode?: boolean;
}

type TimelineTab = 'swell' | 'tide' | 'wind' | 'comfort';

export const BeachMarineTimeline48h: React.FC<BeachMarineTimeline48hProps> = ({
  snapshot,
  isLightMode = false,
}) => {
  const [activeTab, setActiveTab] = useState<TimelineTab>('swell');
  const [horizon, setHorizon] = useState<'24h' | '48h'>('24h');
  const [showTable, setShowTable] = useState(false);

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0b1324] border-slate-800 text-slate-100';
  const subCls = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-900/60 border-slate-800';
  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const gridColor = isLightMode ? '#e2e8f0' : '#1e293b';
  const tickColor = isLightMode ? '#475569' : '#94a3b8';

  const series = useMemo(() => {
    const limit = activeTab === 'tide' ? 24 : horizon === '24h' ? 24 : 48;
    return snapshot.hourly48h.slice(0, limit).map((p) => ({
      ...p,
      axisLabel: p.isNow ? 'Maint.' : horizon === '48h' && p.hourLabel === '00h' ? `${p.dayLabel} 00h` : p.hourLabel,
    }));
  }, [snapshot.hourly48h, horizon, activeTab]);

  const tooltipStyle = {
    backgroundColor: isLightMode ? '#ffffff' : '#0f172a',
    border: `1px solid ${isLightMode ? '#cbd5e1' : '#334155'}`,
    borderRadius: '10px',
    fontSize: '12px',
    color: isLightMode ? '#0f172a' : '#f1f5f9',
  };

  const tabs: Array<{ id: TimelineTab; label: string; icon: React.ReactNode }> = [
    { id: 'swell', label: 'Houle & Vagues', icon: <Waves className="w-3.5 h-3.5" /> },
    { id: 'tide', label: 'Marée 24h (SHOM)', icon: <Anchor className="w-3.5 h-3.5" /> },
    { id: 'wind', label: 'Vent & Rafales', icon: <Wind className="w-3.5 h-3.5" /> },
    { id: 'comfort', label: 'Air, Eau, UV & Pluie', icon: <Sun className="w-3.5 h-3.5" /> },
  ];

  const statsSummary = useMemo(() => {
    if (series.length === 0) return null;
    if (activeTab === 'swell') {
      const maxWave = Math.max(...series.map((s) => s.waveHeightM));
      const maxPeriod = Math.max(...series.map((s) => s.wavePeriodSec));
      const maxEnergy = Math.max(...series.map((s) => s.waveEnergyKwM));
      return [
        { label: 'Vagues max', value: `${maxWave.toFixed(1)} m` },
        { label: 'Période pic', value: `${maxPeriod} s` },
        { label: 'Énergie pic', value: `${maxEnergy.toFixed(1)} kW/m` },
      ];
    }
    if (activeTab === 'tide') {
      if (snapshot.tides.isMicroTide) {
        return [{ label: 'Régime', value: 'Micro-marée (< 25 cm)' }];
      }
      const minT = Math.min(...series.map((s) => s.tideHeightM));
      const maxT = Math.max(...series.map((s) => s.tideHeightM));
      return [
        { label: 'Coefficient', value: `${snapshot.tides.tideCoefficient}` },
        { label: 'Hauteur min / max', value: `${minT.toFixed(1)} m / ${maxT.toFixed(1)} m` },
        { label: 'Marnage estimé', value: `${snapshot.tides.rangeMeters} m` },
      ];
    }
    if (activeTab === 'wind') {
      const maxW = Math.max(...series.map((s) => s.windSpeedKnots));
      const maxG = Math.max(...series.map((s) => s.windGustKnots));
      return [
        { label: 'Vent moy. max', value: `${maxW} nds (${Math.round(maxW * 1.852)} km/h)` },
        { label: 'Rafales max', value: `${maxG} nds (${Math.round(maxG * 1.852)} km/h)` },
        { label: 'Orientation', value: snapshot.tides.windOrientation.type.split(' (')[0] },
      ];
    }
    const maxAir = Math.max(...series.map((s) => s.airTempC));
    const maxUv = Math.max(...series.map((s) => s.uvIndex));
    const totalRain = series.reduce((acc, s) => acc + s.precipMm, 0);
    return [
      { label: 'Air max', value: `${maxAir.toFixed(1)} °C` },
      { label: 'UV plage max', value: `${maxUv.toFixed(1)}` },
      { label: 'Pluie cumulée', value: `${totalRain.toFixed(1)} mm` },
    ];
  }, [series, activeTab, snapshot.tides]);

  return (
    <section className={`rounded-xl border p-5 space-y-4 ${cardCls}`}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            Évolution horaire synchronisée · Bouées &amp; atmosphère
          </div>
          <h3 className="text-base sm:text-lg font-bold mt-0.5">
            Courbes marines détaillées ({activeTab === 'tide' ? '24 h' : horizon}) · {snapshot.spot.name.split(',')[0]}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={`inline-flex rounded-lg border p-0.5 ${borderCls} ${isLightMode ? 'bg-slate-100' : 'bg-slate-900'}`}>
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                    active
                      ? isLightMode
                        ? 'bg-white text-cyan-700 shadow-sm'
                        : 'bg-cyan-600 text-white'
                      : `${mutedCls} hover:text-cyan-600 dark:hover:text-cyan-300`
                  }`}
                >
                  {tab.icon}
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab !== 'tide' && (
            <div className={`inline-flex rounded-lg border p-0.5 text-xs ${borderCls} ${isLightMode ? 'bg-slate-100' : 'bg-slate-900'}`}>
              <button
                type="button"
                onClick={() => setHorizon('24h')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition ${
                  horizon === '24h'
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'bg-slate-700 text-white'
                    : mutedCls
                }`}
              >
                24 h
              </button>
              <button
                type="button"
                onClick={() => setHorizon('48h')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition ${
                  horizon === '48h'
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'bg-slate-700 text-white'
                    : mutedCls
                }`}
              >
                48 h
              </button>
            </div>
          )}
        </div>
      </div>

      {statsSummary && (
        <div className={`flex flex-wrap items-center gap-x-6 gap-y-2 px-3.5 py-2 rounded-lg border text-xs tabular-nums ${subCls}`}>
          {statsSummary.map((item) => (
            <div key={item.label} className="flex items-center gap-2">
              <span className={mutedCls}>{item.label} :</span>
              <span className="font-mono font-semibold">{item.value}</span>
            </div>
          ))}
        </div>
      )}

      {series.length >= 2 ? (
        activeTab === 'tide' && snapshot.tides.isMicroTide ? (
          <div className={`rounded-lg border p-6 text-center text-sm ${subCls} ${mutedCls}`}>
            Bassin méditerranéen en régime micro-tidal : le marnage reste inférieur à 25 cm. Le niveau d&apos;eau varie surtout sous l&apos;effet du vent et de la pression atmosphérique ({snapshot.currentPressureHpa ?? '—'} hPa).
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {activeTab === 'swell' ? (
                <ComposedChart data={series} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="axisLabel" tick={{ fill: tickColor, fontSize: 11 }} interval={horizon === '48h' ? 3 : 2} />
                  <YAxis yAxisId="m" tick={{ fill: tickColor, fontSize: 11 }} unit=" m" />
                  <YAxis yAxisId="s" orientation="right" tick={{ fill: tickColor, fontSize: 11 }} unit=" s" />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: any, name: string) => {
                      if (name === 'Période') return [`${val} s`, name];
                      return [`${val} m`, name];
                    }}
                  />
                  <Area yAxisId="m" type="monotone" dataKey="waveHeightM" name="Vagues totales" stroke="#0891b2" fill="#06b6d4" fillOpacity={0.18} strokeWidth={2} />
                  <Line yAxisId="m" type="monotone" dataKey="swellHeightM" name="Houle primaire" stroke="#2563eb" strokeWidth={2} dot={false} />
                  <Line yAxisId="m" type="monotone" dataKey="windWaveHeightM" name="Mer du vent" stroke="#64748b" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
                  <Line yAxisId="s" type="monotone" dataKey="wavePeriodSec" name="Période" stroke="#f59e0b" strokeWidth={1.8} dot={false} />
                </ComposedChart>
              ) : activeTab === 'tide' ? (
                <ComposedChart data={series} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="axisLabel" tick={{ fill: tickColor, fontSize: 11 }} interval={2} />
                  <YAxis tick={{ fill: tickColor, fontSize: 11 }} unit=" m" domain={['auto', 'auto']} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: any) => [`${Number(val).toFixed(2)} m`, 'Hauteur d’eau (zéro hydro)']}
                  />
                  <ReferenceLine
                    y={Number(((snapshot.tides.pm1.heightM + snapshot.tides.bm1.heightM) / 2).toFixed(2))}
                    stroke={isLightMode ? '#94a3b8' : '#475569'}
                    strokeDasharray="4 4"
                  />
                  <Area type="monotone" dataKey="tideHeightM" name="Hauteur d’eau" stroke="#0284c7" fill="#0ea5e9" fillOpacity={0.22} strokeWidth={2.5} />
                </ComposedChart>
              ) : activeTab === 'wind' ? (
                <ComposedChart data={series} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="axisLabel" tick={{ fill: tickColor, fontSize: 11 }} interval={horizon === '48h' ? 3 : 2} />
                  <YAxis tick={{ fill: tickColor, fontSize: 11 }} unit=" nds" />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: any, name: string) => [`${val} nds (${Math.round(Number(val) * 1.852)} km/h)`, name]}
                  />
                  <Area type="monotone" dataKey="windGustKnots" name="Rafales" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.14} strokeWidth={1.8} strokeDasharray="4 3" />
                  <Line type="monotone" dataKey="windSpeedKnots" name="Vent moyen" stroke="#0891b2" strokeWidth={2.5} dot={false} />
                </ComposedChart>
              ) : (
                <ComposedChart data={series} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="axisLabel" tick={{ fill: tickColor, fontSize: 11 }} interval={horizon === '48h' ? 3 : 2} />
                  <YAxis yAxisId="t" tick={{ fill: tickColor, fontSize: 11 }} unit="°" />
                  <YAxis yAxisId="p" orientation="right" tick={{ fill: tickColor, fontSize: 11 }} unit="%" domain={[0, 100]} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: any, name: string) => {
                      if (name === 'Risque pluie') return [`${val} %`, name];
                      if (name === 'Indice UV') return [`${val}`, name];
                      return [`${val} °C`, name];
                    }}
                  />
                  <Bar yAxisId="p" dataKey="precipProbabilityPct" name="Risque pluie" fill="#38bdf8" fillOpacity={0.35} radius={[3, 3, 0, 0]} />
                  <Line yAxisId="t" type="monotone" dataKey="airTempC" name="Air littoral" stroke="#f59e0b" strokeWidth={2.2} dot={false} />
                  <Line yAxisId="t" type="monotone" dataKey="waterTempC" name="Eau (SST)" stroke="#06b6d4" strokeWidth={2.2} dot={false} />
                  <Line yAxisId="t" type="monotone" dataKey="uvIndex" name="Indice UV" stroke="#e11d48" strokeWidth={1.5} strokeDasharray="3 3" dot={false} />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
        )
      ) : (
        <div className={`rounded-lg border p-6 text-center text-sm ${subCls} ${mutedCls}`}>
          Chargement des séries horaires marines…
        </div>
      )}

      <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t ${borderCls} ${mutedCls}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {activeTab === 'swell' && (
            <>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 bg-cyan-600 inline-block" /> Vagues totales (m)</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 bg-blue-600 inline-block" /> Houle primaire (m)</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-slate-500 inline-block" /> Mer du vent (m)</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 bg-amber-500 inline-block" /> Période (s)</span>
            </>
          )}
          {activeTab === 'tide' && !snapshot.tides.isMicroTide && (
            <span>
              PM1 {snapshot.tides.pm1.time} ({snapshot.tides.pm1.heightM} m) · BM1 {snapshot.tides.bm1.time} ({snapshot.tides.bm1.heightM} m) · PM2 {snapshot.tides.pm2.time} ({snapshot.tides.pm2.heightM} m) · BM2 {snapshot.tides.bm2.time} ({snapshot.tides.bm2.heightM} m)
            </span>
          )}
          {activeTab === 'wind' && (
            <>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 bg-cyan-600 inline-block" /> Vent moyen (nds)</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-amber-500 inline-block" /> Rafales (nds)</span>
            </>
          )}
          {activeTab === 'comfort' && (
            <>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 bg-amber-500 inline-block" /> Air (°C)</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 bg-cyan-500 inline-block" /> Eau SST (°C)</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-rose-500 inline-block" /> UV plage</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 bg-sky-400/50 rounded-sm inline-block" /> Risque pluie (%)</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowTable((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 font-medium hover:text-cyan-600 dark:hover:text-cyan-400 cursor-pointer ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}
        >
          <Table2 className="w-3.5 h-3.5" />
          <span>{showTable ? 'Masquer le tableau horaire' : 'Tableau horaire complet'}</span>
          {showTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {showTable && (
        <div className="overflow-x-auto border-t pt-3 border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-left border-collapse tabular-nums">
            <thead>
              <tr className={`border-b ${borderCls} ${mutedCls} text-[11px]`}>
                <th className="py-2 pr-3 font-medium">Heure</th>
                <th className="py-2 px-2 font-medium text-right">Vagues</th>
                <th className="py-2 px-2 font-medium text-right">Houle</th>
                <th className="py-2 px-2 font-medium text-right">Période</th>
                <th className="py-2 px-2 font-medium text-right">Énergie</th>
                <th className="py-2 px-2 font-medium text-right">Vent / Raf.</th>
                <th className="py-2 px-2 font-medium text-right">Eau / Air</th>
                <th className="py-2 px-2 font-medium text-right">Marée</th>
                <th className="py-2 px-2 font-medium text-right">UV</th>
                <th className="py-2 pl-2 font-medium text-right">Pluie</th>
              </tr>
            </thead>
            <tbody className="font-mono divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {snapshot.hourly48h.slice(0, horizon === '24h' ? 24 : 48).map((row, idx) => (
                <tr key={`${row.time}-${idx}`} className={row.isNow ? (isLightMode ? 'bg-cyan-50/70' : 'bg-cyan-950/30') : ''}>
                  <td className="py-1.5 pr-3 font-sans font-medium whitespace-nowrap">
                    {row.isNow ? 'Maint.' : `${row.dayLabel} ${row.hourLabel}`}
                  </td>
                  <td className="py-1.5 px-2 text-right font-semibold text-cyan-700 dark:text-cyan-400">{row.waveHeightM.toFixed(1)} m</td>
                  <td className="py-1.5 px-2 text-right">{row.swellHeightM.toFixed(1)} m</td>
                  <td className="py-1.5 px-2 text-right">{row.wavePeriodSec} s</td>
                  <td className="py-1.5 px-2 text-right">{row.waveEnergyKwM.toFixed(1)} kW/m</td>
                  <td className="py-1.5 px-2 text-right whitespace-nowrap">
                    {row.windSpeedKnots}/{row.windGustKnots} nds <span className={`font-sans ${mutedCls}`}>{row.windDirectionCompass}</span>
                  </td>
                  <td className="py-1.5 px-2 text-right whitespace-nowrap">
                    <span className="text-cyan-700 dark:text-cyan-400">{row.waterTempC.toFixed(1)}°</span>
                    <span className={mutedCls}> / </span>
                    <span className="text-amber-600 dark:text-amber-400">{row.airTempC.toFixed(1)}°</span>
                  </td>
                  <td className="py-1.5 px-2 text-right">{snapshot.tides.isMicroTide ? '—' : `${row.tideHeightM.toFixed(1)} m`}</td>
                  <td className="py-1.5 px-2 text-right">{row.uvIndex.toFixed(1)}</td>
                  <td className="py-1.5 pl-2 text-right whitespace-nowrap">
                    {row.precipProbabilityPct}%{row.precipMm > 0 ? ` (${row.precipMm} mm)` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
