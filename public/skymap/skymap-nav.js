/* SkyMap Navigation, GPS, 3D Vehicle (scale 1.48), Valhalla/OSRM, Traffic Jams, Incidents, Departure Scheduling & Elevation */
'use strict';

async function geocodePlaces(q, limit = 6) {
  const clean = SkyCore.normalizeRouteQuery(q);
  if (!clean || clean.length < 2) return [];
  const res = [];
  try {
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=${limit}&language=fr&format=json`);
    if (r.ok) {
      const d = await r.json();
      for (const x of (d.results || [])) {
        res.push({
          name: x.name,
          sub: [x.admin1, x.country].filter(Boolean).join(', '),
          cc: x.country_code || '',
          lat: x.latitude,
          lon: x.longitude
        });
      }
    }
  } catch {}
  if (res.length < 2) {
    try {
      const r2 = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&accept-language=fr&limit=${limit}&q=${encodeURIComponent(clean)}`);
      if (r2.ok) {
        const d2 = await r2.json();
        for (const x of (d2 || [])) {
          const lat = parseFloat(x.lat), lon = parseFloat(x.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          res.push({
            name: (x.display_name || clean).split(',')[0].trim(),
            sub: (x.display_name || '').split(',').slice(1, 3).join(',').trim(),
            cc: (x.address?.country_code || '').toUpperCase(),
            lat,
            lon
          });
        }
      }
    } catch {}
  }
  return SkyCore.dedupePlaces(res).slice(0, limit);
}

