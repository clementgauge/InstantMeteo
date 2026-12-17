import {
  AspectDirection,
  AspectSolarWindInsight,
  EssentialSummaryBullet,
  MountainTelemetrySnapshot,
} from '../types/mountain';

export const ASPECT_DEFS: Array<{
  dir: AspectDirection;
  label: string;
  azimuthDeg: number;
}> = [
  { dir: 'N', label: 'Nord (Ubac)', azimuthDeg: 0 },
  { dir: 'NE', label: 'Nord-Est', azimuthDeg: 45 },
  { dir: 'E', label: 'Est', azimuthDeg: 90 },
  { dir: 'SE', label: 'Sud-Est', azimuthDeg: 135 },
  { dir: 'S', label: 'Sud (Adret)', azimuthDeg: 180 },
  { dir: 'SW', label: 'Sud-Ouest', azimuthDeg: 225 },
  { dir: 'W', label: 'Ouest', azimuthDeg: 270 },
  { dir: 'NW', label: 'Nord-Ouest', azimuthDeg: 315 },
];

export function formatCardinalFr(deg: number | null | undefined): string {
  if (deg === null || deg === undefined || !Number.isFinite(deg)) return 'N/D';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

export function azimuthToAspectDir(azimuthDeg: number): AspectDirection {
  const dirs: AspectDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((azimuthDeg % 360) + 360) % 360) / 45) % 8];
}

export function computeWindChillC(tempC: number | null, windKmh: number | null): number | null {
  if (tempC === null || windKmh === null || !Number.isFinite(tempC) || !Number.isFinite(windKmh)) {
    return null;
  }
  if (tempC > 10 || windKmh < 4.8) return Number(tempC.toFixed(1));
  const vPow = Math.pow(windKmh, 0.16);
  const wc = 13.12 + 0.6215 * tempC - 11.37 * vPow + 0.3965 * tempC * vPow;
  return Number(wc.toFixed(1));
}

export function smallestAngleDiffDeg(a: number, b: number): number {
  const diff = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return diff;
}

/**
 * Éphéméride solaire astronomique simplifiée (précision < 0.5° pour la géométrie des pentes).
 * Renvoie l'élévation solaire (rad) et l'azimut solaire (rad, 0 = Nord, PI/2 = Est, PI = Sud).
 */
export function getSolarPosition(
  latDeg: number,
  lonDeg: number,
  utcDate: Date
): { elevationRad: number; azimuthRad: number } {
  const startOfYear = Date.UTC(utcDate.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((utcDate.getTime() - startOfYear) / 86400000);
  const utcHours =
    utcDate.getUTCHours() + utcDate.getUTCMinutes() / 60 + utcDate.getUTCSeconds() / 3600;

  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (utcHours - 12) / 24);
  const eqTimeMin =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const declRad =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const trueSolarTimeMin = ((utcHours * 60 + eqTimeMin + 4 * lonDeg) % 1440 + 1440) % 1440;
  const hourAngleRad = ((trueSolarTimeMin / 4 - 180) * Math.PI) / 180;
  const latRad = (latDeg * Math.PI) / 180;

  const cosZenith =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
  const clampedCosZ = Math.max(-1, Math.min(1, cosZenith));
  const zenithRad = Math.acos(clampedCosZ);
  const elevationRad = Math.PI / 2 - zenithRad;

  let azimuthRad = 0;
  if (Math.abs(Math.sin(zenithRad)) > 1e-4 && Math.abs(Math.cos(latRad)) > 1e-4) {
    const cosAz =
      (Math.sin(latRad) * Math.cos(zenithRad) - Math.sin(declRad)) /
      (Math.cos(latRad) * Math.sin(zenithRad));
    const acosAz = Math.acos(Math.max(-1, Math.min(1, cosAz)));
    azimuthRad = hourAngleRad > 0 ? Math.PI + acosAz : Math.PI - acosAz;
  }

  return { elevationRad, azimuthRad };
}

