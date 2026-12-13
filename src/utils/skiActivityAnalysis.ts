import type { MountainTelemetrySnapshot } from '../types/mountain';
import { formatCardinalFr } from './mountainSolarWind';

export type WinterActivityId =
  | 'alpine'
  | 'nordic'
  | 'freeride'
  | 'snowboard'
  | 'skitour'
  | 'sled_hike';

export interface ActivityPillar {
  title: string;
  headlineMetric: string;
  detail: string;
}

export interface DisciplineAnalysis {
  id: WinterActivityId;
  label: string;
  shortLabel: string;
  osmKeys: string[];
  directoryFilter: 'all' | 'downhill' | 'nordic' | 'freeride_skitour' | 'snow_park' | 'sled_hike';
  statusTag: string;
  tone: 'emerald' | 'sky' | 'amber' | 'rose' | 'slate';
  mappedCount: number;
  mappedKm: number;
  mappedLabel: string;
  recommendedZone: string;
  bestWindow: string;
  keyMetricLabel: string;
  keyMetricValue: string;
  executiveSummary: string;
  pillars: {
    territoire: ActivityPillar;
    neigeQualite: ActivityPillar;
    fenetreJournee: ActivityPillar;
    securiteExploitation: ActivityPillar;
  };
}

const DISCIPLINE_META: Array<{
  id: WinterActivityId;
  label: string;
  shortLabel: string;
  osmKeys: string[];
  directoryFilter: DisciplineAnalysis['directoryFilter'];
}> = [
  { id: 'alpine', label: 'Ski alpin', shortLabel: 'Alpin', osmKeys: ['downhill'], directoryFilter: 'downhill' },
  { id: 'nordic', label: 'Ski de fond & Nordique', shortLabel: 'Fond / Nordique', osmKeys: ['nordic'], directoryFilter: 'nordic' },
  { id: 'freeride', label: 'Freeride & Hors-piste', shortLabel: 'Freeride', osmKeys: ['freeride'], directoryFilter: 'freeride_skitour' },
  { id: 'snowboard', label: 'Snowboard & Snowpark', shortLabel: 'Snow & Park', osmKeys: ['snow_park'], directoryFilter: 'snow_park' },
  { id: 'skitour', label: 'Ski de randonnée', shortLabel: 'Ski de rando', osmKeys: ['skitour'], directoryFilter: 'freeride_skitour' },
  { id: 'sled_hike', label: 'Raquettes, Piétons & Luge', shortLabel: 'Raquettes & Luge', osmKeys: ['hike', 'sled', 'sleigh'], directoryFilter: 'sled_hike' },
];

function computeOpenPct(open: number | null | undefined, total: number | null | undefined): number | null {
  if (typeof open !== 'number' || typeof total !== 'number' || total <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((open / total) * 100)));
}

function getOsmActivityTotals(snapshot: MountainTelemetrySnapshot, keys: string[]): { count: number; lengthKm: number } {
  const osmActivities = snapshot.pistesData?.summary?.activities || [];
  const osmStatsByAct = snapshot.pistesData?.summary?.openSkiMapStats?.runs?.byActivity || {};
  let count = 0;
  let lengthKm = 0;
  for (const k of keys) {
    const act = osmActivities.find((a) => a.activity === k);
    if (act) {
      count += act.count;
      lengthKm += act.lengthKm;
    } else if (osmStatsByAct?.[k]?.byDifficulty) {
      for (const d of Object.values(osmStatsByAct[k].byDifficulty) as any[]) {
        if (typeof d?.count === 'number') count += d.count;
        if (typeof d?.lengthInKm === 'number') lengthKm += d.lengthInKm;
      }
    }
  }
  return { count, lengthKm: Number(lengthKm.toFixed(1)) };
}