async function reversePlaceName(lat, lon) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=fr&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`);
    if (!r.ok) return null;
    const d = await r.json();
    const a = d.address || {};
    const city = a.city || a.town || a.village || a.municipality || a.suburb || '';
    const road = a.road || a.pedestrian || '';
    return {
      name: city || road || d.name || 'Point sur la carte',
      road: road || city || '',
      sub: [a.county || a.state, a.country].filter(Boolean).join(', '),
      cc: (a.country_code || '').toUpperCase()
    };
  } catch {
    return null;
  }
}

/* Vehicle Modes */
const TRAVEL_MODES = {
  auto: { id: 'auto', label: 'Voiture', icon: 'car', valhalla: 'auto', osrm: 'driving', speedKmh: 62 },
  bike: { id: 'bike', label: 'Vélo', icon: 'bike', valhalla: 'bicycle', osrm: 'cycling', speedKmh: 18 },
  foot: { id: 'foot', label: 'À pied', icon: 'walk', valhalla: 'pedestrian', osrm: 'foot', speedKmh: 5 }
};

function currentTravelMode() { return TRAVEL_MODES[TR.mode] || TRAVEL_MODES.auto; }

const VEH_ANIM = { raf: null, curLat: null, curLon: null, curHeading: 0, tgtLat: null, tgtLon: null, tgtHeading: 0, lastAt: 0 };

function angleDiff(from, to) { return ((to - from + 540) % 360) - 180; }

function syncCarSvgMode() {
  const el = MAP.gpsMarker?.getElement();
  if (!el) return;
  el.classList.toggle('mode-bike', TR.mode === 'bike');
  el.classList.toggle('mode-foot', TR.mode === 'foot');
  el.classList.toggle('mode-auto', TR.mode === 'auto');
}

/* 3D Vehicle Model (scale.setScalar(1.48) preserved) */
const CAR3D = (() => {
  let layer = null, threeScene = null, threeCam = null, threeRenderer = null, modelGroup = null, mapRef = null;
  let currentMode = '', enabled = false;
  let lng = 2.3522, lat = 48.8566, heading = 0, visible = false, failed = false;

  function buildVehicleMesh(mode) {
    if (typeof THREE === 'undefined') return null;
    const g = new THREE.Group();
    const darkTrim = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.16, metalness: 0.75 });
    const headLight = new THREE.MeshBasicMaterial({ color: 0xe0f7ff });
    const tailLight = new THREE.MeshBasicMaterial({ color: 0xff4d6d });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0b101b, roughness: 0.85, metalness: 0.15 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.8 });

    if (mode === 'bike') {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3, metalness: 0.6 });
      const wGeo = new THREE.TorusGeometry(0.45, 0.09, 10, 22);
      for (const z of [-0.72, 0.72]) {
        const w = new THREE.Mesh(wGeo, wheelMat);
        w.rotation.y = Math.PI / 2;
        w.position.set(0, 0.48, z);
        g.add(w);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.45), frameMat);
      bar.position.set(0, 0.72, 0);
      g.add(bar);
      const rider = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.9, 0.42), darkTrim);
      rider.position.set(0, 1.32, 0.05);
      g.add(rider);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), headLight);
      helmet.position.set(0, 1.92, -0.05);
      g.add(helmet);
    } else if (mode === 'foot') {
      const jacket = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45, metalness: 0.2 });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.35), jacket);
      torso.position.set(0, 1.05, 0);
      g.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), headLight);
      head.position.set(0, 1.75, 0);
      g.add(head);
    } else {
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xeaf4ff, roughness: 0.28, metalness: 0.48 });
      const lower = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 3.85), bodyMat);
      lower.position.set(0, 0.45, 0);
      g.add(lower);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 2.05), glassMat);
      cabin.position.set(0, 0.92, 0.14);
      g.add(cabin);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.1, 1.75), bodyMat);
      roof.position.set(0, 1.19, 0.16);
      g.add(roof);
      const wGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16);
      const rGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12);
      for (const [wx, wz] of [[-0.9, -1.16], [0.9, -1.16], [-0.9, 1.18], [0.9, 1.18]]) {
        const w = new THREE.Mesh(wGeo, wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.36, wz);
        g.add(w);
        const rm = new THREE.Mesh(rGeo, rimMat);
        rm.rotation.z = Math.PI / 2;
        rm.position.set(wx, 0.36, wz);
        g.add(rm);
      }
      for (const hx of [-0.62, 0.62]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.1), headLight);
        hl.position.set(hx, 0.49, -1.94);
        g.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.1), tailLight);
        tl.position.set(hx, 0.52, 1.94);
        g.add(tl);
      }
    }
    g.scale.setScalar(1.48);
    return g;
  }

  function ensureLayer() {
    if (failed || !map || !MAP.ready || typeof THREE === 'undefined' || typeof maplibregl === 'undefined') return false;
    if (map.getLayer('sky-car-3d')) return true;
    try {
      layer = {
        id: 'sky-car-3d',
        type: 'custom',
        renderingMode: '3d',
        onAdd(m, gl) {
          mapRef = m;
          threeCam = new THREE.Camera();
          threeScene = new THREE.Scene();
          threeScene.add(new THREE.AmbientLight(0xdbeafe, 1.35));
          const sun = new THREE.DirectionalLight(0xffffff, 1.45);
          sun.position.set(40, 80, 35);
          threeScene.add(sun);
          modelGroup = buildVehicleMesh(TR.mode || 'auto');
          currentMode = TR.mode || 'auto';
          if (modelGroup) threeScene.add(modelGroup);
          threeRenderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
          threeRenderer.autoClear = false;
        },
        render(gl, matrix) {
          if (!visible || !threeRenderer || !threeScene || !threeCam || !modelGroup || !maplibregl.MercatorCoordinate) return;
          if (currentMode !== (TR.mode || 'auto')) {
            threeScene.remove(modelGroup);
            modelGroup = buildVehicleMesh(TR.mode || 'auto');
            currentMode = TR.mode || 'auto';
            if (modelGroup) threeScene.add(modelGroup);
          }
          const mc = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0);
          const meter = mc.meterInMercatorCoordinateUnits();
          const zoom = mapRef ? mapRef.getZoom() : 16;
          const sc = meter * Math.max(1.2, Math.pow(2, 16.5 - zoom) * 2.15);
          const m = new THREE.Matrix4().fromArray(matrix);
          const l = new THREE.Matrix4()
            .makeTranslation(mc.x, mc.y, mc.z)
            .scale(new THREE.Vector3(sc, -sc, sc))
            .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
            .multiply(new THREE.Matrix4().makeRotationY(-SkyCore.toRad(heading)));
          threeCam.projectionMatrix = m.multiply(l);
          threeRenderer.resetState();
          threeRenderer.render(threeScene, threeCam);
          mapRef?.triggerRepaint();
        }
      };
      map.addLayer(layer);
      enabled = true;
      return true;
    } catch {
      failed = true;
      return false;
    }
  }

  return {
    setPose(nLat, nLon, nHeading, show) {
      lat = nLat; lng = nLon; heading = Number.isFinite(nHeading) ? nHeading : 0; visible = !!show;
      if (visible && ensureLayer()) {
        MAP.gpsMarker?.getElement()?.classList.add('has-3d-car');
        try { map?.triggerRepaint(); } catch {}
      } else {
        MAP.gpsMarker?.getElement()?.classList.remove('has-3d-car');
      }
    },
    isActive() { return enabled && visible && !failed; }
  };
})();

function ensureGpsMarker() {
  if (!map || MAP.gpsMarker) return MAP.gpsMarker;
  const el = document.createElement('div');
  el.className = 'gps-marker';
  el.innerHTML = `<div class="gps-heading"></div><div class="gps-dot"></div>
    <svg class="gps-car" viewBox="0 0 64 80" aria-hidden="true">
      <ellipse cx="32" cy="44" rx="22" ry="30" fill="rgba(2,18,40,0.45)"/>
      <path d="M18 14 C18 8 46 8 46 14 L50 56 C50 64 14 64 14 56 Z" fill="#f8fafc" stroke="#38bdf8" stroke-width="2.5"/>
      <path d="M21 20 L43 20 L45 36 L19 36 Z" fill="#0f172a"/>
      <circle cx="22" cy="12" r="3" fill="#bae6fd"/><circle cx="42" cy="12" r="3" fill="#bae6fd"/>
    </svg>
    <div class="gps-car-street"></div>`;
  MAP.gpsMarker = new maplibregl.Marker({ element: el, anchor: 'center', pitchAlignment: 'map', rotationAlignment: 'map' });
  syncCarSvgMode();
  return MAP.gpsMarker;
}

function stepVehicleAnimation(now) {
  if (!VEH_ANIM.lastAt) VEH_ANIM.lastAt = now;
  const dt = Math.min(0.064, Math.max(0.008, (now - VEH_ANIM.lastAt) / 1000));
  VEH_ANIM.lastAt = now;
  if (VEH_ANIM.curLat == null || VEH_ANIM.tgtLat == null) { VEH_ANIM.raf = null; return; }
  const k = Math.min(1, dt * (DRIVE.active ? 9.5 : 14));
  VEH_ANIM.curLat += (VEH_ANIM.tgtLat - VEH_ANIM.curLat) * k;
  VEH_ANIM.curLon += (VEH_ANIM.tgtLon - VEH_ANIM.curLon) * k;
  VEH_ANIM.curHeading = (VEH_ANIM.curHeading + angleDiff(VEH_ANIM.curHeading, VEH_ANIM.tgtHeading) * Math.min(1, dt * 11) + 360) % 360;

  if (MAP.gpsMarker) {
    MAP.gpsMarker.setLngLat([VEH_ANIM.curLon, VEH_ANIM.curLat]);
    if (DRIVE.active && Number.isFinite(VEH_ANIM.curHeading)) MAP.gpsMarker.setRotation(VEH_ANIM.curHeading);
  }
  CAR3D.setPose(VEH_ANIM.curLat, VEH_ANIM.curLon, VEH_ANIM.curHeading, DRIVE.active);
  if (Math.abs(VEH_ANIM.tgtLat - VEH_ANIM.curLat) > 1e-6 || Math.abs(VEH_ANIM.tgtLon - VEH_ANIM.curLon) > 1e-6 || Math.abs(angleDiff(VEH_ANIM.curHeading, VEH_ANIM.tgtHeading)) > 0.25) {
    VEH_ANIM.raf = requestAnimationFrame(stepVehicleAnimation);
  } else {
    VEH_ANIM.raf = null;
  }
}

function drawGPS(pos, isDriving = DRIVE.active) {
  if (!map || !MAP.ready || !pos) return;
  const m = ensureGpsMarker();
  const el = m.getElement();
  el.classList.toggle('driving', !!isDriving);
  syncCarSvgMode();
  const h = Number.isFinite(GPS.heading) ? GPS.heading : (DRIVE.userHeading ?? 0);
  if (VEH_ANIM.curLat == null || isReducedAnim()) {
    VEH_ANIM.curLat = pos.lat; VEH_ANIM.curLon = pos.lon; VEH_ANIM.curHeading = h;
    m.setLngLat([pos.lon, pos.lat]);
    if (isDriving) m.setRotation(h);
    CAR3D.setPose(pos.lat, pos.lon, h, isDriving);
  } else {
    VEH_ANIM.tgtLat = pos.lat; VEH_ANIM.tgtLon = pos.lon; VEH_ANIM.tgtHeading = h;
    VEH_ANIM.lastAt = performance.now();
    if (!VEH_ANIM.raf) VEH_ANIM.raf = requestAnimationFrame(stepVehicleAnimation);
  }
  m.addTo(map);
}

function setGpsStatus(msg = '', isErr = false, canRetry = false) {
  const el = $('#gpsStatus');
  if (!el) return;
  if (!msg) { el.hidden = true; return; }
  el.hidden = false;
  el.classList.toggle('error', !!isErr);
  $('#gpsStatusText').textContent = msg;
  const retry = $('#gpsRetryBtn');
  if (retry) retry.hidden = !canRetry;
}

function startGPS(focusOnFix = true) {
  if (!('geolocation' in navigator)) {
    setGpsStatus('Géolocalisation indisponible.', true, false);
    return;
  }
  $('#locBtn')?.setAttribute('aria-busy', 'true');
  navigator.geolocation.getCurrentPosition(
    async (p) => {
      $('#locBtn')?.removeAttribute('aria-busy');
      $('#locBtn')?.classList.add('tracking');
      GPS.active = true;
      GPS.pos = { lat: p.coords.latitude, lon: p.coords.longitude };
      GPS.accuracy = p.coords.accuracy;
      GPS.heading = p.coords.heading;
      GPS.speed = p.coords.speed != null ? Math.round(p.coords.speed * 3.6) : null;
      drawGPS(GPS.pos);
      if (focusOnFix && map) {
        map.flyTo({ center: [GPS.pos.lon, GPS.pos.lat], zoom: Math.max(map.getZoom(), 11.5), duration: 900 });
        const rev = await reversePlaceName(GPS.pos.lat, GPS.pos.lon);
        loadWeather(GPS.pos.lat, GPS.pos.lon, rev?.name || 'Ma position', rev?.sub || '', rev?.cc || '');
      }
      setGpsStatus(`GPS actif (±${Math.round(p.coords.accuracy || 20)} m)`, false, false);
      clearTimeout(GPS.statusTimer);
      GPS.statusTimer = setTimeout(() => setGpsStatus(''), 3200);
    },
    () => {
      $('#locBtn')?.removeAttribute('aria-busy');
      setGpsStatus('Accès GPS refusé ou indisponible.', true, true);
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
  );

  if (GPS.watchId == null) {
    GPS.watchId = navigator.geolocation.watchPosition(
      (p) => {
        GPS.pos = { lat: p.coords.latitude, lon: p.coords.longitude };
        GPS.accuracy = p.coords.accuracy;
        if (Number.isFinite(p.coords.heading)) GPS.heading = p.coords.heading;
        if (p.coords.speed != null) GPS.speed = Math.round(p.coords.speed * 3.6);
        drawGPS(GPS.pos);
        if (DRIVE.active) updateDriving(GPS.pos);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  }
}

/* Toll metadata & Route fetching (Valhalla + OSRM fallback) */
const TOLL_CACHE = new Map();

async function fetchValhallaRoutes(from, to, mode) {
  const costing = mode.valhalla || 'auto';
  const body = {
    locations: [{ lon: from.lon, lat: from.lat }, { lon: to.lon, lat: to.lat }],
    costing,
    directions_options: { language: 'fr-FR', units: 'kilometers' },
    alternates: 2
  };
  const r = await fetch('https://valhalla1.openstreetmap.de/route', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error('valhalla');
  const d = await r.json();
  const trips = [d.trip, ...((d.alternates || []).map((a) => a.trip))].filter(Boolean);
  return trips.map((t, idx) => {
    const leg = t.legs?.[0] || {};
    const coords = decodePolyline6(leg.shape || '');
    const steps = (leg.maneuvers || []).map((m) => {
      const pt = coords[m.begin_shape_index || 0] || [from.lon, from.lat];
      return {
        instruction: m.instruction || 'Continuer',
        street: (m.street_names || []).join(' / '),
        distance: (m.length || 0) * 1000,
        duration: m.time || 0,
        location: pt,
        type: m.type
      };
    });
    return {
      idx,
      distance: (t.summary?.length || 0) * 1000,
      duration: t.summary?.time || 0,
      baseDuration: t.summary?.time || 0,
      geometry: { type: 'LineString', coordinates: coords },
      steps,
      hasToll: !!(t.summary?.has_toll),
      tollCount: t.summary?.has_toll ? 1 : 0,
      tollEstimatedCost: t.summary?.has_toll ? Math.round((t.summary?.length || 0) * 0.09 * 10) / 10 : 0,
      tollBooths: [],
      mode: mode.id
    };
  });
}

function decodePolyline6(str) {
  let index = 0, lat = 0, lng = 0;
  const coords = [];
  while (index < str.length) {
    let b, shift = 0, result = 0;
    do { b = str.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);
    shift = 0; result = 0;
    do { b = str.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lng += (result & 1) ? ~(result >> 1) : (result >> 1);
    coords.push([lng / 1e6, lat / 1e6]);
  }
  return coords;
}

async function fetchRoutesForMode(from, to, mode) {
  try {
    const val = await fetchValhallaRoutes(from, to, mode);
    if (val.length) return val;
  } catch {}
  const prof = mode.osrm || 'driving';
  const r = await fetch(`https://router.project-osrm.org/route/v1/${prof}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson&steps=true&alternatives=true`);
  if (!r.ok) throw new Error('osrm');
  const d = await r.json();
  return (d.routes || []).map((rt, idx) => {
    const steps = [];
    for (const leg of (rt.legs || [])) {
      for (const s of (leg.steps || [])) {
        steps.push({
          instruction: s.maneuver?.instruction || s.name || 'Continuer',
          street: s.name || '',
          distance: s.distance || 0,
          duration: s.duration || 0,
          location: s.maneuver?.location || [from.lon, from.lat],
          modifier: s.maneuver?.modifier || ''
        });
      }
    }
    const tollGuess = mode.id === 'auto' && rt.distance > 45000 && steps.some((s) => /\b(A\d{1,3}|péage)\b/i.test(s.street));
    return {
      idx,
      distance: rt.distance,
      duration: rt.duration,
      baseDuration: rt.duration,
      geometry: rt.geometry,
      steps,
      hasToll: tollGuess,
      tollCount: tollGuess ? 1 : 0,
      tollEstimatedCost: tollGuess ? Math.round((rt.distance / 1000) * 0.085 * 10) / 10 : 0,
      tollBooths: [],
      mode: mode.id
    };
  });
}

