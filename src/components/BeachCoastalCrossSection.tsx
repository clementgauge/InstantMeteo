import React from 'react';
import { Waves, ShieldAlert, Sun, Wind, Thermometer, Compass } from 'lucide-react';
import type { BeachFullSnapshot } from '../services/beachWeatherService';

interface BeachCoastalCrossSectionProps {
  snapshot: BeachFullSnapshot;
  isLightMode?: boolean;
}

export const BeachCoastalCrossSection: React.FC<BeachCoastalCrossSectionProps> = ({
  snapshot,
  isLightMode = false,
}) => {
  const { spot, tides, waveEnergyKwM, wavePowerLabel, surfSizeLabel, wetsuit } = snapshot;

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0b1324] border-slate-800 text-slate-100';
  const subCls = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-900/60 border-slate-800';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const deltaTemp = Math.abs(Number((spot.airTempC - spot.waterTempC).toFixed(1)));
  const hydrocutionRisk = deltaTemp >= 10 ? 'Élevé' : deltaTemp >= 6 ? 'Modéré' : 'Faible';

  return (
    <section className={`rounded-xl border p-5 space-y-4 ${cardCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
            Équipement, énergie de houle &amp; sécurité baignade
          </div>
          <h3 className="text-base sm:text-lg font-bold mt-0.5">
            Repères techniques du spot · {spot.name.split(',')[0]}
          </h3>
        </div>
        <div className={`text-xs font-mono tabular-nums ${mutedCls}`}>
          Puissance : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{waveEnergyKwM} kW/m</strong> · {wavePowerLabel}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className={`p-3.5 rounded-lg border ${subCls} space-y-1.5`}>
          <div className="flex items-center justify-between">
            <span className={`font-medium flex items-center gap-1.5 ${mutedCls}`}>
              <Waves className="w-3.5 h-3.5 text-cyan-500" />
              Taille au déferlement
            </span>
            <span className="font-mono font-semibold">{spot.wavePeriodSec} s</span>
          </div>
          <div className="font-semibold text-sm">{surfSizeLabel}</div>
          <div className={mutedCls}>
            Houle primaire {spot.swellHeightM ?? spot.waveHeightM} m · Mer du vent {spot.windWaveHeightM ?? 0.3} m
          </div>
        </div>

        <div className={`p-3.5 rounded-lg border ${subCls} space-y-1.5`}>
          <div className="flex items-center justify-between">
            <span className={`font-medium flex items-center gap-1.5 ${mutedCls}`}>
              <Thermometer className="w-3.5 h-3.5 text-sky-500" />
              Combinaison conseillée
            </span>
            <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400">{wetsuit.thickness}</span>
          </div>
          <div className="font-semibold text-sm">{wetsuit.label}</div>
          <div className={mutedCls}>{wetsuit.detail}</div>
        </div>

        <div className={`p-3.5 rounded-lg border ${subCls} space-y-1.5`}>
          <div className="flex items-center justify-between">
            <span className={`font-medium flex items-center gap-1.5 ${mutedCls}`}>
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
              Choc thermique / Hydrocution
            </span>
            <span
              className={`font-semibold ${
                hydrocutionRisk === 'Élevé'
                  ? 'text-rose-600 dark:text-rose-400'
                  : hydrocutionRisk === 'Modéré'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {hydrocutionRisk}
            </span>
          </div>
          <div className="font-semibold text-sm tabular-nums">
            Écart air-eau : {deltaTemp} °C
          </div>
          <div className={mutedCls}>
            Air {spot.airTempC} °C / Eau {spot.waterTempC} °C. Entrée progressive recommandée.
          </div>
        </div>

        <div className={`p-3.5 rounded-lg border ${subCls} space-y-1.5`}>
          <div className="flex items-center justify-between">
            <span className={`font-medium flex items-center gap-1.5 ${mutedCls}`}>
              <Compass className="w-3.5 h-3.5 text-indigo-500" />
              Vent, visibilité &amp; soleil
            </span>
            <span className="font-mono font-semibold">
              {snapshot.currentPressureHpa !== null ? `${snapshot.currentPressureHpa} hPa` : '—'}
            </span>
          </div>
          <div className="font-semibold text-sm">
            {tides.windOrientation.type.split(' (')[0]}
          </div>
          <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums ${mutedCls}`}>
            <span className="inline-flex items-center gap-1">
              <Wind className="w-3 h-3" />
              Visi {snapshot.currentVisibilityKm !== null ? `${snapshot.currentVisibilityKm} km` : '—'}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Sun className="w-3 h-3 text-amber-500" />
              {snapshot.sunriseToday || '—'} / {snapshot.sunsetToday || '—'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
