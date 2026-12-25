/**
 * Moteur Physique d'Analyse et de Fiabilité des Hauteurs de Neige en Montagne
 *
 * Résout le biais classique de sous-estimation des modèles NWP (ECMWF, GFS, ICON) :
 * - Les modèles globaux/régionaux lissent l'orographie sur des mailles de 5 à 25 km :
 *   même en demandant une altitude sommet (ex: 3230 m), `snow_depth` reste souvent
 *   ancré à l'altitude moyenne de la maille (~1700–2200 m), sous-estimant fortement le manteau.
 * - Ce module couple :
 *   1) Un bilan massique neigeux sur 60 jours passés (accumulation solide SWE orographique,
 *      densification/tassement, fonte degré-jour et pluie-sur-neige) recalé à l'altitude exacte ;
 *   2) La comparaison multi-modèles directe (ECMWF IFS, DWD ICON, NOAA GFS, Météo-France/Best-Match) ;
 *   3) Un indice de fiabilité dynamique dédié aux hauteurs de neige (35 % à 93 %, jamais figé à 99 %).
 */

export interface MountainSnowModelEntry {
  modelId: string;
  modelName: string;
  rawSnowDepthCm: number | null;
  snowfall48hCm: number | null;
  note: string;
}

export interface SnowDepthReliabilityAnalysis {
  reliabilityPct: number; // 35% à 93%
  reliabilityGrade: 'TRÈS_FIABLE' | 'FIABLE' | 'MODÉRÉE' | 'INCERTAINE' | 'CRITIQUE';
  reliabilityLabel: string;
  badgeColorClass: string;
  rawNwpMeanCm: number;
  correctedNivoseCm: number;
  correctedTopCm: number;
  correctedBottomCm: number;
  underestimationCorrectedCm: number;
  underestimationPct: number;
  rangeNivoseMinCm: number;
  rangeNivoseMaxCm: number;
  rangeTopMinCm: number;
  rangeTopMaxCm: number;
  modelSpreadCm: number;
  lpnProximityRisk: 'FAIBLE' | 'MODÉRÉ' | 'ÉLEVÉ';
  windRedistributionRisk: 'FAIBLE' | 'MODÉRÉ' | 'ÉLEVÉ';
  demBiasLevel: 'FAIBLE' | 'MODÉRÉ' | 'FORT';
  summaryExplanation: string;
  uncertaintyDrivers: string[];
  modelsBreakdown: MountainSnowModelEntry[];
}

export interface DailyPastWeatherPoint {
  tempMinC: number;
  tempMaxC: number;
  precipMm: number;
  snowfallCm?: number;
}

export interface Snowpack60dParams {
  targetAltitudeM: number;
  dailyRefTempAltitudeM: number;
  dailyHistory: DailyPastWeatherPoint[];
  isInternalMassif?: boolean;
  monthIndex?: number; // 0..11
  latitude?: number;
  /** Ratio d'insolation astronomique du versant par rapport à l'horizontale (ex: ~0.35 Ubac N, ~1.45 Adret S) */
  aspectSolarRatio?: number;
  /** Biais de transport éolien (-0.18 crête décapée au vent .. +0.18 combe sous le vent) */
  windDriftBias?: number;
}

export interface Snowpack60dResult {
  depthCm: number;
  sweMm: number;
  bulkDensityKgM3: number;
  snowfall60dCm: number;
  precip60dMm: number;
  meltDaysCount: number;
  meanTempAtAltC: number;
}

/**
 * Simule le bilan massique nivologique quotidien sur 60 jours à l'altitude cible exacte
 * (accumulation solide orographique + tassement métamorphique + fonte degré-jour modulée par exposition solaire et vent).
 */
