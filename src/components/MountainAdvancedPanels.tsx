import React, { useEffect, useState } from 'react';
import {
  Award,
  Camera,
  CloudLightning,
  Compass,
  ExternalLink,
  Mountain,
  Route,
  Snowflake,
  Thermometer,
  TrendingUp,
  Wind,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AspectDirection,
  ElevationStageProfile,
  MountainExtendedForecast,
  MountainMassif,
} from '../services/mountainWeatherService';
import { DataProvenanceBadge } from './DataProvenanceBadge';

interface AvalancheRoseSvgProps {
  criticalSlopes: AspectDirection[];
  beraLevel: 1 | 2 | 3 | 4 | 5;
  criticalAltitudeM: number;
  selectedAspect: AspectDirection;
  onSelectAspect: (dir: AspectDirection) => void;
}

const ORDERED_DIRECTIONS: AspectDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export const AvalancheRoseSvg: React.FC<AvalancheRoseSvgProps> = ({
  criticalSlopes,
  beraLevel,
  criticalAltitudeM,
  selectedAspect,
  onSelectAspect,
}) => {
  const cx = 80;
  const cy = 80;
  const outerR = 62;
  const innerR = 20;

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 160 160"
        className="w-40 h-40 select-none"
        role="img"
        aria-label={`Rose du danger d'avalanche niveau ${beraLevel} sur 5`}
      >
        <circle cx={cx} cy={cy} r={outerR} fill="#0f172a" stroke="#334155" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={innerR} fill="#020617" stroke="#475569" strokeWidth="1" />

        {ORDERED_DIRECTIONS.map((dir, index) => {
          const startDeg = index * 45 - 22.5 - 90;
          const endDeg = startDeg + 45;
          const startRad = (startDeg * Math.PI) / 180;
          const endRad = (endDeg * Math.PI) / 180;

          const isCritical = criticalSlopes.includes(dir);
          const isSelected = selectedAspect === dir;
          const rOuter = isCritical ? outerR : 46;

          const x1 = cx + innerR * Math.cos(startRad);
          const y1 = cy + innerR * Math.sin(startRad);
          const x2 = cx + rOuter * Math.cos(startRad);
          const y2 = cy + rOuter * Math.sin(startRad);
          const x3 = cx + rOuter * Math.cos(endRad);
          const y3 = cy + rOuter * Math.sin(endRad);
          const x4 = cx + innerR * Math.cos(endRad);
          const y4 = cy + innerR * Math.sin(endRad);

          const pathD = `M ${x1} ${y1} L ${x2} ${y2} A ${rOuter} ${rOuter} 0 0 1 ${x3} ${y3} L ${x4} ${y4} A ${innerR} ${innerR} 0 0 0 ${x1} ${y1} Z`;

          const fillColor = isCritical
            ? beraLevel >= 4
              ? '#e11d48'
              : beraLevel === 3
              ? '#f59e0b'
              : '#eab308'
            : '#1e293b';

          const midRad = ((startDeg + 22.5) * Math.PI) / 180;
          const lx = cx + 52 * Math.cos(midRad);
          const ly = cy + 52 * Math.sin(midRad);

          return (
            <g
              key={dir}
              onClick={() => onSelectAspect(dir)}
              className="cursor-pointer transition-opacity hover:opacity-90"
            >
              <path
                d={pathD}
                fill={fillColor}
                fillOpacity={isCritical ? 0.88 : 0.7}
                stroke={isSelected ? '#38bdf8' : '#0f172a'}
                strokeWidth={isSelected ? 2 : 1.2}
              />
              <text
                x={lx}
                y={ly + 3.5}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="800"
                fill={isCritical ? '#ffffff' : '#94a3b8'}
              >
                {dir}
              </text>
            </g>
          );
        })}

        <text x={cx} y={cy - 1} textAnchor="middle" fontSize="11" fontWeight="900" fill="#f8fafc">
          {beraLevel}/5
        </text>
        <text x={cx} y={cy + 9} textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#94a3b8">
          &ge;{criticalAltitudeM}m
        </text>
      </svg>
      <span className="text-[10px] text-slate-400 font-mono mt-1">
        Cliquez sur un versant pour analyser la pente
      </span>
    </div>
  );
};

interface MountainAdvancedPanelsProps {
  massif: MountainMassif;
  extended: MountainExtendedForecast | null;
  elevationStages: ElevationStageProfile[];
  isLightMode?: boolean;
}