/* Departure Time & Rush-Hour Weighting + Graph Reroute Cost */
function getDepartureDate() {
  const val = $('#routeDepartAt')?.value || TR.departAt;
  if (val) {
    const d = new Date(val);
    if (Number.isFinite(d.getTime())) return d;
  }
  return new Date();
}

function rushHourFactor(dateObj) {
  const day = dateObj.getDay();
  if (day === 0 || day === 6) return 1.0;
  const h = dateObj.getHours() + dateObj.getMinutes() / 60;
  if ((h >= 7.5 && h <= 9.5) || (h >= 17.0 && h <= 19.25)) return 1.18;
  return 1.0;
}

const GRAPH_ROUTER = (() => {
  const SPEED_MULTIPLIER = { free: 1, slow: 1.45, congested: 2.35, stopped: 4.5, closed: 18 };
  function evaluateRouteWithTraffic(route, segments, incidents, departDate = getDepartureDate()) {
    const coords = route?.geometry?.coordinates || [];
    if (coords.length < 2) return { liveDuration: route?.duration || 0, trafficDelaySec: 0, maxLevel: 0, matchedIncidents: [] };
    const rushMult = route.mode === 'auto' ? rushHourFactor(departDate) : 1.0;
    const baseDur = route.baseDuration || route.duration || 0;
    let extraSec = Math.round(baseDur * (rushMult - 1));
    let maxLevel = 0;
    const matchedIncidents = [];

    for (const seg of (segments || [])) {
      const pt = seg.center || seg.points?.[0];
      if (!pt) continue;
      const d = SkyCore.distanceToRouteKm({ lat: pt[1], lon: pt[0] }, coords);
      if (d <= 0.45) {
        const mult = SPEED_MULTIPLIER[seg.status] || 1.2;
        extraSec += Math.round((seg.lengthM || 500) / 18 * (mult - 1));
        if (seg.status === 'stopped' || seg.status === 'closed') maxLevel = Math.max(maxLevel, 3);
        else if (seg.status === 'congested') maxLevel = Math.max(maxLevel, 2);
        else if (seg.status === 'slow') maxLevel = Math.max(maxLevel, 1);
      }
    }
    for (const inc of (incidents || [])) {
      const d = SkyCore.distanceToRouteKm({ lat: inc.lat, lon: inc.lon }, coords);
      if (d <= 0.35) {
        matchedIncidents.push(inc);
        extraSec += inc.type === 'accident' ? 720 : inc.type === 'jam' ? 420 : 180;
        maxLevel = Math.max(maxLevel, inc.severity || 2);
      }
    }
    const algo = TRAFFIC_STATE.algo || 'time';
    const cost = algo === 'weather' ? baseDur + extraSec * 0.7 + (route.wxRiskScore || 0) * 600 : baseDur + extraSec;
    return { liveDuration: baseDur + extraSec, trafficDelaySec: extraSec, maxLevel, matchedIncidents, graphCost: cost };
  }
  return { evaluateRouteWithTraffic };
})();

function matchHourlyIndex(hourlyTimes, targetMs) {
  if (!Array.isArray(hourlyTimes) || !hourlyTimes.length) return 0;
  let best = 0, bestDiff = Infinity;
  for (let i = 0; i < hourlyTimes.length; i++) {
    const diff = Math.abs(new Date(hourlyTimes[i]).getTime() - targetMs);
    if (diff < bestDiff) { bestDiff = diff; best = i; }
  }
  return best;
}

function classifyRoadHazards(c) {
  const hazards = [];
  const t = Number(c.temperature_2m ?? 12);
  const prec = Number(c.precipitation ?? 0);
  const vis = Number(c.visibility ?? 20000);
  const gust = Number(c.wind_gusts_10m ?? 0);
  const code = Number(c.weather_code ?? 0);
  if (t <= 1.5 && (prec > 0 || [48, 56, 57, 66, 67, 71, 73, 75, 85, 86].includes(code))) hazards.push({ code: 'VERGLAS', label: 'VERGLAS / NEIGE', lvl: 3 });
  if (vis < 1200 || code === 45 || code === 48) hazards.push({ code: 'BROUILLARD', label: 'BROUILLARD', lvl: 2 });
  if (gust >= 55) hazards.push({ code: 'VENT', label: 'VENT LATÉRAL', lvl: 2 });
  if (prec >= 3.5 || [65, 81, 82, 95, 96, 99].includes(code)) hazards.push({ code: 'AQUA', label: 'AQUAPLANING', lvl: 2 });
  return hazards;
}

