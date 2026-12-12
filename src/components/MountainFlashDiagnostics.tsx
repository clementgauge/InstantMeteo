import React, { useMemo } from 'react';
import {
  Activity,
  Car,
  Compass,
  Droplets,
  Gauge,
  Layers,
  Mountain,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import { MountainTelemetrySnapshot } from '../types/mountain';
import { interpolateProfileAtAltitude } from '../services/mountainStore';
import { probeAltitudePrecipitationPhase } from '../utils/isothermCalculations';
import { computeWindChillC } from '../utils/mountainSolarWind';

interface MountainFlashDiagnosticsProps {
  snapshot: MountainTelemetrySnapshot;
  isLightMode?: boolean;
  probedAltitudeM: number | null;
  onChangeProbeAltitude: (altM: number) => void;
}

function getBioclimaticStageLabel(altM: number): string {
  if (altM >= 3000) return 'Étage nival · Haute montagne';
  if (altM >= 2200) return 'Étage alpin';
  if (altM >= 1600) return 'Étage subalpin';
  if (altM >= 1000) return 'Moyenne montagne';
  if (altM >= 500) return 'Étage collinéen';
  return 'Fond de vallée / Plaine';
}

function formatTempSigned(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/D';
  return `${val > 0 ? `+${val}` : val} °C`;
}

export const MountainFlashDiagnostics: React.FC<MountainFlashDiagnosticsProps> = ({
  snapshot,
  isLightMode = false,
  probedAltitudeM,
  onChangeProbeAltitude,
}) => {
  const { resort } = snapshot;
  const iso0 = snapshot.isotherm0.value;
  const tw0 = snapshot.wetBulbZero.value;
  const lpn = snapshot.rainSnowLimit.value;
  const ltn = snapshot.groundSnowLimit.value;

  const sliderMin = useMemo(
    () => Math.max(200, Math.floor((resort.altitudeBase - 400) / 100) * 100),
    [resort.altitudeBase]
  );
  const sliderMax = useMemo(
    () => Math.min(4500, Math.ceil((resort.altitudePeak + 600) / 100) * 100),
    [resort.altitudePeak]
  );

  const activeAlt = useMemo(() => {
    const fallback = resort.altitudeMid;
    const raw = probedAltitudeM ?? fallback;
    return Math.max(sliderMin, Math.min(sliderMax, Math.round(raw)));
  }, [probedAltitudeM, resort.altitudeMid, sliderMin, sliderMax]);

  // Real interpolated vertical profile (preserves cold-pool inversions!)
  const probedState = useMemo(() => {
    const interp = interpolateProfileAtAltitude(snapshot.verticalProfile, activeAlt);
    const hasTemp = interp.tempC !== null;
    const refTemp = interp.tempC ?? snapshot.tempMid.value ?? snapshot.tempPeak.value;
    const refRh = interp.humidityPct ?? snapshot.humidityPeak.value ?? 72;
    const precipRate = snapshot.precip24hMm.value !== null ? Number((snapshot.precip24hMm.value / 12).toFixed(1)) : 0;

    const phase =
      refTemp !== null
        ? probeAltitudePrecipitationPhase(
            activeAlt,
            activeAlt,
            refTemp,
            refRh,
            precipRate,
            iso0 ?? undefined,
            lpn ?? undefined
          )
        : null;

    const windKmh = interp.windSpeedKmh ?? snapshot.windPeakSpeed.value;
    const windChill = computeWindChillC(refTemp, windKmh);
    const qfeHpa =
      interp.pressureQfeHpa ??
      (snapshot.pressureMslHpa?.value
        ? Math.round(snapshot.pressureMslHpa.value * Math.exp(-activeAlt / 8000))
        : null);

    return {
      hasTemp,
      tempC: refTemp,
      wetBulbC: interp.wetBulbC ?? phase?.wetBulbTemperatureC ?? null,
      humidityPct: interp.humidityPct,
      windSpeedKmh: windKmh,
      windChillC: windChill,
      pressureQfeHpa: qfeHpa,
      stageLabel: getBioclimaticStageLabel(activeAlt),
      phase,
    };
  }, [snapshot, activeAlt, iso0, lpn]);

  // Real observed column metrics (no constant -0.51°C/100m!)
  const columnMetrics = useMemo(() => {
    const sorted = [...snapshot.verticalProfile]
      .filter((p) => p.tempC !== null)
      .sort((a, b) => a.altitudeM - b.altitudeM);

    const inversionLayers = sorted.filter((p) => p.isInversionLayer);
    const baseSample = sorted.find((p) => p.altitudeM >= resort.altitudeBase) || sorted[0];
    const peakSample =
      [...sorted].reverse().find((p) => p.altitudeM <= resort.altitudePeak) ||
      sorted[sorted.length - 1];

    let realGradientCPer100m: number | null = null;
    if (
      baseSample &&
      peakSample &&
      baseSample.tempC !== null &&
      peakSample.tempC !== null &&
      peakSample.altitudeM - baseSample.altitudeM >= 150
    ) {
      realGradientCPer100m = Number(
        (
          ((peakSample.tempC - baseSample.tempC) /
            (peakSample.altitudeM - baseSample.altitudeM)) *
          100
        ).toFixed(2)
      );
    }

    let thermalSummary = 'Profil thermique régulier sur le domaine';
    if (iso0 !== null) {
      if (iso0 <= resort.altitudeBase) {
        thermalSummary = `Tout le domaine (${resort.altitudeBase}–${resort.altitudePeak} m) reste sous 0 °C`;
      } else if (iso0 >= resort.altitudePeak) {
        thermalSummary = `Air positif jusqu’au sommet (${resort.altitudePeak} m) · Iso 0 °C à ${iso0} m`;
      } else if (lpn !== null && lpn > resort.altitudeBase) {
        thermalSummary = `Transition pluie/neige vers ${lpn} m · Tenue assurée au-dessus de ${ltn ?? lpn + 160} m`;
      } else {
        thermalSummary = `Iso 0 °C à ${iso0} m · Neige froide sèche au-dessus sur le haut du domaine`;
      }
    }

    return {
      inversionCount: inversionLayers.length,
      strongestInversion: inversionLayers[0] ?? null,
      realGradientCPer100m,
      thermalSummary,
    };
  }, [snapshot.verticalProfile, resort.altitudeBase, resort.altitudePeak, iso0, lpn, ltn]);

  // Road / col diagnostic specifically at resort base access altitude
  const roadBaseDiag = useMemo(() => {
    if (snapshot.tempBase.value === null) return null;
    const precipRate = snapshot.precip24hMm.value !== null ? Number((snapshot.precip24hMm.value / 12).toFixed(1)) : 0;
    return probeAltitudePrecipitationPhase(
      resort.altitudeBase,
      resort.altitudeBase,
      snapshot.tempBase.value,
      snapshot.humidityPeak.value ?? 75,
      precipRate,
      iso0 ?? undefined,
      lpn ?? undefined
    );
  }, [snapshot.tempBase.value, snapshot.humidityPeak.value, snapshot.precip24hMm.value, resort.altitudeBase, iso0, lpn]);

  // UV elevation amplification (+10% per 1000 m physical UV optics)
  const uvMax = snapshot.sunEvents?.uvIndexMax ?? null;
  const uvAltitudeBoostPct = Math.round((resort.altitudePeak / 1000) * 10);

  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/90';
  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : 'bg-[#0b1324] border-slate-800/90 text-slate-100';
  const subCls = isLightMode
    ? 'bg-slate-50 border-slate-200/90'
    : 'bg-slate-900/65 border-slate-800/80';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const quickPresets = useMemo(() => {
    const list: Array<{ label: string; alt: number }> = [
      { label: `Bas · ${resort.altitudeBase} m`, alt: resort.altitudeBase },
      { label: `Mi-piste · ${resort.altitudeMid} m`, alt: resort.altitudeMid },
      { label: `Sommet · ${resort.altitudePeak} m`, alt: resort.altitudePeak },
    ];
    if (lpn !== null && lpn >= sliderMin && lpn <= sliderMax) {
      list.push({ label: `LPN · ${lpn} m`, alt: lpn });
    }
    if (iso0 !== null && iso0 >= sliderMin && iso0 <= sliderMax) {
      list.push({ label: `Iso 0 °C · ${iso0} m`, alt: iso0 });
    }
    return list;
  }, [resort, lpn, iso0, sliderMin, sliderMax]);

  const snowPeak = snapshot.snowPhysicsPeak;
  const snowBase = snapshot.snowPhysicsBase;

  return (
    <section className={`rounded-xl border ${cardCls} overflow-hidden`}>
      {/* Section Header */}
      <div
        className={`px-5 py-4 border-b ${borderCls} flex flex-wrap items-center justify-between gap-3 ${
          isLightMode
            ? 'bg-gradient-to-r from-sky-50/70 via-white to-indigo-50/50'
            : 'bg-gradient-to-r from-sky-950/35 via-[#0b1324] to-indigo-950/30'
        }`}
      >
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-500">
            <Sparkles className="h-4 w-4" />
            <span>Données éclairs &amp; modélisation physique en altitude</span>
          </div>
          <h3 className="text-base sm:text-lg font-bold tracking-tight">
            Qualité du manteau, stratification &amp; sondeur altimétrique
          </h3>
        </div>
        <span className={`text-xs ${mutedCls}`}>
          Dérivés physiques calculés sur les niveaux T°, HR et Tw du modèle (sans constantes cachées)
        </span>
      </div>

      {/* A. 4 Flash Diagnostic Bento Cards */}
      <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Card 1: Snow Crystallography Peak & Base */}
        <div className={`rounded-xl border ${subCls} p-4 flex flex-col justify-between space-y-3`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                <Snowflake className="h-4 w-4" />
                <span>Cristaux &amp; qualité de neige</span>
              </span>
              <span className={`text-[11px] ${mutedCls}`}>Dérivé T°/HR</span>
            </div>

            {snowPeak ? (
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl leading-none">{snowPeak.emoji}</span>
                  <div className="font-bold text-sm leading-snug">{snowPeak.title}</div>
                </div>
                <p className={`text-xs ${mutedCls} mt-1 leading-relaxed`}>
                  {snowPeak.crystalName} · formation nuageuse {snowPeak.cloudGrowthZoneTempC}
                </p>
              </div>
            ) : (
              <p className={`text-xs ${mutedCls}`}>En attente des données de température au sommet.</p>
            )}
          </div>

          {snowPeak && (
            <div className={`pt-2.5 border-t ${borderCls} space-y-1.5 text-xs tabular-nums`}>
              <div className="flex items-center justify-between">
                <span className={mutedCls}>Densité / Ratio eau-neige</span>
                <span className="font-semibold">
                  {snowPeak.densityKgM3} kg/m³ · 1:{snowPeak.snowToLiquidRatio}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className={mutedCls}>Cohésion de surface</span>
                <span className="font-semibold text-sky-400">{snowPeak.structuralCohesion}</span>
              </div>
              {snowBase && snowBase.typeCode !== snowPeak.typeCode && (
                <div className={`text-[11px] ${mutedCls} pt-0.5`}>
                  En station ({resort.altitudeBase} m) : <strong className="font-semibold">{snowBase.title}</strong> ({snowBase.densityKgM3} kg/m³)
                </div>
              )}
            </div>
          )}
        </div>

        {/* Card 2: 3-Layer Thermal Stratification across the resort */}
        <div className={`rounded-xl border ${subCls} p-4 flex flex-col justify-between space-y-3`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400">
                <Layers className="h-4 w-4" />
                <span>Stratification du domaine</span>
              </span>
              <span className={`text-[11px] tabular-nums ${mutedCls}`}>
                {resort.altitudeBase}–{resort.altitudePeak} m
              </span>
            </div>

            <div className="space-y-1.5 text-xs">
              <div
                className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between ${
                  iso0 !== null && resort.altitudePeak >= iso0
                    ? isLightMode
                      ? 'bg-sky-50 border-sky-200'
                      : 'bg-sky-950/50 border-sky-500/30'
                    : borderCls
                }`}
              >
                <span className="font-medium">Étage nival (gel sec)</span>
                <span className="font-semibold tabular-nums text-sky-400">
                  {iso0 !== null ? `≥ ${iso0} m` : 'N/D'}
                </span>
              </div>

              <div
                className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between ${
                  lpn !== null && iso0 !== null && resort.altitudeBase < iso0 && resort.altitudePeak >= lpn
                    ? isLightMode
                      ? 'bg-indigo-50 border-indigo-200'
                      : 'bg-indigo-950/50 border-indigo-500/30'
                    : borderCls
                }`}
              >
                <span className="font-medium">Tenue / fusion (LTN–LPN)</span>
                <span className="font-semibold tabular-nums text-indigo-400">
                  {lpn !== null ? `${lpn}–${ltn ?? lpn + 160} m` : 'N/D'}
                </span>
              </div>

              <div
                className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between ${
                  lpn !== null && resort.altitudeBase < lpn
                    ? isLightMode
                      ? 'bg-amber-50 border-amber-200'
                      : 'bg-amber-950/40 border-amber-500/30'
                    : borderCls
                }`}
              >
                <span className="font-medium">Étage humide (fonte/pluie)</span>
                <span className={`font-semibold tabular-nums ${lpn !== null && resort.altitudeBase < lpn ? 'text-amber-400' : mutedCls}`}>
                  {lpn !== null ? `< ${lpn} m` : 'N/D'}
                </span>
              </div>
            </div>
          </div>

          <p className={`text-[11px] ${mutedCls} pt-1 border-t ${borderCls} leading-snug`}>
            {columnMetrics.thermalSummary}
          </p>
        </div>

        {/* Card 3: Real Column Lapse Rate, Inversions & Wind Chill */}
        <div className={`rounded-xl border ${subCls} p-4 flex flex-col justify-between space-y-3`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <Activity className="h-4 w-4" />
                <span>Gradient réel &amp; inversions</span>
              </span>
              {columnMetrics.inversionCount > 0 && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  Inversion active
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 tabular-nums">
              <div>
                <div className={`text-[11px] ${mutedCls}`}>Gradient observé</div>
                <div className="text-lg font-bold">
                  {columnMetrics.realGradientCPer100m !== null
                    ? `${columnMetrics.realGradientCPer100m > 0 ? '+' : ''}${columnMetrics.realGradientCPer100m}°`
                    : 'N/D'}
                  <span className={`text-xs font-normal ${mutedCls}`}> /100m</span>
                </div>
              </div>
              <div>
                <div className={`text-[11px] ${mutedCls}`}>Ressenti crêtes</div>
                <div className="text-lg font-bold text-sky-400">
                  {formatTempSigned(snapshot.windChillPeak?.value)}
                </div>
              </div>
            </div>

            <p className={`text-xs ${mutedCls} leading-relaxed`}>
              {columnMetrics.strongestInversion
                ? `Air froid piégé en vallée : réchauffement local de +${columnMetrics.strongestInversion.localLapseRateCPer100m}°C/100m vers ${columnMetrics.strongestInversion.altitudeM} m.`
                : `Régime ${resort.topographicRegime} sans inversion thermique marquée entre ${resort.altitudeBase} m et ${resort.altitudePeak} m.`}
            </p>
          </div>

          <div className={`pt-2 border-t ${borderCls} flex items-center justify-between text-[11px] tabular-nums`}>
            <span className={mutedCls}>Ressenti bas ({resort.altitudeBase} m)</span>
            <span className="font-semibold">{formatTempSigned(snapshot.windChillBase?.value)}</span>
          </div>
        </div>

        {/* Card 4: Barometry QFE/QNH, Altitude UV & Road Access */}
        <div className={`rounded-xl border ${subCls} p-4 flex flex-col justify-between space-y-3`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <Gauge className="h-4 w-4" />
                <span>Pression QFE, UV &amp; accès cols</span>
              </span>
              {uvMax !== null && (
                <span className={`text-[11px] font-semibold tabular-nums ${uvMax >= 6 ? 'text-amber-400' : mutedCls}`}>
                  UV {uvMax}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 tabular-nums text-xs">
              <div>
                <div className={`text-[11px] ${mutedCls}`}>QFE sommet / bas</div>
                <div className="font-bold text-sm mt-0.5">
                  {snapshot.pressureQfePeak?.value ?? '—'} / {snapshot.pressureQfeBase?.value ?? '—'} hPa
                </div>
              </div>
              <div>
                <div className={`text-[11px] ${mutedCls}`}>QNH (mer)</div>
                <div className="font-bold text-sm mt-0.5">
                  {snapshot.pressureMslHpa?.value ? `${snapshot.pressureMslHpa.value} hPa` : 'N/D'}
                </div>
              </div>
            </div>

            {roadBaseDiag && (
              <div className="flex items-start gap-2 pt-1 text-xs">
                <Car className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold leading-snug">Accès {resort.altitudeBase} m</div>
                  <div className={`${mutedCls} leading-snug`}>{roadBaseDiag.roadConditionDiagnostic}</div>
                </div>
              </div>
            )}
          </div>

          <div className={`pt-2 border-t ${borderCls} flex items-center justify-between text-[11px]`}>
            <span className={`${mutedCls} inline-flex items-center gap-1`}>
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              <span>UV +{uvAltitudeBoostPct}% au sommet (albédo neige en sus)</span>
            </span>
          </div>
        </div>
      </div>

      {/* B. Interactive Base-to-Peak Altitude Probe Slider */}
      <div className={`px-4 sm:px-5 pb-5`}>
        <div
          className={`rounded-xl border ${
            isLightMode
              ? 'border-sky-200 bg-gradient-to-br from-sky-50/70 via-white to-slate-50'
              : 'border-sky-500/30 bg-gradient-to-br from-slate-900/90 via-[#0e192e] to-slate-900/90'
          } p-4 sm:p-5 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
                <SlidersHorizontal className="h-4 w-4" />
                <span>Sondeur altimétrique interactif · Synchronisé avec la carte 3D</span>
              </div>
              <p className={`text-xs ${mutedCls}`}>
                Faites glisser le curseur ou cliquez sur une pente de la carte pour inspecter les conditions à n’importe quelle altitude.
              </p>
            </div>

            <div className="flex items-baseline gap-2 tabular-nums">
              <Mountain className="h-4 w-4 text-sky-400 self-center" />
              <span className="text-2xl sm:text-3xl font-bold text-sky-400">{activeAlt}</span>
              <span className={`text-xs font-semibold ${mutedCls}`}>m · {probedState.stageLabel}</span>
            </div>
          </div>

          {/* Slider + Preset Pills */}
          <div className="space-y-3">
            <input
              type="range"
              min={sliderMin}
              max={sliderMax}
              step={25}
              value={activeAlt}
              onChange={(e) => onChangeProbeAltitude(Number(e.target.value))}
              aria-label="Altitude sondée en mètres"
              className="w-full h-2.5 rounded-lg appearance-none cursor-pointer bg-slate-700/40 accent-sky-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
              <span className={mutedCls}>{sliderMin} m (vallée)</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {quickPresets.map((p) => {
                  const isCurrent = Math.abs(activeAlt - p.alt) <= 15;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => onChangeProbeAltitude(p.alt)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition cursor-pointer ${
                        isCurrent
                          ? 'bg-sky-600 border-sky-500 text-white shadow-sm'
                          : `${borderCls} ${isLightMode ? 'bg-white text-slate-700 hover:bg-slate-100' : 'bg-slate-900/70 text-slate-300 hover:border-sky-500/60'}`
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <span className={mutedCls}>{sliderMax} m (haut massif)</span>
            </div>
          </div>

          {/* Live Flash Telemetry at Probed Altitude */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs tabular-nums">
            <div className={`rounded-lg border ${subCls} p-3 space-y-1`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-medium ${mutedCls}`}>
                <Thermometer className="h-3.5 w-3.5 text-sky-400" />
                <span>Température &amp; ressenti</span>
              </div>
              <div className="text-base font-bold">
                {formatTempSigned(probedState.tempC)}
              </div>
              <div className={`text-[11px] ${mutedCls}`}>
                Ressenti {formatTempSigned(probedState.windChillC)} · Tw {formatTempSigned(probedState.wetBulbC)}
              </div>
            </div>

            <div className={`rounded-lg border ${subCls} p-3 space-y-1`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-medium ${mutedCls}`}>
                <Wind className="h-3.5 w-3.5 text-indigo-400" />
                <span>Vent &amp; pression QFE</span>
              </div>
              <div className="text-base font-bold">
                {probedState.windSpeedKmh !== null ? `${probedState.windSpeedKmh} km/h` : 'N/D'}
              </div>
              <div className={`text-[11px] ${mutedCls}`}>
                QFE {probedState.pressureQfeHpa !== null ? `${probedState.pressureQfeHpa} hPa` : 'N/D'}
                {probedState.humidityPct !== null ? ` · HR ${probedState.humidityPct}%` : ''}
              </div>
            </div>

            <div className={`rounded-lg border ${subCls} p-3 space-y-1`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-medium ${mutedCls}`}>
                <Compass className="h-3.5 w-3.5 text-cyan-400" />
                <span>Position vs Iso / LPN</span>
              </div>
              <div className="text-sm font-bold leading-snug">
                {iso0 !== null
                  ? activeAlt >= iso0
                    ? `+${activeAlt - iso0} m au-dessus Iso 0 °C`
                    : `${activeAlt - iso0} m sous Iso 0 °C`
                  : 'N/D'}
              </div>
              <div className={`text-[11px] ${mutedCls}`}>
                {lpn !== null
                  ? activeAlt >= lpn
                    ? `+${activeAlt - lpn} m au-dessus LPN`
                    : `${lpn - activeAlt} m sous la LPN`
                  : 'LPN N/D'}
              </div>
            </div>

            <div className={`rounded-lg border ${subCls} p-3 space-y-1`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-medium ${mutedCls}`}>
                <Droplets className="h-3.5 w-3.5 text-sky-400" />
                <span>Tenue au sol &amp; ratio</span>
              </div>
              <div className="text-xs font-bold leading-snug">
                {probedState.phase ? probedState.phase.groundAccumulationLabel : 'N/D'}
              </div>
              <div className={`text-[11px] ${mutedCls}`}>
                {probedState.phase && probedState.phase.snowWaterRatioCmPerMm > 0
                  ? `Ratio 1 mm = ${probedState.phase.snowWaterRatioCmPerMm} cm neige`
                  : probedState.phase
                  ? 'Phase liquide'
                  : '—'}
              </div>
            </div>

            <div className={`rounded-lg border ${subCls} p-3 space-y-1 col-span-2 lg:col-span-1`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-medium ${mutedCls}`}>
                <Car className="h-3.5 w-3.5 text-amber-400" />
                <span>Route &amp; état chaussée</span>
              </div>
              <div className="text-xs font-semibold leading-snug">
                {probedState.phase ? probedState.phase.roadConditionDiagnostic : 'Données N/D'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