/**
 * Calcule les heures de soleil géométriques aujourd'hui sur une pente donnée (orientation + inclinaison).
 * Formule purement astronomique + géométrie de versant (sans constante cachée).
 */
export function computeSlopeSolarHours(
  latDeg: number,
  lonDeg: number,
  date: Date,
  aspectAzimuthDeg: number,
  slopeDeg = 30,
  cloudCoverPct: number | null = null
): {
  directSunHours: number;
  effectiveSunHours: number | null;
  peakSunWindow: string;
  solarClass: 'Ombragé' | 'Modéré' | 'Ensoleillé';
} {
  const slopeRad = (slopeDeg * Math.PI) / 180;
  const aspectRad = (aspectAzimuthDeg * Math.PI) / 180;
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const d = date.getUTCDate();

  let directSteps = 0;
  let weightedIncidence = 0;
  let firstSunHour: number | null = null;
  let lastSunHour: number | null = null;

  const stepMinutes = 15;
  for (let min = 0; min < 1440; min += stepMinutes) {
    const dt = new Date(Date.UTC(y, m, d, Math.floor(min / 60), min % 60, 0));
    const { elevationRad, azimuthRad } = getSolarPosition(latDeg, lonDeg, dt);
    if (elevationRad <= 0.03) continue; // ~1.7° horizon relief minimal

    const cosInc =
      Math.cos(Math.PI / 2 - elevationRad) * Math.cos(slopeRad) +
      Math.sin(Math.PI / 2 - elevationRad) * Math.sin(slopeRad) * Math.cos(azimuthRad - aspectRad);

    if (cosInc > 0.05) {
      directSteps += 1;
      weightedIncidence += cosInc;
      const localH = (dt.getHours() + dt.getMinutes() / 60);
      if (firstSunHour === null) firstSunHour = localH;
      lastSunHour = localH;
    }
  }

  const directSunHours = Number(((directSteps * stepMinutes) / 60).toFixed(1));
  const cloudFactor =
    cloudCoverPct !== null && Number.isFinite(cloudCoverPct)
      ? Math.max(0.15, 1 - (cloudCoverPct / 100) * 0.78)
      : null;
  const effectiveSunHours =
    cloudFactor !== null ? Number((directSunHours * cloudFactor).toFixed(1)) : null;

  let peakSunWindow = 'Aucun ensoleillement direct (pente à l’ombre)';
  if (firstSunHour !== null && lastSunHour !== null && directSunHours >= 0.5) {
    const fH = Math.floor(firstSunHour);
    const lH = Math.ceil(lastSunHour);
    peakSunWindow = `Rayonnement direct ~${fH}h–${lH}h`;
  } else if (weightedIncidence > 0) {
    peakSunWindow = 'Soleil rasant très bref';
  }

  const solarClass =
    directSunHours < 2.5 ? 'Ombragé' : directSunHours < 5.2 ? 'Modéré' : 'Ensoleillé';

  return { directSunHours, effectiveSunHours, peakSunWindow, solarClass };
}