/* Weather Assessment Along All Routes At Projected Arrival Times */
async function assessRouteWeather(routes, departDate = getDepartureDate()) {
  if (!routes || !routes.length) return;
  const departMs = departDate.getTime();
  const sampleCoords = (coords) => [coords[0], coords[Math.floor(coords.length / 2)], coords[coords.length - 1]];

  const allPts = [];
  routes.forEach((rt, rIdx) => {
    const pts = sampleCoords(rt.geometry.coordinates);
    pts.forEach((pt, pIdx) => allPts.push({ rIdx, pIdx, lon: pt[0], lat: pt[1], etaMs: departMs + (pIdx * 0.5) * rt.duration * 1000 }));
  });

  try {
    const lats = allPts.map((p) => p.lat.toFixed(3)).join(',');
    const lons = allPts.map((p) => p.lon.toFixed(3)).join(',');
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&hourly=temperature_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,visibility&forecast_days=3&timezone=auto`);
    if (!r.ok) return;
    const raw = await r.json();
    const list = Array.isArray(raw) ? raw : [raw];

    routes.forEach((rt, rIdx) => {
      const samples = allPts.filter((p) => p.rIdx === rIdx);
      let maxRain = 0, maxGust = 0, storm = false, ice = false, fog = false;
      const hazardSet = new Map();

      samples.forEach((s) => {
        const gIdx = allPts.indexOf(s);
        const hr = list[gIdx]?.hourly;
        if (!hr) return;
        const hi = matchHourlyIndex(hr.time, s.etaMs);
        const snap = {
          temperature_2m: hr.temperature_2m?.[hi],
          precipitation: hr.precipitation?.[hi],
          weather_code: hr.weather_code?.[hi],
          wind_gusts_10m: hr.wind_gusts_10m?.[hi],
          visibility: hr.visibility?.[hi]
        };
        maxRain = Math.max(maxRain, snap.precipitation || 0);
        maxGust = Math.max(maxGust, snap.wind_gusts_10m || 0);
        if ((snap.weather_code || 0) >= 95) storm = true;
        for (const hz of classifyRoadHazards(snap)) {
          hazardSet.set(hz.code, hz);
          if (hz.code === 'VERGLAS') ice = true;
          if (hz.code === 'BROUILLARD') fog = true;
        }
      });

      rt.wxRiskScore = (storm ? 4 : 0) + (ice ? 4 : 0) + (fog ? 2 : 0) + Math.min(3, maxRain * 0.6) + (maxGust >= 55 ? 2 : 0);
      rt.wxHazards = [...hazardSet.values()];
      rt.wxBadge = storm ? 'Risque d’orage' : ice ? 'Verglas possible' : maxRain >= 2 ? `Pluie ${maxRain.toFixed(1)} mm` : 'Temps calme';

      /* Best departure slot scanner around requested departure on midpoint */
      if (rIdx === TR.selected) {
        const midSample = samples[1] || samples[0];
        const midHr = list[allPts.indexOf(midSample)]?.hourly;
        if (midHr && Array.isArray(midHr.time)) {
          let bestIdx = matchHourlyIndex(midHr.time, departMs);
          let bestScore = Infinity;
          const nowSlotIdx = bestIdx;
          const startIdx = Math.max(0, nowSlotIdx - 1);
          const endIdx = Math.min(midHr.time.length - 1, nowSlotIdx + 5);
          const curPrec = midHr.precipitation?.[nowSlotIdx] || 0;
          const curCode = midHr.weather_code?.[nowSlotIdx] || 0;
          for (let i = startIdx; i <= endIdx; i++) {
            const sc = (midHr.precipitation?.[i] || 0) * 3 + ((midHr.weather_code?.[i] || 0) >= 95 ? 8 : 0) + (midHr.wind_gusts_10m?.[i] || 0) * 0.04;
            if (sc < bestScore) { bestScore = sc; bestIdx = i; }
          }
          if ((curPrec >= 1.2 || curCode >= 95) && bestIdx !== nowSlotIdx && bestScore + 1.5 < curPrec * 3 + (curCode >= 95 ? 8 : 0)) {
            TR.bestSlot = {
              iso: midHr.time[bestIdx],
              label: `Meilleur créneau : partez à ${h24(midHr.time[bestIdx])} pour éviter les fortes intempéries.`
            };
          } else {
            TR.bestSlot = null;
          }
        }
      }
    });

    const rw = $('#routeWeather');
    const sel = routes[TR.selected];
    if (rw && sel) {
      rw.hidden = false;
      const hasHaz = (sel.wxHazards || []).length > 0;
      rw.classList.toggle('warning', hasHaz);
      const hzTags = (sel.wxHazards || []).map((h) => `<span class="hazard-chip">${h.label}</span>`).join('');
      rw.innerHTML = `<div>Météo prévue à l’arrivée (${h24(new Date(departMs + sel.duration * 1000).toISOString())}) : <b>${esc(sel.wxBadge)}</b></div>${hzTags ? `<div class="route-hazards-list">${hzTags}</div>` : ''}`;
    }
  } catch {}
}

/* Elevation Profile & Headwind Indicator for Bike / Foot Routes */
async function fetchRouteElevationProfile(route) {
  TR.elevation = null;
  if (!route || !route.geometry?.coordinates?.length) return;
  const coords = route.geometry.coordinates;
  const sampleN = 18;
  const pts = [];
  for (let i = 0; i < sampleN; i++) {
    const idx = Math.min(coords.length - 1, Math.round((i / (sampleN - 1)) * (coords.length - 1)));
    pts.push(coords[idx]);
  }
  try {
    const lats = pts.map((p) => p[1].toFixed(4)).join(',');
    const lons = pts.map((p) => p[0].toFixed(4)).join(',');
    const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`);
    if (!r.ok) return;
    const d = await r.json();
    const elevs = (d.elevation || []).map(Number).filter(Number.isFinite);
    if (elevs.length < 3) return;
    let dPlus = 0, dMinus = 0;
    for (let i = 1; i < elevs.length; i++) {
      const diff = elevs[i] - elevs[i - 1];
      if (diff > 0) dPlus += diff;
      else dMinus += Math.abs(diff);
    }
    const routeBearing = SkyCore.bearing({ lat: coords[0][1], lon: coords[0][0] }, { lat: coords[coords.length - 1][1], lon: coords[coords.length - 1][0] });
    const hw = SkyCore.headwindComponent(routeBearing, S.w?.current?.wind_direction_10m ?? 250, S.w?.current?.wind_speed_10m ?? 12);
    TR.elevation = { elevs, dPlus: Math.round(dPlus), dMinus: Math.round(dMinus), min: Math.round(Math.min(...elevs)), max: Math.round(Math.max(...elevs)), headwind: hw };
    renderRouteResult();
  } catch {}
}

function drawRouteOverlay() {
  if (!map || !MAP.ready) return;
  const srcMain = map.getSource('sky-route');
  const srcAlts = map.getSource('sky-route-alts');
  const srcTraf = map.getSource('sky-route-traffic');
  if (!srcMain || !srcAlts) return;

  if (!TR.routes.length) {
    srcMain.setData(emptyFC());
    srcAlts.setData(emptyFC());
    if (srcTraf) srcTraf.setData(emptyFC());
    return;
  }

  const sel = TR.routes[TR.selected];
  const alts = TR.routes.filter((_, i) => i !== TR.selected).map((rt) => ({ type: 'Feature', geometry: rt.geometry }));
  srcAlts.setData({ type: 'FeatureCollection', features: alts });
  srcMain.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: sel.geometry }] });
  if (srcTraf) srcTraf.setData(buildRouteTrafficFeatures(sel));
}

