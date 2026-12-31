import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe2,
  Image as ImageIcon,
  MapPin,
  Maximize2,
  Mountain,
  LocateFixed,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Trees,
  Anchor,
  Waves,
  Car,
  Building2,
  X,
} from 'lucide-react';

interface WorldWebcamItem {
  id: string;
  title: string;
  commune: string;
  region: string;
  country: string;
  continent: 'europe' | 'americas' | 'asia' | 'oceania' | 'africa';
  category: 'coast' | 'mountain' | 'city' | 'port' | 'nature' | 'traffic';
  lat: number;
  lon: number;
  provider: string;
  imageUrl: string;
  playerUrl: string;
  embedUrl: string | null;
  licenseCredit: string;
  qualityScore: number;
  distanceKm?: number;
}

interface NearestOriginMeta {
  label: string;
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  source: 'gps' | 'geocode' | 'catalog';
}

interface CitySuggestion {
  id: number;
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  label: string;
}

interface WorldWebcamsResponse {
  limitRule: string;
  windyApiConfigured: boolean;
  sortMode?: 'quality' | 'distance';
  nearestOrigin?: NearestOriginMeta | null;
  totalRawScanned: number;
  totalUniqueCommunes: number;
  totalCountries: number;
  continentCounts: Record<string, number>;
  categoryCounts: Record<string, number>;
  sourcesSummary: Record<string, number>;
  countries: Array<{ country: string; count: number }>;
  page: number;
  limit: number;
  totalMatching: number;
  totalPages: number;
  updatedAt: string;
  webcams: WorldWebcamItem[];
}

interface WorldWebcamsViewProps {
  isLightMode?: boolean;
}

const CONTINENTS = [
  { id: 'all', label: 'Monde entier' },
  { id: 'europe', label: 'Europe' },
  { id: 'americas', label: 'Amériques' },
  { id: 'asia', label: 'Asie' },
  { id: 'oceania', label: 'Océanie' },
  { id: 'africa', label: 'Afrique' },
];

const CATEGORIES = [
  { id: 'all', label: 'Toutes', icon: Globe2 },
  { id: 'coast', label: 'Côtes & plages', icon: Waves },
  { id: 'mountain', label: 'Montagne', icon: Mountain },
  { id: 'city', label: 'Villes', icon: Building2 },
  { id: 'port', label: 'Ports', icon: Anchor },
  { id: 'nature', label: 'Nature', icon: Trees },
  { id: 'traffic', label: 'Routes & météo', icon: Car },
];

function isSignedStorageUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('amazonaws.com') ||
    lower.includes('x-amz-signature=') ||
    lower.includes('x-amz-credential=') ||
    lower.includes('signature=')
  );
}