export function computeWindRelation(
  aspectAzimuthDeg: number,
  windFromDeg: number | null,
  windSpeedKmh: number | null,
  windGustKmh: number | null
): {
  relation: 'AU_VENT' | 'SOUS_LE_VENT' | 'TRAVERSIER' | 'INDETERMINE';
  relationLabel: string;
  transportLabel: string;
} {
  if (windFromDeg === null || !Number.isFinite(windFromDeg)) {
    return {
      relation: 'INDETERMINE',
      relationLabel: 'Orientation du vent non disponible',
      transportLabel: 'Transport éolien indéterminé',
    };
  }

  const diff = smallestAngleDiffDeg(aspectAzimuthDeg, windFromDeg);
  const effectiveGust = windGustKmh ?? windSpeedKmh ?? 0;
  const effectiveSpeed = windSpeedKmh ?? 0;

  let relation: 'AU_VENT' | 'SOUS_LE_VENT' | 'TRAVERSIER' = 'TRAVERSIER';
  let relationLabel = 'Vent traversier sur la pente';

  if (diff <= 50) {
    relation = 'AU_VENT';
    relationLabel = `Au vent (${formatCardinalFr(windFromDeg)}) — versant exposé / décapé`;
  } else if (diff >= 130) {
    relation = 'SOUS_LE_VENT';
    relationLabel = `Sous le vent (${formatCardinalFr(windFromDeg)}) — zone d’accumulation`;
  }

  let transportLabel = 'Vent calme — peu de transport de neige';
  if (effectiveGust >= 50 || effectiveSpeed >= 32) {
    transportLabel =
      relation === 'SOUS_LE_VENT'
        ? `Vent fort (${effectiveSpeed}–${effectiveGust} km/h) : transport actif et accumulation sous le vent`
        : `Vent fort (${effectiveSpeed}–${effectiveGust} km/h) : décapage et neige soufflée`;
  } else if (effectiveGust >= 30 || effectiveSpeed >= 18) {
    transportLabel =
      relation === 'SOUS_LE_VENT'
        ? `Vent modéré (${effectiveSpeed} km/h) : neige transportée en altitude possible`
        : `Vent modéré (${effectiveSpeed} km/h) : léger tassement en surface`;
  }

  return { relation, relationLabel, transportLabel };
}

export function computeGroundHoldingForAltitude(params: {
  altitudeM: number;
  tempC: number | null;
  wetBulbC: number | null;
  windSpeedKmh: number | null;
  lpnM: number | null;
  ltnM: number | null;
  iso0M: number | null;
}): { label: string; tone: 'cold' | 'hold' | 'mixed' | 'melt' } {
  const { altitudeM, tempC, wetBulbC, lpnM, ltnM, iso0M } = params;
  if (tempC === null || wetBulbC === null) {
    return { label: 'N/D', tone: 'hold' };
  }

  if (iso0M !== null && altitudeM >= iso0M + 50 && tempC <= -1) {
    return { label: 'Neige sèche préservée (gel permanent)', tone: 'cold' };
  }
  if (ltnM !== null && altitudeM >= ltnM && tempC <= 0.5) {
    return { label: 'Bonne tenue au sol (sol froid)', tone: 'hold' };
  }
  if (lpnM !== null && altitudeM >= lpnM) {
    return { label: 'Tenue fragile / neige humide dense', tone: 'mixed' };
  }
  if (tempC > 2.5 || wetBulbC > 1.2) {
    return { label: 'Fonte probable / pluie sous LPN', tone: 'melt' };
  }
  return { label: 'Transition humide / regel nocturne possible', tone: 'mixed' };
}