function buildRouteTrafficFeatures(route) {
  const coords = route?.geometry?.coordinates || [];
  if (coords.length < 2) return emptyFC();
  const feats = [];
  for (const seg of (TRAFFIC_STATE.segments || [])) {
    if (!seg.points || seg.points.length < 2) continue;
    const mid = seg.center || seg.points[0];
    if (SkyCore.distanceToRouteKm({ lat: mid[1], lon: mid[0] }, coords) <= 0.35) {
      const col = seg.status === 'stopped' || seg.status === 'closed' ? '#dc2626' : seg.status === 'congested' ? '#ef4444' : seg.status === 'slow' ? '#f97316' : '#0ea5e9';
      feats.push({ type: 'Feature', properties: { color: col }, geometry: { type: 'LineString', coordinates: seg.points } });
    }
  }
  return { type: 'FeatureCollection', features: feats };
}

/* Red Traffic Jams Layer + User Reported Incidents (Preserved) */
function renderTrafficJamsLayer() {
  if (!map || !MAP.ready) return;
  const src = map.getSource('sky-traffic-jams');
  if (!src) return;
  const feats = [];
  for (const seg of (TRAFFIC_STATE.segments || [])) {
    if (seg.status === 'free' || !Array.isArray(seg.points) || seg.points.length < 2) continue;
    const col = seg.status === 'stopped' || seg.status === 'closed' ? '#dc2626' : seg.status === 'congested' ? '#ef4444' : '#f97316';
    feats.push({ type: 'Feature', properties: { color: col, status: seg.status }, geometry: { type: 'LineString', coordinates: seg.points } });
  }
  try { src.setData({ type: 'FeatureCollection', features: feats }); } catch {}
  renderIncidentMarkers();
}

function incidentIcon(type) {
  if (type === 'jam') return icon('car');
  if (type === 'accident') return icon('alert');
  if (type === 'roadworks') return icon('sliders');
  if (type === 'weather') return icon('rain');
  return icon('alert');
}

function renderIncidentMarkers() {
  while (TRAFFIC_STATE.incMarkerRefs.length) {
    try { TRAFFIC_STATE.incMarkerRefs.pop().remove(); } catch {}
  }
  if (!map || !TRAFFIC_STATE.incidents.length || cfg.minimalUi) return;
  for (const inc of TRAFFIC_STATE.incidents.slice(0, 25)) {
    if (!Number.isFinite(inc.lat) || !Number.isFinite(inc.lon)) continue;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'incident-marker';
    const cls = inc.type === 'jam' ? ' jam' : inc.type === 'roadworks' ? ' roadworks' : inc.type === 'weather' ? ' weather' : '';
    el.innerHTML = `<span class="incident-pin${cls}">${incidentIcon(inc.type)}<span>${esc(inc.label || 'Incident')}</span><span>×${inc.confirmations || 1}</span></span>`;
    el.addEventListener('click', async () => {
      try {
        const r = await fetch(`/api/traffic/incidents/${encodeURIComponent(inc.id)}/confirm`, { method: 'POST' });
        if (r.ok) {
          inc.confirmations = (inc.confirmations || 1) + 1;
          renderIncidentMarkers();
          if (typeof toast === 'function') toast(`Signalement "${inc.label}" confirmé.`);
        }
      } catch {}
    });
    const m = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([inc.lon, inc.lat]).addTo(map);
    TRAFFIC_STATE.incMarkerRefs.push(m);
  }
}

async function reportTrafficIncident(type, label, coords = null) {
  const pt = coords || GPS.pos || (map ? { lat: map.getCenter().lat, lon: map.getCenter().lng } : { lat: S.lat, lon: S.lon });
  try {
    const r = await fetch('/api/traffic/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        label,
        lat: pt.lat,
        lon: pt.lon,
        corridorKey: TRAFFIC_STATE.corridorKey || 'france',
        sessionId: TRAFFIC_STATE.sessionId
      })
    });
    if (r.ok) {
      const d = await r.json();
      if (d.incident) TRAFFIC_STATE.incidents.unshift(d.incident);
      renderTrafficJamsLayer();
      if (typeof toast === 'function') toast(`Signalement "${label}" envoyé.`);
    }
  } catch {}
}

function startTrafficLiveSync(corridorKey = 'france') {
  TRAFFIC_STATE.corridorKey = corridorKey;
  if (TRAFFIC_STATE.sse) { try { TRAFFIC_STATE.sse.close(); } catch {} TRAFFIC_STATE.sse = null; }
  const loadCorridor = async () => {
    try {
      const r = await fetch(`/api/traffic/corridor?key=${encodeURIComponent(corridorKey)}`);
      if (r.ok) {
        const d = await r.json();
        TRAFFIC_STATE.segments = d.segments || [];
        TRAFFIC_STATE.incidents = d.incidents || [];
        renderTrafficJamsLayer();
        drawRouteOverlay();
      }
    } catch {}
  };
  loadCorridor();

  try {
    const sse = new EventSource(`/api/traffic/stream?corridorKey=${encodeURIComponent(corridorKey)}`);
    sse.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.segments) TRAFFIC_STATE.segments = msg.segments;
        if (msg.incidents) TRAFFIC_STATE.incidents = msg.incidents;
        renderTrafficJamsLayer();
        drawRouteOverlay();
      } catch {}
    };
    sse.onerror = () => {
      sse.close();
      clearTimeout(TRAFFIC_STATE.sseRetryTimer);
      TRAFFIC_STATE.sseRetryTimer = setTimeout(() => { if (!document.hidden) startTrafficLiveSync(corridorKey); }, 15000);
    };
    TRAFFIC_STATE.sse = sse;
  } catch {}
}

async function calculateRoute() {
  if (!TR.from || !TR.to || TR.busy) return;
  TR.busy = true;
  TR.bestSlot = null;
  TR.elevation = null;
  $('#routeMessage').textContent = 'Calcul du meilleur itinéraire et de la météo prévue…';
  $('#routeMessage').classList.remove('error');

  try {
    const mode = currentTravelMode();
    const routes = await fetchRoutesForMode(TR.from, TR.to, mode);
    if (!routes.length) throw new Error('Aucun itinéraire trouvé');
    TR.routes = routes;
    TR.selected = 0;

    const departDate = getDepartureDate();
    await assessRouteWeather(TR.routes, departDate);
    for (const rt of TR.routes) {
      const ev = GRAPH_ROUTER.evaluateRouteWithTraffic(rt, TRAFFIC_STATE.segments, TRAFFIC_STATE.incidents, departDate);
      rt.liveDuration = ev.liveDuration;
      rt.trafficDelaySec = ev.trafficDelaySec;
      rt.maxTrafficLevel = ev.maxLevel;
      rt.duration = ev.liveDuration;
    }

    const panel = $('#routePanel');
    panel?.classList.add('has-route');
    panel?.classList.remove('editing');
    $('#app')?.classList.add('route-active');
    $('#routeResult').hidden = false;
    $('#routeMessage').textContent = '';

    drawRouteOverlay();
    fitRoute();
    renderRouteResult();
    if (TR.mode === 'bike' || TR.mode === 'foot') fetchRouteElevationProfile(TR.routes[TR.selected]);
    startTrafficLiveSync(`${TR.from.lat.toFixed(1)},${TR.from.lon.toFixed(1)}_${TR.to.lat.toFixed(1)},${TR.to.lon.toFixed(1)}`);
  } catch {
    $('#routeMessage').textContent = 'Impossible de calculer cet itinéraire. Vérifiez les points saisis.';
    $('#routeMessage').classList.add('error');
  } finally {
    TR.busy = false;
  }
}

function fitRoute() {
  if (!map || !TR.routes.length) return;
  const coords = TR.routes[TR.selected].geometry.coordinates;
  const b = coords.reduce((acc, c) => acc.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0]));
  map.fitBounds(b, { padding: { top: 80, bottom: 180, left: 40, right: 40 }, duration: 750 });
}

