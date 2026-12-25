import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Layers,
  Mountain,
  RotateCcw,
  Satellite,
  Snowflake,
  MapPin,
  AlertTriangle,
  Wind,
  Sun,
  CloudRain,
  Clock,
  Sparkles,
  Route,
  CableCar,
  Crosshair,
  ArrowDownRight,
  Compass,
  Maximize2,
  X,
} from 'lucide-react';
import { MountainTelemetrySnapshot } from '../types/mountain';
import { interpolateProfileAtAltitude } from '../services/mountainStore';
import { computeWetBulbTempC } from '../utils/isothermCalculations';
import {
  azimuthToAspectDir,
  computeGroundHoldingForAltitude,
  computeSlopeSolarHours,
  computeWindChillC,
  computeWindRelation,
  formatCardinalFr,
} from '../utils/mountainSolarWind';
import { resolveOsmTrailStatus } from '../utils/trailStatusMatcher';
import {
  buildConsolidatedTrailAnalysis,
  ConsolidatedTrailAnalysis,
  distanceToFeatureMeters,
  extractFeatureCoordRings,
} from '../utils/pisteInspector';
import {
  fetchResortLiftWaits,
  formatLiftStatusDetailFr,
  formatLiftWaitAgeFr,
  LiftWaitAggregate,
  LiftWaitCrowdState,
  resolveLiftWaitForDisplay,
  submitLiftWaitReport,
} from '../services/liftWaitService';
import {
  LiftDirectoryRow,
  LiftWaitQuickReporter,
  MountainLiftWaitBoard,
} from './MountainLiftWaitBoard';

if (typeof window !== 'undefined' && typeof maplibregl.setWorkerUrl === 'function') {
  maplibregl.setWorkerUrl(new URL(maplibreWorkerUrl, window.location.href).href);
}

type BaseLayerMode = 'topo' | 'satellite';
type ZoneOverlayMode =
  | 'snow_depth_aspect'
  | 'lpn_zones'
  | 'wind_zones'
  | 'solar_zones'
  | 'gibs_modis'
  | 'none';

type PisteActivityFilter = 'all' | 'downhill' | 'nordic' | 'skitour_freeride' | 'other';
type PisteStatusFilter = 'all' | 'open' | 'closed';

export interface FocusedTrailRequest {
  name: string;
  kind: 'piste' | 'lift';
  nonce: number;
}

interface MountainTerrain3DProps {
  snapshot: MountainTelemetrySnapshot;
  isLightMode?: boolean;
  onProbeAltitude?: (altitudeM: number) => void;
  focusedTrailRequest?: FocusedTrailRequest | null;
}

interface ProbePoint {
  lng: number;
  lat: number;
  elevationM: number;
  slopeDeg: number | null;
  aspectDeg: number | null;
  aspectDir: string | null;
  sunHours: number | null;
  windRelationLabel: string;
  tempC: number | null;
  wetBulbC: number | null;
  windChillC: number | null;
  snowDepthCm: number | null;
  snowDepthSource: string;
  precipStatusLabel: string;
  precipTone: 'snow' | 'mixed' | 'rain' | 'dry';
  groundHolding: string;
  zoneLabel: string;
  trailAnalysis?: ConsolidatedTrailAnalysis | null;
}

// 10 m altitude lookup tables from 0 m to 5000 m (501 entries)
const ALT_MAX_M = 5000;
const ALT_STEP_M = 10;
const ALT_COUNT = ALT_MAX_M / ALT_STEP_M + 1;

const terrainZoneState = {
  mode: 'snow_depth_aspect' as ZoneOverlayMode,
  lpnM: 1700,
  ltnM: 1860,
  iso0M: 2000,
  windFromDeg: 315,
  windSpeedKmh: 20,
  lat: 45.165,
  lon: 6.428,
  isPrecipitating: false,
  activePrecipMm: 0,
  activeSnowfallCm: 0,
  hasOfficialNorthSouth: false,
  hasAspectSynthesis: false,
  aspectSourceKind: 'MODEL_ONLY' as 'BRA_OFFICIEL' | 'SYNTHESE_PHYSIQUE' | 'MODEL_ONLY',
  tempBy10m: new Float32Array(ALT_COUNT),
  twBy10m: new Float32Array(ALT_COUNT),
  modelSnowBy10m: new Float32Array(ALT_COUNT),
  northSnowBy10m: new Float32Array(ALT_COUNT),
  southSnowBy10m: new Float32Array(ALT_COUNT),
  aspectSnowBy10m: Array.from({ length: 8 }, () => new Float32Array(ALT_COUNT)),
  solarLookupDateKey: '',
  // 72 aspect buckets (every 5°) x 2 slope classes (gentle <18°, steep >=18°)
  solarHoursByBucket: new Float32Array(72 * 2),
};

function sampleTable10m(table: Float32Array, altM: number): number {
  const clamped = Math.max(0, Math.min(ALT_MAX_M, altM));
  const fIdx = clamped / ALT_STEP_M;
  const lo = Math.floor(fIdx);
  const hi = Math.min(ALT_COUNT - 1, lo + 1);
  const frac = fIdx - lo;
  return table[lo] + (table[hi] - table[lo]) * frac;
}

function interpolateBandSeries(
  points: Array<{ alt: number; val: number }>,
  z: number,
  fallbackScale?: (refAlt: number, refVal: number, targetAlt: number) => number
): number {
  if (points.length === 0) return 0;
  if (z <= points[0].alt) {
    if (fallbackScale) return Math.max(0, fallbackScale(points[0].alt, points[0].val, z));
    return points[0].val;
  }
  const last = points[points.length - 1];
  if (z >= last.alt) {
    if (fallbackScale) return Math.max(0, fallbackScale(last.alt, last.val, z));
    return last.val;
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (z >= a.alt && z <= b.alt) {
      const span = b.alt - a.alt;
      const t = span > 0 ? (z - a.alt) / span : 0;
      return a.val + t * (b.val - a.val);
    }
  }
  return last.val;
}

function computeLocalPixelSnowDepth(
  altM: number,
  aspectDeg: number | null,
  slopeDeg: number | null
): { depthCm: number; hasNorthSouth: boolean; sourceKind: 'BRA_OFFICIEL' | 'SYNTHESE_PHYSIQUE' | 'MODEL_ONLY' } {
  const modelCm = Math.max(0, sampleTable10m(terrainZoneState.modelSnowBy10m, altM));

  // 1. Priorité au profil officiel Nord/Sud du BRA s'il est publié sur le massif
  if (terrainZoneState.hasOfficialNorthSouth) {
    const nRaw = sampleTable10m(terrainZoneState.northSnowBy10m, altM);
    const sRaw = sampleTable10m(terrainZoneState.southSnowBy10m, altM);
    if (nRaw >= 0 || sRaw >= 0) {
      const nCm = nRaw >= 0 ? nRaw : sRaw;
      const sCm = sRaw >= 0 ? sRaw : nRaw;
      if (aspectDeg === null || slopeDeg === null || slopeDeg < 3) {
        return { depthCm: Math.round((nCm + sCm) * 0.5), hasNorthSouth: true, sourceKind: 'BRA_OFFICIEL' };
      }
      const slopeWeight = Math.min(1, slopeDeg / 26);
      const cosN = Math.cos((aspectDeg * Math.PI) / 180); // +1 North, -1 South
      const northShare = 0.5 + 0.5 * cosN * slopeWeight;
      return {
        depthCm: Math.max(0, Math.round(sCm + (nCm - sCm) * northShare)),
        hasNorthSouth: true,
        sourceKind: 'BRA_OFFICIEL',
      };
    }
  }

  // 2. Sinon : synthèse multi-modèles + bilan solaire/vent 60j sur les 8 orientations (N..NO)
  if (terrainZoneState.hasAspectSynthesis) {
    let flatSum = 0;
    for (let k = 0; k < 8; k++) {
      flatSum += sampleTable10m(terrainZoneState.aspectSnowBy10m[k], altM);
    }
    const flatAvg = flatSum / 8;

    if (aspectDeg === null || slopeDeg === null || slopeDeg < 3) {
      return { depthCm: Math.max(0, Math.round(flatAvg)), hasNorthSouth: false, sourceKind: 'SYNTHESE_PHYSIQUE' };
    }

    const normAz = ((aspectDeg % 360) + 360) % 360;
    const fBucket = normAz / 45;
    const lo = Math.floor(fBucket) % 8;
    const hi = (lo + 1) % 8;
    const t = fBucket - Math.floor(fBucket);

    const dLo = sampleTable10m(terrainZoneState.aspectSnowBy10m[lo], altM);
    const dHi = sampleTable10m(terrainZoneState.aspectSnowBy10m[hi], altM);
    const orientedCm = dLo + (dHi - dLo) * t;
    const slopeWeight = Math.min(1, slopeDeg / 24);
    const blended = flatAvg + (orientedCm - flatAvg) * slopeWeight;

    return {
      depthCm: Math.max(0, Math.round(blended)),
      hasNorthSouth: false,
      sourceKind: 'SYNTHESE_PHYSIQUE',
    };
  }

  return { depthCm: Math.round(modelCm), hasNorthSouth: false, sourceKind: 'MODEL_ONLY' };
}

function rebuildElevationLookupTables(
  snapshot: MountainTelemetrySnapshot,
  activeSlotIdx: number
) {
  const slots = snapshot.timeline24h || [];
  const selectedSlot = activeSlotIdx >= 0 && activeSlotIdx < slots.length ? slots[activeSlotIdx] : null;

  // Temperature offset from selected 24h slot (0 when live/current)
  let tempDeltaC = 0;
  if (
    selectedSlot &&
    selectedSlot.tempPeakC !== null &&
    snapshot.tempPeak.value !== null
  ) {
    tempDeltaC = selectedSlot.tempPeakC - snapshot.tempPeak.value;
  }

  // Active precipitation status (either current elevation profiles or selected slot)
  let activePrecipMm = 0;
  let activeSnowfallCm = 0;
  if (selectedSlot) {
    activePrecipMm = selectedSlot.precipMm ?? 0;
    activeSnowfallCm = selectedSlot.snowfallCm ?? 0;
  } else {
    const profPrecipMax = snapshot.verticalProfile.reduce(
      (acc, p) => Math.max(acc, p.precipitationMmH ?? 0),
      0
    );
    const profSnowMax = snapshot.verticalProfile.reduce(
      (acc, p) => Math.max(acc, p.snowfallCmH ?? 0),
      0
    );
    const curSlot = slots[0];
    activePrecipMm = Math.max(profPrecipMax, curSlot?.precipMm ?? 0);
    activeSnowfallCm = Math.max(profSnowMax, curSlot?.snowfallCm ?? 0);
  }

  terrainZoneState.activePrecipMm = Number(activePrecipMm.toFixed(1));
  terrainZoneState.activeSnowfallCm = Number(activeSnowfallCm.toFixed(1));
  terrainZoneState.isPrecipitating = activePrecipMm >= 0.08 || activeSnowfallCm >= 0.05;

  // Helper de fonte réaliste sous le point d'ancrage bas (selon température/LPN/épaisseur, sans neige bleue dans les vallées chaudes)
  const cal = snapshot.calibratedSnow;
  const activeLpn = selectedSlot?.lpnM ?? snapshot.rainSnowLimit.value ?? snapshot.resort.altitudeMid;
  const computeRealisticFadeBelow = (refAlt: number, refVal: number, targetZ: number, aspectCosN: number): number => {
    if (refVal <= 1) return 0;
    const dz = refAlt - targetZ;
    if (dz <= 0) return refVal;
    const snowlineRef = cal?.snowlineEstM;
    if (snowlineRef !== null && snowlineRef !== undefined && snowlineRef < refAlt - 40) {
      // Décalage naturel ubac (plus bas) vs adret (plus haut)
      const aspectShiftM = aspectCosN * Math.min(180, (refAlt - snowlineRef) * 0.25);
      const effectiveSnowline = snowlineRef - aspectShiftM;
      const span = Math.max(80, refAlt - effectiveSnowline);
      if (targetZ <= effectiveSnowline) return 0;
      const frac = (targetZ - effectiveSnowline) / span;
      return Math.max(0, refVal * Math.pow(frac, 1.15));
    }
    const baseTAtRef = sampleTable10m(terrainZoneState.tempBy10m, refAlt);
    const coldBonus = baseTAtRef <= -2 ? 120 : baseTAtRef >= 2 ? -130 : 0;
    const lpnBonus = Math.max(-100, Math.min(160, (refAlt - activeLpn) * 0.35));
    const aspectBonus = aspectCosN * 95;
    const fadeSpan = Math.max(150, Math.min(580, 290 + coldBonus + lpnBonus + aspectBonus));
    if (dz >= fadeSpan) return 0;
    const frac = 1 - dz / fadeSpan;
    return Math.max(0, refVal * Math.pow(frac, 1.1));
  };

  // Gain d'altitude au-dessus du sommet ancré (limité et nul par douceur)
  const computeRealisticGainAbove = (refAlt: number, refVal: number, targetZ: number, aspectCosN: number): number => {
    const dz = targetZ - refAlt;
    if (dz <= 0) return refVal;
    const tAtTarget = sampleTable10m(terrainZoneState.tempBy10m, targetZ);
    const slopeGain = tAtTarget <= -1 ? 0.038 : tAtTarget <= 1 ? 0.02 : 0.006;
    const rawGain = dz * slopeGain * (1 + aspectCosN * 0.22);
    return Math.max(0, refVal + Math.min(48, rawGain));
  };

  // Build calibrated vertical anchor points from snapshot.calibratedSnow + real verticalProfile snow
  const altBase = snapshot.resort.altitudeBase;
  const altMid = snapshot.resort.altitudeMid;
  const altPeak = snapshot.resort.altitudePeak;
  const modelSnowPtsRaw = snapshot.verticalProfile
    .filter((p) => p.snowDepthModelCm !== null && p.snowDepthModelCm !== undefined)
    .map((p) => ({ alt: p.altitudeM, val: Math.max(0, p.snowDepthModelCm as number) }))
    .sort((a, b) => a.alt - b.alt);

  const calibratedAnchorPts = cal
    ? [
        { alt: altBase, val: Math.max(0, cal.baseCm) },
        { alt: altMid, val: Math.max(0, cal.midCm) },
        { alt: altPeak, val: Math.max(0, cal.peakCm) },
      ].sort((a, b) => a.alt - b.alt)
    : [];

  // Ajouter les nivôses réels intermédiaires à leur altitude exacte s'ils ne doublonnent pas bas/milieu/haut
  if (cal && Array.isArray(snapshot.stationSnowGauges)) {
    for (const g of snapshot.stationSnowGauges) {
      if (g.elevationM === null || g.depthCm === null) continue;
      if (calibratedAnchorPts.some((pt) => Math.abs(pt.alt - g.elevationM!) < 90)) continue;
      calibratedAnchorPts.push({ alt: Math.round(g.elevationM), val: Math.max(0, g.depthCm) });
    }
    calibratedAnchorPts.sort((a, b) => a.alt - b.alt);
  }

  const effectiveBaseModelPts =
    calibratedAnchorPts.length >= 2 ? calibratedAnchorPts : modelSnowPtsRaw;

  // Official Météo-France BRA North/South snow thickness series
  const braNs = (snapshot.avalancheBulletin.northSouthSnowByAltitude || [])
    .slice()
    .sort((a, b) => a.altitudeM - b.altitudeM);
  const northPts = braNs
    .filter((b) => b.northCm !== null)
    .map((b) => ({ alt: b.altitudeM, val: b.northCm as number }));
  const southPts = braNs
    .filter((b) => b.southCm !== null)
    .map((b) => ({ alt: b.altitudeM, val: b.southCm as number }));

  const hasNS = northPts.length > 0 || southPts.length > 0;
  terrainZoneState.hasOfficialNorthSouth = hasNS;

  const hasLocalMeasureAnchor = Boolean(
    cal && (cal.baseNature === 'MESURE' || cal.midNature === 'MESURE' || cal.peakNature === 'MESURE')
  );

  for (let idx = 0; idx < ALT_COUNT; idx++) {
    const z = idx * ALT_STEP_M;
    const interp = interpolateProfileAtAltitude(snapshot.verticalProfile, z);
    const baseT = interp.tempC ?? (snapshot.tempPeak.value !== null ? snapshot.tempPeak.value + (snapshot.resort.altitudePeak - z) * 0.0065 : 0);
    const tShifted = baseT + tempDeltaC;
    const rh = interp.humidityPct ?? (terrainZoneState.isPrecipitating ? 88 : 70);
    const twShifted = computeWetBulbTempC(tShifted, rh);

    terrainZoneState.tempBy10m[idx] = tShifted;
    terrainZoneState.twBy10m[idx] = twShifted;
  }

  // Remplir les tables de neige (après calcul des températures pour le fade réaliste sous la limite de neige)
  for (let idx = 0; idx < ALT_COUNT; idx++) {
    const z = idx * ALT_STEP_M;
    const mSnow = interpolateBandSeries(effectiveBaseModelPts, z, (refAlt, refVal, targetZ) =>
      targetZ < refAlt
        ? computeRealisticFadeBelow(refAlt, refVal, targetZ, 0)
        : computeRealisticGainAbove(refAlt, refVal, targetZ, 0)
    );
    terrainZoneState.modelSnowBy10m[idx] = mSnow;

    if (hasNS) {
      const rawNorth =
        northPts.length > 0
          ? interpolateBandSeries(northPts, z, (refAlt, refVal, targetZ) =>
              targetZ < refAlt
                ? computeRealisticFadeBelow(refAlt, refVal, targetZ, 1)
                : computeRealisticGainAbove(refAlt, refVal, targetZ, 1)
            )
          : -1;
      const rawSouth =
        southPts.length > 0
          ? interpolateBandSeries(southPts, z, (refAlt, refVal, targetZ) =>
              targetZ < refAlt
                ? computeRealisticFadeBelow(refAlt, refVal, targetZ, -1)
                : computeRealisticGainAbove(refAlt, refVal, targetZ, -1)
            )
          : -1;

      if (hasLocalMeasureAnchor && rawNorth >= 0 && rawSouth >= 0) {
        // Préserver le contraste officiel N/S du massif tout en calant la moyenne sur les capteurs locaux réels
        const braAvg = (rawNorth + rawSouth) * 0.5;
        if (braAvg > 3 && mSnow >= 0) {
          const nRatio = Math.max(0.7, Math.min(1.4, rawNorth / braAvg));
          const sRatio = Math.max(0.55, Math.min(1.3, rawSouth / braAvg));
          terrainZoneState.northSnowBy10m[idx] = Math.max(0, mSnow * nRatio);
          terrainZoneState.southSnowBy10m[idx] = Math.max(0, mSnow * sRatio);
        } else {
          terrainZoneState.northSnowBy10m[idx] = rawNorth;
          terrainZoneState.southSnowBy10m[idx] = rawSouth;
        }
      } else {
        terrainZoneState.northSnowBy10m[idx] = rawNorth;
        terrainZoneState.southSnowBy10m[idx] = rawSouth;
      }
    } else {
      terrainZoneState.northSnowBy10m[idx] = -1;
      terrainZoneState.southSnowBy10m[idx] = -1;
    }
  }

  // 8-orientation aspect snow lookup (strictly anchored on aspectSnowProfiles + intermediate gauges)
  const aspectProfiles = snapshot.aspectSnowProfiles || [];
  if (!hasNS && aspectProfiles.length === 8) {
    terrainZoneState.hasAspectSynthesis = true;
    terrainZoneState.aspectSourceKind = 'SYNTHESE_PHYSIQUE';

    for (let k = 0; k < 8; k++) {
      const prof = aspectProfiles[k];
      const cosN = Math.cos((prof.azimuthDeg * Math.PI) / 180);
      const pts = [
        { alt: altBase, val: prof.baseCm },
        { alt: altMid, val: prof.midCm },
        { alt: altPeak, val: prof.peakCm },
      ].sort((a, b) => a.alt - b.alt);

      const table = terrainZoneState.aspectSnowBy10m[k];
      for (let idx = 0; idx < ALT_COUNT; idx++) {
        const z = idx * ALT_STEP_M;
        table[idx] = interpolateBandSeries(pts, z, (refAlt, refVal, targetZ) =>
          targetZ < refAlt
            ? computeRealisticFadeBelow(refAlt, refVal, targetZ, cosN)
            : computeRealisticGainAbove(refAlt, refVal, targetZ, cosN)
        );
      }
    }
  } else {
    terrainZoneState.hasAspectSynthesis = false;
    terrainZoneState.aspectSourceKind = hasNS ? 'BRA_OFFICIEL' : 'MODEL_ONLY';
  }
}