function analyzeDiurnalThermalWindow(snapshot: MountainTelemetrySnapshot): {
  isoMin: number | null;
  isoMax: number | null;
  lpnMin: number | null;
  lpnMax: number | null;
  coldMorningSlots: string[];
  thawingAfternoonBase: boolean;
  refreezeQuality: string;
  windMaxToday: number;
  snowSumTodayCm: number;
} {
  const slots = (snapshot.timeline24h || []).slice(0, 10);
  const isoVals = slots.map((s) => s.isoZeroM).filter((v): v is number => typeof v === 'number');
  const lpnVals = slots.map((s) => s.lpnM).filter((v): v is number => typeof v === 'number');
  const tempBaseVals = slots.map((s) => s.tempBaseC).filter((v): v is number => typeof v === 'number');
  const winds = slots.map((s) => s.windGustKmh ?? s.windPeakKmh ?? 0);
  const snowSumTodayCm = Number(
    slots.reduce((acc, s) => acc + (typeof s.snowfallCm === 'number' ? s.snowfallCm : 0), 0).toFixed(1)
  );

  const isoMin = isoVals.length > 0 ? Math.min(...isoVals) : snapshot.isotherm0.value;
  const isoMax = isoVals.length > 0 ? Math.max(...isoVals) : snapshot.isotherm0.value;
  const lpnMin = lpnVals.length > 0 ? Math.min(...lpnVals) : snapshot.rainSnowLimit.value;
  const lpnMax = lpnVals.length > 0 ? Math.max(...lpnVals) : snapshot.rainSnowLimit.value;
  const minBaseT = tempBaseVals.length > 0 ? Math.min(...tempBaseVals) : snapshot.tempBase.value;
  const maxBaseT = tempBaseVals.length > 0 ? Math.max(...tempBaseVals) : snapshot.tempBase.value;

  const coldMorningSlots = slots
    .filter((s) => (s.tempBaseC ?? 0) <= 0 || (s.isoZeroM ?? 0) <= snapshot.resort.altitudeMid)
    .slice(0, 3)
    .map((s) => s.slotLabel);

  const thawingAfternoonBase = maxBaseT !== null && maxBaseT > 1.5;
  let refreezeQuality = 'Regel nocturne modéré';
  if (minBaseT !== null && minBaseT <= -3) {
    refreezeQuality = `Regel nocturne franc (${minBaseT}°C en station)`;
  } else if (minBaseT !== null && minBaseT <= 0) {
    refreezeQuality = `Regel nocturne présent (${minBaseT}°C en bas)`;
  } else if (minBaseT !== null && minBaseT > 0.5) {
    refreezeQuality = `Regel absent en bas (${minBaseT > 0 ? '+' : ''}${minBaseT}°C min) · regel au-dessus de ${isoMin ?? snapshot.resort.altitudeMid} m`;
  }

  return {
    isoMin: isoMin ?? null,
    isoMax: isoMax ?? null,
    lpnMin: lpnMin ?? null,
    lpnMax: lpnMax ?? null,
    coldMorningSlots,
    thawingAfternoonBase,
    refreezeQuality,
    windMaxToday: winds.length > 0 ? Math.round(Math.max(...winds)) : (snapshot.windPeakGust.value ?? 0),
    snowSumTodayCm,
  };
}

