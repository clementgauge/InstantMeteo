import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Waves,
  Sun,
  Wind,
  Compass,
  Anchor,
  ShieldAlert,
  AlertTriangle,
  Thermometer,
  CheckCircle2,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  Search,
  MapPin,
  RefreshCw,
  Camera,
  Database,
  Star,
  Calendar,
  Eye,
  Clock,
  Droplets,
} from 'lucide-react';
import { CurrentWeather, LocationPoint } from '../types/weather';
import {
  BEACH_SPOTS,
  BeachSpot,
  BeachFullSnapshot,
  BeachWebcamsPayload,
  calculateAstronomicalShomTides,
  fetchBeachFullSnapshot,
  fetchBeachWebcamsOnly,
  fetchLiveMarineSpotForCoordinates,
  searchAndBuildCoastalSpots,
  findNearestCoastalSpot,
  computeWaveEnergyKwM,
  classifyWavePower,
  classifySurfFaceHeight,
  getWetsuitRecommendation,
} from '../services/beachWeatherService';
import { BeachCoastalCrossSection } from '../components/BeachCoastalCrossSection';
import { BeachMarineTimeline48h } from '../components/BeachMarineTimeline48h';
import { BeachWebcamsSection } from '../components/BeachWebcamsSection';
import { BeachSourcesModal } from '../components/BeachSourcesModal';

interface BeachWeatherViewProps {
  station: LocationPoint;
  weather: CurrentWeather;
  isLightMode?: boolean;
}

const FAVORITES_STORAGE_KEY = 'instant_meteo_beach_favorites_v1';

function loadSavedFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return ['saint-malo-dinard-cancale', 'biarritz-cote-basque'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return ['saint-malo-dinard-cancale', 'biarritz-cote-basque'];
  }
}

