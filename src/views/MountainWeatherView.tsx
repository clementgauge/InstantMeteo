import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Mountain,
  Snowflake,
  Wind,
  ThermometerSnowflake,
  Compass,
  AlertTriangle,
  ShieldAlert,
  Sun,
  Layers,
  Activity,
  Radio,
  Sliders,
  Search,
  Clock,
  CloudRainWind,
  ArrowDownUp,
  Droplets,
  CheckCircle2,
  RefreshCw,
  CableCar,
  Route,
  Eye,
  Ticket,
  Box,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { CurrentWeather, LocationPoint } from '../types/weather';
import {
  MOUNTAIN_MASSIFS,
  MountainMassif,
  AspectDirection,
  EuropeanMountainRegion,
  calculateAltitudePhysics,
  calculateMultiAspectAnalysis,
  calculateElevationStages,
  calculateContinuousSnowAndLpnAnalysis,
  fetchLiveSkiResortConditions,
  buildDynamicMountainProfileFromLocation,
  searchAndBuildWorldMountainStation,
  getSkiDomainOperations,
  hydrateCatalogResortsWithLiveStatus,
  fetchExtendedMountainForecast,
  MountainExtendedForecast
} from '../services/mountainWeatherService';
import { MountainAdaptivePhysicsCard } from '../components/MountainAdaptivePhysicsCard';

interface MountainWeatherViewProps {
  station: LocationPoint;
  weather: CurrentWeather;
  isLightMode?: boolean;
  initialRegionFilter?: 'ALL' | 'LOCAL' | EuropeanMountainRegion;
  initialMassifId?: string;
}

const REGION_TABS: Array<{ id: 'ALL' | 'LOCAL' | EuropeanMountainRegion; label: string }> = [
  { id: 'ALL', label: 'Toutes Stations (Europe & Monde)' },
  { id: 'LOCAL', label: 'Ma Localité' },
  { id: 'FRANCE_ALPES_NORD', label: 'FR — Alpes du Nord' },
  { id: 'FRANCE_ALPES_SUD', label: 'FR — Alpes du Sud' },
  { id: 'FRANCE_PYRENEES', label: 'FR — Pyrénées' },
  { id: 'FRANCE_VOSGES_JURA_MASSIF_CENTRAL', label: 'FR — Vosges / Jura / Massif Central' },
  { id: 'SUISSE', label: 'CH — Suisse' },
  { id: 'AUTRICHE_ALLEMAGNE', label: 'AT/DE — Autriche & Allemagne' },
  { id: 'ITALIE', label: 'IT — Italie (Dolomites & Aoste)' },
  { id: 'ESPAGNE_ANDORRE', label: 'AD/ES — Andorre & Espagne' },
  { id: 'SCANDINAVIE_EUROPE_EST', label: 'NO/SE — Scandinavie & Europe Est' },
  { id: 'MONDE', label: 'Monde — Amériques, Japon & NZ' }
];

