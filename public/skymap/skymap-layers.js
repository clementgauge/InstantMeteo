/* SkyMap Layers, Timeline +48h, Nowcast Extrapolation, Isolines, Vigilance, Lightning, Split Compare & Probe */
'use strict';

const OKABE_ITO_STOPS = [
  [0, '#0072B2'],
  [0.25, '#56B4E9'],
  [0.5, '#009E73'],
  [0.72, '#F0E442'],
  [0.88, '#E69F00'],
  [1, '#D55E00']
];

const LAYERS = {
  cloud:      { cat: 'atmos', icon: 'cloud', title: 'Nuages', unit: '%', min: 0, max: 100, key: 'cloud', lbl: ['0%', '50%', '100%'], stops: [[0, 'rgba(20,30,65,0)'], [0.35, 'rgba(130,170,220,.42)'], [0.7, 'rgba(195,215,240,.72)'], [1, 'rgba(248,252,255,.92)']] },
  radar:      { cat: 'precip', icon: 'rain', title: 'Radar & Nowcast', unit: 'mm/h', min: 0, max: 30, key: 'prec', lbl: ['0 mm', '5 mm', '30+ mm'], stops: [[0, 'rgba(20,40,90,0)'], [0.15, '#2563eb'], [0.45, '#10b981'], [0.72, '#facc15'], [0.9, '#ef4444'], [1, '#a855f7']] },
  wind:       { cat: 'atmos', icon: 'wind', title: 'Vent (10 m)', unit: 'km/h', min: 0, max: 80, key: 'ws', lbl: ['Calme', '40 km/h', '80+ km/h'], stops: [[0, '#38bdf8'], [0.35, '#22c55e'], [0.65, '#facc15'], [0.85, '#f97316'], [1, '#e11d48']] },
  gust:       { cat: 'atmos', icon: 'wind', title: 'Rafales', unit: 'km/h', min: 0, max: 110, key: 'gust', lbl: ['0 km/h', '55 km/h', '110+ km/h'], stops: [[0, '#38bdf8'], [0.35, '#34d399'], [0.6, '#fbbf24'], [0.82, '#f97316'], [1, '#dc2626']] },
  temp:       { cat: 'atmos', icon: 'thermo', title: 'Température', unit: '°C', min: -15, max: 40, key: 't', lbl: ['-15°', '12°', '40°'], stops: [[0, '#6366f1'], [0.28, '#38bdf8'], [0.52, '#34d399'], [0.75, '#fbbf24'], [0.9, '#f97316'], [1, '#dc2626']] },
  hum:        { cat: 'atmos', icon: 'drop', title: 'Humidité', unit: '%', min: 15, max: 100, key: 'hum', lbl: ['15%', '55%', '100%'], stops: [[0, '#f59e0b'], [0.4, '#fde047'], [0.7, '#34d399'], [1, '#2563eb']] },
  pres:       { cat: 'atmos', icon: 'gauge', title: 'Pression & Isobares', unit: 'hPa', min: 980, max: 1040, key: 'pres', lbl: ['980', '1013 hPa', '1040'], stops: [[0, '#7c3aed'], [0.4, '#38bdf8'], [0.6, '#34d399'], [0.82, '#fbbf24'], [1, '#f97316']] },
  dew:        { cat: 'atmos', icon: 'drop', title: 'Point de rosée', unit: '°C', min: -15, max: 28, key: 'dew', lbl: ['-15°', '8°', '28°'], stops: [[0, '#64748b'], [0.35, '#38bdf8'], [0.65, '#34d399'], [1, '#f59e0b']] },
  vis:        { cat: 'atmos', icon: 'eye', title: 'Visibilité', unit: 'km', min: 0, max: 30, key: 'visKm', lbl: ['Brouillard', '10 km', '30 km'], stops: [[0, '#ef4444'], [0.3, '#f59e0b'], [0.65, '#38bdf8'], [1, '#22c55e']] },
  uv:         { cat: 'atmos', icon: 'sun', title: 'Indice UV', unit: 'UV', min: 0, max: 11, key: 'uv', lbl: ['0', '5 Modéré', '11+ Extrême'], stops: [[0, '#22c55e'], [0.35, '#facc15'], [0.65, '#f97316'], [0.85, '#ef4444'], [1, '#a855f7']] },
  snow:       { cat: 'precip', icon: 'snow', title: 'Neige & Gel', unit: 'cm/h', min: 0, max: 8, key: 'snow', lbl: ['0 cm', '3 cm', '8+ cm'], stops: [[0, 'rgba(30,58,138,0)'], [0.2, '#93c5fd'], [0.6, '#e0f2fe'], [1, '#c084fc']] },
  cloud_low:  { cat: 'precip', icon: 'cloud', title: 'Nuages bas', unit: '%', min: 0, max: 100, key: 'cLow', lbl: ['0%', '50%', '100%'], stops: [[0, 'rgba(20,30,65,0)'], [0.4, 'rgba(148,163,184,.55)'], [1, 'rgba(226,232,240,.9)']] },
  cloud_mid:  { cat: 'precip', icon: 'cloud', title: 'Nuages moyens', unit: '%', min: 0, max: 100, key: 'cMid', lbl: ['0%', '50%', '100%'], stops: [[0, 'rgba(20,30,65,0)'], [0.4, 'rgba(125,211,252,.5)'], [1, 'rgba(224,242,254,.88)']] },
  cloud_high: { cat: 'precip', icon: 'cloud', title: 'Nuages hauts', unit: '%', min: 0, max: 100, key: 'cHigh', lbl: ['0%', '50%', '100%'], stops: [[0, 'rgba(20,30,65,0)'], [0.4, 'rgba(167,139,250,.48)'], [1, 'rgba(237,233,254,.85)']] },
  cape:       { cat: 'precip', icon: 'storm', title: 'Orage (CAPE)', unit: 'J/kg', min: 0, max: 2500, key: 'cape', lbl: ['0 J/kg', '1000', '2500+'], stops: [[0, 'rgba(15,23,42,0)'], [0.2, '#38bdf8'], [0.5, '#facc15'], [0.78, '#f97316'], [1, '#e11d48']] },
  aqi:        { cat: 'air', icon: 'leaf', title: "Qualité de l'air", unit: 'IQA', min: 0, max: 120, key: 'aqi', lbl: ['Bon (0)', 'Moyen (50)', 'Mauvais (100+)'], stops: [[0, '#22c55e'], [0.35, '#a3e635'], [0.55, '#facc15'], [0.8, '#f97316'], [1, '#dc2626']] },
  pollen:     { cat: 'air', icon: 'leaf', title: 'Pollens', unit: 'gr/m³', min: 0, max: 120, key: 'pollen', lbl: ['Faible', 'Modéré', 'Élevé'], stops: [[0, '#22c55e'], [0.35, '#fde047'], [0.7, '#f97316'], [1, '#e11d48']] },
  marine:     { cat: 'alert', icon: 'wave', title: 'Houle & Vagues', unit: 'm', min: 0, max: 6, key: 'wave', lbl: ['0 m', '2.5 m', '6+ m'], stops: [[0, '#0ea5e9'], [0.35, '#14b8a6'], [0.65, '#facc15'], [0.85, '#f97316'], [1, '#dc2626']] },
  vigilance:  { cat: 'alert', icon: 'alert', title: 'Vigilance MF', unit: 'Niveau', min: 0, max: 3, key: 'vig', lbl: ['Vert', 'Jaune / Orange', 'Rouge'], stops: [[0, '#22c55e'], [0.33, '#facc15'], [0.66, '#f97316'], [1, '#ef4444']] },
  lightning:  { cat: 'alert', icon: 'storm', title: 'Foudre (30 min)', unit: 'impacts', min: 0, max: 50, key: 'cape', lbl: ['Calme', 'Cellules', 'Orages actifs'], stops: [[0, 'rgba(0,0,0,0)'], [0.45, '#fde047'], [0.75, '#f97316'], [1, '#ef4444']] }
};

