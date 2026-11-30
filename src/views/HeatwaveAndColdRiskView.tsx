import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Droplets,
  Flame,
  MapPin,
  Moon,
  PhoneCall,
  ShieldAlert,
  Snowflake,
  Sun,
  Thermometer,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CurrentWeather, DailyForecast, LocationPoint } from '../types/weather';
import { DataProvenanceBadge } from '../components/DataProvenanceBadge';
import { FrostAndColdObservatoryCard } from '../components/FrostAndColdObservatoryCard';

interface HeatwaveAndColdRiskViewProps {
  mode: 'heatwave' | 'cold';
  station: LocationPoint;
  weather: CurrentWeather;
  dailyForecast: DailyForecast[];
  seniorMode?: boolean;
  tempUnit?: 'C' | 'F';
  isLightMode?: boolean;
  onOpenEmergencyMode?: () => void;
}

interface DeptHazardItem {
  level: string;
  phenomenon: string;
  label: string;
  expiresAt?: string;
}

export const HeatwaveAndColdRiskView: React.FC<HeatwaveAndColdRiskViewProps> = ({
  mode,
  station,
  weather,
  dailyForecast,
  seniorMode = false,
  tempUnit = 'C',
  isLightMode = false,
  onOpenEmergencyMode,
}) => {
  const [officialHazards, setOfficialHazards] = useState<DeptHazardItem[]>([]);
  const [vigilanceUpdatedAt, setVigilanceUpdatedAt] = useState<string | null>(null);
  const [activeUrbanDensity, setActiveUrbanDensity] = useState<'hypercentre' | 'urbain' | 'periurbain'>(() => {
    const pop = /paris|lyon|marseille|toulouse|nice|nantes|montpellier|strasbourg|bordeaux|lille/i.test(station.name);
    return pop ? 'hypercentre' : 'urbain';
  });

  const deptCode = useMemo(() => {
    const m = station.department?.match(/\((\d{2}|2A|2B)\)/i);
    return m ? m[1].toUpperCase() : '75';
  }, [station.department]);

  useEffect(() => {
    fetch('/api/vigilance-meteofrance')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.departmentHazards && Array.isArray(json.departmentHazards[deptCode])) {
          setOfficialHazards(json.departmentHazards[deptCode]);
        }
        if (json?.timestamp) setVigilanceUpdatedAt(json.timestamp);
      })
      .catch(() => {});
  }, [deptCode]);

  const formatTemp = (c: number) =>
    tempUnit === 'F' ? `${Math.round((c * 9) / 5 + 32)}°F` : `${c > 0 ? '+' : ''}${c.toFixed(1)}°C`;

  const caniculeHazard = officialHazards.find((h) => h.phenomenon === 'CANICULE') || null;
  const coldHazard = officialHazards.find((h) => h.phenomenon === 'GRAND_FROID' || h.phenomenon === 'NEIGE_VERGLAS') || null;

  // Urban Heat Island (ICU) overnight delta estimation (°C)
  const uhiBaseC = activeUrbanDensity === 'hypercentre' ? 3.8 : activeUrbanDensity === 'urbain' ? 2.2 : 0.9;
  const windMitigation = Math.min(0.65, (weather.windSpeed || 10) / 38);
  const cloudCoverPct = weather.cloudCoverTotalPct ?? weather.synopticConditions?.cloudCoverTotalPct ?? 25;
  const cloudMitigation = cloudCoverPct > 70 ? 0.3 : 0;
  const uhiDeltaC = Number(Math.max(0.4, uhiBaseC * (1 - windMitigation - cloudMitigation * 0.5)).toFixed(1));
  const urbanNightTempC = Number((weather.tempMin + uhiDeltaC).toFixed(1));

  // Tropical Nights (Tmin >= 20°C) forecast analysis across 7 days
  const tropicalForecast = useMemo(() => {
    return dailyForecast.slice(0, 7).map((d) => {
      const ruralMin = Number(d.tempMin.toFixed(1));
      const cityMin = Number((d.tempMin + uhiDeltaC).toFixed(1));
      return {
        day: new Date(d.date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }),
        ruralMin,
        cityMin,
        tempMax: Number(d.tempMax.toFixed(1)),
        isTropicalRural: ruralMin >= 20,
        isTropicalUrban: cityMin >= 20,
      };
    });
  }, [dailyForecast, uhiDeltaC]);

  const tropicalDaysCount = tropicalForecast.filter((d) => d.isTropicalUrban).length;

  const surface = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/90 border-slate-800 text-slate-100 shadow-xl';
  const box = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/80 border-slate-800 text-slate-200';
  const muted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className={`rounded-2xl border p-5 sm:p-6 ${surface}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <DataProvenanceBadge
              provenance={
                (mode === 'heatwave' && caniculeHazard) || (mode === 'cold' && coldHazard)
                  ? 'Officiel'
                  : 'Calculé'
              }
              source={
                (mode === 'heatwave' && caniculeHazard) || (mode === 'cold' && coldHazard)
                  ? 'MeteoAlarm / Vigilance Météo-France'
                  : 'Modèle Thermique Station + Prévisions 7j'
              }
              updatedAt={vigilanceUpdatedAt}
              isLightMode={isLightMode}
            />
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2.5">
              {mode === 'heatwave' ? (
                <Sun className="w-7 h-7 text-amber-500 shrink-0" />
              ) : (
                <Snowflake className="w-7 h-7 text-cyan-400 shrink-0" />
              )}
              <span>
                {mode === 'heatwave'
                  ? `Risque Canicule, Îlots de Chaleur & Nuits Tropicales — ${station.name}`
                  : `Risque Grand Froid, Verglas & Vulnérabilité — ${station.name}`}
              </span>
            </h1>
            <p className={`text-xs sm:text-sm flex flex-wrap items-center gap-2 ${muted}`}>
              <MapPin className="w-4 h-4 text-emerald-500" />
              <span>
                Département {deptCode} • T° actuelle {formatTemp(weather.temperature)} (Ressenti{' '}
                {formatTemp(weather.feelsLike)})
              </span>
            </p>
          </div>

          {onOpenEmergencyMode && (
            <button
              type="button"
              onClick={onOpenEmergencyMode}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black transition self-start"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Numéros Urgence (15 / 115 / 112)</span>
            </button>
          )}
        </div>
      </div>

      {mode === 'heatwave' ? (
        <div className="space-y-6">
          {/* KPIs Canicule / ICU / Nuits Tropicales */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className={`rounded-2xl border p-5 space-y-2 ${surface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold uppercase ${muted}`}>Vigilance Canicule Dép. {deptCode}</span>
                <DataProvenanceBadge provenance="Officiel" compact isLightMode={isLightMode} />
              </div>
              <div className="text-xl font-black text-amber-400">
                {caniculeHazard ? caniculeHazard.label : 'Pas de vigilance Canicule active'}
              </div>
              <p className={`text-xs ${muted}`}>
                Flux officiel MeteoAlarm France surveillant les seuils départementaux biométéorologiques jour/nuit.
              </p>
            </div>

            <div className={`rounded-2xl border p-5 space-y-2 ${surface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold uppercase flex items-center gap-1 ${muted}`}>
                  <Building2 className="w-3.5 h-3.5 text-orange-400" /> Îlot de Chaleur Urbain (ICU)
                </span>
                <DataProvenanceBadge provenance="Calculé" compact isLightMode={isLightMode} />
              </div>
              <div className="text-2xl font-black font-mono tabular-nums text-orange-400">
                +{uhiDeltaC} °C la nuit
              </div>
              <div className="flex flex-wrap gap-1 pt-1">
                {(['hypercentre', 'urbain', 'periurbain'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setActiveUrbanDensity(tier)}
                    className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                      activeUrbanDensity === tier
                        ? 'bg-orange-600 border-orange-500 text-white'
                        : box
                    }`}
                  >
                    {tier === 'hypercentre' ? 'Hypercentre minéral' : tier === 'urbain' ? 'Urbain dense' : 'Périurbain'}
                  </button>
                ))}
              </div>
              <p className={`text-xs ${muted}`}>
                Minima nocturne urbain estimé : <strong>{formatTemp(urbanNightTempC)}</strong> (vs {formatTemp(weather.tempMin)} en campagne).
              </p>
            </div>

            <div className={`rounded-2xl border p-5 space-y-2 ${surface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold uppercase flex items-center gap-1 ${muted}`}>
                  <Moon className="w-3.5 h-3.5 text-rose-400" /> Nuits Tropicales (&ge; 20 °C)
                </span>
                <DataProvenanceBadge provenance="Calculé" compact isLightMode={isLightMode} />
              </div>
              <div className="text-2xl font-black font-mono tabular-nums text-rose-400">
                {tropicalDaysCount} / 7 nuits
              </div>
              <p className={`text-xs ${muted}`}>
                Nombre de nuits sur les 7 prochains jours où la température minimale reste supérieure ou égale à 20 °C en zone bâtie.
              </p>
            </div>
          </div>

          {/* Graphique Tmax / Tmin Rural vs ICU */}
          <div className={`rounded-2xl border p-5 space-y-4 ${surface}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black">Prévision 7 Jours : Températures Nocturnes Rurales vs Îlot Urbain</h2>
                <p className={`text-xs ${muted}`}>
                  Permet d’anticiper le non-rafraîchissement nocturne et la fatigue thermique des logements
                </p>
              </div>
              <DataProvenanceBadge provenance="Calculé" source="Open-Meteo + Paramètre ICU" isLightMode={isLightMode} />
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={tropicalForecast}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isLightMode ? '#e2e8f0' : '#334155'} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: isLightMode ? '#334155' : '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 11, fill: isLightMode ? '#334155' : '#94a3b8' }} unit="°C" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isLightMode ? '#ffffff' : '#020617',
                      borderColor: isLightMode ? '#cbd5e1' : '#334155',
                      borderRadius: '10px',
                    }}
                  />
                  <Area type="monotone" dataKey="tempMax" name="Max diurne (°C)" stroke="#ef4444" fill="#ef4444" fillOpacity={0.18} strokeWidth={2.5} />
                  <Area type="monotone" dataKey="cityMin" name="Min nuit urbaine ICU (°C)" stroke="#f97316" fill="#f97316" fillOpacity={0.22} strokeWidth={2} />
                  <Area type="monotone" dataKey="ruralMin" name="Min nuit rurale (°C)" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.15} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Consignes Santé & Vulnérabilité Canicule */}
          <div className={`rounded-2xl border p-5 space-y-3 ${surface}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black flex items-center gap-2">
                <Droplets className="w-4 h-4 text-sky-400" />
                <span>Prévention Canicule &amp; Personnes Fragiles</span>
              </h3>
              <DataProvenanceBadge provenance="Officiel" source="Santé Publique France" compact isLightMode={isLightMode} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
              <div className={`rounded-xl border p-3.5 ${box}`}>
                <strong className="block mb-1 text-amber-400">Hydratation &amp; Habitat</strong>
                Boire 1,5 à 2 L d&apos;eau par jour sans attendre la sensation de soif. Fermer volets et fenêtres en journée, ventiler la nuit dès que l&apos;air extérieur devient plus frais.
              </div>
              <div className={`rounded-xl border p-3.5 ${box}`}>
                <strong className="block mb-1 text-rose-400">Urgence Coup de Chaleur (15 / 112)</strong>
                En cas de fièvre &gt; 40 °C, peau chaude et sèche, propos incohérents ou malaise brutal : alerter immédiatement le <strong>15</strong>, placer la personne à l&apos;ombre et l&apos;arroser d&apos;eau tempérée.
              </div>
            </div>
          </div>
        </div>
      ) : (
        <FrostAndColdObservatoryCard
          station={station}
          seniorMode={seniorMode}
          tempUnit={tempUnit}
          weather={weather}
          officialColdAlert={coldHazard ? { level: coldHazard.level, label: coldHazard.label } : null}
        />
      )}
    </div>
  );
};