export const MountainWeatherView: React.FC<MountainWeatherViewProps> = ({
  station,
  weather,
  isLightMode = false,
  initialRegionFilter,
  initialMassifId,
}) => {
  const activeStationProfile = useMemo(
    () => buildDynamicMountainProfileFromLocation(station, weather),
    [station, weather]
  );

  const [customSearchedMassifs, setCustomSearchedMassifs] = useState<MountainMassif[]>([]);
  const [liveOverrides, setLiveOverrides] = useState<Record<string, MountainMassif>>({});
  const [selectedMassifId, setSelectedMassifId] = useState<string>(initialMassifId || MOUNTAIN_MASSIFS[0].id);
  const [regionFilter, setRegionFilter] = useState<'ALL' | 'LOCAL' | EuropeanMountainRegion>(initialRegionFilter || 'ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isSyncingLive, setIsSyncingLive] = useState<boolean>(false);
  const [selectedAspect, setSelectedAspect] = useState<AspectDirection>('N');
  const [forceLpnBelow800Demo, setForceLpnBelow800Demo] = useState<boolean>(false);
  const [extendedForecast, setExtendedForecast] = useState<MountainExtendedForecast | null>(null);

  const allMassifs = useMemo(() => {
    const baseList = [activeStationProfile, ...customSearchedMassifs, ...MOUNTAIN_MASSIFS];
    return baseList.map((m) => liveOverrides[m.id] || m);
  }, [activeStationProfile, customSearchedMassifs, liveOverrides]);

  useEffect(() => {
    if (initialRegionFilter) {
      setRegionFilter(initialRegionFilter);
      const firstInRegion = MOUNTAIN_MASSIFS.find((m) => m.euroRegion === initialRegionFilter);
      if (firstInRegion) {
        setSelectedMassifId(firstInRegion.id);
      }
    }
  }, [initialRegionFilter]);

  useEffect(() => {
    if (!initialRegionFilter && ((station.altitude || 0) >= 500 || station.isMountain)) {
      setSelectedMassifId(activeStationProfile.id);
    }
  }, [station.id, station.altitude, station.isMountain, activeStationProfile.id, initialRegionFilter]);

  const selectedMassif: MountainMassif = useMemo(() => {
    return allMassifs.find((m) => m.id === selectedMassifId) || activeStationProfile || MOUNTAIN_MASSIFS[0];
  }, [allMassifs, selectedMassifId, activeStationProfile]);

  const [lastMountainRefreshedAt, setLastMountainRefreshedAt] = useState<string>(() => {
    return new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(new Date());
  });
  const [secondsSinceRefresh, setSecondsSinceRefresh] = useState<number>(0);

  // Compteur de secondes temps réel pour visualiser la réactualisation continue
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsSinceRefresh((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Synchronisation globale de l'ensemble du catalogue stations avec l'API temps réel LiftRadar / SkiRadar
  useEffect(() => {
    let isMounted = true;
    const hydrateAllCatalogResorts = () => {
      hydrateCatalogResortsWithLiveStatus(MOUNTAIN_MASSIFS).then((updates) => {
        if (!isMounted || !updates || Object.keys(updates).length === 0) return;
        setLiveOverrides((prev) => {
          const next = { ...prev };
          for (const [id, updatedMassif] of Object.entries(updates)) {
            const existing = prev[id];
            if (existing && (existing.isRealTimeVerified || existing.liveTelemetry?.slopesByDifficulty)) {
              const mergedTelemetry = existing.liveTelemetry?.slopesByDifficulty
                ? existing.liveTelemetry
                : updatedMassif.liveTelemetry;
              next[id] = {
                ...existing,
                snowDepthBottomCm: updatedMassif.liveTelemetry?.snowValleyCm !== null && updatedMassif.liveTelemetry?.snowValleyCm !== undefined
                  ? updatedMassif.snowDepthBottomCm
                  : existing.snowDepthBottomCm,
                snowDepthTopCm: updatedMassif.liveTelemetry?.snowMountainCm !== null && updatedMassif.liveTelemetry?.snowMountainCm !== undefined
                  ? updatedMassif.snowDepthTopCm
                  : existing.snowDepthTopCm,
                freshSnow24hCm: updatedMassif.liveTelemetry?.snowFreshCm !== null && updatedMassif.liveTelemetry?.snowFreshCm !== undefined
                  ? updatedMassif.freshSnow24hCm
                  : existing.freshSnow24hCm,
                beraRiskLevel: updatedMassif.liveTelemetry?.avalancheDangerLevel
                  ? updatedMassif.beraRiskLevel
                  : existing.beraRiskLevel,
                beraRiskLabel: updatedMassif.liveTelemetry?.avalancheDangerLevel
                  ? updatedMassif.beraRiskLabel
                  : existing.beraRiskLabel,
                liveTelemetry: mergedTelemetry,
                skiOperations: existing.liveTelemetry?.slopesByDifficulty
                  ? existing.skiOperations
                  : updatedMassif.skiOperations
              };
            } else {
              next[id] = updatedMassif;
            }
          }
          return next;
        });
      });
    };

    hydrateAllCatalogResorts();
    const bulkInterval = setInterval(hydrateAllCatalogResorts, 180000);
    return () => {
      isMounted = false;
      clearInterval(bulkInterval);
    };
  }, []);

  // Synchronisation automatique en continu (polling continu toutes les 45s) avec Open-Meteo & détail station
  useEffect(() => {
    let isMounted = true;
    const fetchConditions = () => {
      setIsSyncingLive(true);
      fetchLiveSkiResortConditions(selectedMassif)
        .then((updated) => {
          if (isMounted) {
            setLiveOverrides((prev) => ({ ...prev, [updated.id]: updated }));
            const timeStr = new Intl.DateTimeFormat('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
            }).format(new Date());
            setLastMountainRefreshedAt(timeStr);
            setSecondsSinceRefresh(0);
          }
        })
        .finally(() => {
          if (isMounted) setIsSyncingLive(false);
        });
    };

    // Actualisation immédiate à la sélection
    fetchConditions();

    // Réactualisation continue en arrière-plan toutes les 45 secondes sans intervention
    const interval = setInterval(fetchConditions, 45000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [selectedMassif.id]);

  const handleRefreshLiveTelemetry = () => {
    setIsSyncingLive(true);
    fetchLiveSkiResortConditions(selectedMassif)
      .then((updated) => {
        setLiveOverrides((prev) => ({ ...prev, [updated.id]: updated }));
        const timeStr = new Intl.DateTimeFormat('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }).format(new Date());
        setLastMountainRefreshedAt(timeStr);
        setSecondsSinceRefresh(0);
      })
      .finally(() => {
        setIsSyncingLive(false);
      });
  };

  const [customAltitude, setCustomAltitude] = useState<number>(2200);

  useEffect(() => {
    const defaultTarget = Math.min(
      selectedMassif.altitudePeak,
      Math.max(selectedMassif.altitudeBase, Math.round((selectedMassif.altitudeBase + selectedMassif.altitudePeak) * 0.62))
    );
    setCustomAltitude(defaultTarget);
    if (selectedMassif.criticalSlopes.length > 0) {
      setSelectedAspect(selectedMassif.criticalSlopes[0]);
    }
  }, [selectedMassif.id]);

  useEffect(() => {
    let active = true;
    fetchExtendedMountainForecast(selectedMassif).then((ext) => {
      if (active) setExtendedForecast(ext);
    });
    return () => {
      active = false;
    };
  }, [selectedMassif.id, selectedMassif.snowDepthTopCm, selectedMassif.isoZeroAltitudeM]);

  const physics = useMemo(() => {
    return calculateAltitudePhysics(weather, station.altitude || 200, customAltitude, selectedMassif);
  }, [weather, station.altitude, customAltitude, selectedMassif]);

  // Giga Analyse en continu des niveaux de neige par altitude + Limite Pluie-Neige adaptée
  const { lpnAnalysis, continuousBands } = useMemo(() => {
    return calculateContinuousSnowAndLpnAnalysis(selectedMassif, weather);
  }, [selectedMassif, weather]);

  const versantsAnalysis = useMemo(() => {
    return calculateMultiAspectAnalysis(selectedMassif, customAltitude, weather);
  }, [selectedMassif, customAltitude, weather]);

  const activeVersantDetail = useMemo(() => {
    return versantsAnalysis.find((v) => v.aspect === selectedAspect) || versantsAnalysis[0];
  }, [versantsAnalysis, selectedAspect]);

  const elevationStages = useMemo(() => {
    return calculateElevationStages(selectedMassif, weather, station.altitude || 200);
  }, [selectedMassif, weather, station.altitude]);

  const handleSearchWorldMountain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setIsSearching(true);
    try {
      const results = await searchAndBuildWorldMountainStation(searchQuery);
      if (results.length > 0) {
        setCustomSearchedMassifs((prev) => {
          const existingIds = new Set(results.map((r) => r.id));
          return [...results, ...prev.filter((p) => !existingIds.has(p.id))].slice(0, 12);
        });
        setSelectedMassifId(results[0].id);
      }
    } finally {
      setIsSearching(false);
    }
  };

  const filteredMassifs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMassifs.filter((m) => {
      const matchesRegion =
        regionFilter === 'ALL'
          ? true
          : regionFilter === 'LOCAL'
            ? Boolean(m.isLiveCustomStation)
            : m.euroRegion === regionFilter;

      if (!matchesRegion) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.range.toLowerCase().includes(q) ||
        m.country.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q)
      );
    });
  }, [allMassifs, regionFilter, searchQuery]);

  const getBeraBadgeColor = (level: number) => {
    switch (level) {
      case 1:
        return { bg: 'bg-lime-500/20 border-lime-500/40 text-lime-400', dot: 'bg-lime-400', name: '1/5 — Faible' };
      case 2:
        return { bg: 'bg-yellow-500/20 border-yellow-500/40 text-yellow-400', dot: 'bg-yellow-400', name: '2/5 — Limité' };
      case 3:
        return { bg: 'bg-amber-500/20 border-amber-500/40 text-amber-400', dot: 'bg-amber-500', name: '3/5 — Marqué' };
      case 4:
        return { bg: 'bg-red-500/20 border-red-500/40 text-red-400', dot: 'bg-red-500', name: '4/5 — Fort' };
      case 5:
        return { bg: 'bg-purple-600/25 border-purple-500/50 text-purple-300', dot: 'bg-purple-500', name: '5/5 — Très Fort' };
      default:
        return { bg: 'bg-slate-800 border-slate-700 text-slate-300', dot: 'bg-slate-400', name: 'Inconnu' };
    }
  };

  const beraStyle = getBeraBadgeColor(selectedMassif.beraRiskLevel);
  const maxSnowInBands = useMemo(
    () => Math.max(50, ...continuousBands.map((b) => Math.max(b.snowDepthUbacCm, b.snowDepthMeanCm))),
    [continuousBands]
  );

  const realLpn = Math.min(selectedMassif.rainSnowLimitM || 9999, lpnAnalysis.effectiveLpnM || 9999);
  const activeLpn = forceLpnBelow800Demo ? 680 : realLpn;
  const isLpnBelow800 = activeLpn < 800;

  const nivoseSnowDepth = useMemo(() => {
    if (selectedMassif.nivoseSnowDepthCm !== undefined && selectedMassif.nivoseSnowDepthCm >= 0) {
      return selectedMassif.nivoseSnowDepthCm;
    }
    if (selectedMassif.nivoseElevationM < (activeLpn - 50) || (selectedMassif.nivoseTempC !== undefined && selectedMassif.nivoseTempC > 2.0)) {
      return 0;
    }
    const effectiveSpan = Math.max(100, selectedMassif.altitudePeak - activeLpn);
    const elevAboveLpn = Math.max(0, selectedMassif.nivoseElevationM - activeLpn);
    const ratio = Math.max(0, Math.min(1, elevAboveLpn / effectiveSpan));
    return Math.round(selectedMassif.snowDepthBottomCm + (selectedMassif.snowDepthTopCm - selectedMassif.snowDepthBottomCm) * ratio);
  }, [selectedMassif, activeLpn]);

  const nivoseTemp = selectedMassif.nivoseTempC !== undefined
    ? selectedMassif.nivoseTempC
    : Number((lpnAnalysis.baseTempC - ((selectedMassif.nivoseElevationM - selectedMassif.altitudeBase) * (lpnAnalysis.lapseRateCPer100m / 100))).toFixed(1));

  const skiOps = useMemo(() => getSkiDomainOperations(selectedMassif), [selectedMassif]);

  const model3dIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [is3dFullscreen, setIs3dFullscreen] = useState<boolean>(false);

  const live3dPayload = useMemo(
    () => ({
      massif: selectedMassif,
      lpnAnalysis: {
        ...lpnAnalysis,
        effectiveLpnM: activeLpn
      },
      continuousBands,
      versantsAnalysis,
      elevationStages,
      skiOps,
      physics,
      customAltitude,
      selectedAspect,
      nivoseSnowDepth,
      nivoseTemp
    }),
    [
      selectedMassif,
      lpnAnalysis,
      activeLpn,
      continuousBands,
      versantsAnalysis,
      elevationStages,
      skiOps,
      physics,
      customAltitude,
      selectedAspect,
      nivoseSnowDepth,
      nivoseTemp
    ]
  );

  const live3dPayloadRef = useRef(live3dPayload);
  live3dPayloadRef.current = live3dPayload;

  const pushPayloadTo3dIframe = useCallback(() => {
    const win = model3dIframeRef.current?.contentWindow;
    if (!win || typeof window === 'undefined') return;
    win.postMessage(
      {
        type: 'IM_MOUNTAIN_3D_SYNC',
        payload: live3dPayloadRef.current
      },
      window.location.origin
    );
  }, []);

  useEffect(() => {
    pushPayloadTo3dIframe();
  }, [live3dPayload, pushPayloadTo3dIframe]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handle3dMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || !event.data) return;
      if (event.data.type === 'IM_MOUNTAIN_3D_READY') {
        pushPayloadTo3dIframe();
      } else if (
        event.data.type === 'IM_MOUNTAIN_3D_SELECT_ASPECT' &&
        typeof event.data.aspect === 'string'
      ) {
        setSelectedAspect(event.data.aspect as AspectDirection);
      } else if (
        event.data.type === 'IM_MOUNTAIN_3D_SELECT_ALTITUDE' &&
        typeof event.data.altitudeM === 'number'
      ) {
        setCustomAltitude(event.data.altitudeM);
      }
    };
    window.addEventListener('message', handle3dMessage);
    return () => window.removeEventListener('message', handle3dMessage);
  }, [pushPayloadTo3dIframe]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className={`p-5 sm:p-6 rounded-2xl border shadow-lg relative overflow-hidden ${
        isLightMode
          ? 'bg-gradient-to-br from-sky-50 via-white to-indigo-50 border-sky-200 text-slate-900'
          : 'bg-gradient-to-br from-[#0B1528] via-[#0F1E3A] to-[#16274B] border-sky-500/30 text-white'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
              <Mountain className="w-4 h-4" />
              <span>Observatoire Européen & Mondial des Stations de Ski • Nivologie Continue & Limite Pluie-Neige</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Toutes les Stations de Ski d'Europe : Niveaux de Neige Réels par Altitude & Limite Pluie-Neige
            </h2>
            <p className={`text-xs sm:text-sm max-w-3xl leading-relaxed ${isLightMode ? 'text-slate-600' : 'text-slate-300'}`}>
              Analyse nivologique en continu tous les 200 m d'altitude pour <strong>l'ensemble des stations de ski d'Europe</strong> (France, Suisse, Autriche, Italie, Espagne, Andorre, Scandinavie, Europe de l'Est) et du Monde. Limites pluie-neige (LPN) calculées selon l'emplacement topographique (effet d'isothermie en massif interne) et les températures prévues.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-sky-500/15 border border-sky-500/30 text-center">
              <div className="text-[10px] uppercase tracking-wider text-sky-300 font-bold">Isotherme 0°C</div>
              <div className="text-base sm:text-lg font-black text-white">{lpnAnalysis.isoZeroM} m</div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-center">
              <div className="text-[10px] uppercase tracking-wider text-indigo-300 font-bold">LPN Active / Isothermie</div>
              <div className="text-base sm:text-lg font-black text-white">
                {lpnAnalysis.effectiveLpnM} m <span className="text-xs text-indigo-300">({lpnAnalysis.isothermyLpnM} m)</span>
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-center">
              <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">Neige Sommet / Base</div>
              <div className="text-base sm:text-lg font-black text-white">
                {selectedMassif.snowDepthTopCm} / {selectedMassif.snowDepthBottomCm} cm
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                </span>
                <div className="text-left">
                  <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400">Flux Continu Actif</div>
                  <div className="text-[9px] text-emerald-200/80 font-medium">
                    {secondsSinceRefresh <= 1 ? "À l'instant" : `Il y a ${secondsSinceRefresh}s`}
                  </div>
                </div>
              </div>

              <button
                onClick={handleRefreshLiveTelemetry}
                disabled={isSyncingLive}
                className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-xs transition shadow flex items-center gap-2 cursor-pointer shrink-0"
                title="Forcer la réactualisation manuelle immédiate des conditions météo et niveaux de neige"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingLive ? 'animate-spin' : ''}`} />
                <div className="text-left">
                  <div className="text-[11px] leading-tight font-black">
                    {isSyncingLive ? 'Actualisation...' : 'Réactualiser'}
                  </div>
                  <div className="text-[9px] text-sky-200 font-semibold leading-tight">
                    {lastMountainRefreshedAt ? `À ${lastMountainRefreshedAt}` : 'En continu'}
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Barre de Recherche Européenne & Mondiale de Station de Ski / Sommet */}
        <div className="mt-5 pt-4 border-t border-slate-700/40 space-y-3">
          <form onSubmit={handleSearchWorldMountain} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer ou rechercher n'importe quelle station de ski d'Europe ou du monde (ex: Val Thorens, Tignes, Chamonix, Zermatt, Verbier, St. Anton, Sölden, Cortina, Baqueira, Åre...)"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/80 border border-slate-700/80 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-sky-400"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs sm:text-sm transition shrink-0 cursor-pointer"
            >
              {isSearching ? 'Calcul en cours...' : 'Rechercher Station / Sommet'}
            </button>
          </form>

          {/* Filtres par Massifs Européens */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {REGION_TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setRegionFilter(tab.id);
                  if (tab.id === 'LOCAL') setSelectedMassifId(activeStationProfile.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  regionFilter === tab.id
                    ? 'bg-sky-500 text-slate-950 shadow-sm'
                    : 'bg-slate-900/70 text-slate-300 hover:bg-slate-800 border border-slate-700/60'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ALERTE VISUELLE SI LIMITE PLUIE-NEIGE EN DESSOUS DE 800M */}
      {isLpnBelow800 ? (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-rose-950/95 via-red-900/90 to-purple-950/95 border-2 border-rose-500 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 -mr-8 -mt-8 w-48 h-48 rounded-full bg-rose-500/20 blur-3xl pointer-events-none" />
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div className="flex items-start gap-3.5">
              <span className="p-3 rounded-2xl bg-rose-500/30 text-rose-200 border border-rose-400/60 shrink-0 shadow-inner">
                <AlertTriangle className="w-7 h-7 text-rose-300" />
              </span>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-md text-xs font-black uppercase tracking-wider bg-rose-600 text-white shadow">
                    ALERTE NEIGE TRÈS BASSE ALTITUDE / PLAINE (&lt; 800 M)
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-900/90 border border-rose-400/60 text-rose-100">
                    LPN observée : <strong>{activeLpn} m</strong> {forceLpnBelow800Demo ? '(Mode Test Simulation)' : ''}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Circulation &amp; Habitats Valléens
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white">
                  Limite Pluie-Neige abaissée sous les 800 m ({activeLpn} m) sur le secteur {selectedMassif.name}
                </h3>
                <p className="text-xs sm:text-sm text-rose-100 leading-relaxed max-w-4xl">
                  Des précipitations sous forme de <strong>neige lourde, collante ou en grains</strong> tombent et tiennent au sol dès <strong>{activeLpn} m</strong> d&apos;altitude. Risque critique de chaussées glissantes, de verglas et de ralentissements sur les axes de fond de vallée et routes de plaine. <strong>Équipements hivernaux spéciaux (Loi Montagne : 4 pneus neige homologués 3PMSF ou chaînes/chaussettes à bord) impératifs.</strong>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
              {forceLpnBelow800Demo && (
                <button
                  onClick={() => setForceLpnBelow800Demo(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-900 border border-rose-400 text-xs font-bold text-white transition cursor-pointer shadow"
                >
                  Désactiver la simulation
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="p-3.5 sm:p-4 rounded-xl bg-slate-900/85 border border-slate-800 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0 shadow-sm" />
            <div>
              <span className="font-bold text-emerald-400">Contrôle Basse Altitude & Plaine :</span>{' '}
              Limite Pluie-Neige mesurée à <strong className="text-white">{activeLpn} m</strong> (Au-dessus du seuil critique des 800 m — fonds de vallée et axes de plaine dégagés sans risque d'enneigement immédiat).
            </div>
          </div>
          <button
            onClick={() => setForceLpnBelow800Demo(true)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-sky-300 hover:text-white text-[11px] font-bold transition cursor-pointer self-start sm:self-auto shrink-0 flex items-center gap-1.5"
            title="Tester l'affichage de l'alerte visuelle si la limite pluie-neige passe sous les 800m"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>Tester Alerte LPN &lt; 800 m</span>
          </button>
        </div>
      )}

      {/* Sélecteur de Stations de Ski Européennes & Mondiales */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400" />
            <span>Sélectionner un Domaine Skiable ou Massif ({filteredMassifs.length} domaines affichés)</span>
          </h3>
          <span className="text-[11px] text-sky-400 flex items-center gap-1.5">
            <Radio className={`w-3.5 h-3.5 ${isSyncingLive ? 'animate-spin text-amber-400' : 'text-emerald-400'}`} />
            <span>{isSyncingLive ? 'Synchronisation télémétrique en direct...' : 'Télémétrie réactualisée en direct (flux automatique continu 60s)'}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 max-h-[360px] overflow-y-auto pr-1">
          {filteredMassifs.map((m) => {
            const isSelected = m.id === selectedMassif.id;
            const mOps = getSkiDomainOperations(m);
            return (
              <button
                key={m.id}
                onClick={() => setSelectedMassifId(m.id)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-sky-600/20 border-sky-400 ring-1 ring-sky-400/50 shadow-md'
                    : 'bg-[#0F172A]/90 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400 truncate">
                      {m.isLiveCustomStation ? 'Localité Directe' : m.country} • {m.range}
                    </span>
                    <span className={`text-[10px] font-mono tabular-nums font-bold shrink-0 ${m.beraRiskLevel >= 4 ? 'text-rose-400' : m.beraRiskLevel === 3 ? 'text-amber-400' : 'text-emerald-400'}`} title={m.beraRiskLabel}>
                      BERA {m.beraRiskLevel}/5
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 mt-1">
                    <div className="text-xs font-black text-white line-clamp-1">
                      {m.name}
                    </div>
                    <span className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black tracking-wide ${
                      mOps.openSlopesCount > 0 || mOps.openLiftsCount > 0
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${mOps.openSlopesCount > 0 || mOps.openLiftsCount > 0 ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                      {mOps.openSlopesCount > 0 || mOps.openLiftsCount > 0 ? 'OUVERT' : 'FERMÉ'}
                    </span>
                  </div>
                </div>
                <div className="mt-2 pt-1.5 border-t border-slate-800/80 space-y-1 text-[10px] text-slate-400 font-mono tabular-nums">
                  <div className="flex items-center justify-between">
                    <span>{m.altitudeBase}–{m.altitudePeak}m</span>
                    <span className="font-bold text-sky-300">{m.snowDepthBottomCm}–{m.snowDepthTopCm} cm</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className={mOps.openSlopesCount > 0 ? 'text-emerald-300 font-semibold' : 'text-slate-500'}>
                      Pistes {mOps.openSlopesCount}/{mOps.totalSlopesCount}
                    </span>
                    <span className="text-slate-400">
                      {mOps.totalKm} km{mOps.linkedDomainKm ? ` · Relié ${mOps.linkedDomainKm}` : ''}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* MODÉLISATION 3D NIVOLOGIQUE EN DIRECT (SYNCHRONISÉE AVEC TOUTES LES DONNÉES DE LA PAGE MONTAGNE) */}
      <div
        className={
          is3dFullscreen
            ? 'fixed inset-0 z-50 w-screen h-screen bg-[#0b1222] flex flex-col'
            : 'rounded-2xl bg-[#0F172A] border border-sky-500/35 shadow-2xl overflow-hidden'
        }
      >
        <div className="px-4 sm:px-5 py-3 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300 shrink-0">
              <Box className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black text-white truncate">
                Modélisation 3D Nivologique Temps Réel — {selectedMassif.name} ({selectedMassif.altitudeBase}m – {selectedMassif.altitudePeak}m)
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Relief, anneaux LPN ({activeLpn}m) / Iso 0°C ({lpnAnalysis.isoZeroM}m), vent {selectedMassif.ridgeWindSpeedKmh} km/h, zones BERA {selectedMassif.beraRiskLevel}/5, 8 versants &amp; profils 200m synchronisés en direct
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Toutes données synchronisées
            </span>
            <button
              type="button"
              onClick={() => setIs3dFullscreen((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow"
            >
              {is3dFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Réduire</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Plein écran 3D</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className={is3dFullscreen ? 'flex-1 w-full relative' : 'w-full h-[680px] relative'}>
          <iframe
            ref={model3dIframeRef}
            src="/assets/aistudio/mod_lisation_3d_nivologique_m_t_o_france_14da1106.html"
            title={`Modélisation 3D Nivologique — ${selectedMassif.name}`}
            onLoad={pushPayloadTo3dIframe}
            style={{ width: '100%', height: '100%', border: 0, display: 'block', backgroundColor: '#0b1222' }}
            allow="fullscreen"
          />
        </div>
      </div>

      {/* BLOC OPÉRATIONNEL DU DOMAINE SKIABLE : PISTES OUVERTES, REMONTÉES, BERA DÉTAILLÉ & EXPLOITATION */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[#0F172A] border border-slate-800 shadow-xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-sky-400">
              <CableCar className="w-4 h-4 shrink-0" />
              <span>Exploitation du Domaine Skiable &amp; Sécurité Hors-Piste — {selectedMassif.name}</span>
              <span className="px-2 py-0.5 rounded border border-sky-500/30 bg-sky-950/60 text-[10px] font-mono text-sky-300">
                {skiOps.telemetrySource === 'LIVE_OFFICIAL' ? 'OFFICIEL' : 'CALCULÉ'} · {skiOps.telemetryBadgeLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span>Horaires : <strong className="text-white font-mono tabular-nums">{skiOps.openingHours}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Saison : <strong className="text-slate-200">{skiOps.seasonWindow}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Profil : <strong className="text-sky-300">{skiOps.recommendedSkierLevel}</strong></span>
              {skiOps.linkedDomainName && skiOps.linkedDomainKm && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Grand domaine relié : <strong className="text-cyan-300">{skiOps.linkedDomainName} ({skiOps.linkedDomainKm} km)</strong></span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className={`px-3 py-1.5 rounded-lg border text-xs font-bold ${skiOps.domainStatusColorClass}`}>
              {skiOps.domainStatusLabel}
            </span>
            <span className={`px-3 py-1.5 rounded-lg border text-xs font-bold font-mono tabular-nums ${beraStyle.bg}`}>
              Risque Avalanche {skiOps.avalancheDetail.beraLevel}/5 — {skiOps.avalancheDetail.beraShortLabel}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Colonne Gauche (7 cols) : Pistes ouvertes par couleur, Remontées & Paramètres station */}
          <div className="lg:col-span-7 space-y-4">
            {/* Bandeau KPI Pistes / Kilomètres / Remontées / Liaisons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] font-semibold text-slate-400">Pistes ouvertes</div>
                <div className="text-xl font-black text-white font-mono tabular-nums mt-0.5">
                  {skiOps.openSlopesCount} <span className="text-xs font-semibold text-slate-400">/ {skiOps.totalSlopesCount}</span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 rounded-full transition-all"
                    style={{ width: `${skiOps.openSlopesPct}%` }}
                  />
                </div>
                <div className="text-[11px] text-emerald-300 font-mono tabular-nums mt-1">{skiOps.openSlopesPct}% du domaine</div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] font-semibold text-slate-400">Kilomètres ouverts</div>
                <div className="text-xl font-black text-sky-300 font-mono tabular-nums mt-0.5">
                  {skiOps.openKm}
                  {skiOps.isOpenKmEstimated && skiOps.openKm > 0 && (
                    <span className="ml-1 text-[10px] font-semibold text-amber-300 align-middle">(est.)</span>
                  )}{' '}
                  <span className="text-xs font-semibold text-slate-400">/ {skiOps.totalKm} km</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-2">
                  Liaison : <strong className="text-slate-200">{skiOps.interResortLinksStatus}</strong>
                  {skiOps.linkedDomainName && skiOps.linkedDomainKm && (
                    <div className="text-[10px] text-cyan-300/90 mt-0.5">
                      Relié {skiOps.linkedDomainName} : {skiOps.linkedDomainKm} km
                    </div>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] font-semibold text-slate-400">Remontées actives</div>
                <div className="text-xl font-black text-white font-mono tabular-nums mt-0.5">
                  {skiOps.openLiftsCount} <span className="text-xs font-semibold text-slate-400">/ {skiOps.totalLiftsCount}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-2 line-clamp-2" title={skiOps.liftsStatusNote}>
                  {skiOps.liftsStatusNote}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[11px] font-semibold text-slate-400">Nordique & Snowpark</div>
                <div className="text-xl font-black text-cyan-300 font-mono tabular-nums mt-0.5">
                  {skiOps.nordicOpenKm} <span className="text-xs font-semibold text-slate-400">/ {skiOps.nordicTotalKm} km</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-2">
                  Park : <strong className="text-slate-200">{skiOps.snowparkStatus}</strong> · Luge : <strong className="text-slate-200">{skiOps.tobogganStatus}</strong>
                </div>
              </div>
            </div>

            {/* Détail des Pistes par Couleur (Vertes, Bleues, Rouges, Noires) */}
            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200">Répartition des Pistes Ouvertes par Niveau</span>
                <span className="text-slate-400 font-mono tabular-nums">{skiOps.openSlopesCount} / {skiOps.totalSlopesCount} tracés</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Vertes', open: skiOps.openGreen, total: skiOps.totalGreen, dotClass: 'bg-emerald-400', barClass: 'bg-emerald-500', textClass: 'text-emerald-300' },
                  { label: 'Bleues', open: skiOps.openBlue, total: skiOps.totalBlue, dotClass: 'bg-sky-400', barClass: 'bg-sky-500', textClass: 'text-sky-300' },
                  { label: 'Rouges', open: skiOps.openRed, total: skiOps.totalRed, dotClass: 'bg-rose-500', barClass: 'bg-rose-500', textClass: 'text-rose-300' },
                  { label: 'Noires', open: skiOps.openBlack, total: skiOps.totalBlack, dotClass: 'bg-slate-200', barClass: 'bg-slate-400', textClass: 'text-slate-200' }
                ].map((tier) => {
                  const pct = tier.total > 0 ? Math.round((tier.open / tier.total) * 100) : 0;
                  return (
                    <div key={tier.label} className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800/90 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-bold text-slate-200">
                          <span className={`w-2.5 h-2.5 rounded-full ${tier.dotClass}`} />
                          {tier.label}
                        </span>
                        <span className={`font-mono tabular-nums font-bold ${tier.textClass}`}>
                          {tier.total > 0 ? `${tier.open}/${tier.total}` : '—'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${tier.barClass}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Conditions Pratiques : Neige de culture, Damage, Visibilité & Accès Routier */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-3">
                <Snowflake className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-200">
                    Neige de culture ({skiOps.snowCannonsCoveragePct}% couvert)
                  </div>
                  <div className="text-slate-300">{skiOps.snowmakingPotentialLabel}</div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-3">
                <Ticket className="w-4 h-4 text-sky-400 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-200">Damage & Qualité des Pistes</div>
                  <div className="text-slate-300">{skiOps.groomingQuality}</div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-3">
                <Eye className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-200">Visibilité en Altitude</div>
                  <div className="text-slate-300">{skiOps.visibilityStatus}</div>
                </div>
              </div>

              <div className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                skiOps.roadAlertLevel === 'ÉQUIPEMENTS_OBLIGATOIRES'
                  ? 'bg-amber-950/30 border-amber-500/40'
                  : 'bg-slate-900/80 border-slate-800'
              }`}>
                <Route className={`w-4 h-4 mt-0.5 shrink-0 ${skiOps.roadAlertLevel === 'ÉQUIPEMENTS_OBLIGATOIRES' ? 'text-amber-400' : 'text-emerald-400'}`} />
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-200">Accès Routier & Loi Montagne</div>
                  <div className="text-slate-300">{skiOps.roadAccessStatus}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Colonne Droite (5 cols) : Panneau Détaillé Risque d'Avalanche (BERA + Rose des Orientations) */}
          <div className="lg:col-span-5 p-4 sm:p-5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Bulletin Risque Avalanche (BERA)</span>
                </div>
                <span className="px-2 py-0.5 rounded border border-amber-500/30 bg-amber-950/60 text-[10px] font-mono text-amber-300">
                  {selectedMassif.liveTelemetry?.avalancheDangerLevel ? 'OFFICIEL' : 'CALCULÉ'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="flex-1 w-full grid grid-cols-1 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Stabilité &amp; Altitude critique</div>
                    <div className="text-sm font-black text-white font-mono tabular-nums mt-0.5">
                      {skiOps.avalancheDetail.snowpackStability} (&ge; {skiOps.avalancheDetail.criticalAltitudeM} m)
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                    <div className="text-[11px] text-slate-400">Orientations à risque</div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const).map((dir) => {
                        const active = skiOps.avalancheDetail.criticalSlopes.includes(dir);
                        return (
                          <span
                            key={dir}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                              active
                                ? 'bg-amber-500/25 text-amber-200 border border-amber-500/50'
                                : 'bg-slate-900 text-slate-500 border border-slate-800'
                            }`}
                          >
                            {dir}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <div className="text-[11px] font-bold text-slate-400 mb-1">Mécanismes dominants</div>
                  <ul className="space-y-1 text-slate-200">
                    {skiOps.avalancheDetail.dominantMechanisms.map((mech, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-amber-400 font-bold">•</span>
                        <span>{mech}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] font-bold text-slate-400">Départs spontanés</div>
                    <div className="text-slate-200 mt-0.5">{skiOps.avalancheDetail.spontaneousActivity}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] font-bold text-slate-400">Déclenchement skieur</div>
                    <div className="text-slate-200 mt-0.5">{skiOps.avalancheDetail.skierTriggerRisk}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-950/90 border border-slate-800 space-y-1.5 text-xs">
              <div className="font-bold text-sky-300">Conseil Hors-Piste</div>
              <p className="text-slate-300 leading-relaxed">{skiOps.avalancheDetail.offPisteAdvice}</p>
              <div className="pt-1 border-t border-slate-800/80 text-[11px] text-amber-200 font-semibold">
                Équipement : {skiOps.avalancheDetail.safetyGearRequired}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BLOC 1 : GIGA ANALYSE EN CONTINU DES NIVEAUX RÉELS DE NEIGE EN FONCTION DE L'ALTITUDE & LIMITE PLUIE-NEIGE ADAPTÉE */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[#0F172A] border border-sky-500/30 shadow-xl space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
              <ArrowDownUp className="w-4 h-4" />
              <span>Giga Analyse Nivologique en Continu • Profil Hypsométrique Tous les 200 m & Limite Pluie-Neige (LPN)</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white mt-0.5">
              Niveaux Réels de Neige par Altitude & Diagnostic Limite Pluie-Neige — {selectedMassif.name}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Régime topographique : <strong className="text-sky-300">{lpnAnalysis.topographicRegime}</strong> • Gradient vertical : <strong className="text-white">-{lpnAnalysis.lapseRateCPer100m}°C / 100m</strong> • Humidité : <strong className="text-white">{lpnAnalysis.relativeHumidityPct}%</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/40 text-xs font-black text-sky-300">
              Temp. Base ({selectedMassif.altitudeBase}m) : {lpnAnalysis.baseTempC > 0 ? `+${lpnAnalysis.baseTempC}` : lpnAnalysis.baseTempC}°C
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/40 text-xs font-black text-indigo-300">
              Temp. Sommet ({selectedMassif.altitudePeak}m) : {lpnAnalysis.peakTempC > 0 ? `+${lpnAnalysis.peakTempC}` : lpnAnalysis.peakTempC}°C
            </span>
          </div>
        </div>

        {/* JAUGE DE CUMUL DE NEIGE EN TEMPS RÉEL (BASÉE SUR LES BALISES NIVÔSE) */}
        <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-slate-950 via-[#0B1528] to-slate-950 border border-sky-400/50 shadow-xl space-y-5">
          {/* Entête Balise Nivôse & Bouton Télémétrie */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div className="flex items-start sm:items-center gap-3">
              <span className="p-2.5 rounded-2xl bg-sky-500/20 text-sky-400 border border-sky-400/40 shrink-0">
                <Snowflake className="w-6 h-6 text-sky-300" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                    <span>Jauge de Cumul de Neige en Temps Réel • Télémesure Nivôse</span>
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${selectedMassif.snowReliability?.badgeColorClass || 'bg-sky-500/20 text-sky-300 border-sky-500/40'}`}>
                    Fiabilité Neige : {selectedMassif.snowReliability?.reliabilityPct ?? selectedMassif.confidenceScorePercent ?? 76}%
                  </span>
                </div>
                <h4 className="text-base sm:text-lg font-black text-white mt-0.5">
                  Balise de Référence : {selectedMassif.nivoseStationName} ({selectedMassif.nivoseElevationM} m)
                </h4>
                <div className="text-[11px] text-slate-400">
                  Recalage physique 60j par altitude + Comparatif multi-modèles NWP (correction sous-estimation de maille)
                </div>
              </div>
            </div>

            <button
              onClick={handleRefreshLiveTelemetry}
              disabled={isSyncingLive}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer shadow-sm self-start sm:self-auto"
              title="Actualiser immédiatement les relevés de neige et températures en direct"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingLive ? 'animate-spin' : ''}`} />
              <span>{isSyncingLive ? 'Actualisation télémétrique...' : 'Actualiser télémesures'}</span>
            </button>
          </div>

          {/* LA JAUGE VISUELLE DE CUMUL DE NEIGE */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Hauteur au Sol Fiabilisée à la Balise ({selectedMassif.nivoseElevationM} m) :
                </span>
                <div className="flex items-baseline gap-2.5 mt-1 flex-wrap">
                  <span className="text-3xl sm:text-4xl font-black text-sky-400 tracking-tight">
                    {nivoseSnowDepth} cm
                  </span>
                  {selectedMassif.snowReliability && selectedMassif.snowReliability.rangeNivoseMaxCm > 0 && (
                    <span className="text-xs font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 px-2 py-0.5 rounded-lg">
                      Fourchette Adret ↔ Ubac : {selectedMassif.snowReliability.rangeNivoseMinCm}–{selectedMassif.snowReliability.rangeNivoseMaxCm} cm
                    </span>
                  )}
                  <span className="text-xs font-bold text-slate-400">
                    • T° balise : <strong className="text-white">{nivoseTemp > 0 ? `+${nivoseTemp}` : nivoseTemp}°C</strong>
                  </span>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-500/15 border border-sky-400/40 text-sky-300">
                  {nivoseSnowDepth === 0
                    ? 'Sol déneigé / Hors saison'
                    : nivoseSnowDepth < 25
                      ? 'Saupoudrage en altitude'
                      : nivoseSnowDepth < 70
                        ? 'Enneigement praticable'
                        : nivoseSnowDepth < 150
                          ? 'Manteau neigeux régulier'
                          : 'Cumul abondant / Haute montagne'}
                </span>
              </div>
            </div>

            {/* Barre de jauge horizontale graduée avec repères d'altitude */}
            <div className="space-y-2 pt-2">
              <div className="relative w-full h-8 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden shadow-inner">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-sky-400 to-indigo-500 transition-all duration-700 ease-out relative"
                  style={{ width: `${Math.min(100, Math.max(3, (nivoseSnowDepth / 250) * 100))}%` }}
                >
                  <div className="absolute inset-0 bg-white/10 animate-pulse pointer-events-none" />
                </div>

                <div className="absolute inset-0 flex items-center justify-between px-3 text-[11px] font-black text-white pointer-events-none drop-shadow">
                  <span>0 cm</span>
                  <span className="text-sky-200">
                    Balise Nivôse ({selectedMassif.nivoseElevationM} m) : {nivoseSnowDepth} cm
                  </span>
                  <span>250+ cm</span>
                </div>
              </div>

              <div className="flex justify-between text-[10px] text-slate-400 font-mono px-1">
                <span>0 cm</span>
                <span>50 cm</span>
                <span>100 cm</span>
                <span>150 cm</span>
                <span>200 cm</span>
                <span>250+ cm</span>
              </div>
            </div>

            {/* Repères comparatifs étagés : Pied de station / Balise Nivôse / Sommet */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-800/80">
              <div className="flex items-center justify-between sm:pr-4 sm:border-r sm:border-slate-800/70">
                <div>
                  <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Pied de station</div>
                  <div className="text-xs text-slate-300 font-semibold">{selectedMassif.altitudeBase} m</div>
                </div>
                <div className="text-right">
                  <div className={`text-xl font-black ${selectedMassif.snowDepthBottomCm === 0 ? 'text-slate-400' : 'text-emerald-400'}`}>
                    {selectedMassif.snowDepthBottomCm} cm
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {selectedMassif.snowDepthBottomCm === 0 ? 'Sol déneigé' : 'Manteau au sol'} • T° {selectedMassif.baseTempC ?? lpnAnalysis.baseTempC}°C
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between sm:px-4 sm:border-r sm:border-slate-800/70">
                <div>
                  <div className="text-[10px] uppercase font-black text-sky-400 flex items-center gap-1">
                    <Radio className="w-3 h-3 text-sky-400" />
                    <span>Station Nivôse</span>
                  </div>
                  <div className="text-xs text-white font-bold">{selectedMassif.nivoseElevationM} m</div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-black text-sky-300">{nivoseSnowDepth} cm</div>
                  <div className="text-[10px] text-sky-400 font-medium">T° {nivoseTemp}°C</div>
                </div>
              </div>

              <div className="flex items-center justify-between sm:pl-4">
                <div>
                  <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Crête / Sommet</div>
                  <div className="text-xs text-slate-300 font-semibold">{selectedMassif.altitudePeak} m</div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black text-indigo-400">{selectedMassif.snowDepthTopCm} cm</div>
                  <div className="text-[10px] text-slate-400">
                    {selectedMassif.snowReliability && selectedMassif.snowReliability.rangeTopMaxCm > 0
                      ? `${selectedMassif.snowReliability.rangeTopMinCm}–${selectedMassif.snowReliability.rangeTopMaxCm} cm • `
                      : ''}
                    T° {selectedMassif.peakTempC ?? lpnAnalysis.peakTempC}°C
                  </div>
                </div>
              </div>
            </div>

            {/* Chutes fraîches 24h / 48h, LPN & Qualité */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-800/80">
              <div>
                <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Neige Fraîche 24h</div>
                <div className="text-lg font-black text-cyan-400 mt-0.5">
                  {selectedMassif.freshSnow24hCm > 0 ? `+${selectedMassif.freshSnow24hCm} cm` : '0 cm'}
                </div>
                <div className="text-[10px] text-slate-500">Dernières 24 heures</div>
              </div>

              <div>
                <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Neige Fraîche 48h</div>
                <div className="text-lg font-black text-cyan-300 mt-0.5">
                  {selectedMassif.freshSnow48hCm ? `+${selectedMassif.freshSnow48hCm} cm` : '0 cm'}
                </div>
                <div className="text-[10px] text-slate-500">Cumul sur 2 jours</div>
              </div>

              <div>
                <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Limite Pluie-Neige</div>
                <div className={`text-lg font-black mt-0.5 ${isLpnBelow800 ? 'text-rose-400' : 'text-indigo-400'}`}>
                  {activeLpn} m
                </div>
                <div className="text-[10px] text-slate-500">
                  {isLpnBelow800 ? 'Sous le seuil 800 m' : 'Iso 0°C : ' + selectedMassif.isoZeroAltitudeM + ' m'}
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Qualité de Surface</div>
                <div className="text-sm font-black text-white mt-1 truncate" title={selectedMassif.snowQuality}>
                  {selectedMassif.snowQuality}
                </div>
                <div className="text-[10px] text-slate-500">
                  Vent : {selectedMassif.ridgeWindSpeedKmh} km/h
                </div>
              </div>
            </div>

            {/* ANALYSE APPROFONDIE DE FIABILITÉ DES HAUTEURS DE NEIGE & CORRECTION SOUS-ESTIMATION NWP */}
            {selectedMassif.snowReliability && (
              <div className="pt-4 border-t border-slate-800/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-cyan-400" />
                    <span>Analyse & Fiabilité des Hauteurs de Neige (Correction Sous-Estimation Modèles)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className={`px-2.5 py-0.5 rounded-full font-bold border ${selectedMassif.snowReliability.badgeColorClass}`}>
                      {selectedMassif.snowReliability.reliabilityLabel} ({selectedMassif.snowReliability.reliabilityPct}%)
                    </span>
                    {selectedMassif.snowReliability.underestimationCorrectedCm > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full font-bold bg-indigo-500/20 border border-indigo-400/40 text-indigo-200">
                        +{selectedMassif.snowReliability.underestimationCorrectedCm} cm recalés vs brut grille NWP
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/70 border border-slate-800/90 rounded-xl p-3">
                  {selectedMassif.snowReliability.summaryExplanation}
                </p>

                {/* Comparatif Brut NWP vs Modèles vs Bilan Physique 60j */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {selectedMassif.snowReliability.modelsBreakdown.map((m) => (
                    <div key={m.modelId} className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5">
                      <div className="text-[10px] font-bold text-slate-400 truncate" title={m.modelName}>
                        {m.modelName}
                      </div>
                      <div className="text-base font-black text-white mt-0.5">
                        {m.rawSnowDepthCm !== null ? `${m.rawSnowDepthCm} cm` : 'N/D'}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate" title={m.note}>
                        {m.snowfall48hCm !== null ? `Fraîche 48h : ${m.snowfall48hCm} cm` : m.note}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Facteurs d'incertitude nivologique */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800/80 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-400">Biais Maille / Altitude :</span>
                    <strong className={selectedMassif.snowReliability.demBiasLevel === 'FORT' ? 'text-amber-300' : 'text-emerald-300'}>
                      {selectedMassif.snowReliability.demBiasLevel}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800/80 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-400">Risque Transition LPN :</span>
                    <strong className={selectedMassif.snowReliability.lpnProximityRisk === 'ÉLEVÉ' ? 'text-rose-300' : selectedMassif.snowReliability.lpnProximityRisk === 'MODÉRÉ' ? 'text-amber-300' : 'text-emerald-300'}>
                      {selectedMassif.snowReliability.lpnProximityRisk}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-slate-950/60 border border-slate-800/80 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-400">Transport Éolien Crêtes :</span>
                    <strong className={selectedMassif.snowReliability.windRedistributionRisk === 'ÉLEVÉ' ? 'text-orange-300' : selectedMassif.snowReliability.windRedistributionRisk === 'MODÉRÉ' ? 'text-amber-300' : 'text-emerald-300'}>
                      {selectedMassif.snowReliability.windRedistributionRisk}
                    </strong>
                  </div>
                </div>

                {selectedMassif.snowReliability.uncertaintyDrivers.length > 0 && (
                  <ul className="space-y-1 text-[11px] text-slate-300 pl-1">
                    {selectedMassif.snowReliability.uncertaintyDrivers.map((drv, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-cyan-400 font-bold">•</span>
                        <span>{drv}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Diagnostic d'enneigement en clair & horodatage */}
            <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <Snowflake className="w-4 h-4 text-sky-400 shrink-0" />
                <span>
                  <strong>Diagnostic Manteau Neigeux :</strong> {selectedMassif.snowCoverDiagnostic || 'Contrôle automatique du manteau neigeux et des couches de surface.'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 shrink-0">
                {selectedMassif.verifiedAt ? `Télémesure validée : ${selectedMassif.verifiedAt}` : 'Synchronisation directe en continu'}
              </div>
            </div>
          </div>
        </div>

        {/* Explication Physique & Métriques de la Limite Pluie-Neige (LPN) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                <CloudRainWind className="w-4 h-4" />
                <span>Analyse Thermodynamique de la Limite Pluie-Neige (LPN) selon l'Emplacement</span>
              </div>
              <span className="text-[11px] font-mono text-emerald-400 font-bold">
                Abaissement isothermique : -{lpnAnalysis.isothermyDropM} m sous l'Iso 0°C
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {lpnAnalysis.physicalExplanation}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-800/80 text-center">
              <div className="px-1">
                <div className="text-[10px] uppercase font-bold text-slate-400">Isotherme 0°C</div>
                <div className="text-lg font-black text-amber-400 mt-0.5">{lpnAnalysis.isoZeroM} m</div>
                <div className="text-[10px] text-slate-500">Début de fusion</div>
              </div>
              <div className="px-1">
                <div className="text-[10px] uppercase font-bold text-slate-400">Iso Tw = 0°C</div>
                <div className="text-lg font-black text-cyan-400 mt-0.5">{lpnAnalysis.wetBulbZeroM} m</div>
                <div className="text-[10px] text-slate-500">Thermomètre mouillé</div>
              </div>
              <div className="px-1">
                <div className="text-[10px] uppercase font-bold text-sky-300">LPN Active Station</div>
                <div className="text-lg font-black text-white mt-0.5">{lpnAnalysis.effectiveLpnM} m</div>
                <div className="text-[10px] text-sky-400">Tenue au sol</div>
              </div>
              <div className="px-1">
                <div className="text-[10px] uppercase font-bold text-indigo-300">LPN sous Forte Averse</div>
                <div className="text-lg font-black text-indigo-300 mt-0.5">{lpnAnalysis.isothermyLpnM} m</div>
                <div className="text-[10px] text-slate-500">Effet d'isothermie</div>
              </div>
            </div>
          </div>

          {/* Évolution 24h de la Limite Pluie-Neige et des Températures Prévues */}
          <div className="lg:col-span-5 p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              <span>Évolution 24h de la Limite Pluie-Neige & T° Prévues</span>
            </div>
            <div className="divide-y divide-slate-800/80">
              {lpnAnalysis.timeline24h.map((slot, i) => (
                <div
                  key={i}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs first:pt-1 last:pb-1"
                >
                  <div>
                    <div className="font-bold text-white">{slot.slotLabel}</div>
                    <div className="text-[11px] text-sky-300">{slot.snowLineStatus}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-black text-white">
                      LPN <span className="text-sky-400">{slot.lpnM} m</span>{' '}
                      <span className="text-[10px] text-slate-400 font-normal">(Iso {slot.isoZeroM}m)</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Base : {slot.tempAtBaseC > 0 ? `+${slot.tempAtBaseC}` : slot.tempAtBaseC}°C • 2000m : {slot.tempAt2000mC > 0 ? `+${slot.tempAt2000mC}` : slot.tempAt2000mC}°C
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Tableau / Graphe Continu des Niveaux Réels de Neige par Tranche d'Altitude */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-2">
              <Snowflake className="w-4 h-4" />
              <span>Profil Vertical Continu par Paliers de 100 m (Du Sommet {selectedMassif.altitudePeak}m à la Vallée)</span>
            </h4>
            <span className="text-[11px] text-slate-400">
              Cliquez sur un palier d'altitude pour cibler l'analyse des 8 versants sur cette cote
            </span>
          </div>

          <div className="overflow-x-auto max-h-[540px] overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-900">
                <tr className="border-b border-slate-800 bg-slate-900/90 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3">Altitude &amp; Étage</th>
                  <th className="py-2.5 px-3">T° Air / Tw / HR &amp; Évol. 100m</th>
                  <th className="py-2.5 px-3">Phase Précipitation</th>
                  <th className="py-2.5 px-3 min-w-[200px]">Niveau de Neige Réel (Moyenne / Ubac / Adret)</th>
                  <th className="py-2.5 px-3">Fraîche 24h</th>
                  <th className="py-2.5 px-3">Densité</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {continuousBands.map((band) => {
                  const barWidthPct = Math.min(100, Math.round((band.snowDepthMeanCm / maxSnowInBands) * 100));
                  const ubacWidthPct = Math.min(100, Math.round((band.snowDepthUbacCm / maxSnowInBands) * 100));
                  const isNearCustom = Math.abs(band.altitudeM - customAltitude) <= 50;
                  const isIsoZeroBand = Math.abs(band.altitudeM - lpnAnalysis.isoZeroM) <= 50;

                  return (
                    <tr
                      key={band.altitudeM}
                      onClick={() => setCustomAltitude(band.altitudeM)}
                      className={`transition cursor-pointer ${
                        isIsoZeroBand
                          ? 'bg-cyan-500/15 hover:bg-cyan-500/20'
                          : isNearCustom
                          ? 'bg-sky-500/15 hover:bg-sky-500/20'
                          : 'hover:bg-slate-900/70'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-white whitespace-nowrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-sky-300">
                            {band.altitudeM} m
                          </span>
                          <span className="font-sans text-[11px] text-slate-300 font-semibold">
                            {band.label}
                          </span>
                          {isIsoZeroBand && (
                            <span className="font-sans px-1.5 py-0.5 rounded bg-cyan-600/80 text-[10px] font-bold text-white">
                              Iso 0°C ({lpnAnalysis.isoZeroM}m)
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div>
                          <span className={`font-black ${band.airTempC <= 0 ? 'text-sky-400' : 'text-amber-300'}`}>
                            {band.airTempC > 0 ? `+${band.airTempC}` : band.airTempC}°C
                          </span>
                          <span className="text-slate-400 text-[11px] ml-1.5">
                            (Tw {band.wetBulbTempC > 0 ? `+${band.wetBulbTempC}` : band.wetBulbTempC}°C)
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {band.humidityPct !== undefined && (
                            <span className="text-cyan-300 font-semibold">HR {band.humidityPct}%</span>
                          )}
                          {band.localLapseRateCPer100m !== undefined && (
                            <span className={`ml-1.5 font-mono ${band.localLapseRateCPer100m > 0 ? 'text-amber-300' : 'text-sky-300'}`}>
                              • {band.localLapseRateCPer100m > 0 ? `+${band.localLapseRateCPer100m.toFixed(2)}` : band.localLapseRateCPer100m.toFixed(2)}°C/100m
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            band.precipPhase.includes('poudreuse')
                              ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                              : band.precipPhase.includes('Neige humide')
                                ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                                : band.precipPhase.includes('Transition')
                                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                                  : 'bg-slate-800 border-slate-700 text-slate-400'
                          }`}
                        >
                          {band.precipPhase}
                        </span>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-black text-white">{band.snowDepthMeanCm} cm moy.</span>
                            <span className="text-[10px] text-slate-400">
                              Nord (Ubac): <strong className="text-sky-300">{band.snowDepthUbacCm} cm</strong> • Sud (Adret): <strong className="text-amber-300">{band.snowDepthAdretCm} cm</strong>
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden relative">
                            <div
                              className="h-full bg-sky-500/35 rounded-full absolute left-0 top-0"
                              style={{ width: `${ubacWidthPct}%` }}
                            />
                            <div
                              className="h-full bg-gradient-to-r from-sky-400 to-indigo-400 rounded-full relative"
                              style={{ width: `${barWidthPct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                        {band.freshSnow24hCm > 0 ? (
                          <span className="text-emerald-400">+{band.freshSnow24hCm} cm</span>
                        ) : (
                          <span className="text-slate-500">0 cm</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-[11px] text-slate-300 whitespace-nowrap font-mono">
                        {band.snowDepthMeanCm > 0 ? `${band.snowDensityKgM3} kg/m³` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* SECTION MAJEURE : ANALYSE ARCHI-VÉRIFIÉE DES 8 VERSANTS (N, NE, E, SE, S, SW, W, NW) */}
      <div className="p-5 sm:p-6 rounded-2xl bg-[#0F172A] border border-slate-800 shadow-xl space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
              <Compass className="w-4 h-4" />
              <span>Modélisation Topographique & Nivologique par Orientation de Pente — Altitude d'analyse : {customAltitude} m</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white mt-0.5">
              Diagnostic Approfondi selon les 8 Versants — {selectedMassif.name}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Chaque versant réagit différemment au vent en crête ({selectedMassif.ridgeWindDirectionDeg}° à {selectedMassif.ridgeWindGustKmh} km/h) et à la course du soleil ({selectedMassif.latitude >= 0 ? 'Hémisphère Nord : Ubac au Nord, Adret au Sud' : 'Hémisphère Sud : Ubac au Sud, Adret au Nord'}).
            </p>
          </div>

          <div className={`px-4 py-2 rounded-xl border font-black text-xs sm:text-sm flex items-center gap-2 self-start lg:self-auto ${beraStyle.bg}`}>
            <span className={`w-2.5 h-2.5 rounded-full ${beraStyle.dot} animate-pulse`} />
            <span>Indice Avalanche Global : {beraStyle.name}</span>
          </div>
        </div>

        {/* Grille Interactive des 8 Versants */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {versantsAnalysis.map((v) => {
            const isSelected = v.aspect === selectedAspect;
            const vBadge = getBeraBadgeColor(v.localBeraLevel);
            return (
              <button
                key={v.aspect}
                onClick={() => setSelectedAspect(v.aspect)}
                className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-sky-500/20 border-sky-400 ring-2 ring-sky-400/40 shadow-lg'
                    : v.isCritical
                      ? 'bg-amber-500/10 border-amber-500/40 hover:bg-amber-500/20'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold">
                    <span>Versant</span>
                    <span className={`w-2 h-2 rounded-full ${vBadge.dot}`} />
                  </div>
                  <div className="text-lg font-black text-white mt-0.5">{v.aspect}</div>
                  <div className="text-[10px] text-sky-300 font-semibold truncate mt-0.5">
                    {v.thermalRegime.split(' (')[0]}
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-800/80 space-y-1 text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Neige:</span>
                    <span className="font-bold text-white">{v.estimatedSnowDepthCm} cm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Plaque:</span>
                    <span className={`font-bold ${v.windSlabRiskPercent >= 60 ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {v.windSlabRiskPercent}%
                    </span>
                  </div>
                  <div className={`mt-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                    v.isCritical ? 'bg-amber-500/25 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                  }`}>
                    {v.isCritical ? 'Vigilance' : 'Stable'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Panneau Détaillé du Versant Sélectionné */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-sky-500/30 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-lg bg-sky-500 text-slate-950 font-black text-sm">
                  Versant {activeVersantDetail.aspectLabel}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-sky-300">
                  {activeVersantDetail.thermalRegime}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-indigo-300">
                  {activeVersantDetail.windExposure}
                </span>
              </div>
              <span className="text-xs font-bold text-amber-300 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Créneau conseillé : {activeVersantDetail.optimalTimeWindow}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
              <div className="text-xs font-bold text-slate-300">
                Structure du Manteau Neigeux : <span className="text-sky-400">{activeVersantDetail.snowpackStructure}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {activeVersantDetail.tacticalAdvice}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-800/80 text-center">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">Insolation Pente 30°</div>
                <div className="text-base font-black text-amber-400 mt-0.5">{activeVersantDetail.solarIrradianceWm2} W/m²</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">Temp. Surface Neige</div>
                <div className="text-base font-black text-sky-400 mt-0.5">{activeVersantDetail.surfaceSnowTempC} °C</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">Épaisseur Versant</div>
                <div className="text-base font-black text-white mt-0.5">{activeVersantDetail.estimatedSnowDepthCm} cm</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">Pente Critique</div>
                <div className="text-base font-black text-rose-400 mt-0.5">&gt; {activeVersantDetail.criticalSlopeAngleDeg}°</div>
              </div>
            </div>
          </div>

          {/* Jauge des 3 Mécanismes d'Instabilité sur ce Versant */}
          <div className="lg:col-span-5 flex flex-col justify-between p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Mécanismes Nivologiques sur le Versant {activeVersantDetail.aspect}
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">1. Plaques à vent (Accumulation éolienne)</span>
                  <span className="font-black text-amber-400">{activeVersantDetail.windSlabRiskPercent}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 via-amber-500 to-red-500 rounded-full"
                    style={{ width: `${activeVersantDetail.windSlabRiskPercent}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">2. Neige humide / Fonte diurne (Radiatif)</span>
                  <span className="font-black text-orange-400">{activeVersantDetail.wetSnowAvalancheRiskPercent}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 via-yellow-500 to-orange-500 rounded-full"
                    style={{ width: `${activeVersantDetail.wetSnowAvalancheRiskPercent}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">3. Couches fragiles persistantes (Faces planes)</span>
                  <span className="font-black text-indigo-400">{activeVersantDetail.persistentWeakLayerRiskPercent}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-purple-500 rounded-full"
                    style={{ width: `${activeVersantDetail.persistentWeakLayerRiskPercent}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>Indice BERA spécifique versant {activeVersantDetail.aspect} :</span>
              <span className="font-black text-white">Niveau {activeVersantDetail.localBeraLevel} / 5</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Left = BERA & Étagement Hypsométrique (7 cols), Right = Simulateur d'Altitude (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: BERA + Coupe Multi-Étages */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-5 sm:p-6 rounded-2xl bg-[#0F172A] border border-slate-800 shadow-lg space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
                  {selectedMassif.country} • {selectedMassif.range} • {selectedMassif.department}
                </div>
                <h3 className="text-xl font-black text-white mt-0.5">
                  {selectedMassif.name} ({selectedMassif.altitudeBase}m – {selectedMassif.altitudePeak}m)
                </h3>
              </div>
              <div className={`px-3.5 py-1.5 rounded-full border text-xs font-black uppercase tracking-wider flex items-center gap-2 ${beraStyle.bg}`}>
                <ShieldAlert className="w-4 h-4" />
                <span>{selectedMassif.beraRiskLabel}</span>
              </div>
            </div>

            {/* BERA Official Text Summary */}
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>Synthèse Nivologique & Stabilité du Manteau Neigeux</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {selectedMassif.beraSummary}
              </p>
            </div>

            {/* Coupe Hypsométrique sur 4 Étages d'Altitude */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center justify-between">
                <span>Coupe Atmosphérique & Hypsométrique (4 Étages Clés)</span>
                <span className="text-[11px] text-slate-400">Calcul barométrique & adiabatique réel</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {elevationStages.map((st, idx) => (
                  <div
                    key={idx}
                    onClick={() => setCustomAltitude(st.altitudeM)}
                    className="p-3.5 rounded-xl bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/40 transition cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-white">{st.stageName}</span>
                      <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-xs font-bold">
                        {st.altitudeM} m
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Temp / Ressenti</span>
                        <span className="font-bold text-white">{st.tempC}°C <span className="text-indigo-300">({st.windChillC}°C)</span></span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Vent / Raf.</span>
                        <span className="font-bold text-white">{st.windSpeedKmh}/{st.windGustKmh} km/h</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">O₂ / Pression</span>
                        <span className="font-bold text-emerald-400">{st.oxygenPercentSeaLevel}% ({st.qfePressureHpa}hPa)</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 text-[10px] text-slate-400">
                      <span>Cumul neige estimé : <strong className="text-sky-300">{st.snowDepthCm} cm</strong></span>
                      <span className="text-slate-300 font-semibold">{st.precipPhase}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quality badge & Nivôse station info */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-slate-800 text-slate-400">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Qualité de surface dominante :</span>
                <span className="font-bold text-white px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700">
                  {selectedMassif.snowQuality}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-400">
                <Radio className="w-3.5 h-3.5 text-emerald-400" />
                <span>Référence : <strong className="text-slate-200">{selectedMassif.nivoseStationName}</strong> ({selectedMassif.nivoseElevationM} m)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Dynamic Atmospheric Profiler by Altitude (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-5 sm:p-6 rounded-2xl bg-[#0F172A] border border-slate-800 shadow-lg space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-sky-400 text-xs font-bold uppercase tracking-wider">
                <Sliders className="w-4 h-4" />
                <span>Simulateur d'Altitude, Tw & Hypoxie Réel</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-sky-500/20 text-sky-400 border border-sky-500/30">
                {customAltitude} m
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Déplacez le curseur d'altitude pour mettre à jour simultanément les 8 versants, la température sous abri, la température humide (Wet-Bulb Tw) et l'oxygène disponible.
            </p>

            {/* Altitude Slider */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono text-slate-400">
                <span>{Math.min(300, selectedMassif.altitudeBase)} m (Vallée)</span>
                <span className="font-bold text-sky-400">{customAltitude} m</span>
                <span>{selectedMassif.altitudePeak} m (Sommet)</span>
              </div>
              <input
                type="range"
                min={Math.min(300, selectedMassif.altitudeBase)}
                max={selectedMassif.altitudePeak}
                step="50"
                value={customAltitude}
                onChange={(e) => setCustomAltitude(Number(e.target.value))}
                className="w-full accent-sky-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>

            {/* Computed Altitude Cards */}
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <ThermometerSnowflake className="w-5 h-5 text-sky-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-300">Température sous abri & Humide (Tw)</div>
                    <div className="text-[10px] text-slate-500">Gradient -{physics.lapseRateCPer100m}°C/100m • Tw Stull</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className={`text-base font-black ${physics.tempAtAltitude <= 0 ? 'text-sky-400' : 'text-white'}`}>
                    {physics.tempAtAltitude > 0 ? `+${physics.tempAtAltitude}` : physics.tempAtAltitude} °C
                  </div>
                  <div className="text-[10px] text-cyan-400 font-bold">
                    Tw : {physics.wetBulbAtAltitude > 0 ? `+${physics.wetBulbAtAltitude}` : physics.wetBulbAtAltitude} °C
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Wind className="w-5 h-5 text-indigo-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-300">Ressenti au vent (Wind Chill)</div>
                    <div className="text-[10px] text-slate-500">Refroidissement éolien réel</div>
                  </div>
                </div>
                <div className="text-lg font-black text-indigo-300">
                  {physics.windChill} °C
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Activity className="w-5 h-5 text-blue-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-300">Vent moyen & Rafales</div>
                    <div className="text-[10px] text-slate-500">Amplification orographique</div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-base font-black text-white">{physics.windSpeedAtAltitude} km/h</span>
                  <span className="text-xs text-slate-400 ml-1.5">(raf. {physics.windGustAtAltitude})</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Sun className="w-5 h-5 text-amber-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-300">Indice UV en Altitude</div>
                    <div className="text-[10px] text-slate-500">+12%/1000m + réverbération neige</div>
                  </div>
                </div>
                <div className="text-lg font-black text-amber-300">
                  UV {physics.uvAtAltitude}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Layers className="w-5 h-5 text-emerald-400" />
                  <div>
                    <div className="text-xs font-bold text-slate-300">Pression QFE & Oxygène Disponible</div>
                    <div className="text-[10px] text-slate-500">Hypoxie barométrique réelle</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-black text-emerald-400">{physics.oxygenPercentSeaLevel}% O₂</div>
                  <div className="text-[10px] text-slate-400">{physics.qfePressure} hPa</div>
                </div>
              </div>
            </div>

            {/* Presence of Snow at this elevation */}
            <div className={`p-3 rounded-xl border flex items-center gap-3 ${
              customAltitude >= lpnAnalysis.effectiveLpnM
                ? 'bg-sky-950/30 border-sky-800/50 text-sky-300'
                : 'bg-emerald-950/20 border-emerald-800/40 text-emerald-300'
            }`}>
              <Snowflake className="w-5 h-5 shrink-0" />
              <div className="text-xs leading-relaxed">
                {customAltitude >= lpnAnalysis.effectiveLpnM ? (
                  <span>
                    À <strong>{customAltitude} m</strong>, vous êtes au-dessus de la limite pluie-neige ({lpnAnalysis.effectiveLpnM} m). Précipitations solides (neige).
                  </span>
                ) : (
                  <span>
                    À <strong>{customAltitude} m</strong>, vous êtes sous la limite pluie-neige standard ({lpnAnalysis.effectiveLpnM} m ; {lpnAnalysis.isothermyLpnM} m sous forte averse).
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modélisation Physique Haute Résolution par Massif (Lapse Rate, Inversion, Venturi & LPN Isothermie) */}
      <MountainAdaptivePhysicsCard />
    </div>
  );
};