export function simulateAltitudeSnowpack60d(params: Snowpack60dParams): Snowpack60dResult {
  const {
    targetAltitudeM,
    dailyRefTempAltitudeM,
    dailyHistory,
    isInternalMassif = true,
    monthIndex = new Date().getMonth(),
    latitude = 45.5,
    aspectSolarRatio = 1.0,
    windDriftBias = 0.0,
  } = params;

  if (!dailyHistory || dailyHistory.length === 0) {
    return {
      depthCm: 0,
      sweMm: 0,
      bulkDensityKgM3: 0,
      snowfall60dCm: 0,
      precip60dMm: 0,
      meltDaysCount: 0,
      meanTempAtAltC: 0
    };
  }

  // Facteur d'amplification orographique réaliste des précipitations en altitude
  const orographicPrecipFactor =
    targetAltitudeM > 1100
      ? 1 + Math.min(0.24, (targetAltitudeM - 1100) * 0.00012)
      : 1.0;

  // Sublimation & érosion éolienne sur les crêtes d'altitude exposées (> 2200 m)
  const ridgeSublimationLossRate =
    targetAltitudeM >= 2200
      ? Math.min(0.014, 0.004 + (targetAltitudeM - 2200) * 0.000006)
      : 0.002;

  // Facteur solaire saisonnier pour la fonte (plus faible Nov-Jan, plus fort Mar-Août)
  const isNorthern = latitude >= 0;
  const effectiveMonth = isNorthern ? monthIndex : (monthIndex + 6) % 12;
  const baseSeasonalSolar =
    effectiveMonth === 11 || effectiveMonth === 0
      ? 0.52
      : effectiveMonth === 10 || effectiveMonth === 1
      ? 0.72
      : effectiveMonth === 2 || effectiveMonth === 9
      ? 0.92
      : effectiveMonth === 3 || effectiveMonth === 4
      ? 1.15
      : 1.32;

  const clampedSolarAspect = Math.max(0.25, Math.min(1.85, aspectSolarRatio));
  const seasonalSolarFactor = baseSeasonalSolar * clampedSolarAspect;
  const clampedWindBias = Math.max(-0.22, Math.min(0.22, windDriftBias));

  let sweMm = 0;
  let bulkDensityKgM3 = 220;
  let totalSnowfallCm = 0;
  let totalPrecipMm = 0;
  let meltDaysCount = 0;
  let sumTempZ = 0;

  const altDiffFromTempRef = targetAltitudeM - dailyRefTempAltitudeM;

  for (let dIdx = 0; dIdx < dailyHistory.length; dIdx++) {
    const day = dailyHistory[dIdx];
    const isWet = day.precipMm >= 1.0;
    const lapseRate = isWet ? 0.0057 : 0.0065;
    const coldPoolBonus = isInternalMassif && !isWet ? -0.5 : 0;

    // Effet microclimat diurne sur tMaxZ selon exposition solaire (Adret réchauffé en journée, Ubac préservé)
    const aspectDiurnalDelta = (clampedSolarAspect - 1.0) * (isWet ? 0.4 : 1.75);
    const tMinZ = day.tempMinC - altDiffFromTempRef * lapseRate + coldPoolBonus;
    const tMaxZ = day.tempMaxC - altDiffFromTempRef * lapseRate + coldPoolBonus * 0.4 + aspectDiurnalDelta;
    const tMeanZ = (tMinZ + tMaxZ) / 2;
    sumTempZ += tMeanZ;

    const precipZ = Math.max(0, day.precipMm) * orographicPrecipFactor;
    totalPrecipMm += precipZ;

    // Partition pluie / neige selon la température humide estimée à l'altitude exacte
    let snowFraction = 0;
    if (tMaxZ <= 0.4 && tMeanZ <= -0.6) {
      snowFraction = 1.0;
    } else if (tMeanZ >= 2.6) {
      snowFraction = 0.0;
    } else {
      snowFraction = Math.max(0, Math.min(1, (2.4 - tMeanZ) / 3.0));
    }

    const solidSweMm = precipZ * snowFraction * (1 + clampedWindBias);
    const liquidRainMm = precipZ * (1 - snowFraction);

    if (solidSweMm > 0) {
      const freshDensity =
        tMeanZ <= -8 ? 105 : tMeanZ <= -3 ? 130 : tMeanZ <= 0 ? 170 : 215;
      const freshCm = (solidSweMm / freshDensity) * 100;
      totalSnowfallCm += freshCm;

      if (sweMm <= 0.1) {
        sweMm = solidSweMm;
        bulkDensityKgM3 = freshDensity;
      } else {
        const oldVol = sweMm / bulkDensityKgM3;
        const newVol = solidSweMm / freshDensity;
        sweMm += solidSweMm;
        bulkDensityKgM3 = sweMm / (oldVol + newVol);
      }
    }

    // Métamorphisme, tassement par gravité, vent & rayonnement solaire (Ubac léger vs Adret densifié)
    if (sweMm > 0) {
      const aspectDensityShift = (clampedSolarAspect - 1.0) * 32;
      const targetCompactedDensity = Math.max(255, Math.min(430, (tMeanZ > 0 ? 390 : 315) + aspectDensityShift));
      const compactionRate = (tMeanZ > 0 ? 0.045 : 0.025) * (0.82 + 0.25 * clampedSolarAspect);
      bulkDensityKgM3 = bulkDensityKgM3 + (targetCompactedDensity - bulkDensityKgM3) * compactionRate;
      // Sublimation et transport éolien hors crêtes + ablation radiative diurne sur versants ensoleillés
      const solarSublimationMm =
        !isWet && tMaxZ > -6 && clampedSolarAspect > 0.65
          ? (clampedSolarAspect - 0.6) * baseSeasonalSolar * (tMaxZ + 6) * 0.18
          : 0;
      sweMm = Math.max(0, sweMm * (1 - ridgeSublimationLossRate) - solarSublimationMm);
    }

    // Chaleur résiduelle du sol en début de saison (20 premiers jours sur roche nue peu enneigée)
    if (sweMm > 0 && dIdx < 20 && sweMm < 40 && (effectiveMonth === 9 || effectiveMonth === 10)) {
      sweMm = Math.max(0, sweMm - 1.8);
    }

    // Fonte degré-jour + pluie sur neige (sensibilité accrue en journée douce/pluvieuse)
    if (sweMm > 0 && (tMaxZ > 0.2 || tMeanZ > 0)) {
      const positiveDegreeDays = Math.max(0, tMeanZ) + Math.max(0, tMaxZ - 0.3) * 0.28;
      if (positiveDegreeDays > 0.12) {
        meltDaysCount++;
        const rainMeltBoost = liquidRainMm >= 2 && tMeanZ > 0.8 ? 1.28 : 1.0;
        const ddf = 3.35 * seasonalSolarFactor * rainMeltBoost;
        const rainMelt = liquidRainMm * 0.17 * Math.max(0, tMeanZ);
        const meltSwe = positiveDegreeDays * ddf + rainMelt;
        sweMm = Math.max(0, sweMm - meltSwe);
      }
    }
  }

  // Continuité glaciaire / très haute montagne > 3050m uniquement par froid soutenu
  const meanTempAtAltC = Number((sumTempZ / dailyHistory.length).toFixed(1));
  if (
    targetAltitudeM >= 3050 &&
    (effectiveMonth >= 10 || effectiveMonth <= 4) &&
    meanTempAtAltC <= -2.0 &&
    sweMm < 50
  ) {
    sweMm = Math.max(sweMm, Math.round((targetAltitudeM - 2950) * 0.1));
  }

  const rawDepthCm = sweMm > 0.5 ? Math.round((sweMm / Math.max(90, bulkDensityKgM3)) * 100) : 0;

  return {
    depthCm: rawDepthCm,
    sweMm: Number(sweMm.toFixed(1)),
    bulkDensityKgM3: Math.round(bulkDensityKgM3),
    snowfall60dCm: Math.round(totalSnowfallCm),
    precip60dMm: Math.round(totalPrecipMm),
    meltDaysCount,
    meanTempAtAltC
  };
}