function layerStops(L) {
  return cfg.daltonien ? OKABE_ITO_STOPS : (L.stops || OKABE_ITO_STOPS);
}

function getLayerLegendGradient(L) {
  const stops = layerStops(L);
  return `linear-gradient(90deg, ${stops.map(([p, col]) => `${col} ${Math.round(p * 100)}%`).join(', ')})`;
}

/* Safe forecast-time value lookup from pre-fetched 48h GRID cell */
function gridCellSnapshot(cell, offsetH = cfg.forecastOffsetH || 0) {
  if (!cell) return null;
  const h = SkyCore.clamp(Math.round(offsetH), 0, 47);
  if (h === 0 || !cell.hourly) return cell;
  const hr = cell.hourly;
  const idx = Math.min(h, (hr.time?.length || 1) - 1);
  return {
    ...cell,
    t: hr.temperature_2m?.[idx] ?? cell.t,
    hum: hr.relative_humidity_2m?.[idx] ?? cell.hum,
    pres: hr.pressure_msl?.[idx] ?? cell.pres,
    ws: hr.wind_speed_10m?.[idx] ?? cell.ws,
    wd: hr.wind_direction_10m?.[idx] ?? cell.wd,
    gust: hr.wind_gusts_10m?.[idx] ?? cell.gust,
    cloud: hr.cloud_cover?.[idx] ?? cell.cloud,
    cLow: hr.cloud_cover_low?.[idx] ?? cell.cLow,
    cMid: hr.cloud_cover_mid?.[idx] ?? cell.cMid,
    cHigh: hr.cloud_cover_high?.[idx] ?? cell.cHigh,
    dew: hr.dew_point_2m?.[idx] ?? cell.dew,
    visKm: hr.visibility?.[idx] != null ? hr.visibility[idx] / 1000 : cell.visKm,
    uv: hr.uv_index?.[idx] ?? cell.uv,
    snow: hr.snowfall?.[idx] ?? cell.snow,
    freezeM: hr.freezing_level_height?.[idx] ?? cell.freezeM,
    cape: hr.cape?.[idx] ?? cell.cape,
    prec: hr.precipitation?.[idx] ?? cell.prec,
    code: hr.weather_code?.[idx] ?? cell.code,
    day: hr.is_day?.[idx] ?? cell.day,
    aqi: cell.aqiHourly?.[idx] ?? cell.aqi,
    pollen: cell.pollenHourly?.[idx] ?? cell.pollen,
    wave: cell.waveHourly?.[idx] ?? cell.wave
  };
}

function getGridSnapshot(offsetH = cfg.forecastOffsetH || 0) {
  return (GRID.cells || []).map((c) => gridCellSnapshot(c, offsetH)).filter(Boolean);
}