export function computeAspectInsights(params: {
  lat: number;
  lon: number;
  tempBaseC: number | null;
  tempPeakC: number | null;
  windPeakDirDeg: number | null;
  windPeakSpeedKmh: number | null;
  windPeakGustKmh: number | null;
  cloudCoverPct: number | null;
  lpnM: number | null;
  iso0M: number | null;
  altBase: number;
  altPeak: number;
  problems: MountainTelemetrySnapshot['avalancheBulletin']['problems'];
  northSouthBands?: Array<{ altitudeM: number; northCm: number | null; southCm: number | null }>;
}): AspectSolarWindInsight[] {
  const now = new Date();
  const nsRef = params.northSouthBands?.length
    ? params.northSouthBands[params.northSouthBands.length - 1]
    : null;

  return ASPECT_DEFS.map((asp) => {
    const solar = computeSlopeSolarHours(
      params.lat,
      params.lon,
      now,
      asp.azimuthDeg,
      30,
      params.cloudCoverPct
    );
    const wind = computeWindRelation(
      asp.azimuthDeg,
      params.windPeakDirDeg,
      params.windPeakSpeedKmh,
      params.windPeakGustKmh
    );

    const flagged = params.problems
      .filter((p) => p.aspects.includes(asp.dir))
      .map((p) => p.problemType);

    // Physical ground holding by aspect + altitude
    const isShady = solar.directSunHours < 2.5;
    const isSunny = solar.directSunHours >= 5.2;

    let groundHoldingBase = 'Données altitude base N/D';
    if (params.tempBaseC !== null) {
      if (params.lpnM !== null && params.altBase < params.lpnM - 80) {
        groundHoldingBase = isSunny
          ? 'Fonte accélérée par le soleil en bas de station'
          : 'Humidification lente à l’ombre, fonte limitée';
      } else if (params.tempBaseC <= -1.5) {
        groundHoldingBase = isSunny
          ? 'Neige restant ferme, léger radoucissement l’après-midi'
          : 'Neige froide conservée toute la journée';
      } else {
        groundHoldingBase = isSunny
          ? 'Transformation diurne / neige de printemps possible'
          : 'Neige humide ou croûtée hors soleil';
      }
    }

    let groundHoldingPeak = 'Données sommet N/D';
    if (params.tempPeakC !== null) {
      if (params.tempPeakC <= -2) {
        if (wind.relation === 'AU_VENT' && (params.windPeakSpeedKmh ?? 0) >= 25) {
          groundHoldingPeak = 'Neige froide durcie / cartonnée par le vent';
        } else if (wind.relation === 'SOUS_LE_VENT' && (params.windPeakSpeedKmh ?? 0) >= 25) {
          groundHoldingPeak = 'Accumulation de neige soufflée sur versant abrité';
        } else if (isShady) {
          groundHoldingPeak = 'Poudre froide préservée (peu d’ensoleillement)';
        } else {
          groundHoldingPeak = 'Neige froide, léger tassement en exposition solaire';
        }
      } else if (params.tempPeakC <= 1.0) {
        groundHoldingPeak = isSunny
          ? 'Humidification de surface au soleil, regel le soir'
          : 'Neige dense stabilisée par le froid résiduel';
      } else {
        groundHoldingPeak = 'Redoux marqué en altitude, neige lourde l’après-midi';
      }
    }

    const surfaceConditionLabel =
      wind.relation === 'SOUS_LE_VENT' && (params.windPeakGustKmh ?? 0) >= 35
        ? 'Neige soufflée / congères possibles'
        : wind.relation === 'AU_VENT' && (params.windPeakSpeedKmh ?? 0) >= 25
        ? 'Neige dure / décapée par le vent'
        : isShady && (params.tempPeakC ?? 0) <= -1
        ? 'Neige froide préservée'
        : isSunny && (params.tempBaseC ?? -5) > -1
        ? 'Transformation au soleil'
        : 'Neige froide / dense homogène';

    const officialNorthCm =
      asp.dir === 'N' || asp.dir === 'NE' || asp.dir === 'NW' ? nsRef?.northCm ?? null : null;
    const officialSouthCm =
      asp.dir === 'S' || asp.dir === 'SE' || asp.dir === 'SW' ? nsRef?.southCm ?? null : null;

    return {
      dir: asp.dir,
      label: asp.label,
      azimuthDeg: asp.azimuthDeg,
      directSunHours: solar.directSunHours,
      effectiveSunHours: solar.effectiveSunHours,
      peakSunWindow: solar.peakSunWindow,
      solarClass: solar.solarClass,
      windRelation: wind.relation,
      windRelationLabel: wind.relationLabel,
      snowTransportLabel: wind.transportLabel,
      groundHoldingBase,
      groundHoldingPeak,
      surfaceConditionLabel,
      officialFlaggedProblems: flagged,
      officialNorthCm,
      officialSouthCm,
    };
  });
}

/**
 * Génère « L'essentiel du jour » (Section C) : 4 à 5 phrases courtes et factuelles
 * assemblées strictement à partir des grandeurs non nulles du store partagé.
 * Aucun LLM, aucune promesse subjective de « conditions sûres » ou « bonne neige ».
 */