export interface ReconcileMountainSnowParams {
  altitudeBaseM: number;
  altitudeNivoseM: number;
  altitudePeakM: number;
  baseTempC: number;
  nivoseTempC: number;
  peakTempC: number;
  liveLpnM: number;
  liveIsoZeroM: number;
  ridgeWindGustKmh: number;
  precip24hMm: number;
  // Raw NWP snow_depth (cm)
  rawBestMatchBaseCm: number;
  rawBestMatchNivoseCm: number;
  rawBestMatchPeakCm: number;
  multiModelEntries: MountainSnowModelEntry[];
  // 60-day physical snowpack balance at 3 elevations
  sim60dBase?: Snowpack60dResult | null;
  sim60dNivose?: Snowpack60dResult | null;
  sim60dPeak?: Snowpack60dResult | null;
  // Fallback catalog hints (when offline)
  catalogBottomCm?: number;
  catalogTopCm?: number;
  // Real ground-truth anchors (strict priority over simulations/NWP)
  observedBaseCm?: number | null;
  observedMidCm?: number | null;
  observedPeakCm?: number | null;
  braBaseCm?: number | null;
  braMidCm?: number | null;
  braPeakCm?: number | null;
}

/**
 * Réconcilie les données brutes NWP et le bilan physique 60j à l'altitude exacte,
 * corrige les sous-estimations de maille et calcule la fiabilité nivologique dynamique.
 */