/* Spatial interpolation at arbitrary map coordinates (lon, lat) */
function probeAtPoint(lon, lat, offsetH = cfg.forecastOffsetH || 0) {
  const cells = getGridSnapshot(offsetH);
  if (!cells.length) return null;
  let wSum = 0, tSum = 0, wsSum = 0, precSum = 0, humSum = 0, capeSum = 0;
  let uSum = 0, vSum = 0;
  for (const c of cells) {
    const d2 = Math.max(1e-5, (c.lat - lat) ** 2 + (c.lon - lon) ** 2);
    const w = 1 / d2;
    wSum += w;
    tSum += (c.t ?? 0) * w;
    wsSum += (c.ws ?? 0) * w;
    precSum += (c.prec ?? 0) * w;
    humSum += (c.hum ?? 50) * w;
    capeSum += (c.cape ?? 0) * w;
    const rad = SkyCore.toRad(c.wd ?? 0);
    uSum += Math.sin(rad) * w;
    vSum += Math.cos(rad) * w;
  }
  const wd = (SkyCore.toDeg(Math.atan2(uSum, vSum)) + 360) % 360;
  return {
    t: tSum / wSum,
    ws: wsSum / wSum,
    wd,
    prec: precSum / wSum,
    hum: humSum / wSum,
    cape: capeSum / wSum
  };
}

/* RainViewer + Advected Nowcast (+15m .. +120m) via wxradar:// protocol */
function recolorRadarPixels(d) {
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 8) { d[i + 3] = 0; continue; }
    const l = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
    if (l < 0.08) { d[i + 3] = 0; continue; }
    let r, g, b;
    if (cfg.daltonien) {
      if (l < 0.35) { r = 86; g = 180; b = 233; }
      else if (l < 0.6) { r = 0; g = 158; b = 115; }
      else if (l < 0.82) { r = 240; g = 228; b = 66; }
      else { r = 213; g = 94; b = 0; }
    } else {
      if (l < 0.32) { r = 56; g = 189; b = 248; }
      else if (l < 0.55) { r = 34; g = 211; b = 153; }
      else if (l < 0.78) { r = 250; g = 204; b = 21; }
      else { r = 244; g = 63; b = 94; }
    }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
    d[i + 3] = Math.min(255, Math.round(a * 0.92));
  }
}

async function recolorRainViewerTile(url, advectMin = 0) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`radar tile ${res.status}`);
  const bmp = await createImageBitmap(await res.blob());
  const cv = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = cv.getContext('2d');
  if (advectMin > 0) {
    const ws = Math.max(10, Number(S.w?.current?.wind_speed_10m ?? 26));
    const wd = Number(S.w?.current?.wind_direction_10m ?? 255);
    const moveRad = SkyCore.toRad((wd + 180) % 360);
    const pxShift = SkyCore.clamp((advectMin / 60) * (ws * 0.55), 2, 74);
    const dx = Math.sin(moveRad) * pxShift;
    const dy = -Math.cos(moveRad) * pxShift;
    ctx.globalAlpha = Math.max(0.55, 1 - advectMin / 320);
    ctx.drawImage(bmp, dx, dy);
  } else {
    ctx.drawImage(bmp, 0, 0);
  }
  bmp.close?.();
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  recolorRadarPixels(img.data);
  ctx.putImageData(img, 0, 0);
  const out = await cv.convertToBlob({ type: 'image/png' });
  return { data: await out.arrayBuffer() };
}

