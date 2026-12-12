import assert from 'node:assert/strict';
import { CURATED_SKI_RESORTS, searchCuratedResorts, findNearestCuratedResorts } from '../src/data/curatedSkiResorts';
import {
  assertSnapshotConsistency,
  buildInitialSnapshot,
  interpolateProfileAtAltitude,
} from '../src/services/mountainStore';
import {
  calculateSnowRainLimit,
  calculateWetBulbZero,
} from '../src/utils/isothermCalculations';

// 1. Curated registry check: "Valloires" (Hauts-de-France lowland town) MUST NOT return fake resort
const valloiresPlainHits = searchCuratedResorts('Valloires');
assert.equal(valloiresPlainHits.length, 0, 'Valloires ne doit pas matcher ou créer une fausse station en plaine');

// 2. Real "Valloire" (Savoie FR-14) MUST match with accurate alpine altitudes & BERA ID
const valloireHits = searchCuratedResorts('Valloire');
assert.ok(valloireHits.some((r) => r.id === 'valloire' && r.altitudePeak === 2600 && r.massifBeraId === 'FR-14'));

// 3. Nearest curated resort from Hauts-de-France (Valloires 50.31°N, 1.88°E) falls back cleanly to actual mountain ranges
const nearestFromHdf = findNearestCuratedResorts(50.31, 1.88, 3);
assert.equal(nearestFromHdf.length, 3);
assert.ok(nearestFromHdf.every((n) => n.resort.altitudePeak >= 1100));

// 4. Initial snapshot invariant: NEVER shows fake numeric snow depth or calculated BERA
for (const resort of CURATED_SKI_RESORTS.slice(0, 10)) {
  const snap = buildInitialSnapshot(resort);
  assert.equal(snap.isotherm0.nature, 'N/D');
  assert.equal(snap.rainSnowLimit.nature, 'N/D');
  assert.equal(snap.snowStationPeak.nature, 'N/D');
  assert.equal(snap.avalancheBulletin.available, false);
  assert.equal(snap.avalancheBulletin.dangerLevel, null);
  assert.deepEqual(assertSnapshotConsistency(snap), []);
}

// 5. Test A.1 : Une seule valeur partagée pour LPN <= Tw=0 <= Iso 0°C, jamais plafonnée à 2350m sur Valloire (2600m)
const iso0 = 1814;
const tw0 = calculateWetBulbZero(iso0, -5.2, 85, 2600);
const lpn = calculateSnowRainLimit(iso0, tw0, 0.2, -5.2, 2600, true);
assert.ok(tw0 <= iso0, `Tw=0 (${tw0}m) doit être <= Iso 0°C (${iso0}m)`);
assert.ok(lpn <= tw0, `LPN (${lpn}m) doit être <= Tw=0 (${tw0}m), jamais 2350m`);
assert.notEqual(lpn, 2350, 'La LPN de Valloire ne doit pas être figée à 2600 - 250 = 2350m');

// 6. Test A.1 : La LPN varie dans le temps selon les créneaux horaires
const hourlySlots = [
  { iso: 1814, tPeak: -5.2, rh: 85, p: 0.0 },
  { iso: 2050, tPeak: -3.5, rh: 78, p: 0.0 },
  { iso: 2220, tPeak: -2.1, rh: 92, p: 2.5 },
  { iso: 1650, tPeak: -6.4, rh: 90, p: 4.0 },
];
const lpnSeries = hourlySlots.map((s) => {
  const tw = calculateWetBulbZero(s.iso, s.tPeak, s.rh, 2600);
  const val = calculateSnowRainLimit(s.iso, tw, s.p, s.tPeak, 2600, true);
  assert.ok(val <= tw && tw <= s.iso, `Cohérence créneau violée: lpn=${val}, tw=${tw}, iso=${s.iso}`);
  return val;
});
const distinctLpns = new Set(lpnSeries);
assert.ok(distinctLpns.size >= 3, `La LPN doit varier avec les données horaires (reçu: ${lpnSeries.join(', ')})`);

// 7. Non-linear vertical interpolation preserves real cold-pool inversion
const sampleProfile = [
  {
    altitudeM: 1080,
    stageLabel: 'Fond de vallée',
    source: 'Open-Meteo',
    nature: 'MODÈLE_NWP' as const,
    tempC: -4.2,
    wetBulbC: -4.6,
    dewPointC: -5.4,
    humidityPct: 88,
    windSpeedKmh: 6,
    windGustKmh: 10,
    windDirectionDeg: 180,
    localLapseRateCPer100m: null,
    isInversionLayer: false,
    precipPhaseLabel: 'Sec',
    snowDepthModelCm: 15,
    officialNorthSnowCm: null,
    officialSouthSnowCm: null,
  },
  {
    altitudeM: 1430,
    stageLabel: 'Bas de station',
    source: 'Open-Meteo',
    nature: 'MODÈLE_NWP' as const,
    tempC: 1.5,
    wetBulbC: -0.2,
    dewPointC: -3.0,
    humidityPct: 68,
    windSpeedKmh: 12,
    windGustKmh: 20,
    windDirectionDeg: 190,
    localLapseRateCPer100m: 1.63,
    isInversionLayer: true,
    precipPhaseLabel: 'Sec',
    snowDepthModelCm: 28,
    officialNorthSnowCm: null,
    officialSouthSnowCm: null,
  },
];

const midInversion = interpolateProfileAtAltitude(sampleProfile, 1255);
assert.ok(midInversion.tempC !== null && midInversion.tempC > -2.0 && midInversion.tempC < 0.0);

import { computeSlopeSolarHours, computeWindChillC, computeWindRelation } from '../src/utils/mountainSolarWind';
const winterNorth = computeSlopeSolarHours(45.165, 6.428, new Date('2026-12-15T12:00:00Z'), 0, 30, null);
const winterSouth = computeSlopeSolarHours(45.165, 6.428, new Date('2026-12-15T12:00:00Z'), 180, 30, null);
assert.ok(winterSouth.directSunHours > winterNorth.directSunHours + 3, 'Adret S doit recevoir nettement plus de soleil que Ubac N en décembre');

const leewardSE = computeWindRelation(135, 315, 35, 55);
assert.equal(leewardSE.relation, 'SOUS_LE_VENT');
const windwardNW = computeWindRelation(315, 315, 35, 55);
assert.equal(windwardNW.relation, 'AU_VENT');

const wc = computeWindChillC(-8, 40);
assert.ok(wc !== null && wc < -14, `Wind chill attendu < -14°C, reçu ${wc}`);

console.log('ALL MOUNTAIN STORE, LPN VARIATION, SOLAR/WIND & REGISTRY INVARIANTS PASSED:', lpnSeries);