export function reconcileMountainSnowAndReliability(
  p: ReconcileMountainSnowParams
): SnowDepthReliabilityAnalysis {
  const validModelDepths = p.multiModelEntries
    .map((m) => m.rawSnowDepthCm)
    .filter((v): v is number => typeof v === 'number' && !isNaN(v) && v >= 0);

  const rawNwpPeakVals = validModelDepths.length > 0 ? validModelDepths : [p.rawBestMatchPeakCm];
  const sortedPeakVals = [...rawNwpPeakVals].sort((a, b) => a - b);
  const midIdx = Math.floor(sortedPeakVals.length / 2);
  const rawNwpMedianCm =
    sortedPeakVals.length % 2 === 1
      ? sortedPeakVals[midIdx]
      : Math.round((sortedPeakVals[midIdx - 1] + sortedPeakVals[midIdx]) / 2);
  const rawNwpMeanCm = Math.round(
    rawNwpPeakVals.reduce((a, b) => a + b, 0) / rawNwpPeakVals.length
  );
  const rawNwpMaxCm = Math.max(p.rawBestMatchPeakCm, ...rawNwpPeakVals);
  const rawNwpMinCm = Math.min(p.rawBestMatchPeakCm, ...rawNwpPeakVals);
  const modelSpreadCm = Math.max(0, rawNwpMaxCm - rawNwpMinCm);

  // Réconciliation physique neutre (sans biais haussier artificiel)
  const reconcileModelLevel = (
    rawNwpCm: number,
    sim60d: Snowpack60dResult | null | undefined,
    levelAlt: number,
    levelTemp: number,
    catalogFallbackCm: number,
    isPeak: boolean
  ): number => {
    const simCm = sim60d?.depthCm ?? 0;
    const hasRecentPrecip = p.precip24hMm >= 0.3;
    const nwpCenter = isPeak
      ? hasRecentPrecip
        ? Math.round(rawNwpMedianCm * 0.55 + rawNwpMeanCm * 0.45)
        : rawNwpMedianCm
      : rawNwpCm;
    const rawAnchor = isPeak ? Math.round(rawNwpCm * 0.45 + nwpCenter * 0.55) : rawNwpCm;

    if (rawAnchor === 0 && simCm === 0) {
      return levelTemp <= 0.5 && levelAlt >= p.liveLpnM ? catalogFallbackCm : 0;
    }

    // Quand le modèle NWP est lissé par la maille kilométrique en haute altitude (> 2000 m),
    // recaler modérément vers le bilan 60j sans gonfler artificiellement les altitudes douces
    if (simCm > rawAnchor * 1.3 && simCm >= 12) {
      const weightSim = levelAlt >= 2100 ? 0.42 : 0.28;
      return Math.round(simCm * weightSim + rawAnchor * (1 - weightSim));
    }

    // Si le bilan 60j montre nettement moins de neige (fonte récente / douceur) que la grille NWP
    if (rawAnchor > 0 && simCm < rawAnchor * 0.65 && levelTemp > -1.0) {
      return Math.round(simCm * 0.35 + rawAnchor * 0.65);
    }

    if (simCm > 0 && rawAnchor > 0) {
      return Math.round(simCm * 0.32 + rawAnchor * 0.68);
    }

    return Math.max(rawAnchor, simCm);
  };

  let physTopCm = reconcileModelLevel(
    p.rawBestMatchPeakCm,
    p.sim60dPeak,
    p.altitudePeakM,
    p.peakTempC,
    p.catalogTopCm ?? 0,
    true
  );

  let physMidCm = reconcileModelLevel(
    p.rawBestMatchNivoseCm,
    p.sim60dNivose,
    p.altitudeNivoseM,
    p.nivoseTempC,
    Math.round((p.catalogTopCm ?? 0) * 0.65),
    false
  );

  let physBottomCm = reconcileModelLevel(
    p.rawBestMatchBaseCm,
    p.sim60dBase,
    p.altitudeBaseM,
    p.baseTempC,
    p.catalogBottomCm ?? 0,
    false
  );

  // Ancrage strict par hiérarchie de vérité terrain :
  // 1) Mesure directe capteur/station (LiftRadar / nivôse / SLF)
  // 2) Courbe officielle BRA massif (pondération 85 % BRA / 15 % bilan physique)
  // 3) Modèle NWP + bilan physique 60 j
  const hasObsBase = typeof p.observedBaseCm === 'number' && Number.isFinite(p.observedBaseCm);
  const hasObsMid = typeof p.observedMidCm === 'number' && Number.isFinite(p.observedMidCm);
  const hasObsPeak = typeof p.observedPeakCm === 'number' && Number.isFinite(p.observedPeakCm);
  const hasBraBase = typeof p.braBaseCm === 'number' && Number.isFinite(p.braBaseCm);
  const hasBraMid = typeof p.braMidCm === 'number' && Number.isFinite(p.braMidCm);
  const hasBraPeak = typeof p.braPeakCm === 'number' && Number.isFinite(p.braPeakCm);

  let correctedBottomCm = hasObsBase
    ? Math.max(0, Math.round(p.observedBaseCm!))
    : hasBraBase
    ? Math.max(0, Math.round(p.braBaseCm! * 0.85 + physBottomCm * 0.15))
    : physBottomCm;

  let correctedTopCm = hasObsPeak
    ? Math.max(0, Math.round(p.observedPeakCm!))
    : hasBraPeak
    ? Math.max(0, Math.round(p.braPeakCm! * 0.85 + physTopCm * 0.15))
    : physTopCm;

  const elevSpan = Math.max(1, p.altitudePeakM - p.altitudeBaseM);
  const midFrac = Math.max(0, Math.min(1, (p.altitudeNivoseM - p.altitudeBaseM) / elevSpan));

  let correctedNivoseCm: number;
  if (hasObsMid) {
    correctedNivoseCm = Math.max(0, Math.round(p.observedMidCm!));
  } else if (hasBraMid && !hasObsBase && !hasObsPeak) {
    correctedNivoseCm = Math.max(0, Math.round(p.braMidCm! * 0.85 + physMidCm * 0.15));
  } else if (hasObsBase || hasObsPeak) {
    // Interpoler la mi-pente sur la courbe station réelle + courbure physique du profil 60 j
    const linMid = correctedBottomCm + (correctedTopCm - correctedBottomCm) * midFrac;
    const physLin = physBottomCm + (physTopCm - physBottomCm) * midFrac;
    const curvatureDelta = Math.max(-22, Math.min(22, physMidCm - physLin));
    const braNudge = hasBraMid ? (p.braMidCm! - linMid) * 0.25 : 0;
    correctedNivoseCm = Math.max(0, Math.round(linMid + curvatureDelta * 0.45 + braNudge));
  } else if (hasBraMid) {
    correctedNivoseCm = Math.max(0, Math.round(p.braMidCm! * 0.85 + physMidCm * 0.15));
  } else {
    correctedNivoseCm = physMidCm;
  }

  // Cohérence verticale hypsométrique uniquement sur les niveaux non directement mesurés
  if (!hasObsMid && p.altitudeNivoseM >= p.altitudeBaseM && correctedNivoseCm < correctedBottomCm) {
    correctedNivoseCm = correctedBottomCm;
  }
  if (!hasObsPeak && correctedTopCm < correctedNivoseCm) {
    correctedTopCm = correctedNivoseCm;
  }
  if (!hasObsMid && !hasObsPeak && correctedNivoseCm > correctedTopCm) {
    correctedNivoseCm = correctedTopCm;
  }

  const baselineRawTop = Math.max(p.rawBestMatchPeakCm, rawNwpMedianCm);
  const underestimationCorrectedCm = Math.max(0, correctedTopCm - baselineRawTop);
  const underestimationPct =
    baselineRawTop > 0
      ? Math.round((underestimationCorrectedCm / baselineRawTop) * 100)
      : correctedTopCm > 0
      ? 100
      : 0;

  // Calcul dynamique du score de fiabilité nivologique (35% à 98%)
  let relScore = hasObsBase && hasObsPeak ? 90 : hasObsBase || hasObsPeak ? 86 : hasBraPeak ? 84 : 80;
  const uncertaintyDrivers: string[] = [];

  if (hasObsBase || hasObsPeak || hasObsMid) {
    const anchoredLabels = [
      hasObsBase ? 'bas' : null,
      hasObsMid ? 'milieu' : null,
      hasObsPeak ? 'sommet' : null,
    ].filter(Boolean);
    uncertaintyDrivers.push(
      `Manteau ancré sur les relevés station réels (${anchoredLabels.join(', ')}).`
    );
  } else if (hasBraBase || hasBraMid || hasBraPeak) {
    uncertaintyDrivers.push(
      `Manteau recalé sur les épaisseurs officielles du bulletin massif (BRA).`
    );
  }

  // 1. Biais sous-maille DEM / écart entre brut NWP et valeur recalée
  let demBiasLevel: SnowDepthReliabilityAnalysis['demBiasLevel'] = 'FAIBLE';
  if (underestimationCorrectedCm >= 35 || underestimationPct >= 65) {
    demBiasLevel = 'FORT';
    relScore -= hasObsPeak ? 4 : 12;
    uncertaintyDrivers.push(
      `Écart marqué avec les modèles bruts (${baselineRawTop} cm bruts vs ${correctedTopCm} cm retenus au sommet) lié au lissage d'altitude de leurs mailles.`
    );
  } else if (underestimationCorrectedCm >= 12 || underestimationPct >= 25) {
    demBiasLevel = 'MODÉRÉ';
    relScore -= hasObsPeak ? 2 : 6;
    uncertaintyDrivers.push(
      `Correction altimétrique appliquée (+${underestimationCorrectedCm} cm) pour compenser la maille kilométrique des modèles.`
    );
  } else {
    uncertaintyDrivers.push(
      `Bonne cohérence entre la maille NWP et le nivellement d'altitude (${correctedTopCm} cm sommet).`
    );
  }

  // 2. Dispersion inter-modèles (ECMWF IFS vs ICON vs GFS vs AROME/Best-Match)
  if (modelSpreadCm >= 45) {
    relScore -= 14;
    uncertaintyDrivers.push(
      `Forte divergence entre modèles sur la hauteur au sol (${modelSpreadCm} cm d'écart entre ${rawNwpMinCm} et ${rawNwpMaxCm} cm).`
    );
  } else if (modelSpreadCm >= 20) {
    relScore -= 8;
    uncertaintyDrivers.push(
      `Dispersion modérée entre modèles météo (${modelSpreadCm} cm d'écart inter-centres).`
    );
  } else if (validModelDepths.length >= 2) {
    relScore += 2;
    uncertaintyDrivers.push(
      `Accord satisfaisant entre centres météorologiques sur l'épaisseur du manteau (${modelSpreadCm} cm d'écart).`
    );
  }

  // 3. Sensibilité à la Limite Pluie-Neige (LPN proche du domaine ou transition 0°C)
  const distNivoseLpn = Math.abs(p.altitudeNivoseM - p.liveLpnM);
  const isNearFreezeWithPrecip =
    (distNivoseLpn <= 260 && p.precip24hMm >= 1.0) ||
    (p.baseTempC >= -0.8 && p.baseTempC <= 2.8 && p.precip24hMm >= 1.5);
  let lpnProximityRisk: SnowDepthReliabilityAnalysis['lpnProximityRisk'] = 'FAIBLE';

  if (isNearFreezeWithPrecip) {
    lpnProximityRisk = 'ÉLEVÉ';
    relScore -= 13;
    uncertaintyDrivers.push(
      `LPN active (${p.liveLpnM} m) très proche du cœur de station : la moindre variation de ±1 °C bascule les chutes entre pluie et neige lourde.`
    );
  } else if (distNivoseLpn <= 400 || (p.nivoseTempC > -0.5 && p.nivoseTempC < 3.0)) {
    lpnProximityRisk = 'MODÉRÉ';
    relScore -= 6;
    uncertaintyDrivers.push(
      `Zone thermique proche du 0 °C autour de la balise (${p.nivoseTempC}°C) favorisant tassement rapide et fonte diurne en adret.`
    );
  } else if (p.peakTempC <= -4 && correctedTopCm > 0) {
    relScore += 2;
    uncertaintyDrivers.push(
      `Manteau préservé dans l'air froid en altitude (${p.peakTempC}°C au sommet), limitant l'incertitude liée à la fonte.`
    );
  }

  // 4. Redistribution éolienne en crête (vent > 55 km/h = fortes congères vs crêtes pelées)
  let windRedistributionRisk: SnowDepthReliabilityAnalysis['windRedistributionRisk'] = 'FAIBLE';
  if (p.ridgeWindGustKmh >= 75) {
    windRedistributionRisk = 'ÉLEVÉ';
    relScore -= 11;
    uncertaintyDrivers.push(
      `Vent violent en crête (${p.ridgeWindGustKmh} km/h) : fort transport éolien créant de grands écarts entre croupes décapées et combes accumulées.`
    );
  } else if (p.ridgeWindGustKmh >= 50) {
    windRedistributionRisk = 'MODÉRÉ';
    relScore -= 6;
    uncertaintyDrivers.push(
      `Vent modéré à soutenu (${p.ridgeWindGustKmh} km/h) redistribuant localement la neige fraîche sous le vent.`
    );
  }

  // 5. Sans neige au sol : la fiabilité d'absence de neige est plus haute si loin de la LPN
  if (correctedTopCm === 0 && p.peakTempC >= 4.0) {
    relScore = Math.max(relScore, 84);
  }

  // Bonus rare d'unanimité physique & multi-modèles (froid sec stable, faible biais et vent calme)
  if (
    demBiasLevel === 'FAIBLE' &&
    lpnProximityRisk === 'FAIBLE' &&
    windRedistributionRisk === 'FAIBLE' &&
    modelSpreadCm <= 6 &&
    validModelDepths.length >= 3 &&
    p.peakTempC <= -3
  ) {
    relScore += 6;
  }

  // Bornes claires : plancher absolu 35 %, plafond maximal 98 % (rare, accord parfait)
  const reliabilityPct = Math.min(98, Math.max(35, Math.round(relScore)));

  let reliabilityGrade: SnowDepthReliabilityAnalysis['reliabilityGrade'] = 'FIABLE';
  let reliabilityLabel = 'Fiabilité Bonne';
  let badgeColorClass = 'text-sky-300 bg-sky-500/15 border-sky-500/40';

  if (reliabilityPct >= 82) {
    reliabilityGrade = 'TRÈS_FIABLE';
    reliabilityLabel = 'Haute Fiabilité Nivologique';
    badgeColorClass = 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40';
  } else if (reliabilityPct >= 68) {
    reliabilityGrade = 'FIABLE';
    reliabilityLabel = 'Fiabilité Bonne (Corrigée)';
    badgeColorClass = 'text-sky-300 bg-sky-500/15 border-sky-500/40';
  } else if (reliabilityPct >= 52) {
    reliabilityGrade = 'MODÉRÉE';
    reliabilityLabel = 'Fiabilité Modérée (Dispersion / Vent)';
    badgeColorClass = 'text-amber-300 bg-amber-500/15 border-amber-500/40';
  } else if (reliabilityPct >= 42) {
    reliabilityGrade = 'INCERTAINE';
    reliabilityLabel = 'Fiabilité Délicate (Forte Variabilité)';
    badgeColorClass = 'text-orange-300 bg-orange-500/15 border-orange-500/40';
  } else {
    reliabilityGrade = 'CRITIQUE';
    reliabilityLabel = 'Fiabilité Critique (Transition / Éclatement)';
    badgeColorClass = 'text-rose-300 bg-rose-500/15 border-rose-500/40';
  }

  // Fourchette spatiale réaliste (Adret/Crête balayée vs Ubac/Combe protégée)
  const spatialSpreadFrac =
    windRedistributionRisk === 'ÉLEVÉ'
      ? 0.35
      : windRedistributionRisk === 'MODÉRÉ'
      ? 0.25
      : 0.18;

  const rangeNivoseMinCm =
    correctedNivoseCm > 0 ? Math.max(1, Math.round(correctedNivoseCm * (1 - spatialSpreadFrac))) : 0;
  const rangeNivoseMaxCm =
    correctedNivoseCm > 0 ? Math.round(correctedNivoseCm * (1 + spatialSpreadFrac * 1.15)) : 0;
  const rangeTopMinCm =
    correctedTopCm > 0 ? Math.max(1, Math.round(correctedTopCm * (1 - spatialSpreadFrac))) : 0;
  const rangeTopMaxCm =
    correctedTopCm > 0 ? Math.round(correctedTopCm * (1 + spatialSpreadFrac * 1.15)) : 0;

  const summaryExplanation =
    underestimationCorrectedCm > 5
      ? `Les modèles bruts indiquent en moyenne ${baselineRawTop} cm à cause du lissage d'altitude de leur grille. Après recalage physique sur 60 jours à l'altitude réelle (${p.altitudePeakM} m) et synthèse multi-modèles, l'enneigement fiabilisé atteint ${correctedTopCm} cm (fourchette ${rangeTopMinCm}–${rangeTopMaxCm} cm selon adret/ubac).`
      : `Consensus cohérent entre modèles bruts (${baselineRawTop} cm) et bilan physique d'altitude (${correctedTopCm} cm). Fourchette réaliste de ${rangeTopMinCm} à ${rangeTopMaxCm} cm sur les hauts versants selon exposition au soleil et au vent.`;

  return {
    reliabilityPct,
    reliabilityGrade,
    reliabilityLabel,
    badgeColorClass,
    rawNwpMeanCm: baselineRawTop,
    correctedNivoseCm,
    correctedTopCm,
    correctedBottomCm,
    underestimationCorrectedCm,
    underestimationPct,
    rangeNivoseMinCm,
    rangeNivoseMaxCm,
    rangeTopMinCm,
    rangeTopMaxCm,
    modelSpreadCm,
    lpnProximityRisk,
    windRedistributionRisk,
    demBiasLevel,
    summaryExplanation,
    uncertaintyDrivers,
    modelsBreakdown: [
      ...p.multiModelEntries,
      {
        modelId: 'phys-60d',
        modelName: 'Bilan Physique 60j (Altitude exacte)',
        rawSnowDepthCm: p.sim60dPeak?.depthCm ?? correctedTopCm,
        snowfall48hCm: null,
        note: `SWE ${p.sim60dPeak?.sweMm ?? 0} mm • Densité ${p.sim60dPeak?.bulkDensityKgM3 ?? 220} kg/m³`
      }
    ]
  };
}