if (typeof maplibregl !== 'undefined' && maplibregl.addProtocol) {
  maplibregl.addProtocol('wxradar', (params, abortController) => {
    const raw = params.url.replace(/^wxradar:\/\//, '');
    const [urlPart, advPart] = raw.split('#adv=');
    const advMin = parseInt(advPart || '0', 10) || 0;
    const p = recolorRainViewerTile(decodeURIComponent(urlPart), advMin);
    if (abortController?.signal) {
      abortController.signal.addEventListener('abort', () => {}, { once: true });
    }
    return p;
  });
}

function setRadarTile(f) {
  if (!map || !MAP.ready || !f) return;
  const src = map.getSource('sky-radar');
  if (!src) return;
  const realUrl = encodeURIComponent(`${RAD.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`);
  const adv = f.advectMin || 0;
  try {
    src.setTiles([`wxradar://${realUrl}#adv=${adv}`]);
  } catch {}
}

async function initRadar() {
  if (RAD.loaded && Date.now() - RAD.ts < 120000) return;
  try {
    const r = await fetch('https://api.rainviewer.com/public/weather-maps.json');
    if (!r.ok) throw new Error('rv');
    const d = await r.json();
    const past = (d?.radar?.past || []).slice(-10);
    if (!past.length) throw new Error('empty');
    RAD.host = d.host || 'https://tilecache.rainviewer.com';
    const last = past[past.length - 1];
    const futureOffsets = [15, 30, 60, 90, 120];
    const nowcastFrames = futureOffsets.map((m) => ({
      time: last.time + m * 60,
      path: last.path,
      isNowcast: true,
      advectMin: m
    }));
    RAD.frames = [...past.map((f) => ({ ...f, isNowcast: false, advectMin: 0 })), ...nowcastFrames];
    RAD.ts = Date.now();
    RAD.loaded = true;
    RAD.failed = 0;
    S.frame = past.length - 1;
    updateRadarUI();
  } catch {
    RAD.failed++;
  }
}

function updateRadarUI() {
  if (!RAD.frames.length) return;
  const sl = $('#slider');
  if (sl) {
    sl.max = String(RAD.frames.length - 1);
    sl.value = String(S.frame);
  }
  const f = RAD.frames[S.frame];
  if (f) {
    const d = new Date(f.time * 1000);
    if ($('#frameTime')) {
      $('#frameTime').textContent = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }
    const pill = $('#radarNowcastPill');
    if (pill) {
      if (f.isNowcast) {
        pill.hidden = false;
        pill.textContent = `Prévision +${f.advectMin} min`;
      } else {
        pill.hidden = true;
      }
    }
    setRadarTile(f);
  }
}

function playRadar(play) {
  clearInterval(S.timer);
  S.timer = null;
  if ($('#play')) $('#play').innerHTML = play ? icon('pause') : icon('play');
  if (!play) return;
  S.timer = setInterval(() => {
    if (document.hidden || !RAD.frames.length) return;
    S.frame = (S.frame + 1) % RAD.frames.length;
    updateRadarUI();
  }, S.speed);
}

/* Floating "Pluie dans X min" countdown bubble */
function updateRainCountdownChip(w) {
  const chip = $('#rainCountdownChip');
  if (!chip) return;
  if (!w || !w.now) {
    chip.hidden = true;
    return;
  }
  const n = w.now;
  if (n.rain && n.mins > 0) {
    chip.hidden = false;
    chip.innerHTML = `${icon('rain')} <span>Pluie dans ${n.mins} min</span>`;
  } else if (n.rain && n.mins === 0) {
    chip.hidden = false;
    chip.innerHTML = `${icon('rain')} <span>Pluie en cours (${n.mm > 0 ? n.mm.toFixed(1) + ' mm/h' : 'averse'})</span>`;
  } else {
    chip.hidden = true;
  }
}

/* Météo-France Vigilance GeoJSON Cache & Renderer */
const VIG_STATE = { geojson: null, alerts: {}, details: {}, loading: false, lastAt: 0 };

async function loadVigilanceData() {
  if (VIG_STATE.loading) return;
  if (VIG_STATE.geojson && Date.now() - VIG_STATE.lastAt < 180000) {
    applyVigilanceLayer();
    return;
  }
  VIG_STATE.loading = true;
  try {
    const [geoRes, apiRes] = await Promise.all([
      VIG_STATE.geojson ? Promise.resolve(null) : fetch('/data/france-departements.geojson'),
      fetch('/api/vigilance-meteofrance')
    ]);
    if (geoRes && geoRes.ok) VIG_STATE.geojson = await geoRes.json();
    if (apiRes && apiRes.ok) {
      const data = await apiRes.json();
      VIG_STATE.alerts = data.departmentAlerts || {};
      VIG_STATE.details = data.departmentDetails || {};
      VIG_STATE.lastAt = Date.now();
    }
    applyVigilanceLayer();
  } catch {}
  finally {
    VIG_STATE.loading = false;
  }
}

function vigilanceColor(level) {
  if (cfg.daltonien) {
    if (level === 'ROUGE') return '#D55E00';
    if (level === 'ORANGE') return '#E69F00';
    if (level === 'JAUNE') return '#F0E442';
    return '#009E73';
  }
  if (level === 'ROUGE') return '#ef4444';
  if (level === 'ORANGE') return '#f97316';
  if (level === 'JAUNE') return '#facc15';
  return '#22c55e';
}

function applyVigilanceLayer() {
  if (!map || !MAP.ready) return;
  const src = map.getSource('sky-vigilance');
  if (!src || !VIG_STATE.geojson) return;
  const vis = cfg.layer === 'vigilance' ? 'visible' : 'none';
  try {
    map.setLayoutProperty('sky-vigilance-fill', 'visibility', vis);
    map.setLayoutProperty('sky-vigilance-line', 'visibility', vis);
  } catch {}
  if (vis !== 'visible') return;

  const features = (VIG_STATE.geojson.features || []).map((f) => {
    const code = String(f.properties?.code || '');
    const level = VIG_STATE.alerts[code] || 'VERT';
    const detail = VIG_STATE.details[code] || null;
    return {
      ...f,
      properties: {
        ...f.properties,
        level,
        color: vigilanceColor(level),
        stroke: level === 'VERT' ? 'rgba(226,232,240,0.45)' : '#ffffff',
        label: detail?.label || `Vigilance ${level}`
      }
    };
  });
  try { src.setData({ type: 'FeatureCollection', features }); } catch {}
}

/* Real-Time Lightning Strikes (NASA EONET + Convective Cells in 30 min) */
const LIGHTNING_STATE = { eonet: [], lastAt: 0 };

async function loadLightningEvents() {
  if (Date.now() - LIGHTNING_STATE.lastAt < 180000) {
    applyLightningLayer();
    return;
  }
  try {
    const r = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?category=severeStorms&status=open&days=1');
    if (r.ok) {
      const d = await r.json();
      const pts = [];
      for (const ev of (d.events || []).slice(0, 40)) {
        const g = (ev.geometry || [])[0];
        if (g && Array.isArray(g.coordinates) && g.coordinates.length >= 2) {
          pts.push({
            type: 'Feature',
            properties: { title: ev.title || 'Cellule orageuse', src: 'NASA EONET' },
            geometry: { type: 'Point', coordinates: [Number(g.coordinates[0]), Number(g.coordinates[1])] }
          });
        }
      }
      LIGHTNING_STATE.eonet = pts;
      LIGHTNING_STATE.lastAt = Date.now();
    }
  } catch {}
  applyLightningLayer();
}

function applyLightningLayer() {
  if (!map || !MAP.ready) return;
  const src = map.getSource('sky-lightning');
  if (!src) return;
  const show = cfg.layer === 'lightning' || cfg.layer === 'cape';
  const vis = show ? 'visible' : 'none';
  try {
    map.setLayoutProperty('sky-lightning-glow', 'visibility', vis);
    map.setLayoutProperty('sky-lightning-core', 'visibility', vis);
  } catch {}
  if (!show) return;

  const snap = getGridSnapshot(cfg.forecastOffsetH || 0);
  const localStorms = snap
    .filter((c) => (c.cape || 0) >= 500 || (c.code || 0) >= 95)
    .map((c) => ({
      type: 'Feature',
      properties: { title: `Activité convective (CAPE ${Math.round(c.cape || 0)} J/kg)`, src: 'Radar convectif' },
      geometry: { type: 'Point', coordinates: [c.lon, c.lat] }
    }));

  try {
    src.setData({ type: 'FeatureCollection', features: [...localStorms, ...LIGHTNING_STATE.eonet] });
  } catch {}
}

/* Marching Squares Isolines (Isobares & Isothermes + H/B) */
function applyGridIsolines(targetMap = map, layerId = cfg.layer, offsetH = cfg.forecastOffsetH || 0) {
  if (!targetMap || !targetMap.getSource) return;
  const srcIso = targetMap.getSource('sky-isolines');
  const srcCenters = targetMap.getSource('sky-pressure-centers');
  if (!srcIso || !srcCenters) return;

  const showPres = layerId === 'pres';
  const showTemp = layerId === 'temp';
  const visIso = (showPres || showTemp) ? 'visible' : 'none';
  const visCtr = showPres ? 'visible' : 'none';

  try {
    targetMap.setLayoutProperty('sky-isolines-line', 'visibility', visIso);
    targetMap.setLayoutProperty('sky-isolines-label', 'visibility', visIso);
    targetMap.setLayoutProperty('sky-pressure-centers-badge', 'visibility', visCtr);
    targetMap.setLayoutProperty('sky-pressure-centers-text', 'visibility', visCtr);
  } catch {}

  if (!showPres && !showTemp) return;
  const snap = getGridSnapshot(offsetH);
  const res = SkyCore.gridIsolines(snap, showPres ? 'pres' : 'temp', showPres ? 3 : 3);
  try {
    srcIso.setData({ type: 'FeatureCollection', features: res.lines });
    srcCenters.setData({ type: 'FeatureCollection', features: res.centers });
  } catch {}
}

function buildFieldGeoJSON(layerId, offsetH = cfg.forecastOffsetH || 0) {
  const L = LAYERS[layerId] || LAYERS.cloud;
  const snap = getGridSnapshot(offsetH);
  return {
    type: 'FeatureCollection',
    features: snap.map((c) => {
      const raw = Number(c[L.key] ?? 0);
      const norm = SkyCore.clamp((raw - L.min) / Math.max(0.001, L.max - L.min), 0, 1);
      return {
        type: 'Feature',
        properties: { t: norm, raw },
        geometry: { type: 'Point', coordinates: [c.lon, c.lat] }
      };
    })
  };
}

function applyFieldPaint(targetMap, layerId, offsetH = cfg.forecastOffsetH || 0) {
  if (!targetMap || !targetMap.getSource) return;
  const L = LAYERS[layerId] || LAYERS.cloud;
  const src = targetMap.getSource('sky-field');
  if (src) src.setData(buildFieldGeoJSON(layerId, offsetH));

  if (targetMap.getLayer('sky-field')) {
    const isRadar = layerId === 'radar' || layerId === 'vigilance';
    targetMap.setLayoutProperty('sky-field', 'visibility', isRadar ? 'none' : 'visible');
    if (!isRadar) {
      const stops = layerStops(L);
      const expr = ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)'];
      for (const [pos, col] of stops) {
        const clampedPos = Math.max(0.05, pos);
        expr.push(clampedPos, col);
      }
      targetMap.setPaintProperty('sky-field', 'heatmap-color', expr);
      targetMap.setPaintProperty('sky-field', 'heatmap-opacity', (cfg.op || 72) / 100);
    }
  }
}

