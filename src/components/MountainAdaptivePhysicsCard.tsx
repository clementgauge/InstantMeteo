import React, { useState } from 'react';
import {
  Mountain,
  Wind,
  Thermometer,
  CloudSnow,
  Activity,
  Compass,
  Info,
  Layers,
} from 'lucide-react';
import {
  FRENCH_MOUNTAIN_MASSIFS_PROFILES,
  calculateAdaptiveMassifDiagnosis,
} from '../services/mountainAdaptivePhysicsService';
import { MountainTelemetrySnapshot } from '../types/mountain';
import { formatAgeLabel } from '../services/mountainStore';

interface MountainAdaptivePhysicsCardProps {
  seniorMode?: boolean;
  tempUnit?: 'C' | 'F';
  snapshot?: MountainTelemetrySnapshot | null;
  isLightMode?: boolean;
}

export const MountainAdaptivePhysicsCard: React.FC<MountainAdaptivePhysicsCardProps> = ({
  seniorMode = false,
  tempUnit = 'C',
  snapshot = null,
  isLightMode = false,
}) => {
  const [selectedMassifId, setSelectedMassifId] = useState<string>('alpes-nord-montblanc');

  const baseTempC = 8.0;
  const baseWindKmh = 25;
  const precipIntensityMm = 3.5;
  const humidityPct = 80;

  const fallbackDiagnosis = !snapshot
    ? calculateAdaptiveMassifDiagnosis(
        selectedMassifId,
        baseTempC,
        500,
        baseWindKmh,
        humidityPct,
        precipIntensityMm,
        false
      )
    : null;

  const toDisplayTemp = (celsius: number | null): string => {
    if (celsius === null || !Number.isFinite(celsius)) return 'N/D';
    if (tempUnit === 'F') {
      const f = Math.round((celsius * 9) / 5 + 32);
      return `${f}°F`;
    }
    return `${celsius > 0 ? `+${celsius}` : celsius} °C`;
  };

  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/90';
  const cardCls = isLightMode ? 'bg-white text-slate-900 shadow-sm' : 'bg-[#0b1324] text-slate-100';
  const subCardCls = isLightMode ? 'bg-slate-50 border-slate-200/90' : 'bg-slate-900/65 border-slate-800/80';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  // MODE 1 : Synchronisé sur le store unique de la station sélectionnée (Module Montagne)
  if (snapshot) {
    const { resort } = snapshot;
    const iso0 = snapshot.isotherm0.value;
    const tw0 = snapshot.wetBulbZero.value;
    const lpn = snapshot.rainSnowLimit.value;
    const windSpd = snapshot.windPeakSpeed.value;
    const windGust = snapshot.windPeakGust.value;
    const inversions = snapshot.verticalProfile.filter((p) => p.isInversionLayer);
    const meanLapse = (() => {
      const rates = snapshot.verticalProfile
        .map((p) => p.localLapseRateCPer100m)
        .filter((r): r is number => r !== null);
      if (rates.length === 0) return null;
      return Number((rates.reduce((a, b) => a + b, 0) / rates.length).toFixed(2));
    })();

    return (
      <section
        id="mountain-adaptive-physics-card"
        className={`rounded-xl border ${borderCls} ${cardCls} overflow-hidden`}
      >
        <div className={`px-5 py-4 border-b ${borderCls} flex flex-wrap items-center justify-between gap-3`}>
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
              <Mountain className="h-4 w-4" />
              <span>Physique verticale synchronisée</span>
            </div>
            <h3 className={`font-bold mt-0.5 ${seniorMode ? 'text-xl' : 'text-base sm:text-lg'}`}>
              Synthèse thermodynamique · {resort.name}
            </h3>
            <p className={`text-xs ${mutedCls} mt-0.5`}>
              Régime : {resort.topographicRegime} · {formatAgeLabel(snapshot.isotherm0.ageMinutes)}
            </p>
          </div>
          <div className={`rounded-lg border ${subCardCls} px-3.5 py-2 text-right tabular-nums`}>
            <div className={`text-[11px] ${mutedCls}`}>Sommet domaine</div>
            <div className="text-sm font-bold">
              {resort.altitudePeak} m · {toDisplayTemp(snapshot.tempPeak.value)}
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className={`rounded-xl border ${subCardCls} p-3.5`}>
            <div className={`text-xs flex items-center justify-between ${mutedCls}`}>
              <span>LPN partagée</span>
              <CloudSnow className="h-4 w-4 text-blue-400" />
            </div>
            <div className="text-xl font-bold mt-1">{lpn !== null ? `${lpn} m` : 'N/D'}</div>
            <div className={`text-xs ${mutedCls} mt-0.5`}>
              Tenue au sol (LTN) : {snapshot.groundSnowLimit.value !== null ? `${snapshot.groundSnowLimit.value} m` : 'N/D'}
            </div>
          </div>

          <div className={`rounded-xl border ${subCardCls} p-3.5`}>
            <div className={`text-xs flex items-center justify-between ${mutedCls}`}>
              <span>Isotherme 0 °C libre</span>
              <Thermometer className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="text-xl font-bold mt-1">{iso0 !== null ? `${iso0} m` : 'N/D'}</div>
            <div className={`text-xs ${mutedCls} mt-0.5`}>
              Thermomètre mouillé Tw=0 : {tw0 !== null ? `${tw0} m` : 'N/D'}
            </div>
          </div>

          <div className={`rounded-xl border ${subCardCls} p-3.5`}>
            <div className={`text-xs flex items-center justify-between ${mutedCls}`}>
              <span>Vent crête modèle</span>
              <Wind className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="text-xl font-bold mt-1">{windSpd !== null ? `${windSpd} km/h` : 'N/D'}</div>
            <div className={`text-xs ${mutedCls} mt-0.5`}>
              Rafales : {windGust !== null ? `${windGust} km/h` : 'N/D'}
            </div>
          </div>

          <div className={`rounded-xl border ${subCardCls} p-3.5`}>
            <div className={`text-xs flex items-center justify-between ${mutedCls}`}>
              <span>Gradient moyen colonne</span>
              <Activity className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-xl font-bold mt-1">
              {meanLapse !== null ? `${meanLapse > 0 ? `+${meanLapse}` : meanLapse} °C/100m` : 'N/D'}
            </div>
            <div className={`text-xs ${mutedCls} mt-0.5`}>
              {inversions.length > 0
                ? `${inversions.length} inversion(s) observée(s) sur la coupe`
                : 'Gradient issu des paliers MNT Open-Meteo'}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // MODE 2 : Simulateur pédagogique autonome (utilisé hors Module Montagne dans GigaBulletinView)
  const diagnosis = fallbackDiagnosis!;
  return (
    <div
      id="mountain-adaptive-physics-card"
      className="rounded-xl border border-slate-800 bg-[#0b1220] overflow-hidden space-y-5"
    >
      <div className="p-5 border-b border-slate-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white shrink-0">
              <Mountain className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-sky-400">
                Simulateur Pédagogique de Massif · Dérivé Physique
              </div>
              <h2 className={`font-bold text-white mt-0.5 ${seniorMode ? 'text-2xl' : 'text-lg'}`}>
                Physique Orographique par Massif
              </h2>
              <p className="text-xs text-slate-400 mt-1 max-w-3xl">
                Modèle théorique de gradient vertical, effet Venturi et abaissement de LPN par isothermie (scénario type plaine +8 °C).
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-right font-mono">
            <div className="text-[10px] uppercase text-slate-400">Sommet témoin</div>
            <div className="text-xs font-bold text-white">{diagnosis.massif.representativePeak}</div>
            <div className="text-xs text-sky-300">
              {diagnosis.massif.peakAltitudeM} m · {toDisplayTemp(diagnosis.peakTempC)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="text-[10px] uppercase text-slate-400">LPN simulée</div>
            <div className="text-xl font-bold text-white mt-1">{diagnosis.effectiveLpnM} m</div>
            <div className="text-[11px] font-sans text-slate-400">
              {diagnosis.isothermyDropM > 0 ? `-${diagnosis.isothermyDropM} m par isothermie` : 'Régime standard'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="text-[10px] uppercase text-slate-400">Iso 0 °C simulé</div>
            <div className="text-xl font-bold text-white mt-1">{diagnosis.synopticIsoZeroM} m</div>
            <div className="text-[11px] font-sans text-slate-400">Tw=0 : {diagnosis.wetBulbZeroM} m</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="text-[10px] uppercase text-slate-400">Vent crête</div>
            <div className="text-xl font-bold text-white mt-1">{diagnosis.crestWindKmh} km/h</div>
            <div className="text-[11px] font-sans text-slate-400">Rafales : {diagnosis.crestGustKmh} km/h</div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="text-[10px] uppercase text-slate-400">Gradient moyen</div>
            <div className="text-xl font-bold text-white mt-1">-{diagnosis.verticalLapseRateCPer100m} °C/100m</div>
            <div className="text-[11px] font-sans text-slate-400">
              {diagnosis.isInversionActive ? 'Inversion simulée en cuvette' : 'Gradient standard'}
            </div>
          </div>
        </div>
      </div>

      <div className="px-5 pb-5 space-y-4">
        <div className="text-xs font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Compass className="h-3.5 w-3.5 text-sky-400" />
          <span>Massifs de référence</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {FRENCH_MOUNTAIN_MASSIFS_PROFILES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMassifId(m.id)}
              className={`p-2.5 rounded-lg text-left border transition cursor-pointer ${
                m.id === selectedMassifId
                  ? 'border-sky-500 bg-sky-950/50 text-white'
                  : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="text-[10px] font-mono uppercase text-sky-400">{m.domain}</div>
              <div className="text-xs font-bold truncate mt-0.5">{m.name}</div>
              <div className="text-[10px] text-slate-400 mt-1">{m.peakAltitudeM} m</div>
            </button>
          ))}
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-300 flex items-start gap-2">
          <Info className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
          <span>{diagnosis.tacticalAdvice}</span>
        </div>

        <details className="rounded-lg border border-slate-800 bg-slate-950/60">
          <summary className="px-3 py-2 text-xs font-mono text-slate-300 cursor-pointer flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            <span>Afficher le profil théorique par paliers ({diagnosis.altitudeStages.length} niveaux)</span>
          </summary>
          <div className="overflow-x-auto border-t border-slate-800">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-slate-900 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2">Alt.</th>
                  <th className="px-3 py-2">T° air</th>
                  <th className="px-3 py-2">Tw</th>
                  <th className="px-3 py-2">Vent (Raf.)</th>
                  <th className="px-3 py-2">Phase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {diagnosis.altitudeStages.map((s) => (
                  <tr key={s.altitudeM}>
                    <td className="px-3 py-1.5 font-bold text-white">{s.altitudeM} m</td>
                    <td className="px-3 py-1.5">{toDisplayTemp(s.temperatureC)}</td>
                    <td className="px-3 py-1.5">{toDisplayTemp(s.wetBulbC)}</td>
                    <td className="px-3 py-1.5">{s.windSpeedKmh} ({s.windGustKmh}) km/h</td>
                    <td className="px-3 py-1.5 font-sans">{s.precipPhase}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </div>
  );
};
