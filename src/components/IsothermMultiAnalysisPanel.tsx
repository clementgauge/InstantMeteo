import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Compass,
  Layers,
  Radar,
  ShieldCheck,
  Snowflake,
} from 'lucide-react';
import { IsothermMultiAnalysisReport } from '../utils/isothermCalculations';

interface IsothermMultiAnalysisPanelProps {
  report: IsothermMultiAnalysisReport;
  locationLabel: string;
  altitudeMeters: number;
  isLightMode?: boolean;
  compact?: boolean;
}

export const IsothermMultiAnalysisPanel: React.FC<IsothermMultiAnalysisPanelProps> = ({
  report,
  locationLabel,
  altitudeMeters,
  isLightMode = false,
  compact = false,
}) => {
  const [showAllNotes, setShowAllNotes] = useState<boolean>(false);

  const surfaceCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : 'bg-[#0b1324] border-slate-800/90 text-slate-100';
  const subCls = isLightMode
    ? 'bg-slate-50 border-slate-200/90'
    : 'bg-slate-900/75 border-slate-800/80';
  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/80';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';
  const headBgCls = isLightMode
    ? 'bg-slate-50/90'
    : 'bg-slate-900/60';

  const confidenceColor =
    report.confidencePct >= 86
      ? 'text-emerald-500'
      : report.confidencePct >= 72
      ? 'text-sky-400'
      : report.confidencePct >= 58
      ? 'text-amber-400'
      : 'text-orange-400';

  const fmtM = (val: number | null | undefined) =>
    typeof val === 'number' && Number.isFinite(val) ? `${val.toLocaleString('fr-FR')} m` : 'N/D';

  const methodCards = [
    {
      label: 'Consensus NWP',
      sub: `${report.inlierCount}/${report.modelCount || report.inlierCount} modèles retenus`,
      value: fmtM(report.consensusModelsIso0M),
      accent: 'text-sky-400',
    },
    {
      label: 'Radiosondage libre',
      sub:
        report.observedColumnLapseCPer100m !== null
          ? `Colonne ${report.observedColumnLapseCPer100m > 0 ? '+' : ''}${report.observedColumnLapseCPer100m.toFixed(2)} °C/100m`
          : '1000–500 hPa filtré Psol',
      value: fmtM(report.soundingPrimaryIso0M),
      accent: 'text-cyan-400',
    },
    report.terrainLadderIso0M !== null
      ? {
          label: 'Profil MNT 100 m',
          sub: 'Croisement direct terrain',
          value: fmtM(report.terrainLadderIso0M),
          accent: 'text-indigo-400',
        }
      : {
          label: 'Thermomètre mouillé Tw=0',
          sub: 'Psychrométrie Stull colonne',
          value: fmtM(report.wetBulbZeroM),
          accent: 'text-indigo-400',
        },
    {
      label: 'Formule calibrée HR',
      sub: `Gradient -${report.calibratedLapseCPer100m.toFixed(2).replace('.', ',')} °C/100m`,
      value: fmtM(report.calibratedSurfaceIso0M),
      accent: isLightMode ? 'text-slate-800' : 'text-slate-200',
    },
    {
      label: 'Référence OACI & LPN',
      sub: `LPN active ${fmtM(report.lpnActiveM)} · LTN ${fmtM(report.ltnM)}`,
      value: fmtM(report.standardOaciIso0M),
      accent: mutedCls,
    },
  ];

  return (
    <section className={`rounded-xl border ${surfaceCls} overflow-hidden`}>
      {/* Header Summary Strip */}
      <div className={`px-4 sm:px-5 py-3.5 border-b ${borderCls} ${headBgCls} flex flex-wrap items-center justify-between gap-3`}>
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-500">
            <Radar className="h-4 w-4" />
            <span>Fiabilisation multi-analyses · Isotherme 0 °C &amp; profil vertical</span>
          </div>
          <h4 className="text-sm sm:text-base font-bold tracking-tight">
            {locationLabel} ({altitudeMeters.toLocaleString('fr-FR')} m) — Iso 0 °C certifié :{' '}
            <span className="font-mono tabular-nums text-sky-400">
              {report.finalIso0M.toLocaleString('fr-FR')} m
            </span>
          </h4>
          <p className={`text-[11px] ${mutedCls}`}>
            Méthode dominante : {report.dominantMethodLabel}
            {report.spreadMinM !== null && report.spreadMaxM !== null && (
              <>
                {' · '}Enveloppe NWP :{' '}
                <span className="font-mono tabular-nums font-semibold">
                  {report.spreadMinM.toLocaleString('fr-FR')}–{report.spreadMaxM.toLocaleString('fr-FR')} m
                </span>
                {report.stdDevM !== null ? ` (±${report.stdDevM} m)` : ''}
              </>
            )}
            {report.worldZoneLabel && (
              <>
                {' · '}
                <span className="font-medium">{report.worldZoneLabel}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-4 tabular-nums">
          <div className="text-right">
            <div className={`text-[10px] uppercase tracking-wider font-semibold ${mutedCls}`}>
              Indice de confiance
            </div>
            <div className={`text-sm sm:text-base font-bold font-mono flex items-center justify-end gap-1.5 ${confidenceColor}`}>
              <ShieldCheck className="h-4 w-4" />
              <span>
                {report.confidencePct}% · {report.confidenceLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className={`${compact ? 'p-4 space-y-3.5' : 'p-4 sm:p-5 space-y-4'}`}>
        {/* Parallel Methods Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {methodCards.map((card) => (
            <div key={card.label} className={`rounded-lg border ${subCls} px-3 py-2.5 space-y-1`}>
              <div className={`text-[11px] font-semibold truncate ${mutedCls}`}>{card.label}</div>
              <div className={`text-base sm:text-lg font-bold font-mono tabular-nums ${card.accent}`}>
                {card.value}
              </div>
              <div className={`text-[11px] leading-snug ${mutedCls}`}>{card.sub}</div>
            </div>
          ))}
        </div>

        {/* Thermal Stratification / Warm Nose / Cold Pool Alerts */}
        {(report.hasSurfaceInversion || report.hasElevatedWarmNose || report.isothermieDropM >= 100) && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs space-y-1 ${
              isLightMode
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-amber-950/25 border-amber-500/40 text-amber-100'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-amber-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {report.hasElevatedWarmNose && report.hasSurfaceInversion
                  ? 'Double singularité détectée : lac d’air froid en basse couche + langue douce en altitude'
                  : report.hasElevatedWarmNose
                  ? 'Nez chaud d’altitude détecté (croisement 0 °C multiple)'
                  : report.hasSurfaceInversion
                  ? 'Inversion thermique en basse couche détectée'
                  : 'Refroidissement par isothermie de précipitation actif'}
              </span>
            </div>
            {report.warmNoseSummary && <p className="text-[11px] leading-relaxed">{report.warmNoseSummary}</p>}
            {report.hasSurfaceInversion && (
              <p className="text-[11px] leading-relaxed">
                L’air froid est plaqué au sol à {altitudeMeters.toLocaleString('fr-FR')} m sous une couche plus douce :
                une extrapolation linéaire depuis le sol sous-estimerait fortement l’isotherme 0 °C libre (
                <span className="font-mono tabular-nums">{report.finalIso0M.toLocaleString('fr-FR')} m</span>).
              </p>
            )}
            {report.isothermieDropM >= 100 && (
              <p className="text-[11px] leading-relaxed flex items-center gap-1.5">
                <Snowflake className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                <span>
                  Chaleur latente de fusion : abaissement LPN de{' '}
                  <strong className="font-mono tabular-nums">-{report.isothermieDropM} m</strong> (LPN nominale{' '}
                  <span className="font-mono tabular-nums">{report.lpnNominalM} m</span> → LPN active{' '}
                  <strong className="font-mono tabular-nums">{report.lpnActiveM} m</strong>).
                </span>
              </p>
            )}
          </div>
        )}

        {/* Spatial Differentiation: Valleys, Slopes & Orographic Sectors */}
        {report.zoneIsotherms && report.zoneIsotherms.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold">
                <Compass className="h-3.5 w-3.5 text-sky-400" />
                <span>Variation de l’isotherme 0 °C selon les vallées, versants &amp; secteurs</span>
              </div>
              <span className={`text-[11px] font-mono tabular-nums font-semibold ${mutedCls}`}>
                Fourchette locale : {report.zoneSpreadMinM.toLocaleString('fr-FR')} –{' '}
                {report.zoneSpreadMaxM.toLocaleString('fr-FR')} m
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {report.zoneIsotherms.map((z) => {
                const deltaText =
                  z.deltaVsSynopticM === 0
                    ? 'Référence'
                    : `${z.deltaVsSynopticM > 0 ? '+' : ''}${z.deltaVsSynopticM} m`;
                const badgeCls =
                  z.tone === 'cold'
                    ? isLightMode
                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                      : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                    : z.tone === 'warm'
                    ? isLightMode
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : isLightMode
                    ? 'bg-slate-100 text-slate-700 border-slate-300'
                    : 'bg-slate-800 text-slate-300 border-slate-700';

                const valueCls =
                  z.tone === 'cold'
                    ? 'text-sky-400'
                    : z.tone === 'warm'
                    ? 'text-amber-400'
                    : isLightMode
                    ? 'text-slate-900'
                    : 'text-slate-100';

                return (
                  <div key={z.id} className={`rounded-lg border ${subCls} p-3 space-y-1.5`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold leading-snug">{z.zoneName}</div>
                        <div className={`text-[10px] ${mutedCls}`}>{z.exposureNote}</div>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-semibold ${badgeCls}`}
                      >
                        {deltaText}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 pt-0.5 tabular-nums">
                      <div className={`text-lg font-bold font-mono ${valueCls}`}>
                        {z.iso0M.toLocaleString('fr-FR')} m
                      </div>
                      <div className={`text-[11px] font-mono ${mutedCls}`}>
                        LPN ~{z.lpnM.toLocaleString('fr-FR')} m
                        {z.localTempRefC !== null
                          ? ` · ${z.localTempRefC > 0 ? '+' : ''}${z.localTempRefC} °C`
                          : ''}
                      </div>
                    </div>

                    <p className={`text-[11px] leading-snug ${mutedCls}`}>{z.mechanismSummary}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Real Live NWP Comparison Across Neighboring Valleys / Resorts */}
        {report.neighborValleys && report.neighborValleys.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold">
                <Compass className="h-3.5 w-3.5 text-cyan-400" />
                <span>Comparatif NWP des vallées &amp; massifs voisins (données modèles en direct)</span>
              </div>
              <span className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                {report.neighborValleys.length} points sondés
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {report.neighborValleys.map((nv) => {
                const deltaSign = nv.deltaVsHereM > 0 ? '+' : '';
                const deltaLabel =
                  Math.abs(nv.deltaVsHereM) < 25 ? 'Identique' : `${deltaSign}${nv.deltaVsHereM} m`;
                const nvBadgeCls =
                  nv.deltaVsHereM <= -60
                    ? isLightMode
                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                      : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                    : nv.deltaVsHereM >= 60
                    ? isLightMode
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : isLightMode
                    ? 'bg-slate-100 text-slate-700 border-slate-300'
                    : 'bg-slate-800 text-slate-300 border-slate-700';

                const nvValueCls =
                  nv.deltaVsHereM <= -60
                    ? 'text-sky-400'
                    : nv.deltaVsHereM >= 60
                    ? 'text-amber-400'
                    : isLightMode
                    ? 'text-slate-900'
                    : 'text-slate-100';

                return (
                  <div key={nv.id} className={`rounded-lg border ${subCls} p-3 space-y-1.5`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold leading-snug truncate">{nv.name}</div>
                        <div className={`text-[10px] ${mutedCls}`}>
                          {nv.roleLabel} · {nv.distanceKm} km · sol {nv.altitudeM.toLocaleString('fr-FR')} m
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-semibold ${nvBadgeCls}`}
                      >
                        {deltaLabel}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 pt-0.5 tabular-nums">
                      <div className={`text-lg font-bold font-mono ${nvValueCls}`}>
                        {nv.iso0M.toLocaleString('fr-FR')} m
                      </div>
                      <div className={`text-[11px] font-mono ${mutedCls}`}>
                        LPN ~{nv.lpnM.toLocaleString('fr-FR')} m
                      </div>
                    </div>

                    <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                      {nv.temp850C !== null ? `850 hPa : ${nv.temp850C > 0 ? '+' : ''}${nv.temp850C} °C` : '850 hPa : N/D'}
                      {nv.surfaceTempC !== null
                        ? ` · Grille sol : ${nv.surfaceTempC > 0 ? '+' : ''}${nv.surfaceTempC} °C`
                        : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Per-Model Verification Matrix */}
        {report.modelBreakdown.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold">
                <Layers className="h-3.5 w-3.5 text-sky-400" />
                <span>Confrontation des modèles numériques mondiaux &amp; régionaux</span>
              </div>
              <span className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                Tw = 0 °C : {report.wetBulbZeroM.toLocaleString('fr-FR')} m · LPN :{' '}
                {report.lpnActiveM.toLocaleString('fr-FR')} m · LTN :{' '}
                {report.ltnM.toLocaleString('fr-FR')} m
              </span>
            </div>

            <div className={`overflow-x-auto rounded-lg border ${borderCls}`}>
              <table className="w-full text-left text-xs">
                <thead className={headBgCls}>
                  <tr className={`border-b ${borderCls} ${mutedCls}`}>
                    <th className="py-2 px-3 font-semibold">Modèle NWP</th>
                    <th className="py-2 px-3 font-semibold text-right">Radiosondage</th>
                    <th className="py-2 px-3 font-semibold text-right">Gel natif</th>
                    <th className="py-2 px-3 font-semibold text-right">Retenu</th>
                    <th className="py-2 px-3 font-semibold text-right">T° sol</th>
                    <th className="py-2 px-3 font-semibold">Diagnostic</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${borderCls}`}>
                  {report.modelBreakdown.map((m) => (
                    <tr
                      key={m.modelId}
                      className={
                        m.isOutlier
                          ? isLightMode
                            ? 'bg-amber-50/70 text-slate-600'
                            : 'bg-amber-950/15 text-slate-400'
                          : ''
                      }
                    >
                      <td className="py-2 px-3">
                        <div className="font-semibold leading-snug">{m.modelName}</div>
                        <div className={`text-[10px] ${mutedCls}`}>
                          {m.resolutionLabel || m.modelId} · {m.validSoundingLevels} niveaux isobares
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {fmtM(m.soundingIso0M)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {fmtM(m.nativeFlhM)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-sky-400 whitespace-nowrap">
                        {fmtM(m.reconciledIso0M)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {m.surfaceTempC !== null ? `${m.surfaceTempC > 0 ? `+${m.surfaceTempC}` : m.surfaceTempC} °C` : '—'}
                      </td>
                      <td className="py-2 px-3 text-[11px] whitespace-nowrap">
                        {m.isOutlier ? (
                          <span className="text-amber-400 font-semibold">Écart filtré (MAD)</span>
                        ) : m.hasWarmNose ? (
                          <span className="text-orange-400 font-medium">Nez chaud détecté</span>
                        ) : m.hasSurfaceInversion ? (
                          <span className="text-indigo-400 font-medium">Inversion au sol</span>
                        ) : (
                          <span className="text-emerald-500 font-medium">Conforme</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Hypsometric & Thermodynamic Audit Trail */}
        {report.diagnosticNotes.length > 0 && (
          <div className={`pt-2 border-t ${borderCls} space-y-1.5`}>
            <button
              type="button"
              onClick={() => setShowAllNotes((v) => !v)}
              className={`flex items-center justify-between w-full text-left text-[11px] font-semibold ${mutedCls} hover:text-sky-400 transition cursor-pointer`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-sky-400" />
                <span>
                  Journal physique &amp; filtrage hypsométrique ({report.diagnosticNotes.length} point
                  {report.diagnosticNotes.length > 1 ? 's' : ''})
                  {report.hypsometricDeltaM !== null
                    ? ` · Contrôle ΔZ hypsométrique : ${report.hypsometricDeltaM} m`
                    : ''}
                </span>
              </span>
              {showAllNotes ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            {showAllNotes && (
              <ul className={`space-y-1 text-[11px] ${mutedCls} pl-5 list-disc`}>
                {report.diagnosticNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