function ensureSolarLookup(lat: number, lon: number) {
  const todayKey = `${new Date().toISOString().slice(0, 10)}:${lat.toFixed(1)}:${lon.toFixed(1)}`;
  if (terrainZoneState.solarLookupDateKey === todayKey) return;
  terrainZoneState.solarLookupDateKey = todayKey;
  const now = new Date();
  for (let b = 0; b < 72; b++) {
    const az = b * 5;
    const g = computeSlopeSolarHours(lat, lon, now, az, 15, null);
    const s = computeSlopeSolarHours(lat, lon, now, az, 32, null);
    terrainZoneState.solarHoursByBucket[b * 2] = g.directSunHours;
    terrainZoneState.solarHoursByBucket[b * 2 + 1] = s.directSunHours;
  }
}

function snowDepthColorRgba(depthCm: number, northBias: number, windDriftStrength: number): [number, number, number, number] {
  if (depthCm < 2) return [0, 0, 0, 0];

  let r = 186;
  let g = 230;
  let b = 253;
  let a = 140;

  if (depthCm < 20) {
    // 2..20 cm: delicate glacier ice mist
    const t = depthCm / 20;
    r = Math.round(186 - t * 48);
    g = Math.round(230 - t * 20);
    b = Math.round(253);
    a = Math.round(95 + t * 45);
  } else if (depthCm < 50) {
    // 20..50 cm: crisp sky blue
    const t = (depthCm - 20) / 30;
    r = Math.round(138 - t * 82);
    g = Math.round(210 - t * 21);
    b = Math.round(253 - t * 5);
    a = Math.round(140 + t * 20);
  } else if (depthCm < 100) {
    // 50..100 cm: alpine royal blue
    const t = (depthCm - 50) / 50;
    r = Math.round(56 - t * 19);
    g = Math.round(189 - t * 90);
    b = Math.round(248 - t * 13);
    a = Math.round(160 + t * 16);
  } else if (depthCm < 150) {
    // 100..150 cm: deep cobalt-indigo
    const t = (depthCm - 100) / 50;
    r = Math.round(37 + t * 42);
    g = Math.round(99 - t * 29);
    b = Math.round(235 - t * 6);
    a = Math.round(176 + t * 12);
  } else if (depthCm < 220) {
    // 150..220 cm: high-alpine violet
    const t = (depthCm - 150) / 70;
    r = Math.round(79 + t * 68);
    g = Math.round(70 - t * 19);
    b = Math.round(229 + t * 5);
    a = Math.round(188 + t * 10);
  } else {
    // >= 220 cm: deep summit magenta-white
    const t = Math.min(1, (depthCm - 220) / 120);
    r = Math.round(147 + t * 85);
    g = Math.round(51 + t * 140);
    b = Math.round(234 + t * 20);
    a = 202;
  }

  // Subtle aspect cue (Ubac cooler blue tint vs Adret warmer light tint) so orientation stands out
  if (northBias > 0.25) {
    r = Math.max(0, r - Math.round(northBias * 14));
    b = Math.min(255, b + Math.round(northBias * 12));
  } else if (northBias < -0.25) {
    const adret = -northBias;
    r = Math.min(255, r + Math.round(adret * 22));
    g = Math.min(255, g + Math.round(adret * 14));
  }

  // Subtle amber drift tint on wind-loaded leeward slopes when wind >= 20 km/h
  if (windDriftStrength > 0.35) {
    r = Math.min(255, Math.round(r + 36 * windDriftStrength));
    g = Math.min(255, Math.round(g + 16 * windDriftStrength));
    b = Math.max(0, Math.round(b - 28 * windDriftStrength));
  }

  return [r, g, b, a];
}

let snowMaskProtocolRegistered = false;

const EMPTY_TRANSPARENT_PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='),
  (c) => c.charCodeAt(0)
);

