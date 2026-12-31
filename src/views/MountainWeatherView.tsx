import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Cloud,
  CloudRain,
  Compass,
  Database,
  ExternalLink,
  Eye,
  FileText,
  Info,
  Layers,
  Maximize2,
  Mountain,
  RefreshCw,
  Search,
  ShieldAlert,
  Snowflake,
  Star,
  Sun,
  Thermometer,
  TrendingUp,
  Wind,
  X,
} from 'lucide-react';
import { CurrentWeather, LocationPoint } from '../types/weather';
import {
  AspectDirection,
  CuratedSkiResort,
  DataNature,
  EuropeanMountainRegion,
  MountainTelemetrySnapshot,
  MountainWebcamItem,
} from '../types/mountain';
import {
  CURATED_SKI_RESORTS,
  findNearestCuratedResorts,
  searchCuratedResorts,
} from '../data/curatedSkiResorts';
import {
  buildInitialSnapshot,
  fetchMountainTelemetrySnapshot,
  formatAgeLabel,
} from '../services/mountainStore';
import { MountainTerrain3D, type FocusedTrailRequest } from '../components/MountainTerrain3D';
import { MountainFlashDiagnostics } from '../components/MountainFlashDiagnostics';
import { MountainVerticalCrossSection } from '../components/MountainVerticalCrossSection';
import { MountainSourcesModal } from '../components/MountainSourcesModal';
import { MountainAdaptivePhysicsCard } from '../components/MountainAdaptivePhysicsCard';
import { MountainLpnTimeline24h } from '../components/MountainLpnTimeline24h';
import { MountainPistesAnalysisCard } from '../components/MountainPistesAnalysisCard';
import { IsothermMultiAnalysisPanel } from '../components/IsothermMultiAnalysisPanel';
import { CollapsibleMountainSection } from '../components/CollapsibleMountainSection';
import { updateDocumentSeoForSkiResort } from '../utils/seoVerification';

interface MountainWeatherViewProps {
  station: LocationPoint;
  weather: CurrentWeather;
  isLightMode?: boolean;
  initialRegionFilter?: 'ALL' | 'LOCAL' | EuropeanMountainRegion;
  initialMassifId?: string;
}

type RegionOrFavoritesFilter = 'ALL' | 'FAVORITES' | 'LOCAL' | EuropeanMountainRegion;

const FAVORITES_STORAGE_KEY = 'instant_meteo_mountain_favorites_v1';

const REGION_TABS: Array<{ id: RegionOrFavoritesFilter; label: string }> = [
  { id: 'ALL', label: 'Tous les domaines' },
  { id: 'FAVORITES', label: 'Mes domaines' },
  { id: 'LOCAL', label: 'Proches de moi' },
  { id: 'FRANCE_ALPES_NORD', label: 'Alpes du Nord' },
  { id: 'FRANCE_ALPES_SUD', label: 'Alpes du Sud' },
  { id: 'FRANCE_PYRENEES', label: 'Pyrénées' },
  { id: 'FRANCE_VOSGES_JURA_MASSIF_CENTRAL', label: 'Vosges · Jura · MC' },
  { id: 'SUISSE', label: 'Suisse' },
  { id: 'AUTRICHE_ALLEMAGNE', label: 'Autriche · Allemagne' },
  { id: 'ITALIE', label: 'Italie · Dolomites' },
  { id: 'ESPAGNE_ANDORRE', label: 'Andorre · Pyrénées ES' },
  { id: 'SCANDINAVIE_EUROPE_EST', label: 'Nord · Est' },
  { id: 'MONDE', label: 'Monde' },
];

function loadSavedFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return ['valloire', 'chamonix'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return ['valloire', 'chamonix'];
  }
}

function safeFormatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function safeFormatDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return withTime
    ? new Date(ms).toLocaleString('fr-FR')
    : new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function windDirectionLabel(deg: number | null): string {
  if (deg === null || !Number.isFinite(deg)) return 'N/D';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  return `${dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8]} (${Math.round(deg)}°)`;
}

function formatHumanNature(nature: DataNature): string {
  switch (nature) {
    case 'MESURE':
      return 'Mesure capteur';
    case 'BULLETIN_OFFICIEL':
      return 'Bulletin officiel';
    case 'MODÈLE_NWP':
      return 'Modèle météo';
    case 'DÉRIVÉ_PHYSIQUE':
      return 'Calcul physique';
    case 'N/D':
    default:
      return 'Indisponible';
  }
}

function appendCacheBuster(url: string | null | undefined, tick: number): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed || undefined;
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('amazonaws.com') ||
    lower.includes('x-amz-signature=') ||
    lower.includes('x-amz-credential=') ||
    lower.includes('signature=')
  ) {
    return trimmed;
  }
  const sep = trimmed.includes('?') ? '&' : '?';
  return `${trimmed}${sep}_cb=${tick}`;
}

function getDangerBadgeStyle(level: number | null): string {
  switch (level) {
    case 1:
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40';
    case 2:
      return 'bg-lime-500/15 text-lime-400 border-lime-500/40';
    case 3:
      return 'bg-amber-500/15 text-amber-400 border-amber-500/40';
    case 4:
      return 'bg-orange-500/20 text-orange-400 border-orange-500/50';
    case 5:
      return 'bg-red-500/20 text-red-400 border-red-500/50';
    default:
      return 'bg-slate-800/70 text-slate-300 border-slate-700';
  }
}

const DANGER_SCALE_COLORS = [
  'bg-emerald-500',
  'bg-lime-400',
  'bg-amber-400',
  'bg-orange-500',
  'bg-red-600',
];