function shareRouteLink() {
  if (!TR.from || !TR.to || !TR.routes.length) return;
  const rt = TR.routes[TR.selected];
  const depart = getDepartureDate();
  const etaStr = SkyCore.formatETA(rt.duration, depart);
  const hash = SkyCore.formatHash(S.lat, S.lon, map ? map.getZoom() : 8, S.name, {
    layer: cfg.layer,
    timeOffsetH: cfg.forecastOffsetH || 0,
    route: { from: TR.from.name, to: TR.to.name, mode: TR.mode, departAt: $('#routeDepartAt')?.value || '' }
  });
  const url = `${location.origin}${location.pathname}${hash}`;
  navigator.clipboard?.writeText(url).catch(() => {});
  if (typeof toast === 'function') toast(`Lien trajet copié · Arrivée estimée à ${etaStr}.`);
}

function renderRouteResult() {
  if (!TR.routes.length) return;
  const rt = TR.routes[TR.selected];
  const depart = getDepartureDate();
  $('#routeDuration').textContent = SkyCore.formatDuration(rt.duration);
  $('#routeDistance').textContent = SkyCore.formatDistance(rt.distance);
  $('#routeEta').textContent = `Départ ${SkyCore.formatClockTime(depart)} · Arrivée estimée ${SkyCore.formatETA(rt.duration, depart)}`;

  const altsEl = $('#routeAlternatives');
  if (altsEl) {
    altsEl.innerHTML = TR.routes.map((r, i) => {
      const diffMin = Math.round((r.duration - TR.routes[0].duration) / 60);
      const avoidStorm = i > 0 && (TR.routes[0].wxRiskScore || 0) >= 2 && (r.wxRiskScore || 0) < (TR.routes[0].wxRiskScore || 0);
      const wxLine = avoidStorm ? `<span class="alt-wx-badge avoid">Évite la zone météo (${r.wxBadge})</span>` : (r.wxBadge ? `<span class="alt-wx-badge">${esc(r.wxBadge)}</span>` : '');
      return `<button type="button" class="route-alternative${i === TR.selected ? ' selected' : ''}" data-alt="${i}">
        <b>${SkyCore.formatDuration(r.duration)}</b>
        <span>${SkyCore.formatDistance(r.distance)}</span>
        <small>${i === 0 ? 'Itinéraire principal' : `Variante ${diffMin >= 0 ? `+${diffMin}` : diffMin} min`}${r.hasToll ? ` · Péage ~${r.tollEstimatedCost} €` : ''}</small>
        ${wxLine}
      </button>`;
    }).join('');
    $$('.route-alternative', altsEl).forEach((b) => {
      b.addEventListener('click', () => {
        TR.selected = parseInt(b.dataset.alt, 10) || 0;
        drawRouteOverlay();
        renderRouteResult();
        if (TR.mode === 'bike' || TR.mode === 'foot') fetchRouteElevationProfile(TR.routes[TR.selected]);
      });
    });
  }

  /* Best departure slot banner */
  let slotBanner = $('#bestSlotBanner');
  if (!slotBanner && $('#routeResult')) {
    slotBanner = document.createElement('div');
    slotBanner.id = 'bestSlotBanner';
    slotBanner.className = 'best-slot-banner';
    $('#routeResult').insertBefore(slotBanner, $('#routeDisclaimer'));
  }
  if (slotBanner) {
    if (TR.bestSlot) {
      slotBanner.hidden = false;
      slotBanner.innerHTML = `<span>${esc(TR.bestSlot.label)}</span><button type="button" id="applyBestSlotBtn">Appliquer</button>`;
      $('#applyBestSlotBtn')?.addEventListener('click', () => {
        const inp = $('#routeDepartAt');
        if (inp && TR.bestSlot.iso) {
          inp.value = TR.bestSlot.iso.slice(0, 16);
          calculateRoute();
        }
      });
    } else {
      slotBanner.hidden = true;
    }
  }

  /* Elevation SVG Profile for Bike & Hike */
  let elevCard = $('#routeElevCard');
  if (!elevCard && $('#routeResult')) {
    elevCard = document.createElement('div');
    elevCard.id = 'routeElevCard';
    elevCard.className = 'elev-profile-card';
    $('#routeResult').insertBefore(elevCard, $('#routeSteps'));
  }
  if (elevCard) {
    if (TR.elevation && (TR.mode === 'bike' || TR.mode === 'foot')) {
      const e = TR.elevation;
      const W = 320, H = 68, span = Math.max(10, e.max - e.min);
      const pts = e.elevs.map((v, i) => `${((i / (e.elevs.length - 1)) * W).toFixed(1)},${(H - 8 - ((v - e.min) / span) * (H - 18)).toFixed(1)}`).join(' ');
      elevCard.hidden = false;
      elevCard.innerHTML = `<div class="elev-head">
          <span>Dénivelé : +${e.dPlus} m / -${e.dMinus} m (${e.min}–${e.max} m)</span>
          <span>${esc(e.headwind.label)} (${e.headwind.headwindKmh >= 0 ? `+${e.headwind.headwindKmh}` : e.headwind.headwindKmh} km/h)</span>
        </div>
        <svg viewBox="0 0 ${W} ${H}"><polygon points="0,${H} ${pts} ${W},${H}" fill="rgba(56,189,248,0.18)"/><polyline points="${pts}" fill="none" stroke="#38bdf8" stroke-width="2"/></svg>`;
    } else {
      elevCard.hidden = true;
    }
  }

  /* Graph summary card */
  const gCard = $('#routeGraphCard');
  if (gCard) {
    gCard.hidden = false;
    const delayMin = Math.round((rt.trafficDelaySec || 0) / 60);
    gCard.innerHTML = `<div class="rg-top">
      <span class="rg-title">${icon('route')} État du trafic en temps réel</span>
      <div class="rg-algo-switch">
        <button type="button" class="rg-algo-btn${TRAFFIC_STATE.algo === 'time' ? ' on' : ''}" data-algo="time">Rapide</button>
        <button type="button" class="rg-algo-btn${TRAFFIC_STATE.algo === 'weather' ? ' on' : ''}" data-algo="weather">Météo sûre</button>
      </div>
    </div>
    <div class="rg-stats">
      <span class="rg-stat ${delayMin >= 4 ? 'delay' : 'smooth'}">${delayMin > 0 ? `+${delayMin} min trafic` : 'Trafic fluide'}</span>
      <span class="rg-stat${TRAFFIC_STATE.incidents.length ? ' incident' : ''}">${TRAFFIC_STATE.incidents.length} signalement(s)</span>
    </div>`;
    $$('.rg-algo-btn', gCard).forEach((b) => b.addEventListener('click', () => { TRAFFIC_STATE.algo = b.dataset.algo; calculateRoute(); }));
  }

  const ol = $('#routeStepsList');
  if (ol) {
    ol.innerHTML = (rt.steps || []).slice(0, 30).map((s, i) => `<li><button type="button"><span class="step-number">${i + 1}</span><span><b>${esc(s.instruction)}</b><small>${SkyCore.formatDistance(s.distance)}${s.street ? ` · ${esc(s.street)}` : ''}</small></span></button></li>`).join('');
  }
}