function ensureSnowMaskProtocol() {
  if (snowMaskProtocolRegistered) return;
  snowMaskProtocolRegistered = true;

  maplibregl.addProtocol(
    'snowmask',
    async (params: maplibregl.RequestParameters, abortController: AbortController) => {
      const raw = params.url.replace(/^snowmask:\/\//, '');
      const match = raw.match(/^(\d+)\/(\d+)\/(\d+)/);
      if (!match) {
        return { data: EMPTY_TRANSPARENT_PNG.slice() };
      }
      const [, z, x, y] = match;
      try {
        const res = await fetch(`/api/mountain/terrain/${z}/${x}/${y}`, {
          signal: abortController.signal,
        });
        if (!res.ok) {
          return { data: EMPTY_TRANSPARENT_PNG.slice() };
        }
        const blob = await res.blob();
        if (abortController.signal.aborted || blob.size < 120) {
          return { data: EMPTY_TRANSPARENT_PNG.slice() };
        }
        const bitmap = await createImageBitmap(blob);
        if (bitmap.width < 8 || bitmap.height < 8) {
          bitmap.close();
          return { data: EMPTY_TRANSPARENT_PNG.slice() };
        }

        const size = 256;
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = size;
        srcCanvas.height = size;
        const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
        if (!sCtx) {
          bitmap.close();
          return { data: EMPTY_TRANSPARENT_PNG.slice() };
        }
        sCtx.drawImage(bitmap, 0, 0, size, size);
        bitmap.close();

        const src = sCtx.getImageData(0, 0, size, size).data;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = size;
        outCanvas.height = size;
        const oCtx = outCanvas.getContext('2d');
        if (!oCtx) {
          return { data: EMPTY_TRANSPARENT_PNG.slice() };
        }
        const outImg = oCtx.createImageData(size, size);
        const out = outImg.data;

        // Decode Terrarium elevation matrix: H = (R*256 + G + B/256) - 32768
        const elev = new Float32Array(size * size);
        const valid = new Uint8Array(size * size);
        for (let i = 0; i < size * size; i++) {
          const idx = i * 4;
          if (src[idx + 3] < 200) {
            elev[i] = -32768;
            valid[i] = 0;
          } else {
            elev[i] = src[idx] * 256 + src[idx + 1] + src[idx + 2] / 256 - 32768;
            valid[i] = elev[i] > -500 ? 1 : 0;
          }
        }

        const zNum = Number(z);
        const mPerPx =
          ((156543.03 * Math.cos((terrainZoneState.lat * Math.PI) / 180)) / Math.pow(2, zNum)) * 2;
        const mode = terrainZoneState.mode;
        const windFrom = terrainZoneState.windFromDeg;
        const windSpeed = terrainZoneState.windSpeedKmh;
        const isPrecipitating = terrainZoneState.isPrecipitating;
        const lpn = terrainZoneState.lpnM;

        if (mode === 'solar_zones') {
          ensureSolarLookup(terrainZoneState.lat, terrainZoneState.lon);
        }

        const crossesTemp = (a: number, b: number, c: number, threshold: number) =>
          (a - threshold) * (b - threshold) <= 0 || (a - threshold) * (c - threshold) <= 0;

        for (let py = 0; py < size; py++) {
          for (let px = 0; px < size; px++) {
            const i = py * size + px;
            const h = elev[i];
            const oIdx = i * 4;

            const pxL = Math.max(0, px - 1);
            const pxR = Math.min(size - 1, px + 1);
            const pyT = Math.max(0, py - 1);
            const pyB = Math.min(size - 1, py + 1);
            const hRight = elev[py * size + pxR];
            const hDown = elev[pyB * size + px];

            const dzdx = (hRight - elev[py * size + pxL]) / (2 * Math.max(8, mPerPx));
            const dzdy = (hDown - elev[pyT * size + px]) / (2 * Math.max(8, mPerPx));
            const slopeDeg = (Math.atan(Math.sqrt(dzdx * dzdx + dzdy * dzdy)) * 180) / Math.PI;

            // Steep rocky cliffs > 54° or missing DEM pixels left clear
            if (!valid[i] || slopeDeg > 54) {
              out[oIdx + 3] = 0;
              continue;
            }

            const aspectDeg = ((Math.atan2(-dzdx, dzdy) * 180) / Math.PI + 360) % 360;
            const tCur = sampleTable10m(terrainZoneState.tempBy10m, h);
            const twCur = sampleTable10m(terrainZoneState.twBy10m, h);
            const tRight = sampleTable10m(terrainZoneState.tempBy10m, hRight);
            const tDown = sampleTable10m(terrainZoneState.tempBy10m, hDown);
            const twRight = sampleTable10m(terrainZoneState.twBy10m, hRight);
            const twDown = sampleTable10m(terrainZoneState.twBy10m, hDown);

            if (mode === 'snow_depth_aspect') {
              // Always draw vivid falling-snow limit boundary when precipitation is active
              if (isPrecipitating && crossesTemp(twCur, twRight, twDown, 0.8)) {
                out[oIdx] = 232;
                out[oIdx + 1] = 121;
                out[oIdx + 2] = 249;
                out[oIdx + 3] = 248;
                continue;
              }
              if (isPrecipitating && crossesTemp(tCur, tRight, tDown, 0)) {
                out[oIdx] = 34;
                out[oIdx + 1] = 211;
                out[oIdx + 2] = 238;
                out[oIdx + 3] = 235;
                continue;
              }

              // Right-neighbor & down-neighbor snow depth for ultra-crisp 25cm/50cm iso-depth contours
              const dzdxR = (elev[py * size + Math.min(size - 1, pxR + 1)] - h) / (2 * Math.max(8, mPerPx));
              const dzdyR = (elev[pyB * size + pxR] - elev[pyT * size + pxR]) / (2 * Math.max(8, mPerPx));
              const slopeR = (Math.atan(Math.sqrt(dzdxR * dzdxR + dzdyR * dzdyR)) * 180) / Math.PI;
              const aspectR = ((Math.atan2(-dzdxR, dzdyR) * 180) / Math.PI + 360) % 360;

              const dzdxD = (elev[pyB * size + pxR] - elev[pyB * size + pxL]) / (2 * Math.max(8, mPerPx));
              const dzdyD = (elev[Math.min(size - 1, pyB + 1) * size + px] - h) / (2 * Math.max(8, mPerPx));
              const slopeD = (Math.atan(Math.sqrt(dzdxD * dzdxD + dzdyD * dzdyD)) * 180) / Math.PI;
              const aspectD = ((Math.atan2(-dzdxD, dzdyD) * 180) / Math.PI + 360) % 360;

              const curDepth = computeLocalPixelSnowDepth(h, aspectDeg, slopeDeg).depthCm;
              const rDepth = computeLocalPixelSnowDepth(hRight, aspectR, slopeR).depthCm;
              const dDepth = computeLocalPixelSnowDepth(hDown, aspectD, slopeD).depthCm;

              // Crisp 50 cm contour lines in bright ice-white
              if (
                curDepth >= 5 &&
                (Math.floor(curDepth / 50) !== Math.floor(rDepth / 50) ||
                  Math.floor(curDepth / 50) !== Math.floor(dDepth / 50))
              ) {
                out[oIdx] = 248;
                out[oIdx + 1] = 250;
                out[oIdx + 2] = 252;
                out[oIdx + 3] = 215;
                continue;
              }
              // Subtle 25 cm contour lines
              if (
                curDepth >= 5 &&
                (Math.floor(curDepth / 25) !== Math.floor(rDepth / 25) ||
                  Math.floor(curDepth / 25) !== Math.floor(dDepth / 25))
              ) {
                out[oIdx] = 224;
                out[oIdx + 1] = 242;
                out[oIdx + 2] = 254;
                out[oIdx + 3] = 115;
                continue;
              }

              const slopeFactor = Math.min(1, slopeDeg / 26);
              const northBias = Math.cos((aspectDeg * Math.PI) / 180) * slopeFactor;
              const windDiff = Math.abs((((aspectDeg - windFrom) % 360) + 540) % 360 - 180);
              const windDriftStrength =
                windSpeed >= 20 && slopeDeg >= 12 && windDiff >= 135
                  ? ((windDiff - 135) / 45) * Math.min(1, (windSpeed - 15) / 35)
                  : 0;

              const [r, g, b, a] = snowDepthColorRgba(curDepth, northBias, windDriftStrength);
              out[oIdx] = r;
              out[oIdx + 1] = g;
              out[oIdx + 2] = b;
              out[oIdx + 3] = a;
            } else if (mode === 'lpn_zones') {
              // Crisp thermal boundaries directly driven by real zone T° and Tw profiles (capturing inversions!)
              if (crossesTemp(tCur, tRight, tDown, 0)) {
                out[oIdx] = 34;
                out[oIdx + 1] = 211;
                out[oIdx + 2] = 238;
                out[oIdx + 3] = 245;
                continue;
              }
              if (crossesTemp(twCur, twRight, twDown, 0.8)) {
                out[oIdx] = 249;
                out[oIdx + 1] = 115;
                out[oIdx + 2] = 22;
                out[oIdx + 3] = 250;
                continue;
              }

              // Subtle 200 m hypsometric contour rings
              const mod200 = Math.floor(h / 200);
              if (mod200 !== Math.floor(hRight / 200) || mod200 !== Math.floor(hDown / 200)) {
                out[oIdx] = 255;
                out[oIdx + 1] = 255;
                out[oIdx + 2] = 255;
                out[oIdx + 3] = 65;
                continue;
              }

              if (isPrecipitating) {
                // ACTIVE PRECIPITATION COLOR SCHEME (totally distinct from static snowpack!)
                if (tCur <= -3 && twCur <= -2.5) {
                  // Light cold powder snowfall (intense neon magenta-violet)
                  out[oIdx] = 192;
                  out[oIdx + 1] = 38;
                  out[oIdx + 2] = 211;
                  out[oIdx + 3] = 178;
                } else if (twCur <= 0.4 && tCur <= 1.2) {
                  // Active accumulating snowfall (vivid fuchsia-magenta)
                  out[oIdx] = 232;
                  out[oIdx + 1] = 121;
                  out[oIdx + 2] = 249;
                  out[oIdx + 3] = 164;
                } else if (twCur <= 1.5) {
                  // Active rain-snow limit / wet snow transition
                  out[oIdx] = 249;
                  out[oIdx + 1] = 115;
                  out[oIdx + 2] = 22;
                  out[oIdx + 3] = 165;
                } else if (h >= lpn - 550) {
                  // Active rain below the snowfall limit
                  out[oIdx] = 239;
                  out[oIdx + 1] = 68;
                  out[oIdx + 2] = 68;
                  out[oIdx + 3] = 116;
                } else {
                  out[oIdx + 3] = 0;
                }
              } else {
                // DRY THERMAL & HOLD REGIME BASED ON TRUE PIXEL T(h) & Tw(h)
                if (tCur <= -3) {
                  out[oIdx] = 186;
                  out[oIdx + 1] = 230;
                  out[oIdx + 2] = 253;
                  out[oIdx + 3] = 140;
                } else if (tCur <= 0) {
                  out[oIdx] = 14;
                  out[oIdx + 1] = 165;
                  out[oIdx + 2] = 233;
                  out[oIdx + 3] = 132;
                } else if (twCur <= 0.8) {
                  out[oIdx] = 99;
                  out[oIdx + 1] = 102;
                  out[oIdx + 2] = 241;
                  out[oIdx + 3] = 118;
                } else if (h >= lpn - 450) {
                  out[oIdx] = 239;
                  out[oIdx + 1] = 68;
                  out[oIdx + 2] = 68;
                  out[oIdx + 3] = 74;
                } else {
                  out[oIdx + 3] = 0;
                }
              }
            } else if (mode === 'wind_zones') {
              if (slopeDeg < 10 || h < lpn - 150) {
                out[oIdx + 3] = 0;
                continue;
              }
              const diff = Math.abs((((aspectDeg - windFrom) % 360) + 540) % 360 - 180);
              if (diff >= 130) {
                out[oIdx] = 245;
                out[oIdx + 1] = 158;
                out[oIdx + 2] = 11;
                out[oIdx + 3] = 148;
              } else if (diff <= 50) {
                out[oIdx] = 56;
                out[oIdx + 1] = 189;
                out[oIdx + 2] = 248;
                out[oIdx + 3] = 128;
              } else {
                out[oIdx + 3] = 0;
              }
            } else if (mode === 'solar_zones') {
              if (slopeDeg < 8) {
                out[oIdx] = 52;
                out[oIdx + 1] = 211;
                out[oIdx + 2] = 153;
                out[oIdx + 3] = 65;
                continue;
              }
              const bucket = Math.min(71, Math.floor(aspectDeg / 5));
              const slopeSlot = slopeDeg >= 20 ? 1 : 0;
              const sunH = terrainZoneState.solarHoursByBucket[bucket * 2 + slopeSlot];
              if (sunH < 2.5) {
                out[oIdx] = 37;
                out[oIdx + 1] = 99;
                out[oIdx + 2] = 235;
                out[oIdx + 3] = 138;
              } else if (sunH >= 5.2) {
                out[oIdx] = 250;
                out[oIdx + 1] = 204;
                out[oIdx + 2] = 21;
                out[oIdx + 3] = 135;
              } else {
                out[oIdx] = 52;
                out[oIdx + 1] = 211;
                out[oIdx + 2] = 153;
                out[oIdx + 3] = 88;
              }
            } else {
              out[oIdx + 3] = 0;
            }
          }
        }

        oCtx.putImageData(outImg, 0, 0);
        const outBlob = await new Promise<Blob | null>((resolve) =>
          outCanvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (!outBlob) return { data: EMPTY_TRANSPARENT_PNG.slice() };
        const arrBuf = await outBlob.arrayBuffer();
        return { data: new Uint8Array(arrBuf) };
      } catch (err: any) {
        if (abortController.signal.aborted || err?.name === 'AbortError') {
          throw err;
        }
        return { data: EMPTY_TRANSPARENT_PNG.slice() };
      }
    }
  );
}

function checkWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') ||
          canvas.getContext('experimental-webgl') ||
          canvas.getContext('webgl2'))
    );
  } catch {
    return false;
  }
}

