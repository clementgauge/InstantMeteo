import type { MountainTelemetrySnapshot } from '../types/mountain';
import { azimuthToAspectDir, computeWindChillC, formatCardinalFr } from './mountainSolarWind';
import { resolveOsmTrailStatus } from './trailStatusMatcher';

export interface GeoCoord {
  lng: number;
  lat: number;
}

export interface ServingLiftInfo {
  name: string;
  typeLabel: string;
  status: 'open' | 'closed' | 'unknown';
  statusDetail?: string | null;
  hours?: string | null;
  officialWaitMin?: number | null;
  durationMin?: number | null;
  role: 'départ (haut)' | 'retour (bas)' | 'accès';
  distanceM: number;
}

export interface ZoneMetricSummary {
  label: string;
  altitudeM: number;
  tempC: number;
  wetBulbC: number;
  windChillC: number | null;
  snowDepthCm: number;
}

export interface ConsolidatedTrailAnalysis {
  kind: 'piste' | 'lift';
  canonicalKey: string;
  name: string;
  ref: string | null;
  isVerifiedNamed: boolean;
  subLabel: string;
  activity: string;
  activityLabel: string;
  difficultyLabel: string;
  color: string;
  liveStatus: 'open' | 'closed' | 'unknown';
  statusSource: string;
  // Geometry & consolidation across ALL zones/segments of this piste
  segmentCount: number;
  clickedSegmentLengthKm: number | null;
  totalLengthKm: number;
  isAreaZone: boolean;
  bottomM: number | null;
  topM: number | null;
  verticalDropM: number | null;
  avgSlopePct: number | null;
  avgSlopeDeg: number | null;
  maxSlopeDeg: number | null;
  maxSlopePct: number | null;
  dominantAspectDir: string | null;
  dominantAspectDeg: number | null;
  clickedZonePositionLabel: string | null;
  clickedZoneProgressPct: number | null;
  // Equipment & OSM metadata
  groomingLabel: string | null;
  snowmaking: boolean;
  lit: boolean;
  oneway: boolean;
  widthM: number | null;
  surface: string | null;
  operator: string | null;
  description: string | null;
  capacity: number | null; // for lifts
  occupancy: number | null; // seats/passengers per carrier
  durationMin: number | null; // OSM aerialway:duration
  bubble: boolean;
  heating: boolean;
  hours: string | null;
  statusDetail: string | null;
  officialWaitMin: number | null;
  // Thermal & snow zones along the piste (Top vs Clicked vs Bottom)
  topMetrics: ZoneMetricSummary | null;
  bottomMetrics: ZoneMetricSummary | null;
  lpnDiagnostic: string;
  servingLifts: ServingLiftInfo[];
  bounds: [[number, number], [number, number]] | null;
  highlightedFeatures: any[];
}

export function haversineMeters(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function extractFeatureCoordRings(feature: any): Array<Array<[number, number]>> {
  const geom = feature?.geometry;
  if (!geom || !geom.coordinates) return [];
  if (geom.type === 'LineString') {
    return [geom.coordinates as Array<[number, number]>];
  }
  if (geom.type === 'MultiLineString') {
    return geom.coordinates as Array<Array<[number, number]>>;
  }
  if (geom.type === 'Polygon') {
    return Array.isArray(geom.coordinates?.[0]) ? [geom.coordinates[0] as Array<[number, number]>] : [];
  }
  return [];
}

function pointInRing(lng: number, lat: number, ring: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distPointToSegmentMeters(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const cosLat = Math.cos((py * Math.PI) / 180);
  const scaleX = 111320 * Math.max(0.2, cosLat);
  const scaleY = 111320;
  const rx = (px - ax) * scaleX;
  const ry = (py - ay) * scaleY;
  const sx = (bx - ax) * scaleX;
  const sy = (by - ay) * scaleY;
  const lenSq = sx * sx + sy * sy;
  if (lenSq <= 1e-6) return Math.hypot(rx, ry);
  const t = Math.max(0, Math.min(1, (rx * sx + ry * sy) / lenSq));
  const cx = rx - t * sx;
  const cy = ry - t * sy;
  return Math.hypot(cx, cy);
}

export function distanceToFeatureMeters(feature: any, lng: number, lat: number): number {
  const geomType = feature?.geometry?.type;
  const rings = extractFeatureCoordRings(feature);
  if (rings.length === 0) return Infinity;
  if (geomType === 'Polygon' && pointInRing(lng, lat, rings[0])) {
    return 0;
  }
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const d = distPointToSegmentMeters(
        lng,
        lat,
        ring[i - 1][0],
        ring[i - 1][1],
        ring[i][0],
        ring[i][1]
      );
      if (d < best) best = d;
    }
  }
  return best;
}