export function buildDailyEssentialSummary(
  snap: MountainTelemetrySnapshot
): EssentialSummaryBullet[] {
  const bullets: EssentialSummaryBullet[] = [];
  const { resort } = snap;

  // 1. Neige & températures haut/bas
  const snowPeak = snap.snowStationPeak.value;
  const snowBase = snap.snowStationBase.value;
  const fresh24 = snap.snowFresh24h.value;
  if (snowPeak !== null || snowBase !== null) {
    const snowParts: string[] = [];
    if (snowPeak !== null) snowParts.push(`${snowPeak} cm en altitude (${resort.altitudePeak} m)`);
    if (snowBase !== null) snowParts.push(`${snowBase} cm en station (${resort.altitudeBase} m)`);
    const freshNote = fresh24 !== null && fresh24 > 0 ? `, avec ${fresh24} cm récents` : '';
    bullets.push({
      id: 'snow',
      text: `L’enneigement relevé est de ${snowParts.join(' et ')}${freshNote}.`,
      sourceLabel: snap.snowStationPeak.value !== null ? snap.snowStationPeak.source : snap.snowStationBase.source,
      nature: snap.snowStationPeak.value !== null ? snap.snowStationPeak.nature : snap.snowStationBase.nature,
      ageMinutes: snap.snowStationPeak.ageMinutes ?? snap.snowStationBase.ageMinutes,
    });
  } else if (snap.multiModelSnowRange) {
    bullets.push({
      id: 'snow-model',
      text: `Aucun nivôse publié : les modèles estiment entre ${snap.multiModelSnowRange.minCm} et ${snap.multiModelSnowRange.maxCm} cm de neige au sommet.`,
      sourceLabel: `Comparatif ${snap.multiModelSnowRange.modelCount} modèles Open-Meteo`,
      nature: 'MODÈLE_NWP',
      ageMinutes: snap.tempPeak.ageMinutes,
    });
  }

  // 2. Pluie / Neige / Températures
  if (snap.rainSnowLimit.value !== null && snap.tempPeak.value !== null && snap.tempBase.value !== null) {
    const lpnTxt =
      snap.rainSnowLimit.value <= resort.altitudeBase
        ? `La limite pluie-neige reste sous le bas des pistes (${snap.rainSnowLimit.value} m)`
        : snap.rainSnowLimit.value >= resort.altitudePeak
        ? `La limite pluie-neige monte au-dessus du sommet (${snap.rainSnowLimit.value} m)`
        : `La limite pluie-neige se situe vers ${snap.rainSnowLimit.value} m (isotherme 0 °C à ${snap.isotherm0.value ?? 'N/D'} m)`;
    bullets.push({
      id: 'thermal',
      text: `${lpnTxt}, avec ${snap.tempBase.value > 0 ? '+' : ''}${snap.tempBase.value} °C en station et ${snap.tempPeak.value > 0 ? '+' : ''}${snap.tempPeak.value} °C au sommet.`,
      sourceLabel: `${snap.rainSnowLimit.source} · ${snap.tempPeak.source}`,
      nature: 'DÉRIVÉ_PHYSIQUE',
      ageMinutes: snap.rainSnowLimit.ageMinutes,
    });
  }

  const acc24 = snap.expectedAccumulation?.next24h;
  if (acc24 && (acc24.peak.snowCm >= 0.4 || acc24.base.rainMm >= 0.4 || acc24.peak.rainMm >= 0.4)) {
    const fmt = (s: number, r: number) =>
      s >= 0.3 && r >= 0.3 ? `+${s} cm / ${r} mm` : s >= 0.3 ? `+${s} cm` : r >= 0.3 ? `${r} mm pluie` : '0';
    bullets.push({
      id: 'expected-24h-alt',
      text: `Cumuls attendus 24 h : Haut ${fmt(acc24.peak.snowCm, acc24.peak.rainMm)} (${acc24.peak.altitudeM} m) · Milieu ${fmt(acc24.mid.snowCm, acc24.mid.rainMm)} (${acc24.mid.altitudeM} m) · Bas ${fmt(acc24.base.snowCm, acc24.base.rainMm)} (${acc24.base.altitudeM} m).`,
      sourceLabel: 'Open-Meteo · Partition altitudinale LPN',
      nature: 'DÉRIVÉ_PHYSIQUE',
      ageMinutes: snap.tempPeak.ageMinutes,
    });
  }

  // 3. Vent, orientation & transport / ressenti
  if (snap.windPeakSpeed.value !== null && snap.windPeakDirectionDeg.value !== null) {
    const dirCard = formatCardinalFr(snap.windPeakDirectionDeg.value);
    const oppDeg = (snap.windPeakDirectionDeg.value + 180) % 360;
    const leeCard = formatCardinalFr(oppDeg);
    const gustTxt = snap.windPeakGust.value !== null ? ` (rafales à ${snap.windPeakGust.value} km/h)` : '';
    const wcTxt =
      snap.windChillPeak?.value !== null && snap.windChillPeak?.value !== undefined
        ? `, ressenti éolien ${snap.windChillPeak.value} °C au sommet`
        : '';
    const transportTxt =
      (snap.windPeakGust.value ?? snap.windPeakSpeed.value) >= 35
        ? ` ; transport de neige possible vers les versants ${leeCard}`
        : '';
    bullets.push({
      id: 'wind',
      text: `En altitude, le vent souffle de secteur ${dirCard} à ${snap.windPeakSpeed.value} km/h${gustTxt}${wcTxt}${transportTxt}.`,
      sourceLabel: snap.windPeakSpeed.source,
      nature: snap.windPeakSpeed.nature,
      ageMinutes: snap.windPeakSpeed.ageMinutes,
    });
  }

  // 4. Bulletin avalanche officiel
  if (snap.avalancheBulletin.available && snap.avalancheBulletin.dangerLabel) {
    const problemTxt =
      snap.avalancheBulletin.problems.length > 0
        ? ` — attention signalée sur ${snap.avalancheBulletin.problems
            .map((p) => `${p.problemType.toLowerCase()}${p.aspects.length ? ` (${p.aspects.join('/')})` : ''}`)
            .slice(0, 2)
            .join(', ')}`
        : '';
    bullets.push({
      id: 'avalanche',
      text: `Le bulletin officiel annonce un risque ${snap.avalancheBulletin.dangerLabel} sur ${snap.avalancheBulletin.regionName || resort.range}${problemTxt}.`,
      sourceLabel: snap.avalancheBulletin.source,
      nature: 'BULLETIN_OFFICIEL',
      ageMinutes: snap.avalancheBulletin.ageMinutes,
    });
  }

  // 5. Ouverture & soleil / prochaine évolution
  if (snap.domainOperations.status === 'open' || snap.domainOperations.status === 'closed') {
    const slopesTxt =
      snap.domainOperations.slopesOpen !== null && snap.domainOperations.slopesTotal !== null
        ? ` (${snap.domainOperations.slopesOpen}/${snap.domainOperations.slopesTotal} pistes, ${snap.domainOperations.liftsOpen ?? '—'}/${snap.domainOperations.liftsTotal ?? '—'} remontées)`
        : '';
    const sunTxt =
      snap.sunEvents?.sunshineHoursToday !== null && snap.sunEvents?.sunshineHoursToday !== undefined
        ? ` · ${snap.sunEvents.sunshineHoursToday} h d’ensoleillement prévues aujourd’hui`
        : '';
    bullets.push({
      id: 'ops',
      text: `Exploitation : ${snap.domainOperations.statusLabel.toLowerCase()}${slopesTxt}${sunTxt}.`,
      sourceLabel: snap.domainOperations.source,
      nature: snap.domainOperations.nature,
      ageMinutes: snap.domainOperations.ageMinutes,
    });
  }

  return bullets.slice(0, 5);
}