function showLayer(id) {
  const L = LAYERS[id] || LAYERS.cloud;
  cfg.layer = LAYERS[id] ? id : 'cloud';
  save();

  $$('.chip.weather-chip, .layer-option').forEach((b) => {
    const on = b.dataset.layer === cfg.layer;
    b.classList.toggle('on', on);
    if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });

  if (hasMapControls()) {
    $('#lgTitle').textContent = L.title;
    $('#lgUnit').textContent = L.unit;
    $('#lgBar').style.background = getLayerLegendGradient(L);
    const lbls = $$('#lgLabels span');
    L.lbl.forEach((txt, i) => { if (lbls[i]) lbls[i].textContent = txt; });
    $('#player')?.classList.toggle('hidden', cfg.layer !== 'radar');
    $('#timelineBar')?.toggleAttribute('hidden', cfg.layer === 'radar');
  }

  if (map && MAP.ready) {
    try {
      map.setLayoutProperty('sky-radar-layer', 'visibility', cfg.layer === 'radar' ? 'visible' : 'none');
      if (cfg.layer === 'radar') {
        map.setPaintProperty('sky-radar-layer', 'raster-opacity', (cfg.op || 72) / 100);
      }
    } catch {}
    applyFieldPaint(map, cfg.layer, cfg.forecastOffsetH || 0);
    applyGridIsolines(map, cfg.layer, cfg.forecastOffsetH || 0);
    applyVigilanceLayer();
    applyLightningLayer();
  }

  if (cfg.layer === 'radar') initRadar();
  if (cfg.layer === 'vigilance') loadVigilanceData();
  if (cfg.layer === 'lightning' || cfg.layer === 'cape') loadLightningEvents();
  if (!cfg.grid) renderGrid();
  else renderGrid();

  if (typeof syncUrlHash === 'function') syncUrlHash();
  if (typeof WXFX !== 'undefined') WXFX.onLayerChange?.(cfg.layer);
}