export const MountainAdvancedPanels: React.FC<MountainAdvancedPanelsProps> = ({
  massif,
  extended,
  elevationStages,
  isLightMode = false,
}) => {
  const [webcams, setWebcams] = useState<Array<{ id: string; title: string; previewUrl: string; directUrl: string; provider: string }>>([]);

  useEffect(() => {
    let active = true;
    const cityName = massif.name.split('(')[0].trim();
    fetch(
      `/api/webcams?city=${encodeURIComponent(cityName)}&region=${encodeURIComponent(massif.range)}&lat=${massif.latitude}&lon=${massif.longitude}&altitude=${massif.altitudeBase}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && Array.isArray(json?.webcams)) {
          setWebcams(json.webcams.slice(0, 3));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [massif.id, massif.name, massif.latitude, massif.longitude]);

  const cardClass = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : 'bg-[#0F172A] border-slate-800 text-slate-100 shadow-xl';
  const boxClass = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/80 border-slate-800 text-slate-200';
  const muted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const profileChartData = elevationStages.map((st) => ({
    alt: `${st.altitudeM} m`,
    snowCm: st.snowDepthCm,
    tempC: st.tempC,
    windKmh: st.windSpeedKmh,
  }));

  return (
    <div className="space-y-6">
      {/* 1. Bonne Journée de Ski + Alertes Poudreuse & LPN Montante + Météo 3 Altitudes + Webcams */}
      {extended && (
        <div className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${cardClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/40 pb-4">
            <div className="flex items-center gap-2.5">
              <Award className="w-5 h-5 text-emerald-400" />
              <h3 className="text-lg font-black">
                Fiche Station Complète : Score Ski, 3 Altitudes &amp; Alertes Poudreuse — {massif.name}
              </h3>
            </div>
            <DataProvenanceBadge
              provenance="Calculé"
              source="Indice composite nivologique & Open-Meteo"
              updatedAt={extended.fetchedAt}
              isLightMode={isLightMode}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Score Bonne Journée de Ski */}
            <div className={`lg:col-span-4 rounded-xl border p-4 space-y-3 ${boxClass}`}>
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold uppercase tracking-wide ${muted}`}>
                  Indice « Bonne Journée de Ski »
                </span>
                <span className="text-2xl font-black font-mono tabular-nums text-emerald-400">
                  {extended.goodSkiDayScore}/100
                </span>
              </div>
              <div className="text-sm font-black text-sky-400">{extended.goodSkiDayLabel}</div>
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full"
                  style={{ width: `${extended.goodSkiDayScore}%` }}
                />
              </div>
              <ul className={`space-y-1 text-xs ${muted}`}>
                {extended.goodSkiDayFactors.map((f, i) => (
                  <li key={i}>• {f}</li>
                ))}
              </ul>
            </div>

            {/* Météo à 3 altitudes (Pied / Mi-pente / Sommet) */}
            <div className={`lg:col-span-5 rounded-xl border p-4 space-y-3 ${boxClass}`}>
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold uppercase tracking-wide ${muted}`}>
                  Météo Étagée (Pied / Mi-Pente / Sommet)
                </span>
                <DataProvenanceBadge provenance="Calculé" compact isLightMode={isLightMode} />
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                {[
                  {
                    label: 'Pied',
                    alt: massif.altitudeBase,
                    temp: massif.baseTempC ?? 1,
                    snow: massif.snowDepthBottomCm,
                  },
                  {
                    label: 'Mi-Pente',
                    alt: massif.nivoseElevationM,
                    temp: massif.nivoseTempC ?? -2,
                    snow: massif.nivoseSnowDepthCm ?? Math.round(massif.snowDepthTopCm * 0.7),
                  },
                  {
                    label: 'Sommet',
                    alt: massif.altitudePeak,
                    temp: massif.peakTempC ?? -6,
                    snow: massif.snowDepthTopCm,
                  },
                ].map((lvl) => (
                  <div key={lvl.label} className="rounded-lg border border-slate-700/60 p-2.5 space-y-1">
                    <div className="font-sans font-bold text-sky-400">{lvl.label}</div>
                    <div className={muted}>{lvl.alt} m</div>
                    <div className="font-black text-sm">{lvl.temp > 0 ? `+${lvl.temp}` : lvl.temp}°C</div>
                    <div className="text-cyan-400 font-bold">{lvl.snow} cm</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Alertes Poudreuse & LPN montante */}
            <div className={`lg:col-span-3 rounded-xl border p-4 space-y-2.5 ${boxClass}`}>
              <div className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5">
                <Snowflake className="w-4 h-4 text-cyan-400" />
                <span>Alertes Neige 72h</span>
              </div>
              <div
                className={`rounded-lg border p-2.5 text-xs ${
                  extended.powderAlert.active
                    ? 'bg-cyan-950/60 border-cyan-500/50 text-cyan-200'
                    : 'border-slate-800 text-slate-400'
                }`}
              >
                <div className="font-bold">
                  {extended.powderAlert.active ? 'ALERTE POUDREUSE ACTIVE' : 'Cumul 24/48/72h'}
                </div>
                <div className="font-mono tabular-nums mt-0.5">
                  +{extended.freshSnow24hCm} / +{extended.freshSnow48hCm} / +{extended.freshSnow72hCm} cm
                </div>
                <div className="mt-1">{extended.powderAlert.message}</div>
              </div>
              <div
                className={`rounded-lg border p-2.5 text-xs ${
                  extended.risingLpnAlert.active
                    ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                    : 'border-slate-800 text-slate-400'
                }`}
              >
                {extended.risingLpnAlert.message}
              </div>
            </div>
          </div>

          {/* Webcams Station en Direct */}
          {webcams.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-sky-400" />
                  <span>Webcams &amp; Panoramas Secteur {massif.name}</span>
                </span>
                <DataProvenanceBadge provenance="Officiel" source="Observatoires & Offices Tourisme" compact isLightMode={isLightMode} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {webcams.map((cam) => (
                  <a
                    key={cam.id}
                    href={cam.directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`rounded-xl border overflow-hidden group block ${boxClass}`}
                  >
                    <div className="h-28 overflow-hidden relative bg-slate-900">
                      <img
                        src={cam.previewUrl}
                        alt={cam.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-bold truncate">{cam.title}</div>
                      <div className={`text-[11px] truncate ${muted}`}>{cam.provider}</div>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Tendance Neige 7 Jours + LPN & Iso 0°C sur 3 Jours + Profil 200 m Graphique */}
      {extended && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className={`rounded-2xl border p-5 space-y-4 ${cardClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black">Enneigement Réel &amp; Chutes 7 Jours</h3>
                <p className={`text-xs ${muted}`}>
                  Évolution journalière (cm au sol et cumul de neige fraîche à {massif.nivoseElevationM} m)
                </p>
              </div>
              <DataProvenanceBadge provenance="Calculé" source="Open-Meteo + Recalage Nivôse" compact isLightMode={isLightMode} />
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={extended.daily7d}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#38bdf8' }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#22d3ee' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#020617',
                      borderColor: '#334155',
                      borderRadius: '10px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar yAxisId="right" dataKey="snowfallCm" name="Neige fraîche (cm)" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="left" type="monotone" dataKey="snowDepthCm" name="Manteau au sol (cm)" stroke="#38bdf8" strokeWidth={2.5} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className={`rounded-2xl border p-5 space-y-4 ${cardClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black">Coupe Verticale LPN &amp; Isotherme 0 °C (3 Jours)</h3>
                <p className={`text-xs ${muted}`}>
                  Altitude limite pluie/neige et niveau de gel horaire sur 72 heures
                </p>
              </div>
              <DataProvenanceBadge provenance="Calculé" source="Modèles altitude Open-Meteo" compact isLightMode={isLightMode} />
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={extended.lpn3d}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
                  <XAxis dataKey="timeLabel" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} unit="m" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#020617',
                      borderColor: '#334155',
                      borderRadius: '10px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="isoZeroM" name="Isotherme 0°C (m)" stroke="#818cf8" fill="#6366f1" fillOpacity={0.22} strokeWidth={2} />
                  <Area type="monotone" dataKey="lpnM" name="Limite Pluie/Neige (m)" stroke="#38bdf8" fill="#0ea5e9" fillOpacity={0.28} strokeWidth={2.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* 3. Profil Neige-Altitude Interactif par palier de 200 m */}
      {profileChartData.length > 0 && (
        <div className={`rounded-2xl border p-5 space-y-4 ${cardClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black">Profil Neige, Température &amp; Vent par Palier de 200 m</h3>
              <p className={`text-xs ${muted}`}>
                Comparatif altimétrique de {massif.altitudeBase} m à {massif.altitudePeak} m
              </p>
            </div>
            <DataProvenanceBadge provenance="Calculé" source="Modèle hypsométrique continu" compact isLightMode={isLightMode} />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={profileChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
                <XAxis dataKey="alt" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#38bdf8' }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#f59e0b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#020617',
                    borderColor: '#334155',
                    borderRadius: '10px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="left" dataKey="snowCm" name="Cote de neige (cm)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="windKmh" name="Vent moyen (km/h)" stroke="#f59e0b" strokeWidth={2} />
                <Line yAxisId="right" type="monotone" dataKey="tempC" name="Température (°C)" stroke="#f43f5e" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 4. Randonnée & Alpinisme + Route & Cols + Neige & Climat */}
      {extended && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Randonnée & Alpinisme */}
          <div className={`rounded-2xl border p-5 space-y-3 ${cardClass}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-black text-sm">
                <Compass className="w-4 h-4 text-sky-400" />
                <span>Randonnée &amp; Alpinisme</span>
              </div>
              <DataProvenanceBadge provenance="Calculé" compact isLightMode={isLightMode} />
            </div>
            <div className={`rounded-xl border p-3 space-y-2 text-xs ${boxClass}`}>
              <div className="flex items-center justify-between">
                <span className={`flex items-center gap-1 ${muted}`}>
                  <CloudLightning className="w-3.5 h-3.5 text-amber-400" /> Foudre en altitude (CAPE)
                </span>
                <span className="font-bold font-mono">
                  {extended.hikingSafety.lightningRiskLabel} ({extended.hikingSafety.capePeakJkg} J/kg)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className={`flex items-center gap-1 ${muted}`}>
                  <Wind className="w-3.5 h-3.5 text-indigo-400" /> Vent &amp; Ressenti sommet
                </span>
                <span className="font-bold font-mono tabular-nums">
                  {extended.hikingSafety.summitWindKmh} km/h ({extended.hikingSafety.summitWindChillC}°C)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className={muted}>Risque corniches &amp; plaques</span>
                <span className="font-bold text-amber-400">{extended.hikingSafety.corniceAndSlabRisk}</span>
              </div>
              <div className="pt-1 border-t border-slate-800/60">
                <span className={`block text-[11px] ${muted}`}>Heure de retour conseillée :</span>
                <span className="font-bold text-emerald-400">{extended.hikingSafety.recommendedReturnHour}</span>
              </div>
            </div>
            <a
              href={extended.hikingSafety.ignGeoportailUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white py-2.5 text-xs font-bold transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ouvrir la Carte IGN TOP25 (Géoportail)</span>
            </a>
          </div>

          {/* Route & Cols */}
          <div className={`rounded-2xl border p-5 space-y-3 ${cardClass}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-black text-sm">
                <Route className="w-4 h-4 text-amber-400" />
                <span>Routes &amp; État des Cols</span>
              </div>
              <DataProvenanceBadge provenance="Estimé" compact isLightMode={isLightMode} />
            </div>
            <div className="space-y-2">
              {extended.passes.map((pass) => (
                <div key={pass.name} className={`rounded-xl border p-3 text-xs space-y-1 ${boxClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {pass.name} ({pass.altitudeM} m)
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                        pass.status === 'OUVERT'
                          ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                          : pass.status === 'ÉQUIPEMENTS_OBLIGATOIRES'
                          ? 'bg-amber-950/70 border-amber-500/40 text-amber-300'
                          : 'bg-rose-950/70 border-rose-500/40 text-rose-300'
                      }`}
                    >
                      {pass.status === 'OUVERT'
                        ? 'OUVERT'
                        : pass.status === 'ÉQUIPEMENTS_OBLIGATOIRES'
                        ? 'CHAÎNES / 3PMSF'
                        : 'FERMÉ SAISON'}
                    </span>
                  </div>
                  <div className={`text-[11px] ${muted}`}>
                    {pass.roadCode} — {pass.reason}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Neige & Climat */}
          <div className={`rounded-2xl border p-5 space-y-3 ${cardClass}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-black text-sm">
                <TrendingUp className="w-4 h-4 text-rose-400" />
                <span>Neige &amp; Évolution Climatique</span>
              </div>
              <DataProvenanceBadge provenance="Calculé" compact isLightMode={isLightMode} />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className={`rounded-xl border p-3 ${boxClass}`}>
                <div className={`text-[11px] ${muted}`}>Anomalie durée neige</div>
                <div className="text-xl font-black font-mono tabular-nums text-amber-400 mt-0.5">
                  {extended.climateTrend.snowDurationAnomalyDays} j/an
                </div>
                <div className={`text-[10px] ${muted}`}>vs normale 1991–2020</div>
              </div>
              <div className={`rounded-xl border p-3 ${boxClass}`}>
                <div className={`text-[11px] ${muted}`}>Hausse Iso 0 °C</div>
                <div className="text-xl font-black font-mono tabular-nums text-rose-400 mt-0.5">
                  +{extended.climateTrend.isoZeroShiftMPerDecade} m
                </div>
                <div className={`text-[10px] ${muted}`}>par décennie</div>
              </div>
            </div>
            <p className={`text-xs leading-relaxed rounded-xl border p-3 ${boxClass}`}>
              <Thermometer className="w-3.5 h-3.5 inline mr-1.5 text-rose-400" />
              {extended.climateTrend.summary}
            </p>
            <div className={`text-[11px] flex items-center gap-1.5 ${muted}`}>
              <Mountain className="w-3.5 h-3.5" />
              <span>Indicateur climatique régional calculé sur profil altimétrique.</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