export const MountainTerrain3D: React.FC<MountainTerrain3DProps> = ({
  snapshot,
  isLightMode = false,
  onProbeAltitude,
  focusedTrailRequest = null,
}) => {
  const { resort } = snapshot;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const probeMarkerRef = useRef<maplibregl.Marker | null>(null);
  const snapshotRef = useRef<MountainTelemetrySnapshot>(snapshot);
  snapshotRef.current = snapshot;

  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>('topo');
  const [zoneMode, setZoneMode] = useState<ZoneOverlayMode>('snow_depth_aspect');
  const [showPistes, setShowPistes] = useState<boolean>(true);
  const [showLifts, setShowLifts] = useState<boolean>(true);
  const [showLiftLabels, setShowLiftLabels] = useState<boolean>(true);
  const [pisteActivityFilter, setPisteActivityFilter] = useState<PisteActivityFilter>('all');
  const [pisteStatusFilter, setPisteStatusFilter] = useState<PisteStatusFilter>('all');
  const [activeSlotIdx, setActiveSlotIdx] = useState<number>(-1); // -1 = Actuel
  const [exaggeration, setExaggeration] = useState<number>(1.35);
  const [gibsSensor, setGibsSensor] = useState<'aqua' | 'terra'>('aqua');
  const [probePoint, setProbePoint] = useState<ProbePoint | null>(null);
  const [webglSupported] = useState<boolean>(() => checkWebGLAvailable());
  const [styleReady, setStyleReady] = useState<boolean>(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [waitsByLift, setWaitsByLift] = useState<Record<string, LiftWaitAggregate>>({});
  const [waitWindowMinutes, setWaitWindowMinutes] = useState<number>(90);
  const [loadingLiftWaits, setLoadingLiftWaits] = useState<boolean>(false);
  const [submittingLift, setSubmittingLift] = useState<string | null>(null);
  const [waitReportFeedback, setWaitReportFeedback] = useState<{
    liftName: string;
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const slots = snapshot.timeline24h || [];
  const selectedSlot = activeSlotIdx >= 0 && activeSlotIdx < slots.length ? slots[activeSlotIdx] : null;

  const nextSnowSlotInfo = useMemo(() => {
    const idx = slots.findIndex((s) => (s.snowfallCm ?? 0) > 0 || (s.precipMm ?? 0) >= 0.1);
    if (idx < 0) return null;
    return { idx, slot: slots[idx] };
  }, [slots]);

  // Reset slot to current when changing resort
  useEffect(() => {
    setActiveSlotIdx(-1);
    setWaitReportFeedback(null);
  }, [resort.id]);

  // Fetch & refresh real skier lift wait reports for the active resort
  const refreshLiftWaits = async () => {
    setLoadingLiftWaits(true);
    const data = await fetchResortLiftWaits(resort.id);
    if (data) {
      setWaitsByLift(data.byLift || {});
      setWaitWindowMinutes(data.windowMinutes || 90);
    }
    setLoadingLiftWaits(false);
  };

  useEffect(() => {
    let active = true;
    setWaitsByLift({});
    setLoadingLiftWaits(true);
    fetchResortLiftWaits(resort.id).then((data) => {
      if (!active) return;
      if (data) {
        setWaitsByLift(data.byLift || {});
        setWaitWindowMinutes(data.windowMinutes || 90);
      }
      setLoadingLiftWaits(false);
    });
    const interval = window.setInterval(() => {
      fetchResortLiftWaits(resort.id).then((data) => {
        if (!active || !data) return;
        setWaitsByLift(data.byLift || {});
        setWaitWindowMinutes(data.windowMinutes || 90);
      });
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [resort.id]);

  const handleSubmitLiftWait = async (
    liftName: string,
    minutes: number | null,
    state: LiftWaitCrowdState
  ) => {
    setSubmittingLift(liftName);
    setWaitReportFeedback(null);
    const res = await submitLiftWaitReport({
      resortId: resort.id,
      liftName,
      waitMinutes: minutes,
      crowdState: state,
    });
    setSubmittingLift(null);
    if (res.ok && res.summary) {
      setWaitsByLift(res.summary.byLift || {});
      setWaitWindowMinutes(res.summary.windowMinutes || 90);
      setWaitReportFeedback({
        liftName,
        type: 'ok',
        text:
          state === 'stopped'
            ? `Arrêt signalé sur ${liftName}. Merci !`
            : `Attente enregistrée (${minutes} min) sur ${liftName}. Merci !`,
      });
    } else {
      setWaitReportFeedback({
        liftName,
        type: 'err',
        text: res.error || 'Signalement impossible pour le moment.',
      });
    }
  };

  // Keep shared spatial lookup tables synchronized with store + active timeline slot
  const activeIso0 = selectedSlot?.isoZeroM ?? snapshot.isotherm0.value ?? resort.altitudePeak;
  const activeLpn = selectedSlot?.lpnM ?? snapshot.rainSnowLimit.value ?? resort.altitudeMid;
  const activeLtn = activeLpn + 160;

  useMemo(() => {
    terrainZoneState.mode = zoneMode;
    terrainZoneState.lpnM = activeLpn;
    terrainZoneState.ltnM = activeLtn;
    terrainZoneState.iso0M = activeIso0;
    terrainZoneState.windFromDeg = snapshot.windPeakDirectionDeg.value ?? 315;
    terrainZoneState.windSpeedKmh = snapshot.windPeakSpeed.value ?? 15;
    terrainZoneState.lat = resort.latitude;
    terrainZoneState.lon = resort.longitude;
    rebuildElevationLookupTables(snapshot, activeSlotIdx);
  }, [
    snapshot,
    zoneMode,
    activeSlotIdx,
    activeLpn,
    activeLtn,
    activeIso0,
    resort.latitude,
    resort.longitude,
  ]);

  useEffect(() => {
    if (!containerRef.current || !webglSupported) return;
    ensureSnowMaskProtocol();

    const style: maplibregl.StyleSpecification = {
      version: 8,
      glyphs: 'https://fonts.openmaptiles.org/{fontstack}/{range}.pbf',
      sources: {
        'osm-topo': {
          type: 'raster',
          tiles: ['https://tile.opentopomap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 16,
          attribution: '© OpenTopoMap (CC-BY-SA) · © OpenStreetMap',
        },
        'esri-sat': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 17,
          attribution: '© Esri World Imagery',
        },
        'mountain-dem': {
          type: 'raster-dem',
          tiles: ['/api/mountain/terrain/{z}/{x}/{y}'],
          tileSize: 512,
          encoding: 'terrarium',
          minzoom: 3,
          maxzoom: 15,
          attribution: 'MNT Mapterhorn / Terrarium',
        },
        'snow-model-overlay': {
          type: 'raster',
          tiles: [`snowmask://{z}/{x}/{y}?m=${zoneMode}&s=${activeSlotIdx}`],
          tileSize: 256,
          minzoom: 8,
          maxzoom: 15,
        },
        'gibs-snow': {
          type: 'raster',
          tiles: [`/api/mountain/gibs/{z}/{x}/{y}?sensor=${gibsSensor}&daysAgo=2`],
          tileSize: 256,
          minzoom: 2,
          maxzoom: 8,
          attribution: 'NASA EOSDIS GIBS MODIS NDSI',
        },
        'resort-pistes': {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        },
        'resort-lifts': {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        },
        'resort-lift-terminals': {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        },
        'resort-lift-labels': {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        },
        'selected-trail-highlight': {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        },
      },
      layers: [
        {
          id: 'layer-topo',
          type: 'raster',
          source: 'osm-topo',
          layout: { visibility: baseLayer === 'topo' ? 'visible' : 'none' },
          paint: {
            'raster-brightness-min': 0.04,
            'raster-contrast': 0.04,
          },
        },
        {
          id: 'layer-sat',
          type: 'raster',
          source: 'esri-sat',
          layout: { visibility: baseLayer === 'satellite' ? 'visible' : 'none' },
          paint: {
            'raster-brightness-min': 0.04,
          },
        },
        {
          id: 'layer-hillshade',
          type: 'hillshade',
          source: 'mountain-dem',
          paint: {
            'hillshade-exaggeration': 0.24,
            'hillshade-shadow-color': '#475569',
            'hillshade-highlight-color': '#ffffff',
          },
        },
        {
          id: 'layer-snow-model',
          type: 'raster',
          source: 'snow-model-overlay',
          layout: {
            visibility:
              zoneMode === 'snow_depth_aspect' ||
              zoneMode === 'lpn_zones' ||
              zoneMode === 'wind_zones' ||
              zoneMode === 'solar_zones'
                ? 'visible'
                : 'none',
          },
          paint: { 'raster-opacity': 0.72 },
        },
        {
          id: 'layer-gibs-snow',
          type: 'raster',
          source: 'gibs-snow',
          layout: { visibility: zoneMode === 'gibs_modis' ? 'visible' : 'none' },
          paint: { 'raster-opacity': 0.78 },
        },
        {
          id: 'layer-pistes-areas',
          type: 'fill',
          source: 'resort-pistes',
          filter: ['==', ['geometry-type'], 'Polygon'],
          layout: {
            visibility: showPistes ? 'visible' : 'none',
          },
          paint: {
            'fill-color': ['coalesce', ['get', 'color'], '#2563eb'],
            'fill-opacity': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              0.14,
              0.24,
            ],
          },
        },
        {
          id: 'layer-pistes-hit',
          type: 'line',
          source: 'resort-pistes',
          layout: {
            visibility: showPistes ? 'visible' : 'none',
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#ffffff',
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 14, 14, 24],
            'line-opacity': 0.01,
          },
        },
        {
          id: 'layer-pistes-casing',
          type: 'line',
          source: 'resort-pistes',
          layout: {
            visibility: showPistes ? 'visible' : 'none',
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              '#7f1d1d',
              '#020617',
            ],
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.2, 14, 5.2],
            'line-opacity': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              0.42,
              0.78,
            ],
          },
        },
        {
          id: 'layer-pistes-downhill',
          type: 'line',
          source: 'resort-pistes',
          filter: ['in', ['get', 'activity'], ['literal', ['downhill', 'snow_park']]],
          layout: {
            visibility: showPistes ? 'visible' : 'none',
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#2563eb'],
            'line-width': [
              'interpolate',
              ['linear'],
              ['zoom'],
              10,
              ['case', ['==', ['get', 'liveStatus'], 'closed'], 1.0, 1.6],
              14,
              ['case', ['==', ['get', 'liveStatus'], 'closed'], 2.2, 3.6],
            ],
            'line-opacity': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              0.38,
              0.96,
            ],
          },
        },
        {
          id: 'layer-pistes-nordic',
          type: 'line',
          source: 'resort-pistes',
          filter: ['==', ['get', 'activity'], 'nordic'],
          layout: {
            visibility: showPistes ? 'visible' : 'none',
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#06b6d4',
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.3, 14, 2.9],
            'line-dasharray': [3, 2],
            'line-opacity': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              0.38,
              0.92,
            ],
          },
        },
        {
          id: 'layer-pistes-backcountry',
          type: 'line',
          source: 'resort-pistes',
          filter: ['!', ['in', ['get', 'activity'], ['literal', ['downhill', 'snow_park', 'nordic']]]],
          layout: {
            visibility: showPistes ? 'visible' : 'none',
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#a855f7'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.2, 14, 2.7],
            'line-dasharray': [1.5, 2],
            'line-opacity': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              0.38,
              0.9,
            ],
          },
        },
        {
          id: 'layer-lifts-casing',
          type: 'line',
          source: 'resort-lifts',
          layout: {
            visibility: showLifts ? 'visible' : 'none',
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#020617',
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3.6, 13, 5.4, 15, 7],
            'line-opacity': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              0.42,
              0.88,
            ],
          },
        },
        {
          id: 'layer-lifts-hit',
          type: 'line',
          source: 'resort-lifts',
          layout: {
            visibility: showLifts ? 'visible' : 'none',
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#ffffff',
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 16, 14, 24],
            'line-opacity': 0.01,
          },
        },
        {
          id: 'layer-lifts-line',
          type: 'line',
          source: 'resort-lifts',
          layout: {
            visibility: showLifts ? 'visible' : 'none',
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': ['coalesce', ['get', 'liftColor'], '#f59e0b'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.1, 13, 3.3, 15, 4.4],
            'line-opacity': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              0.55,
              0.98,
            ],
          },
        },
        {
          id: 'layer-lifts-dash',
          type: 'line',
          source: 'resort-lifts',
          layout: {
            visibility: showLifts ? 'visible' : 'none',
            'line-cap': 'butt',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#0f172a',
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 14, 1.6],
            'line-dasharray': [2.2, 4.2],
            'line-opacity': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              0.7,
              0.42,
            ],
          },
        },
        {
          id: 'layer-lift-terminals',
          type: 'circle',
          source: 'resort-lift-terminals',
          layout: {
            visibility: showLifts ? 'visible' : 'none',
          },
          paint: {
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              10,
              ['case', ['==', ['get', 'terminalRole'], 'base'], 3.8, 2.6],
              13,
              ['case', ['==', ['get', 'terminalRole'], 'base'], 5.8, 3.8],
              15,
              ['case', ['==', ['get', 'terminalRole'], 'base'], 7.5, 5.0],
            ],
            'circle-color': ['coalesce', ['get', 'liftColor'], '#f59e0b'],
            'circle-stroke-color': '#020617',
            'circle-stroke-width': 1.8,
            'circle-opacity': [
              'case',
              ['==', ['get', 'liveStatus'], 'closed'],
              0.6,
              1,
            ],
          },
        },
        {
          id: 'layer-lift-labels',
          type: 'symbol',
          source: 'resort-lift-labels',
          minzoom: 11.4,
          layout: {
            visibility: showLifts && showLiftLabels ? 'visible' : 'none',
            'text-field': ['get', 'mapLabel'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 11.5, 10.5, 13.5, 11.8, 15, 13],
            'text-font': ['Open Sans Bold'],
            'text-offset': [0, -1.1],
            'text-anchor': 'bottom',
            'text-max-width': 16,
            'text-allow-overlap': false,
            'text-padding': 4,
          },
          paint: {
            'text-color': ['coalesce', ['get', 'labelColor'], '#fef3c7'],
            'text-halo-color': '#020617',
            'text-halo-width': 2.2,
            'text-halo-blur': 0.3,
          },
        },
        {
          id: 'layer-selected-trail-area',
          type: 'fill',
          source: 'selected-trail-highlight',
          filter: ['==', ['geometry-type'], 'Polygon'],
          paint: {
            'fill-color': '#22d3ee',
            'fill-opacity': 0.34,
          },
        },
        {
          id: 'layer-selected-trail-glow',
          type: 'line',
          source: 'selected-trail-highlight',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#22d3ee',
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 7, 14, 12],
            'line-opacity': 0.65,
          },
        },
        {
          id: 'layer-selected-trail-core',
          type: 'line',
          source: 'selected-trail-highlight',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#ffffff',
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.2, 14, 4.2],
            'line-opacity': 0.98,
          },
        },
      ],
      terrain: {
        source: 'mountain-dem',
        exaggeration,
      },
    };

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style,
        center: [resort.longitude, resort.latitude],
        zoom: 12.1,
        pitch: 62,
        bearing: -24,
        maxPitch: 78,
        minZoom: 6,
        maxZoom: 15.5,
      });
    } catch {
      setMapError('Initialisation WebGL impossible sur ce navigateur.');
      return;
    }

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

    const el = document.createElement('div');
    el.className =
      'flex items-center gap-1 rounded border border-sky-400/80 bg-slate-950/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow tabular-nums';
    el.textContent = `${resort.name.split('(')[0].trim()} · ${resort.altitudeBase}–${resort.altitudePeak} m`;

    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([resort.longitude, resort.latitude])
      .addTo(map);
    markerRef.current = marker;

    let readySet = false;
    const markStyleReady = () => {
      if (readySet) return;
      readySet = true;
      setStyleReady(true);
    };
    map.on('load', markStyleReady);
    map.on('style.load', markStyleReady);
    map.on('error', (ev) => {
      const msg = ev?.error?.message || '';
      if (msg) console.warn('[MountainTerrain3D] MapLibre:', msg);
    });

    const interactiveTrailLayers = [
      'layer-pistes-areas',
      'layer-pistes-hit',
      'layer-pistes-downhill',
      'layer-pistes-nordic',
      'layer-pistes-backcountry',
      'layer-lifts-hit',
      'layer-lifts-line',
      'layer-lifts-dash',
      'layer-lift-terminals',
      'layer-lift-labels',
    ];
    for (const lid of interactiveTrailLayers) {
      map.on('mouseenter', lid, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', lid, () => {
        map.getCanvas().style.cursor = '';
      });
    }

    const inspectPointAndTrail = (
      lngLat: { lng: number; lat: number },
      explicitTrailHit?: { feature: any; kind: 'piste' | 'lift' } | null,
      screenPoint?: maplibregl.Point
    ) => {
      try {
        const snap = snapshotRef.current;

        const elev = map.queryTerrainElevation(lngLat);
        if (elev === null || elev === undefined || !Number.isFinite(elev)) return;
        const altM = Math.max(0, Math.round(elev));

        let selectedTrailHit = explicitTrailHit ?? null;
        if (!selectedTrailHit && screenPoint) {
          try {
            const bbox: [maplibregl.PointLike, maplibregl.PointLike] = [
              [screenPoint.x - 14, screenPoint.y - 14],
              [screenPoint.x + 14, screenPoint.y + 14],
            ];
            const hitFeatures = map.queryRenderedFeatures(bbox, {
              layers: interactiveTrailLayers.filter((lid) => map.getLayer(lid)),
            });
            if (hitFeatures && hitFeatures.length > 0) {
              const allPistes = snap.pistesData?.pistesGeoJson?.features || [];
              const allLifts = snap.pistesData?.liftsGeoJson?.features || [];
              const scored = hitFeatures
                .map((feat) => {
                  const isLift =
                    feat.layer?.id === 'layer-lifts-line' ||
                    feat.layer?.id === 'layer-lifts-hit' ||
                    feat.layer?.id === 'layer-lifts-dash' ||
                    feat.layer?.id === 'layer-lift-terminals' ||
                    feat.layer?.id === 'layer-lift-labels';
                  const fId = feat.properties?.id;
                  const fullFeat =
                    (isLift ? allLifts : allPistes).find((rf: any) => String(rf?.properties?.id) === String(fId)) ||
                    feat;
                  const distM = distanceToFeatureMeters(fullFeat, lngLat.lng, lngLat.lat);
                  const isNamed = feat.properties?.isNamed !== false;
                  // Prioritize exact/closest feature, breaking near-ties in favor of confirmed named pistes
                  const rankScore = distM - (isNamed ? 14 : 0) - (!isLift ? 4 : 0);
                  return { feat: fullFeat, isLift, distM, rankScore };
                })
                .sort((a, b) => a.rankScore - b.rankScore);

              if (scored[0] && scored[0].distM <= 160) {
                selectedTrailHit = {
                  feature: scored[0].feat,
                  kind: scored[0].isLift ? 'lift' : 'piste',
                };
              }
            }
          } catch {
            // Ignore trail hit-test error
          }
        }

        const trailAnalysis = selectedTrailHit
          ? buildConsolidatedTrailAnalysis({
              clickedFeature: selectedTrailHit.feature,
              kind: selectedTrailHit.kind,
              clickedElevationM: altM,
              clickedLngLat: { lng: lngLat.lng, lat: lngLat.lat },
              snapshot: snap,
              samplers: {
                queryElevation: (qLng, qLat) => {
                  const z = map.queryTerrainElevation({ lng: qLng, lat: qLat });
                  return typeof z === 'number' && Number.isFinite(z) ? z : null;
                },
                sampleTempC: (zM) => sampleTable10m(terrainZoneState.tempBy10m, zM),
                sampleTwC: (zM) => sampleTable10m(terrainZoneState.twBy10m, zM),
                sampleSnowDepthCm: (zM, aDeg, sDeg) =>
                  computeLocalPixelSnowDepth(zM, aDeg, sDeg).depthCm,
                lpnM: terrainZoneState.lpnM,
                iso0M: terrainZoneState.iso0M,
                windSpeedKmh: snap.windPeakSpeed.value,
              },
            })
          : null;

        // Probe 4 neighboring DEM points (~35 m offset) for local slope angle & aspect
        const dLat = 0.00032;
        const dLon = 0.00045;
        const hN = map.queryTerrainElevation({ lng: lngLat.lng, lat: lngLat.lat + dLat });
        const hS = map.queryTerrainElevation({ lng: lngLat.lng, lat: lngLat.lat - dLat });
        const hE = map.queryTerrainElevation({ lng: lngLat.lng + dLon, lat: lngLat.lat });
        const hW = map.queryTerrainElevation({ lng: lngLat.lng - dLon, lat: lngLat.lat });

        let slopeDeg: number | null = null;
        let aspectDeg: number | null = null;
        let aspectDir: string | null = null;
        let sunHours: number | null = null;

        if (
          typeof hN === 'number' && Number.isFinite(hN) &&
          typeof hS === 'number' && Number.isFinite(hS) &&
          typeof hE === 'number' && Number.isFinite(hE) &&
          typeof hW === 'number' && Number.isFinite(hW)
        ) {
          const dxM = 2 * dLon * 111320 * Math.cos((lngLat.lat * Math.PI) / 180);
          const dyM = 2 * dLat * 111320;
          const dzdx = (hE - hW) / dxM;
          const dzdyNorthUp = (hN - hS) / dyM;
          slopeDeg = Math.round((Math.atan(Math.sqrt(dzdx * dzdx + dzdyNorthUp * dzdyNorthUp)) * 180) / Math.PI);
          aspectDeg = Math.round(((Math.atan2(-dzdx, -dzdyNorthUp) * 180) / Math.PI + 360) % 360);
          aspectDir = azimuthToAspectDir(aspectDeg);
          const solar = computeSlopeSolarHours(
            lngLat.lat,
            lngLat.lng,
            new Date(),
            aspectDeg,
            Math.max(10, slopeDeg),
            snap.cloudCoverPeak?.value ?? null
          );
          sunHours = solar.directSunHours;
        }

        const windInfo =
          aspectDeg !== null
            ? computeWindRelation(
                aspectDeg,
                snap.windPeakDirectionDeg.value,
                snap.windPeakSpeed.value,
                snap.windPeakGust.value
              )
            : null;

        const localT = Number(sampleTable10m(terrainZoneState.tempBy10m, altM).toFixed(1));
        const localTw = Number(sampleTable10m(terrainZoneState.twBy10m, altM).toFixed(1));
        const windChill = computeWindChillC(localT, snap.windPeakSpeed.value);
        const snowAtPoint = computeLocalPixelSnowDepth(altM, aspectDeg, slopeDeg);

        const lpn = terrainZoneState.lpnM;
        const ltn = terrainZoneState.ltnM;
        const iso0 = terrainZoneState.iso0M;
        const holding = computeGroundHoldingForAltitude({
          altitudeM: altM,
          tempC: localT,
          wetBulbC: localTw,
          windSpeedKmh: snap.windPeakSpeed.value,
          lpnM: lpn,
          ltnM: ltn,
          iso0M: iso0,
        });

        let zoneLabel = 'Zone thermique';
        if (localT <= -3) zoneLabel = `Gel sec (T° ${localT}°C · au-dessus Iso ${iso0} m)`;
        else if (localT <= 0) zoneLabel = `Gel stable (T° ${localT}°C · Tw ${localTw}°C)`;
        else if (localTw <= 0.8) zoneLabel = `Transition pluie-neige (T° +${localT}°C · Tw ${localTw}°C)`;
        else zoneLabel = `Douceur / fonte (T° +${localT}°C · sous la LPN ${lpn} m)`;

        let precipStatusLabel = 'Temps sec sur ce créneau';
        let precipTone: ProbePoint['precipTone'] = 'dry';
        if (terrainZoneState.isPrecipitating) {
          if (localTw <= 0.4 && localT <= 1.2) {
            precipStatusLabel =
              terrainZoneState.activeSnowfallCm > 0
                ? `Neige active qui tient (~${terrainZoneState.activeSnowfallCm} cm/h · Tw ${localTw}°C)`
                : `Neige active sur cette pente (Tw ${localTw}°C)`;
            precipTone = 'snow';
          } else if (localTw <= 1.5) {
            precipStatusLabel = `Limite pluie-neige / neige humide (Tw ${localTw}°C)`;
            precipTone = 'mixed';
          } else {
            precipStatusLabel = `Pluie active sous la limite (${terrainZoneState.activePrecipMm} mm/h · Tw +${localTw}°C)`;
            precipTone = 'rain';
          }
        }

        if (probeMarkerRef.current) {
          probeMarkerRef.current.setLngLat(lngLat);
        } else {
          const pin = document.createElement('div');
          pin.className = 'h-3.5 w-3.5 rounded-full border-2 border-white bg-amber-500 shadow-md';
          probeMarkerRef.current = new maplibregl.Marker({ element: pin }).setLngLat(lngLat).addTo(map);
        }

        setProbePoint({
          lng: lngLat.lng,
          lat: lngLat.lat,
          elevationM: altM,
          slopeDeg,
          aspectDeg,
          aspectDir,
          sunHours,
          windRelationLabel: windInfo ? windInfo.relationLabel : 'Exposition vent N/D',
          tempC: localT,
          wetBulbC: localTw,
          windChillC: windChill,
          snowDepthCm: snowAtPoint.depthCm,
          snowDepthSource:
            snowAtPoint.sourceKind === 'BRA_OFFICIEL'
              ? `BRA officiel Nord/Sud interpolé à ${altM} m (face ${aspectDir ?? 'plate'})`
              : snowAtPoint.sourceKind === 'SYNTHESE_PHYSIQUE'
              ? `Synthèse multi-modèles & bilan solaire/vent 60 j à ${altM} m (face ${aspectDir ?? 'plate'})`
              : `Modèle Open-Meteo à ${altM} m`,
          precipStatusLabel,
          precipTone,
          groundHolding: holding.label,
          zoneLabel,
          trailAnalysis,
        });
        onProbeAltitude?.(altM);
      } catch {
        // Ignore transient DEM query failure while tiles decode
      }
    };

    (map as any).__inspectPointAndTrail = inspectPointAndTrail;

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      inspectPointAndTrail(e.lngLat, null, e.point);
    });

    map.on('webglcontextlost', () => {
      setMapError('Contexte WebGL interrompu par le navigateur.');
    });

    map.on('error', (ev: maplibregl.ErrorEvent) => {
      const msg = ev?.error?.message?.toLowerCase() || '';
      if (msg.includes('webgl')) {
        setMapError('Contexte WebGL interrompu par le navigateur.');
      }
    });

    mapRef.current = map;

    return () => {
      setStyleReady(false);
      probeMarkerRef.current?.remove();
      probeMarkerRef.current = null;
      marker.remove();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [webglSupported]);

  // Recenter smoothly when resort changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setProbePoint(null);
    probeMarkerRef.current?.remove();
    probeMarkerRef.current = null;
    map.flyTo({
      center: [resort.longitude, resort.latitude],
      zoom: 12.1,
      pitch: 62,
      bearing: -24,
      duration: 900,
    });
    if (markerRef.current) {
      markerRef.current.setLngLat([resort.longitude, resort.latitude]);
      const el = markerRef.current.getElement();
      el.textContent = `${resort.name.split('(')[0].trim()} · ${resort.altitudeBase}–${resort.altitudePeak} m`;
    }
  }, [resort.id, resort.longitude, resort.latitude, resort.name, resort.altitudeBase, resort.altitudePeak]);

  // Toggle base, zoning, pistes & lifts layers cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;
    const isCustomZone =
      zoneMode === 'snow_depth_aspect' ||
      zoneMode === 'lpn_zones' ||
      zoneMode === 'wind_zones' ||
      zoneMode === 'solar_zones';
    if (map.getLayer('layer-topo')) {
      map.setLayoutProperty('layer-topo', 'visibility', baseLayer === 'topo' ? 'visible' : 'none');
    }
    if (map.getLayer('layer-sat')) {
      map.setLayoutProperty('layer-sat', 'visibility', baseLayer === 'satellite' ? 'visible' : 'none');
    }
    if (map.getLayer('layer-snow-model')) {
      map.setLayoutProperty('layer-snow-model', 'visibility', isCustomZone ? 'visible' : 'none');
    }
    if (map.getLayer('layer-gibs-snow')) {
      map.setLayoutProperty('layer-gibs-snow', 'visibility', zoneMode === 'gibs_modis' ? 'visible' : 'none');
    }
    for (const pid of [
      'layer-pistes-areas',
      'layer-pistes-hit',
      'layer-pistes-casing',
      'layer-pistes-downhill',
      'layer-pistes-nordic',
      'layer-pistes-backcountry',
    ]) {
      if (map.getLayer(pid)) map.setLayoutProperty(pid, 'visibility', showPistes ? 'visible' : 'none');
    }
    for (const lid of [
      'layer-lifts-hit',
      'layer-lifts-casing',
      'layer-lifts-line',
      'layer-lifts-dash',
      'layer-lift-terminals',
    ]) {
      if (map.getLayer(lid)) map.setLayoutProperty(lid, 'visibility', showLifts ? 'visible' : 'none');
    }
    if (map.getLayer('layer-lift-labels')) {
      map.setLayoutProperty('layer-lift-labels', 'visibility', showLifts && showLiftLabels ? 'visible' : 'none');
    }
  }, [baseLayer, zoneMode, showPistes, showLifts, showLiftLabels, styleReady]);

  // Push OSM GeoJSON pistes & lifts enriched with live open/closed status from domainOperations
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;
    const pistesSrc = map.getSource('resort-pistes') as maplibregl.GeoJSONSource | undefined;
    const liftsSrc = map.getSource('resort-lifts') as maplibregl.GeoJSONSource | undefined;

    const rawPistes = snapshot.pistesData?.pistesGeoJson?.features || [];
    const enrichedPistes = rawPistes.map((f: any) => {
      const props = f?.properties || {};
      const resolved = resolveOsmTrailStatus(
        String(props.name || ''),
        'piste',
        snapshot.domainOperations,
        props.activity ? String(props.activity) : undefined,
        props.ref ? String(props.ref) : null
      );
      return {
        ...f,
        properties: {
          ...props,
          liveStatus: resolved.status,
        },
      };
    });

    const filteredPistes = enrichedPistes.filter((f: any) => {
      const act = f?.properties?.activity || 'downhill';
      if (pisteActivityFilter !== 'all') {
        if (pisteActivityFilter === 'downhill' && act !== 'downhill' && act !== 'snow_park') return false;
        if (pisteActivityFilter === 'nordic' && act !== 'nordic') return false;
        if (pisteActivityFilter === 'skitour_freeride' && act !== 'skitour' && act !== 'freeride') return false;
        if (pisteActivityFilter === 'other' && ['downhill', 'snow_park', 'nordic', 'skitour', 'freeride'].includes(act)) return false;
      }
      if (pisteStatusFilter !== 'all') {
        return f?.properties?.liveStatus === pisteStatusFilter;
      }
      return true;
    });

    const liftsTermSrc = map.getSource('resort-lift-terminals') as maplibregl.GeoJSONSource | undefined;
    const liftsLblSrc = map.getSource('resort-lift-labels') as maplibregl.GeoJSONSource | undefined;

    const rawLifts = snapshot.pistesData?.liftsGeoJson?.features || [];
    const enrichedLifts = rawLifts.map((f: any) => {
      const props = f?.properties || {};
      const resolved = resolveOsmTrailStatus(
        String(props.name || ''),
        'lift',
        snapshot.domainOperations,
        undefined,
        props.ref ? String(props.ref) : null
      );
      const liftName = String(resolved.matchedName || props.name || 'Remontée');
      const waitDisplay = resolveLiftWaitForDisplay({
        liftName,
        liveStatus: resolved.status,
        statusDetail: resolved.statusDetail,
        officialWaitMin: resolved.officialWaitMin,
        waitsByLift,
        aerialway: props.aerialway ? String(props.aerialway) : null,
      });
      return {
        ...f,
        properties: {
          ...props,
          liveStatus: resolved.status,
          statusDetail: resolved.statusDetail ?? null,
          hours: resolved.hours ?? props.openingHours ?? null,
          officialWaitMin: resolved.officialWaitMin ?? null,
          liftColor: waitDisplay.colorHex,
          waitShortLabel: waitDisplay.shortLabel,
          waitSource: waitDisplay.source,
          waitReportCount: waitDisplay.reportCount,
        },
      };
    });
    const filteredLifts =
      pisteStatusFilter === 'all'
        ? enrichedLifts
        : enrichedLifts.filter((f: any) => f?.properties?.liveStatus === pisteStatusFilter);

    const terminalFeatures: any[] = [];
    const labelFeatures: any[] = [];
    const seenLabelNames = new Set<string>();
    for (const lf of filteredLifts) {
      const p = lf?.properties || {};
      const coords = lf?.geometry?.type === 'LineString' ? (lf.geometry.coordinates as Array<[number, number]>) : [];
      if (coords.length < 2) continue;
      const startPt = coords[0];
      const endPt = coords[coords.length - 1];
      const midPt = coords[Math.floor(coords.length / 2)];
      const commonProps = {
        id: p.id,
        name: p.name,
        liveStatus: p.liveStatus,
        liftColor: p.liftColor,
      };
      terminalFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: startPt },
        properties: { ...commonProps, terminalRole: 'base' },
      });
      terminalFeatures.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: endPt },
        properties: { ...commonProps, terminalRole: 'top' },
      });
      if (p.isNamed !== false && p.name) {
        const lk = String(p.name).trim().toLowerCase();
        if (!seenLabelNames.has(lk)) {
          seenLabelNames.add(lk);
          const shortName = String(p.name).length > 22 ? `${String(p.name).slice(0, 20)}…` : String(p.name);
          const waitPart =
            p.waitSource !== 'none'
              ? p.waitShortLabel
              : p.liveStatus === 'closed'
              ? p.statusDetail === 'scheduled'
                ? 'Prévue'
                : 'Fermée'
              : 'Att. N/C';
          labelFeatures.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: midPt },
            properties: {
              ...commonProps,
              mapLabel: `${shortName} · ${waitPart}`,
              labelColor: p.waitSource !== 'none' ? p.liftColor : p.liveStatus === 'closed' ? '#cbd5e1' : '#fef3c7',
            },
          });
        }
      }
    }

    if (pistesSrc) {
      pistesSrc.setData({ type: 'FeatureCollection', features: filteredPistes });
    }
    if (liftsSrc) {
      liftsSrc.setData({ type: 'FeatureCollection', features: filteredLifts });
    }
    if (liftsTermSrc) {
      liftsTermSrc.setData({ type: 'FeatureCollection', features: terminalFeatures });
    }
    if (liftsLblSrc) {
      liftsLblSrc.setData({ type: 'FeatureCollection', features: labelFeatures });
    }
  }, [snapshot.pistesData, snapshot.domainOperations, pisteActivityFilter, pisteStatusFilter, waitsByLift, styleReady]);

  // Build consolidated lift directory rows for the live Lift Lines & Wait-Times board
  const liftDirectoryRows = useMemo<LiftDirectoryRow[]>(() => {
    const rawLifts = snapshot.pistesData?.liftsGeoJson?.features || [];
    const byKey = new Map<string, LiftDirectoryRow>();
    for (const f of rawLifts) {
      const props = f?.properties || {};
      const isNamed = props.isNamed !== false && Boolean(props.name);
      if (!isNamed) continue;
      const resolved = resolveOsmTrailStatus(
        String(props.name || ''),
        'lift',
        snapshot.domainOperations,
        undefined,
        props.ref ? String(props.ref) : null
      );
      const liftName = String(resolved.matchedName || props.name || 'Remontée');
      const dedupeKey = liftName.trim().toLowerCase();
      if (byKey.has(dedupeKey)) {
        const existing = byKey.get(dedupeKey)!;
        if (typeof props.lengthKm === 'number' && props.lengthKm > 0) {
          existing.lengthKm = Number(((existing.lengthKm || 0) + props.lengthKm).toFixed(2));
        }
        continue;
      }
      const waitDisplay = resolveLiftWaitForDisplay({
        liftName,
        liveStatus: resolved.status,
        statusDetail: resolved.statusDetail,
        officialWaitMin: resolved.officialWaitMin,
        waitsByLift,
        aerialway: props.aerialway ? String(props.aerialway) : null,
      });
      byKey.set(dedupeKey, {
        id: String(props.id || dedupeKey),
        name: liftName,
        ref: props.ref ? String(props.ref) : null,
        typeLabel: String(props.typeLabel || props.aerialway || 'Remontée'),
        aerialway: String(props.aerialway || 'lift'),
        liveStatus: resolved.status,
        statusDetail: resolved.statusDetail ?? null,
        hours: resolved.hours ?? (props.openingHours ? String(props.openingHours) : null),
        lengthKm: typeof props.lengthKm === 'number' && props.lengthKm > 0 ? props.lengthKm : null,
        capacity: typeof props.capacity === 'number' && props.capacity > 0 ? props.capacity : null,
        occupancy: typeof props.occupancy === 'number' && props.occupancy > 0 ? props.occupancy : null,
        durationMin: typeof props.durationMin === 'number' && props.durationMin > 0 ? props.durationMin : null,
        officialWaitMin: typeof resolved.officialWaitMin === 'number' ? resolved.officialWaitMin : null,
        bubble: Boolean(props.bubble),
        heating: Boolean(props.heating),
        feature: f,
        waitDisplay,
      });
    }
    return Array.from(byKey.values());
  }, [snapshot.pistesData, snapshot.domainOperations, waitsByLift]);

  const handleFocusLiftRow = (row: LiftDirectoryRow) => {
    const map = mapRef.current;
    if (!map || !row.feature) return;
    if (!showLifts) setShowLifts(true);
    const rings = extractFeatureCoordRings(row.feature);
    const ring = rings[0] || [];
    if (ring.length === 0) return;
    const midPt = ring[Math.floor(ring.length / 2)];
    map.flyTo({
      center: [midPt[0], midPt[1]],
      zoom: 13.7,
      pitch: 58,
      duration: 700,
    });
    window.setTimeout(() => {
      const inspectFn = (map as any).__inspectPointAndTrail;
      if (typeof inspectFn === 'function') {
        inspectFn({ lng: midPt[0], lat: midPt[1] }, { feature: row.feature, kind: 'lift' });
      }
    }, 760);
  };

  // Reload zoning raster tiles whenever mode, time slot, LPN, Iso0, resort, or wind updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;
    const src = map.getSource('snow-model-overlay') as maplibregl.RasterTileSource | undefined;
    if (src && typeof src.setTiles === 'function') {
      const tag = `${resort.id}-${zoneMode}-s${activeSlotIdx}-${activeLpn}-${activeIso0}-${terrainZoneState.windFromDeg}-${terrainZoneState.isPrecipitating ? 1 : 0}`;
      src.setTiles([`snowmask://{z}/{x}/{y}?v=${tag}`]);
    }
  }, [
    resort.id,
    zoneMode,
    activeSlotIdx,
    styleReady,
    activeLpn,
    activeIso0,
    snapshot.windPeakDirectionDeg.value,
    snapshot.fetchedAt,
  ]);

  // Update NASA GIBS sensor cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;
    const src = map.getSource('gibs-snow') as maplibregl.RasterTileSource | undefined;
    if (src && typeof src.setTiles === 'function') {
      src.setTiles([`/api/mountain/gibs/{z}/{x}/{y}?sensor=${gibsSensor}&daysAgo=2`]);
    }
  }, [gibsSensor, styleReady]);

  // Update 3D relief exaggeration cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;
    if (map.getSource('mountain-dem')) {
      map.setTerrain({ source: 'mountain-dem', exaggeration });
    }
  }, [exaggeration, styleReady]);

  // Keep highlighted GeoJSON features synchronized with the currently inspected piste/lift
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) return;
    const src = map.getSource('selected-trail-highlight') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const feats = probePoint?.trailAnalysis?.highlightedFeatures || [];
    src.setData({ type: 'FeatureCollection', features: feats });
  }, [probePoint?.trailAnalysis?.canonicalKey, styleReady]);

  // Allow jumping to & inspecting a piste when requested from the directory list
  useEffect(() => {
    const map = mapRef.current;
    if (!focusedTrailRequest || !map || !styleReady) return;
    const features =
      focusedTrailRequest.kind === 'lift'
        ? snapshot.pistesData?.liftsGeoJson?.features || []
        : snapshot.pistesData?.pistesGeoJson?.features || [];
    const targetNorm = focusedTrailRequest.name.trim().toLowerCase();
    const matched =
      features.find((f: any) => String(f?.properties?.name || '').trim().toLowerCase() === targetNorm) ||
      features.find((f: any) => {
        const fn = String(f?.properties?.name || '').trim().toLowerCase();
        return fn && (fn.includes(targetNorm) || targetNorm.includes(fn));
      });
    if (!matched) return;

    const rings = extractFeatureCoordRings(matched);
    const ring = rings[0] || [];
    if (ring.length === 0) return;
    const midPt = ring[Math.floor(ring.length / 2)];

    if (focusedTrailRequest.kind === 'piste' && !showPistes) setShowPistes(true);
    if (focusedTrailRequest.kind === 'lift' && !showLifts) setShowLifts(true);

    map.flyTo({
      center: [midPt[0], midPt[1]],
      zoom: 13.4,
      pitch: 58,
      duration: 750,
    });
    const timer = window.setTimeout(() => {
      const inspectFn = (map as any).__inspectPointAndTrail;
      if (typeof inspectFn === 'function') {
        inspectFn({ lng: midPt[0], lat: midPt[1] }, { feature: matched, kind: focusedTrailRequest.kind });
      }
    }, 820);
    return () => window.clearTimeout(timer);
  }, [focusedTrailRequest?.nonce, styleReady]);

  const handleResetView = () => {
    mapRef.current?.flyTo({
      center: [resort.longitude, resort.latitude],
      zoom: 12.1,
      pitch: 62,
      bearing: -24,
      duration: 650,
    });
  };

  const handleFitTrailBounds = (bounds: [[number, number], [number, number]] | null | undefined) => {
    if (!bounds || !mapRef.current) return;
    mapRef.current.fitBounds(bounds, {
      padding: { top: 64, bottom: 64, left: 64, right: 64 },
      pitch: 56,
      maxZoom: 14.5,
      duration: 700,
    });
  };

  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/90';
  const panelCls = isLightMode ? 'bg-white text-slate-900 shadow-sm' : 'bg-[#0b1324] text-slate-100';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const windDirCard = formatCardinalFr(snapshot.windPeakDirectionDeg.value);
  const leeDirCard =
    snapshot.windPeakDirectionDeg.value !== null
      ? formatCardinalFr((snapshot.windPeakDirectionDeg.value + 180) % 360)
      : 'N/D';

  const isSnowingNow = terrainZoneState.isPrecipitating;

  return (
    <section className={`rounded-xl border ${borderCls} ${panelCls} overflow-hidden`}>
      {/* Top toolbar */}
      <div className={`px-5 py-3.5 border-b ${borderCls} flex flex-wrap items-center justify-between gap-3`}>
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-500">
            <Mountain className="h-4 w-4" />
            <span>Carte 3D haute précision · Neige par versant &amp; limite T°</span>
          </div>
          <h3 className="text-base font-bold">
            Relief &amp; enneigement de {resort.name} ({resort.altitudeBase}–{resort.altitudePeak} m)
          </h3>
          <p className={`text-xs ${mutedCls}`}>
            {terrainZoneState.hasOfficialNorthSouth
              ? 'Épaisseur de neige interpolée sur les relevés officiels Nord/Sud par altitude et orientation des pentes. Cliquez sur une pente pour la sonder.'
              : terrainZoneState.hasAspectSynthesis
              ? 'Épaisseur de neige modulée sur les 8 orientations (solaire astronomique, redistribution vent et bilan 60 j recalé multi-modèles). Cliquez sur une pente pour la sonder.'
              : 'Épaisseur et régime thermique calculés directement depuis la grille multi-altitudes Open-Meteo et le relief MNT. Cliquez sur une pente pour la sonder.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Base Map selector */}
          <div className={`inline-flex rounded-lg border ${borderCls} overflow-hidden`}>
            <button
              type="button"
              onClick={() => setBaseLayer('topo')}
              className={`px-2.5 py-1.5 font-medium transition cursor-pointer ${
                baseLayer === 'topo'
                  ? 'bg-sky-600 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              Topo
            </button>
            <button
              type="button"
              onClick={() => setBaseLayer('satellite')}
              className={`px-2.5 py-1.5 font-medium transition cursor-pointer ${
                baseLayer === 'satellite'
                  ? 'bg-sky-600 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              Satellite
            </button>
          </div>

          {/* Zoning selector */}
          <div className={`inline-flex flex-wrap rounded-lg border ${borderCls} overflow-hidden`}>
            <button
              type="button"
              onClick={() => setZoneMode('snow_depth_aspect')}
              className={`px-2.5 py-1.5 font-medium flex items-center gap-1 transition cursor-pointer ${
                zoneMode === 'snow_depth_aspect'
                  ? 'bg-indigo-600 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Hauteur neige &amp; Orient.</span>
            </button>
            <button
              type="button"
              onClick={() => setZoneMode('lpn_zones')}
              className={`px-2.5 py-1.5 font-medium flex items-center gap-1 transition cursor-pointer ${
                zoneMode === 'lpn_zones'
                  ? 'bg-fuchsia-600 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <Snowflake className="h-3.5 w-3.5" />
              <span>Neige &amp; Limite T°</span>
            </button>
            <button
              type="button"
              onClick={() => setZoneMode('wind_zones')}
              className={`px-2.5 py-1.5 font-medium flex items-center gap-1 transition cursor-pointer ${
                zoneMode === 'wind_zones'
                  ? 'bg-amber-600 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <Wind className="h-3.5 w-3.5" />
              <span>Vent &amp; Congères</span>
            </button>
            <button
              type="button"
              onClick={() => setZoneMode('solar_zones')}
              className={`px-2.5 py-1.5 font-medium flex items-center gap-1 transition cursor-pointer ${
                zoneMode === 'solar_zones'
                  ? 'bg-yellow-600 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>Soleil / Ubac</span>
            </button>
            <button
              type="button"
              onClick={() => setZoneMode('gibs_modis')}
              className={`px-2.5 py-1.5 font-medium flex items-center gap-1 transition cursor-pointer ${
                zoneMode === 'gibs_modis'
                  ? 'bg-sky-700 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <Satellite className="h-3.5 w-3.5" />
              <span>NASA MODIS</span>
            </button>
            <button
              type="button"
              onClick={() => setZoneMode('none')}
              className={`px-2.5 py-1.5 font-medium transition cursor-pointer ${
                zoneMode === 'none'
                  ? 'bg-slate-700 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              Relief seul
            </button>
          </div>

          {zoneMode === 'gibs_modis' && (
            <button
              type="button"
              onClick={() => setGibsSensor((s) => (s === 'aqua' ? 'terra' : 'aqua'))}
              className={`px-2.5 py-1.5 rounded-lg border ${borderCls} text-xs font-medium cursor-pointer hover:border-sky-500`}
            >
              MODIS {gibsSensor === 'aqua' ? 'Aqua' : 'Terra'}
            </button>
          )}

          {/* Pistes & Remontées 3D overlay toggles */}
          <div className={`inline-flex items-center rounded-lg border ${borderCls} overflow-hidden`}>
            <button
              type="button"
              onClick={() => setShowPistes((v) => !v)}
              className={`px-2.5 py-1.5 font-medium flex items-center gap-1.5 transition cursor-pointer ${
                showPistes
                  ? 'bg-emerald-600 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <Route className="h-3.5 w-3.5" />
              <span>
                Pistes
                {snapshot.pistesData?.summary?.pistesCount
                  ? ` (${snapshot.pistesData.summary.pistesCount})`
                  : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowLifts((v) => !v)}
              className={`px-2.5 py-1.5 font-medium flex items-center gap-1.5 transition cursor-pointer ${
                showLifts
                  ? 'bg-amber-600 text-white'
                  : isLightMode
                  ? 'hover:bg-slate-100 text-slate-700'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <CableCar className="h-3.5 w-3.5" />
              <span>
                Remontées
                {snapshot.pistesData?.summary?.liftsCount
                  ? ` (${snapshot.pistesData.summary.liftsCount})`
                  : ''}
              </span>
            </button>
            {showLifts && (
              <button
                type="button"
                onClick={() => setShowLiftLabels((v) => !v)}
                className={`px-2.5 py-1.5 font-medium flex items-center gap-1.5 transition cursor-pointer border-l ${borderCls} ${
                  showLiftLabels
                    ? isLightMode
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-amber-500/20 text-amber-300'
                    : isLightMode
                    ? 'hover:bg-slate-100 text-slate-600'
                    : 'hover:bg-slate-800 text-slate-400'
                }`}
                title="Afficher ou masquer les noms et temps d'attente sur chaque ligne de remontée"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Attente</span>
              </button>
            )}
          </div>

          {showPistes && (
            <select
              value={pisteActivityFilter}
              onChange={(e) => setPisteActivityFilter(e.target.value as PisteActivityFilter)}
              aria-label="Filtrer les pistes par activité hivernale"
              className={`px-2.5 py-1.5 rounded-lg border ${borderCls} text-xs font-medium cursor-pointer ${
                isLightMode ? 'bg-white text-slate-800' : 'bg-slate-900 text-slate-100'
              }`}
            >
              <option value="all">Toutes activités</option>
              <option value="downhill">Ski alpin &amp; Snowpark</option>
              <option value="nordic">Ski de fond / Nordique</option>
              <option value="skitour_freeride">Rando &amp; Freeride</option>
              <option value="other">Luge &amp; Raquettes</option>
            </select>
          )}

          {(showPistes || showLifts) &&
            (snapshot.domainOperations.status === 'open' || snapshot.domainOperations.status === 'closed') && (
              <select
                value={pisteStatusFilter}
                onChange={(e) => setPisteStatusFilter(e.target.value as PisteStatusFilter)}
                aria-label="Filtrer par état d'ouverture sur la carte 3D"
                className={`px-2.5 py-1.5 rounded-lg border ${borderCls} text-xs font-medium cursor-pointer ${
                  isLightMode ? 'bg-white text-slate-800' : 'bg-slate-900 text-slate-100'
                }`}
              >
                <option value="all">Pistes : Toutes</option>
                <option value="open">Ouvertes uniquement</option>
                <option value="closed">Fermées uniquement</option>
              </select>
            )}

          {/* Exaggeration */}
          <label className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${borderCls} text-xs tabular-nums`}>
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            <span>×{exaggeration.toFixed(2)}</span>
            <input
              type="range"
              min="1"
              max="2"
              step="0.1"
              value={exaggeration}
              onChange={(e) => setExaggeration(Number(e.target.value))}
              className="w-14 accent-sky-500"
              aria-label="Exagération verticale du relief"
            />
          </label>

          <button
            type="button"
            onClick={handleResetView}
            className={`px-2.5 py-1.5 rounded-lg border ${borderCls} flex items-center gap-1 font-medium hover:border-sky-500 transition cursor-pointer`}
            title="Recentrer la vue 3D"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Recentrer</span>
          </button>
        </div>
      </div>

      {/* Bandeau synthétique du nivellement neige calibré (Haut / Milieu / Bas) synchronisé avec la carte 3D */}
      {(() => {
        const levels = [
          {
            key: 'base',
            label: 'Bas de station',
            alt: resort.altitudeBase,
            src: snapshot.calibratedSnow?.baseSource || (terrainZoneState.hasOfficialNorthSouth ? 'BRA massif' : 'Modèle + 60 j'),
          },
          {
            key: 'mid',
            label: 'Milieu de station',
            alt: resort.altitudeMid,
            src: snapshot.calibratedSnow?.midSource || (terrainZoneState.hasOfficialNorthSouth ? 'BRA massif' : 'Interpolé'),
          },
          {
            key: 'peak',
            label: 'Haut / Sommet',
            alt: resort.altitudePeak,
            src: snapshot.calibratedSnow?.peakSource || (terrainZoneState.hasOfficialNorthSouth ? 'BRA massif' : 'Modèle + 60 j'),
          },
        ];
        const snowlineM = snapshot.calibratedSnow?.snowlineEstM;
        return (
          <div
            className={`px-4 sm:px-5 py-2.5 border-b ${borderCls} flex flex-wrap items-center justify-between gap-2.5 text-xs tabular-nums ${
              isLightMode ? 'bg-sky-50/70' : 'bg-slate-900/75'
            }`}
          >
            <div className="grid grid-cols-3 gap-2 sm:gap-3 flex-1 min-w-[260px]">
              {levels.map((lv) => {
                const flatCm = computeLocalPixelSnowDepth(lv.alt, null, null).depthCm;
                const northCm = computeLocalPixelSnowDepth(lv.alt, 0, 28).depthCm;
                const southCm = computeLocalPixelSnowDepth(lv.alt, 180, 28).depthCm;
                const minAsp = Math.min(northCm, southCm);
                const maxAsp = Math.max(northCm, southCm);
                return (
                  <button
                    key={lv.key}
                    type="button"
                    onClick={() => onProbeAltitude?.(lv.alt)}
                    title={`Repérer l’altitude ${lv.alt} m (${lv.src})`}
                    className={`rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${
                      isLightMode
                        ? 'bg-white border-sky-200/80 hover:border-sky-400'
                        : 'bg-slate-950/70 border-slate-800 hover:border-sky-500/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-[10px] font-semibold uppercase tracking-wide ${mutedCls} truncate`}>
                        {lv.label}
                      </span>
                      <span className={`text-[10px] font-mono ${mutedCls}`}>{lv.alt} m</span>
                    </div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className={`text-sm sm:text-base font-extrabold font-mono ${flatCm > 0 ? 'text-sky-400' : mutedCls}`}>
                        {flatCm} cm
                      </span>
                      {maxAsp - minAsp >= 4 && (
                        <span className={`text-[10px] ${mutedCls} truncate hidden sm:inline`}>
                          S {southCm}–N {northCm}
                        </span>
                      )}
                    </div>
                    <div className={`text-[10px] ${mutedCls} truncate`}>{lv.src}</div>
                  </button>
                );
              })}
            </div>
            {snowlineM !== null && snowlineM !== undefined && (
              <div className={`text-[11px] ${mutedCls} shrink-0 flex flex-col items-end`}>
                <span className="font-semibold text-sky-400">
                  Limite neige continue ≈ {snowlineM} m
                </span>
                <span className="text-[10px]">
                  {snapshot.calibratedSnow?.anchorSummary || 'Synchronisé carte 3D'}
                </span>
              </div>
            )}
          </div>
        );
      })()}

      {/* 24h Snowfall & Temperature Time Scrubber */}
      {slots.length > 0 && (zoneMode === 'lpn_zones' || zoneMode === 'snow_depth_aspect') && (
        <div
          className={`px-5 py-2.5 border-b ${borderCls} flex flex-wrap items-center justify-between gap-2.5 text-xs ${
            isLightMode ? 'bg-slate-50/90' : 'bg-slate-900/60'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 font-semibold ${isSnowingNow ? 'text-fuchsia-400' : mutedCls}`}>
              <Clock className="h-3.5 w-3.5" />
              {isSnowingNow ? (
                <span>
                  Chutes actives ({terrainZoneState.activeSnowfallCm > 0 ? `${terrainZoneState.activeSnowfallCm} cm/h neige` : `${terrainZoneState.activePrecipMm} mm/h`}) · Limite Tw ≈ {activeLpn} m
                </span>
              ) : (
                <span>Temps sec sur ce créneau · Limite thermique Tw ≈ {activeLpn} m</span>
              )}
            </span>

            {!isSnowingNow && nextSnowSlotInfo && (
              <button
                type="button"
                onClick={() => {
                  setActiveSlotIdx(nextSnowSlotInfo.idx);
                  setZoneMode('lpn_zones');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white px-2.5 py-1 font-semibold transition cursor-pointer shadow-sm"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  Voir chute prévue ({nextSnowSlotInfo.slot.slotLabel}
                  {nextSnowSlotInfo.slot.snowfallCm ? ` · +${nextSnowSlotInfo.slot.snowfallCm} cm` : ''})
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto max-w-full pb-0.5 tabular-nums">
            <button
              type="button"
              onClick={() => setActiveSlotIdx(-1)}
              className={`shrink-0 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                activeSlotIdx === -1
                  ? 'bg-sky-600 border-sky-500 text-white'
                  : isLightMode
                  ? 'bg-white border-slate-200 text-slate-700 hover:border-sky-400'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-sky-500'
              }`}
            >
              Actuel
            </button>
            {slots.slice(0, 24).map((sl, idx) => {
              const hasSnow = (sl.snowfallCm ?? 0) > 0;
              const hasRain = !hasSnow && (sl.precipMm ?? 0) >= 0.1;
              const isSelected = activeSlotIdx === idx;
              return (
                <button
                  key={sl.isoTime}
                  type="button"
                  onClick={() => setActiveSlotIdx(idx)}
                  className={`shrink-0 px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${
                    isSelected
                      ? hasSnow
                        ? 'bg-fuchsia-600 border-fuchsia-500 text-white font-semibold'
                        : 'bg-sky-600 border-sky-500 text-white font-semibold'
                      : hasSnow
                      ? isLightMode
                        ? 'bg-fuchsia-50 border-fuchsia-300 text-fuchsia-800 hover:bg-fuchsia-100'
                        : 'bg-fuchsia-950/60 border-fuchsia-700/70 text-fuchsia-300 hover:border-fuchsia-500'
                      : isLightMode
                      ? 'bg-white border-slate-200 text-slate-600 hover:border-sky-400'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  {hasSnow && <Snowflake className="h-3 w-3 text-fuchsia-400" />}
                  {hasRain && <CloudRain className="h-3 w-3 text-sky-400" />}
                  <span>{sl.slotLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3D Map Canvas or honest fallback */}
      <div
        className={`relative h-[450px] sm:h-[530px] w-full ${
          isLightMode ? 'bg-slate-100' : 'bg-slate-900'
        }`}
      >
        {!webglSupported || mapError ? (
          <div
            className={`flex h-full flex-col items-center justify-center p-6 text-center space-y-2 ${
              isLightMode ? 'text-slate-700' : 'text-slate-300'
            }`}
          >
            <AlertTriangle className="h-8 w-8 text-amber-500" />
            <p className="text-sm font-semibold">
              {mapError || 'WebGL indisponible pour afficher le relief 3D MapLibre.'}
            </p>
            <p className={`text-xs max-w-md tabular-nums ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
              {resort.name} · Lat {resort.latitude.toFixed(4)}° · Lon {resort.longitude.toFixed(4)}° · {resort.altitudeBase}–{resort.altitudePeak} m
            </p>
          </div>
        ) : (
          <>
            <div ref={containerRef} className="h-full w-full" />
            {!styleReady && (
              <div
                className={`pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-medium ${
                  isLightMode ? 'bg-slate-100/80 text-slate-600' : 'bg-slate-900/75 text-slate-300'
                }`}
              >
                Chargement du relief topographique 3D…
              </div>
            )}
          </>
        )}

        {/* Click elevation, snow-depth & slope probe card (compact on-map HUD) */}
        {probePoint && (
          <div className="radar-hud-panel absolute top-3 left-3 z-10 max-w-xs sm:max-w-sm rounded-xl border border-amber-400/60 px-3.5 py-2.5 text-xs text-slate-100 backdrop-blur shadow-lg space-y-1.5">
            <div className="flex items-center justify-between gap-2 font-bold text-amber-300 tabular-nums">
              <span className="flex items-center gap-1.5 min-w-0">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {probePoint.elevationM} m
                  {probePoint.aspectDir
                    ? ` · ${probePoint.aspectDir} (${probePoint.aspectDeg}°)`
                    : ''}
                  {probePoint.slopeDeg !== null ? ` · Pente ${probePoint.slopeDeg}°` : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setProbePoint(null);
                  probeMarkerRef.current?.remove();
                  probeMarkerRef.current = null;
                }}
                className="text-slate-400 hover:text-white text-[11px] font-medium cursor-pointer shrink-0"
              >
                Fermer
              </button>
            </div>

            {probePoint.trailAnalysis && (
              <div className="rounded-lg bg-slate-900/90 border border-cyan-400/50 px-2.5 py-1.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-white text-xs min-w-0">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: probePoint.trailAnalysis.color }}
                    />
                    <span className="truncate">
                      {probePoint.trailAnalysis.ref ? `${probePoint.trailAnalysis.ref} · ` : ''}
                      {probePoint.trailAnalysis.name}
                    </span>
                  </span>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      probePoint.trailAnalysis.liveStatus === 'open'
                        ? 'text-emerald-400'
                        : probePoint.trailAnalysis.liveStatus === 'closed'
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {probePoint.trailAnalysis.liveStatus === 'open'
                      ? 'Ouverte'
                      : probePoint.trailAnalysis.liveStatus === 'closed'
                      ? 'Fermée'
                      : 'Statut N/P'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-x-2 tabular-nums">
                  <span>
                    {probePoint.trailAnalysis.subLabel}
                    {probePoint.trailAnalysis.totalLengthKm > 0
                      ? ` · ${probePoint.trailAnalysis.totalLengthKm} km`
                      : ''}
                    {probePoint.trailAnalysis.verticalDropM !== null
                      ? ` · ${probePoint.trailAnalysis.verticalDropM} m D-`
                      : ''}
                  </span>
                  {probePoint.trailAnalysis.bounds && (
                    <button
                      type="button"
                      onClick={() => handleFitTrailBounds(probePoint.trailAnalysis?.bounds)}
                      className="text-cyan-300 hover:text-cyan-200 font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Voir toute la piste
                    </button>
                  )}
                </div>
              </div>
            )}

            {probePoint.snowDepthCm !== null && (
              <div className="rounded-lg bg-slate-900/75 border border-sky-500/40 px-2.5 py-1.5 flex items-center justify-between gap-3 tabular-nums">
                <div>
                  <div className="text-[10px] text-sky-300 font-medium">Hauteur neige sur cette zone</div>
                  <div className="text-[10px] text-slate-400">{probePoint.snowDepthSource}</div>
                </div>
                <div className="text-base font-extrabold text-white shrink-0">
                  {probePoint.snowDepthCm} cm
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums text-xs">
              <span>
                T° :{' '}
                <strong>
                  {probePoint.tempC !== null
                    ? `${probePoint.tempC > 0 ? '+' : ''}${probePoint.tempC}°C`
                    : 'N/D'}
                </strong>
              </span>
              <span>
                Tw :{' '}
                <strong>
                  {probePoint.wetBulbC !== null
                    ? `${probePoint.wetBulbC > 0 ? '+' : ''}${probePoint.wetBulbC}°C`
                    : 'N/D'}
                </strong>
              </span>
              <span>
                Ressenti :{' '}
                <strong>
                  {probePoint.windChillC !== null ? `${probePoint.windChillC}°C` : 'N/D'}
                </strong>
              </span>
              {probePoint.sunHours !== null && (
                <span>
                  Soleil : <strong>{probePoint.sunHours} h/j</strong>
                </span>
              )}
            </div>

            <div
              className={`text-xs font-semibold ${
                probePoint.precipTone === 'snow'
                  ? 'text-fuchsia-300'
                  : probePoint.precipTone === 'mixed'
                  ? 'text-amber-300'
                  : probePoint.precipTone === 'rain'
                  ? 'text-red-300'
                  : 'text-cyan-200'
              }`}
            >
              {probePoint.precipStatusLabel}
            </div>
            {!probePoint.trailAnalysis && (
              <>
                <div className="text-xs text-slate-300">{probePoint.zoneLabel}</div>
                <div className="text-xs text-slate-300">{probePoint.windRelationLabel}</div>
                <div className="text-xs text-emerald-300">{probePoint.groundHolding}</div>
              </>
            )}
          </div>
        )}

        {/* Clear Visual Zoning Legend bar */}
        <div className="radar-hud-panel absolute bottom-3 right-3 z-10 max-w-[92%] rounded-xl border border-slate-700/80 text-slate-100 px-3.5 py-2 text-xs flex flex-wrap items-center gap-3 backdrop-blur shadow-lg tabular-nums">
          {zoneMode === 'snow_depth_aspect' ? (
            <>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-sky-200" />
                <span>2–20 cm</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-sky-400" />
                <span>20–50 cm</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-blue-600" />
                <span>50–100 cm</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-indigo-600" />
                <span>100–150 cm</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-purple-600" />
                <span>&gt; 150 cm</span>
              </span>
              <span className="text-slate-300">Courbes blanches tous les 50 cm</span>
              {isSnowingNow && (
                <span className="flex items-center gap-1.5 text-fuchsia-300 font-semibold">
                  <span className="inline-block h-3 w-3 rounded-sm bg-fuchsia-400 border border-white" />
                  <span>Ligne magenta = limite neige active (Tw ≈ 0,8°C)</span>
                </span>
              )}
            </>
          ) : zoneMode === 'lpn_zones' ? (
            isSnowingNow ? (
              <>
                <span className="flex items-center gap-1.5 font-semibold text-fuchsia-200">
                  <span className="inline-block h-3 w-3 rounded-sm bg-fuchsia-600 border border-cyan-300" />
                  <span>Poudreuse froide (T° &le; -3°C)</span>
                </span>
                <span className="flex items-center gap-1.5 font-semibold text-fuchsia-300">
                  <span className="inline-block h-3 w-3 rounded-sm bg-fuchsia-400" />
                  <span>Neige qui tombe (Tw &le; 0,4°C)</span>
                </span>
                <span className="flex items-center gap-1.5 text-orange-300">
                  <span className="inline-block h-3 w-3 rounded-sm bg-orange-500 border border-white" />
                  <span>Limite neige / mouillée (Tw 0,4–1,5°C · LPN ~{activeLpn} m)</span>
                </span>
                <span className="flex items-center gap-1.5 text-red-300">
                  <span className="inline-block h-3 w-3 rounded-sm bg-red-500/85" />
                  <span>Pluie (Tw &gt; 1,5°C)</span>
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-sm bg-sky-200 border border-cyan-400" />
                  <span>Gel sec (T° &le; -3°C · Iso {activeIso0} m)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-sm bg-sky-500" />
                  <span>Gel / tenue (-3 à 0°C)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-sm bg-indigo-500 border border-orange-400" />
                  <span>Transition LPN (Tw &le; 0,8°C · ~{activeLpn} m)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-sm bg-red-500/80" />
                  <span>Fonte / doux (Tw &gt; 0,8°C)</span>
                </span>
              </>
            )
          ) : zoneMode === 'wind_zones' ? (
            <>
              <span className="text-sky-300 font-semibold">
                Vent sommet : {windDirCard} ({snapshot.windPeakSpeed.value ?? 'N/D'} km/h)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-amber-500" />
                <span>Sous le vent ({leeDirCard}) · accumulation</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-sky-400" />
                <span>Au vent ({windDirCard}) · neige durcie / décapée</span>
              </span>
            </>
          ) : zoneMode === 'solar_zones' ? (
            <>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-blue-600" />
                <span>Ubac / Ombragé (&lt; 2h30) · neige froide</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-emerald-400" />
                <span>Exposition modérée (2h30–5h)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-sm bg-yellow-400" />
                <span>Adret / Ensoleillé (&gt; 5h) · transformation</span>
              </span>
            </>
          ) : zoneMode === 'gibs_modis' ? (
            <>
              <span>NASA GIBS MODIS NDSI ({gibsSensor === 'aqua' ? 'Aqua' : 'Terra'} · J-2)</span>
              <span className="text-slate-400">Couverture neigeuse optique réelle (sensible aux nuages)</span>
            </>
          ) : (
            <span>Relief Terrarium Mapterhorn · Altitudes en mètres</span>
          )}
          {(showPistes || showLifts) && (
            <span className="flex flex-wrap items-center gap-2 border-l border-slate-700 pl-3 text-[11px] text-slate-200">
              {showPistes && (
                <>
                  <span className="flex items-center gap-1"><span className="inline-block h-1 w-3 bg-green-500" /> Verte</span>
                  <span className="flex items-center gap-1"><span className="inline-block h-1 w-3 bg-blue-600" /> Bleue</span>
                  <span className="flex items-center gap-1"><span className="inline-block h-1 w-3 bg-red-500" /> Rouge</span>
                  <span className="flex items-center gap-1"><span className="inline-block h-1 w-3 bg-slate-950 border border-slate-500" /> Noire</span>
                  <span className="flex items-center gap-1"><span className="inline-block h-1 w-3 bg-cyan-400" /> Fond</span>
                  <span className="flex items-center gap-1"><span className="inline-block h-1 w-3 bg-purple-400" /> Rando</span>
                </>
              )}
              {showLifts && (
                <span className="flex flex-wrap items-center gap-2 text-amber-300">
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-1.5 w-3.5 rounded-full bg-amber-400 border border-slate-900" /> Télésiège/Téléski
                  </span>
                  <span className="flex items-center gap-1 text-sky-300">
                    <span className="inline-block h-1.5 w-3.5 rounded-full bg-sky-400 border border-slate-900" /> Télécabine/TPH
                  </span>
                  <span className="flex items-center gap-1 text-emerald-300">
                    <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> 0–5 min
                  </span>
                  <span className="flex items-center gap-1 text-orange-300">
                    <span className="inline-block h-2 w-2 rounded-full bg-orange-500" /> 6–14 min
                  </span>
                  <span className="flex items-center gap-1 text-rose-300">
                    <span className="inline-block h-2 w-2 rounded-full bg-rose-500" /> 15+ min
                  </span>
                </span>
              )}
              {(snapshot.domainOperations.status === 'open' || snapshot.domainOperations.status === 'closed') && (
                <span className="text-slate-400">· Trait atténué = fermée</span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Interactive Lift Lines & Real Wait-Times Board */}
      {showLifts && liftDirectoryRows.length > 0 && (
        <MountainLiftWaitBoard
          rows={liftDirectoryRows}
          waitsByLift={waitsByLift}
          windowMinutes={waitWindowMinutes}
          isLightMode={isLightMode}
          loadingWaits={loadingLiftWaits}
          submittingLift={submittingLift}
          reportFeedback={waitReportFeedback}
          onRefreshWaits={refreshLiftWaits}
          onFocusLift={handleFocusLiftRow}
          onReportWait={handleSubmitLiftWait}
        />
      )}

      {/* Full Consolidated Confirmed Piste / Lift Telemetry Panel */}
      {probePoint?.trailAnalysis && (() => {
        const trail = probePoint.trailAnalysis;
        const subSurfaceCls = isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/75 border-slate-800';
        const statusText =
          trail.liveStatus === 'open'
            ? '● Ouverte'
            : trail.liveStatus === 'closed'
            ? '● Fermée'
            : 'Statut exploitant non publié';
        const statusCls =
          trail.liveStatus === 'open'
            ? 'text-emerald-500'
            : trail.liveStatus === 'closed'
            ? 'text-rose-500'
            : mutedCls;

        const equipmentParts: string[] = [];
        if (trail.groomingLabel) equipmentParts.push(`Préparation : ${trail.groomingLabel}`);
        if (trail.snowmaking) equipmentParts.push('Neige de culture (canons)');
        if (trail.lit) equipmentParts.push('Piste éclairée');
        if (trail.oneway) equipmentParts.push('Sens unique (descente)');
        if (trail.widthM) equipmentParts.push(`Largeur ~${trail.widthM} m`);
        if (trail.surface) equipmentParts.push(`Surface : ${trail.surface}`);
        if (trail.capacity) equipmentParts.push(`Débit : ${trail.capacity} pers/h`);
        if (trail.operator) equipmentParts.push(`Exploitant : ${trail.operator}`);

        return (
          <div className={`border-t ${borderCls} px-5 py-4 space-y-4`}>
            {/* Top header row: Identity, status, consolidated coverage & actions */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-500">
                    <Crosshair className="h-3.5 w-3.5" />
                    <span>{trail.kind === 'lift' ? 'Remontée sélectionnée' : 'Piste avérée · Analyse complète'}</span>
                  </span>
                  <span aria-hidden="true" className={mutedCls}>·</span>
                  <span className={`font-semibold ${statusCls}`}>{statusText}</span>
                  <span aria-hidden="true" className={mutedCls}>·</span>
                  <span className={mutedCls}>{trail.statusSource}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className="inline-block h-3.5 w-3.5 rounded-sm shrink-0 border border-white/20"
                    style={{ backgroundColor: trail.color }}
                  />
                  <h4 className="text-base md:text-lg font-bold tracking-tight">
                    {trail.ref ? `${trail.ref} — ` : ''}
                    {trail.name}
                  </h4>
                  <span className={`text-xs font-medium ${mutedCls}`}>
                    {trail.subLabel}
                    {trail.segmentCount > 1 ? ` · ${trail.segmentCount} tronçons reliés` : ''}
                    {trail.isAreaZone ? ' · Zone large' : ''}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs shrink-0">
                {trail.bounds && (
                  <button
                    type="button"
                    onClick={() => handleFitTrailBounds(trail.bounds)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap ${
                      isLightMode
                        ? 'border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100'
                        : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                    }`}
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Centrer sur la piste</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setProbePoint(null);
                    probeMarkerRef.current?.remove();
                    probeMarkerRef.current = null;
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium transition cursor-pointer ${borderCls} ${
                    isLightMode ? 'hover:bg-slate-100 text-slate-700' : 'hover:bg-slate-800 text-slate-300'
                  }`}
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Fermer</span>
                </button>
              </div>
            </div>

            {/* 4 Primary Consolidated Telemetry Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
              <div className={`rounded-lg border p-3 ${subSurfaceCls}`}>
                <div className={`text-[11px] font-sans font-medium ${mutedCls}`}>Longueur totale tracée</div>
                <div className="text-lg font-bold mt-0.5">
                  {trail.totalLengthKm > 0 ? `${trail.totalLengthKm.toFixed(2)} km` : 'N/D'}
                </div>
                <div className={`text-[11px] font-sans ${mutedCls}`}>
                  {trail.segmentCount > 1 && trail.clickedSegmentLengthKm
                    ? `Tronçon cliqué : ${trail.clickedSegmentLengthKm} km`
                    : 'Tracé complet consolidé'}
                </div>
              </div>

              <div className={`rounded-lg border p-3 ${subSurfaceCls}`}>
                <div className={`text-[11px] font-sans font-medium ${mutedCls}`}>Dénivelé &amp; altitudes</div>
                <div className="text-lg font-bold mt-0.5">
                  {trail.verticalDropM !== null ? `${trail.verticalDropM} m` : 'N/D'}
                </div>
                <div className={`text-[11px] font-sans ${mutedCls}`}>
                  {trail.topM !== null && trail.bottomM !== null
                    ? `${trail.topM} m → ${trail.bottomM} m`
                    : `Zone cliquée : ${probePoint.elevationM} m`}
                </div>
              </div>

              <div className={`rounded-lg border p-3 ${subSurfaceCls}`}>
                <div className={`text-[11px] font-sans font-medium ${mutedCls}`}>Pente moyenne / max</div>
                <div className="text-lg font-bold mt-0.5">
                  {trail.avgSlopePct !== null ? `${trail.avgSlopePct}%` : probePoint.slopeDeg !== null ? `${probePoint.slopeDeg}° ici` : 'N/D'}
                  {trail.avgSlopeDeg !== null && (
                    <span className={`text-xs font-normal ml-1 ${mutedCls}`}>({trail.avgSlopeDeg}°)</span>
                  )}
                </div>
                <div className={`text-[11px] font-sans ${mutedCls}`}>
                  {trail.maxSlopePct !== null
                    ? `Passage raide max ~${trail.maxSlopePct}% (${trail.maxSlopeDeg}°)`
                    : 'Calculée sur le relief MNT'}
                </div>
              </div>

              <div className={`rounded-lg border p-3 ${subSurfaceCls}`}>
                <div className={`text-[11px] font-sans font-medium ${mutedCls}`}>Versant &amp; zone cliquée</div>
                <div className="text-base font-bold mt-0.5 truncate">
                  {trail.dominantAspectDir || (probePoint.aspectDir ? `Face ${probePoint.aspectDir}` : 'Mixte')}
                </div>
                <div className={`text-[11px] font-sans truncate ${mutedCls}`}>
                  {trail.clickedZonePositionLabel || `Altitude ${probePoint.elevationM} m`}
                  {trail.clickedZoneProgressPct !== null && trail.kind === 'piste'
                    ? ` (${trail.clickedZoneProgressPct}% descente)`
                    : ''}
                </div>
              </div>
            </div>

            {/* 3-Zone Elevation Profile: Top -> Clicked Zone -> Bottom */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs tabular-nums">
              {trail.topMetrics && (
                <div className={`rounded-lg border p-3 space-y-1.5 ${subSurfaceCls}`}>
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span>{trail.topMetrics.label}</span>
                    <span className="font-mono">{trail.topMetrics.altitudeM} m</span>
                  </div>
                  <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 ${mutedCls}`}>
                    <span>
                      Neige : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{trail.topMetrics.snowDepthCm} cm</strong>
                    </span>
                    <span>
                      T° : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{trail.topMetrics.tempC > 0 ? `+${trail.topMetrics.tempC}` : trail.topMetrics.tempC}°C</strong>
                    </span>
                    <span>Tw : {trail.topMetrics.wetBulbC > 0 ? `+${trail.topMetrics.wetBulbC}` : trail.topMetrics.wetBulbC}°C</span>
                  </div>
                </div>
              )}

              <div className={`rounded-lg border p-3 space-y-1.5 ${isLightMode ? 'bg-amber-50/70 border-amber-300' : 'bg-amber-950/20 border-amber-500/45'}`}>
                <div className="flex items-center justify-between gap-2 font-semibold text-amber-500">
                  <span>Zone cliquée (direct)</span>
                  <span className="font-mono">{probePoint.elevationM} m</span>
                </div>
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 ${mutedCls}`}>
                  {probePoint.snowDepthCm !== null && (
                    <span>
                      Neige : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{probePoint.snowDepthCm} cm</strong>
                    </span>
                  )}
                  {probePoint.tempC !== null && (
                    <span>
                      T° : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{probePoint.tempC > 0 ? `+${probePoint.tempC}` : probePoint.tempC}°C</strong>
                    </span>
                  )}
                  {probePoint.slopeDeg !== null && <span>Pente : {probePoint.slopeDeg}°</span>}
                  {probePoint.sunHours !== null && <span>Soleil : {probePoint.sunHours} h/j</span>}
                </div>
                <div className="text-[11px] font-medium text-emerald-500">{probePoint.groundHolding}</div>
              </div>

              {trail.bottomMetrics && (
                <div className={`rounded-lg border p-3 space-y-1.5 ${subSurfaceCls}`}>
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span>{trail.bottomMetrics.label}</span>
                    <span className="font-mono">{trail.bottomMetrics.altitudeM} m</span>
                  </div>
                  <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 ${mutedCls}`}>
                    <span>
                      Neige : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{trail.bottomMetrics.snowDepthCm} cm</strong>
                    </span>
                    <span>
                      T° : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{trail.bottomMetrics.tempC > 0 ? `+${trail.bottomMetrics.tempC}` : trail.bottomMetrics.tempC}°C</strong>
                    </span>
                    <span>Tw : {trail.bottomMetrics.wetBulbC > 0 ? `+${trail.bottomMetrics.wetBulbC}` : trail.bottomMetrics.wetBulbC}°C</span>
                  </div>
                </div>
              )}
            </div>

            {/* Snow / LPN diagnostic + Technical equipment + Serving Lifts */}
            <div className={`pt-3 border-t ${borderCls} grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs`}>
              <div className="space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5">
                  <Compass className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                  <span>Conditions &amp; technique de la piste</span>
                </div>
                <p className={`leading-relaxed ${mutedCls}`}>{trail.lpnDiagnostic}</p>
                <p className={`leading-relaxed ${mutedCls}`}>{probePoint.windRelationLabel}</p>
                {equipmentParts.length > 0 && (
                  <p className="font-medium leading-relaxed">{equipmentParts.join(' · ')}</p>
                )}
                {trail.description && (
                  <p className={`italic ${mutedCls}`}>{trail.description}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5">
                  <ArrowDownRight className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span>
                    {trail.kind === 'piste'
                      ? 'Remontées mécaniques desservant cette piste'
                      : 'Appareil & desserte du secteur'}
                  </span>
                </div>
                {trail.kind === 'lift' && (() => {
                  const liftWait = resolveLiftWaitForDisplay({
                    liftName: trail.name,
                    liveStatus: trail.liveStatus,
                    statusDetail: trail.statusDetail,
                    officialWaitMin: trail.officialWaitMin,
                    waitsByLift,
                  });
                  const liftSpecs = [
                    trail.hours ? `Horaires : ${trail.hours}` : null,
                    trail.durationMin !== null ? `Trajet : ~${trail.durationMin} min` : null,
                    trail.capacity !== null ? `Débit : ${trail.capacity.toLocaleString('fr-FR')} p/h` : null,
                    trail.occupancy !== null ? `${trail.occupancy} places` : null,
                    trail.bubble ? 'Bulle' : null,
                    trail.heating ? 'Chauffé' : null,
                    trail.operator ? trail.operator : null,
                  ].filter(Boolean);
                  return (
                    <div className={`rounded-lg border p-3 space-y-2.5 ${subSurfaceCls}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-amber-400" />
                            <span>Temps d’attente en file</span>
                          </div>
                          <div className={`text-[11px] ${mutedCls}`}>
                            {formatLiftStatusDetailFr(trail.liveStatus, trail.statusDetail)}
                            {liftWait.source === 'official'
                              ? ' · Capteur officiel'
                              : liftWait.source === 'community' && liftWait.latestAt
                              ? ` · Signalé ${formatLiftWaitAgeFr(liftWait.latestAt)} (${liftWait.reportCount} avis)`
                              : ' · Aucune attente signalée (< 90 min)'}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-sm font-bold tabular-nums ${liftWait.badgeTextCls}`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          <span>{liftWait.shortLabel}</span>
                        </span>
                      </div>
                      {liftSpecs.length > 0 && (
                        <div className={`text-[11px] font-medium ${mutedCls}`}>{liftSpecs.join(' · ')}</div>
                      )}
                      <LiftWaitQuickReporter
                        liftName={trail.name}
                        isLightMode={isLightMode}
                        submitting={submittingLift === trail.name}
                        feedback={
                          waitReportFeedback && waitReportFeedback.liftName === trail.name
                            ? { type: waitReportFeedback.type, text: waitReportFeedback.text }
                            : null
                        }
                        onReport={handleSubmitLiftWait}
                      />
                    </div>
                  );
                })()}
                {trail.servingLifts.length > 0 ? (
                  <div className="space-y-1 tabular-nums">
                    {trail.servingLifts.map((sl) => {
                      const slWait = resolveLiftWaitForDisplay({
                        liftName: sl.name,
                        liveStatus: sl.status,
                        statusDetail: sl.statusDetail,
                        officialWaitMin: sl.officialWaitMin,
                        waitsByLift,
                      });
                      return (
                        <div
                          key={sl.name}
                          className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 ${subSurfaceCls}`}
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-semibold">{sl.name}</span>
                            <span className={`ml-1.5 ${mutedCls}`}>
                              · {sl.typeLabel} · {sl.role}
                              {sl.hours ? ` · ${sl.hours}` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-bold ${slWait.badgeTextCls}`}
                            >
                              <Clock className="h-2.5 w-2.5" />
                              {slWait.shortLabel}
                            </span>
                            <span
                              className={`font-semibold ${
                                sl.status === 'open'
                                  ? 'text-emerald-500'
                                  : sl.status === 'closed'
                                  ? 'text-rose-500'
                                  : mutedCls
                              }`}
                            >
                              {formatLiftStatusDetailFr(sl.status, sl.statusDetail)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  trail.kind !== 'lift' && (
                    <p className={mutedCls}>
                      Aucune remontée nommée cartographiée à moins de 420 m du tracé. Cliquez sur une autre zone de la piste pour mettre à jour ce sondage.
                    </p>
                  )
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
};