/* Grid Fetch (48h Pre-cached Hourly Weather + AQI + Coastal Marine) */
async function refreshGrid() {
  if (!map || GRID.fetching) return;
  const c = map.getCenter(), z = map.getZoom();
  const key = `${c.lat.toFixed(1)},${c.lng.toFixed(1)},${Math.round(z)}`;
  if (key === GRID.key && GRID.cells.length) return;
  GRID.key = key;
  GRID.fetching = true;

  try {
    const pts = SkyCore.weatherGridBounds({ lat: c.lat, lon: c.lng }, z, 4);
    const lats = pts.map((p) => p.lat).join(',');
    const lons = pts.map((p) => p.lon).join(',');
    const params = `latitude=${lats}&longitude=${lons}&current=temperature_2m,relative_humidity_2m,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,dew_point_2m,visibility,uv_index,snowfall,freezing_level_height,cape,precipitation,weather_code,is_day&hourly=temperature_2m,relative_humidity_2m,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,dew_point_2m,visibility,uv_index,snowfall,freezing_level_height,cape,precipitation,weather_code,is_day&forecast_days=2&timezone=auto`;

    let arr = null;
    try {
      const r = await fetch(`/api/open-meteo/forecast?${params}`);
      if (r.ok) arr = await r.json();
    } catch {}
    if (!arr) {
      const r2 = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
      if (r2.ok) arr = await r2.json();
    }
    if (!Array.isArray(arr)) arr = arr ? [arr] : [];

    GRID.cells = arr.map((item, i) => {
      const cur = item.current || {};
      const pt = pts[i] || { lat: item.latitude, lon: item.longitude };
      return {
        lat: pt.lat,
        lon: pt.lon,
        t: cur.temperature_2m ?? 12,
        hum: cur.relative_humidity_2m ?? 60,
        pres: cur.pressure_msl ?? 1013,
        ws: cur.wind_speed_10m ?? 10,
        wd: cur.wind_direction_10m ?? 240,
        gust: cur.wind_gusts_10m ?? 16,
        cloud: cur.cloud_cover ?? 30,
        cLow: cur.cloud_cover_low ?? 15,
        cMid: cur.cloud_cover_mid ?? 15,
        cHigh: cur.cloud_cover_high ?? 10,
        dew: cur.dew_point_2m ?? 6,
        visKm: cur.visibility != null ? cur.visibility / 1000 : 20,
        uv: cur.uv_index ?? 2,
        snow: cur.snowfall ?? 0,
        freezeM: cur.freezing_level_height ?? 2400,
        cape: cur.cape ?? 0,
        prec: cur.precipitation ?? 0,
        code: cur.weather_code ?? 1,
        day: cur.is_day ?? 1,
        aqi: 24,
        pollen: 12,
        wave: 0.6,
        hourly: item.hourly || null
      };
    });

    /* Parallel optional enrichment for AQI/Pollen & Marine when relevant */
    if (cfg.layer === 'aqi' || cfg.layer === 'pollen' || !GRID.cells[0]?.aqiLoaded) {
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lats}&longitude=${lons}&current=european_aqi,alder_pollen,birch_pollen,grass_pollen,ragweed_pollen&hourly=european_aqi,grass_pollen,birch_pollen&forecast_days=2&timezone=auto`)
        .then((r) => r.ok ? r.json() : null)
        .then((aq) => {
          if (!aq) return;
          const aqList = Array.isArray(aq) ? aq : [aq];
          GRID.cells.forEach((cell, idx) => {
            const c = aqList[idx]?.current || {};
            const h = aqList[idx]?.hourly || {};
            cell.aqi = c.european_aqi ?? cell.aqi;
            cell.pollen = (c.alder_pollen || 0) + (c.birch_pollen || 0) + (c.grass_pollen || 0) + (c.ragweed_pollen || 0);
            cell.aqiHourly = h.european_aqi || null;
            cell.pollenHourly = h.grass_pollen ? h.grass_pollen.map((g, k) => (g || 0) + (h.birch_pollen?.[k] || 0)) : null;
            cell.aqiLoaded = true;
          });
          if (cfg.layer === 'aqi' || cfg.layer === 'pollen') applyFieldPaint(map, cfg.layer, cfg.forecastOffsetH || 0);
        }).catch(() => {});
    }

    if (cfg.layer === 'marine') {
      fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lats}&longitude=${lons}&current=wave_height&hourly=wave_height&forecast_days=2&timezone=auto`)
        .then((r) => r.ok ? r.json() : null)
        .then((mr) => {
          if (!mr) return;
          const mList = Array.isArray(mr) ? mr : [mr];
          GRID.cells.forEach((cell, idx) => {
            const cw = mList[idx]?.current?.wave_height;
            if (cw != null) cell.wave = cw;
            if (mList[idx]?.hourly?.wave_height) cell.waveHourly = mList[idx].hourly.wave_height;
          });
          applyFieldPaint(map, 'marine', cfg.forecastOffsetH || 0);
        }).catch(() => {});
    }

    applyFieldPaint(map, cfg.layer, cfg.forecastOffsetH || 0);
    applyGridIsolines(map, cfg.layer, cfg.forecastOffsetH || 0);
    applyLightningLayer();
    renderGrid();
    if (typeof WXFX !== 'undefined') WXFX.onGridUpdate?.();
  } catch {}
  finally {
    GRID.fetching = false;
  }
}