async function fetchRouteStepWeather() {
  if (!TR.routes.length) return;
  const panel = $('#routeStepWeather');
  if (!panel) return;
  TR.stepWeatherOpen = !TR.stepWeatherOpen;
  $('#routeStepWeatherBtn')?.setAttribute('aria-expanded', TR.stepWeatherOpen ? 'true' : 'false');
  $('#routePanel')?.classList.toggle('step-weather-open', TR.stepWeatherOpen);
  panel.hidden = !TR.stepWeatherOpen;
  if (!TR.stepWeatherOpen) return;

  panel.innerHTML = `<div class="rsw-loading"><span class="small-spinner"></span>Analyse météo étape par étape…</div>`;
  const rt = TR.routes[TR.selected];
  const coords = rt.geometry.coordinates;
  const departMs = getDepartureDate().getTime();
  const nSteps = 5;
  const pts = [];
  for (let i = 0; i < nSteps; i++) {
    const frac = i / (nSteps - 1);
    const idx = Math.min(coords.length - 1, Math.round(frac * (coords.length - 1)));
    pts.push({ idx: i, frac, lon: coords[idx][0], lat: coords[idx][1], etaMs: departMs + frac * rt.duration * 1000, km: Math.round((rt.distance / 1000) * frac) });
  }
  try {
    const lats = pts.map((p) => p.lat.toFixed(3)).join(',');
    const lons = pts.map((p) => p.lon.toFixed(3)).join(',');
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&hourly=temperature_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,visibility&forecast_days=3&timezone=auto`);
    const d = await r.json();
    const list = Array.isArray(d) ? d : [d];

    const rows = pts.map((p, i) => {
      const hr = list[i]?.hourly;
      const hi = hr ? matchHourlyIndex(hr.time, p.etaMs) : 0;
      const t = hr?.temperature_2m?.[hi] ?? 12;
      const pr = hr?.precipitation?.[hi] ?? 0;
      const prProb = hr?.precipitation_probability?.[hi] ?? 0;
      const ws = hr?.wind_speed_10m?.[hi] ?? 10;
      const gust = hr?.wind_gusts_10m?.[hi] ?? 15;
      const visKm = (hr?.visibility?.[hi] ?? 20000) / 1000;
      const code = hr?.weather_code?.[hi] ?? 1;
      const hz = classifyRoadHazards({ temperature_2m: t, precipitation: pr, visibility: visKm * 1000, wind_gusts_10m: gust, weather_code: code });
      const roadCls = hz.some((h) => h.code === 'VERGLAS') ? 'ice' : hz.some((h) => h.code === 'AQUA') ? 'aqua' : pr > 0.2 ? 'wet' : 'dry';
      const roadLbl = hz.length ? hz[0].label : pr > 0.2 ? 'CHAUSSÉE HUMIDE' : 'CHAUSSÉE SÈCHE';
      const kind = i === 0 ? `${icon('play')} Départ` : i === nSteps - 1 ? `${icon('flag')} Arrivée` : `Étape ${i}`;
      const lbl = i === 0 ? TR.from.name : i === nSteps - 1 ? TR.to.name : `Tronçon ${p.km} km`;
      return `<button type="button" class="rsw-step" data-lon="${p.lon}" data-lat="${p.lat}">
        <div class="rsw-track"><span class="rsw-dot"></span></div>
        <div class="rsw-loc"><span class="rsw-kind">${kind}</span><span class="rsw-place">${esc(lbl)}</span><span class="rsw-km">${p.km} km</span></div>
        <div class="rsw-wx"><span class="rsw-eta">${h24(new Date(p.etaMs).toISOString())}</span><div class="rsw-temp-row">${wmoSvg(code, 1)}<b>${fmtT(t)}</b></div></div>
        <div class="rsw-metrics"><span>Pluie : <b>${prProb}%</b> (${pr.toFixed(1)} mm)</span><span>Vent : <b>${fmtW(ws)}</b></span><span>Vis. : <b>${visKm.toFixed(0)} km</b></span></div>
        <div class="rsw-road ${roadCls}">${roadLbl}</div>
      </button>`;
    }).join('');
    panel.innerHTML = `<div class="rsw-sec-head"><div class="rsw-sec-title">${icon('rain')} Météo étape par étape</div><span class="rsw-sec-hint">Touchez pour centrer</span></div><div class="rsw-timeline">${rows}</div>`;
    $$('.rsw-step', panel).forEach((b) => {
      b.addEventListener('click', () => map?.flyTo({ center: [parseFloat(b.dataset.lon), parseFloat(b.dataset.lat)], zoom: 11.5 }));
    });
  } catch {
    panel.innerHTML = `<div class="note">Analyse étape par étape indisponible.</div>`;
  }
}

/* Driving Cockpit HUD, Speed Limit Sign & Battery Saver */
const MINI_RADAR = { map: null };

function inferSpeedLimitKmh(step) {
  if (TR.mode === 'bike') return 25;
  if (TR.mode === 'foot') return null;
  const txt = `${step?.street || ''} ${step?.instruction || ''}`;
  if (/\bA\d{1,3}\b/i.test(txt) || /autoroute/i.test(txt)) return 130;
  if (/\bN\d{1,3}\b|rocade|périphérique/i.test(txt)) return 90;
  if (/\bD\d{1,4}\b/i.test(txt)) return 80;
  return 50;
}

function renderCarCockpit() {
  if (!DRIVE.active) return;
  $('#carClock').textContent = SkyCore.formatClockTime();
  const c = S.w?.current;
  if (c) {
    const [svgId, desc] = wmo(c.weather_code, c.is_day);
    $('#carWxIco').innerHTML = weatherIcon(svgId, desc);
    $('#carWxTemp').textContent = fmtT(c.temperature_2m);
    $('#carWxDesc').textContent = desc;
    $('#carWxPlace').textContent = S.name;
    $('#carWxWind').textContent = fmtW(c.wind_speed_10m);
    $('#carWxGust').textContent = `Raf. ${fmtW(c.wind_gusts_10m)}`;
    $('#carWxPrecip').textContent = `${(c.precipitation || 0).toFixed(1)} mm`;
    $('#carWxVis').textContent = fmtV(c.visibility);
    $('#carWxPres').textContent = fmtP(c.pressure_msl);

    const hz = classifyRoadHazards(c);
    const alertBar = $('#carAlertBar');
    if (alertBar) {
      alertBar.classList.toggle('calm', hz.length === 0);
      $('#carAlertTitle').innerHTML = hz.length ? `${icon('alert')} ${esc(hz[0].label)}` : 'Conditions sereines';
      $('#carAlertText').textContent = hz.length ? 'Adaptez votre vitesse et vos distances de sécurité.' : 'Route dégagée, visibilité favorable.';
    }
  }
  const rt = TR.routes[TR.selected];
  if (rt) {
    const step = rt.steps?.[DRIVE.routeIndex] || rt.steps?.[0];
    const limit = inferSpeedLimitKmh(step);
    const signEl = $('#carSpeedLimit');
    if (signEl) {
      if (limit) { signEl.hidden = false; signEl.textContent = String(limit); }
      else signEl.hidden = true;
    }
    if (step) {
      $('#driveDist').textContent = SkyCore.formatDistance(step.distance);
      $('#driveInstruction').textContent = step.instruction || 'Continuer sur l’itinéraire';
    }
    $('#carEtaTime').textContent = SkyCore.formatETA(rt.duration);
    $('#carTripDur').textContent = SkyCore.formatDuration(rt.duration);
    $('#carTripDist').textContent = SkyCore.formatDistance(rt.distance);
  }
}

function startDriving() {
  if (!TR.routes.length) return;
  DRIVE.active = true;
  DRIVE.routeIndex = 0;
  $('#app')?.classList.add('driving-mode');
  $('#driveHUD').hidden = false;
  $('#routePanel').hidden = true;
  if (GPS.pos) drawGPS(GPS.pos, true);
  else if (TR.from) drawGPS({ lat: TR.from.lat, lon: TR.from.lon }, true);
  if (map && TR.from) map.easeTo({ center: [TR.from.lon, TR.from.lat], zoom: 16.5, pitch: 58, duration: 800 });
  renderCarCockpit();
  clearInterval(DRIVE.timer);
  DRIVE.timer = setInterval(() => { if (!document.hidden && DRIVE.active) renderCarCockpit(); }, 2000);
}

function updateDriving(pos) {
  if (!DRIVE.active || !TR.routes.length) return;
  const rt = TR.routes[TR.selected];
  const steps = rt.steps || [];
  if (steps[DRIVE.routeIndex]) {
    const st = steps[DRIVE.routeIndex];
    const d = dist(pos.lat, pos.lon, st.location[1], st.location[0]);
    if (d < 0.045 && DRIVE.routeIndex < steps.length - 1) DRIVE.routeIndex++;
  }
  if (!DRIVE.pausedFollow && map) {
    map.easeTo({ center: [pos.lon, pos.lat], bearing: Number.isFinite(GPS.heading) ? GPS.heading : map.getBearing(), pitch: 58, duration: 600 });
  }
  renderCarCockpit();
}

function stopDriving() {
  DRIVE.active = false;
  clearInterval(DRIVE.timer);
  clearInterval(DRIVE.simTimer);
  $('#app')?.classList.remove('driving-mode');
  $('#driveHUD').hidden = true;
  if (GPS.pos) drawGPS(GPS.pos, false);
  if (map) map.easeTo({ pitch: MAP.threeD ? 52 : 0, bearing: 0, duration: 600 });
}

function toggleDrivingSimulation() {
  if (DRIVE.simTimer) {
    clearInterval(DRIVE.simTimer);
    DRIVE.simTimer = null;
    $('#carSimBtn')?.classList.remove('sim-on');
    return;
  }
  const coords = TR.routes[TR.selected]?.geometry?.coordinates;
  if (!coords || coords.length < 2) return;
  $('#carSimBtn')?.classList.add('sim-on');
  let i = 0;
  DRIVE.simTimer = setInterval(() => {
    if (document.hidden || !DRIVE.active) return;
    i = Math.min(coords.length - 1, i + 2);
    const p = { lat: coords[i][1], lon: coords[i][0] };
    if (i > 0) GPS.heading = SkyCore.bearing({ lat: coords[i - 1][1], lon: coords[i - 1][0] }, p);
    drawGPS(p, true);
    updateDriving(p);
    if (i >= coords.length - 1) {
      clearInterval(DRIVE.simTimer);
      DRIVE.simTimer = null;
      $('#carSimBtn')?.classList.remove('sim-on');
      if (typeof toast === 'function') toast('Arrivé à destination.');
    }
  }, 450);
}

function setupTravel() {
  $('#routeChip')?.addEventListener('click', () => {
    TR.open = !TR.open;
    const rp = $('#routePanel');
    if (rp) rp.hidden = !TR.open;
    $('#app')?.classList.toggle('route-open', TR.open);
    if (TR.open && !TR.from && GPS.pos) {
      TR.from = { name: 'Ma position', lat: GPS.pos.lat, lon: GPS.pos.lon };
      $('#routeFromInput').value = 'Ma position';
    }
  });
  $('#routeClose')?.addEventListener('click', () => {
    TR.open = false;
    $('#routePanel').hidden = true;
    $('#app')?.classList.remove('route-open');
  });

  $$('.route-mode-btn').forEach((b) => {
    b.addEventListener('click', () => {
      TR.mode = b.dataset.mode || 'auto';
      $$('.route-mode-btn').forEach((x) => x.classList.toggle('on', x === b));
      syncCarSvgMode();
      if (TR.from && TR.to) calculateRoute();
    });
  });

  const wireRouteSearch = (inputId, which) => {
    const inp = $(inputId);
    if (!inp) return;
    inp.addEventListener('input', () => {
      clearTimeout(TR.searchTimer);
      TR.activeField = which;
      const q = inp.value.trim();
      if (q.length < 2) { $('#routeSearchResults').hidden = true; return; }
      TR.searchTimer = setTimeout(async () => {
        const list = await geocodePlaces(q, 5);
        const box = $('#routeSearchResults');
        if (!box) return;
        box.hidden = false;
        box.innerHTML = list.length
          ? list.map((p, idx) => `<button type="button" class="route-search-item" data-idx="${idx}">${icon('pin')}<span><b>${esc(p.name)}</b><small>${esc(p.sub)}</small></span></button>`).join('')
          : `<p>Aucun lieu trouvé pour "${esc(q)}".</p>`;
        $$('.route-search-item', box).forEach((btn) => {
          btn.addEventListener('click', () => {
            const pick = list[parseInt(btn.dataset.idx, 10)];
            if (!pick) return;
            TR[which] = pick;
            inp.value = pick.name;
            box.hidden = true;
          });
        });
      }, 280);
    });
  };
  wireRouteSearch('#routeFromInput', 'from');
  wireRouteSearch('#routeToInput', 'to');

  $('#routeUseGps')?.addEventListener('click', () => {
    if (!GPS.pos) { startGPS(false); return; }
    TR.from = { name: 'Ma position', lat: GPS.pos.lat, lon: GPS.pos.lon };
    $('#routeFromInput').value = 'Ma position';
  });
  $('#routeSwap')?.addEventListener('click', () => {
    const tmp = TR.from; TR.from = TR.to; TR.to = tmp;
    $('#routeFromInput').value = TR.from?.name || '';
    $('#routeToInput').value = TR.to?.name || '';
  });
  $('#routeCalculate')?.addEventListener('click', calculateRoute);
  $('#routeEditBtn')?.addEventListener('click', () => { $('#routePanel')?.classList.toggle('editing'); });
  $('#routeFit')?.addEventListener('click', fitRoute);
  $('#routeStartDrive')?.addEventListener('click', startDriving);
  $('#routeStepWeatherBtn')?.addEventListener('click', fetchRouteStepWeather);
  $('#routeShareBtn')?.addEventListener('click', shareRouteLink);
  $('#routeStepsBtn')?.addEventListener('click', () => {
    TR.stepsOpen = !TR.stepsOpen;
    $('#routeSteps').hidden = !TR.stepsOpen;
  });
  $('#clearRoute')?.addEventListener('click', () => {
    TR.routes = [];
    TR.elevation = null;
    $('#routeResult').hidden = true;
    $('#routePanel')?.classList.remove('has-route');
    $('#app')?.classList.remove('route-active');
    drawRouteOverlay();
  });

  $('#carExitBtn')?.addEventListener('click', stopDriving);
  $('#carStopBtn')?.addEventListener('click', stopDriving);
  $('#carSimBtn')?.addEventListener('click', toggleDrivingSimulation);
  $('#carRecenterBtn')?.addEventListener('click', () => {
    DRIVE.pausedFollow = false;
    const p = GPS.pos || TR.from;
    if (p && map) map.easeTo({ center: [p.lon, p.lat], zoom: 16.5, pitch: 58 });
  });
  $('#carBatBtn')?.addEventListener('click', () => {
    cfg.batterySaver = !cfg.batterySaver;
    save();
    $('#carBatBtn')?.classList.toggle('active', cfg.batterySaver);
    if (typeof WXFX !== 'undefined') WXFX.onLayerChange?.(cfg.layer);
    if (typeof toast === 'function') toast(cfg.batterySaver ? 'Économie de batterie activée.' : 'Mode normal activé.');
  });
  $('#carDockLayers')?.addEventListener('click', () => $('#layerPanel')?.classList.toggle('on'));
  $('#carDockRoute')?.addEventListener('click', () => { $('#routePanel').hidden = !$('#routePanel').hidden; });
  $('#carDockReport')?.addEventListener('click', () => $('#carIncidentPicker')?.toggleAttribute('hidden'));
  $('#carIncidentClose')?.addEventListener('click', () => $('#carIncidentPicker')?.setAttribute('hidden', ''));
  $$('#carIncidentPicker .cip-btn').forEach((b) => {
    b.addEventListener('click', () => {
      reportTrafficIncident(b.dataset.incType, b.dataset.incLabel);
      $('#carIncidentPicker')?.setAttribute('hidden', '');
    });
  });

  $('#layerReportJamBtn')?.addEventListener('click', () => {
    reportTrafficIncident('jam', 'Bouchon');
    $('#layerPanel')?.classList.remove('on');
  });
  $('#routeReportIncidentBtn')?.addEventListener('click', () => $('#routeIncidentForm')?.toggleAttribute('hidden'));
  $('#routeIncClose')?.addEventListener('click', () => $('#routeIncidentForm')?.setAttribute('hidden', ''));
  $$('#routeIncidentForm .rif-types button').forEach((b) => {
    b.addEventListener('click', () => {
      reportTrafficIncident(b.dataset.incType, b.dataset.incLabel);
      $('#routeIncidentForm')?.setAttribute('hidden', '');
    });
  });
}