export const MountainWeatherView: React.FC<MountainWeatherViewProps> = ({
  station,
  isLightMode = false,
  initialRegionFilter,
  initialMassifId,
}) => {
  const nearestToUser = useMemo(
    () => findNearestCuratedResorts(station.latitude, station.longitude, 3),
    [station.latitude, station.longitude]
  );

  const [regionFilter, setRegionFilter] = useState<RegionOrFavoritesFilter>(
    initialRegionFilter || 'ALL'
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadSavedFavorites());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedResortId, setSelectedResortId] = useState<string>(() => {
    if (initialMassifId && CURATED_SKI_RESORTS.some((r) => r.id === initialMassifId)) {
      return initialMassifId;
    }
    if (initialRegionFilter && initialRegionFilter !== 'ALL' && initialRegionFilter !== 'LOCAL') {
      const first = CURATED_SKI_RESORTS.find((r) => r.euroRegion === initialRegionFilter);
      if (first) return first.id;
    }
    return CURATED_SKI_RESORTS[0].id;
  });

  const [dynamicResorts, setDynamicResorts] = useState<CuratedSkiResort[]>([]);
  const [remoteResults, setRemoteResults] = useState<CuratedSkiResort[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState<boolean>(false);

  const allKnownResorts = useMemo(() => {
    const byId = new Map<string, CuratedSkiResort>();
    for (const r of CURATED_SKI_RESORTS) byId.set(r.id, r);
    for (const r of dynamicResorts) if (!byId.has(r.id)) byId.set(r.id, r);
    return Array.from(byId.values());
  }, [dynamicResorts]);

  const selectedResort: CuratedSkiResort = useMemo(
    () => allKnownResorts.find((r) => r.id === selectedResortId) || CURATED_SKI_RESORTS[0],
    [allKnownResorts, selectedResortId]
  );

  const [snapshotsById, setSnapshotsById] = useState<Record<string, MountainTelemetrySnapshot>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [probedAltitudeM, setProbedAltitudeM] = useState<number | null>(null);
  const [selectedAspect, setSelectedAspect] = useState<AspectDirection>('N');
  const [aspectDepthBand, setAspectDepthBand] = useState<'peak' | 'mid' | 'base'>('peak');
  const [accumHorizon, setAccumHorizon] = useState<'24h' | '48h' | '7d'>('24h');
  const [sourcesOpen, setSourcesOpen] = useState<boolean>(false);
  const [selectedWebcamId, setSelectedWebcamId] = useState<string | null>(null);
  const [inlineWebcamMode, setInlineWebcamMode] = useState<'image' | 'embed'>('image');
  const [zoomedWebcam, setZoomedWebcam] = useState<MountainWebcamItem | null>(null);
  const [zoomedWebcamMode, setZoomedWebcamMode] = useState<'image' | 'embed'>('image');
  const [webcamLiveTick, setWebcamLiveTick] = useState<number>(() => Date.now());
  const [brokenWebcamIds, setBrokenWebcamIds] = useState<Record<string, boolean>>({});
  const [focusedTrailRequest, setFocusedTrailRequest] = useState<FocusedTrailRequest | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const terrainSectionRef = useRef<HTMLDivElement | null>(null);
  const requestSeqRef = useRef<number>(0);

  const COLLAPSIBLE_SECTION_IDS = [
    'bulletin',
    'flash',
    'isotherm',
    'pistes',
    'snow_parallel',
    'cross_section',
    'lpn24h',
    'aspects',
    'forecast7d',
    'adaptive_physics',
  ] as const;

  const toggleSection = (id: string) => {
    setExpandedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const anySectionExpanded = COLLAPSIBLE_SECTION_IDS.some((id) => Boolean(expandedSections[id]));

  const toggleAllSections = () => {
    if (anySectionExpanded) {
      setExpandedSections({});
    } else {
      const next: Record<string, boolean> = {};
      for (const id of COLLAPSIBLE_SECTION_IDS) next[id] = true;
      setExpandedSections(next);
    }
  };

  const toggleFavorite = (resortId: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(resortId)
        ? prev.filter((id) => id !== resortId)
        : [...prev, resortId];
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (initialRegionFilter) {
      setRegionFilter(initialRegionFilter);
      if (initialRegionFilter !== 'ALL' && initialRegionFilter !== 'LOCAL') {
        const first = CURATED_SKI_RESORTS.find((r) => r.euroRegion === initialRegionFilter);
        if (first) setSelectedResortId(first.id);
      } else if (initialRegionFilter === 'LOCAL' && nearestToUser[0]) {
        setSelectedResortId(nearestToUser[0].resort.id);
      }
    }
  }, [initialRegionFilter, nearestToUser]);

  const loadResortSnapshot = async (resort: CuratedSkiResort, force = false) => {
    const existing = snapshotsById[resort.id];
    if (!force && existing && Date.now() - Date.parse(existing.fetchedAt) < 60 * 1000) {
      setLoadError(null);
      setIsLoading(false);
      return;
    }
    const seq = ++requestSeqRef.current;
    setLoadError(null);
    setIsLoading(true);
    try {
      const snap = await fetchMountainTelemetrySnapshot(resort, force);
      if (seq !== requestSeqRef.current) return;
      setSnapshotsById((prev) => ({ ...prev, [resort.id]: snap }));
      setBrokenWebcamIds({});
      setWebcamLiveTick(Date.now());
      if (snap.isotherm0.nature === 'N/D' && snap.verticalProfile.length === 0) {
        setLoadError('Les données météo en altitude sont momentanément indisponibles pour ce domaine.');
      }
    } catch {
      if (seq !== requestSeqRef.current) return;
      setLoadError('Impossible de joindre le service météo montagne. Veuillez réessayer.');
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    setProbedAltitudeM(null);
    setSelectedWebcamId(null);
    setInlineWebcamMode('image');
    setBrokenWebcamIds({});
    loadResortSnapshot(selectedResort, false);
  }, [selectedResort.id]);

  // Actualisation automatique toutes les 90 s des ouvertures pistes/remontées, webcams & télémétrie
  useEffect(() => {
    const timer = window.setInterval(() => {
      loadResortSnapshot(selectedResort, true);
    }, 90 * 1000);
    return () => window.clearInterval(timer);
  }, [selectedResort.id]);

  // Rafraîchissement des vignettes webcams toutes les 45 s et au retour sur l'onglet
  useEffect(() => {
    const camTimer = window.setInterval(() => {
      setWebcamLiveTick(Date.now());
    }, 45 * 1000);

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      setWebcamLiveTick(Date.now());
      const existing = snapshotsById[selectedResort.id];
      const ageMs = existing ? Date.now() - Date.parse(existing.fetchedAt) : Infinity;
      if (!Number.isFinite(ageMs) || ageMs > 45 * 1000) {
        loadResortSnapshot(selectedResort, true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(camTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [selectedResort.id, snapshotsById]);

  // Recherche mondiale complémentaire (OpenSkiMap + 994 stations LiftRadar)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setRemoteResults([]);
      setIsSearchingRemote(false);
      return;
    }
    let cancelled = false;
    setIsSearchingRemote(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/mountain/resorts/search?q=${encodeURIComponent(q)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        const list: CuratedSkiResort[] = Array.isArray(data?.resorts) ? data.resorts : [];
        setRemoteResults(list);
      } catch {
        if (!cancelled) setRemoteResults([]);
      } finally {
        if (!cancelled) setIsSearchingRemote(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const snapshot: MountainTelemetrySnapshot = useMemo(
    () => snapshotsById[selectedResort.id] || buildInitialSnapshot(selectedResort),
    [snapshotsById, selectedResort]
  );

  const activeWebcam: MountainWebcamItem | null = useMemo(() => {
    const list = snapshot.webcams || [];
    if (list.length === 0) return null;
    return list.find((c) => c.id === selectedWebcamId) || list[0];
  }, [snapshot.webcams, selectedWebcamId]);

  // Mise à jour dynamique SEO (<title>, meta description, OpenGraph & SkiResort JSON-LD)
  useEffect(() => {
    updateDocumentSeoForSkiResort(selectedResort, snapshot);
  }, [
    selectedResort.id,
    snapshot.fetchedAt,
    snapshot.snowStationPeak.value,
    snapshot.physicalEstimatePeakCm.value,
    snapshot.domainOperations.slopesOpen,
    snapshot.pistesData?.summary?.pistesCount,
  ]);

  // Curated + worldwide LiftRadar/OpenSkiMap search results
  const filteredResorts = useMemo(() => {
    const base =
      regionFilter === 'FAVORITES'
        ? allKnownResorts.filter((r) => favoriteIds.includes(r.id))
        : regionFilter === 'LOCAL'
        ? nearestToUser.map((n) => n.resort)
        : regionFilter === 'ALL'
        ? CURATED_SKI_RESORTS
        : CURATED_SKI_RESORTS.filter((r) => r.euroRegion === regionFilter);

    const q = searchQuery.trim();
    if (!q) return base;

    const curatedHits = searchCuratedResorts(q);
    const mergedMap = new Map<string, CuratedSkiResort>();
    const addUnique = (r: CuratedSkiResort) => {
      if (mergedMap.has(r.id)) return;
      // Avoid near-duplicate entries already matched by LiftRadar slug
      const dup = Array.from(mergedMap.values()).some(
        (existing) =>
          (r.liftradarCountry &&
            r.liftradarId &&
            existing.liftradarCountry === r.liftradarCountry &&
            existing.liftradarId === r.liftradarId) ||
          (Math.abs(existing.latitude - r.latitude) < 0.03 &&
            Math.abs(existing.longitude - r.longitude) < 0.03)
      );
      if (!dup) mergedMap.set(r.id, r);
    };

    const hitsToAdd =
      regionFilter === 'ALL' || regionFilter === 'LOCAL' || regionFilter === 'FAVORITES'
        ? curatedHits
        : curatedHits.filter((r) => r.euroRegion === regionFilter).length > 0
        ? curatedHits.filter((r) => r.euroRegion === regionFilter)
        : curatedHits;

    for (const r of hitsToAdd) addUnique(r);
    for (const r of remoteResults) addUnique(r);
    return Array.from(mergedMap.values());
  }, [regionFilter, favoriteIds, searchQuery, nearestToUser, remoteResults, allKnownResorts]);

  // Suggestions when a user searches a town not in curated ski registry (e.g. "Valloires")
  const fallbackSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!q || filteredResorts.length > 0) return [];
    const prefix = q.slice(0, Math.min(6, q.length));
    const closeSpelling = CURATED_SKI_RESORTS.filter((r) => {
      const hay = `${r.name} ${(r.aliases || []).join(' ')}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return hay.includes(prefix);
    });
    if (closeSpelling.length > 0) return closeSpelling.slice(0, 3);
    return nearestToUser.map((n) => n.resort);
  }, [searchQuery, filteredResorts.length, nearestToUser]);

  const selectedAspectInsight = useMemo(() => {
    const list = snapshot.aspectInsights || [];
    return list.find((a) => a.dir === selectedAspect) || list[0] || null;
  }, [snapshot.aspectInsights, selectedAspect]);

  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/90';
  const pageText = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const cardCls = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-[#0b1324] border-slate-800/90';
  const subCardCls = isLightMode
    ? 'bg-slate-50 border-slate-200/90'
    : 'bg-slate-900/65 border-slate-800/80';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const latestAgeSummary = useMemo(() => {
    const modelAge = formatAgeLabel(snapshot.isotherm0.ageMinutes, 'N/D');
    const braAge = snapshot.avalancheBulletin.available
      ? formatAgeLabel(snapshot.avalancheBulletin.ageMinutes, 'Publié')
      : 'N/D';
    const opsAge = formatAgeLabel(snapshot.domainOperations.ageMinutes, 'N/D');
    return `Modèles ${modelAge} · Bulletin ${braAge} · Domaine ${opsAge}`;
  }, [snapshot]);

  const verticalDropM = Math.max(0, selectedResort.altitudePeak - selectedResort.altitudeBase);
  const isFavorite = favoriteIds.includes(selectedResort.id);

  return (
    <div className={`space-y-6 ${pageText}`}>
      {/* 1. En-tête Alpin Éditorial & Sélecteur de Domaines Curés */}
      <section
        className={`rounded-xl border ${cardCls} overflow-hidden`}
      >
        {/* Top Banner Strip */}
        <div
          className={`p-5 sm:p-6 border-b ${borderCls} ${
            isLightMode
              ? 'bg-gradient-to-br from-sky-50/90 via-white to-indigo-50/60'
              : 'bg-gradient-to-br from-[#0e1b33] via-[#0b1324] to-[#111936]'
          } space-y-4`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-sky-400">
                <Mountain className="h-4 w-4" />
                <span>{selectedResort.range}</span>
                <span className={mutedCls}>·</span>
                <span className={mutedCls}>
                  {selectedResort.department} · {selectedResort.country}
                </span>
                {selectedResort.massifBeraName && (
                  <>
                    <span className={mutedCls}>·</span>
                    <span className={mutedCls}>Massif {selectedResort.massifBeraName}</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  {selectedResort.name}
                </h2>
                <button
                  type="button"
                  onClick={() => toggleFavorite(selectedResort.id)}
                  title={isFavorite ? 'Retirer de Mes domaines' : 'Ajouter à Mes domaines'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition cursor-pointer ${
                    isFavorite
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-400'
                      : `${borderCls} ${mutedCls} hover:border-amber-400/50 hover:text-amber-400`
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${isFavorite ? 'fill-amber-400' : ''}`} />
                  <span>{isFavorite ? 'Enregistré' : 'Favori'}</span>
                </button>
              </div>

              {/* Alpine elevation & regime strip */}
              <div className={`flex flex-wrap items-center gap-4 text-xs ${mutedCls} tabular-nums`}>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <TrendingUp className="h-3.5 w-3.5 text-sky-400" />
                  <span>
                    Domaine {selectedResort.altitudeBase} m – {selectedResort.altitudePeak} m (D+ {verticalDropM} m)
                  </span>
                </span>
                <span>·</span>
                <span>{selectedResort.topographicRegime}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className={`px-3 py-1.5 rounded-lg border ${subCardCls} flex items-center gap-2 ${mutedCls}`}>
                <Clock className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                <span>{latestAgeSummary}</span>
              </div>
              <button
                type="button"
                onClick={() => setSourcesOpen(true)}
                className={`px-3 py-1.5 rounded-lg border ${borderCls} hover:border-sky-500 flex items-center gap-1.5 font-medium cursor-pointer`}
              >
                <Database className="h-3.5 w-3.5 text-sky-400" />
                <span>Sources</span>
              </button>
              <button
                type="button"
                onClick={() => loadResortSnapshot(selectedResort, true)}
                disabled={isLoading}
                className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer shadow-sm"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>{isLoading ? 'Actualisation…' : 'Actualiser'}</span>
              </button>
            </div>
          </div>

          {/* Barre de recherche + Filtres */}
          <div className="space-y-3">
            <div className="relative">
              <Search className={`h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${mutedCls}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une station de ski vérifiée (Valloire, Chamonix, Val Thorens, Zermatt, Verbier…)"
                className={`w-full rounded-lg border ${borderCls} ${
                  isLightMode ? 'bg-white text-slate-900' : 'bg-slate-900/80 text-white'
                } pl-10 pr-9 py-2.5 text-sm focus:outline-none focus:border-sky-500`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 ${mutedCls} hover:text-sky-400 cursor-pointer`}
                  aria-label="Effacer la recherche"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {searchQuery.trim() && filteredResorts.length === 0 && !isSearchingRemote && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs space-y-2">
                <div className="flex items-center gap-2 font-semibold text-amber-400">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Aucun domaine skiable vérifié ne correspond à « {searchQuery.trim()} ».
                  </span>
                </div>
                <p className={mutedCls}>
                  Les communes de plaine sont exclues du registre alpin pour éviter les fausses stations. Domaines proches ou similaires :
                </p>
                <div className="flex flex-wrap gap-2">
                  {fallbackSuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedResortId(s.id);
                        setSearchQuery('');
                      }}
                      className="px-2.5 py-1 rounded-md border border-sky-500/40 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20 font-medium cursor-pointer"
                    >
                      {s.name} ({s.department} · {s.altitudeBase}–{s.altitudePeak} m)
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {REGION_TABS.map((tab) => {
                const active = regionFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRegionFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-600 text-white'
                        : `${borderCls} ${isLightMode ? 'bg-white text-slate-700 hover:bg-slate-100' : 'bg-slate-900/50 text-slate-300 hover:border-slate-700'}`
                    }`}
                  >
                    {tab.label}
                    {tab.id === 'FAVORITES' && favoriteIds.length > 0 ? ` (${favoriteIds.length})` : ''}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sélecteur horizontal de domaines curés */}
        <div className="px-5 py-3.5 space-y-3">
          {filteredResorts.length > 0 ? (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {filteredResorts.map((r) => {
                const active = r.id === selectedResort.id;
                const nearestDist =
                  regionFilter === 'LOCAL'
                    ? nearestToUser.find((n) => n.resort.id === r.id)?.distanceKm
                    : undefined;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      if (!CURATED_SKI_RESORTS.some((c) => c.id === r.id)) {
                        setDynamicResorts((prev) => (prev.some((d) => d.id === r.id) ? prev : [...prev, r]));
                      }
                      setSelectedResortId(r.id);
                    }}
                    className={`shrink-0 rounded-lg border px-3.5 py-2 text-left transition cursor-pointer min-w-[190px] ${
                      active
                        ? 'border-sky-500 bg-sky-500/12 ring-1 ring-sky-500/30'
                        : `${borderCls} ${isLightMode ? 'bg-slate-50 hover:bg-slate-100' : 'bg-slate-900/45 hover:border-slate-700'}`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate max-w-[175px]">{r.name}</span>
                      {favoriteIds.includes(r.id) && (
                        <Star className="h-3 w-3 text-amber-400 fill-amber-400 shrink-0" />
                      )}
                    </div>
                    <div className={`text-[11px] tabular-nums ${mutedCls} mt-0.5`}>
                      {r.altitudeBase}–{r.altitudePeak} m · {r.department}
                      {nearestDist !== undefined ? ` · ${nearestDist} km` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : regionFilter === 'FAVORITES' ? (
            <p className={`text-xs ${mutedCls}`}>
              Aucun domaine enregistré pour le moment. Cliquez sur l’étoile d’une station pour la retrouver ici.
            </p>
          ) : null}

          {loadError && !isLoading && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-amber-400 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{loadError}</span>
              </span>
              <button
                type="button"
                onClick={() => loadResortSnapshot(selectedResort, true)}
                className="px-2.5 py-1 rounded border border-amber-400/50 text-amber-400 hover:bg-amber-500/20 font-semibold cursor-pointer"
              >
                Réessayer
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Bandeau des 5 grandeurs maîtresses (uniques & partagées, provenance claire) */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
        {/* Iso 0°C */}
        <div className={`rounded-xl border ${cardCls} p-4 space-y-1.5`}>
          <div className={`text-xs font-medium ${mutedCls}`}>Isotherme 0 °C</div>
          <div className="text-2xl sm:text-3xl font-bold tracking-tight">
            {snapshot.isotherm0.value !== null ? `${snapshot.isotherm0.value} m` : 'N/D'}
          </div>
          {snapshot.isothermAnalysis &&
            snapshot.isothermAnalysis.zoneSpreadMaxM - snapshot.isothermAnalysis.zoneSpreadMinM >= 80 && (
              <div className="text-[11px] font-medium text-sky-400">
                Vallées &amp; versants : {snapshot.isothermAnalysis.zoneSpreadMinM}–{snapshot.isothermAnalysis.zoneSpreadMaxM} m
              </div>
            )}
          <div className={`text-[11px] ${mutedCls}`}>
            Tw = 0 °C : {snapshot.wetBulbZero.value !== null ? `${snapshot.wetBulbZero.value} m` : 'N/D'} ·{' '}
            {formatAgeLabel(snapshot.isotherm0.ageMinutes)}
          </div>
          <div className={`text-[10px] ${mutedCls} opacity-80`}>
            {formatHumanNature(snapshot.isotherm0.nature)} · {snapshot.isotherm0.source}
          </div>
        </div>

        {/* Limite Pluie-Neige */}
        <div className={`rounded-xl border ${cardCls} p-4 space-y-1.5`}>
          <div className={`text-xs font-medium ${mutedCls}`}>Limite Pluie-Neige</div>
          <div
            className={
              snapshot.rainSnowLimit.value !== null
                ? 'text-2xl sm:text-3xl font-bold tracking-tight text-sky-400'
                : 'text-lg font-bold text-slate-400'
            }
          >
            {snapshot.rainSnowLimit.value !== null ? `${snapshot.rainSnowLimit.value} m` : 'Non disponible'}
          </div>
          <div className={`text-[11px] ${mutedCls}`}>
            {snapshot.rainSnowLimit.value !== null
              ? `Tenue au sol : ${snapshot.groundSnowLimit.value !== null ? `${snapshot.groundSnowLimit.value} m` : 'N/D'}`
              : snapshot.rainSnowLimit.note || 'Données en altitude insuffisantes'}
          </div>
          <div className={`text-[10px] ${mutedCls} opacity-80`}>
            {formatHumanNature(snapshot.rainSnowLimit.nature)} · Tw=0 &amp; isothermie
          </div>
        </div>

        {/* Températures Sommet / Bas */}
        <div className={`rounded-xl border ${cardCls} p-4 space-y-1.5`}>
          <div className={`text-xs font-medium ${mutedCls}`}>Température sommet / bas</div>
          <div className="text-2xl sm:text-3xl font-bold tracking-tight">
            {snapshot.tempPeak.value !== null
              ? `${snapshot.tempPeak.value > 0 ? '+' : ''}${snapshot.tempPeak.value}°`
              : 'N/D'}{' '}
            <span className={`text-base font-medium ${mutedCls}`}>
              / {snapshot.tempBase.value !== null ? `${snapshot.tempBase.value > 0 ? '+' : ''}${snapshot.tempBase.value}°` : 'N/D'}
            </span>
          </div>
          <div className={`text-[11px] ${mutedCls}`}>
            {snapshot.windChillPeak?.value !== null && snapshot.windChillPeak?.value !== undefined
              ? `Ressenti crête ${snapshot.windChillPeak.value}° · HR ${snapshot.humidityPeak.value ?? 'N/D'}%`
              : `HR sommet : ${snapshot.humidityPeak.value !== null ? `${snapshot.humidityPeak.value}%` : 'N/D'}`}
          </div>
          <div className={`text-[10px] ${mutedCls} opacity-80`}>
            {formatHumanNature(snapshot.tempPeak.nature)} · {snapshot.tempPeak.source}
          </div>
        </div>

        {/* Neige calibrée (Haut / Milieu / Bas) */}
        <div className={`rounded-xl border ${cardCls} p-4 space-y-1.5`}>
          <div className={`text-xs font-medium ${mutedCls}`}>Neige · Haut / Mil. / Bas</div>
          <div className="text-2xl sm:text-3xl font-bold tracking-tight text-sky-400">
            {snapshot.calibratedSnow
              ? `${snapshot.calibratedSnow.peakCm} cm`
              : snapshot.snowStationPeak.value !== null
              ? `${snapshot.snowStationPeak.value} cm`
              : 'N/D'}
          </div>
          <div className={`text-[11px] ${mutedCls} truncate`}>
            {snapshot.calibratedSnow
              ? `Mil. ${snapshot.calibratedSnow.midCm} cm · Bas ${snapshot.calibratedSnow.baseCm} cm`
              : `Bas : ${snapshot.snowStationBase.value !== null ? `${snapshot.snowStationBase.value} cm` : 'N/D'}`}
          </div>
          <div className={`text-[10px] ${mutedCls} opacity-80 truncate`}>
            {snapshot.calibratedSnow
              ? snapshot.calibratedSnow.anchorSummary
              : `${formatHumanNature(snapshot.snowStationPeak.nature)} · ${snapshot.snowStationPeak.source}`}
          </div>
        </div>

        {/* Vent Crête */}
        <div className={`rounded-xl border ${cardCls} p-4 space-y-1.5 col-span-2 lg:col-span-1`}>
          <div className={`text-xs font-medium ${mutedCls}`}>Vent sur les crêtes</div>
          <div className="text-2xl sm:text-3xl font-bold tracking-tight">
            {snapshot.windPeakSpeed.value !== null ? `${snapshot.windPeakSpeed.value} km/h` : 'N/D'}
          </div>
          <div className={`text-[11px] ${mutedCls}`}>
            Rafales {snapshot.windPeakGust.value !== null ? `${snapshot.windPeakGust.value} km/h` : 'N/D'} ·{' '}
            {windDirectionLabel(snapshot.windPeakDirectionDeg.value)}
          </div>
          <div className={`text-[10px] ${mutedCls} opacity-80`}>
            {formatHumanNature(snapshot.windPeakSpeed.nature)} · {formatAgeLabel(snapshot.windPeakSpeed.ageMinutes)}
          </div>
        </div>
      </section>

      {/* 2a. Cumuls attendus par étage altitudinal : Haut, Milieu & Bas (neige cm + pluie mm) */}
      {snapshot.expectedAccumulation && (() => {
        const acc =
          accumHorizon === '24h'
            ? snapshot.expectedAccumulation.next24h
            : accumHorizon === '48h'
            ? snapshot.expectedAccumulation.next48h
            : snapshot.expectedAccumulation.next7d;
        const maxSnowRef = Math.max(2, acc.peak.snowCm, acc.mid.snowCm, acc.base.snowCm);
        const maxRainRef = Math.max(2, acc.base.rainMm, acc.mid.rainMm, acc.peak.rainMm);
        const bands = [
          { key: 'peak', title: 'Haut de station', data: acc.peak },
          { key: 'mid', title: 'Milieu de station', data: acc.mid },
          { key: 'base', title: 'Bas de station', data: acc.base },
        ] as const;

        const phaseLabel = (phase: typeof acc.peak.dominantPhase) => {
          switch (phase) {
            case 'snow':
              return { text: '● Neige', cls: 'text-sky-400' };
            case 'mixed':
              return { text: '▲ Pluie-neige', cls: 'text-amber-400' };
            case 'rain':
              return { text: '● Pluie', cls: 'text-blue-400' };
            default:
              return { text: '○ Temps sec', cls: mutedCls };
          }
        };

        return (
          <section className={`rounded-xl border ${cardCls} overflow-hidden`}>
            <div className={`px-5 py-3.5 border-b ${borderCls} flex flex-wrap items-center justify-between gap-3`}>
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
                  <Snowflake className="h-4 w-4" />
                  <span>Cumuls attendus par altitude · Neige (cm) &amp; Pluie (mm)</span>
                </div>
                <p className={`text-xs ${mutedCls} mt-0.5`}>
                  Répartition selon la limite pluie-neige (LPN) entre sommet ({selectedResort.altitudePeak} m), mi-pente ({selectedResort.altitudeMid} m) et station ({selectedResort.altitudeBase} m)
                </p>
              </div>

              <div
                className={`inline-flex rounded-lg border ${borderCls} p-0.5 text-xs tabular-nums ${
                  isLightMode ? 'bg-slate-100' : 'bg-slate-900/80'
                }`}
                role="tablist"
                aria-label="Horizon de cumul"
              >
                {(
                  [
                    { id: '24h', label: '24 h' },
                    { id: '48h', label: '48 h' },
                    { id: '7d', label: '7 jours' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={accumHorizon === tab.id}
                    onClick={() => setAccumHorizon(tab.id)}
                    className={`px-3 py-1 rounded-md font-semibold transition cursor-pointer ${
                      accumHorizon === tab.id
                        ? 'bg-sky-600 text-white'
                        : `${mutedCls} hover:text-sky-400`
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 tabular-nums">
                {bands.map((b) => {
                  const st = phaseLabel(b.data.dominantPhase);
                  const hasSnow = b.data.snowCm >= 0.3;
                  const hasRain = b.data.rainMm >= 0.3;
                  const snowPct = Math.min(100, Math.round((b.data.snowCm / maxSnowRef) * 100));
                  const rainPct = Math.min(100, Math.round((b.data.rainMm / maxRainRef) * 100));

                  return (
                    <div key={b.key} className={`rounded-lg border ${subCardCls} p-3.5 space-y-2.5`}>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold">{b.title}</div>
                          <div className={`text-[11px] font-mono ${mutedCls}`}>{b.data.altitudeM} m</div>
                        </div>
                        <span className={`text-xs font-semibold ${st.cls}`}>{st.text}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <div>
                          <div className={`text-[11px] ${mutedCls} flex items-center gap-1`}>
                            <Snowflake className="h-3 w-3 text-sky-400" />
                            <span>Neige attendue</span>
                          </div>
                          <div className={`text-xl font-bold font-mono tracking-tight mt-0.5 ${hasSnow ? 'text-sky-400' : mutedCls}`}>
                            {hasSnow ? `+${b.data.snowCm} cm` : '0 cm'}
                          </div>
                        </div>
                        <div>
                          <div className={`text-[11px] ${mutedCls} flex items-center gap-1`}>
                            <CloudRain className="h-3 w-3 text-blue-400" />
                            <span>Pluie liquide</span>
                          </div>
                          <div className={`text-xl font-bold font-mono tracking-tight mt-0.5 ${hasRain ? 'text-blue-400' : mutedCls}`}>
                            {hasRain ? `${b.data.rainMm} mm` : '0 mm'}
                          </div>
                        </div>
                      </div>

                      {/* Dual proportional bars: snow vs liquid rain */}
                      <div className="space-y-1">
                        <div className={`h-1.5 w-full rounded-sm overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                          <div
                            className="h-full bg-sky-400 transition-all duration-300"
                            style={{ width: `${hasSnow ? Math.max(6, snowPct) : 0}%` }}
                          />
                        </div>
                        {hasRain && (
                          <div className={`h-1.5 w-full rounded-sm overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-slate-800'}`}>
                            <div
                              className="h-full bg-blue-500 transition-all duration-300"
                              style={{ width: `${Math.max(6, rainPct)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className={`text-xs ${mutedCls} flex flex-wrap items-center justify-between gap-2 pt-1`}>
                <span className="leading-relaxed">{acc.snowLineVerdict}</span>
                {snapshot.rainSnowLimit.value !== null && (
                  <span className="font-mono tabular-nums font-semibold text-sky-400 shrink-0">
                    LPN actuelle : {snapshot.rainSnowLimit.value} m
                  </span>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {/* 2b. Relief 3D Réel MapLibre + Zonages Physiques (priorité visuelle immédiate) */}
      <div ref={terrainSectionRef}>
        <MountainTerrain3D
          snapshot={snapshot}
          isLightMode={isLightMode}
          onProbeAltitude={(altM) => {
            setProbedAltitudeM(altM);
          }}
          focusedTrailRequest={focusedTrailRequest}
        />
      </div>

      {/* Barre compacte pour déplier / replier d'un clic les analyses secondaires */}
      <div className={`flex flex-wrap items-center justify-between gap-2 px-1 text-xs ${mutedCls}`}>
        <span>
          Essentiel affiché · <strong className={pageText}>{COLLAPSIBLE_SECTION_IDS.length}</strong> panneaux détaillés repliables
        </span>
        <button
          type="button"
          onClick={toggleAllSections}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition cursor-pointer ${borderCls} ${
            isLightMode ? 'bg-white text-slate-700 hover:border-sky-400' : 'bg-[#0b1324] text-slate-200 hover:border-sky-500'
          }`}
        >
          {anySectionExpanded ? (
            <>
              <ChevronsDownUp className="h-3.5 w-3.5 text-sky-400" />
              <span>Tout replier</span>
            </>
          ) : (
            <>
              <ChevronsUpDown className="h-3.5 w-3.5 text-sky-400" />
              <span>Tout déplier</span>
            </>
          )}
        </button>
      </div>

      {/* 2c. Bulletin Montagne Écrit du Jour (replié par défaut) */}
      {snapshot.snowBulletinBrief && (
        <CollapsibleMountainSection
          id="bulletin"
          title={`Bulletin Montagne Écrit du Jour · ${selectedResort.name}`}
          subtitle={snapshot.snowBulletinBrief.headline}
          icon={<FileText className="h-4 w-4" />}
          summary={
            <span>
              {snapshot.isotherm0.value !== null ? `Iso 0 °C ${snapshot.isotherm0.value} m` : 'Iso N/D'}
              {snapshot.rainSnowLimit.value !== null ? ` · LPN ${snapshot.rainSnowLimit.value} m` : ''}
            </span>
          }
          expanded={Boolean(expandedSections.bulletin)}
          onToggle={toggleSection}
          isLightMode={isLightMode}
        >
          <div
            className={`px-5 py-3.5 border-b ${borderCls} flex flex-wrap items-center justify-between gap-2 ${
              isLightMode ? 'bg-sky-50/70' : 'bg-sky-950/25'
            }`}
          >
            <h3 className="text-base sm:text-lg font-bold">
              {snapshot.snowBulletinBrief.headline}
            </h3>
            <div className={`flex flex-wrap items-center gap-3 text-xs ${mutedCls} tabular-nums`}>
              {snapshot.sunEvents?.sunriseIso && snapshot.sunEvents?.sunsetIso && (
                <span className="inline-flex items-center gap-1.5">
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span>
                    {safeFormatTime(snapshot.sunEvents.sunriseIso)} –{' '}
                    {safeFormatTime(snapshot.sunEvents.sunsetIso)}
                    {snapshot.sunEvents.sunshineHoursToday !== null ? ` (${snapshot.sunEvents.sunshineHoursToday} h soleil)` : ''}
                  </span>
                </span>
              )}
              {snapshot.cloudCoverPeak?.value !== null && snapshot.cloudCoverPeak?.value !== undefined && (
                <span className="inline-flex items-center gap-1.5">
                  <Cloud className="h-3.5 w-3.5 text-sky-400" />
                  <span>Nuages {snapshot.cloudCoverPeak.value}%</span>
                </span>
              )}
              {snapshot.visibilityPeak?.value !== null && snapshot.visibilityPeak?.value !== undefined && (
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-emerald-400" />
                  <span>
                    Visibilité{' '}
                    {snapshot.visibilityPeak.value >= 1000
                      ? `${(snapshot.visibilityPeak.value / 1000).toFixed(0)} km`
                      : `${snapshot.visibilityPeak.value} m`}
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Synthèse écrite : Ce qui est attendu + Évolution écrite de l'isotherme 0 °C */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 text-xs sm:text-sm">
              <div className={`rounded-lg border ${subCardCls} p-4 space-y-1.5`}>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-400">
                  <FileText className="h-3.5 w-3.5" />
                  <span>L’attendu météorologique du jour</span>
                </div>
                <p className="leading-relaxed">
                  {snapshot.snowBulletinBrief.expectedTodaySummary}
                </p>
              </div>

              <div className={`rounded-lg border ${subCardCls} p-4 space-y-1.5`}>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-orange-400">
                  <Thermometer className="h-3.5 w-3.5" />
                  <span>Évolution de l’isotherme 0 °C au fil de la journée</span>
                </div>
                <p className="leading-relaxed">
                  {snapshot.snowBulletinBrief.isothermEvolutionSummary}
                </p>
              </div>
            </div>

            {/* Détail écrit chronologique : Matinée -> Après-midi -> Soirée -> Nuit */}
            {snapshot.snowBulletinBrief.periods && snapshot.snowBulletinBrief.periods.length > 0 && (
              <div className="space-y-2.5">
                <div className={`text-xs font-bold uppercase tracking-wide ${mutedCls}`}>
                  Déroulé horaire détaillé de la journée (isotherme 0 °C, limite pluie-neige &amp; conditions)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
                  {snapshot.snowBulletinBrief.periods.map((p) => (
                    <div key={p.id} className={`rounded-lg border ${subCardCls} p-3.5 flex flex-col justify-between gap-2`}>
                      <div className="space-y-2">
                        <div className={`flex items-center justify-between gap-2 pb-1.5 border-b ${borderCls}`}>
                          <div>
                            <div className="font-bold text-sm">{p.label}</div>
                            <div className={`text-[11px] tabular-nums ${mutedCls}`}>{p.timeRange}</div>
                          </div>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-orange-500/15 text-orange-400 border border-orange-500/30 tabular-nums">
                            {p.iso0TrendLabel}
                          </span>
                        </div>

                        <div className="space-y-1 tabular-nums text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className={mutedCls}>Isotherme 0 °C</span>
                            <span className="font-bold text-orange-400">{p.iso0RangeM}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className={mutedCls}>Limite pluie-neige</span>
                            <span className="font-bold text-sky-400">{p.lpnRangeM}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className={mutedCls}>Températures</span>
                            <span className="font-semibold">{p.tempBasePeakLabel}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className={mutedCls}>Précipitations</span>
                            <span className="font-semibold">{p.expectedPrecipLabel}</span>
                          </div>
                          {p.snowBaseMidPeakLabel && (
                            <div className={`pt-1 border-t ${borderCls} flex items-center justify-between gap-2`}>
                              <span className={mutedCls}>Haut / Mil. / Bas</span>
                              <span className="font-medium text-right">{p.snowBaseMidPeakLabel}</span>
                            </div>
                          )}
                        </div>

                        <p className={`pt-1.5 border-t ${borderCls} text-xs leading-relaxed`}>
                          {p.weatherSummary}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className={`rounded-lg border ${subCardCls} p-3.5 space-y-1`}>
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400">
                  <Sun className="h-3.5 w-3.5" />
                  <span>Ciel &amp; Précipitations</span>
                </div>
                <p className="leading-relaxed">{snapshot.snowBulletinBrief.skyAndPrecip}</p>
              </div>
              <div className={`rounded-lg border ${subCardCls} p-3.5 space-y-1`}>
                <div className="flex items-center gap-1.5 text-xs font-bold text-orange-400">
                  <Thermometer className="h-3.5 w-3.5" />
                  <span>Températures &amp; Limite Pluie-Neige</span>
                </div>
                <p className="leading-relaxed">{snapshot.snowBulletinBrief.thermalAndLpn}</p>
              </div>
              <div className={`rounded-lg border ${subCardCls} p-3.5 space-y-1`}>
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-400">
                  <Wind className="h-3.5 w-3.5" />
                  <span>Vent en Crête &amp; État de la Neige</span>
                </div>
                <p className="leading-relaxed">{snapshot.snowBulletinBrief.windAndSurface}</p>
              </div>
              <div className={`rounded-lg border ${subCardCls} p-3.5 space-y-1`}>
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Avalanche &amp; Ouverture</span>
                </div>
                <p className="leading-relaxed">{snapshot.snowBulletinBrief.safetyAndDomain}</p>
              </div>
            </div>
          </div>

          {snapshot.essentialSummary && snapshot.essentialSummary.length > 0 && (
            <div className={`px-5 py-3 border-t ${borderCls} space-y-1.5 text-xs`}>
              <div className={`font-semibold flex items-center gap-1.5 ${mutedCls}`}>
                <Info className="h-3.5 w-3.5 text-sky-400" />
                <span>L’essentiel chiffré du jour (sources cliquables)</span>
              </div>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1">
                {snapshot.essentialSummary.map((b) => (
                  <li key={b.id} className="flex items-start justify-between gap-2">
                    <span className="leading-snug">• {b.text}</span>
                    <button
                      type="button"
                      onClick={() => setSourcesOpen(true)}
                      title={`${b.sourceLabel} · ${formatAgeLabel(b.ageMinutes)}`}
                      className={`shrink-0 text-[11px] ${mutedCls} hover:text-sky-400 cursor-pointer underline-offset-2 hover:underline`}
                    >
                      source
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CollapsibleMountainSection>
      )}

      {/* 3. Bulletin Avalanche Officiel + Ouverture Domaine & Capteurs Réels */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Bulletin Avalanche Officiel */}
        <div className={`rounded-xl border ${cardCls} p-5 space-y-3.5`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
                <ShieldAlert className="h-4 w-4" />
                <span>Bulletin officiel d’avalanche</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold mt-0.5">
                {snapshot.avalancheBulletin.regionName || selectedResort.massifBeraName || selectedResort.range}
                {snapshot.avalancheBulletin.regionId ? ` (${snapshot.avalancheBulletin.regionId})` : ''}
              </h3>
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <div
                className={`px-3 py-1.5 rounded-lg border text-sm font-bold tabular-nums ${getDangerBadgeStyle(
                  snapshot.avalancheBulletin.dangerLevel
                )}`}
              >
                {snapshot.avalancheBulletin.available && snapshot.avalancheBulletin.dangerLabel
                  ? `Risque ${snapshot.avalancheBulletin.dangerLabel}${
                      snapshot.avalancheBulletin.subdivision ? ` (${snapshot.avalancheBulletin.subdivision})` : ''
                    }`
                  : 'Non disponible'}
              </div>
              {/* Visual 1–5 EAWS Danger Scale Bar */}
              {snapshot.avalancheBulletin.available && snapshot.avalancheBulletin.dangerLevel && (
                <div className="flex items-center gap-1" aria-label="Échelle européenne 1 à 5">
                  {[1, 2, 3, 4, 5].map((lvl) => {
                    const active = lvl <= snapshot.avalancheBulletin.dangerLevel!;
                    return (
                      <span
                        key={lvl}
                        className={`h-1.5 w-6 rounded-sm transition ${
                          active ? DANGER_SCALE_COLORS[lvl - 1] : isLightMode ? 'bg-slate-200' : 'bg-slate-800'
                        }`}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {snapshot.avalancheBulletin.available ? (
            <div className="space-y-3 text-xs">
              <div className={mutedCls}>
                {snapshot.avalancheBulletin.source} · Émis{' '}
                {formatAgeLabel(snapshot.avalancheBulletin.ageMinutes)}
                {snapshot.avalancheBulletin.validUntil
                  ? ` · Valide jusqu’au ${safeFormatDate(snapshot.avalancheBulletin.validUntil, true)}`
                  : ''}
              </div>

              {snapshot.avalancheBulletin.bandRatings.length > 0 && (
                <div className="flex flex-wrap gap-2 tabular-nums">
                  {snapshot.avalancheBulletin.bandRatings.map((b, i) => (
                    <div key={i} className={`rounded-md border ${subCardCls} px-2.5 py-1`}>
                      <span className="font-bold">{b.dangerLevel}/5</span> ·{' '}
                      {b.lowerBoundM && b.upperBoundM
                        ? `${b.lowerBoundM}–${b.upperBoundM} m`
                        : b.lowerBoundM
                        ? `> ${b.lowerBoundM} m`
                        : b.upperBoundM
                        ? `< ${b.upperBoundM} m`
                        : 'Toutes altitudes'}
                    </div>
                  ))}
                </div>
              )}

              {snapshot.avalancheBulletin.problems.length > 0 && (
                <div className="space-y-1.5">
                  <div className={`text-xs font-medium ${mutedCls}`}>
                    Situations avalancheuses signalées :
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {snapshot.avalancheBulletin.problems.map((p, i) => (
                      <div key={i} className={`rounded-md border ${subCardCls} px-2.5 py-1.5`}>
                        <span className="font-semibold">{p.problemType}</span>
                        {p.aspects.length > 0 && (
                          <span className={`ml-1.5 ${mutedCls}`}>· {p.aspects.join(', ')}</span>
                        )}
                        {p.elevationLowerM && (
                          <span className={`ml-1.5 tabular-nums ${mutedCls}`}>· &gt; {p.elevationLowerM} m</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {snapshot.avalancheBulletin.comment && (
                <p className={`leading-relaxed ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                  {snapshot.avalancheBulletin.comment}
                </p>
              )}
            </div>
          ) : (
            <div className={`rounded-lg border ${subCardCls} p-3 text-xs space-y-1`}>
              <p className="font-semibold text-amber-400">
                Pas de bulletin officiel pour cette zone
              </p>
              <p className={mutedCls}>
                Aucun niveau d’avalanche n’est calculé à la place du bulletin officiel.
              </p>
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
            <a
              href={snapshot.avalancheBulletin.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sky-400 hover:underline font-semibold"
            >
              <span>Consulter le bulletin officiel complet</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          <p className={`text-[11px] ${mutedCls} border-t ${borderCls} pt-2.5`}>
            Informations indicatives, elles ne remplacent ni le bulletin officiel complet ni l’avis d’un professionnel.
          </p>
        </div>

        {/* Ouverture Domaine + Capteurs réels */}
        <div className={`rounded-xl border ${cardCls} p-5 space-y-3.5`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
                <Layers className="h-4 w-4" />
                <span>Ouverture du domaine &amp; balises locales</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold mt-0.5">
                {snapshot.domainOperations.statusLabel}
              </h3>
            </div>
            <span className={`text-xs ${mutedCls}`}>
              {formatHumanNature(snapshot.domainOperations.nature)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 tabular-nums text-xs">
            <div className={`rounded-lg border ${subCardCls} p-3`}>
              <div className={`text-[11px] ${mutedCls}`}>Pistes ouvertes</div>
              <div className="text-lg font-bold mt-0.5">
                {snapshot.domainOperations.slopesOpen !== null
                  ? `${snapshot.domainOperations.slopesOpen} / ${snapshot.domainOperations.slopesTotal ?? '—'}`
                  : 'N/D'}
              </div>
            </div>
            <div className={`rounded-lg border ${subCardCls} p-3`}>
              <div className={`text-[11px] ${mutedCls}`}>Kilométrage</div>
              <div className="text-lg font-bold mt-0.5">
                {snapshot.domainOperations.openKm !== null
                  ? `${snapshot.domainOperations.openKm} / ${snapshot.domainOperations.totalKm ?? '—'} km`
                  : 'N/D'}
              </div>
            </div>
            <div className={`rounded-lg border ${subCardCls} p-3`}>
              <div className={`text-[11px] ${mutedCls}`}>Remontées</div>
              <div className="text-lg font-bold mt-0.5">
                {snapshot.domainOperations.liftsOpen !== null
                  ? `${snapshot.domainOperations.liftsOpen} / ${snapshot.domainOperations.liftsTotal ?? '—'}`
                  : 'N/D'}
              </div>
            </div>
          </div>

          <div className={`text-xs ${mutedCls} flex flex-wrap items-center justify-between gap-2`}>
            <span>
              {snapshot.domainOperations.source}
              {snapshot.domainOperations.ageMinutes !== null
                ? ` · ${formatAgeLabel(snapshot.domainOperations.ageMinutes)}`
                : ''}
            </span>
            {(snapshot.resolvedWebcamsPageUrl || selectedResort.officialWebcamsUrl || snapshot.domainOperations.officialWebsite) && (
              <a
                href={(snapshot.resolvedWebcamsPageUrl || selectedResort.officialWebcamsUrl || snapshot.domainOperations.officialWebsite)!}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-400 hover:underline inline-flex items-center gap-1 font-medium"
              >
                <span>Site officiel du domaine</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          {snapshot.slfObservation && (
            <div className={`rounded-lg border ${subCardCls} p-3 text-xs space-y-1`}>
              <div className="flex items-center justify-between text-emerald-400 font-semibold">
                <span>
                  Balise SLF · {snapshot.slfObservation.stationName} ({snapshot.slfObservation.elevationM} m · {snapshot.slfObservation.distanceKm} km)
                </span>
                <span>{formatAgeLabel(snapshot.slfObservation.ageMinutes)}</span>
              </div>
              <div className="flex flex-wrap gap-4 tabular-nums">
                <span>Neige : <strong>{snapshot.slfObservation.snowDepthCm ?? 'N/D'} cm</strong></span>
                <span>Air : <strong>{snapshot.slfObservation.airTempC ?? 'N/D'} °C</strong></span>
                <span>Surface neige : <strong>{snapshot.slfObservation.snowSurfaceTempC ?? 'N/D'} °C</strong></span>
                <span>Vent : <strong>{snapshot.slfObservation.windSpeedKmh ?? 'N/D'} km/h</strong></span>
              </div>
            </div>
          )}

          {snapshot.dpObsObservation.available ? (
            <div className={`rounded-lg border ${subCardCls} p-3 text-xs space-y-1`}>
              <div className="flex items-center justify-between text-emerald-400 font-semibold">
                <span>Météo-France · {snapshot.dpObsObservation.stationName} ({snapshot.dpObsObservation.elevationM ?? '—'} m)</span>
                <span>{formatAgeLabel(snapshot.dpObsObservation.ageMinutes)}</span>
              </div>
              <div className="flex flex-wrap gap-4 tabular-nums">
                <span>T° : <strong>{snapshot.dpObsObservation.tempC ?? 'N/D'} °C</strong></span>
                <span>HR : <strong>{snapshot.dpObsObservation.humidityPct ?? 'N/D'}%</strong></span>
                <span>Vent : <strong>{snapshot.dpObsObservation.windSpeedKmh ?? 'N/D'} km/h</strong></span>
                <span>Pression : <strong>{snapshot.dpObsObservation.pressureHpa ?? 'N/D'} hPa</strong></span>
              </div>
            </div>
          ) : (
            <div className={`text-xs ${mutedCls}`}>
              Pas de station de mesure à proximité : on affiche le modèle.
            </div>
          )}
        </div>
      </section>

      {/* 4. Sondeur altimétrique interactif (replié par défaut) */}
      <CollapsibleMountainSection
        id="flash"
        title="Sondeur altimétrique interactif & diagnostics rapides"
        subtitle="Testez n’importe quelle altitude entre vallée et sommet"
        icon={<TrendingUp className="h-4 w-4" />}
        summary={
          <span>
            {probedAltitudeM !== null ? `Sondé ${probedAltitudeM} m` : `${selectedResort.altitudeBase}–${selectedResort.altitudePeak} m`}
            {snapshot.rainSnowLimit.value !== null ? ` · LPN ${snapshot.rainSnowLimit.value} m` : ''}
          </span>
        }
        expanded={Boolean(expandedSections.flash)}
        onToggle={toggleSection}
        isLightMode={isLightMode}
        bodyClassName="p-3 sm:p-4"
      >
        <MountainFlashDiagnostics
          snapshot={snapshot}
          isLightMode={isLightMode}
          probedAltitudeM={probedAltitudeM}
          onChangeProbeAltitude={setProbedAltitudeM}
        />
      </CollapsibleMountainSection>

      {/* 4b. Multi-analyses mondiales de l'isotherme 0 °C (replié par défaut) */}
      {snapshot.isothermAnalysis && (
        <CollapsibleMountainSection
          id="isotherm"
          title="Multi-analyses de l’isotherme 0 °C (radiosondages & NWP)"
          subtitle="Comparaison mondiale entre modèles, hypsométrie et vallées voisines"
          icon={<Thermometer className="h-4 w-4" />}
          summary={
            <span>
              {snapshot.isothermAnalysis.finalIso0M} m · Confiance {snapshot.isothermAnalysis.confidencePct}%
            </span>
          }
          expanded={Boolean(expandedSections.isotherm)}
          onToggle={toggleSection}
          isLightMode={isLightMode}
          bodyClassName="p-3 sm:p-4"
        >
          <IsothermMultiAnalysisPanel
            report={snapshot.isothermAnalysis}
            locationLabel={selectedResort.name}
            altitudeMeters={selectedResort.altitudePeak}
            isLightMode={isLightMode}
          />
        </CollapsibleMountainSection>
      )}

      {/* 5b. Pistes en direct, activités d'hiver & répertoire (replié par défaut) */}
      <CollapsibleMountainSection
        id="pistes"
        title="Détail des pistes, remontées & activités d’hiver"
        subtitle="Répertoire complet et clic direct pour centrer la carte 3D sur une piste"
        icon={<Layers className="h-4 w-4" />}
        summary={
          <span>
            {snapshot.domainOperations.slopesOpen !== null
              ? `${snapshot.domainOperations.slopesOpen}/${snapshot.domainOperations.slopesTotal ?? '—'} pistes`
              : `${snapshot.pistesData?.summary?.pistesCount ?? 0} pistes tracées`}
            {snapshot.domainOperations.liftsOpen !== null
              ? ` · ${snapshot.domainOperations.liftsOpen}/${snapshot.domainOperations.liftsTotal ?? '—'} rem.`
              : ''}
          </span>
        }
        expanded={Boolean(expandedSections.pistes)}
        onToggle={toggleSection}
        isLightMode={isLightMode}
        bodyClassName="p-3 sm:p-4"
      >
        <MountainPistesAnalysisCard
          snapshot={snapshot}
          isLightMode={isLightMode}
          onRefreshOperations={() => loadResortSnapshot(selectedResort, true)}
          isRefreshing={isLoading}
          onSelectTrail={(name, kind) => {
            setFocusedTrailRequest({ name, kind, nonce: Date.now() });
            terrainSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />
      </CollapsibleMountainSection>

      {/* 6. Analyses parallèles : Synthèse fiabilisée + 8 orientations + Comparatif 3 sources (replié par défaut) */}
      <CollapsibleMountainSection
        id="snow_parallel"
        title="Analyses parallèles de la neige & hauteurs par orientation"
        subtitle="Croisement relevés terrain/BRA, 4 modèles météo et bilan massique 60 jours"
        icon={<Snowflake className="h-4 w-4" />}
        badge={
          snapshot.snowReliability ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 tabular-nums">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {snapshot.snowReliability.reliabilityPct}%
            </span>
          ) : null
        }
        summary={
          snapshot.calibratedSnow ? (
            <span>
              Bas {snapshot.calibratedSnow.baseCm} · Mil. {snapshot.calibratedSnow.midCm} · Sommet {snapshot.calibratedSnow.peakCm} cm
            </span>
          ) : snapshot.snowReliability ? (
            <span>
              Bas {snapshot.snowReliability.correctedBottomCm} · Mil. {snapshot.snowReliability.correctedNivoseCm} · Sommet {snapshot.snowReliability.correctedTopCm} cm
            </span>
          ) : null
        }
        expanded={Boolean(expandedSections.snow_parallel)}
        onToggle={toggleSection}
        isLightMode={isLightMode}
      >

        <div className="p-4 sm:p-5 space-y-5">
          {/* Bandeau synthèse multi-analyses */}
          {snapshot.snowReliability && (
            <div className={`rounded-xl border ${subCardCls} p-4 space-y-3`}>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                <div>
                  <div className={`text-[11px] ${mutedCls}`}>Bas recalé ({selectedResort.altitudeBase} m)</div>
                  <div className="text-xl font-bold mt-0.5">{snapshot.snowReliability.correctedBottomCm} cm</div>
                </div>
                <div>
                  <div className={`text-[11px] ${mutedCls}`}>Mi-pente ({selectedResort.altitudeMid} m)</div>
                  <div className="text-xl font-bold mt-0.5">{snapshot.snowReliability.correctedNivoseCm} cm</div>
                </div>
                <div>
                  <div className={`text-[11px] ${mutedCls}`}>Sommet recalé ({selectedResort.altitudePeak} m)</div>
                  <div className="text-xl font-bold text-sky-400 mt-0.5">
                    {snapshot.snowReliability.correctedTopCm} cm
                  </div>
                </div>
                <div>
                  <div className={`text-[11px] ${mutedCls}`}>Fourchette réaliste adret–ubac</div>
                  <div className="text-lg font-bold mt-0.5">
                    {snapshot.snowReliability.rangeTopMinCm}–{snapshot.snowReliability.rangeTopMaxCm} cm
                  </div>
                </div>
              </div>

              <div className={`pt-2.5 border-t ${borderCls} flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs tabular-nums ${mutedCls}`}>
                <span>
                  Moyenne NWP brute sommet : <strong className={pageText}>{snapshot.snowReliability.rawNwpMeanCm} cm</strong>
                </span>
                <span>
                  Écart inter-modèles : <strong className={pageText}>{snapshot.snowReliability.modelSpreadCm} cm</strong>
                </span>
                {snapshot.snowReliability.underestimationCorrectedCm > 0 && (
                  <span>
                    Biais altitude compensé :{' '}
                    <strong className="text-sky-400">+{snapshot.snowReliability.underestimationCorrectedCm} cm</strong>
                  </span>
                )}
                <span>
                  Transition LPN : <strong className={pageText}>{snapshot.snowReliability.lpnProximityRisk}</strong>
                </span>
                <span>
                  Effet vent/transport : <strong className={pageText}>{snapshot.snowReliability.windRedistributionRisk}</strong>
                </span>
              </div>

              <p className="text-xs leading-relaxed">
                {snapshot.snowReliability.summaryExplanation}
                {snapshot.snowReliability.uncertaintyDrivers.length > 0 && (
                  <span className={`block mt-1 ${mutedCls}`}>
                    Facteurs analysés : {snapshot.snowReliability.uncertaintyDrivers.join(' · ')}.
                  </span>
                )}
              </p>
            </div>
          )}

          {/* Hauteur de neige fluctuante selon les 8 orientations (N, NE, E, SE, S, SO, O, NO) */}
          {snapshot.aspectSnowProfiles && snapshot.aspectSnowProfiles.length > 0 && (
            <div className={`rounded-xl border ${subCardCls} p-4 space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold flex items-center gap-2">
                    <Compass className="h-4 w-4 text-sky-400" />
                    <span>Fluctuation de la hauteur de neige selon l’orientation des versants</span>
                  </div>
                  <p className={`text-[11px] ${mutedCls} mt-0.5`}>
                    {snapshot.aspectSnowProfiles[0].source === 'BRA_OFFICIEL'
                      ? 'Courbes ancrées sur le bulletin officiel Nord / Sud par tranche d’altitude.'
                      : 'Synthèse physique : insolation astronomique par versant, transport par le vent et bilan 60 j recalé multi-modèles.'}
                  </p>
                </div>

                <div className={`inline-flex rounded-lg border ${borderCls} overflow-hidden text-xs`}>
                  {(
                    [
                      { id: 'peak', label: `Sommet (${selectedResort.altitudePeak} m)` },
                      { id: 'mid', label: `Mi-pente (${selectedResort.altitudeMid} m)` },
                      { id: 'base', label: `Bas (${selectedResort.altitudeBase} m)` },
                    ] as const
                  ).map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setAspectDepthBand(lvl.id)}
                      className={`px-2.5 py-1 font-medium transition cursor-pointer ${
                        aspectDepthBand === lvl.id
                          ? 'bg-sky-600 text-white'
                          : isLightMode
                          ? 'bg-white text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const profiles = snapshot.aspectSnowProfiles!;
                const values = profiles.map((p) =>
                  aspectDepthBand === 'peak' ? p.peakCm : aspectDepthBand === 'mid' ? p.midCm : p.baseCm
                );
                const maxCm = Math.max(40, ...values);
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs tabular-nums">
                    {profiles.map((p, idx) => {
                      const valCm = values[idx];
                      const pct = Math.max(3, Math.min(100, (valCm / maxCm) * 100));
                      const isAdret = p.dir === 'S' || p.dir === 'SE' || p.dir === 'SW';
                      const isUbac = p.dir === 'N' || p.dir === 'NE' || p.dir === 'NW';
                      const barColor = isUbac
                        ? 'bg-sky-400'
                        : isAdret
                        ? 'bg-amber-400'
                        : 'bg-indigo-400';
                      const isSelected = selectedAspect === p.dir;

                      return (
                        <button
                          key={p.dir}
                          type="button"
                          onClick={() => setSelectedAspect(p.dir)}
                          className={`rounded-lg border p-2.5 text-left transition cursor-pointer space-y-1.5 ${
                            isSelected
                              ? 'border-sky-500 bg-sky-500/12'
                              : `${borderCls} ${isLightMode ? 'bg-white hover:bg-slate-50' : 'bg-slate-950/60 hover:border-slate-700'}`
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold">
                              {p.dir}{' '}
                              <span className={`font-normal text-[11px] ${mutedCls}`}>({p.label})</span>
                            </span>
                            <span className="font-extrabold text-sm">{valCm} cm</span>
                          </div>
                          <div className="h-2 w-full rounded bg-slate-800/35 overflow-hidden">
                            <div className={`h-full rounded ${barColor}`} style={{ width: `${pct}%` }} />
                          </div>
                          <div className={`flex items-center justify-between text-[10px] ${mutedCls}`}>
                            <span>{p.solarHours} h soleil</span>
                            <span
                              className={
                                p.windRelation === 'SOUS_LE_VENT'
                                  ? 'text-amber-400 font-semibold'
                                  : p.windRelation === 'AU_VENT'
                                  ? 'text-sky-400 font-semibold'
                                  : ''
                              }
                            >
                              {p.windRelation === 'SOUS_LE_VENT'
                                ? 'Sous le vent (+accum.)'
                                : p.windRelation === 'AU_VENT'
                                ? 'Au vent (décapé)'
                                : 'Vent travers'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Les 3 analyses parallèles détaillées */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Colonne 1 : Mesures station */}
            <div className={`rounded-xl border ${subCardCls} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">1. Mesures terrain &amp; bulletin</span>
                <span className={`text-[11px] ${mutedCls}`}>
                  {formatHumanNature(snapshot.snowStationPeak.nature)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 tabular-nums text-xs">
                <div>
                  <div className={mutedCls}>Sommet ({selectedResort.altitudePeak} m)</div>
                  <div className="text-xl font-bold mt-0.5">
                    {snapshot.snowStationPeak.value !== null ? `${snapshot.snowStationPeak.value} cm` : 'N/D'}
                  </div>
                </div>
                <div>
                  <div className={mutedCls}>Bas ({selectedResort.altitudeBase} m)</div>
                  <div className="text-xl font-bold mt-0.5">
                    {snapshot.snowStationBase.value !== null ? `${snapshot.snowStationBase.value} cm` : 'N/D'}
                  </div>
                </div>
              </div>

              {snapshot.stationSnowGauges.length > 0 ? (
                <div className={`pt-2.5 border-t ${borderCls} space-y-1.5 text-xs tabular-nums`}>
                  {snapshot.stationSnowGauges.slice(0, 4).map((g, i) => (
                    <div key={i} className="flex items-center justify-between gap-2">
                      <span className={mutedCls}>
                        {g.name} {g.elevationM ? `(${g.elevationM} m)` : ''}
                        {g.condition ? ` · ${g.condition}` : ''}
                      </span>
                      <span className="font-bold shrink-0">
                        {g.depthCm !== null ? `${g.depthCm} cm` : 'N/D'}
                        {g.freshCm !== null && g.freshCm > 0 ? (
                          <span className="text-sky-400 ml-1">(+{g.freshCm})</span>
                        ) : null}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={`text-xs ${mutedCls}`}>
                  Aucun nivôse sectoriel publié pour ce domaine.
                </p>
              )}

              {snapshot.avalancheBulletin.northSouthSnowByAltitude &&
                snapshot.avalancheBulletin.northSouthSnowByAltitude.length > 0 && (
                  <div className={`pt-2.5 border-t ${borderCls} space-y-2`}>
                    <div className="text-xs font-semibold text-sky-400">
                      Courbe officielle Nord / Sud (Bulletin massif)
                    </div>
                    <div className="space-y-1.5 text-xs tabular-nums">
                      {snapshot.avalancheBulletin.northSouthSnowByAltitude.map((band) => {
                        const maxVal = Math.max(band.northCm ?? 0, band.southCm ?? 0, 100);
                        return (
                          <div key={band.altitudeM} className="grid grid-cols-[50px_1fr] items-center gap-2">
                            <span className={mutedCls}>{band.altitudeM} m</span>
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <span className="w-4 text-[10px] font-semibold text-sky-400">N</span>
                                <div className="h-1.5 flex-1 rounded bg-slate-800/40 overflow-hidden">
                                  <div
                                    className="h-full bg-sky-400"
                                    style={{ width: `${Math.min(100, ((band.northCm ?? 0) / maxVal) * 100)}%` }}
                                  />
                                </div>
                                <span className="w-11 text-right">{band.northCm ?? '—'} cm</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="w-4 text-[10px] font-semibold text-amber-400">S</span>
                                <div className="h-1.5 flex-1 rounded bg-slate-800/40 overflow-hidden">
                                  <div
                                    className="h-full bg-amber-400"
                                    style={{ width: `${Math.min(100, ((band.southCm ?? 0) / maxVal) * 100)}%` }}
                                  />
                                </div>
                                <span className="w-11 text-right">{band.southCm ?? '—'} cm</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
            </div>

            {/* Colonne 2 : Modèles NWP bruts */}
            <div className={`rounded-xl border ${subCardCls} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">2. Modèles météo en parallèle</span>
                <span className={`text-[11px] ${mutedCls}`}>Modèles bruts</span>
              </div>

              {snapshot.multiModelSnowRange && (
                <div className={`rounded-lg border ${borderCls} px-3 py-2 text-xs flex items-center justify-between tabular-nums`}>
                  <span className={mutedCls}>Fourchette ({snapshot.multiModelSnowRange.modelCount} modèles)</span>
                  <span className="font-bold text-sky-400">
                    {snapshot.multiModelSnowRange.minCm}–{snapshot.multiModelSnowRange.maxCm} cm
                  </span>
                </div>
              )}

              {snapshot.nwpModels.length > 0 ? (
                <div className="space-y-2 text-xs tabular-nums">
                  {snapshot.nwpModels.map((m) => (
                    <div key={m.modelId} className={`flex items-center justify-between border-b ${borderCls} last:border-b-0 pb-2 last:pb-0`}>
                      <div>
                        <div className="font-semibold">{m.modelName}</div>
                        <div className={`text-[11px] ${mutedCls}`}>{m.resolutionLabel}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold">
                          {m.availableVars?.snowDepth && m.snowDepthCm !== null
                            ? `${m.snowDepthCm} cm`
                            : m.tempPeakC !== null
                            ? `${m.tempPeakC}°C`
                            : 'Non fourni'}
                          {m.deltaFromStationCm !== null && m.availableVars?.snowDepth && (
                            <span className={`ml-1 text-[11px] font-normal ${mutedCls}`}>
                              ({m.deltaFromStationCm >= 0 ? `+${m.deltaFromStationCm}` : m.deltaFromStationCm})
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] ${mutedCls}`}>
                          {m.freezingLevelM !== null ? `Iso ${m.freezingLevelM} m` : `Vent ${m.windPeakKmh ?? '—'} km/h`}
                          {m.availableVars?.snowfall && m.snowfall48hCm !== null ? ` · +${m.snowfall48hCm} cm/48h` : ''}
                          {m.availableVars?.visibility && m.visibilityM != null ? ` · Vis ${Math.round(m.visibilityM / 1000)} km` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={`text-xs ${mutedCls}`}>Comparatif multi-modèles N/D.</p>
              )}
            </div>

            {/* Colonne 3 : Dérivé physique 60 j */}
            <div className={`rounded-xl border ${subCardCls} p-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">3. Bilan massique 60 j (SWE)</span>
                <span className={`text-[11px] ${mutedCls}`}>Dérivé physique</span>
              </div>

              <div className="grid grid-cols-2 gap-3 tabular-nums text-xs">
                <div>
                  <div className={mutedCls}>Sommet ({selectedResort.altitudePeak} m)</div>
                  <div className="text-xl font-bold mt-0.5">
                    {snapshot.physicalEstimatePeakCm.value !== null ? `${snapshot.physicalEstimatePeakCm.value} cm` : 'N/D'}
                  </div>
                </div>
                <div>
                  <div className={mutedCls}>Bas ({selectedResort.altitudeBase} m)</div>
                  <div className="text-xl font-bold mt-0.5">
                    {snapshot.physicalEstimateBaseCm.value !== null ? `${snapshot.physicalEstimateBaseCm.value} cm` : 'N/D'}
                  </div>
                </div>
              </div>

              <div className={`text-xs ${mutedCls} tabular-nums`}>
                Équivalent eau : {snapshot.physicalSweMm !== null ? `${snapshot.physicalSweMm} mm` : 'N/D'} · Densité globale :{' '}
                {snapshot.physicalBulkDensityKgM3 !== null ? `${snapshot.physicalBulkDensityKgM3} kg/m³` : 'N/D'}
              </div>
              <p className={`text-xs ${mutedCls} leading-relaxed`}>
                Recalage altitudinal basé sur les 60 derniers jours Open-Meteo (à comparer avec les mesures station et les modèles NWP).
              </p>
            </div>
          </div>
        </div>
      </CollapsibleMountainSection>

      {/* 7. Coupe verticale interactive 100 m (replié par défaut) */}
      <CollapsibleMountainSection
        id="cross_section"
        title="Coupe verticale altimétrique (paliers de 100 m)"
        subtitle="Température, vent, humidité et enneigement palier par palier"
        icon={<Mountain className="h-4 w-4" />}
        summary={
          <span>
            {selectedResort.altitudeBase}–{selectedResort.altitudePeak} m
            {probedAltitudeM !== null ? ` · Focus ${probedAltitudeM} m` : ''}
          </span>
        }
        expanded={Boolean(expandedSections.cross_section)}
        onToggle={toggleSection}
        isLightMode={isLightMode}
        bodyClassName="p-3 sm:p-4"
      >
        <MountainVerticalCrossSection
          snapshot={snapshot}
          isLightMode={isLightMode}
          highlightedAltitudeM={probedAltitudeM}
        />
      </CollapsibleMountainSection>

      {/* 8. Évolution horaire 24 h complète LPN & Iso 0 °C (replié par défaut) */}
      <CollapsibleMountainSection
        id="lpn24h"
        title="Évolution horaire 24 h · LPN & Isotherme 0 °C"
        subtitle="Suivi heure par heure des chutes et de la limite pluie-neige"
        icon={<Clock className="h-4 w-4" />}
        summary={
          <span>
            {snapshot.rainSnowLimit.value !== null ? `LPN ${snapshot.rainSnowLimit.value} m` : 'LPN N/D'}
            {snapshot.isotherm0.value !== null ? ` · Iso ${snapshot.isotherm0.value} m` : ''}
          </span>
        }
        expanded={Boolean(expandedSections.lpn24h)}
        onToggle={toggleSection}
        isLightMode={isLightMode}
        bodyClassName="p-3 sm:p-4"
      >
        <MountainLpnTimeline24h snapshot={snapshot} isLightMode={isLightMode} />
      </CollapsibleMountainSection>

      {/* 8b. Matrice des 8 orientations (replié par défaut) */}
      <CollapsibleMountainSection
        id="aspects"
        title="Expositions : vent, soleil & tenue au sol (8 faces)"
        subtitle="Analyse adret/ubac, transport de neige par le vent et problèmes BRA"
        icon={<Compass className="h-4 w-4" />}
        summary={
          selectedAspectInsight ? (
            <span>
              {selectedAspectInsight.label} · {selectedAspectInsight.directSunHours} h soleil
            </span>
          ) : null
        }
        expanded={Boolean(expandedSections.aspects)}
        onToggle={toggleSection}
        isLightMode={isLightMode}
      >
        <div className="p-5 space-y-3.5">

          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 text-xs">
            {(snapshot.aspectInsights || []).map((a) => {
              const isSelected = selectedAspect === a.dir;
              const isLeeward = a.windRelation === 'SOUS_LE_VENT';
              const isWindward = a.windRelation === 'AU_VENT';
              return (
                <button
                  key={a.dir}
                  type="button"
                  onClick={() => setSelectedAspect(a.dir)}
                  className={`py-2 px-1 rounded-lg border text-center transition cursor-pointer ${
                    isSelected
                      ? 'border-sky-500 bg-sky-600 text-white'
                      : `${borderCls} ${isLightMode ? 'bg-slate-50 hover:bg-slate-100' : 'bg-slate-900/60 hover:border-slate-700'}`
                  }`}
                >
                  <div className="font-bold">{a.dir}</div>
                  <div className={`text-[10px] tabular-nums mt-0.5 ${isSelected ? 'text-sky-100' : mutedCls}`}>
                    {a.directSunHours}h ☀
                  </div>
                  <div
                    className={`text-[10px] font-semibold mt-0.5 ${
                      isSelected
                        ? 'text-white'
                        : isLeeward
                        ? 'text-amber-400'
                        : isWindward
                        ? 'text-sky-400'
                        : mutedCls
                    }`}
                  >
                    {isLeeward ? 'Accum.' : isWindward ? 'Au vent' : '—'}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedAspectInsight && (
            <div className={`rounded-lg border ${subCardCls} p-3.5 text-xs space-y-2.5`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-start gap-2">
                  <Wind className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">{selectedAspectInsight.windRelationLabel}</div>
                    <div className={mutedCls}>{selectedAspectInsight.snowTransportLabel}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Sun className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      {selectedAspectInsight.solarClass} · {selectedAspectInsight.directSunHours} h géométriques
                      {selectedAspectInsight.effectiveSunHours !== null
                        ? ` (~${selectedAspectInsight.effectiveSunHours} h selon nuages)`
                        : ''}
                    </div>
                    <div className={mutedCls}>{selectedAspectInsight.peakSunWindow} (pente type 30°)</div>
                  </div>
                </div>
              </div>

              <div className={`pt-2.5 border-t ${borderCls} grid grid-cols-1 sm:grid-cols-2 gap-3`}>
                <div>
                  <span className={`text-[11px] font-medium ${mutedCls}`}>Tenue au sol · Bas ({selectedResort.altitudeBase} m)</span>
                  <div className="font-semibold mt-0.5">{selectedAspectInsight.groundHoldingBase}</div>
                </div>
                <div>
                  <span className={`text-[11px] font-medium ${mutedCls}`}>Tenue au sol · Sommet ({selectedResort.altitudePeak} m)</span>
                  <div className="font-semibold mt-0.5">{selectedAspectInsight.groundHoldingPeak}</div>
                </div>
              </div>

              {snapshot.avalancheBulletin.available && selectedAspectInsight.officialFlaggedProblems.length > 0 && (
                <p className="text-amber-400 font-semibold">
                  Orientation citée au bulletin officiel ({selectedAspectInsight.officialFlaggedProblems.join(', ')}).
                </p>
              )}
            </div>
          )}

          <p className={`text-[11px] ${mutedCls}`}>
            Informations indicatives, elles ne remplacent ni le bulletin officiel complet ni l’avis d’un professionnel.
          </p>
        </div>
      </CollapsibleMountainSection>

      {/* 9. Prévisions ski 7 jours (replié par défaut) */}
      {snapshot.forecast7d && snapshot.forecast7d.length > 0 && (() => {
        const total7dSnowPeak = Number(
          snapshot.forecast7d.reduce((acc, d) => acc + (d.snowfallPeakCm ?? 0), 0).toFixed(0)
        );
        return (
          <CollapsibleMountainSection
            id="forecast7d"
            title="Prévisions détaillées 7 jours (Haut / Mil. / Bas)"
            subtitle={`Modèle Open-Meteo · Bas (${selectedResort.altitudeBase} m) & Sommet (${selectedResort.altitudePeak} m)`}
            icon={<Calendar className="h-4 w-4" />}
            summary={
              <span>
                {total7dSnowPeak >= 1 ? `+${total7dSnowPeak} cm sommet / 7 j` : 'Tendance sèche / 7 j'}
              </span>
            }
            expanded={Boolean(expandedSections.forecast7d)}
            onToggle={toggleSection}
            isLightMode={isLightMode}
          >

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/30">
            {snapshot.forecast7d.map((day) => {
              const fmtBandMetric = (snow: number | null | undefined, rain: number | null | undefined) => {
                const s = snow ?? 0;
                const r = rain ?? 0;
                if (s >= 0.4 && r >= 0.4) return `+${s} cm · ${r} mm`;
                if (s >= 0.4) return `+${s} cm`;
                if (r >= 0.4) return `${r} mm`;
                return 'Sec';
              };
              const bandColor = (snow: number | null | undefined, rain: number | null | undefined) => {
                const s = snow ?? 0;
                const r = rain ?? 0;
                if (s >= 0.4 && r >= 0.4) return 'text-amber-400 font-semibold';
                if (s >= 0.4) return 'text-sky-400 font-semibold';
                if (r >= 0.4) return 'text-blue-400 font-semibold';
                return mutedCls;
              };

              return (
                <div key={day.dateIso} className="p-3.5 space-y-2.5 text-xs">
                  <div className="font-bold capitalize flex items-center justify-between gap-1">
                    <span>{day.dayLabel}</span>
                    {day.snowfallPeakCm !== null && day.snowfallPeakCm >= 0.4 ? (
                      <span className="text-sky-400 font-bold font-mono tabular-nums">+{day.snowfallPeakCm} cm</span>
                    ) : (
                      <span className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>{day.precipSumMm ?? 0} mm</span>
                    )}
                  </div>

                  {/* Haut / Milieu / Bas : Températures + Neige (cm) / Pluie (mm) */}
                  <div className="tabular-nums space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-1">
                      <span className={mutedCls}>
                        Haut <span className="opacity-75">{day.tempMinPeakC ?? '—'}°/{day.tempMaxPeakC ?? '—'}°</span>
                      </span>
                      <span className={`font-mono ${bandColor(day.snowfallPeakCm, day.rainPeakMm)}`}>
                        {fmtBandMetric(day.snowfallPeakCm, day.rainPeakMm)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className={mutedCls}>
                        Mil. <span className="opacity-75">{day.tempMinMidC ?? '—'}°/{day.tempMaxMidC ?? '—'}°</span>
                      </span>
                      <span className={`font-mono ${bandColor(day.snowfallMidCm, day.rainMidMm)}`}>
                        {fmtBandMetric(day.snowfallMidCm, day.rainMidMm)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className={mutedCls}>
                        Bas <span className="opacity-75">{day.tempMinBaseC ?? '—'}°/{day.tempMaxBaseC ?? '—'}°</span>
                      </span>
                      <span className={`font-mono ${bandColor(day.snowfallBaseCm, day.rainBaseMm)}`}>
                        {fmtBandMetric(day.snowfallBaseCm, day.rainBaseMm)}
                      </span>
                    </div>
                  </div>

                  <div className={`pt-1.5 border-t ${borderCls} text-[11px] tabular-nums ${mutedCls} space-y-0.5`}>
                    <div>
                      Vent {day.windSpeedMaxKmh ?? '—'}/{day.windGustMaxKmh ?? '—'} {day.windCardinal ?? ''}
                    </div>
                    <div>
                      LPN {day.lpnMinM !== null ? `${day.lpnMinM}${day.lpnMaxM && day.lpnMaxM !== day.lpnMinM ? `–${day.lpnMaxM}` : ''} m` : 'N/D'}
                    </div>
                    <div>
                      ☀ {day.sunshineHours ?? '—'} h · ☁ {day.cloudCoverMeanPct ?? '—'}%
                    </div>
                    {day.visibilityMinM !== null && (
                      <div>Vis. min {day.visibilityMinM >= 1000 ? `${(day.visibilityMinM / 1000).toFixed(0)} km` : `${day.visibilityMinM} m`}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          </CollapsibleMountainSection>
        );
      })()}

      {/* 10. Webcams station en direct (affichage direct & légal avec attribution officielle) */}
      {(snapshot.webcams.length > 0 || snapshot.resolvedWebcamsPageUrl || selectedResort.officialWebcamsUrl) && (
        <section className={`rounded-xl border ${cardCls} p-5 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
                <Camera className="h-4 w-4" />
                <span>Webcams en direct · flux publics officiels et légaux</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold mt-0.5">
                {snapshot.webcams.length > 0
                  ? `Caméras panoramiques en direct · ${selectedResort.name}`
                  : `Webcams officielles de la station · ${selectedResort.name}`}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBrokenWebcamIds({});
                  setWebcamLiveTick(Date.now());
                  loadResortSnapshot(selectedResort, true);
                }}
                disabled={isLoading}
                className={`px-3 py-1.5 rounded-lg border ${borderCls} hover:border-sky-500 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50`}
                title="Recharger les dernières images webcams"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>

              {(snapshot.resolvedWebcamsPageUrl || selectedResort.officialWebcamsUrl) && (
                <a
                  href={(snapshot.resolvedWebcamsPageUrl || selectedResort.officialWebcamsUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`px-3 py-1.5 rounded-lg border ${borderCls} hover:border-sky-500 text-xs font-semibold inline-flex items-center gap-1.5`}
                >
                  <span>Portail webcams station</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>

          {activeWebcam && (() => {
            const hasHttpsEmbed = Boolean(activeWebcam.embedUrl && /^https:\/\//i.test(activeWebcam.embedUrl));
            const activeImageBroken = Boolean(brokenWebcamIds[activeWebcam.id]);
            const activeImgSrc = !activeImageBroken
              ? appendCacheBuster(activeWebcam.fullUrl || activeWebcam.previewUrl, webcamLiveTick)
              : undefined;
            const showEmbedPlayer =
              hasHttpsEmbed && (inlineWebcamMode === 'embed' || !activeImgSrc);

            return (
              <div className={`rounded-xl border ${subCardCls} overflow-hidden`}>
                {/* Barre de contrôle du lecteur direct */}
                <div className={`px-4 py-2.5 border-b ${borderCls} flex flex-wrap items-center justify-between gap-2`}>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{activeWebcam.title}</div>
                    <div className={`text-[11px] tabular-nums ${mutedCls} truncate`}>
                      {activeWebcam.elevationM ? `${activeWebcam.elevationM} m · ` : ''}
                      {formatAgeLabel(activeWebcam.ageMinutes, 'En direct')} · {activeWebcam.provider}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {hasHttpsEmbed && activeImgSrc && (
                      <div className={`inline-flex rounded-lg border ${borderCls} p-0.5 text-xs`}>
                        <button
                          type="button"
                          onClick={() => setInlineWebcamMode('image')}
                          className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition ${
                            !showEmbedPlayer ? 'bg-sky-600 text-white' : mutedCls
                          }`}
                        >
                          Image HD
                        </button>
                        <button
                          type="button"
                          onClick={() => setInlineWebcamMode('embed')}
                          className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition ${
                            showEmbedPlayer ? 'bg-sky-600 text-white' : mutedCls
                          }`}
                        >
                          Lecteur direct
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setZoomedWebcam(activeWebcam);
                        setZoomedWebcamMode(showEmbedPlayer ? 'embed' : 'image');
                      }}
                      className={`px-2.5 py-1 rounded-lg border ${borderCls} hover:border-sky-500 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer`}
                      title="Afficher la webcam en plein écran"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Plein écran</span>
                    </button>
                  </div>
                </div>

                {/* Flux vidéo / image panoramique en direct directement intégré sur la page */}
                <div className="relative bg-slate-950 h-[260px] sm:h-[400px] w-full flex items-center justify-center">
                  {showEmbedPlayer ? (
                    <iframe
                      key={`${activeWebcam.id}-embed`}
                      src={activeWebcam.embedUrl!}
                      title={`Webcam en direct : ${activeWebcam.title}`}
                      className="h-full w-full border-0 bg-slate-950"
                      loading="lazy"
                      allowFullScreen
                    />
                  ) : activeImgSrc ? (
                    <img
                      src={activeImgSrc}
                      alt={activeWebcam.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover sm:object-contain bg-slate-950"
                      onError={() =>
                        setBrokenWebcamIds((prev) => ({ ...prev, [activeWebcam.id]: true }))
                      }
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 text-xs text-slate-400 px-4 text-center">
                      <Camera className="h-5 w-5 text-sky-400" />
                      <span>Flux image momentanément indisponible pour cette caméra.</span>
                      {(activeWebcam.playerUrl || activeWebcam.embedUrl) && (
                        <a
                          href={(activeWebcam.playerUrl || activeWebcam.embedUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-400 hover:underline font-medium inline-flex items-center gap-1"
                        >
                          <span>Consulter le flux sur {activeWebcam.provider}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Bandeau légal clair & lien vers la source officielle */}
                <div className={`px-4 py-2 border-t ${borderCls} flex flex-wrap items-center justify-between gap-2 text-[11px] ${mutedCls}`}>
                  <span>
                    Source légale : <strong className={isLightMode ? 'text-slate-800' : 'text-slate-200'}>{activeWebcam.licenseCredit}</strong> · Flux public officiel diffusé avec attribution opérateur
                  </span>
                  {(activeWebcam.playerUrl || activeWebcam.embedUrl) && (
                    <a
                      href={(activeWebcam.playerUrl || activeWebcam.embedUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-400 hover:underline inline-flex items-center gap-1 font-medium shrink-0"
                    >
                      <span>Source {activeWebcam.provider}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })()}

          {snapshot.webcams.length > 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {snapshot.webcams.map((cam) => {
                const isSelected = activeWebcam?.id === cam.id;
                const imgBroken = Boolean(brokenWebcamIds[cam.id]);
                const previewSrc = !imgBroken ? appendCacheBuster(cam.previewUrl, webcamLiveTick) : undefined;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => {
                      setSelectedWebcamId(cam.id);
                      setInlineWebcamMode(cam.fullUrl || cam.previewUrl ? 'image' : cam.embedUrl ? 'embed' : 'image');
                    }}
                    className={`rounded-xl border overflow-hidden text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-sky-500 ring-1 ring-sky-500/40 ' + subCardCls
                        : `${subCardCls} hover:border-sky-500/70`
                    }`}
                  >
                    {previewSrc ? (
                      <img
                        src={previewSrc}
                        alt={cam.title}
                        referrerPolicy="no-referrer"
                        className="h-28 w-full object-cover bg-slate-950"
                        loading="lazy"
                        onError={() =>
                          setBrokenWebcamIds((prev) => ({ ...prev, [cam.id]: true }))
                        }
                      />
                    ) : (
                      <div className="h-28 w-full flex flex-col items-center justify-center gap-1 bg-slate-950 text-xs text-slate-400 px-3 text-center">
                        <Camera className="h-4 w-4 text-sky-400" />
                        <span>{cam.embedUrl || cam.playerUrl ? 'Lecteur panoramique direct' : 'Aperçu non disponible'}</span>
                      </div>
                    )}
                    <div className="p-2.5 space-y-0.5">
                      <div className="text-xs font-bold truncate">{cam.title}</div>
                      <div className={`text-[11px] tabular-nums ${mutedCls} truncate`}>
                        {cam.elevationM ? `${cam.elevationM} m · ` : ''}
                        {formatAgeLabel(cam.ageMinutes, 'En direct')} · {cam.provider}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 11. Synthèse physique synchronisée sur le store unique (replié par défaut) */}
      <CollapsibleMountainSection
        id="adaptive_physics"
        title="Synthèse physique & qualité du manteau neigeux"
        subtitle="Diagnostic cristallin, densité, humidité et risque de fonte par étage"
        icon={<Info className="h-4 w-4" />}
        summary={
          snapshot.snowPhysicsPeak ? (
            <span>{snapshot.snowPhysicsPeak.title}</span>
          ) : (
            <span>Analyse physique</span>
          )
        }
        expanded={Boolean(expandedSections.adaptive_physics)}
        onToggle={toggleSection}
        isLightMode={isLightMode}
        bodyClassName="p-3 sm:p-4"
      >
        <MountainAdaptivePhysicsCard snapshot={snapshot} isLightMode={isLightMode} />
      </CollapsibleMountainSection>

      {/* Modales */}
      <MountainSourcesModal
        open={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
        sources={snapshot.sources}
        resortName={selectedResort.name}
        isLightMode={isLightMode}
      />

      {zoomedWebcam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className={`w-full max-w-4xl rounded-xl border ${cardCls} overflow-hidden shadow-2xl`}>
            <div className={`px-4 py-3 border-b ${borderCls} flex flex-wrap items-center justify-between gap-2`}>
              <div>
                <div className="text-sm font-bold">{zoomedWebcam.title}</div>
                <div className={`text-xs ${mutedCls}`}>
                  {zoomedWebcam.provider} · {formatAgeLabel(zoomedWebcam.ageMinutes, 'En direct')} · {zoomedWebcam.licenseCredit}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {zoomedWebcam.embedUrl && /^https:\/\//i.test(zoomedWebcam.embedUrl) && (zoomedWebcam.fullUrl || zoomedWebcam.previewUrl) && (
                  <div className={`inline-flex rounded-lg border ${borderCls} p-0.5 text-xs`}>
                    <button
                      type="button"
                      onClick={() => setZoomedWebcamMode('image')}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        zoomedWebcamMode === 'image' ? 'bg-sky-500 text-white' : ''
                      }`}
                    >
                      Image HD
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomedWebcamMode('embed')}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        zoomedWebcamMode === 'embed' ? 'bg-sky-500 text-white' : ''
                      }`}
                    >
                      Lecteur direct
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setWebcamLiveTick(Date.now())}
                  className={`rounded-lg border ${borderCls} p-1.5 hover:border-sky-500 cursor-pointer`}
                  title="Rafraîchir l’image"
                  aria-label="Rafraîchir la webcam"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomedWebcam(null)}
                  className={`rounded-lg border ${borderCls} p-1.5 hover:border-sky-500 cursor-pointer`}
                  aria-label="Fermer la webcam"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="bg-slate-950 flex items-center justify-center">
              {zoomedWebcamMode === 'embed' && zoomedWebcam.embedUrl && /^https:\/\//i.test(zoomedWebcam.embedUrl) ? (
                <iframe
                  src={zoomedWebcam.embedUrl}
                  title={zoomedWebcam.title}
                  className="h-[68vh] w-full border-0 bg-slate-950"
                  allowFullScreen
                />
              ) : zoomedWebcam.fullUrl || zoomedWebcam.previewUrl ? (
                <img
                  src={appendCacheBuster(zoomedWebcam.fullUrl || zoomedWebcam.previewUrl, webcamLiveTick)}
                  alt={zoomedWebcam.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[75vh] w-full object-contain"
                />
              ) : zoomedWebcam.embedUrl && /^https:\/\//i.test(zoomedWebcam.embedUrl) ? (
                <iframe
                  src={zoomedWebcam.embedUrl}
                  title={zoomedWebcam.title}
                  className="h-[68vh] w-full border-0 bg-slate-950"
                  allowFullScreen
                />
              ) : null}
            </div>
            {(zoomedWebcam.playerUrl || zoomedWebcam.embedUrl) && (
              <div className={`px-4 py-2.5 border-t ${borderCls} flex flex-wrap items-center justify-between gap-2 text-xs ${mutedCls}`}>
                <span>Source légale : {zoomedWebcam.licenseCredit}</span>
                <a
                  href={(zoomedWebcam.playerUrl || zoomedWebcam.embedUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-400 hover:underline inline-flex items-center gap-1 font-medium"
                >
                  <span>Ouvrir le flux en direct · {zoomedWebcam.provider}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