function renderGrid() {
  if (!map || !MAP.ready) return;
  for (const [, m] of MAP.markers) { try { m.remove(); } catch {} }
  MAP.markers.clear();
  if (!cfg.grid || DRIVE.active || cfg.minimalUi) return;

  const snap = getGridSnapshot(cfg.forecastOffsetH || 0);
  const step = snap.length >= 16 ? 2 : 1;
  for (let i = 0; i < snap.length; i += step) {
    const c = snap[i];
    if (!c) continue;
    if (dist(c.lat, c.lon, S.lat, S.lon) < 12) continue;
    const el = document.createElement('div');
    if (cfg.layer === 'wind' || cfg.layer === 'gust') {
      el.className = 'wpill';
      el.innerHTML = `${icon('wind')}<span>${uW(cfg.layer === 'gust' ? c.gust : c.ws)} ${uWLabel()} ${dir(c.wd)}</span>`;
    } else {
      el.className = 'tpill';
      const val = cfg.layer === 'pres' ? `${Math.round(c.pres)} hPa`
        : cfg.layer === 'aqi' ? `IQA ${Math.round(c.aqi || 0)}`
        : cfg.layer === 'cape' ? `${Math.round(c.cape || 0)} J`
        : `${uT(c.t)}°`;
      el.innerHTML = `${wmoSvg(c.code, c.day)}<span>${val}</span>`;
    }
    const m = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([c.lon, c.lat]).addTo(map);
    MAP.markers.set(`${c.lat},${c.lon}`, m);
  }
}

/* Split Before/After Comparison Mode */
const COMPARE = { map: null, syncing: false, drag: false, splitPct: 50 };

function initCompareSync() {
  if (!map || COMPARE.map) return;
  const el = $('#compareMap');
  if (!el || typeof maplibregl === 'undefined') return;
  COMPARE.map = new maplibregl.Map({
    container: el,
    style: baseStyle(cfg.base),
    center: map.getCenter(),
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
    attributionControl: false
  });
  COMPARE.map.on('load', () => {
    const before = undefined;
    if (!COMPARE.map.getSource('sky-field')) {
      COMPARE.map.addSource('sky-field', { type: 'geojson', data: emptyFC() });
      COMPARE.map.addLayer({
        id: 'sky-field',
        type: 'heatmap',
        source: 'sky-field',
        paint: {
          'heatmap-weight': ['coalesce', ['get', 't'], 0],
          'heatmap-intensity': 1,
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 2, 26, 6, 68, 11, 130],
          'heatmap-opacity': 0.62
        }
      }, before);
    }
    if (!COMPARE.map.getSource('sky-isolines')) {
      COMPARE.map.addSource('sky-isolines', { type: 'geojson', data: emptyFC() });
      COMPARE.map.addLayer({ id: 'sky-isolines-line', type: 'line', source: 'sky-isolines', layout: { visibility: 'none' }, paint: { 'line-color': '#f8fafc', 'line-width': 1.4 } });
      COMPARE.map.addLayer({ id: 'sky-isolines-label', type: 'symbol', source: 'sky-isolines', layout: { visibility: 'none', 'symbol-placement': 'line', 'text-field': ['get', 'label'], 'text-size': 10 } });
      COMPARE.map.addSource('sky-pressure-centers', { type: 'geojson', data: emptyFC() });
      COMPARE.map.addLayer({ id: 'sky-pressure-centers-badge', type: 'circle', source: 'sky-pressure-centers', layout: { visibility: 'none' }, paint: { 'circle-radius': 13, 'circle-color': '#0284c7' } });
      COMPARE.map.addLayer({ id: 'sky-pressure-centers-text', type: 'symbol', source: 'sky-pressure-centers', layout: { visibility: 'none', 'text-field': ['get', 'label'], 'text-size': 10 }, paint: { 'text-color': '#fff' } });
    }
    refreshCompareOverlay();
  });

  const syncAtoB = () => {
    if (COMPARE.syncing || !COMPARE.map) return;
    COMPARE.syncing = true;
    COMPARE.map.jumpTo({ center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() });
    COMPARE.syncing = false;
  };
  const syncBtoA = () => {
    if (COMPARE.syncing || !COMPARE.map) return;
    COMPARE.syncing = true;
    map.jumpTo({ center: COMPARE.map.getCenter(), zoom: COMPARE.map.getZoom(), bearing: COMPARE.map.getBearing(), pitch: COMPARE.map.getPitch() });
    COMPARE.syncing = false;
  };
  map.on('move', syncAtoB);
  COMPARE.map.on('move', syncBtoA);
}

function refreshCompareOverlay() {
  if (!COMPARE.map || !cfg.compareMode) return;
  const layerB = $('#compareLayerB')?.value || cfg.compareLayer || 'temp';
  const timeB = parseInt($('#compareTimeB')?.value ?? cfg.compareOffsetH ?? '6', 10) || 0;
  cfg.compareLayer = layerB;
  cfg.compareOffsetH = timeB;
  save();
  applyFieldPaint(COMPARE.map, layerB, timeB);
  applyGridIsolines(COMPARE.map, layerB, timeB);
}

function setCompareMode(on) {
  cfg.compareMode = !!on;
  save();
  const box = $('#compareContainer');
  const bar = $('#compareBar');
  if (box) box.hidden = !cfg.compareMode;
  if (bar) bar.hidden = !cfg.compareMode;
  if (cfg.compareMode) {
    initCompareSync();
    setTimeout(() => {
      COMPARE.map?.resize();
      COMPARE.map?.jumpTo({ center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() });
      refreshCompareOverlay();
    }, 60);
  }
}

function updateCompareClip(pct) {
  COMPARE.splitPct = SkyCore.clamp(pct, 10, 90);
  const cm = $('#compareMap'), div = $('#compareDivider');
  if (cm) cm.style.clipPath = `inset(0 0 0 ${COMPARE.splitPct}%)`;
  if (div) div.style.left = `${COMPARE.splitPct}%`;
}