export const BeachWeatherView: React.FC<BeachWeatherViewProps> = ({
  station,
  weather,
  isLightMode = false,
}) => {
  const [liveLocalSpot, setLiveLocalSpot] = useState<BeachSpot | null>(null);
  const [liveSpotOverrides, setLiveSpotOverrides] = useState<Record<string, BeachSpot>>({});
  const [customSearchedSpots, setCustomSearchedSpots] = useState<BeachSpot[]>([]);
  const [selectedSpotId, setSelectedSpotId] = useState<string>(BEACH_SPOTS[2].id);
  const [coastFilter, setCoastFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isSyncingLiveBeach, setIsSyncingLiveBeach] = useState<boolean>(false);
  const [snapshot, setSnapshot] = useState<BeachFullSnapshot | null>(null);
  const [webcamRadiusKm, setWebcamRadiusKm] = useState<number>(30);
  const [webcamOverride, setWebcamOverride] = useState<BeachWebcamsPayload | null>(null);
  const [isRefreshingWebcams, setIsRefreshingWebcams] = useState<boolean>(false);
  const [sourcesOpen, setSourcesOpen] = useState<boolean>(false);
  const [favorites, setFavorites] = useState<string[]>(() => loadSavedFavorites());
  const [lastBeachRefreshedAt, setLastBeachRefreshedAt] = useState<string>(() =>
    new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date())
  );
  const [secondsSinceBeachRefresh, setSecondsSinceBeachRefresh] = useState<number>(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsSinceBeachRefresh((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // ignore storage errors
    }
  }, [favorites]);

  const toggleFavorite = (spotId: string) => {
    setFavorites((prev) =>
      prev.includes(spotId) ? prev.filter((id) => id !== spotId) : [spotId, ...prev]
    );
  };

  const nearestCoastalRef = useMemo(() => findNearestCoastalSpot(station), [station]);

  const isDirectCoastal = useMemo(() => {
    if (nearestCoastalRef.distanceKm <= 25) return true;
    const nameLower = (station.name || '').toLowerCase();
    return [
      'annecy',
      'leman',
      'léman',
      'bourget',
      'biscarrosse',
      'serre-poncon',
      'serre-ponçon',
      'arcachon',
      'porquerolles',
      'ouessant',
      'belle-ile',
      'belle-île',
    ].some((k) => nameLower.includes(k));
  }, [station.name, nearestCoastalRef.distanceKm]);

  useEffect(() => {
    let isMounted = true;
    if (!isDirectCoastal) {
      setLiveLocalSpot(null);
      return;
    }

    const labelName = `${station.name} (Littoral Direct)`;

    fetchLiveMarineSpotForCoordinates(
      labelName,
      `${station.department || station.region || 'Littoral'}`,
      station.latitude,
      station.longitude,
      weather.temperature,
      weather.windSpeed,
      weather.windDirection,
      weather.uvIndex
    ).then((spot) => {
      if (isMounted) {
        setLiveLocalSpot(spot);
        setSelectedSpotId(spot.id);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [
    isDirectCoastal,
    station.name,
    station.department,
    station.region,
    station.latitude,
    station.longitude,
    weather.temperature,
    weather.windSpeed,
    weather.windDirection,
    weather.uvIndex,
  ]);

  const allSpots = useMemo(() => {
    const list: BeachSpot[] = [];
    if (liveLocalSpot) list.push(liveLocalSpot);
    const combined = [...list, ...customSearchedSpots, ...BEACH_SPOTS];
    return combined.map((spot) => liveSpotOverrides[spot.id] || spot);
  }, [liveLocalSpot, customSearchedSpots, liveSpotOverrides]);

  const selectedBeach: BeachSpot = useMemo(() => {
    const found =
      allSpots.find((b) => b.id === selectedSpotId) ||
      (isDirectCoastal ? liveLocalSpot : null) ||
      nearestCoastalRef.spot ||
      BEACH_SPOTS[0];
    return liveSpotOverrides[found.id] || found;
  }, [allSpots, selectedSpotId, isDirectCoastal, liveLocalSpot, nearestCoastalRef.spot, liveSpotOverrides]);

  const selectedBaseRef = useRef(selectedBeach);
  selectedBaseRef.current = selectedBeach;
  const webcamRadiusRef = useRef(webcamRadiusKm);
  webcamRadiusRef.current = webcamRadiusKm;

  const refreshFullSnapshot = useCallback(async (force = false) => {
    const base = selectedBaseRef.current;
    const radius = webcamRadiusRef.current;
    setIsSyncingLiveBeach(true);
    try {
      const full = await fetchBeachFullSnapshot(base, force, radius);
      if (selectedBaseRef.current.id !== base.id) return;
      setSnapshot(full);
      setWebcamOverride(null);
      setLiveSpotOverrides((prev) => ({
        ...prev,
        [base.id]: {
          ...full.spot,
          id: base.id,
          name: base.name,
          coastline: base.coastline,
          department: base.department,
        },
      }));
      setLastBeachRefreshedAt(
        new Intl.DateTimeFormat('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(new Date())
      );
      setSecondsSinceBeachRefresh(0);
    } finally {
      setIsSyncingLiveBeach(false);
    }
  }, []);

  const handleWebcamRadiusChange = useCallback(async (nextRadiusKm: number) => {
    setWebcamRadiusKm(nextRadiusKm);
    webcamRadiusRef.current = nextRadiusKm;
    const base = selectedBaseRef.current;
    setIsRefreshingWebcams(true);
    try {
      const nextPayload = await fetchBeachWebcamsOnly(base, nextRadiusKm, false);
      if (selectedBaseRef.current.id === base.id && nextPayload) {
        setWebcamOverride(nextPayload);
      }
    } finally {
      setIsRefreshingWebcams(false);
    }
  }, []);

  useEffect(() => {
    setSnapshot(null);
    setWebcamOverride(null);
    refreshFullSnapshot(false);
    const interval = window.setInterval(() => {
      refreshFullSnapshot(false);
    }, 90000);
    return () => window.clearInterval(interval);
  }, [selectedBeach.id, selectedBeach.latitude, selectedBeach.longitude, refreshFullSnapshot]);

  const fallbackTides = useMemo(
    () => calculateAstronomicalShomTides(selectedBeach, new Date()),
    [selectedBeach]
  );

  const activeSnapshot: BeachFullSnapshot = useMemo(() => {
    if (snapshot && snapshot.spot.id === selectedBeach.id) return snapshot;
    const waveEnergyKwM = computeWaveEnergyKwM(selectedBeach.waveHeightM, selectedBeach.wavePeriodSec);
    return {
      spot: selectedBeach,
      tides: fallbackTides,
      hourly48h: [],
      daily7d: [],
      webcams: null,
      waveEnergyKwM,
      wavePowerLabel: classifyWavePower(waveEnergyKwM),
      surfSizeLabel: classifySurfFaceHeight(selectedBeach.waveHeightM, selectedBeach.wavePeriodSec),
      wetsuit: getWetsuitRecommendation(selectedBeach.waterTempC),
      bestWindows: [],
      currentGustKnots: Math.round(selectedBeach.windSpeedKnots * 1.3),
      currentFeelsLikeC: selectedBeach.airTempC,
      currentHumidityPct: null,
      currentPressureHpa: null,
      currentVisibilityKm: null,
      currentCloudCoverPct: null,
      currentPrecipMm: 0,
      sunriseToday: null,
      sunsetToday: null,
      timezone: 'Europe/Paris',
      fetchedAtIso: new Date().toISOString(),
      sources: [
        {
          name: 'Open-Meteo Marine (MFWAM / CMEMS)',
          role: 'Houle, mer du vent, période, courants & SST',
          resolution: 'Horaire 48h · Quotidien 7j',
          status: 'OK',
          note: 'Synchronisation en cours…',
        },
      ],
    };
  }, [snapshot, selectedBeach, fallbackTides]);

  const liveTides = activeSnapshot.tides;

  const coastlineTabs = useMemo(() => {
    const unique = Array.from(new Set(BEACH_SPOTS.map((b) => b.coastline)));
    return [
      { id: 'ALL', label: 'Toutes les côtes' },
      { id: 'FAVORITES', label: `Mes plages (${favorites.length})` },
      ...(liveLocalSpot ? [{ id: 'LOCAL', label: 'Autour de moi' }] : []),
      ...unique.map((c) => ({ id: c, label: c.replace(' & ', ' · ') })),
    ];
  }, [favorites.length, liveLocalSpot]);

  const filteredBeaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allSpots.filter((b) => {
      const matchesCoast =
        coastFilter === 'ALL'
          ? true
          : coastFilter === 'FAVORITES'
            ? favorites.includes(b.id)
            : coastFilter === 'LOCAL'
              ? Boolean(b.isLiveCustomSpot)
              : b.coastline === coastFilter;
      if (!matchesCoast) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.department.toLowerCase().includes(q) ||
        b.coastline.toLowerCase().includes(q) ||
        (b.country || '').toLowerCase().includes(q)
      );
    });
  }, [allSpots, coastFilter, favorites, searchQuery]);

  const handleSearchCoastalLocality = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setIsSearching(true);
    try {
      const results = await searchAndBuildCoastalSpots(searchQuery);
      if (results.length > 0) {
        setCustomSearchedSpots((prev) => {
          const ids = new Set(results.map((r) => r.id));
          return [...results, ...prev.filter((p) => !ids.has(p.id))].slice(0, 10);
        });
        setCoastFilter('ALL');
        setSelectedSpotId(results[0].id);
      }
    } finally {
      setIsSearching(false);
    }
  };

  const nauticalDisciplines = useMemo(() => {
    const w = selectedBeach.waveHeightM;
    const p = selectedBeach.wavePeriodSec;
    const kts = selectedBeach.windSpeedKnots;
    const sst = selectedBeach.waterTempC;

    const swimScore = Math.max(1, Math.min(10, Math.round(selectedBeach.bathingComfortScore)));
    const surfScore = Math.max(2, Math.min(10, Math.round((w >= 0.8 && w <= 3.0 ? 7.5 : 4.5) + (p >= 10 ? 2.2 : 0.5))));
    const kiteSailScore = Math.max(2, Math.min(10, Math.round(kts >= 12 && kts <= 28 ? 9.2 : kts >= 8 ? 7.0 : 4.0)));
    const paddleDiveScore = Math.max(1, Math.min(10, Math.round(w <= 0.7 && kts <= 12 ? 9.4 : w <= 1.2 ? 6.8 : 3.5)));

    return [
      {
        name: 'Baignade & Plage',
        score: swimScore,
        status: swimScore >= 8 ? 'Conditions idéales' : swimScore >= 6 ? 'Agréable' : 'Fraîche ou agitée',
        detail: `Eau ${sst}°C · Air ${selectedBeach.airTempC}°C`,
      },
      {
        name: 'Surf & Bodyboard',
        score: surfScore,
        status: surfScore >= 8 ? 'Session solide' : surfScore >= 6 ? 'Vagues surfables' : 'Clapot ou plat',
        detail: `Houle ${w} m · Période ${p} s`,
      },
      {
        name: 'Voile, Kite & Wing',
        score: kiteSailScore,
        status: kiteSailScore >= 8 ? 'Flux optimal' : kiteSailScore >= 6 ? 'Navigation plaisante' : 'Pétole ou vent fort',
        detail: `Vent ${kts} nds (${selectedBeach.windDirectionCompass})`,
      },
      {
        name: 'Paddle, Kayak & Plongée',
        score: paddleDiveScore,
        status: paddleDiveScore >= 8 ? 'Plan d’eau calme' : paddleDiveScore >= 6 ? 'Praticable' : 'Mer formée',
        detail: `Courant ${selectedBeach.oceanCurrentKnots ?? 1.1} nds`,
      },
    ];
  }, [selectedBeach]);

  const flagStyle = useMemo(() => {
    switch (selectedBeach.swimFlag) {
      case 'VERT':
        return {
          text: isLightMode ? 'text-emerald-700' : 'text-emerald-400',
          box: isLightMode
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300',
          label: 'Drapeau Vert — Baignade surveillée, absence de danger particulier',
          short: 'Vert',
        };
      case 'JAUNE':
        return {
          text: isLightMode ? 'text-amber-700' : 'text-amber-400',
          box: isLightMode
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-amber-950/40 border-amber-800/60 text-amber-300',
          label: 'Drapeau Jaune — Baignade dangereuse mais surveillée (houle / courants)',
          short: 'Jaune',
        };
      case 'ROUGE':
        return {
          text: isLightMode ? 'text-rose-700' : 'text-rose-400',
          box: isLightMode
            ? 'bg-rose-50 border-rose-200 text-rose-900'
            : 'bg-rose-950/40 border-rose-800/60 text-rose-300',
          label: 'Drapeau Rouge — Baignade interdite (danger majeur)',
          short: 'Rouge',
        };
    }
  }, [selectedBeach.swimFlag, isLightMode]);

  const nextTideEvent = useMemo(() => {
    if (liveTides.isMicroTide || !Array.isArray(liveTides.allEvents) || liveTides.allEvents.length === 0) {
      return null;
    }
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const parseMin = (t: string) => {
      const m = t.match(/^(\d{2}):(\d{2})$/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const items = liveTides.allEvents
      .map((ev) => ({
        kind: ev.type === 'PM' ? 'PM' : 'BM',
        time: ev.time,
        heightM: ev.heightM,
        min: parseMin(ev.time),
      }))
      .filter((ev): ev is { kind: string; time: string; heightM: number; min: number } => ev.min !== null)
      .sort((a, b) => a.min - b.min);
    const upcoming = items.find((ev) => ev.min >= nowMin) ?? items[0];
    return upcoming ?? null;
  }, [liveTides]);

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : 'bg-[#0b1324] border-slate-800 text-slate-100 shadow-lg';
  const subCls = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-900/60 border-slate-800';
  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const isFavorite = favorites.includes(selectedBeach.id);
  const ageSecLabel =
    secondsSinceBeachRefresh < 60
      ? `il y a ${secondsSinceBeachRefresh} s`
      : `il y a ${Math.floor(secondsSinceBeachRefresh / 60)} min`;

  return (
    <div className="space-y-6">
      {/* 1. Header Card (structure identique à Météo Montagne) */}
      <header className={`rounded-xl border p-5 sm:p-6 space-y-5 ${cardCls}`}>
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium ${mutedCls}`}>
              <span className="inline-flex items-center gap-1.5 text-cyan-600 dark:text-cyan-400 font-semibold">
                <Waves className="w-3.5 h-3.5" />
                <span>Météo des Plages &amp; Littoral</span>
              </span>
              <span>·</span>
              <span>{selectedBeach.coastline}</span>
              <span>·</span>
              <span>{selectedBeach.department}</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {selectedBeach.name}
              </h2>
              <button
                type="button"
                onClick={() => toggleFavorite(selectedBeach.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition ${
                  isFavorite
                    ? isLightMode
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-amber-950/40 border-amber-700/60 text-amber-300'
                    : `${subCls} ${mutedCls} hover:border-amber-400`
                }`}
                aria-label={isFavorite ? 'Retirer des plages favorites' : 'Ajouter aux plages favorites'}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                <span>{isFavorite ? 'Favori' : 'Ajouter'}</span>
              </button>
            </div>

            <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums ${mutedCls}`}>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-cyan-500" />
                <span className="font-mono">
                  {selectedBeach.latitude.toFixed(3)}°N, {selectedBeach.longitude.toFixed(3)}°E
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Mis à jour {lastBeachRefreshedAt} ({ageSecLabel})</span>
              </span>
              <span>Qualité eau (ARS) : <strong className={isLightMode ? 'text-slate-800' : 'text-slate-200'}>{selectedBeach.waterQuality}</strong></span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="#beach-webcams"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition hover:border-cyan-500 ${subCls}`}
            >
              <Camera className="w-3.5 h-3.5 text-cyan-500" />
              <span>Webcams</span>
            </a>
            <button
              type="button"
              onClick={() => setSourcesOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition hover:border-cyan-500 ${subCls}`}
            >
              <Database className="w-3.5 h-3.5 text-cyan-500" />
              <span>Sources</span>
            </button>
            <button
              type="button"
              onClick={() => refreshFullSnapshot(true)}
              disabled={isSyncingLiveBeach}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingLiveBeach ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* Search + Region Filters */}
        <div className={`pt-4 border-t ${borderCls} space-y-3`}>
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <form onSubmit={handleSearchCoastalLocality} className="relative flex-1 max-w-xl">
              <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${mutedCls}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une plage, île ou port (France, Europe, Monde)…"
                className={`w-full pl-9 pr-24 py-2 rounded-lg border text-sm outline-none focus:border-cyan-500 ${
                  isLightMode
                    ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500'
                }`}
              />
              <button
                type="submit"
                disabled={isSearching}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
              >
                {isSearching ? '…' : 'Chercher'}
              </button>
            </form>

            <div className={`text-xs ${mutedCls}`}>
              {filteredBeaches.length} station(s) affichée(s)
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {coastlineTabs.map((tab) => {
              const active = coastFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCoastFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer transition ${
                    active
                      ? isLightMode
                        ? 'bg-cyan-600 border-cyan-600 text-white'
                        : 'bg-cyan-500/20 border-cyan-500/60 text-cyan-300'
                      : `${subCls} ${mutedCls} hover:border-cyan-400/50`
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {!isDirectCoastal && (
            <div className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
              isLightMode
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-amber-950/30 border-amber-800/60 text-amber-200'
            }`}>
              <span className="inline-flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  <strong>{station.name}</strong> est située dans l’intérieur ({nearestCoastalRef.distanceKm} km de la côte). Affichage de la station balnéaire de référence : <strong>{selectedBeach.name}</strong>.
                </span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedSpotId(nearestCoastalRef.spot.id)}
                className="underline font-semibold cursor-pointer"
              >
                Revenir à {nearestCoastalRef.spot.name.split(',')[0]}
              </button>
            </div>
          )}

          {/* Compact station selector grid */}
          {filteredBeaches.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-2 max-h-44 overflow-y-auto pr-1">
              {filteredBeaches.map((b) => {
                const isSel = b.id === selectedBeach.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedSpotId(b.id)}
                    className={`text-left px-3 py-2 rounded-lg border transition cursor-pointer ${
                      isSel
                        ? isLightMode
                          ? 'bg-cyan-50 border-cyan-500 text-cyan-900'
                          : 'bg-cyan-950/40 border-cyan-500 text-white'
                        : `${subCls} hover:border-cyan-400/60`
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{b.name.split(',')[0]}</div>
                    <div className={`flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums mt-0.5 ${mutedCls}`}>
                      <span>{b.waterTempC}°C eau</span>
                      <span>{b.waveHeightM} m</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* Navigation rapide intuitive pour les amateurs de plage */}
      <nav
        aria-label="Sections météo des plages"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {[
          { href: '#beach-webcams', label: 'Webcam en direct' },
          { href: '#beach-activities', label: 'Pour qui aujourd’hui ?' },
          { href: '#beach-tides', label: 'Marées SHOM' },
          { href: '#beach-cross-section', label: 'Combi & Sécurité' },
          { href: '#beach-timeline', label: 'Courbes 48h' },
          { href: '#beach-7days', label: 'Tendance 7 jours' },
        ].map((item) => (
          <a
            key={item.href}
            href={item.href}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition hover:border-cyan-500 ${subCls} ${mutedCls} hover:text-cyan-600 dark:hover:text-cyan-300`}
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* 2. KPI Ribbon (5 indicateurs clés) */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
        <div className={`rounded-xl border p-4 space-y-1 ${cardCls}`}>
          <div className={`text-xs font-medium flex items-center gap-1.5 ${mutedCls}`}>
            <Thermometer className="w-3.5 h-3.5 text-cyan-500" />
            <span>Température eau (SST)</span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-cyan-600 dark:text-cyan-400">
            {selectedBeach.waterTempC} °C
          </div>
          <div className={`text-[11px] ${mutedCls}`}>
            Combi : {activeSnapshot.wetsuit.thickness}
          </div>
        </div>

        <div className={`rounded-xl border p-4 space-y-1 ${cardCls}`}>
          <div className={`text-xs font-medium flex items-center gap-1.5 ${mutedCls}`}>
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            <span>Air littoral &amp; UV</span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono">
            {selectedBeach.airTempC} °C
          </div>
          <div className={`text-[11px] ${mutedCls}`}>
            Ressenti {activeSnapshot.currentFeelsLikeC}°C · UV {selectedBeach.beachUvIndex}
          </div>
        </div>

        <div className={`rounded-xl border p-4 space-y-1 ${cardCls}`}>
          <div className={`text-xs font-medium flex items-center gap-1.5 ${mutedCls}`}>
            <Waves className="w-3.5 h-3.5 text-blue-500" />
            <span>Vagues &amp; énergie</span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono">
            {selectedBeach.waveHeightM} m
          </div>
          <div className={`text-[11px] ${mutedCls}`}>
            {selectedBeach.wavePeriodSec} s · {activeSnapshot.waveEnergyKwM} kW/m
          </div>
        </div>

        <div className={`rounded-xl border p-4 space-y-1 ${cardCls}`}>
          <div className={`text-xs font-medium flex items-center gap-1.5 ${mutedCls}`}>
            <Wind className="w-3.5 h-3.5 text-indigo-500" />
            <span>Vent &amp; rafales</span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono">
            {selectedBeach.windSpeedKnots} <span className="text-sm font-normal">nds</span>
          </div>
          <div className={`text-[11px] ${mutedCls}`}>
            Rafales {activeSnapshot.currentGustKnots} nds · {selectedBeach.windDirectionCompass}
          </div>
        </div>

        <div className={`rounded-xl border p-4 space-y-1 col-span-2 lg:col-span-1 ${cardCls}`}>
          <div className={`text-xs font-medium flex items-center gap-1.5 ${mutedCls}`}>
            <Anchor className="w-3.5 h-3.5 text-sky-500" />
            <span>Marée &amp; sécurité</span>
          </div>
          <div className={`text-xl sm:text-2xl font-bold ${flagStyle.text}`}>
            Drapeau {flagStyle.short}
          </div>
          <div className={`text-[11px] tabular-nums ${mutedCls}`}>
            {liveTides.isMicroTide
              ? 'Micro-marée (< 25 cm)'
              : nextTideEvent
                ? `Coeff. ${liveTides.tideCoefficient} · ${nextTideEvent.kind} à ${nextTideEvent.time}`
                : `Coeff. ${liveTides.tideCoefficient} · ${liveTides.tideStatus}`}
          </div>
        </div>
      </section>

      {/* Flag description + brief express plage */}
      <div className="space-y-2.5">
        <div className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${flagStyle.box}`}>
          <div className="flex items-center gap-2 font-medium">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{flagStyle.label}</span>
          </div>
          <span className="opacity-90">{selectedBeach.swimFlagReason}</span>
        </div>

        <div className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-xs ${subCls}`}>
          <span className="font-medium">
            À retenir : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>{activeSnapshot.wetsuit.label} ({activeSnapshot.wetsuit.thickness})</strong> · {activeSnapshot.surfSizeLabel} · {liveTides.windOrientation.type.split(' (')[0]}
          </span>
          <span className={`tabular-nums ${mutedCls}`}>
            Écart air-eau : {Math.abs(Number((selectedBeach.airTempC - selectedBeach.waterTempC).toFixed(1)))} °C · {selectedBeach.beachUvIndex >= 6 ? 'Protection UV 50+ conseillée' : selectedBeach.beachUvIndex >= 3 ? 'Crème solaire & lunettes' : 'UV modéré à faible'}
          </span>
        </div>
      </div>

      {/* 3. Webcam légale principale en direct (mise en avant directement pour les fans de plage) */}
      <BeachWebcamsSection
        spotName={selectedBeach.name}
        payload={webcamOverride ?? activeSnapshot.webcams}
        loading={(isSyncingLiveBeach && !snapshot) || isRefreshingWebcams}
        isLightMode={isLightMode}
        featured
        radiusKm={webcamRadiusKm}
        onRadiusChange={handleWebcamRadiusChange}
        onRefresh={() => refreshFullSnapshot(true)}
      />

      {/* 4. Diagnostics express & meilleures fenêtres 24h */}
      <section id="beach-activities" className={`rounded-xl border p-5 space-y-4 scroll-mt-20 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
              Indice de pratique &amp; créneaux favorables
            </div>
            <h3 className="text-base sm:text-lg font-bold mt-0.5">
              Conditions par activité nautique · Confort global {selectedBeach.bathingComfortScore}/10
            </h3>
          </div>
          <span className={`text-xs ${mutedCls}`}>
            {liveTides.windOrientation.type}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {nauticalDisciplines.map((d) => {
            const bestWin = activeSnapshot.bestWindows.find((w) => w.activity === d.name);
            const scoreColor =
              d.score >= 8
                ? 'text-emerald-600 dark:text-emerald-400'
                : d.score >= 6
                  ? 'text-cyan-600 dark:text-cyan-400'
                  : 'text-amber-600 dark:text-amber-400';
            return (
              <div key={d.name} className={`rounded-lg border p-3.5 space-y-1.5 ${subCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{d.name}</span>
                  <span className={`font-mono font-bold text-sm tabular-nums ${scoreColor}`}>
                    {d.score}/10
                  </span>
                </div>
                <div className="text-sm font-medium">{d.status}</div>
                <div className={`text-[11px] ${mutedCls}`}>{d.detail}</div>
                {bestWin && (
                  <div className={`pt-1.5 mt-1 border-t ${borderCls} text-[11px]`}>
                    <span className={mutedCls}>Meilleur créneau : </span>
                    <span className="font-semibold">{bestWin.windowLabel}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Marées SHOM + Paramètres océanographiques */}
      <div id="beach-tides" className="grid grid-cols-1 lg:grid-cols-12 gap-6 scroll-mt-20">
        <section className={`lg:col-span-7 rounded-xl border p-5 space-y-4 ${cardCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
                <Anchor className="w-3.5 h-3.5" />
                <span>Annuaire astronomique SHOM</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold mt-0.5">
                Marées du jour, marnage &amp; sécurité d’estran
              </h3>
            </div>
            <span className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold tabular-nums ${subCls}`}>
              {liveTides.isMicroTide ? 'Micro-marée' : `Coeff. ${liveTides.tideCoefficient} · ${liveTides.tideType}`}
            </span>
          </div>

          {selectedBeach.baineWarning && (
            <div className={`p-3.5 rounded-lg border text-xs leading-relaxed ${
              isLightMode
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-amber-950/30 border-amber-800/60 text-amber-200'
            }`}>
              <div className="font-semibold flex items-center gap-1.5 mb-1">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Vigilance baïnes &amp; courants d’arrachement</span>
              </div>
              <p>
                Configuration propice aux courants de retour vers le large sur cette façade. Privilégiez les zones surveillées entre les drapeaux ; si un courant vous emporte, ne nagez pas contre lui, flottez et longez parallèlement à la plage.
              </p>
            </div>
          )}

          {liveTides.isGrandeMaree && (
            <div className={`p-3.5 rounded-lg border text-xs leading-relaxed space-y-1.5 ${
              isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-rose-950/30 border-rose-800/60 text-rose-200'
            }`}>
              <div className="font-semibold flex items-center justify-between gap-2">
                <span>Grande Marée — Coefficient {liveTides.tideCoefficient} (vive-eau)</span>
                <span className="font-mono tabular-nums">Marnage {liveTides.rangeMeters} m</span>
              </div>
              <p>
                La mer remonte à une vitesse estimée de ~{liveTides.marnageVelocityKmH} km/h. Fenêtre pêche à pied : <strong>{liveTides.fishingWindow.start} – {liveTides.fishingWindow.end}</strong>. Urgence mer : <strong>196 (CROSS)</strong>.
              </p>
            </div>
          )}

          {liveTides.isMicroTide ? (
            <div className={`p-4 rounded-lg border text-xs leading-relaxed ${subCls} ${mutedCls}`}>
              Bassin méditerranéen : <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>micro-marée inférieure à 25 cm</strong>. Les courants de marée sont négligeables ; le niveau varie surtout avec le vent et la pression atmosphérique ({activeSnapshot.currentPressureHpa ?? '—'} hPa).
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                {[
                  { label: 'Pleine mer 1', code: 'PM1', ev: liveTides.pm1, up: true },
                  { label: 'Basse mer 1', code: 'BM1', ev: liveTides.bm1, up: false },
                  { label: 'Pleine mer 2', code: 'PM2', ev: liveTides.pm2, up: true },
                  { label: 'Basse mer 2', code: 'BM2', ev: liveTides.bm2, up: false },
                ].map((item) => (
                  <div key={item.code} className={`p-3 rounded-lg border text-center space-y-1 ${subCls}`}>
                    <div className={`text-[11px] font-medium flex items-center justify-center gap-1 ${mutedCls}`}>
                      {item.up ? (
                        <ArrowUpRight className="w-3.5 h-3.5 text-cyan-500" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5 text-indigo-500" />
                      )}
                      <span>{item.code}</span>
                    </div>
                    <div className={`text-xl font-bold font-mono ${item.up ? 'text-cyan-600 dark:text-cyan-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
                      {item.ev.time}
                    </div>
                    <div className="text-xs font-mono font-semibold">{item.ev.heightM} m</div>
                    <div className={`text-[10px] ${mutedCls}`}>{item.label}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className={`p-3 rounded-lg border ${subCls}`}>
                  <div className={mutedCls}>Phase actuelle</div>
                  <div className="font-semibold mt-0.5">{liveTides.tideStatus}</div>
                  <div className={`text-[11px] tabular-nums mt-0.5 ${mutedCls}`}>Marnage : {liveTides.rangeMeters} m</div>
                </div>
                <div className={`p-3 rounded-lg border ${subCls}`}>
                  <div className={mutedCls}>Orientation du vent</div>
                  <div className="font-semibold mt-0.5 truncate">{liveTides.windOrientation.type.split(' (')[0]}</div>
                  <div className={`text-[11px] mt-0.5 truncate ${mutedCls}`}>{liveTides.windOrientation.surfingRating}</div>
                </div>
                <div className={`p-3 rounded-lg border ${subCls}`}>
                  <div className={mutedCls}>Pêche à pied</div>
                  <div className="font-semibold font-mono tabular-nums mt-0.5">
                    {liveTides.fishingWindow.start} – {liveTides.fishingWindow.end}
                  </div>
                  <div className={`text-[11px] mt-0.5 ${mutedCls}`}>Basse mer : {liveTides.fishingWindow.bestTime}</div>
                </div>
              </div>

              <p className={`text-[11px] leading-relaxed ${mutedCls}`}>
                Règle des douzièmes : durant les 3e et 4e heures de flot ou de jusant, le niveau varie le plus rapidement (3/12 du marnage par heure). Surveillez le retour de la mer sur les bancs isolés.
              </p>
            </>
          )}

          <div className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${borderCls} ${mutedCls}`}>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <span>ARS : <strong className={isLightMode ? 'text-slate-800' : 'text-slate-200'}>{selectedBeach.waterQuality}</strong></span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-cyan-500" />
              <span>{selectedBeach.windThermalBreeze}</span>
            </span>
          </div>
        </section>

        <section className={`lg:col-span-5 rounded-xl border p-5 space-y-3 ${cardCls}`}>
          <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-800">
            <h3 className="text-base font-bold">Paramètres océanographiques</h3>
            <span className={`text-xs font-mono font-semibold tabular-nums ${mutedCls}`}>
              {activeSnapshot.wavePowerLabel}
            </span>
          </div>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs tabular-nums">
            {[
              {
                icon: <Thermometer className="w-4 h-4 text-cyan-500" />,
                label: 'Température de l’eau (SST)',
                sub: 'Satellite Copernicus & modèle marin',
                value: `${selectedBeach.waterTempC} °C`,
              },
              {
                icon: <Waves className="w-4 h-4 text-blue-500" />,
                label: 'Houle primaire / Mer du vent',
                sub: `Direction ${selectedBeach.waveDirectionDeg ?? 270}° · Période ${selectedBeach.wavePeriodSec} s`,
                value: `${selectedBeach.swellHeightM ?? selectedBeach.waveHeightM} m / ${selectedBeach.windWaveHeightM ?? 0.3} m`,
              },
              {
                icon: <Layers className="w-4 h-4 text-slate-400" />,
                label: 'État de la mer (Douglas)',
                sub: activeSnapshot.surfSizeLabel,
                value: selectedBeach.seaStateDouglas,
              },
              {
                icon: <Compass className="w-4 h-4 text-indigo-500" />,
                label: 'Courant de surface',
                sub: 'Dérive littorale estimée',
                value: `${selectedBeach.oceanCurrentKnots ?? 1.1} nds`,
              },
              {
                icon: <Wind className="w-4 h-4 text-sky-500" />,
                label: 'Vent moyen / Rafales',
                sub: `Secteur ${selectedBeach.windDirectionCompass}`,
                value: `${selectedBeach.windSpeedKnots} / ${activeSnapshot.currentGustKnots} nds`,
              },
              {
                icon: <Sun className="w-4 h-4 text-amber-500" />,
                label: 'Indice UV plage',
                sub: 'Inclut réverbération sable & eau (+15 %)',
                value: `UV ${selectedBeach.beachUvIndex}`,
              },
              {
                icon: <Droplets className="w-4 h-4 text-cyan-500" />,
                label: 'Humidité & Nébulosité',
                sub: `Précipitations : ${activeSnapshot.currentPrecipMm} mm`,
                value: `${activeSnapshot.currentHumidityPct ?? '—'} % · ${activeSnapshot.currentCloudCoverPct ?? '—'} %`,
              },
              {
                icon: <Eye className="w-4 h-4 text-slate-400" />,
                label: 'Visibilité & Pression',
                sub: 'Conditions horizon & baromètre marin',
                value: `${activeSnapshot.currentVisibilityKm ?? '—'} km · ${activeSnapshot.currentPressureHpa ?? '—'} hPa`,
              },
            ].map((row) => (
              <div key={row.label} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {row.icon}
                  <div className="min-w-0">
                    <div className="font-medium truncate">{row.label}</div>
                    <div className={`text-[11px] truncate ${mutedCls}`}>{row.sub}</div>
                  </div>
                </div>
                <div className="font-mono font-semibold text-right shrink-0">{row.value}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 6. Coupe bathymétrique & diagnostics littoraux */}
      <div id="beach-cross-section" className="scroll-mt-20">
        <BeachCoastalCrossSection snapshot={activeSnapshot} isLightMode={isLightMode} />
      </div>

      {/* 7. Timeline horaire 24h / 48h */}
      <div id="beach-timeline" className="scroll-mt-20">
        <BeachMarineTimeline48h snapshot={activeSnapshot} isLightMode={isLightMode} />
      </div>

      {/* 8. Prévisions marines 7 jours */}
      <section id="beach-7days" className={`rounded-xl border p-5 space-y-4 scroll-mt-20 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Tendance côtière &amp; maritime à 7 jours</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold mt-0.5">
              Prévisions quotidiennes · {selectedBeach.name.split(',')[0]}
            </h3>
          </div>
          <span className={`text-xs ${mutedCls}`}>Fuseau : {activeSnapshot.timezone}</span>
        </div>

        {activeSnapshot.daily7d.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse tabular-nums">
              <thead>
                <tr className={`border-b ${borderCls} ${mutedCls} text-[11px]`}>
                  <th className="py-2 pr-3 font-medium">Jour</th>
                  <th className="py-2 px-2 font-medium text-right">Vagues max</th>
                  <th className="py-2 px-2 font-medium text-right">Houle / Période</th>
                  <th className="py-2 px-2 font-medium text-right">Énergie</th>
                  <th className="py-2 px-2 font-medium text-right">Air min / max</th>
                  <th className="py-2 px-2 font-medium text-right">Vent / Raf.</th>
                  <th className="py-2 px-2 font-medium text-right">UV</th>
                  <th className="py-2 px-2 font-medium text-right">Pluie</th>
                  <th className="py-2 pl-2 font-medium text-right">Confort</th>
                </tr>
              </thead>
              <tbody className="font-mono divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {activeSnapshot.daily7d.map((day, i) => (
                  <tr key={day.date} className={i === 0 ? (isLightMode ? 'bg-cyan-50/50' : 'bg-cyan-950/20') : ''}>
                    <td className="py-2.5 pr-3 font-sans font-semibold whitespace-nowrap">
                      {day.dayLabel}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-cyan-600 dark:text-cyan-400">
                      {day.waveHeightMaxM.toFixed(1)} m <span className={`font-sans font-normal ${mutedCls}`}>{day.waveDirectionCompass}</span>
                    </td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap">
                      {day.swellHeightMaxM.toFixed(1)} m · {day.wavePeriodMaxSec} s
                    </td>
                    <td className="py-2.5 px-2 text-right">{day.waveEnergyMaxKwM.toFixed(1)} kW/m</td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap">
                      <span className={mutedCls}>{day.airTempMinC}°</span> / <span className="text-amber-600 dark:text-amber-400 font-semibold">{day.airTempMaxC}°</span>
                    </td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap">
                      {day.windMaxKnots} / {day.windGustMaxKnots} nds
                    </td>
                    <td className="py-2.5 px-2 text-right">{day.uvMax}</td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap">
                      {day.precipProbMaxPct}%{day.precipSumMm > 0 ? ` (${day.precipSumMm} mm)` : ''}
                    </td>
                    <td className={`py-2.5 pl-2 text-right font-semibold ${
                      day.comfortScore >= 7.5
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : day.comfortScore >= 5.5
                          ? 'text-cyan-600 dark:text-cyan-400'
                          : 'text-amber-600 dark:text-amber-400'
                    }`}>
                      {day.comfortScore}/10
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={`rounded-lg border p-6 text-center text-sm ${subCls} ${mutedCls}`}>
            Chargement des tendances marines à 7 jours…
          </div>
        )}
      </section>

      {/* 9. Modale Sources & méthodologie */}
      <BeachSourcesModal
        open={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
        spotName={selectedBeach.name}
        sources={activeSnapshot.sources}
        isLightMode={isLightMode}
      />
    </div>
  );
};