export function buildTrailCanonicalKey(props: Record<string, any>, kind: 'piste' | 'lift'): string {
  const name = String(props.name || '').trim().toLowerCase();
  const ref = props.ref ? String(props.ref).trim().toLowerCase() : '';
  const relId = props.relationId ? String(props.relationId) : '';
  const act = String(props.activity || (kind === 'lift' ? 'lift' : 'downhill')).toLowerCase();
  const isNamed = props.isNamed !== false && Boolean(props.name || props.ref);

  if (kind === 'lift') {
    return isNamed ? `lift::${name || ref}` : `lift::id::${props.id || Math.random()}`;
  }
  if (relId) {
    return `piste::rel::${relId}`;
  }
  if (isNamed && name) {
    return `piste::${name}::${act}`;
  }
  return `piste::id::${props.id || Math.random()}`;
}

export interface TerrainSamplers {
  queryElevation: (lng: number, lat: number) => number | null;
  sampleTempC: (altM: number) => number;
  sampleTwC: (altM: number) => number;
  sampleSnowDepthCm: (altM: number, aspectDeg: number | null, slopeDeg: number | null) => number;
  lpnM: number;
  iso0M: number;
  windSpeedKmh: number | null;
}

export function buildConsolidatedTrailAnalysis(params: {
  clickedFeature: any;
  kind: 'piste' | 'lift';
  clickedElevationM: number;
  clickedLngLat: GeoCoord;
  snapshot: MountainTelemetrySnapshot;
  samplers: TerrainSamplers;
}): ConsolidatedTrailAnalysis {
  const { clickedFeature, kind, clickedElevationM, snapshot, samplers } = params;
  const props = (clickedFeature?.properties || {}) as Record<string, any>;
  const fName = String(props.name || (kind === 'lift' ? 'Remontée mécanique' : 'Piste'));
  const canonicalKey = buildTrailCanonicalKey(props, kind);

  const allSourceFeatures =
    kind === 'lift'
      ? snapshot.pistesData?.liftsGeoJson?.features || []
      : snapshot.pistesData?.pistesGeoJson?.features || [];

  const isNamed = props.isNamed !== false;

  // Consolidate every segment/zone belonging to this same confirmed piste (or lift)
  let matchingFeatures = allSourceFeatures.filter((f: any) => {
    const fp = f?.properties || {};
    if (isNamed || props.relationId) {
      return buildTrailCanonicalKey(fp, kind) === canonicalKey;
    }
    return String(fp.id) === String(props.id);
  });

  if (matchingFeatures.length === 0 && clickedFeature) {
    matchingFeatures = [clickedFeature];
  }

  // Merge tags & lengths across all consolidated segments
  let totalLengthKm = 0;
  let snowmaking = Boolean(props.snowmaking);
  let lit = Boolean(props.lit);
  let oneway = Boolean(props.oneway);
  let isAreaZone = Boolean(props.isArea || clickedFeature?.geometry?.type === 'Polygon');
  let groomingLabel: string | null = props.groomingLabel ? String(props.groomingLabel) : null;
  let widthM: number | null = typeof props.widthM === 'number' && props.widthM > 0 ? props.widthM : null;
  let surface: string | null = props.surface ? String(props.surface) : null;
  let operator: string | null = props.operator ? String(props.operator) : null;
  let description: string | null = props.description ? String(props.description) : null;
  let capacity: number | null = typeof props.capacity === 'number' ? props.capacity : null;
  let occupancy: number | null = typeof props.occupancy === 'number' ? props.occupancy : null;
  let durationMin: number | null = typeof props.durationMin === 'number' ? props.durationMin : null;
  let bubble = Boolean(props.bubble);
  let heating = Boolean(props.heating);
  let osmHours: string | null = props.openingHours ? String(props.openingHours) : null;
  let ref: string | null = props.ref ? String(props.ref) : null;
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  // Also sample DEM elevations & slopes across all vertices of all matching features
  let demMinElev = Infinity;
  let demMaxElev = -Infinity;
  let topCoord: [number, number] | null = null;
  let bottomCoord: [number, number] | null = null;
  let maxSegSlopeDeg = 0;
  let sumSinAz = 0;
  let sumCosAz = 0;
  let azWeightSum = 0;

  for (const feat of matchingFeatures) {
    const fp = feat?.properties || {};
    if (typeof fp.lengthKm === 'number' && Number.isFinite(fp.lengthKm)) {
      totalLengthKm += fp.lengthKm;
    }
    snowmaking = snowmaking || Boolean(fp.snowmaking);
    lit = lit || Boolean(fp.lit);
    oneway = oneway || Boolean(fp.oneway);
    isAreaZone = isAreaZone || Boolean(fp.isArea || feat?.geometry?.type === 'Polygon');
    if (!groomingLabel && fp.groomingLabel) groomingLabel = String(fp.groomingLabel);
    if (widthM === null && typeof fp.widthM === 'number' && fp.widthM > 0) widthM = fp.widthM;
    if (!surface && fp.surface) surface = String(fp.surface);
    if (!operator && fp.operator) operator = String(fp.operator);
    if (!description && fp.description) description = String(fp.description);
    if (capacity === null && typeof fp.capacity === 'number') capacity = fp.capacity;
    if (occupancy === null && typeof fp.occupancy === 'number') occupancy = fp.occupancy;
    if (durationMin === null && typeof fp.durationMin === 'number') durationMin = fp.durationMin;
    bubble = bubble || Boolean(fp.bubble);
    heating = heating || Boolean(fp.heating);
    if (!osmHours && fp.openingHours) osmHours = String(fp.openingHours);
    if (!ref && fp.ref) ref = String(fp.ref);

    const rings = extractFeatureCoordRings(feat);
    for (const ring of rings) {
      let prevPt: [number, number] | null = null;
      let prevElev: number | null = null;

      // Subsample dense rings reasonably (~max 60 DEM queries per ring)
      const step = ring.length > 60 ? Math.ceil(ring.length / 60) : 1;
      for (let i = 0; i < ring.length; i++) {
        const [lng, lat] = ring[i];
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;

        if (i % step !== 0 && i !== ring.length - 1) continue;
        const elev = samplers.queryElevation(lng, lat);
        if (elev === null || !Number.isFinite(elev)) {
          prevPt = [lng, lat];
          prevElev = null;
          continue;
        }
        const rounded = Math.max(0, Math.round(elev));
        if (rounded < demMinElev) {
          demMinElev = rounded;
          bottomCoord = [lng, lat];
        }
        if (rounded > demMaxElev) {
          demMaxElev = rounded;
          topCoord = [lng, lat];
        }

        if (prevPt && prevElev !== null) {
          const horizM = haversineMeters(prevPt[0], prevPt[1], lng, lat);
          if (horizM >= 18) {
            const dz = rounded - prevElev;
            const segSlope = (Math.atan(Math.abs(dz) / horizM) * 180) / Math.PI;
            if (segSlope <= 60 && segSlope > maxSegSlopeDeg) {
              maxSegSlopeDeg = segSlope;
            }
            // Downhill vector azimuth points from higher point toward lower point
            if (Math.abs(dz) >= 3) {
              const fromPt = dz < 0 ? prevPt : [lng, lat];
              const toPt = dz < 0 ? [lng, lat] : prevPt;
              const cosLat = Math.cos(((fromPt[1] + toPt[1]) * 0.5 * Math.PI) / 180);
              const dx = (toPt[0] - fromPt[0]) * cosLat;
              const dy = toPt[1] - fromPt[1];
              const azRad = Math.atan2(dx, dy);
              const w = Math.abs(dz);
              sumSinAz += Math.sin(azRad) * w;
              sumCosAz += Math.cos(azRad) * w;
              azWeightSum += w;
            }
          }
        }
        prevPt = [lng, lat];
        prevElev = rounded;
      }
    }
  }

  totalLengthKm = Number(totalLengthKm.toFixed(2));

  const resolved = resolveOsmTrailStatus(
    fName,
    kind,
    snapshot.domainOperations,
    props.activity ? String(props.activity) : undefined,
    ref
  );

  // Prefer official LiftRadar top/bottom if available, else fall back to 3D DEM sampled endpoints
  let bottomM =
    typeof resolved.bottomM === 'number' && resolved.bottomM > 0
      ? Math.round(resolved.bottomM)
      : Number.isFinite(demMinElev)
      ? demMinElev
      : null;
  let topM =
    typeof resolved.topM === 'number' && resolved.topM > 0
      ? Math.round(resolved.topM)
      : Number.isFinite(demMaxElev)
      ? demMaxElev
      : null;

  if (bottomM !== null && topM !== null && bottomM > topM) {
    const tmp = bottomM;
    bottomM = topM;
    topM = tmp;
  }

  // Ensure clicked elevation lies cleanly inside [bottomM, topM] if DEM edge was slightly narrower
  if (bottomM !== null && clickedElevationM < bottomM) bottomM = clickedElevationM;
  if (topM !== null && clickedElevationM > topM) topM = clickedElevationM;

  if (totalLengthKm <= 0 && typeof resolved.lengthM === 'number' && resolved.lengthM > 0) {
    totalLengthKm = Number((resolved.lengthM / 1000).toFixed(2));
  }

  const verticalDropM =
    bottomM !== null && topM !== null && topM > bottomM ? topM - bottomM : null;

  const avgSlopePct =
    verticalDropM !== null && totalLengthKm > 0.04
      ? Math.round((verticalDropM / (totalLengthKm * 1000)) * 100)
      : null;
  const avgSlopeDeg =
    avgSlopePct !== null
      ? Math.round((Math.atan(avgSlopePct / 100) * 180) / Math.PI)
      : null;

  const maxSlopeDegRounded = maxSegSlopeDeg >= 1 ? Math.round(maxSegSlopeDeg) : null;
  const maxSlopePct =
    maxSlopeDegRounded !== null
      ? Math.round(Math.tan((maxSlopeDegRounded * Math.PI) / 180) * 100)
      : null;

  const dominantAspectDeg =
    azWeightSum > 0
      ? Math.round(((Math.atan2(sumSinAz, sumCosAz) * 180) / Math.PI + 360) % 360)
      : null;
  const dominantAspectDir =
    dominantAspectDeg !== null ? formatCardinalFr(dominantAspectDeg) : null;

  // Determine where on the piste the user clicked (Top / Mid / Bottom)
  let clickedZonePositionLabel: string | null = null;
  let clickedZoneProgressPct: number | null = null;
  if (bottomM !== null && topM !== null && topM - bottomM >= 40) {
    const pctFromTop = Math.max(
      0,
      Math.min(100, Math.round(((topM - clickedElevationM) / (topM - bottomM)) * 100))
    );
    clickedZoneProgressPct = pctFromTop;
    if (pctFromTop <= 28) clickedZonePositionLabel = 'Haut de piste (secteur départ)';
    else if (pctFromTop >= 72) clickedZonePositionLabel = 'Bas de piste (secteur arrivée)';
    else clickedZonePositionLabel = 'Zone intermédiaire (mi-pente)';
  } else if (bottomM !== null && topM !== null) {
    clickedZonePositionLabel = 'Profil plat / crête';
    clickedZoneProgressPct = 50;
  }

  // Top & Bottom weather + snow summary along the piste
  const buildZoneSummary = (label: string, alt: number): ZoneMetricSummary => {
    const tempC = Number(samplers.sampleTempC(alt).toFixed(1));
    const wetBulbC = Number(samplers.sampleTwC(alt).toFixed(1));
    const windChillC = computeWindChillC(tempC, samplers.windSpeedKmh);
    const snowDepthCm = samplers.sampleSnowDepthCm(
      alt,
      dominantAspectDeg,
      avgSlopeDeg ?? 18
    );
    return { label, altitudeM: alt, tempC, wetBulbC, windChillC, snowDepthCm };
  };

  const topMetrics = topM !== null ? buildZoneSummary('Départ (haut)', topM) : null;
  const bottomMetrics = bottomM !== null ? buildZoneSummary('Arrivée (bas)', bottomM) : null;

  // LPN & Snow quality diagnostic across the full altitude span of this piste
  const lpnM = samplers.lpnM;
  const iso0M = samplers.iso0M;
  let lpnDiagnostic = '';
  if (bottomM !== null && topM !== null) {
    if (bottomM >= iso0M + 50) {
      lpnDiagnostic = `Piste intégralement au-dessus de l’isotherme 0 °C (${iso0M} m) : neige sèche et froide du sommet jusqu’en bas.`;
    } else if (bottomM >= lpnM) {
      lpnDiagnostic = `Piste entièrement au-dessus de la LPN (${lpnM} m) : bonne tenue au sol sur tout le tracé (plus douce sur le bas).`;
    } else if (topM <= lpnM) {
      lpnDiagnostic = `Toute la piste évolue sous la LPN (${lpnM} m) : neige humide / transformée de printemps selon l’ensoleillement.`;
    } else {
      lpnDiagnostic = `La LPN (${lpnM} m) coupe la piste : froid sec au sommet (${topM} m), neige plus humide sous ${lpnM} m vers l’arrivée (${bottomM} m).`;
    }
  } else {
    lpnDiagnostic =
      clickedElevationM >= lpnM
        ? `Zone située au-dessus de la LPN (${lpnM} m).`
        : `Zone située sous la LPN (${lpnM} m) — surveillance fonte / neige humide.`;
  }

  // Find nearest aerialway lifts serving the top and/or bottom of this piste
  const servingLifts: ServingLiftInfo[] = [];
  if (kind === 'piste') {
    const lifts = snapshot.pistesData?.liftsGeoJson?.features || [];
    const seenLifts = new Set<string>();
    const refTop = topCoord || [params.clickedLngLat.lng, params.clickedLngLat.lat];
    const refBot = bottomCoord || [params.clickedLngLat.lng, params.clickedLngLat.lat];

    const candidates: ServingLiftInfo[] = [];
    for (const lf of lifts) {
      const lp = lf?.properties || {};
      const lName = String(lp.name || '').trim();
      if (!lName || lp.isNamed === false) continue;
      const lRings = extractFeatureCoordRings(lf);
      if (lRings.length === 0 || lRings[0].length < 2) continue;

      const dTop = distanceToFeatureMeters(lf, refTop[0], refTop[1]);
      const dBot = distanceToFeatureMeters(lf, refBot[0], refBot[1]);
      const minDist = Math.min(dTop, dBot);
      if (minDist > 420) continue;

      const lStatus = resolveOsmTrailStatus(
        lName,
        'lift',
        snapshot.domainOperations,
        undefined,
        lp.ref ? String(lp.ref) : null
      );

      let role: ServingLiftInfo['role'] = 'accès';
      if (dTop <= dBot && dTop <= 280) role = 'départ (haut)';
      else if (dBot < dTop && dBot <= 280) role = 'retour (bas)';

      candidates.push({
        name: lName,
        typeLabel: String(lp.typeLabel || lp.aerialway || 'Remontée'),
        status: lStatus.status,
        statusDetail: lStatus.statusDetail ?? null,
        hours: lStatus.hours ?? (lp.openingHours ? String(lp.openingHours) : null),
        officialWaitMin: typeof lStatus.officialWaitMin === 'number' ? lStatus.officialWaitMin : null,
        durationMin: typeof lp.durationMin === 'number' ? lp.durationMin : null,
        role,
        distanceM: Math.round(minDist),
      });
    }

    candidates.sort((a, b) => a.distanceM - b.distanceM);
    for (const c of candidates) {
      const key = c.name.toLowerCase();
      if (seenLifts.has(key)) continue;
      seenLifts.add(key);
      servingLifts.push(c);
      if (servingLifts.length >= 4) break;
    }
  }

  const bounds: [[number, number], [number, number]] | null =
    Number.isFinite(minLng) && Number.isFinite(maxLng) && Number.isFinite(minLat) && Number.isFinite(maxLat)
      ? [
          [minLng, minLat],
          [maxLng, maxLat],
        ]
      : null;

  const activity = String(props.activity || (kind === 'lift' ? 'lift' : 'downhill'));
  const activityLabel = String(
    props.activityLabel || (kind === 'lift' ? props.typeLabel || 'Remontée mécanique' : 'Ski')
  );
  const difficultyLabel = String(props.difficultyLabel || '');
  const subLabel =
    kind === 'lift'
      ? String(props.typeLabel || props.aerialway || 'Remontée mécanique')
      : `${activityLabel}${difficultyLabel ? ` · ${difficultyLabel}` : ''}`;

  const clickedSegLen =
    typeof props.lengthKm === 'number' && Number.isFinite(props.lengthKm)
      ? Number(props.lengthKm.toFixed(2))
      : null;

  const aspectHumanLabel =
    dominantAspectDeg !== null
      ? `${dominantAspectDir} (${azimuthToAspectDir(dominantAspectDeg) === 'N' || azimuthToAspectDir(dominantAspectDeg) === 'NE' || azimuthToAspectDir(dominantAspectDeg) === 'NW' ? 'Ubac' : azimuthToAspectDir(dominantAspectDeg) === 'S' || azimuthToAspectDir(dominantAspectDeg) === 'SE' || azimuthToAspectDir(dominantAspectDeg) === 'SW' ? 'Adret' : 'Travers'})`
      : null;

  return {
    kind,
    canonicalKey,
    name: resolved.matchedName || fName,
    ref,
    isVerifiedNamed: Boolean(isNamed || resolved.matchedName),
    subLabel,
    activity,
    activityLabel,
    difficultyLabel,
    color:
      kind === 'lift'
        ? resolved.status === 'closed'
          ? '#94a3b8'
          : '#f59e0b'
        : String(props.color || '#2563eb'),
    liveStatus: resolved.status,
    statusSource:
      resolved.matchedName && snapshot.domainOperations.source !== 'Non raccordé'
        ? snapshot.domainOperations.source
        : snapshot.domainOperations.status !== 'no_report'
        ? `${snapshot.domainOperations.source} (statut domaine)`
        : 'Cartographie OpenStreetMap',
    segmentCount: matchingFeatures.length,
    clickedSegmentLengthKm: clickedSegLen,
    totalLengthKm,
    isAreaZone,
    bottomM,
    topM,
    verticalDropM,
    avgSlopePct,
    avgSlopeDeg,
    maxSlopeDeg: maxSlopeDegRounded,
    maxSlopePct,
    dominantAspectDir: aspectHumanLabel,
    dominantAspectDeg,
    clickedZonePositionLabel,
    clickedZoneProgressPct,
    groomingLabel,
    snowmaking,
    lit,
    oneway,
    widthM,
    surface,
    operator,
    description,
    capacity,
    occupancy,
    durationMin,
    bubble,
    heating,
    hours: resolved.hours || osmHours || null,
    statusDetail: resolved.statusDetail || null,
    officialWaitMin: typeof resolved.officialWaitMin === 'number' ? resolved.officialWaitMin : null,
    topMetrics,
    bottomMetrics,
    lpnDiagnostic,
    servingLifts,
    bounds,
    highlightedFeatures: matchingFeatures,
  };
}