/* PNG Map Snapshot Export (MapLibre + WeatherFX Canvas + Legend + Timestamp) */
function exportMapSnapshot() {
  if (!map) return;
  try {
    const mapCanvas = map.getCanvas();
    const w = mapCanvas.width || 1280;
    const h = mapCanvas.height || 720;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    ctx.drawImage(mapCanvas, 0, 0, w, h);

    const fxCanvas = $('#skyWxCanvas');
    if (fxCanvas && fxCanvas.width > 0 && fxCanvas.height > 0) {
      ctx.drawImage(fxCanvas, 0, 0, w, h);
    }

    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const pad = 18 * dpr;
    const boxW = Math.min(w - pad * 2, 390 * dpr);
    const boxH = 84 * dpr;
    const bx = pad;
    const by = h - boxH - pad;

    ctx.fillStyle = 'rgba(10, 24, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 10 * dpr);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.lineWidth = 1.5 * dpr;
    ctx.stroke();

    const L = LAYERS[cfg.layer] || LAYERS.cloud;
    const stamp = new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const hTxt = (cfg.forecastOffsetH || 0) > 0 ? ` · +${cfg.forecastOffsetH}h` : ' · En direct';

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${14 * dpr}px sans-serif`;
    ctx.fillText(`${S.name} — ${L.title}${hTxt}`, bx + 14 * dpr, by + 24 * dpr);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 ${11 * dpr}px sans-serif`;
    ctx.fillText(`Instant Météo SkyMap · ${stamp} · Unité : ${L.unit}`, bx + 14 * dpr, by + 42 * dpr);

    const barX = bx + 14 * dpr;
    const barY = by + 54 * dpr;
    const barW = boxW - 28 * dpr;
    const barH = 8 * dpr;
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    for (const [pos, col] of layerStops(L)) grad.addColorStop(pos, col);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 4 * dpr);
    ctx.fill();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 ${10 * dpr}px sans-serif`;
    ctx.fillText(L.lbl[0], barX, barY + 20 * dpr);
    ctx.textAlign = 'right';
    ctx.fillText(L.lbl[L.lbl.length - 1], barX + barW, barY + 20 * dpr);
    ctx.textAlign = 'left';

    const link = document.createElement('a');
    link.download = `skymap-${(S.name || 'carte').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
    if (typeof toast === 'function') toast('Capture PNG enregistrée.');
  } catch {
    if (typeof toast === 'function') toast('Capture impossible sur ce navigateur.');
  }
}

/* Interactive Map Probe & Continuous Legend Cursor Binding */
function setupProbeAndLegendControls() {
  const wrap = $('#lgBarWrap');
  const cursor = $('#lgCursor');
  if (wrap && cursor) {
    const showVal = (clientX) => {
      const L = LAYERS[cfg.layer] || LAYERS.cloud;
      const r = wrap.getBoundingClientRect();
      const pct = SkyCore.clamp((clientX - r.left) / Math.max(1, r.width), 0, 1);
      const val = L.min + (L.max - L.min) * pct;
      const num = Math.abs(L.max - L.min) <= 12 ? val.toFixed(1) : Math.round(val);
      cursor.hidden = false;
      cursor.style.left = `${pct * 100}%`;
      cursor.textContent = `${num} ${L.unit}`;
    };
    wrap.addEventListener('pointermove', (e) => showVal(e.clientX));
    wrap.addEventListener('pointerleave', () => { cursor.hidden = true; });
  }

  const mapEl = $('#map');
  const tip = $('#mapProbeTooltip');
  if (map && mapEl && tip) {
    let hideT = null;
    const renderProbe = (lngLat, pt) => {
      if (DRIVE.active || MAP.userInteracting || cfg.minimalUi) { tip.hidden = true; return; }
      const p = probeAtPoint(lngLat.lng, lngLat.lat, cfg.forecastOffsetH || 0);
      if (!p) { tip.hidden = true; return; }
      tip.hidden = false;
      tip.style.left = `${SkyCore.clamp(pt.x, 12, mapEl.clientWidth - 155)}px`;
      tip.style.top = `${SkyCore.clamp(pt.y, 65, mapEl.clientHeight - 25)}px`;
      tip.innerHTML = `<b>${fmtCoord(lngLat.lat, lngLat.lng)}</b>
        <div class="probe-row"><span>Température</span><span>${fmtT(p.t)}</span></div>
        <div class="probe-row"><span>Vent</span><span>${fmtW(p.ws)} ${dir(p.wd)}</span></div>
        <div class="probe-row"><span>Pluie / Hum.</span><span>${p.prec.toFixed(1)} mm · ${Math.round(p.hum)}%</span></div>`;
    };
    map.on('mousemove', (e) => renderProbe(e.lngLat, e.point));
    mapEl.addEventListener('mouseleave', () => { tip.hidden = true; });
    map.on('click', (e) => {
      if (cfg.layer === 'vigilance') {
        const feats = map.queryRenderedFeatures(e.point, { layers: ['sky-vigilance-fill'] });
        if (feats && feats.length) {
          const p = feats[0].properties || {};
          if (typeof toast === 'function') toast(`${p.nom || 'Département'} (${p.code || ''}) : ${p.label || 'Vigilance'}`);
          return;
        }
      }
      renderProbe(e.lngLat, e.point);
      clearTimeout(hideT);
      hideT = setTimeout(() => { tip.hidden = true; }, 4500);
    });
  }

  const div = $('#compareDivider');
  const box = $('#compareContainer');
  if (div && box) {
    div.addEventListener('pointerdown', (e) => { COMPARE.drag = true; div.setPointerCapture?.(e.pointerId); });
    window.addEventListener('pointermove', (e) => {
      if (!COMPARE.drag || !box) return;
      const r = box.getBoundingClientRect();
      updateCompareClip(((e.clientX - r.left) / Math.max(1, r.width)) * 100);
    });
    window.addEventListener('pointerup', () => { COMPARE.drag = false; });
  }
}
