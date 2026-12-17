export type PrecipPhase = 'dry' | 'snow' | 'mixed' | 'rain';

export interface AltitudePrecipPartition {
  snowCm: number;
  rainMm: number;
  snowFraction: number;
  phase: PrecipPhase;
}

export interface ColumnPrecipPartition {
  waterEqMm: number;
  base: AltitudePrecipPartition;
  mid: AltitudePrecipPartition;
  peak: AltitudePrecipPartition;
}

export interface HorizonBandAccumulation {
  altitudeM: number;
  snowCm: number;
  rainMm: number;
  dominantPhase: PrecipPhase;
}

export interface ExpectedHorizonAccumulation {
  horizonHours: 24 | 48 | 168;
  totalWaterEqMm: number;
  peak: HorizonBandAccumulation;
  mid: HorizonBandAccumulation;
  base: HorizonBandAccumulation;
  snowLineVerdict: string;
}

export interface ExpectedAltitudeAccumulation {
  next24h: ExpectedHorizonAccumulation;
  next48h: ExpectedHorizonAccumulation;
  next7d: ExpectedHorizonAccumulation;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round1(v: number): number {
  return Number(v.toFixed(1));
}

function round2(v: number): number {
  return Number(v.toFixed(2));
}

/**
 * Ratio neige / eau (cm de neige fraîche par mm d'équivalent eau) selon la température locale.
 */
function snowToLiquidRatioCmPerMm(tempC: number | null): number {
  if (tempC === null || !Number.isFinite(tempC)) return 0.95;
  if (tempC <= -8) return 1.3;
  if (tempC <= -4) return 1.15;
  if (tempC <= -1.5) return 1.02;
  if (tempC <= 0.3) return 0.9;
  return 0.78;
}

/**
 * Calcule la fraction solide (0 = pluie pure, 1 = neige pure) à une altitude cible
 * en s'appuyant sur la LPN partagée (bande de transition pluie-neige de ~260 m) et la T° locale.
 */
export function computeSolidSnowFractionAtAltitude(params: {
  targetAltM: number;
  lpnM: number | null;
  tempAtAltC: number | null;
}): number {
  const { targetAltM, lpnM, tempAtAltC } = params;

  if (lpnM !== null && Number.isFinite(lpnM)) {
    let fSnow = clamp((targetAltM - (lpnM - 120)) / 260, 0, 1);
    if (tempAtAltC !== null && Number.isFinite(tempAtAltC)) {
      if (tempAtAltC <= -1.2 && targetAltM >= lpnM - 60) {
        fSnow = Math.max(fSnow, 0.92);
      } else if (tempAtAltC >= 3.8 && targetAltM < lpnM + 100) {
        fSnow = Math.min(fSnow, 0.12);
      }
    }
    return clamp(fSnow, 0, 1);
  }

  if (tempAtAltC !== null && Number.isFinite(tempAtAltC)) {
    if (tempAtAltC <= -0.2) return 1;
    if (tempAtAltC >= 2.8) return 0;
    return clamp((2.8 - tempAtAltC) / 2.8, 0, 1);
  }

  return 0;
}

export function classifyPrecipPhase(waterEqMm: number, snowFraction: number): PrecipPhase {
  if (waterEqMm < 0.08) return 'dry';
  if (snowFraction >= 0.8) return 'snow';
  if (snowFraction >= 0.2) return 'mixed';
  return 'rain';
}

export function partitionPrecipAtAltitude(params: {
  targetAltM: number;
  peakAltM: number;
  precipMm: number;
  modelPeakSnowfallCm: number | null;
  tempAtAltC: number | null;
  lpnM: number | null;
}): AltitudePrecipPartition {
  const { targetAltM, peakAltM, precipMm, modelPeakSnowfallCm, tempAtAltC, lpnM } = params;
  const rawPrecip = Number.isFinite(precipMm) && precipMm > 0 ? precipMm : 0;
  const rawModelSnow =
    modelPeakSnowfallCm !== null && Number.isFinite(modelPeakSnowfallCm) && modelPeakSnowfallCm > 0
      ? modelPeakSnowfallCm
      : 0;

  const waterEqMm = Math.max(rawPrecip, rawModelSnow > 0 ? rawModelSnow * 0.9 : 0);
  if (waterEqMm < 0.06) {
    return { snowCm: 0, rainMm: 0, snowFraction: 0, phase: 'dry' };
  }

  const fSnow = computeSolidSnowFractionAtAltitude({ targetAltM, lpnM, tempAtAltC });
  const slr = snowToLiquidRatioCmPerMm(tempAtAltC);

  let snowCm = waterEqMm * fSnow * slr;
  // Ancrage sommet sur le champ snowfall du modèle uniquement si la physique LPN confirme la neige au sommet
  if (Math.abs(targetAltM - peakAltM) <= 50 && rawModelSnow > 0 && fSnow >= 0.75) {
    snowCm = rawModelSnow;
  }

  const rainMm = waterEqMm * (1 - fSnow);
  return {
    snowCm: round2(snowCm),
    rainMm: round2(rainMm),
    snowFraction: round2(fSnow),
    phase: classifyPrecipPhase(waterEqMm, fSnow),
  };
}

/**
 * Répartit simultanément un pas horaire ou journalier entre Bas, Milieu et Sommet de station,
 * en garantissant la cohérence physique verticale (neige bas <= milieu <= sommet ; pluie bas >= milieu >= sommet).
 */
export function partitionColumnAtBaseMidPeak(params: {
  altBaseM: number;
  altMidM: number;
  altPeakM: number;
  precipMm: number;
  modelPeakSnowfallCm: number | null;
  tempBaseC: number | null;
  tempMidC: number | null;
  tempPeakC: number | null;
  lpnM: number | null;
}): ColumnPrecipPartition {
  const {
    altBaseM,
    altMidM,
    altPeakM,
    precipMm,
    modelPeakSnowfallCm,
    tempBaseC,
    tempMidC,
    tempPeakC,
    lpnM,
  } = params;

  const rawPrecip = Number.isFinite(precipMm) && precipMm > 0 ? precipMm : 0;
  const rawModelSnow =
    modelPeakSnowfallCm !== null && Number.isFinite(modelPeakSnowfallCm) && modelPeakSnowfallCm > 0
      ? modelPeakSnowfallCm
      : 0;
  const waterEqMm = round2(Math.max(rawPrecip, rawModelSnow > 0 ? rawModelSnow * 0.9 : 0));

  if (waterEqMm < 0.06) {
    const dry: AltitudePrecipPartition = { snowCm: 0, rainMm: 0, snowFraction: 0, phase: 'dry' };
    return { waterEqMm: 0, base: { ...dry }, mid: { ...dry }, peak: { ...dry } };
  }

  const peak = partitionPrecipAtAltitude({
    targetAltM: altPeakM,
    peakAltM: altPeakM,
    precipMm,
    modelPeakSnowfallCm,
    tempAtAltC: tempPeakC,
    lpnM,
  });
  const midRaw = partitionPrecipAtAltitude({
    targetAltM: altMidM,
    peakAltM: altPeakM,
    precipMm,
    modelPeakSnowfallCm,
    tempAtAltC: tempMidC,
    lpnM,
  });
  const baseRaw = partitionPrecipAtAltitude({
    targetAltM: altBaseM,
    peakAltM: altPeakM,
    precipMm,
    modelPeakSnowfallCm,
    tempAtAltC: tempBaseC,
    lpnM,
  });

  // Cohérence verticale stricte
  const midSnow = Math.min(peak.snowCm, midRaw.snowCm);
  const baseSnow = Math.min(midSnow, baseRaw.snowCm);

  const midRain = Math.max(peak.rainMm, midRaw.rainMm);
  const baseRain = Math.max(midRain, baseRaw.rainMm);

  const mid: AltitudePrecipPartition = {
    ...midRaw,
    snowCm: round2(midSnow),
    rainMm: round2(midRain),
  };
  const base: AltitudePrecipPartition = {
    ...baseRaw,
    snowCm: round2(baseSnow),
    rainMm: round2(baseRain),
  };

  return { waterEqMm, base, mid, peak };
}

export function resolveHorizonDominantPhase(snowCm: number, rainMm: number): PrecipPhase {
  const hasSnow = snowCm >= 0.4;
  const hasRain = rainMm >= 0.4;
  if (!hasSnow && !hasRain) return 'dry';
  if (hasSnow && !hasRain) return 'snow';
  if (!hasSnow && hasRain) return 'rain';
  // Les deux sont notables : vérifier si l'un est très minoritaire (< 12% du signal)
  if (snowCm >= rainMm * 4 && rainMm < 1.2) return 'snow';
  if (rainMm >= snowCm * 4 && snowCm < 1.0) return 'rain';
  return 'mixed';
}

export function buildSnowLineAccumulationVerdict(params: {
  horizonHours: 24 | 48 | 168;
  altBaseM: number;
  altMidM: number;
  altPeakM: number;
  snowPeakCm: number;
  rainPeakMm: number;
  snowMidCm: number;
  rainMidMm: number;
  snowBaseCm: number;
  rainBaseMm: number;
  lpnMinM: number | null;
  lpnMaxM: number | null;
}): string {
  const {
    horizonHours,
    altBaseM,
    altMidM,
    altPeakM,
    snowPeakCm,
    rainPeakMm,
    snowMidCm,
    rainMidMm,
    snowBaseCm,
    rainBaseMm,
    lpnMinM,
    lpnMaxM,
  } = params;

  const hLabel = horizonHours === 168 ? '7 jours' : `${horizonHours} h`;
  const totalActivity = Math.max(snowPeakCm, rainBaseMm, rainPeakMm);
  if (totalActivity < 0.4) {
    return `Temps globalement sec sur ${hLabel} : aucune chute de neige ni pluie significative attendue sur le domaine.`;
  }

  const lpnTxt =
    lpnMinM !== null && lpnMaxM !== null
      ? Math.abs(lpnMaxM - lpnMinM) >= 100
        ? `LPN évoluant entre ${lpnMinM} m et ${lpnMaxM} m`
        : `LPN vers ${Math.round((lpnMinM + lpnMaxM) / 2)} m`
      : '';

  // Cas 1 : Neige jusqu'en bas sans pluie notable
  if (snowBaseCm >= 0.8 && rainBaseMm < 1.0) {
    return `Neige jusqu’en bas de station (${altBaseM} m) : +${round1(snowBaseCm)} cm en bas, +${round1(snowMidCm)} cm à mi-pente et +${round1(snowPeakCm)} cm au sommet${lpnTxt ? ` (${lpnTxt})` : ''}.`;
  }

  // Cas 2 : Pluie en bas, mixte/neige à mi-pente, neige en haut
  if (snowPeakCm >= 0.8 && rainBaseMm >= 0.6 && snowBaseCm < snowPeakCm * 0.5) {
    const midPart =
      snowMidCm >= 0.5 && rainMidMm >= 0.5
        ? `pluie et neige mêlées à mi-pente (+${round1(snowMidCm)} cm / ${round1(rainMidMm)} mm)`
        : snowMidCm >= 0.5
        ? `+${round1(snowMidCm)} cm dès mi-pente (${altMidM} m)`
        : `pluie à mi-pente (${round1(rainMidMm)} mm)`;
    return `Contraste marqué sur ${hLabel} : +${round1(snowPeakCm)} cm de neige au sommet (${altPeakM} m), ${midPart}, et pluie dominante en bas (${round1(rainBaseMm)} mm${snowBaseCm >= 0.3 ? `, ${round1(snowBaseCm)} cm` : ''})${lpnTxt ? ` — ${lpnTxt}` : ''}.`;
  }

  // Cas 3 : Pluie même au sommet
  if (snowPeakCm < 0.5 && rainPeakMm >= 0.5) {
    return `Épisode pluvieux en altitude sur ${hLabel} (${round1(rainPeakMm)} mm au sommet, ${round1(rainBaseMm)} mm en bas) : LPN au-dessus des crêtes (${altPeakM} m).`;
  }

  return `Cumuls sur ${hLabel} : +${round1(snowPeakCm)} cm en haut (${altPeakM} m), +${round1(snowMidCm)} cm au milieu (${altMidM} m), +${round1(snowBaseCm)} cm en bas (${altBaseM} m)${rainBaseMm >= 0.4 ? ` et ${round1(rainBaseMm)} mm de pluie en vallée` : ''}.`;
}

export function buildExpectedHorizonAccumulation(params: {
  horizonHours: 24 | 48 | 168;
  altBaseM: number;
  altMidM: number;
  altPeakM: number;
  slots: ColumnPrecipPartition[];
  lpnMinM: number | null;
  lpnMaxM: number | null;
}): ExpectedHorizonAccumulation {
  const { horizonHours, altBaseM, altMidM, altPeakM, slots, lpnMinM, lpnMaxM } = params;

  let totalWaterEqMm = 0;
  let snowPeak = 0;
  let rainPeak = 0;
  let snowMid = 0;
  let rainMid = 0;
  let snowBase = 0;
  let rainBase = 0;

  for (const s of slots) {
    totalWaterEqMm += s.waterEqMm;
    snowPeak += s.peak.snowCm;
    rainPeak += s.peak.rainMm;
    snowMid += s.mid.snowCm;
    rainMid += s.mid.rainMm;
    snowBase += s.base.snowCm;
    rainBase += s.base.rainMm;
  }

  const rPeakSnow = round1(snowPeak);
  const rPeakRain = round1(rainPeak);
  const rMidSnow = round1(Math.min(rPeakSnow, snowMid));
  const rBaseSnow = round1(Math.min(rMidSnow, snowBase));
  const rMidRain = round1(Math.max(rPeakRain, rainMid));
  const rBaseRain = round1(Math.max(rMidRain, rainBase));

  return {
    horizonHours,
    totalWaterEqMm: round1(totalWaterEqMm),
    peak: {
      altitudeM: altPeakM,
      snowCm: rPeakSnow,
      rainMm: rPeakRain,
      dominantPhase: resolveHorizonDominantPhase(rPeakSnow, rPeakRain),
    },
    mid: {
      altitudeM: altMidM,
      snowCm: rMidSnow,
      rainMm: rMidRain,
      dominantPhase: resolveHorizonDominantPhase(rMidSnow, rMidRain),
    },
    base: {
      altitudeM: altBaseM,
      snowCm: rBaseSnow,
      rainMm: rBaseRain,
      dominantPhase: resolveHorizonDominantPhase(rBaseSnow, rBaseRain),
    },
    snowLineVerdict: buildSnowLineAccumulationVerdict({
      horizonHours,
      altBaseM,
      altMidM,
      altPeakM,
      snowPeakCm: rPeakSnow,
      rainPeakMm: rPeakRain,
      snowMidCm: rMidSnow,
      rainMidMm: rMidRain,
      snowBaseCm: rBaseSnow,
      rainBaseMm: rBaseRain,
      lpnMinM,
      lpnMaxM,
    }),
  };
}