export function buildAllSkiDisciplineAnalyses(snapshot: MountainTelemetrySnapshot): DisciplineAnalysis[] {
  const { resort, domainOperations: ops, avalancheBulletin: bra, pistesData } = snapshot;
  const summary = pistesData?.summary;
  const slopesPct = computeOpenPct(ops.slopesOpen, ops.slopesTotal);
  const liftsPct = computeOpenPct(ops.liftsOpen, ops.liftsTotal);

  const baseSnow = snapshot.snowStationBase.value ?? snapshot.physicalEstimateBaseCm.value;
  const midSnow = snapshot.aspectSnowProfiles?.length
    ? Math.round(snapshot.aspectSnowProfiles.reduce((a, b) => a + b.midCm, 0) / snapshot.aspectSnowProfiles.length)
    : baseSnow !== null && (snapshot.snowStationPeak.value ?? snapshot.physicalEstimatePeakCm.value) !== null
    ? Math.round((baseSnow + (snapshot.snowStationPeak.value ?? snapshot.physicalEstimatePeakCm.value ?? 0)) / 2)
    : null;
  const peakSnow = snapshot.snowStationPeak.value ?? snapshot.physicalEstimatePeakCm.value;

  const tempBase = snapshot.tempBase.value;
  const tempMid = snapshot.tempMid.value;
  const tempPeak = snapshot.tempPeak.value;
  const windSpeed = snapshot.windPeakSpeed.value ?? 0;
  const windGust = snapshot.windPeakGust.value ?? windSpeed;
  const windDir = snapshot.windPeakDirectionDeg.value;
  const windCard = formatCardinalFr(windDir);
  const leeCard = windDir !== null ? formatCardinalFr((windDir + 180) % 360) : 'sous le vent';
  const lpn = snapshot.rainSnowLimit.value;
  const iso0 = snapshot.isotherm0.value;
  const visPeak = snapshot.visibilityPeak?.value ?? null;
  const diurnal = analyzeDiurnalThermalWindow(snapshot);

  const snowmakingKm = summary?.snowmakingKm ?? 0;
  const litCount = summary?.litCount ?? 0;
  const grooming = summary?.groomingBreakdown;
  const nordicDiff = summary?.nordicByDifficulty;
  const osmLifts = summary?.liftsByType || {};

  // Wind-loaded & scoured aspect comparison + BRA critical altitude & flagged aspects
  const northProf = snapshot.aspectSnowProfiles?.find((a) => a.dir === 'N');
  const southProf = snapshot.aspectSnowProfiles?.find((a) => a.dir === 'S');
  const leeLoadedAspects = (snapshot.aspectInsights || [])
    .filter((a) => a.windRelation === 'SOUS_LE_VENT')
    .map((a) => a.dir);
  const highestBand = [...(bra.bandRatings || [])]
    .filter((b) => typeof b.lowerBoundM === 'number')
    .sort((a, b) => (b.dangerLevel ?? 0) - (a.dangerLevel ?? 0))[0];
  const braCriticalAltM: number | null =
    highestBand?.lowerBoundM ??
    (bra.problems || []).find((p) => typeof p.elevationLowerM === 'number')?.elevationLowerM ??
    null;
  const braFlaggedAspects: string[] = Array.from(
    new Set((bra.problems || []).flatMap((p) => p.aspects || []))
  );

  // Lift type comfort breakdown (crucial for Alpine & Snowboard)
  const gondolaCount = (ops.liftsByType?.gondola?.total ?? 0) || ((osmLifts.gondola ?? 0) + (osmLifts.cable_car ?? 0) + (osmLifts.mixed_lift ?? 0));
  const chairCount = (ops.liftsByType?.chairlift?.total ?? 0) || (osmLifts.chair_lift ?? 0);
  const dragCount = (ops.liftsByType?.drag_lift?.total ?? 0) || ((osmLifts.drag_lift ?? 0) + (osmLifts.platter ?? 0) + (osmLifts['t-bar'] ?? 0));
  const totalMotorLifts = gondolaCount + chairCount + dragCount;
  const boardFriendlyPct = totalMotorLifts > 0 ? Math.round(((gondolaCount + chairCount) / totalMotorLifts) * 100) : null;

  return DISCIPLINE_META.map((meta): DisciplineAnalysis => {
    const osmStats = getOsmActivityTotals(snapshot, meta.osmKeys);

    // 1. SKI ALPIN
    if (meta.id === 'alpine') {
      const totalKmDisplay = ops.totalKm ?? osmStats.lengthKm;
      const openSlopesStr =
        ops.slopesOpen !== null && ops.slopesTotal !== null
          ? `${ops.slopesOpen}/${ops.slopesTotal} pistes (${slopesPct}%)`
          : `${osmStats.count} tracés OSM`;

      let statusTag = 'Conditions favorables';
      let tone: DisciplineAnalysis['tone'] = 'emerald';
      if (ops.status === 'closed') {
        statusTag = ops.seasonOpens ? `Fermé (ouv. ${ops.seasonOpens})` : 'Domaine fermé';
        tone = 'rose';
      } else if (slopesPct !== null && slopesPct < 35) {
        statusTag = `Ouverture partielle (${slopesPct}%)`;
        tone = 'amber';
      } else if (baseSnow !== null && baseSnow < 15) {
        statusTag = 'Bas juste · viser altitude';
        tone = 'amber';
      } else if (windGust >= 65) {
        statusTag = `Vent fort crêtes (${windGust} km/h)`;
        tone = 'amber';
      }

      const bestWindow =
        diurnal.thawingAfternoonBase && (lpn === null || lpn > resort.altitudeBase + 150)
          ? '09h00 – 12h30 (neige ferme puis printemps en bas)'
          : visPeak !== null && visPeak < 600
          ? 'Créneau bas/forêt conseillé (brouillard sommet)'
          : '09h00 – 16h30 (tenue homogène toute la journée)';

      const diffEasy = ops.slopesByDifficulty?.easy;
      const diffInt = ops.slopesByDifficulty?.intermediate;
      const diffHard = ops.slopesByDifficulty?.difficult;

      return {
        ...meta,
        statusTag,
        tone,
        mappedCount: ops.slopesTotal ?? osmStats.count,
        mappedKm: totalKmDisplay,
        mappedLabel: ops.openKm !== null && ops.totalKm !== null ? `${ops.openKm}/${ops.totalKm} km` : `${totalKmDisplay} km`,
        recommendedZone:
          lpn !== null && lpn > resort.altitudeBase + 200
            ? `Secteurs > ${Math.max(resort.altitudeMid, lpn)} m & versants Nord`
            : `${resort.altitudeBase}–${resort.altitudePeak} m`,
        bestWindow,
        keyMetricLabel: 'Ouverture & neige sommet',
        keyMetricValue: `${openSlopesStr} · ${peakSnow ?? 'N/D'} cm`,
        executiveSummary:
          ops.status === 'closed'
            ? `Domaine alpin actuellement fermé (${ops.slopesTotal ?? osmStats.count} pistes répertoriées). Neige estimée à ${baseSnow ?? 'N/D'} cm en station et ${peakSnow ?? 'N/D'} cm au sommet.`
            : `${openSlopesStr} avec ${baseSnow ?? 'N/D'} cm en bas et ${peakSnow ?? 'N/D'} cm en haut (${snapshot.snowPhysicsPeak?.title || 'neige froide d’altitude'}). ${diurnal.refreezeQuality}.`,
        pillars: {
          territoire: {
            title: 'Ouverture & diversité des pistes',
            headlineMetric:
              diffEasy && diffInt && diffHard
                ? `V/B ${diffEasy.open ?? '—'}/${diffEasy.total ?? '—'} · R ${diffInt.open ?? '—'}/${diffInt.total ?? '—'} · N ${diffHard.open ?? '—'}/${diffHard.total ?? '—'}`
                : `${osmStats.count} segments alpins (${osmStats.lengthKm} km OSM)`,
            detail: `${snowmakingKm > 0 ? `${snowmakingKm} km équipés en neige de culture OSM. ` : ''}${ops.linkedDomainName ? `Liaison possible : ${ops.linkedDomainName} (${ops.linkedDomainKm ?? '—'} km).` : `Dénivelé exploitable de ${Math.max(0, resort.altitudePeak - resort.altitudeBase)} m.`}`,
          },
          neigeQualite: {
            title: 'Qualité du manteau & damage',
            headlineMetric: `${baseSnow ?? '—'} cm bas · ${midSnow ?? '—'} cm cœur · ${peakSnow ?? '—'} cm haut`,
            detail: `Sommet : ${snapshot.snowPhysicsPeak?.title || 'neige froide'} (${tempPeak ?? 'N/D'} °C). Base : ${snapshot.snowPhysicsBase?.title || 'neige travaillée'} (${tempBase ?? 'N/D'} °C). LPN actuelle vers ${lpn ?? 'N/D'} m.`,
          },
          fenetreJournee: {
            title: 'Tenue thermique sur la journée',
            headlineMetric: `Iso 0°C : ${diurnal.isoMin ?? '—'} → ${diurnal.isoMax ?? '—'} m`,
            detail: `${diurnal.refreezeQuality}. ${diurnal.thawingAfternoonBase ? `Ramollissement l’après-midi sous ${diurnal.lpnMax ?? resort.altitudeMid} m ; privilégier les pistes hautes ou orientées Nord après 13h.` : 'Températures restant froides limitant la transformation l’après-midi.'}`,
          },
          securiteExploitation: {
            title: 'Remontées, vent & visibilité',
            headlineMetric:
              ops.liftsOpen !== null && ops.liftsTotal !== null
                ? `${ops.liftsOpen}/${ops.liftsTotal} remontées (${liftsPct}%) · Raf. ${windGust} km/h`
                : `Rafales ${windGust} km/h (${windCard})`,
            detail: `${windGust >= 60 ? 'Rafales fortes sur les crêtes pouvant ralentir ou fermer les appareils d’altitude.' : 'Vent modéré sur les appareils mécaniques.'} ${visPeak !== null && visPeak < 900 ? `Visibilité réduite (${visPeak} m) en haut : préférer les pistes boisées.` : 'Visibilité dégagée à correcte sur le haut.'}`,
          },
        },
      };
    }

    // 2. SKI DE FOND & NORDIQUE
    if (meta.id === 'nordic') {
      const nordicKmBest = Math.max(osmStats.lengthKm, ops.nordicKm ?? 0);
      const hasNordic = nordicKmBest > 0 || osmStats.count > 0;
      const classicKm = grooming?.classicKm ?? 0;
      const skatingKm = grooming?.skatingKm ?? 0;
      const bothKm = grooming?.bothKm ?? 0;

      let statusTag = hasNordic ? 'Boucles praticables' : 'Pas de domaine nordique tracé';
      let tone: DisciplineAnalysis['tone'] = hasNordic ? 'sky' : 'slate';
      if (hasNordic && baseSnow !== null && baseSnow < 15) {
        statusTag = 'Enneigement limite vallée';
        tone = 'amber';
      } else if (hasNordic && baseSnow !== null && baseSnow >= 35 && (tempBase ?? 0) <= 0) {
        statusTag = 'Excellente glisse froide';
        tone = 'emerald';
      }

      const glideAdvice =
        tempBase === null
          ? 'Données thermiques en attente'
          : tempBase <= -5
          ? `Neige froide (${tempBase}°C) : glisse lente ou sèche, fartage froid (-4/-10°C)`
          : tempBase <= -0.5
          ? `Glisse rapide optimale (${tempBase}°C) : structure fine à moyenne`
          : `Neige humide / transformée (+${tempBase}°C) : structure grossière recommandée`;

      const nGreen = nordicDiff?.green?.lengthKm ?? 0;
      const nBlue = nordicDiff?.blue?.lengthKm ?? 0;
      const nRed = nordicDiff?.red?.lengthKm ?? 0;
      const nBlack = nordicDiff?.black?.lengthKm ?? 0;

      return {
        ...meta,
        statusTag,
        tone,
        mappedCount: osmStats.count,
        mappedKm: nordicKmBest,
        mappedLabel: nordicKmBest > 0 ? `${nordicKmBest} km nordiques` : '0 km OSM',
        recommendedZone: `Plateaux & fond de vallée (${resort.altitudeBase}–${Math.min(resort.altitudePeak, resort.altitudeBase + 450)} m)`,
        bestWindow: tempBase !== null && tempBase > 0 ? '08h30 – 11h30 (avant ramollissement)' : '09h00 – 16h00 (neige froide stable)',
        keyMetricLabel: 'Glisse & techniques',
        keyMetricValue: hasNordic
          ? `${nordicKmBest} km · ${tempBase !== null ? `${tempBase}°C` : 'N/D'}`
          : 'Non recensé ici',
        executiveSummary: hasNordic
          ? `${nordicKmBest} km de pistes de fond identifiés (${osmStats.count} tronçons OSM${ops.nordicKm ? ` · ${ops.nordicKm} km annoncés` : ''}). ${glideAdvice}.`
          : `Aucune boucle nordique significative n’est cartographiée dans le secteur immédiat de ${resort.name}.`,
        pillars: {
          territoire: {
            title: 'Réseau, niveaux & styles de damage',
            headlineMetric:
              bothKm + skatingKm + classicKm > 0
                ? `Mixte ${bothKm} km · Skating ${skatingKm} km · Classique ${classicKm} km`
                : `Vert ${nGreen} km · Bleu ${nBlue} km · Rouge ${nRed} km · Noir ${nBlack} km`,
            detail: hasNordic
              ? `Réseau total de ${nordicKmBest} km (${osmStats.count} segments OpenStreetMap${ops.nordicKm ? `, source station : ${ops.nordicKm} km` : ''}).`
              : 'Pour le ski de fond pur, privilégier un plateau nordique dédié à proximité.',
          },
          neigeQualite: {
            title: 'Enneigement de plateau & glisse',
            headlineMetric: `${baseSnow ?? '—'} cm en bas · T° air ${tempBase ?? '—'} °C`,
            detail: `${glideAdvice}. ${snapshot.snowPhysicsBase?.title ? `État estimé en fond de vallée : ${snapshot.snowPhysicsBase.title}.` : ''}`,
          },
          fenetreJournee: {
            title: 'Évolution matin / après-midi',
            headlineMetric: `Regel bas : ${diurnal.coldMorningSlots.length > 0 ? diurnal.coldMorningSlots[0] : 'en altitude'}`,
            detail: diurnal.thawingAfternoonBase
              ? `L’après-midi, la hausse au-dessus de 0 °C sous ${diurnal.lpnMax ?? resort.altitudeMid} m ralentit le skating : privilégier le matin ou les boucles ombragées.`
              : 'Températures restant négatives ou fraîches : tracé rapide toute la journée sans collage.',
          },
          securiteExploitation: {
            title: 'Abri forestier & conditions météo',
            headlineMetric: `Ressenti bas : ${snapshot.windChillBase?.value ?? tempBase ?? '—'} °C`,
            detail: `${litCount > 0 ? `${litCount} tronçon(s) nocturne(s) éclairé(s) détecté(s). ` : ''}Les itinéraires de vallée restent généralement abrités du vent de crête (${windSpeed} km/h).`,
          },
        },
      };
    }

    // 3. FREERIDE & HORS-PISTE
    if (meta.id === 'freeride') {
      const danger = bra.available ? bra.dangerLevel : null;
      let statusTag = 'Consulter BERA local';
      let tone: DisciplineAnalysis['tone'] = 'slate';
      if (danger && danger >= 4) {
        statusTag = `Danger ${danger}/5 (${bra.dangerLabel})`;
        tone = 'rose';
      } else if (danger === 3) {
        statusTag = `Danger ${danger}/5 · Plaques à vent`;
        tone = 'amber';
      } else if (danger && danger <= 2) {
        statusTag = `Danger ${danger}/5 (${bra.dangerLabel})`;
        tone = 'emerald';
      }

      const aspectDiffStr =
        northProf && southProf
          ? `N ${northProf.peakCm} cm vs S ${southProf.peakCm} cm`
          : `Sommet ${peakSnow ?? '—'} cm`;

      return {
        ...meta,
        statusTag,
        tone,
        mappedCount: osmStats.count,
        mappedKm: osmStats.lengthKm,
        mappedLabel: osmStats.lengthKm > 0 ? `${osmStats.lengthKm} km hors-piste` : `${bra.dangerLabel || 'Hors domaine'}`,
        recommendedZone:
          danger && danger >= 3
            ? `Pentes < 30° en forêt sous ${braCriticalAltM ?? resort.altitudeMid} m`
            : `Combes ${leeCard !== 'sous le vent' ? `abritées (${windCard} au vent)` : 'd’altitude'} · ${resort.altitudeMid}–${resort.altitudePeak} m`,
        bestWindow:
          danger && danger >= 4
            ? 'Sorties engagées déconseillées aujourd’hui'
            : diurnal.snowSumTodayCm >= 10
            ? 'Vigilance pendant/après la chute (+transport vent)'
            : 'Matin / début d’après-midi avant humidification diurne',
        keyMetricLabel: 'Risque BERA & transport vent',
        keyMetricValue: `${bra.available ? bra.dangerLabel : 'Non publié'} · Raf. ${windGust} km/h`,
        executiveSummary: `${bra.available ? `Bulletin officiel : ${bra.dangerLabel}${braCriticalAltM ? ` au-dessus de ${braCriticalAltM} m` : ''}.` : 'Aucun bulletin avalanche officiel raccordé.'} Transport éolien ${windGust >= 35 ? `actif par vent de ${windCard} chargeant les versants ${leeCard}` : `modéré (${windSpeed} km/h)`}.`,
        pillars: {
          territoire: {
            title: 'Itinéraires freeride & secteurs non damés',
            headlineMetric:
              osmStats.count > 0
                ? `${osmStats.count} itinéraire(s) freeride (${osmStats.lengthKm} km)`
                : grooming?.backcountryKm
                ? `${grooming.backcountryKm} km non damés OSM`
                : 'Secteurs hors-piste libres (non balisés)',
            detail: `${ops.slopesByDifficulty?.other?.total ? `${ops.slopesByDifficulty.other.total} ski-routes / itinéraires officiels recensés (${ops.slopesByDifficulty.other.open ?? 0} ouverts). ` : ''}DVA, pelle et sonde strictement indispensables.`,
          },
          neigeQualite: {
            title: 'Contrastes Nord/Sud & fraîche',
            headlineMetric: `${aspectDiffStr} · +${snapshot.snowFresh24h.value ?? diurnal.snowSumTodayCm} cm/24h`,
            detail: `Sommet : ${snapshot.snowPhysicsPeak?.title || 'neige froide'} (${tempPeak ?? 'N/D'} °C). ${northProf && southProf ? `Versant Nord préservé à ${northProf.peakCm} cm contre ${southProf.peakCm} cm en face Sud.` : ''}`,
          },
          fenetreJournee: {
            title: 'Évolution stabilité & humidification',
            headlineMetric: `LPN ${diurnal.lpnMin ?? '—'}–${diurnal.lpnMax ?? '—'} m`,
            detail:
              diurnal.isoMax !== null && diurnal.isoMax > resort.altitudeMid
                ? `Montée de l’isotherme 0 °C jusqu’à ${diurnal.isoMax} m l’après-midi : risque d’humidification et de coulées de neige lourde dans les pentes raides ensoleillées.`
                : 'Manteau restant froid et sec en altitude sans déstabilisation diurne majeure.',
          },
          securiteExploitation: {
            title: 'Analyse avalanche & plaques à vent',
            headlineMetric: `${bra.available ? bra.dangerLabel : 'BERA N/D'}${bra.problems.length > 0 ? ` · ${bra.problems[0].problemType}` : ''}`,
            detail: `${windGust >= 35 ? `Vent ${windCard} à ${windGust} km/h formant des accumulations sur les orientations ${leeLoadedAspects.length > 0 ? leeLoadedAspects.join(', ') : leeCard}. ` : 'Transport éolien faible. '}${braFlaggedAspects.length > 0 ? `Expositions signalées : ${braFlaggedAspects.join(', ')}.` : ''}`,
          },
        },
      };
    }

    // 4. SNOWBOARD & SNOWPARK
    if (meta.id === 'snowboard') {
      const parkKm = osmStats.lengthKm;
      const hasPark = parkKm > 0 || ops.hasSnowpark === true;
      let statusTag = hasPark ? 'Snowpark & ride favorables' : 'Ride sur piste & bords de piste';
      let tone: DisciplineAnalysis['tone'] = windGust >= 60 ? 'amber' : hasPark ? 'emerald' : 'sky';
      if (ops.status === 'closed') {
        statusTag = 'Domaine fermé';
        tone = 'rose';
      } else if (windGust >= 65) {
        statusTag = `Vigilance télésièges (${windGust} km/h)`;
        tone = 'amber';
      }

      return {
        ...meta,
        statusTag,
        tone,
        mappedCount: osmStats.count,
        mappedKm: parkKm,
        mappedLabel: parkKm > 0 ? `${parkKm} km freestyle` : ops.hasSnowpark ? 'Snowpark présent' : 'Domaine alpin',
        recommendedZone: `${resort.altitudeMid}–${resort.altitudePeak} m · secteurs à télésièges`,
        bestWindow: '10h30 – 15h30 (réceptions plus souples l’après-midi)',
        keyMetricLabel: 'Confort télésièges / cabines',
        keyMetricValue: boardFriendlyPct !== null ? `${boardFriendlyPct}% sans téléski · ${dragCount} TK` : `${osmLifts.chair_lift ?? 0} TSD/TS`,
        executiveSummary: `${hasPark ? `Snowpark & modules freestyle présents (${parkKm > 0 ? `${parkKm} km OSM` : 'signalé station'}). ` : ''}${boardFriendlyPct !== null ? `${boardFriendlyPct}% du parc mécanique en télésièges/télécabines (peu de déchaussage sur téléskis).` : 'Conditions adaptées au ride all-mountain.'}`,
        pillars: {
          territoire: {
            title: 'Snowpark & ergonomie des remontées',
            headlineMetric:
              boardFriendlyPct !== null
                ? `${gondolaCount + chairCount} télésièges/cabines · ${dragCount} téléskis`
                : `${osmStats.count} lignes snowpark OSM`,
            detail: `${hasPark ? `${osmStats.count > 0 ? `${osmStats.count} tracés freestyle (${parkKm} km). ` : 'Espace snowpark référencé sur la station. '}` : 'Pas de tracé snowpark dédié détecté sur OSM : ride sur pistes bleues/rouges et bords de piste. '}${dragCount > chairCount ? 'Attention : forte proportion de téléskis/tire-fesses.' : 'Confort de montée élevé sans téléski obligatoire.'}`,
          },
          neigeQualite: {
            title: 'Qualité des réceptions & carre',
            headlineMetric: `${snapshot.snowPhysicsPeak?.title || 'Neige compacte'} · ${peakSnow ?? '—'} cm haut`,
            detail: `Accroche en altitude (${tempPeak ?? 'N/D'} °C) ${tempMid !== null && tempMid <= -1 ? 'franche sans verglas majeur.' : 'à surveiller tôt le matin sur faces Nord verglacées.'}`,
          },
          fenetreJournee: {
            title: 'Souplesse des modules sur la journée',
            headlineMetric: `T° mi-station : ${tempMid ?? '—'} °C`,
            detail:
              diurnal.isoMax !== null && diurnal.isoMax >= resort.altitudeMid
                ? 'Réceptions durcies le matin puis progressivement plus tolérantes entre 11h et 15h30.'
                : 'Neige froide et constante : idéal pour la prise de vitesse, prévoir une couche adaptée sur les réceptions.',
          },
          securiteExploitation: {
            title: 'Exposition au vent & sections plates',
            headlineMetric: `Vent : ${windSpeed} km/h · Rafales ${windGust} km/h`,
            detail:
              windGust >= 55
                ? `Rafales ${windCard} à ${windGust} km/h pouvant freiner les liaisons plates et ralentir les télésièges débrayables d’altitude.`
                : 'Vent faible à modéré favorisant la fluidité sur les liaisons et les sauts.',
          },
        },
      };
    }

    // 5. SKI DE RANDONNÉE (SKITOUR)
    if (meta.id === 'skitour') {
      const vertDrop = Math.max(0, resort.altitudePeak - resort.altitudeBase);
      const danger = bra.available ? bra.dangerLevel : null;
      let statusTag = danger && danger >= 4 ? `Danger ${danger}/5 · Déconseillé` : danger === 3 ? 'Vigilance itinéraires <30°' : 'Fenêtre matinale propice';
      let tone: DisciplineAnalysis['tone'] = danger && danger >= 4 ? 'rose' : danger === 3 ? 'amber' : 'emerald';

      const tourWindow =
        diurnal.isoMax !== null && diurnal.isoMax > resort.altitudePeak
          ? 'Départ tôt (07h30–11h00) · descente avant fonte'
          : '08h30 – 14h30 (manteau froid en altitude)';

      return {
        ...meta,
        statusTag,
        tone,
        mappedCount: osmStats.count,
        mappedKm: osmStats.lengthKm,
        mappedLabel: osmStats.lengthKm > 0 ? `${osmStats.lengthKm} km rando OSM` : `D+ ${vertDrop} m`,
        recommendedZone: `${resort.altitudeBase}–${resort.altitudePeak} m · D+ max ${vertDrop} m`,
        bestWindow: tourWindow,
        keyMetricLabel: 'Regel & fenêtre horaire',
        keyMetricValue: `Iso ${iso0 ?? '—'} m · ${danger ? `BERA ${danger}/5` : 'hors BERA'}`,
        executiveSummary: `${osmStats.count > 0 ? `${osmStats.count} itinéraire(s) de randonnée tracé(s) (${osmStats.lengthKm} km) sur ${vertDrop} m de dénivelé. ` : `Dénivelé potentiel de ${vertDrop} m jusqu’à ${resort.altitudePeak} m. `}${diurnal.refreezeQuality}.`,
        pillars: {
          territoire: {
            title: 'Itinéraires & dénivelé skiable',
            headlineMetric: osmStats.count > 0 ? `${osmStats.count} tracés (${osmStats.lengthKm} km) · D+ ${vertDrop} m` : `Dénivelé ${vertDrop} m (${resort.altitudeBase}→${resort.altitudePeak} m)`,
            detail: osmStats.count > 0
              ? 'Traces de montée / itinéraires ski de randonnée identifiés sur la carte 3D (violet pointillé).'
              : 'Aucune trace rando balisée spécifique sur OSM : progression hors domaine sous responsabilité du pratiquant.',
          },
          neigeQualite: {
            title: 'Portance, croûte & peau de phoque',
            headlineMetric: `${baseSnow ?? '—'} cm départ → ${peakSnow ?? '—'} cm sommet`,
            detail: `${tempBase !== null && tempBase > 1 ? 'Couteaux conseillés si regel dur le matin puis neige collante sous ' + (lpn ?? resort.altitudeMid) + ' m au retour.' : 'Neige froide favorisant la tenue des peaux ; couteaux recommandés sur croupes soufflées.'}`,
          },
          fenetreJournee: {
            title: 'Timing isotherme 0 °C & transformation',
            headlineMetric: `Iso 0°C : ${diurnal.isoMin ?? '—'} → ${diurnal.isoMax ?? '—'} m`,
            detail: `${diurnal.refreezeQuality}. ${diurnal.thawingAfternoonBase ? 'Neige transformant en faces Est/Sud dès la fin de matinée : viser un sommet tôt.' : 'Fenêtre large grâce à un isotherme restant contenu.'}`,
          },
          securiteExploitation: {
            title: 'BRA, vent sur cols & autonomie',
            headlineMetric: `${bra.available ? bra.dangerLabel : 'BERA N/D'} · Rafales ${windGust} km/h`,
            detail: `${braCriticalAltM ? `Niveau critique signalé dès ${braCriticalAltM} m. ` : ''}Vent ${windCard} à ${windGust} km/h sur les cols/crêtes · DVA, pelle, sonde et couverture thermique indispensables.`,
          },
        },
      };
    }

    // 6. RAQUETTES, PIÉTONS & LUGE
    const windChillBase = snapshot.windChillBase?.value ?? tempBase;
    const sunH = snapshot.sunEvents?.sunshineHoursToday;
    let statusTag = baseSnow !== null && baseSnow >= 15 ? 'Praticable dès la station' : 'Préférer télécabines / altitude';
    let tone: DisciplineAnalysis['tone'] = baseSnow !== null && baseSnow < 10 ? 'amber' : 'emerald';

    return {
      ...meta,
      statusTag,
      tone,
      mappedCount: osmStats.count,
      mappedKm: osmStats.lengthKm,
      mappedLabel: osmStats.lengthKm > 0 ? `${osmStats.lengthKm} km sentiers/luge` : 'Front de neige',
      recommendedZone: baseSnow !== null && baseSnow < 15 ? `Secteur mi-altitude (${resort.altitudeMid} m)` : `Départ village (${resort.altitudeBase} m)`,
      bestWindow: '11h00 – 15h30 (créneau doux & lumineux)',
      keyMetricLabel: 'Ressenti & ensoleillement',
      keyMetricValue: `${windChillBase !== null ? `${windChillBase}°C` : 'N/D'} · ${sunH !== null && sunH !== undefined ? `${sunH} h soleil` : 'N/D'}`,
      executiveSummary: `${osmStats.count > 0 ? `${osmStats.count} sentiers raquettes / luge cartographiés (${osmStats.lengthKm} km). ` : 'Accès balades et espace luge au front de neige. '}Ressenti au village : ${windChillBase ?? 'N/D'} °C avec ${baseSnow ?? 'N/D'} cm au sol.`,
      pillars: {
        territoire: {
          title: 'Sentiers raquettes, piétons & luge',
          headlineMetric: osmStats.count > 0 ? `${osmStats.count} sentiers (${osmStats.lengthKm} km OSM)` : 'Secteur front de neige',
          detail: `${litCount > 0 ? `${litCount} piste(s) éclairée(s) repérée(s) pour les soirées luge. ` : ''}Les parcours s’étendent en marge du domaine alpin et sur les plateaux boisés.`,
        },
        neigeQualite: {
          title: 'Portance au sol & enneigement bas',
          headlineMetric: `${baseSnow ?? '—'} cm station · ${midSnow ?? '—'} cm mi-hauteur`,
          detail: baseSnow !== null && baseSnow < 15
            ? 'Couche mince en vallée : les raquettes restent surtout utiles au-dessus de ' + resort.altitudeMid + ' m (accès possible par télécabine piéton).'
            : 'Sous-couche suffisante dès la station pour la luge et les boucles raquettes en forêt.',
        },
        fenetreJournee: {
          title: 'Confort thermique & ensoleillement',
          headlineMetric: `Ressenti ${windChillBase ?? '—'} °C · Soleil ${sunH ?? '—'} h`,
          detail: `Créneau 11h–15h30 optimal pour les familles et enfants. ${diurnal.lpnMin !== null && diurnal.lpnMin <= resort.altitudeBase + 100 ? 'Précipitations neigeuses possibles jusqu’en bas de station.' : 'Prévoir coupe-vent imperméable en cas d’averse sous ' + (diurnal.lpnMin ?? resort.altitudeMid) + ' m.'}`,
        },
        securiteExploitation: {
          title: 'Visibilité, verglas & piétons',
          headlineMetric: visPeak !== null && visPeak < 800 ? `Brouillard altitude (${visPeak} m)` : 'Bonne visibilité',
          detail: 'Rester strictement sur les sentiers balisés raquettes / piétons sans empiéter sur les pistes de ski alpin ni les traces de ski de fond.',
        },
      },
    };
  });
}
