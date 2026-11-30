/* SkyMap State, Configuration, MapLibre Initialization, Surface Styling & Shared Registries */
'use strict';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/service-worker.js').catch(() => {});
}

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const icon = (name, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const esc = (s) => SkyCore.esc(s);

function weatherIcon(id, alt = '') {
  const safeId = id || 'weather-cloud';
  const label = alt ? ` role="img" aria-label="${esc(alt)}"` : ' aria-hidden="true"';
  return `<span class="w-ic weather-art"${label}><svg class="weather-svg"><use href="#${safeId}"/></svg></span>`;
}

function moonSvg(frac) {
  const f = Number.isFinite(frac) ? frac : 0.5;
  const rx = Math.max(0.5, Math.abs(Math.cos(f * 2 * Math.PI)) * 16);
  const sweep1 = f < 0.5 ? 1 : 0;
  const sweep2 = (f < 0.25 || (f >= 0.5 && f < 0.75)) ? 0 : 1;
  return `<svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true">
    <circle cx="21" cy="21" r="16" fill="#1b3048" stroke="rgba(165,205,245,0.45)" stroke-width="1.2"/>
    <path d="M21 5 A16 16 0 0 ${sweep1} 21 37 A${rx.toFixed(1)} 16 0 0 ${sweep2} 21 5 Z" fill="#fef3c7"/>
  </svg>`;
}

const STATIONS = [
  [48.8566, 2.3522, 'Paris', 'France', 'FR'], [51.5074, -0.1278, 'Londres', 'Royaume-Uni', 'GB'],
  [40.4168, -3.7038, 'Madrid', 'Espagne', 'ES'], [41.9028, 12.4964, 'Rome', 'Italie', 'IT'],
  [52.52, 13.405, 'Berlin', 'Allemagne', 'DE'], [45.764, 4.8357, 'Lyon', 'France', 'FR'],
  [43.2965, 5.3698, 'Marseille', 'France', 'FR'], [44.8378, -0.5792, 'Bordeaux', 'France', 'FR'],
  [50.6292, 3.0573, 'Lille', 'France', 'FR'], [48.5734, 7.7521, 'Strasbourg', 'France', 'FR'],
  [43.6047, 1.4442, 'Toulouse', 'France', 'FR'], [47.2184, -1.5536, 'Nantes', 'France', 'FR'],
  [43.7102, 7.262, 'Nice', 'France', 'FR'], [48.1173, -1.6778, 'Rennes', 'France', 'FR'],
  [50.8503, 4.3517, 'Bruxelles', 'Belgique', 'BE'], [46.2044, 6.1432, 'Genève', 'Suisse', 'CH'],
  [47.3769, 8.5417, 'Zurich', 'Suisse', 'CH'], [52.3676, 4.9041, 'Amsterdam', 'Pays-Bas', 'NL'],
  [38.7223, -9.1393, 'Lisbonne', 'Portugal', 'PT'], [41.3851, 2.1734, 'Barcelone', 'Espagne', 'ES'],
  [45.4642, 9.19, 'Milan', 'Italie', 'IT'], [48.1351, 11.582, 'Munich', 'Allemagne', 'DE'],
  [48.2082, 16.3738, 'Vienne', 'Autriche', 'AT'], [50.0755, 14.4378, 'Prague', 'Tchéquie', 'CZ'],
  [55.6761, 12.5683, 'Copenhague', 'Danemark', 'DK'], [59.3293, 18.0686, 'Stockholm', 'Suède', 'SE'],
  [59.9139, 10.7522, 'Oslo', 'Norvège', 'NO'], [64.1466, -21.9426, 'Reykjavik', 'Islande', 'IS'],
  [53.3498, -6.2603, 'Dublin', 'Irlande', 'IE'], [37.9838, 23.7275, 'Athènes', 'Grèce', 'GR'],
  [41.0082, 28.9784, 'Istanbul', 'Turquie', 'TR'], [30.0444, 31.2357, 'Le Caire', 'Égypte', 'EG'],
  [33.5731, -7.5898, 'Casablanca', 'Maroc', 'MA'], [36.7538, 3.0588, 'Alger', 'Algérie', 'DZ'],
  [36.8065, 10.1815, 'Tunis', 'Tunisie', 'TN'], [14.7167, -17.4677, 'Dakar', 'Sénégal', 'SN'],
  [-33.9249, 18.4241, 'Le Cap', 'Afrique du Sud', 'ZA'], [-1.2921, 36.8219, 'Nairobi', 'Kenya', 'KE'],
  [40.7128, -74.006, 'New York', 'États-Unis', 'US'], [34.0522, -118.2437, 'Los Angeles', 'États-Unis', 'US'],
  [41.8781, -87.6298, 'Chicago', 'États-Unis', 'US'], [25.7617, -80.1918, 'Miami', 'États-Unis', 'US'],
  [45.5017, -73.5673, 'Montréal', 'Canada', 'CA'], [43.6532, -79.3832, 'Toronto', 'Canada', 'CA'],
  [19.4326, -99.1332, 'Mexico', 'Mexique', 'MX'], [-23.5505, -46.6333, 'São Paulo', 'Brésil', 'BR'],
  [-34.6037, -58.3816, 'Buenos Aires', 'Argentine', 'AR'], [-33.4489, -70.6693, 'Santiago', 'Chili', 'CL'],
  [25.2048, 55.2708, 'Dubaï', 'Émirats', 'AE'], [19.076, 72.8777, 'Mumbai', 'Inde', 'IN'],
  [28.6139, 77.209, 'New Delhi', 'Inde', 'IN'], [13.7563, 100.5018, 'Bangkok', 'Thaïlande', 'TH'],
  [1.3521, 103.8198, 'Singapour', 'Singapour', 'SG'], [31.2304, 121.4737, 'Shanghai', 'Chine', 'CN'],
  [39.9042, 116.4074, 'Pékin', 'Chine', 'CN'], [37.5665, 126.978, 'Séoul', 'Corée du Sud', 'KR'],
  [35.6762, 139.6503, 'Tokyo', 'Japon', 'JP'], [-33.8688, 151.2093, 'Sydney', 'Australie', 'AU'],
  [-37.8136, 144.9631, 'Melbourne', 'Australie', 'AU'], [-36.8485, 174.7633, 'Auckland', 'Nouvelle-Zélande', 'NZ'],
  [64.2, -149.5, 'Fairbanks', 'Alaska', 'US'], [21.3069, -157.8583, 'Honolulu', 'Hawaï', 'US'],
  [45.9237, 6.8694, 'Chamonix-Mont-Blanc', 'France', 'FR'], [48.3904, -4.4861, 'Brest', 'France', 'FR']
];

const DEF = {
  tu: 'c', wu: 'kmh', pu: 'hpa', theme: 'dark',
  layer: 'cloud', base: 'osm', op: 72, anim: true, fps: 4, grid: true,
  daltonien: false, batterySaver: false, minimalUi: false,
  forecastOffsetH: 0, compareMode: false, compareLayer: 'temp', compareOffsetH: 6,
  tollOpt: 'all',
  places: [
    { name: 'Paris', country: 'France', cc: 'FR', lat: 48.8566, lon: 2.3522 },
    { name: 'Lyon', country: 'France', cc: 'FR', lat: 45.7640, lon: 4.8357 },
    { name: 'Marseille', country: 'France', cc: 'FR', lat: 43.2965, lon: 5.3698 }
  ],
  favAlerts: {},
  recents: []
};

let cfg;
try {
  cfg = { ...DEF, ...JSON.parse(localStorage.getItem('skymap_v1') || '{}') };
  if (!['osm', 'sat', 'topo', 'dark'].includes(cfg.base)) cfg.base = 'osm';
  if (!Number.isFinite(cfg.forecastOffsetH)) cfg.forecastOffsetH = 0;
  if (!cfg.favAlerts || typeof cfg.favAlerts !== 'object') cfg.favAlerts = {};
} catch {
  cfg = { ...DEF };
}
if (cfg.theme === 'light') document.documentElement.dataset.theme = 'light';
const save = () => { try { localStorage.setItem('skymap_v1', JSON.stringify(cfg)); } catch {} };

const cToF = (v) => v * 9 / 5 + 32;
const uT = (c) => cfg.tu === 'f' ? Math.round(cToF(c)) : Math.round(c);
const uTd = (c) => cfg.tu === 'f' ? cToF(c).toFixed(1) : c.toFixed(1);
const uW = (k) => cfg.wu === 'mph' ? Math.round(k * 0.621371) : cfg.wu === 'kt' ? Math.round(k * 0.539957) : cfg.wu === 'ms' ? +(k / 3.6).toFixed(1) : Math.round(k);
const uWLabel = () => ({ kmh: 'km/h', mph: 'mph', kt: 'kt', ms: 'm/s' }[cfg.wu] || 'km/h');
const uP = (p) => cfg.pu === 'inhg' ? (p * 0.02953).toFixed(2) : Math.round(p);
const fmtT = (c) => (c == null || isNaN(c)) ? '—' : `${uT(c)}°`;
const fmtW = (k) => (k == null || isNaN(k)) ? '—' : `${uW(k)} ${uWLabel()}`;
const fmtP = (p) => (p == null || isNaN(p)) ? '—' : (cfg.pu === 'inhg' ? `${uP(p)} inHg` : `${uP(p)} hPa`);
const fmtV = (m) => (m == null || isNaN(m)) ? '—' : (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km` : `${Math.round(m)} m`);
const fmtCoord = (lat, lon) => `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'O'}`;

const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
const dir = (d) => DIRS[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];
const h24 = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dayN = (iso, i) => i === 0 ? "Aujourd'hui" : i === 1 ? 'Demain' : new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short' });
const dName = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });
const sIcon = (c, d) => {
  if (c >= 95) return 'storm';
  if ([71, 73, 75, 77, 85, 86].includes(c)) return 'snow';
  if (c >= 51) return 'rain';
  if (c === 0 || c === 1) return d ? 'sun' : 'night';
  return 'cloud';
};
const flag = (cc) => cc && cc.length === 2 ? `<span class="cc-badge">${esc(cc.toUpperCase())}</span>` : '';
const dist = (a, b, c, d) => SkyCore.kmBetween({ lat: a, lon: b }, { lat: c, lon: d });

/* Zero-emoji WMO dictionary mapping codes to SVG icon symbol IDs */
const WMO = {
  0: ['weather-sun', 'Ciel dégagé', 'weather-moon'],
  1: ['weather-sun', 'Peu nuageux', 'weather-moon'],
  2: ['weather-partly', 'Éclaircies', 'weather-cloud'],
  3: ['weather-cloud', 'Couvert'],
  45: ['weather-cloud', 'Brouillard'],
  48: ['weather-cloud', 'Brouillard givrant'],
  51: ['weather-rain', 'Bruine légère'],
  53: ['weather-rain', 'Bruine modérée'],
  55: ['weather-rain', 'Bruine dense'],
  56: ['weather-snow', 'Bruine verglaçante'],
  57: ['weather-snow', 'Bruine verglaçante forte'],
  61: ['weather-rain', 'Pluie faible'],
  63: ['weather-rain', 'Pluie modérée'],
  65: ['weather-rain', 'Pluie forte'],
  66: ['weather-snow', 'Pluie verglaçante'],
  67: ['weather-snow', 'Pluie verglaçante forte'],
  71: ['weather-snow', 'Neige faible'],
  73: ['weather-snow', 'Neige modérée'],
  75: ['weather-snow', 'Neige abondante'],
  77: ['weather-snow', 'Grains de neige'],
  80: ['weather-rain', 'Averses faibles'],
  81: ['weather-rain', 'Averses modérées'],
  82: ['weather-rain', 'Averses violentes'],
  85: ['weather-snow', 'Averses de neige'],
  86: ['weather-snow', 'Fortes averses neige'],
  95: ['weather-storm', 'Orage'],
  96: ['weather-storm', 'Orage & grêle'],
  99: ['weather-storm', 'Orage violent & grêle']
};
const wmo = (c, d = 1) => {
  const x = WMO[c] || ['weather-cloud', 'Variable'];
  return [(d === 0 && x[2]) ? x[2] : x[0], x[1]];
};
const wmoSvg = (c, d = 1, cls = '') => {
  const [id, desc] = wmo(c, d);
  return `<span class="w-ic${cls ? ' ' + cls : ''}" title="${esc(desc)}">${weatherIcon(id, desc)}</span>`;
};

/* Base maps (zero emojis — pure SVG icon identifiers) */
const BASES = {
  osm: {
    name: 'Plan', icon: 'layers', theme: 'light',
    sources: { base: { type: 'raster', tiles: ['https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png', 'https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap · © CARTO' } },
    background: '#dce7ef'
  },
  sat: {
    name: 'Satellite', icon: 'globe', theme: 'dark',
    sources: { base: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 18, attribution: '© Esri World Imagery' } },
    background: '#081b2c'
  },
  topo: {
    name: 'Relief', icon: 'mountain', theme: 'light',
    sources: { base: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 18, attribution: '© Esri Topo · OpenStreetMap' } },
    background: '#dce7dc'
  },
  dark: {
    name: 'Nuit', icon: 'route', theme: 'dark',
    sources: { base: { type: 'raster', tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', 'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap · © CARTO' } },
    background: '#081523'
  }
};

const BASE_FALLBACKS = {
  osm: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
  dark: ['https://a.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png'],
  topo: ['https://tile.opentopomap.org/{z}/{x}/{y}.png'],
  sat: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png']
};
let _baseRetryCount = {};
let _baseTileWatchdog = null;
let _lastNoticeAt = 0;

function baseStyle(id) {
  const b = BASES[id] || BASES.osm;
  const srcDef = b.sources?.base || {};
  return {
    version: 8,
    sources: {
      base: {
        type: 'raster',
        tiles: [...(srcDef.tiles || [])],
        tileSize: srcDef.tileSize || 256,
        maxzoom: srcDef.maxzoom || 18,
        attribution: srcDef.attribution || ''
      }
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': b.background } },
      { id: 'base', type: 'raster', source: 'base', paint: { 'raster-opacity': 1 } }
    ]
  };
}

let map;
const isReducedAnim = () => matchMedia('(prefers-reduced-motion:reduce)').matches || !!cfg.batterySaver;
const hasMapControls = () => !!$('#legend .bar');
const S = { lat: 48.8566, lon: 2.3522, name: 'Paris', sub: 'France', cc: 'FR', w: null, air: null, marine: null, mountain: null, ensemble: null, frame: 0, timer: null, speed: 550, state: 'peek', curTab: 'today', busy: false, lastObsAt: 0 };
const C = { w: new Map(), a: new Map() };
const MAP = { ready: false, threeD: false, userInteracting: false, markers: new Map(), sel: null, gpsMarker: null, pick: null };
const GRID = { cells: [], timer: null, key: '', fetching: false };
const RAD = { frames: [], ts: 0, host: '', failed: 0, loaded: false, isExtrapolated: false };
const GPS = { watchId: null, active: false, following: false, last: null, pos: null, heading: null, accuracy: null, speed: null, mode: 'off', statusTimer: null, retryTimer: null, retryCount: 0 };
const DRIVE = { active: false, pitch: 58, zoom: 17.4, routeIndex: 0, timer: null, simTimer: null, pausedFollow: false, manualOverrideUntil: 0, lastCenterAt: 0, weatherOpen: false, radarInPanel: true, routeWeatherOpen: false, autoZoom: true, userHeading: null, lastTrafficRefreshAt: 0, speedLimitKmh: null };
const TR = { open: false, activeField: 'to', picking: null, from: null, to: null, mode: 'auto', departAt: '', routes: [], selected: 0, markers: [], searchTimer: null, busy: false, stepsOpen: false, routeWeather: null, stepWeather: null, stepWeatherOpen: false, stepWeatherLoading: false, elevation: null, bestSlot: null, hazards: [], abort: null, lastErr: '' };
const TRAFFIC_STATE = { sessionId: `sky-${Math.random().toString(36).slice(2, 10)}`, corridorKey: '', segments: [], incidents: [], obsReports: [], sse: null, sseRetryTimer: null, pollTimer: null, lastTelemetryAt: 0, lastSnap: null, pendingReroute: null, dismissedRerouteSig: '', algo: 'time', incMarkerRefs: [] };

const init = SkyCore.parseHash(location.hash);
if (init) {
  S.lat = init.lat;
  S.lon = init.lon;
  S.name = init.name || 'Lieu sélectionné';
  S.sub = '';
  if (init.layer) cfg.layer = init.layer;
  if (Number.isFinite(init.timeOffsetH)) cfg.forecastOffsetH = init.timeOffsetH;
}

if (typeof maplibregl === 'undefined') {
  if ($('#mapNotice')) {
    $('#mapNotice').hidden = false;
    $('#mapNotice').textContent = 'Bibliothèque cartographique indisponible.';
  }
} else {
  map = new maplibregl.Map({
    container: 'map',
    style: baseStyle(cfg.base),
    center: [init ? init.lon : 2.3522, init ? init.lat : 48.8566],
    zoom: init ? init.zoom : 6.2,
    minZoom: 2,
    maxZoom: 18,
    maxPitch: 70,
    attributionControl: true,
    canvasContextAttributes: { antialias: true, preserveDrawingBuffer: true }
  });
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');
}

function emptyFC() {
  return { type: 'FeatureCollection', features: [] };
}

function beforePlaceLabels() {
  if (!map) return undefined;
  const style = map.getStyle?.();
  const layers = style?.layers || [];
  const label = layers.find((l) => l.type === 'symbol' && (l.id.includes('label') || l.id.includes('place') || l.id.includes('city') || l.id.includes('town')));
  return label ? label.id : undefined;
}

function _prepareElevation() { /* flat surface preserved */ }
function _updateElevation() { if (map) try { map.setTerrain(null); } catch {} }

function apply3D(on, instant = false) {
  MAP.threeD = !!on;
  $('#mode3d')?.classList.toggle('active', MAP.threeD);
  $('#mode3d')?.setAttribute('aria-pressed', MAP.threeD ? 'true' : 'false');
  $('#carDock3D')?.classList.toggle('active', MAP.threeD);
  $('#carDock3D')?.setAttribute('aria-pressed', MAP.threeD ? 'true' : 'false');
  $('#viewTilt').value = MAP.threeD ? '52' : '0';
  $('#viewTiltValue').textContent = MAP.threeD ? '52°' : '0°';
  if (!map) return;
  try { map.setTerrain(null); } catch {}
  try {
    map.easeTo({ pitch: MAP.threeD ? 52 : 0, duration: (instant || isReducedAnim()) ? 0 : 750 });
  } catch {}
  if (typeof WXFX !== 'undefined') WXFX.on3DChange?.(MAP.threeD);
}

function setMapLoadNotice(msg = '') {
  const n = $('#mapNotice');
  if (!n) return;
  if (!msg) {
    n.hidden = true;
    return;
  }
  const now = Date.now();
  if (now - _lastNoticeAt < 3500 && !n.hidden) return;
  _lastNoticeAt = now;
  n.hidden = false;
  n.textContent = msg;
}

function verifyBaseTilesLoaded() {
  if (!map) return;
  clearTimeout(_baseTileWatchdog);
  _baseTileWatchdog = setTimeout(() => {
    try {
      if (map.isSourceLoaded('base')) {
        setMapLoadNotice('');
        return;
      }
      const fb = BASE_FALLBACKS[cfg.base];
      const attempt = _baseRetryCount[cfg.base] || 0;
      if (fb && attempt < fb.length) {
        _baseRetryCount[cfg.base] = attempt + 1;
        const src = map.getSource('base');
        if (src && typeof src.setTiles === 'function') {
          src.setTiles([fb[attempt]]);
          verifyBaseTilesLoaded();
          return;
        }
      }
      setMapLoadNotice('Connexion carte lente. Vérifiez votre réseau ou changez de fond dans Carte.');
    } catch {}
  }, 5500);
}

function reapplyMapSurfaceTheme(baseId) {
  if (!map) return;
  const b = BASES[baseId] || BASES.osm;
  try {
    if (map.getLayer('base')) {
      const isDark = b.theme === 'dark';
      map.setPaintProperty('base', 'raster-brightness-max', isDark ? 0.96 : 1);
      map.setPaintProperty('base', 'raster-contrast', isDark ? 0.14 : 0.04);
      map.setPaintProperty('base', 'raster-saturation', isDark ? -0.1 : 0.05);
    }
  } catch {}
}

function setBase(id) {
  if (!BASES[id]) id = 'osm';
  cfg.base = id;
  save();
  $$('.base').forEach((b) => b.classList.toggle('on', b.dataset.base === id));
  if (!map) return;
  _baseRetryCount[id] = 0;
  setMapLoadNotice('');
  try {
    MAP.ready = false;
    map.setStyle(baseStyle(id));
    map.once('style.load', () => {
      MAP.ready = true;
      initMapLayers();
      reapplyMapSurfaceTheme(id);
      apply3D(MAP.threeD, true);
      if (typeof showLayer === 'function') showLayer(cfg.layer);
      if (typeof drawRouteOverlay === 'function') drawRouteOverlay();
      if (typeof renderTrafficJamsLayer === 'function') renderTrafficJamsLayer();
      if (typeof applyVigilanceLayer === 'function') applyVigilanceLayer();
      if (typeof applyGridIsolines === 'function') applyGridIsolines();
      if (typeof applyLightningLayer === 'function') applyLightningLayer();
      verifyBaseTilesLoaded();
    });
  } catch {
    setMapLoadNotice('Impossible de changer le fond de carte.');
  }
}

function initMapLayers() {
  if (!map) return;
  const before = beforePlaceLabels();

  const ensureSrc = (id, def) => {
    if (!map.getSource(id)) {
      try { map.addSource(id, def); } catch {}
    }
  };
  const ensureLayer = (def, bId) => {
    if (!map.getLayer(def.id)) {
      try { map.addLayer(def, bId); } catch {
        try { map.addLayer(def); } catch {}
      }
    }
  };

  /* 1. Vigilance Météo-France Départements */
  ensureSrc('sky-vigilance', { type: 'geojson', data: emptyFC() });
  ensureLayer({
    id: 'sky-vigilance-fill',
    type: 'fill',
    source: 'sky-vigilance',
    layout: { visibility: 'none' },
    paint: {
      'fill-color': ['coalesce', ['get', 'color'], '#22c55e'],
      'fill-opacity': 0.36
    }
  }, before);
  ensureLayer({
    id: 'sky-vigilance-line',
    type: 'line',
    source: 'sky-vigilance',
    layout: { visibility: 'none' },
    paint: {
      'line-color': ['coalesce', ['get', 'stroke'], '#e2e8f0'],
      'line-width': 1.2,
      'line-opacity': 0.72
    }
  }, before);

  /* 2. Smooth Weather Scalar Field */
  ensureSrc('sky-field', { type: 'geojson', data: emptyFC() });
  ensureLayer({
    id: 'sky-field',
    type: 'heatmap',
    source: 'sky-field',
    paint: {
      'heatmap-weight': ['coalesce', ['get', 't'], 0],
      'heatmap-intensity': 1,
      'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 2, 26, 6, 68, 11, 130],
      'heatmap-opacity': 0.58,
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'],
        0, 'rgba(0,0,0,0)',
        0.15, 'rgba(56,189,248,0.45)',
        0.45, 'rgba(52,211,153,0.62)',
        0.72, 'rgba(250,204,21,0.74)',
        1, 'rgba(239,68,68,0.84)'
      ]
    }
  }, before);

  /* 3. Isobares & Isothermes + H/B pressure centers */
  ensureSrc('sky-isolines', { type: 'geojson', data: emptyFC() });
  ensureLayer({
    id: 'sky-isolines-line',
    type: 'line',
    source: 'sky-isolines',
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': 'rgba(241,248,255,0.72)', 'line-width': 1.5, 'line-dasharray': [3, 2] }
  }, before);
  ensureLayer({
    id: 'sky-isolines-label',
    type: 'symbol',
    source: 'sky-isolines',
    layout: { visibility: 'none', 'symbol-placement': 'line', 'text-field': ['get', 'label'], 'text-size': 11, 'text-font': ['Noto Sans Regular', 'Arial Unicode MS Regular'] },
    paint: { 'text-color': '#f8fafc', 'text-halo-color': 'rgba(7,18,34,0.85)', 'text-halo-width': 1.5 }
  }, before);

  ensureSrc('sky-pressure-centers', { type: 'geojson', data: emptyFC() });
  ensureLayer({
    id: 'sky-pressure-centers-badge',
    type: 'circle',
    source: 'sky-pressure-centers',
    layout: { visibility: 'none' },
    paint: {
      'circle-radius': 15,
      'circle-color': ['case', ['==', ['get', 'kind'], 'H'], '#0284c7', '#dc2626'],
      'circle-stroke-width': 2,
      'circle-stroke-color': '#ffffff'
    }
  });
  ensureLayer({
    id: 'sky-pressure-centers-text',
    type: 'symbol',
    source: 'sky-pressure-centers',
    layout: { visibility: 'none', 'text-field': ['get', 'label'], 'text-size': 11, 'text-font': ['Noto Sans Bold', 'Arial Unicode MS Bold'] },
    paint: { 'text-color': '#ffffff' }
  });

  /* 4. Real-time Lightning Strikes (30 min / Convective Cells / NASA EONET) */
  ensureSrc('sky-lightning', { type: 'geojson', data: emptyFC() });
  ensureLayer({
    id: 'sky-lightning-glow',
    type: 'circle',
    source: 'sky-lightning',
    layout: { visibility: 'none' },
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 10, 9, 22],
      'circle-color': 'rgba(250,204,21,0.34)',
      'circle-blur': 0.8
    }
  });
  ensureLayer({
    id: 'sky-lightning-core',
    type: 'circle',
    source: 'sky-lightning',
    layout: { visibility: 'none' },
    paint: {
      'circle-radius': 5.5,
      'circle-color': '#fef08a',
      'circle-stroke-width': 1.8,
      'circle-stroke-color': '#f59e0b'
    }
  });

  /* 5. Radar Raster Layer Placeholder */
  ensureSrc('sky-radar', { type: 'raster', tiles: [], tileSize: 256, maxzoom: 12 });
  ensureLayer({
    id: 'sky-radar-layer',
    type: 'raster',
    source: 'sky-radar',
    layout: { visibility: 'none' },
    paint: { 'raster-opacity': (cfg.op || 72) / 100, 'raster-fade-duration': 0 }
  }, before);

  /* 6. Zone Highlight & Accuracy Ring */
  ensureSrc('sky-zone', { type: 'geojson', data: emptyFC() });
  ensureLayer({ id: 'sky-zone-fill', type: 'fill', source: 'sky-zone', paint: { 'fill-color': '#7dd3fc', 'fill-opacity': 0.08 } }, before);
  ensureLayer({ id: 'sky-zone-edges', type: 'line', source: 'sky-zone', paint: { 'line-color': '#7dd3fc', 'line-width': 1.6, 'line-opacity': 0.52 } }, before);

  ensureSrc('sky-accuracy', { type: 'geojson', data: emptyFC() });
  ensureLayer({ id: 'sky-accuracy', type: 'fill', source: 'sky-accuracy', paint: { 'fill-color': '#38bdf8', 'fill-opacity': 0.14 } }, before);

  /* 7. Traffic Jams Layer (RED jam lines preserved) */
  ensureSrc('sky-traffic-jams', { type: 'geojson', data: emptyFC() });
  ensureLayer({
    id: 'sky-traffic-jams-halo',
    type: 'line',
    source: 'sky-traffic-jams',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': 'rgba(255, 255, 255, 0.85)',
      'line-width': ['interpolate', ['linear'], ['zoom'], 5, 6, 12, 11, 16, 14]
    }
  });
  ensureLayer({
    id: 'sky-traffic-jams-line',
    type: 'line',
    source: 'sky-traffic-jams',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['coalesce', ['get', 'color'], '#ef4444'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3.5, 12, 6.5, 16, 9]
    }
  });

  /* 8. Navigation Route Layers */
  ensureSrc('sky-route-alts', { type: 'geojson', data: emptyFC() });
  ensureLayer({
    id: 'sky-route-alts-line',
    type: 'line',
    source: 'sky-route-alts',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#94a3b8', 'line-width': 5, 'line-opacity': 0.65, 'line-dasharray': [2, 1.5] }
  });

  ensureSrc('sky-route', { type: 'geojson', data: emptyFC() });
  ensureLayer({
    id: 'sky-route-casing',
    type: 'line',
    source: 'sky-route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': 'rgba(224,242,254,0.9)', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 8, 14, 13] }
  });
  ensureLayer({
    id: 'sky-route-main',
    type: 'line',
    source: 'sky-route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#0ea5e9', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 4.5, 14, 7.5] }
  });

  ensureSrc('sky-route-traffic', { type: 'geojson', data: emptyFC() });
  ensureLayer({
    id: 'sky-route-traffic-line',
    type: 'line',
    source: 'sky-route-traffic',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['coalesce', ['get', 'color'], '#0ea5e9'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 6, 5, 14, 8]
    }
  });
}

if (map) {
  map.on('load', () => {
    MAP.ready = true;
    initMapLayers();
    reapplyMapSurfaceTheme(cfg.base);
    verifyBaseTilesLoaded();
    if (typeof showLayer === 'function') showLayer(cfg.layer);
    if (typeof loadWeather === 'function') loadWeather(S.lat, S.lon, S.name, S.sub, S.cc);
    if (typeof loadAir === 'function') loadAir(S.lat, S.lon);
    if (typeof loadWeatherReports === 'function') loadWeatherReports();
  });
  map.on('sourcedata', (e) => {
    if (e.sourceId === 'base' && e.isSourceLoaded) {
      clearTimeout(_baseTileWatchdog);
      setMapLoadNotice('');
    }
  });
  map.on('error', (e) => {
    if (e?.sourceId === 'base') verifyBaseTilesLoaded();
  });
}