function appendCacheBuster(url: string, tick: number): string {
  if (isSignedStorageUrl(url)) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_rt=${tick}`;
}

function buildProxyUrl(url: string, tick: number): string {
  return `/api/webcam-image?url=${encodeURIComponent(url)}&_rt=${tick}`;
}

function formatDistance(km: number | undefined): string | null {
  if (typeof km !== 'number' || !Number.isFinite(km)) return null;
  if (km < 1) return 'Sur place';
  if (km < 10) return `à ${km.toFixed(1).replace('.', ',')} km`;
  return `à ${Math.round(km).toLocaleString('fr-FR')} km`;
}

function buildSuggestionLabel(name: string, region: string, country: string): string {
  const parts = [name];
  if (region && region.toLowerCase() !== name.toLowerCase() && region.toLowerCase() !== country.toLowerCase()) {
    parts.push(region);
  }
  if (country && country.toLowerCase() !== name.toLowerCase()) {
    parts.push(country);
  }
  return parts.join(', ');
}

export const WorldWebcamsView: React.FC<WorldWebcamsViewProps> = ({ isLightMode = false }) => {
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrigin, setSelectedOrigin] = useState<{
    lat: number;
    lon: number;
    label: string;
  } | null>(null);
  const [suggestions, setSuggestions] = useState<CitySuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const [continent, setContinent] = useState('all');
  const [category, setCategory] = useState('all');
  const [country, setCountry] = useState('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<WorldWebcamItem[]>([]);
  const [meta, setMeta] = useState<Omit<WorldWebcamsResponse, 'webcams'> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [liveTick, setLiveTick] = useState(() => Date.now());
  // 0 = direct HTTPS image, 1 = server proxy (/api/webcam-image), 2 = hide broken
  const [imgStage, setImgStage] = useState<Record<string, 0 | 1 | 2>>({});

  const [activeCamIndex, setActiveCamIndex] = useState<number | null>(null);
  const [modalMode, setModalMode] = useState<'image' | 'player'>('image');
  const searchDebounceRef = useRef<number | null>(null);
  const suggestDebounceRef = useRef<number | null>(null);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const catalogAbortRef = useRef<AbortController | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const skipNextAutoSearchRef = useRef(false);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Debounced search query -> triggers immediate proximity search on backend
  useEffect(() => {
    if (skipNextAutoSearchRef.current) {
      skipNextAutoSearchRef.current = false;
      return;
    }
    if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = window.setTimeout(() => {
      setPage(1);
      setSelectedOrigin(null);
      setSearchQuery(searchInput.trim());
    }, 280);
    return () => {
      if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    };
  }, [searchInput]);

  // Live city autocomplete suggestions via Open-Meteo Geocoding API
  useEffect(() => {
    if (suggestDebounceRef.current) window.clearTimeout(suggestDebounceRef.current);
    if (suggestAbortRef.current) suggestAbortRef.current.abort();

    const q = searchInput.trim();
    if (q.length < 2 || (selectedOrigin && q === selectedOrigin.label)) {
      setSuggestions([]);
      return;
    }

    suggestDebounceRef.current = window.setTimeout(async () => {
      const controller = new AbortController();
      suggestAbortRef.current = controller;
      try {
        const res = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=fr&format=json`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data: any = await res.json();
        const raw: any[] = Array.isArray(data?.results) ? data.results : [];
        const mapped: CitySuggestion[] = raw
          .filter((r) => {
            const fc = String(r?.feature_code || '').toUpperCase();
            return (
              !fc.startsWith('PCL') &&
              fc !== 'TERR' &&
              Number.isFinite(Number(r?.latitude)) &&
              Number.isFinite(Number(r?.longitude))
            );
          })
          .slice(0, 5)
          .map((r) => {
            const name = String(r.name || '').trim();
            const region = String(r.admin1 || r.admin2 || '').trim();
            const countryName = String(r.country || '').trim();
            return {
              id: Number(r.id),
              name,
              region,
              country: countryName,
              lat: Number(r.latitude),
              lon: Number(r.longitude),
              label: buildSuggestionLabel(name, region, countryName),
            };
          });
        setSuggestions(mapped);
      } catch {
        // Ignore aborted or transient autocomplete errors
      }
    }, 180);

    return () => {
      if (suggestDebounceRef.current) window.clearTimeout(suggestDebounceRef.current);
      if (suggestAbortRef.current) suggestAbortRef.current.abort();
    };
  }, [searchInput, selectedOrigin]);

  // Continuous 45s auto-refresh + immediate refresh when returning to tab (matches mountain webcam UX)
  useEffect(() => {
    if (!autoRefresh) return;
    const retryHiddenCams = () => {
      setImgStage((prev) => {
        let changed = false;
        const next: Record<string, 0 | 1 | 2> = { ...prev };
        for (const [id, st] of Object.entries(prev)) {
          if (st === 2) {
            delete next[id];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setLiveTick(Date.now());
        retryHiddenCams();
      }
    }, 45000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setLiveTick(Date.now());
        retryHiddenCams();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [autoRefresh]);

  const fetchCatalogPage = useCallback(
    async (targetPage: number, append: boolean, force = false) => {
      if (!append && catalogAbortRef.current) {
        catalogAbortRef.current.abort();
      }
      const controller = new AbortController();
      if (!append) catalogAbortRef.current = controller;

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: '24',
          continent,
          category,
          country,
        });
        if (selectedOrigin) {
          params.set('lat', String(selectedOrigin.lat));
          params.set('lon', String(selectedOrigin.lon));
          params.set('nearLabel', selectedOrigin.label);
        } else if (searchQuery) {
          params.set('q', searchQuery);
        }
        if (force) params.set('force', '1');

        const res = await fetch(`/api/world-webcams?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: WorldWebcamsResponse = await res.json();
        const { webcams, ...rest } = data;
        setMeta(rest);
        setItems((prev) => {
          if (!append) return webcams;
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...webcams.filter((item) => !seen.has(item.id))];
        });
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setError('Impossible de charger le catalogue mondial des webcams pour le moment.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [continent, category, country, searchQuery, selectedOrigin]
  );

  useEffect(() => {
    fetchCatalogPage(1, false, false);
  }, [fetchCatalogPage]);

  const handleSelectSuggestion = (s: CitySuggestion) => {
    if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    skipNextAutoSearchRef.current = true;
    setGeoError(null);
    setShowSuggestions(false);
    setSuggestions([]);
    setSearchInput(s.label);
    setSearchQuery('');
    setSelectedOrigin({ lat: s.lat, lon: s.lon, label: s.label });
    setContinent('all');
    setCountry('all');
    setPage(1);
  };

  const handleLocateMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('La géolocalisation n’est pas disponible sur cet appareil.');
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    setShowSuggestions(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
        skipNextAutoSearchRef.current = true;
        setGeoLoading(false);
        setSearchInput('Autour de ma position');
        setSearchQuery('');
        setSelectedOrigin({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: 'votre position',
        });
        setContinent('all');
        setCountry('all');
        setPage(1);
      },
      () => {
        setGeoLoading(false);
        setGeoError('Position inaccessible : autorisez la géolocalisation ou tapez une ville.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };

  const handleClearSearch = () => {
    if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
    skipNextAutoSearchRef.current = true;
    setSearchInput('');
    setSearchQuery('');
    setSelectedOrigin(null);
    setSuggestions([]);
    setShowSuggestions(false);
    setGeoError(null);
    setPage(1);
  };

  const handleLoadMore = () => {
    if (!meta || page >= meta.totalPages || loadingMore) return;
    const next = page + 1;
    setPage(next);
    fetchCatalogPage(next, true, false);
  };

  const handleManualRefresh = () => {
    setLiveTick(Date.now());
    setImgStage({});
    setPage(1);
    fetchCatalogPage(1, false, true);
  };

  const visibleItems = useMemo(
    () => items.filter((cam) => (imgStage[cam.id] ?? 0) < 2),
    [items, imgStage]
  );

  const activeCam =
    activeCamIndex !== null && visibleItems[activeCamIndex]
      ? visibleItems[activeCamIndex]
      : null;

  useEffect(() => {
    if (activeCamIndex !== null && activeCamIndex >= visibleItems.length) {
      setActiveCamIndex(visibleItems.length > 0 ? visibleItems.length - 1 : null);
    }
  }, [activeCamIndex, visibleItems.length]);

  useEffect(() => {
    if (!activeCam) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveCamIndex(null);
      else if (e.key === 'ArrowRight') {
        setActiveCamIndex((prev) =>
          prev === null ? null : (prev + 1) % Math.max(1, visibleItems.length)
        );
      } else if (e.key === 'ArrowLeft') {
        setActiveCamIndex((prev) =>
          prev === null ? null : (prev - 1 + visibleItems.length) % Math.max(1, visibleItems.length)
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeCam, visibleItems.length]);

  const resolveSrc = (cam: WorldWebcamItem) => {
    const stage = imgStage[cam.id] ?? 0;
    if (stage === 1) return buildProxyUrl(cam.imageUrl, liveTick);
    return appendCacheBuster(cam.imageUrl, liveTick);
  };

  const advanceStage = (camId: string) => {
    setImgStage((prev) => {
      const cur = prev[camId] ?? 0;
      const next: 0 | 1 | 2 = cur === 0 ? 1 : 2;
      return { ...prev, [camId]: next };
    });
  };

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0b1324] border-slate-800 text-slate-100';
  const subCls = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-900/70 border-slate-800 text-slate-100';
  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';

  return (
    <div id="world-webcams-page" className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 pb-24 sm:pb-10">
      {/* Header */}
      <header className={`rounded-2xl border p-4 sm:p-6 space-y-4 ${cardCls}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
              <Camera className="w-4 h-4 shrink-0" />
              <span>Direct mondial légal · 1 webcam max par commune</span>
              {autoRefresh && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Actualisation auto 45 s
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Webcams en direct dans le monde
            </h1>
            <p className={`text-xs sm:text-sm max-w-3xl leading-relaxed ${mutedCls}`}>
              {meta
                ? `${meta.totalUniqueCommunes.toLocaleString('fr-FR')} communes couvertes dans ${meta.totalCountries} pays (${meta.totalRawScanned.toLocaleString('fr-FR')} flux scannés et dédoublonnés : 1 caméra par commune). Flux publics légaux se réactualisant en continu.`
                : 'Chargement des réseaux mondiaux légaux (Roundshot 360°, Panomax 360°, Foto-Webcam, Vision-Environnement, Digitraffic, TfL)…'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer transition touch-manipulation ${
                autoRefresh
                  ? isLightMode
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : subCls
              }`}
            >
              {autoRefresh ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoRefresh ? 'Auto actif' : 'Auto en pause'}</span>
            </button>
            <button
              type="button"
              onClick={handleManualRefresh}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer transition hover:border-cyan-500 touch-manipulation ${subCls}`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Rafraîchir</span>
            </button>
          </div>
        </div>

        {/* Search + GPS + Country select */}
        <div className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div ref={searchBoxRef} className="md:col-span-6 relative">
              <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedCls}`} />
              <input
                type="search"
                value={searchInput}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setShowSuggestions(true);
                  setGeoError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setShowSuggestions(false);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (searchDebounceRef.current) window.clearTimeout(searchDebounceRef.current);
                    setShowSuggestions(false);
                    setSelectedOrigin(null);
                    setPage(1);
                    setSearchQuery(searchInput.trim());
                  }
                }}
                placeholder="Tapez une ville (Lyon, Bordeaux, Londres…) : les plus proches s'affichent"
                aria-label="Rechercher une ville ou commune pour voir les webcams les plus proches"
                className={`w-full pl-9 pr-9 py-2.5 min-h-[42px] rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40 ${subCls}`}
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Effacer la recherche"
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-slate-500/20 cursor-pointer ${mutedCls}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {showSuggestions && suggestions.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Villes suggérées"
                  className={`absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-xl border shadow-xl overflow-hidden ${cardCls}`}
                >
                  {suggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectSuggestion(s)}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 border-b last:border-b-0 transition cursor-pointer ${borderCls} ${
                        isLightMode ? 'hover:bg-cyan-50' : 'hover:bg-cyan-500/15'
                      }`}
                    >
                      <MapPin className="w-4 h-4 text-cyan-500 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{s.name}</div>
                        <div className={`text-[11px] truncate ${mutedCls}`}>
                          {[s.region, s.country].filter(Boolean).join(', ')}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-cyan-600 dark:text-cyan-400 shrink-0">
                        Plus proches
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={handleLocateMe}
                disabled={geoLoading}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer transition hover:border-cyan-500 disabled:opacity-60 touch-manipulation ${
                  selectedOrigin?.label === 'votre position'
                    ? isLightMode
                      ? 'bg-cyan-50 border-cyan-400 text-cyan-800'
                      : 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : subCls
                }`}
              >
                <LocateFixed className={`w-4 h-4 text-cyan-500 shrink-0 ${geoLoading ? 'animate-pulse' : ''}`} />
                <span>{geoLoading ? 'Localisation…' : 'Autour de moi'}</span>
              </button>
            </div>

            <div className="md:col-span-4">
              <select
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  setPage(1);
                }}
                aria-label="Filtrer par pays"
                className={`w-full px-3 py-2.5 min-h-[42px] rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40 ${subCls}`}
              >
                <option value="all">
                  Tous les pays ({meta?.totalCountries ?? '—'})
                </option>
                {(meta?.countries ?? []).map((c) => (
                  <option key={c.country} value={c.country}>
                    {c.country} ({c.count})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {geoError && (
            <p className="text-xs text-amber-600 dark:text-amber-400 px-1">{geoError}</p>
          )}
        </div>

        {/* Continent & category filter rows */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {CONTINENTS.map((cont) => {
              const count = cont.id === 'all' ? meta?.totalUniqueCommunes : meta?.continentCounts?.[cont.id];
              const active = continent === cont.id;
              return (
                <button
                  key={cont.id}
                  type="button"
                  onClick={() => {
                    setContinent(cont.id);
                    setCountry('all');
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer transition touch-manipulation ${
                    active
                      ? 'bg-cyan-600 border-cyan-500 text-white shadow-sm'
                      : `${subCls} hover:border-cyan-400/60`
                  }`}
                >
                  {cont.label}
                  {typeof count === 'number' ? ` (${count.toLocaleString('fr-FR')})` : ''}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer transition touch-manipulation ${
                    active
                      ? isLightMode
                        ? 'bg-sky-50 border-sky-400 text-sky-800'
                        : 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : `${subCls} hover:border-cyan-400/60`
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Results count & active proximity sort banner */}
      {meta && (
        <div className="space-y-2">
          {meta.sortMode === 'distance' && meta.nearestOrigin && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                isLightMode
                  ? 'bg-cyan-50 border-cyan-200 text-cyan-900'
                  : 'bg-cyan-500/10 border-cyan-500/35 text-cyan-100'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <MapPin className="w-4 h-4 text-cyan-500 shrink-0" />
                <span>
                  Triées par proximité de{' '}
                  <strong className="font-bold">{meta.nearestOrigin.label}</strong>
                  {category !== 'all'
                    ? ` · filtre « ${CATEGORIES.find((c) => c.id === category)?.label ?? category} »`
                    : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={handleClearSearch}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                  isLightMode
                    ? 'bg-white border-cyan-200 hover:bg-cyan-100 text-cyan-800'
                    : 'bg-slate-900/70 border-cyan-500/30 hover:bg-cyan-500/20 text-cyan-200'
                }`}
              >
                <X className="w-3 h-3" />
                Effacer
              </button>
            </div>
          )}

          <div className={`flex flex-wrap items-center justify-between gap-2 text-xs px-1 ${mutedCls}`}>
            <span>
              <strong className={isLightMode ? 'text-slate-900' : 'text-white'}>
                {meta.totalMatching.toLocaleString('fr-FR')}
              </strong>{' '}
              commune(s) {meta.sortMode === 'distance' ? 'classée(s) du plus proche au plus loin' : 'correspondante(s)'} · page {meta.page}/{meta.totalPages}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
              Règle stricte : 1 seule webcam en direct par commune
            </span>
          </div>
        </div>
      )}

      {/* Grid */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className={`rounded-xl border overflow-hidden animate-pulse ${cardCls}`}>
              <div className="aspect-video bg-slate-800/40" />
              <div className="p-3 space-y-2">
                <div className="h-3.5 w-2/3 rounded bg-slate-700/40" />
                <div className="h-3 w-1/2 rounded bg-slate-700/30" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className={`rounded-xl border p-8 text-center space-y-3 ${cardCls}`}>
          <p className="text-sm font-semibold">{error}</p>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Réessayer
          </button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className={`rounded-xl border p-10 text-center text-sm ${cardCls} ${mutedCls}`}>
          Aucune webcam trouvée pour ces filtres. Essayez une autre commune ou élargissez la région.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {visibleItems.map((cam, idx) => (
            <article
              key={cam.id}
              className={`group rounded-xl border overflow-hidden transition hover:border-cyan-500/70 ${cardCls}`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveCamIndex(idx);
                  setModalMode('image');
                }}
                className="relative block w-full aspect-video bg-slate-950 overflow-hidden cursor-pointer touch-manipulation"
                aria-label={`Agrandir la webcam ${cam.commune}, ${cam.country}`}
              >
                <img
                  src={resolveSrc(cam)}
                  alt={`Webcam en direct ${cam.commune}, ${cam.country}`}
                  className="w-full h-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => advanceStage(cam.id)}
                />
                <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/75 text-white text-[10px] font-semibold backdrop-blur-sm border border-white/10">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Direct</span>
                </span>
                {formatDistance(cam.distanceKm) && (
                  <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-600/90 text-white text-[10px] font-bold backdrop-blur-sm border border-cyan-300/30 tabular-nums">
                    <MapPin className="w-2.5 h-2.5 shrink-0" />
                    <span>{formatDistance(cam.distanceKm)}</span>
                  </span>
                )}
                <span className="absolute top-2 right-2 p-1.5 rounded-md bg-slate-950/70 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition">
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>
              </button>

              <div className="p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold truncate">{cam.commune}</h2>
                    <div className={`text-[11px] flex items-center gap-1 truncate ${mutedCls}`}>
                      <MapPin className="w-3 h-3 text-cyan-500 shrink-0" />
                      <span className="truncate">
                        {cam.region && cam.region.toLowerCase() !== cam.commune.toLowerCase()
                          ? `${cam.region}, ${cam.country}`
                          : cam.country}
                      </span>
                    </div>
                  </div>
                </div>

                <div className={`pt-1.5 border-t flex items-center justify-between gap-2 text-[10.5px] ${borderCls} ${mutedCls}`}>
                  <span className="truncate">{cam.provider}</span>
                  <a
                    href={cam.playerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 font-semibold hover:underline shrink-0"
                  >
                    <span>Source</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Load more */}
      {meta && page < meta.totalPages && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={handleLoadMore}
            className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white text-sm font-bold shadow-sm cursor-pointer transition touch-manipulation"
          >
            <RefreshCw className={`w-4 h-4 ${loadingMore ? 'animate-spin' : ''}`} />
            <span>
              {loadingMore
                ? 'Chargement…'
                : `Charger 24 communes de plus (${(meta.totalMatching - items.length).toLocaleString('fr-FR')} restantes)`}
            </span>
          </button>
        </div>
      )}

      {/* Legal sources footer */}
      {meta && (
        <footer className={`rounded-xl border p-4 text-[11px] leading-relaxed ${subCls} ${mutedCls}`}>
          Sources publiques légales agrégées et dédoublonnées (1 webcam max par commune) :{' '}
          {Object.entries(meta.sourcesSummary)
            .slice(0, 8)
            .map(([prov, count]) => `${prov} (${count})`)
            .join(' · ')}
          . Les images se rafraîchissent automatiquement toutes les 45 secondes tant que la page est ouverte.
        </footer>
      )}

      {/* Fullscreen Lightbox */}
      {activeCam && activeCamIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-3 sm:p-5 backdrop-blur-sm h-[100dvh]"
          role="dialog"
          aria-modal="true"
          aria-label={`Webcam plein écran ${activeCam.commune}`}
          onClick={() => setActiveCamIndex(null)}
        >
          <div className="relative w-full max-w-6xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-white">
              <div className="min-w-0">
                <div className="text-base font-bold truncate">
                  {activeCam.commune} — {activeCam.country}
                  {formatDistance(activeCam.distanceKm) ? ` · ${formatDistance(activeCam.distanceKm)}` : ''}
                </div>
                <div className="text-xs text-slate-300 truncate">{activeCam.licenseCredit}</div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeCam.embedUrl && (
                  <div className="inline-flex rounded-lg border border-white/15 bg-white/10 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setModalMode('image')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-semibold cursor-pointer ${
                        modalMode === 'image' ? 'bg-cyan-600 text-white' : 'text-slate-200'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      Image
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalMode('player')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-semibold cursor-pointer ${
                        modalMode === 'player' ? 'bg-cyan-600 text-white' : 'text-slate-200'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      Direct
                    </button>
                  </div>
                )}

                <a
                  href={activeCam.playerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Source</span>
                </a>

                <button
                  type="button"
                  onClick={() => setActiveCamIndex(null)}
                  className="p-2 min-w-[40px] min-h-[40px] rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer flex items-center justify-center"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="relative w-full aspect-video max-h-[75dvh] rounded-xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
              {modalMode === 'player' && activeCam.embedUrl ? (
                <iframe
                  key={activeCam.id}
                  src={activeCam.embedUrl}
                  title={`Webcam ${activeCam.commune}`}
                  className="w-full h-full border-0"
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="no-referrer"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
                />
              ) : (
                <img
                  src={resolveSrc(activeCam)}
                  alt={`Webcam plein écran ${activeCam.commune}`}
                  referrerPolicy="no-referrer"
                  onError={() => advanceStage(activeCam.id)}
                  className="w-full h-full object-contain"
                />
              )}

              {visibleItems.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Webcam précédente"
                    onClick={() =>
                      setActiveCamIndex((prev) =>
                        prev === null ? null : (prev - 1 + visibleItems.length) % visibleItems.length
                      )
                    }
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-2.5 min-w-[44px] min-h-[44px] rounded-full bg-slate-950/75 hover:bg-slate-950 text-white border border-white/15 cursor-pointer flex items-center justify-center"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Webcam suivante"
                    onClick={() =>
                      setActiveCamIndex((prev) =>
                        prev === null ? null : (prev + 1) % visibleItems.length
                      )
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 min-w-[44px] min-h-[44px] rounded-full bg-slate-950/75 hover:bg-slate-950 text-white border border-white/15 cursor-pointer flex items-center justify-center"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
