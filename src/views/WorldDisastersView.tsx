import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  CloudLightning,
  Compass,
  ExternalLink,
  Flame,
  Globe2,
  Layers,
  MapPin,
  Mountain,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Waves,
  Wind,
  X,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CurrentWeather, LocationPoint } from '../types/weather';
import {
  CommunityDisasterReport,
  DataProvenanceType,
  evaluateNearbyAlerts,
  fetchLiveWorldDisasters,
  formatFreshnessLabel,
  LiveDisastersPayload,
  VerifiedDisasterEvent,
} from '../services/worldDisastersLiveService';
import { getNasaFirmsMapConfig } from '../services/nasaFirmsService';

export type { DisasterCategory, VerifiedDisasterEvent } from '../services/worldDisastersLiveService';

const SourceTag: React.FC<{
  provenance: DataProvenanceType;
  source?: string;
  updatedAt?: string | Date | number;
  compact?: boolean;
  isLightMode?: boolean;
}> = ({ provenance, source, updatedAt, compact = false, isLightMode = false }) => {
  const tone =
    provenance === 'Officiel'
      ? isLightMode
        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
        : 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
      : provenance === 'Calculé'
      ? isLightMode
        ? 'bg-sky-50 text-sky-800 border-sky-300'
        : 'bg-sky-950/70 text-sky-300 border-sky-500/40'
      : isLightMode
      ? 'bg-amber-50 text-amber-800 border-amber-300'
      : 'bg-amber-950/70 text-amber-300 border-amber-500/40';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${tone}`}>
      <span>{provenance.toUpperCase()}</span>
      {!compact && source && <span className="font-sans font-semibold opacity-90">• {source}</span>}
      {!compact && updatedAt && <span className="opacity-75">• {formatFreshnessLabel(updatedAt)}</span>}
    </span>
  );
};

interface WorldDisastersViewProps {
  station?: LocationPoint;
  weather?: CurrentWeather | null;
  seniorMode?: boolean;
  simplifiedMode?: boolean;
  tempUnit?: 'C' | 'F';
  isLightMode?: boolean;
}

const DEFAULT_STATION: LocationPoint = {
  id: 'paris',
  name: 'Paris',
  department: 'Paris (75)',
  region: 'Île-de-France',
  latitude: 48.8566,
  longitude: 2.3522,
  altitude: 35,
  climateZone: 'Océanique dégradé',
  allTimeRecordMax: 42.6,
  allTimeRecordMin: -23.9,
  allTimeRecordRain24h: 104.2,
};

const CATEGORY_TABS: Array<{
  id: string;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'all', label: 'Tous', Icon: Globe2 },
  { id: 'recent_24h', label: 'Direct 24h', Icon: Activity },
  { id: 'earthquake', label: 'Séismes', Icon: Activity },
  { id: 'volcano', label: 'Volcans', Icon: Mountain },
  { id: 'tsunami', label: 'Tsunamis', Icon: Waves },
  { id: 'cyclone', label: 'Cyclones', Icon: Wind },
  { id: 'fire', label: 'Feux & Fumées', Icon: Flame },
  { id: 'flood', label: 'Crues', Icon: Waves },
  { id: 'landslide', label: 'Glissements', Icon: Mountain },
  { id: 'hail', label: 'Grêle', Icon: CloudLightning },
  { id: 'tornado', label: 'Tornades Europe', Icon: Wind },
  { id: 'pollution_smoke', label: 'Fumées / Air', Icon: Compass },
  { id: 'other', label: 'Autres risques', Icon: AlertTriangle },
];

const SEVERITY_COLORS: Record<VerifiedDisasterEvent['severity'], { marker: string; badgeDark: string; badgeLight: string }> = {
  Extrême: {
    marker: '#ef4444',
    badgeDark: 'bg-rose-950/80 text-rose-200 border-rose-500/60',
    badgeLight: 'bg-rose-100 text-rose-900 border-rose-400',
  },
  Critique: {
    marker: '#f97316',
    badgeDark: 'bg-orange-950/80 text-orange-200 border-orange-500/60',
    badgeLight: 'bg-orange-100 text-orange-900 border-orange-400',
  },
  Majeur: {
    marker: '#eab308',
    badgeDark: 'bg-amber-950/80 text-amber-200 border-amber-500/60',
    badgeLight: 'bg-amber-100 text-amber-900 border-amber-400',
  },
  Élevé: {
    marker: '#38bdf8',
    badgeDark: 'bg-sky-950/80 text-sky-200 border-sky-500/60',
    badgeLight: 'bg-sky-100 text-sky-900 border-sky-400',
  },
};

export const WorldDisastersView: React.FC<WorldDisastersViewProps> = ({
  station = DEFAULT_STATION,
  weather = null,
  seniorMode = false,
  tempUnit = 'C',
  isLightMode = false,
}) => {
  const [payload, setPayload] = useState<LiveDisastersPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [selectedEvent, setSelectedEvent] = useState<VerifiedDisasterEvent | null>(null);
  const [showFirmsGibsLayer, setShowFirmsGibsLayer] = useState(true);
  const [mapFocusMode, setMapFocusMode] = useState<'world' | 'france' | 'station'>('france');
  const [activeSubSection, setActiveSubSection] = useState<'live' | 'stats' | 'reports' | 'archives'>('live');
  const [mapReadyVersion, setMapReadyVersion] = useState(0);

  // Community disaster reports + admin moderation
  const [reports, setReports] = useState<CommunityDisasterReport[]>([]);
  const [pendingReports, setPendingReports] = useState<CommunityDisasterReport[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [reportCategory, setReportCategory] = useState<CommunityDisasterReport['category']>('flood');
  const [reportIntensity, setReportIntensity] = useState('FORTE');
  const [reportComment, setReportComment] = useState('');
  const [reportPseudo, setReportPseudo] = useState('');
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const firmsLayerRef = useRef<L.TileLayer | null>(null);
  const baseTileLayerRef = useRef<L.TileLayer | null>(null);
  const labelsLayerRef = useRef<L.TileLayer | null>(null);

  const adminToken = typeof window !== 'undefined' ? localStorage.getItem('admin_session_token') || '' : '';

  const loadDisasters = async () => {
    setLoading(true);
    try {
      const result = await fetchLiveWorldDisasters(station);
      setPayload(result);
    } finally {
      setLoading(false);
    }
  };

  const loadReports = async () => {
    try {
      const headers: Record<string, string> = {};
      if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
      const res = await fetch('/api/reports?scope=disasters', { headers });
      if (res.ok) {
        const json = await res.json();
        setReports(Array.isArray(json.reports) ? json.reports : []);
        setPendingReports(Array.isArray(json.pendingReports) ? json.pendingReports : []);
        setPendingCount(Number(json.pendingCount) || 0);
      }
    } catch {
      // Ignore offline error
    }
  };

  useEffect(() => {
    loadDisasters();
    loadReports();
  }, [station.id, station.latitude, station.longitude]);

  const filteredEvents = useMemo(() => {
    const all = payload?.events || [];
    return all.filter((ev) => {
      if (activeCategory === 'all') return true;
      if (activeCategory === 'recent_24h') return ev.verifiedWithin24h;
      return ev.type === activeCategory;
    });
  }, [payload, activeCategory]);

  const nearbyAlerts = useMemo(() => {
    if (!payload) return [];
    return evaluateNearbyAlerts(station, payload.events);
  }, [payload, station]);

  // Regional spatial heatmap counts (Continent / Zone x Hazard)
  const regionHeatmapRows = useMemo(() => {
    const regions = [
      { key: 'europe', label: 'Europe & Méditerranée', match: (lat: number, lon: number) => lat >= 34 && lat <= 71 && lon >= -15 && lon <= 40 },
      { key: 'americas', label: 'Amériques & Caraïbes', match: (_lat: number, lon: number) => lon < -30 && lon >= -170 },
      { key: 'asia_pac', label: 'Asie & Pacifique', match: (_lat: number, lon: number) => lon > 65 },
      { key: 'africa_me', label: 'Afrique & Moyen-Orient', match: (lat: number, lon: number) => lat < 34 && lon >= -20 && lon <= 65 },
    ];
    const all = payload?.events || [];
    return regions.map((r) => {
      const inRegion = all.filter((e) => Number.isFinite(e.lat) && r.match(e.lat, e.lon));
      return {
        label: r.label,
        total: inRegion.length,
        earthquakes: inRegion.filter((e) => e.type === 'earthquake' || e.type === 'tsunami').length,
        fires: inRegion.filter((e) => e.type === 'fire').length,
        storms: inRegion.filter((e) => e.type === 'cyclone' || e.type === 'tornado' || e.type === 'hail').length,
        floods: inRegion.filter((e) => e.type === 'flood' || e.type === 'landslide').length,
      };
    });
  }, [payload]);

  // Initialize / tear down Leaflet Map cleanly when 'live' tab is mounted
  useEffect(() => {
    if (activeSubSection !== 'live') return;
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialCenter: [number, number] =
      mapFocusMode === 'world'
        ? [22, 10]
        : mapFocusMode === 'station'
        ? [station.latitude, station.longitude]
        : [46.6, 2.5];
    const initialZoom = mapFocusMode === 'world' ? 2 : mapFocusMode === 'station' ? 8 : 5;

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 2,
      maxZoom: 14,
      worldCopyJump: true,
    });

    const tileUrl = isLightMode
      ? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';

    const baseLayer = L.tileLayer(tileUrl, {
      attribution: isLightMode
        ? '&copy; OpenStreetMap contributors'
        : '&copy; Esri &copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);
    baseTileLayerRef.current = baseLayer;

    if (!isLightMode) {
      labelsLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { opacity: 0.72, maxZoom: 18 }
      ).addTo(map);
    }

    const markersGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = markersGroup;
    mapInstanceRef.current = map;
    setMapReadyVersion((v) => v + 1);

    const invalidateTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      observer = new ResizeObserver(() => {
        map.invalidateSize();
      });
      observer.observe(mapContainerRef.current);
    }

    return () => {
      window.clearTimeout(invalidateTimer);
      observer?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      firmsLayerRef.current = null;
      baseTileLayerRef.current = null;
      labelsLayerRef.current = null;
    };
  }, [activeSubSection]);

  // Update basemap theme when isLightMode changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !baseTileLayerRef.current) return;
    const tileUrl = isLightMode
      ? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
    baseTileLayerRef.current.setUrl(tileUrl);
    if (isLightMode) {
      if (labelsLayerRef.current) {
        map.removeLayer(labelsLayerRef.current);
        labelsLayerRef.current = null;
      }
    } else if (!labelsLayerRef.current) {
      labelsLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { opacity: 0.72, maxZoom: 18 }
      ).addTo(map);
    }
  }, [isLightMode, mapReadyVersion]);

  // Toggle NASA GIBS Active Fire WMTS Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (showFirmsGibsLayer) {
      if (!firmsLayerRef.current) {
        const firmsCfg = getNasaFirmsMapConfig();
        firmsLayerRef.current = L.tileLayer(firmsCfg.wmtsTileUrl, {
          opacity: 0.78,
          maxNativeZoom: 8,
          maxZoom: 14,
          attribution: firmsCfg.attribution,
        }).addTo(map);
      }
    } else if (firmsLayerRef.current) {
      map.removeLayer(firmsLayerRef.current);
      firmsLayerRef.current = null;
    }
  }, [showFirmsGibsLayer, mapReadyVersion]);

  // Focus map preset
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (mapFocusMode === 'world') {
      map.setView([22, 10], 2);
    } else if (mapFocusMode === 'france') {
      map.setView([46.6, 2.5], 5);
    } else {
      map.setView([station.latitude, station.longitude], 8);
    }
  }, [mapFocusMode, station.latitude, station.longitude, mapReadyVersion]);

  // Render markers + cyclone tracks + station marker
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    // Active station ring
    const stationMarker = L.circleMarker([station.latitude, station.longitude], {
      radius: 7,
      color: '#10b981',
      weight: 2.5,
      fillColor: '#34d399',
      fillOpacity: 0.9,
    }).bindTooltip(`Station active : ${station.name}`);
    stationMarker.addTo(layer);

    for (const ev of filteredEvents) {
      if (!Number.isFinite(ev.lat) || !Number.isFinite(ev.lon)) continue;
      const color = SEVERITY_COLORS[ev.severity]?.marker || '#f97316';
      const marker = L.circleMarker([ev.lat, ev.lon], {
        radius: ev.severity === 'Extrême' ? 9 : ev.severity === 'Critique' ? 7.5 : 6,
        color: isLightMode ? '#0f172a' : '#ffffff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: ev.verifiedWithin24h ? 0.9 : 0.55,
      });

      marker.on('click', () => {
        setSelectedEvent(ev);
      });
      marker.bindTooltip(`${ev.title} (${ev.provenance})`);
      marker.addTo(layer);

      // Draw cyclone forecast track & uncertainty cone
      if (ev.cycloneTrack && ev.cycloneTrack.points.length >= 2) {
        const polyPoints = ev.cycloneTrack.points.map((p) => [p.lat, p.lon] as [number, number]);
        L.polyline(polyPoints, {
          color: '#fb7185',
          weight: 2.5,
          dashArray: '6 4',
        }).addTo(layer);

        if (ev.cycloneTrack.forecastCone) {
          for (const cp of ev.cycloneTrack.forecastCone) {
            L.circle([cp.lat, cp.lon], {
              radius: cp.radiusKm * 1000,
              color: '#fb7185',
              weight: 1,
              fillColor: '#f43f5e',
              fillOpacity: 0.14,
            }).addTo(layer);
          }
        }
      }
    }
  }, [filteredEvents, station.latitude, station.longitude, station.name, isLightMode, mapReadyVersion]);

  const handleSubmitDisasterReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportComment.trim()) {
      setReportFeedback('Veuillez décrire brièvement votre observation.');
      return;
    }
    const labelMap: Record<string, string> = {
      flood: 'Inondation / Crue observée',
      fire: 'Fumée / Départ de feu',
      earthquake: 'Secousse ressentie',
      hail: 'Orage de grêle',
      tornado: 'Phénomène tourbillonnaire',
      avalanche: 'Avalanche / Coulée de neige',
      landslide: 'Glissement de terrain',
      ice: 'Verglas sévère',
      weather: 'Observation météo',
    };
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          category: reportCategory,
          city: station.name,
          department: station.department,
          latitude: station.latitude,
          longitude: station.longitude,
          weatherCode: reportCategory,
          weatherLabel: labelMap[reportCategory] || reportCategory,
          temperature: weather?.temperature ?? 15,
          intensity: reportIntensity,
          comment: reportComment.trim(),
          reporterPseudo: reportPseudo.trim() || 'Observateur',
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setReportComment('');
        setReportFeedback(
          json.pendingModeration
            ? 'Signalement transmis : placé en file de modération avant publication publique.'
            : 'Signalement publié immédiatement.'
        );
        loadReports();
      } else {
        setReportFeedback(json.error || 'Erreur lors de l’envoi du signalement.');
      }
    } catch {
      setReportFeedback('Impossible de joindre le serveur pour enregistrer ce signalement.');
    }
  };

  const handleConfirmReport = async (id: string) => {
    try {
      await fetch(`/api/reports/${encodeURIComponent(id)}/confirm`, { method: 'POST' });
      loadReports();
    } catch {
      // ignore
    }
  };

  const handleModerateReport = async (id: string, action: 'approve' | 'reject' | 'delete') => {
    if (!adminToken) return;
    try {
      await fetch(`/api/reports/${encodeURIComponent(id)}/moderate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ action }),
      });
      loadReports();
    } catch {
      // ignore
    }
  };

  const formatStationTemp = (c?: number) => {
    if (c === undefined || !Number.isFinite(c)) return '--';
    return tempUnit === 'F' ? `${Math.round((c * 9) / 5 + 32)}°F` : `${c.toFixed(1)}°C`;
  };

  const cardSurface = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/90 border-slate-800 text-slate-100 shadow-xl';
  const subSurface = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/80 border-slate-800 text-slate-200';
  const mutedText = isLightMode ? 'text-slate-600' : 'text-slate-400';

  return (
    <div className={`relative z-10 space-y-6 pb-8 ${seniorMode ? 'text-base' : 'text-sm'}`}>
      {/* Header Synchronisé avec Station, Unités & Thème */}
      <div className={`rounded-2xl border p-5 sm:p-6 ${cardSurface}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <SourceTag
                provenance={payload?.isLiveApiConnected ? 'Officiel' : 'Estimé'}
                source="USGS + NASA EONET + GDACS + NHC/JTWC + Vigicrues"
                updatedAt={payload?.lastFetchTime}
                isLightMode={isLightMode}
              />
              {payload?.isOfflineFallback && (
                <span className="px-2 py-0.5 rounded-md border border-amber-500/40 bg-amber-950/60 text-amber-200 text-[11px] font-mono">
                  Mode cache hors-ligne actif
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Centre Direct des Catastrophes &amp; Risques Majeurs
            </h1>
            <p className={`text-xs sm:text-sm flex flex-wrap items-center gap-3 ${mutedText}`}>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                Station partagée : {station.name} ({station.department}) — {formatStationTemp(weather?.temperature)}
              </span>
              <span>•</span>
              <span className="tabular-nums font-mono">
                {payload?.liveCount ?? 0} événements temps réel actifs
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadDisasters}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                isLightMode
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-900'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* Source Freshness Grid */}
        {payload?.sourcesStatus && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mt-4 pt-4 border-t border-slate-800/40">
            {Object.entries(payload.sourcesStatus).map(([key, st]) => (
              <div key={key} className={`rounded-xl border px-3 py-2 ${subSurface}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold truncate">{st.label}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                      st.ok
                        ? isLightMode
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          : 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
                        : isLightMode
                        ? 'bg-slate-200 text-slate-700 border-slate-300'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {st.ok ? 'DIRECT' : 'VEILLE'}
                  </span>
                </div>
                <div className={`text-[11px] font-mono tabular-nums mt-1 ${mutedText}`}>
                  {st.count} signal(s) • {formatFreshnessLabel(st.updatedAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Alertes Autour de Moi */}
      <div className={`rounded-2xl border p-4 sm:p-5 ${nearbyAlerts.length > 0 ? (isLightMode ? 'bg-rose-50 border-rose-300' : 'bg-rose-950/30 border-rose-500/50') : cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className={`w-5 h-5 ${nearbyAlerts.length > 0 ? 'text-rose-500' : 'text-emerald-500'}`} />
            <h2 className="text-base font-black">
              Alertes autour de {station.name} (Séismes M5+ &lt; 300 km, Feux &lt; 40 km, Crues &lt; 75 km)
            </h2>
          </div>
          <SourceTag provenance="Calculé" source="Géolocalisation Haversine" compact isLightMode={isLightMode} />
        </div>

        {nearbyAlerts.length === 0 ? (
          <div className={`rounded-xl border px-4 py-3 flex items-center gap-3 ${subSurface}`}>
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="text-xs sm:text-sm">
              Aucun événement critique détecté à proximité immédiate de {station.name} dans les seuils de veille actuels.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {nearbyAlerts.map((al) => {
              const target = payload?.events.find((e) => e.id === al.eventId);
              return (
                <button
                  key={al.id}
                  type="button"
                  onClick={() => target && setSelectedEvent(target)}
                  className={`text-left rounded-xl border p-3.5 transition hover:border-rose-400 ${subSurface}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-black text-rose-500 uppercase tracking-wide">
                      À {Math.round(al.distanceKm)} km • {al.severity}
                    </span>
                    <SourceTag provenance={al.provenance} compact isLightMode={isLightMode} />
                  </div>
                  <div className="font-bold text-sm">{al.headline}</div>
                  <div className={`text-xs mt-1 ${mutedText}`}>{al.detail}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Navigation Sous-Vues */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'live', label: 'Carte & Direct', Icon: Globe2 },
          { id: 'stats', label: 'Historique, Statistiques & Chaleur', Icon: BarChart3 },
          { id: 'reports', label: `Signalements Catastrophes (${reports.length})`, Icon: Send },
          { id: 'archives', label: 'Records Homologués OMM', Icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.Icon;
          const active = activeSubSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubSection(tab.id as typeof activeSubSection)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                active
                  ? 'bg-sky-600 border-sky-500 text-white shadow'
                  : isLightMode
                  ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeSubSection === 'live' && (
        <div className="space-y-5">
          {/* Category Filters */}
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_TABS.map((cat) => {
              const Icon = cat.Icon;
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                    isActive
                      ? 'bg-rose-600 border-rose-500 text-white'
                      : isLightMode
                      ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Interactive Leaflet Map + Sidebar List */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className={`xl:col-span-7 rounded-2xl border overflow-hidden ${cardSurface}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-800/30">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Layers className="w-4 h-4 text-sky-400" />
                  <span>Carte Mondiale &amp; Nationale Temps Réel</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['france', 'station', 'world'] as const).map((focus) => (
                    <button
                      key={focus}
                      type="button"
                      onClick={() => setMapFocusMode(focus)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                        mapFocusMode === focus
                          ? 'bg-sky-600 border-sky-500 text-white'
                          : isLightMode
                          ? 'bg-slate-100 border-slate-300 text-slate-700'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {focus === 'france' ? 'France' : focus === 'station' ? 'Ma Station' : 'Monde'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowFirmsGibsLayer((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                      showFirmsGibsLayer
                        ? 'bg-orange-600 border-orange-500 text-white'
                        : isLightMode
                        ? 'bg-slate-100 border-slate-300 text-slate-700'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    Satellite Feux FIRMS {showFirmsGibsLayer ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
              <div ref={mapContainerRef} className="w-full h-[380px] sm:h-[460px] z-0" />
            </div>

            <div className={`xl:col-span-5 rounded-2xl border p-4 flex flex-col max-h-[515px] ${cardSurface}`}>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/30">
                <h3 className="font-black text-sm">
                  Événements filtrés ({filteredEvents.length})
                </h3>
                <span className={`text-[11px] font-mono ${mutedText}`}>
                  Cliquer pour la fiche détaillée
                </span>
              </div>

              <div className="overflow-y-auto space-y-2.5 mt-3 pr-1">
                {filteredEvents.map((ev) => {
                  const sevStyle = SEVERITY_COLORS[ev.severity] || SEVERITY_COLORS.Majeur;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className={`w-full text-left rounded-xl border p-3 transition hover:border-sky-500 ${subSurface}`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                            isLightMode ? sevStyle.badgeLight : sevStyle.badgeDark
                          }`}
                        >
                          {ev.severity.toUpperCase()} • {ev.categoryLabel}
                        </span>
                        <SourceTag provenance={ev.provenance} compact isLightMode={isLightMode} />
                      </div>
                      <div className="font-bold text-sm leading-snug">{ev.title}</div>
                      <div className={`text-xs mt-1 ${mutedText}`}>{ev.metric}</div>
                      <div className={`text-[11px] font-mono mt-1.5 flex items-center justify-between ${mutedText}`}>
                        <span>Source : {ev.source}</span>
                        <span>
                          {ev.distanceFromStationKm !== undefined
                            ? `${Math.round(ev.distanceFromStationKm)} km • `
                            : ''}
                          {formatFreshnessLabel(ev.updatedAtIso || ev.updated)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSubSection === 'stats' && (
        <div className="space-y-5">
          <div className={`rounded-2xl border p-5 ${cardSurface}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-black">Comparatif Annuel par Catégorie (12 derniers mois vs moyenne)</h2>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  Total suivi sur 12 mois glissants :{' '}
                  <span className="font-mono font-bold">{payload?.annualStats?.totalEvents12m ?? 0}</span> événements majeurs
                </p>
              </div>
              <SourceTag
                provenance={payload?.annualStats?.provenance || 'Calculé'}
                source={payload?.annualStats?.source || 'NASA EONET + USGS'}
                isLightMode={isLightMode}
              />
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={payload?.annualStats?.byCategory || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isLightMode ? '#e2e8f0' : '#334155'} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: isLightMode ? '#334155' : '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 11, fill: isLightMode ? '#334155' : '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isLightMode ? '#ffffff' : '#0f172a',
                      borderColor: isLightMode ? '#cbd5e1' : '#334155',
                      borderRadius: '10px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="count12m" name="12 derniers mois" fill="#f97316" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="avgAnnual" name="Moyenne de référence" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Regional Intensity Heatmap Matrix */}
          <div className={`rounded-2xl border p-5 ${cardSurface}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-base font-black">Matrice Spatiale &amp; Carte de Chaleur des Risques Actifs</h3>
              <SourceTag provenance="Calculé" source="Agrégation flux temps réel" compact isLightMode={isLightMode} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className={`border-b ${isLightMode ? 'border-slate-200 text-slate-600' : 'border-slate-800 text-slate-400'}`}>
                    <th className="py-2 px-3 text-left font-bold">Zone Géographique</th>
                    <th className="py-2 px-3 text-center font-bold">Séismes / Tsunamis</th>
                    <th className="py-2 px-3 text-center font-bold">Feux Satellite</th>
                    <th className="py-2 px-3 text-center font-bold">Cyclones / Convectif</th>
                    <th className="py-2 px-3 text-center font-bold">Crues / Glissements</th>
                    <th className="py-2 px-3 text-right font-bold">Total Actif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/30 font-mono tabular-nums">
                  {regionHeatmapRows.map((row) => (
                    <tr key={row.label}>
                      <td className="py-2.5 px-3 font-sans font-semibold">{row.label}</td>
                      {[row.earthquakes, row.fires, row.storms, row.floods].map((val, idx) => (
                        <td key={idx} className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-block min-w-[2.2rem] px-2 py-0.5 rounded border text-[11px] font-bold ${
                              val >= 8
                                ? 'bg-rose-600/25 border-rose-500/60 text-rose-400'
                                : val >= 3
                                ? 'bg-amber-600/25 border-amber-500/60 text-amber-400'
                                : val >= 1
                                ? 'bg-sky-600/20 border-sky-500/40 text-sky-400'
                                : isLightMode
                                ? 'bg-slate-100 border-slate-200 text-slate-500'
                                : 'bg-slate-900 border-slate-800 text-slate-500'
                            }`}
                          >
                            {val}
                          </span>
                        </td>
                      ))}
                      <td className="py-2.5 px-3 text-right font-black">{row.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeSubSection === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleSubmitDisasterReport} className={`lg:col-span-5 rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black">Signaler un Événement ({station.name})</h3>
              <SourceTag provenance="Estimé" source="Contribution citoyenne modérée" compact isLightMode={isLightMode} />
            </div>
            <p className={`text-xs ${mutedText}`}>
              Les signalements de catastrophes sont placés en file de modération afin d’éviter les fausses alertes avant affichage public.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Type de phénomène observé</label>
                <select
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value as CommunityDisasterReport['category'])}
                  className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold ${subSurface}`}
                >
                  <option value="flood">Crue / Inondation / Ruissellement</option>
                  <option value="fire">Fumée / Départ d’incendie</option>
                  <option value="hail">Orage de grêle sévère</option>
                  <option value="tornado">Tornade / Phénomène tourbillonnaire</option>
                  <option value="earthquake">Secousse sismique ressentie</option>
                  <option value="landslide">Glissement de terrain / Éboulement</option>
                  <option value="avalanche">Avalanche / Coulée de neige</option>
                  <option value="ice">Verglas généralisé</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Intensité</label>
                  <select
                    value={reportIntensity}
                    onChange={(e) => setReportIntensity(e.target.value)}
                    className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold ${subSurface}`}
                  >
                    <option value="MODÉRÉE">Modérée</option>
                    <option value="FORTE">Forte</option>
                    <option value="EXTRÊME">Extrême / Urgence</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Pseudonyme</label>
                  <input
                    type="text"
                    value={reportPseudo}
                    onChange={(e) => setReportPseudo(e.target.value)}
                    placeholder="Observateur"
                    maxLength={32}
                    className={`w-full rounded-xl border px-3 py-2 text-xs ${subSurface}`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Description précise (secteur, rue, niveau)</label>
                <textarea
                  value={reportComment}
                  onChange={(e) => setReportComment(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Ex : Débordement observé sur la chaussée, visibilité réduite par fumées..."
                  className={`w-full rounded-xl border px-3 py-2 text-xs ${subSurface}`}
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white py-2.5 text-xs font-bold transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Envoyer le signalement pour modération</span>
              </button>

              {reportFeedback && (
                <div className={`rounded-xl border px-3 py-2 text-xs ${subSurface}`}>
                  {reportFeedback}
                </div>
              )}
            </div>
          </form>

          <div className={`lg:col-span-7 rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-black">Signalements Catastrophes Publiés</h3>
              <span className={`text-xs font-mono ${mutedText}`}>
                En attente de modération : {pendingCount}
              </span>
            </div>

            {pendingReports.length > 0 && (
              <div className={`rounded-xl border p-3.5 space-y-2.5 ${isLightMode ? 'bg-amber-50 border-amber-300' : 'bg-amber-950/30 border-amber-500/40'}`}>
                <div className="text-xs font-black uppercase tracking-wider text-amber-500">
                  File de modération administrateur ({pendingReports.length})
                </div>
                {pendingReports.map((pr) => (
                  <div key={pr.id} className={`rounded-lg border p-3 flex flex-wrap items-center justify-between gap-2 ${subSurface}`}>
                    <div>
                      <div className="font-bold text-xs">{pr.city} — {pr.weatherLabel} ({pr.intensity})</div>
                      <div className={`text-xs ${mutedText}`}>{pr.comment}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleModerateReport(pr.id, 'approve')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-bold"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Approuver
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerateReport(pr.id, 'reject')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-bold"
                      >
                        <XCircle className="w-3 h-3" /> Rejeter
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {reports.length === 0 ? (
              <div className={`rounded-xl border p-6 text-center text-xs ${mutedText} ${subSurface}`}>
                Aucun signalement catastrophe approuvé pour le moment. Utilisez le formulaire pour soumettre une observation locale.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {reports.map((rep) => (
                  <div key={rep.id} className={`rounded-xl border p-3.5 space-y-1.5 ${subSurface}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-xs">
                        {rep.city} • {rep.weatherLabel} ({rep.intensity})
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`text-[11px] font-mono ${mutedText}`}>
                          {formatFreshnessLabel(rep.timestamp)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleConfirmReport(rep.id)}
                          className="px-2 py-0.5 rounded border border-sky-500/40 text-sky-400 text-[11px] font-mono font-bold hover:bg-sky-500/10"
                        >
                          Confirmer ({rep.confirmations})
                        </button>
                        {adminToken && (
                          <button
                            type="button"
                            onClick={() => handleModerateReport(rep.id, 'delete')}
                            className="p-1 rounded text-rose-400 hover:bg-rose-500/10"
                            title="Supprimer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed">{rep.comment}</p>
                    <div className={`text-[11px] ${mutedText}`}>Observateur : {rep.reporterPseudo}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeSubSection === 'archives' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(payload?.historicalRecords || []).map((rec) => (
            <div key={rec.id} className={`rounded-2xl border p-4 space-y-2 ${cardSurface}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-sky-400 uppercase tracking-wide">{rec.categoryLabel}</span>
                <SourceTag provenance={rec.provenance} source={rec.source} compact isLightMode={isLightMode} />
              </div>
              <h3 className="font-black text-base">{rec.title}</h3>
              <p className={`text-xs ${mutedText}`}>{rec.region}</p>
              <div className={`rounded-xl border px-3 py-2 text-xs font-mono ${subSurface}`}>{rec.metric}</div>
              <p className="text-xs leading-relaxed">{rec.desc}</p>
            </div>
          ))}
        </div>
      )}

      {/* Event Detail Drawer Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className={`w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border p-6 space-y-5 ${cardSurface}`}>
            <div className="flex items-start justify-between gap-4 border-b border-slate-800/40 pb-4">
              <div className="space-y-2">
                <SourceTag
                  provenance={selectedEvent.provenance}
                  source={selectedEvent.source}
                  updatedAt={selectedEvent.updatedAtIso || selectedEvent.updated}
                  isLightMode={isLightMode}
                />
                <h2 className="text-xl font-black leading-snug">{selectedEvent.title}</h2>
                <p className={`text-xs ${mutedText}`}>
                  {selectedEvent.region} • Coordonnées {selectedEvent.lat.toFixed(2)}°, {selectedEvent.lon.toFixed(2)}°
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Fermer la fiche"
                className="p-2 rounded-xl border border-slate-700 hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`rounded-xl border p-3.5 text-xs font-mono ${subSurface}`}>
              {selectedEvent.metric}
            </div>

            <p className="text-sm leading-relaxed">{selectedEvent.desc}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={`rounded-xl border p-3.5 space-y-1 ${subSurface}`}>
                <span className={`text-[11px] font-bold uppercase ${mutedText}`}>Population exposée (estimation)</span>
                <div className="text-xs font-semibold">
                  {selectedEvent.exposedPopulationEstimate || 'Évaluation en cours par les centres régionaux'}
                </div>
              </div>
              <div className={`rounded-xl border p-3.5 space-y-1 ${subSurface}`}>
                <span className={`text-[11px] font-bold uppercase ${mutedText}`}>Centres &amp; Vérification</span>
                <div className="text-xs font-semibold">{selectedEvent.officialMeteoCentres.join(', ')}</div>
              </div>
            </div>

            {selectedEvent.cycloneTrack?.forecastCone && selectedEvent.cycloneTrack.forecastCone.length > 0 && (
              <div className={`rounded-xl border p-4 space-y-2 ${subSurface}`}>
                <h4 className="text-xs font-black uppercase tracking-wide text-rose-400">
                  Trajectoire prévue &amp; Cône d’incertitude (NOAA / Calculé)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                  {selectedEvent.cycloneTrack.forecastCone.map((cp) => (
                    <div key={cp.hours} className="rounded-lg border border-slate-700/60 p-2">
                      <div className="font-bold text-rose-400">+{cp.hours} h</div>
                      <div>{cp.lat}°, {cp.lon}°</div>
                      <div className={mutedText}>Rayon ±{cp.radiusKm} km</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedEvent.timeline && selectedEvent.timeline.length > 0 && (
              <div className={`rounded-xl border p-4 space-y-2 ${subSurface}`}>
                <h4 className="text-xs font-black uppercase tracking-wide">Chronologie de l’événement</h4>
                <div className="space-y-2">
                  {selectedEvent.timeline.map((step, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-xs">
                      <span className="font-mono text-sky-400 shrink-0">
                        {Number.isFinite(Date.parse(step.time))
                          ? new Date(step.time).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
                          : step.time}
                      </span>
                      <span>{step.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className={`rounded-xl border p-4 space-y-2 ${subSurface}`}>
              <h4 className="text-xs font-black uppercase tracking-wide text-amber-400">Conduite à tenir &amp; Sécurité</h4>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                {(selectedEvent.safetyInstructions || [
                  'Se tenir informé auprès des autorités nationales et bulletins officiels.',
                  'Composer le 112 (Europe) en cas d’urgence vitale.',
                ]).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <a
                href={selectedEvent.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Consulter le bulletin officiel ({selectedEvent.source})</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
