/* SkyCore — pure geographic, meteorological, astronomical & contour math utilities */
window.SkyCore = (() => {
  'use strict';

  const EARTH_RADIUS_KM = 6371;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const toRad = (deg) => deg * Math.PI / 180;
  const toDeg = (rad) => rad * 180 / Math.PI;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function formatNumber(n, decimals = 0) {
    if (!Number.isFinite(n)) return '—';
    return new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }).format(n);
  }

  function kmBetween(a, b) {
    const lat1 = toRad(a.lat), lat2 = toRad(b.lat);
    const dLat = lat2 - lat1, dLon = toRad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function bearing(a, b) {
    const lat1 = toRad(a.lat), lat2 = toRad(b.lat);
    const dLon = toRad(b.lon - a.lon);
    const y = Math.sin(dLon) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  /* Positive headwind = blowing against travel direction; negative = tailwind */
  function headwindComponent(routeBearingDeg, windFromDeg, windSpeedKmh) {
    const ws = Number(windSpeedKmh);
    if (!Number.isFinite(routeBearingDeg) || !Number.isFinite(windFromDeg) || !Number.isFinite(ws)) {
      return { headwindKmh: 0, crosswindKmh: 0, label: 'Vent négligeable' };
    }
    const diff = toRad(((windFromDeg - routeBearingDeg + 540) % 360) - 180);
    const headwindKmh = Math.round(ws * Math.cos(diff));
    const crosswindKmh = Math.round(Math.abs(ws * Math.sin(diff)));
    let label = 'Vent latéral';
    if (headwindKmh >= 8) label = 'Vent de face';
    else if (headwindKmh <= -8) label = 'Vent dans le dos';
    else if (Math.abs(headwindKmh) < 8 && crosswindKmh < 8) label = 'Vent faible';
    return { headwindKmh, crosswindKmh, label };
  }

  function routeDistanceKm(coords) {
    if (!Array.isArray(coords) || coords.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < coords.length; i++) {
      total += kmBetween({ lon: coords[i - 1][0], lat: coords[i - 1][1] }, { lon: coords[i][0], lat: coords[i][1] });
    }
    return total;
  }

  function distanceToSegmentKm(point, a, b) {
    const cosLat = Math.cos(toRad(point.lat));
    const px = point.lon * cosLat, py = point.lat;
    const ax = a[0] * cosLat, ay = a[1];
    const bx = b[0] * cosLat, by = b[1];
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1) : 0;
    const cx = (ax + t * dx) / (cosLat || 1), cy = ay + t * dy;
    return kmBetween(point, { lat: cy, lon: cx });
  }

  function distanceToRouteKm(point, coords) {
    if (!Array.isArray(coords) || coords.length === 0) return Infinity;
    if (coords.length === 1) return kmBetween(point, { lon: coords[0][0], lat: coords[0][1] });
    const step = coords.length > 500 ? 3 : 1;
    let best = Infinity;
    for (let i = 0; i < coords.length - 1; i += step) {
      const next = coords[Math.min(coords.length - 1, i + step)];
      const d = distanceToSegmentKm(point, coords[i], next);
      if (d < best) best = d;
    }
    return best;
  }

  function formatDistance(meters) {
    if (!Number.isFinite(meters) || meters < 0) return '—';
    if (meters < 950) return `${Math.round(meters / 10) * 10 || Math.round(meters)} m`;
    const km = meters / 1000;
    return km < 10 ? `${formatNumber(km, 1)} km` : `${formatNumber(km, 0)} km`;
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '—';
    const totalMinutes = Math.max(1, Math.round(seconds / 60));
    if (totalMinutes < 60) return `${totalMinutes} min`;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours} h ${minutes ? String(minutes).padStart(2, '0') : '00'}`;
  }

  function formatClockTime(date = new Date()) {
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  function formatETA(seconds, now = new Date()) {
    if (!Number.isFinite(seconds) || seconds < 0) return '—';
    return formatClockTime(new Date(now.getTime() + seconds * 1000));
  }

  function formatRelativeMinutes(minutes) {
    if (!Number.isFinite(minutes)) return '';
    if (minutes <= 0) return 'À jour';
    if (minutes < 60) return `Il y a ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    return `Il y a ${hours} h`;
  }

  function weatherGridBounds(center, zoom, count = 4) {
    const span = clamp(18 / Math.pow(1.45, zoom - 4), 0.14, 18);
    const cos = Math.max(0.28, Math.cos(toRad(center.lat)));
    const latStep = (span * 1.4) / count;
    const lonStep = (span * 1.65 / cos) / count;
    const lat0 = clamp(center.lat - (count - 1) * latStep / 2, -82, 82);
    const lon0 = center.lon - (count - 1) * lonStep / 2;
    const pts = [];
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        pts.push({
          lat: +clamp(lat0 + y * latStep, -85, 85).toFixed(3),
          lon: +(((lon0 + x * lonStep + 540) % 360) - 180).toFixed(3)
        });
      }
    }
    return pts;
  }

  const WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  function windCardinal(deg) {
    return WIND_DIRECTIONS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
  }
  function windFlowLabel(deg) {
    if (!Number.isFinite(deg)) return 'vent calme';
    return `${windCardinal(deg)} → ${windCardinal(deg + 180)}`;
  }

  function sunCurvePoint(sunriseIso, sunsetIso, nowIso) {
    const start = new Date(sunriseIso).getTime();
    const end = new Date(sunsetIso).getTime();
    const now = new Date(nowIso).getTime();
    const p = clamp((now - start) / Math.max(1, end - start), 0, 1);
    const x = 16 + p * 128;
    const y = 76 - Math.sin(p * Math.PI) * 58;
    return { p, x, y, isDaylight: now >= start && now <= end };
  }

  function sunExtras(sunriseIso, sunsetIso) {
    const start = new Date(sunriseIso).getTime();
    const end = new Date(sunsetIso).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    const durMin = Math.max(0, Math.round((end - start) / 60000));
    const h = Math.floor(durMin / 60), m = durMin % 60;
    const ghMornStart = formatClockTime(new Date(start));
    const ghMornEnd = formatClockTime(new Date(start + 50 * 60000));
    const ghEveStart = formatClockTime(new Date(end - 50 * 60000));
    const ghEveEnd = formatClockTime(new Date(end));
    return {
      daylightStr: `${h} h ${String(m).padStart(2, '0')}`,
      goldenMorning: `${ghMornStart} – ${ghMornEnd}`,
      goldenEvening: `${ghEveStart} – ${ghEveEnd}`
    };
  }

  function moonInfo(date = new Date()) {
    const synodic = 29.53058867;
    const ref = Date.UTC(2000, 0, 6, 18, 14, 0);
    const days = (date.getTime() - ref) / 86400000;
    const age = ((days % synodic) + synodic) % synodic;
    const frac = age / synodic;
    const illum = Math.round(((1 - Math.cos(2 * Math.PI * frac)) / 2) * 100);
    let name = 'Nouvelle lune';
    if (frac < 0.04 || frac >= 0.96) name = 'Nouvelle lune';
    else if (frac < 0.22) name = 'Premier croissant';
    else if (frac < 0.28) name = 'Premier quartier';
    else if (frac < 0.46) name = 'Gibbeuse croissante';
    else if (frac < 0.54) name = 'Pleine lune';
    else if (frac < 0.72) name = 'Gibbeuse décroissante';
    else if (frac < 0.78) name = 'Dernier quartier';
    else name = 'Dernier croissant';
    return { age: +age.toFixed(1), frac, illum, name };
  }

  function stargazingIndex(cloudPct, humPct, moonIllumPct) {
    const cloudPenalty = (Number(cloudPct) || 0) * 0.075;
    const humPenalty = Math.max(0, ((Number(humPct) || 60) - 65) * 0.04);
    const moonPenalty = (Number(moonIllumPct) || 0) * 0.015;
    const score = clamp(Math.round((10 - cloudPenalty - humPenalty - moonPenalty) * 10) / 10, 0, 10);
    let label = 'Conditions couvertes';
    if (score >= 8) label = 'Ciel optimal';
    else if (score >= 6) label = 'Bonnes conditions';
    else if (score >= 3.5) label = 'Observation partielle';
    return { score, label };
  }

  function feelsLikeDetailed(tempC, windKmh, relHum) {
    const t = Number(tempC), v = Math.max(0, Number(windKmh) || 0), rh = clamp(Number(relHum) || 50, 5, 100);
    if (!Number.isFinite(t)) return { windChillC: null, heatIndexC: null, modeLabel: 'Standard' };
    let windChillC = null, heatIndexC = null, modeLabel = 'Confort thermique';
    if (t <= 10 && v >= 4.8) {
      windChillC = 13.12 + 0.6215 * t - 11.37 * Math.pow(v, 0.16) + 0.3965 * t * Math.pow(v, 0.16);
      modeLabel = 'Refroidissement éolien';
    }
    if (t >= 26 && rh >= 40) {
      heatIndexC = -8.78469475556 + 1.61139411 * t + 2.33854883889 * rh - 0.14611605 * t * rh
        - 0.012308094 * t * t - 0.0164248277778 * rh * rh + 0.002211732 * t * t * rh
        + 0.00072546 * t * rh * rh - 0.000003582 * t * t * rh * rh;
      modeLabel = 'Indice chaleur (Heat Index)';
    }
    return {
      windChillC: windChillC !== null ? Math.round(windChillC * 10) / 10 : null,
      heatIndexC: heatIndexC !== null ? Math.round(heatIndexC * 10) / 10 : null,
      modeLabel
    };
  }

  function seasonalNormalC(lat, date = new Date()) {
    const start = new Date(date.getFullYear(), 0, 0);
    const doy = Math.floor((date - start) / 86400000);
    const absLat = Math.abs(Number(lat) || 46);
    const meanAnnual = 27 - absLat * 0.36;
    const amp = clamp(3 + (absLat - 15) * 0.23, 2.5, 14);
    const peakDoy = (Number(lat) || 46) >= 0 ? 202 : 20;
    return Math.round((meanAnnual + amp * Math.cos(2 * Math.PI * (doy - peakDoy) / 365)) * 10) / 10;
  }

  /* Marching Squares contour extraction & H/B centers on rectangular NxN grid */
  function gridIsolines(cells, key, interval = 4) {
    if (!Array.isArray(cells) || cells.length < 9) return { lines: [], centers: [] };
    const n = Math.round(Math.sqrt(cells.length));
    if (n * n !== cells.length) return { lines: [], centers: [] };

    const grid = [];
    let minV = Infinity, maxV = -Infinity;
    for (let r = 0; r < n; r++) {
      grid[r] = [];
      for (let c = 0; c < n; c++) {
        const item = cells[r * n + c];
        const v = Number(item ? item[key] : NaN);
        grid[r][c] = { lon: item.lon, lat: item.lat, v };
        if (Number.isFinite(v)) {
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
      }
    }
    if (!Number.isFinite(minV) || !Number.isFinite(maxV) || maxV - minV < interval * 0.4) {
      return { lines: [], centers: [] };
    }

    const startLevel = Math.ceil(minV / interval) * interval;
    const endLevel = Math.floor(maxV / interval) * interval;
    const lines = [];

    const interp = (a, b, lvl) => {
      const denom = b.v - a.v;
      const t = Math.abs(denom) < 1e-6 ? 0.5 : clamp((lvl - a.v) / denom, 0, 1);
      return [a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t];
    };

    for (let lvl = startLevel; lvl <= endLevel; lvl += interval) {
      for (let r = 0; r < n - 1; r++) {
        for (let c = 0; c < n - 1; c++) {
          const bl = grid[r][c], br = grid[r][c + 1], tr = grid[r + 1][c + 1], tl = grid[r + 1][c];
          if (![bl.v, br.v, tr.v, tl.v].every(Number.isFinite)) continue;
          const b0 = bl.v >= lvl ? 1 : 0;
          const b1 = br.v >= lvl ? 2 : 0;
          const b2 = tr.v >= lvl ? 4 : 0;
          const b3 = tl.v >= lvl ? 8 : 0;
          const mask = b0 | b1 | b2 | b3;
          if (mask === 0 || mask === 15) continue;

          const pts = [];
          if ((mask & 1) !== ((mask >> 1) & 1)) pts.push(interp(bl, br, lvl));
          if (((mask >> 1) & 1) !== ((mask >> 2) & 1)) pts.push(interp(br, tr, lvl));
          if (((mask >> 2) & 1) !== ((mask >> 3) & 1)) pts.push(interp(tr, tl, lvl));
          if (((mask >> 3) & 1) !== (mask & 1)) pts.push(interp(tl, bl, lvl));

          if (pts.length >= 2) {
            lines.push({
              type: 'Feature',
              properties: { level: Math.round(lvl), label: key === 'pres' ? `${Math.round(lvl)} hPa` : `${Math.round(lvl)}°` },
              geometry: { type: 'LineString', coordinates: [pts[0], pts[1]] }
            });
            if (pts.length === 4) {
              lines.push({
                type: 'Feature',
                properties: { level: Math.round(lvl), label: key === 'pres' ? `${Math.round(lvl)} hPa` : `${Math.round(lvl)}°` },
                geometry: { type: 'LineString', coordinates: [pts[2], pts[3]] }
              });
            }
          }
        }
      }
    }

    const centers = [];
    if (key === 'pres' && n >= 3) {
      for (let r = 1; r < n - 1; r++) {
        for (let c = 1; c < n - 1; c++) {
          const cur = grid[r][c];
          if (!Number.isFinite(cur.v)) continue;
          let isMax = true, isMin = true;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nv = grid[r + dr][c + dc].v;
              if (!Number.isFinite(nv)) { isMax = false; isMin = false; continue; }
              if (nv >= cur.v) isMax = false;
              if (nv <= cur.v) isMin = false;
            }
          }
          if (isMax && cur.v >= 1016) {
            centers.push({
              type: 'Feature',
              properties: { kind: 'H', pressure: Math.round(cur.v), label: `H ${Math.round(cur.v)}` },
              geometry: { type: 'Point', coordinates: [cur.lon, cur.lat] }
            });
          } else if (isMin && cur.v <= 1010) {
            centers.push({
              type: 'Feature',
              properties: { kind: 'B', pressure: Math.round(cur.v), label: `B ${Math.round(cur.v)}` },
              geometry: { type: 'Point', coordinates: [cur.lon, cur.lat] }
            });
          }
        }
      }
    }
    return { lines, centers };
  }

  function computeEnsembleReliability(arome, icon, ecmwf) {
    const vals = [arome, icon, ecmwf].map(Number).filter(Number.isFinite);
    if (vals.length < 2) return { reliability: 78, spread: 0.8 };
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length;
    const std = Math.sqrt(variance);
    const reliability = Math.round(clamp(97 - std * 12, 35, 98));
    return { reliability, spread: Math.round(std * 10) / 10 };
  }

  function airQualityCategory(aqi) {
    if (aqi == null) return ['Indisponible', '#7f8cff'];
    if (aqi <= 20) return ['Bonne', '#3ec97b'];
    if (aqi <= 40) return ['Correcte', '#9ad94a'];
    if (aqi <= 60) return ['Moyenne', '#f2d33b'];
    if (aqi <= 80) return ['Dégradée', '#ff9b3a'];
    if (aqi <= 100) return ['Mauvaise', '#ff5252'];
    return ['Très mauvaise', '#b24bd6'];
  }
  function airQualityPosition(aqi) {
    return clamp((aqi ?? 0) / 120 * 100, 2, 98);
  }

  function normalizeSearchQuery(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
  function dedupePlaces(list) {
    const seen = new Set();
    return (list || []).filter((p) => {
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return false;
      const key = `${normalizeSearchQuery(p.name)}|${p.lat.toFixed(1)}|${p.lon.toFixed(1)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function parseHash(hash) {
    const raw = (hash || '').replace(/^#/, '');
    if (!raw) return null;
    const [main, qs] = raw.split('?');
    const parts = (main || '').split(',');
    const lat = parseFloat(parts[0]), lon = parseFloat(parts[1]), zoom = parseFloat(parts[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const out = {
      lat: clamp(lat, -85, 85),
      lon: ((lon + 540) % 360) - 180,
      zoom: Number.isFinite(zoom) ? clamp(zoom, 2, 17) : 7.5,
      name: parts[3] ? decodeURIComponent(parts.slice(3).join(',')) : '',
      layer: '',
      timeOffsetH: 0,
      route: null
    };
    if (qs) {
      const sp = new URLSearchParams(qs);
      if (sp.get('layer')) out.layer = sp.get('layer');
      if (sp.get('time') !== null) out.timeOffsetH = clamp(parseInt(sp.get('time'), 10) || 0, 0, 48);
      if (sp.get('from') && sp.get('to')) {
        out.route = {
          from: sp.get('from'),
          to: sp.get('to'),
          mode: sp.get('mode') || 'auto',
          departAt: sp.get('depart') || ''
        };
      }
    }
    return out;
  }

  function formatHash(lat, lon, zoom, name, opts = {}) {
    const base = `#${lat.toFixed(4)},${lon.toFixed(4)},${zoom.toFixed(1)},${encodeURIComponent(name || '')}`;
    const sp = new URLSearchParams();
    if (opts.layer) sp.set('layer', opts.layer);
    if (Number.isFinite(opts.timeOffsetH) && opts.timeOffsetH > 0) sp.set('time', String(Math.round(opts.timeOffsetH)));
    if (opts.route && opts.route.from && opts.route.to) {
      sp.set('from', opts.route.from);
      sp.set('to', opts.route.to);
      if (opts.route.mode) sp.set('mode', opts.route.mode);
      if (opts.route.departAt) sp.set('depart', opts.route.departAt);
    }
    const qs = sp.toString();
    return qs ? `${base}?${qs}` : base;
  }

  function normalizeRouteQuery(s) {
    return String(s || '')
      .replace(/[’']/g, ' ')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  return {
    clamp, toRad, toDeg, esc, formatNumber, kmBetween, bearing, headwindComponent,
    routeDistanceKm, distanceToRouteKm, formatDistance, formatDuration, formatClockTime,
    formatETA, formatRelativeMinutes, weatherGridBounds, windCardinal, windFlowLabel,
    sunCurvePoint, sunExtras, moonInfo, stargazingIndex, feelsLikeDetailed,
    seasonalNormalC, gridIsolines, computeEnsembleReliability,
    airQualityCategory, airQualityPosition, normalizeSearchQuery, dedupePlaces,
    parseHash, formatHash, normalizeRouteQuery
  };
})();
