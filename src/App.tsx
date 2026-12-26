import React, { useState, useEffect, useLayoutEffect, useRef, Suspense } from 'react';
import { 
  Sun, 
  Map, 
  FileText, 
  CloudRain, 
  Globe, 
  Clock, 
  Split, 
  ShieldAlert, 
  ChevronLeft, 
  ChevronRight, 
  Sliders, 
  Layers, 
  Gauge,
  BellRing,
  Sparkles,
  BarChart3,
  Navigation,
  Trophy,
  MessageSquare,
  Send,
  Hash,
  Film,
  Mountain,
  ThermometerSnowflake,
  Cloud,
  History,
  Compass,
  Radio,
  Camera
} from 'lucide-react';
import { LocationPoint, CurrentWeather, HourlyForecast, DailyForecast, ClimateAnomaly } from './types/weather';
import { FRENCH_STATIONS } from './data/frenchStations';
import { fetchWeatherData, getLocalityFromCoordinates, getFallbackWeatherData } from './services/openMeteoService';
import { getRichWeatherInfo } from './utils/weatherIcons';
import { Header } from './components/Header';
import { LocalitySearchModal } from './components/LocalitySearchModal';
import { RealtimeView } from './views/RealtimeView';
import { ThirtyDayDailyForecastCard } from './components/ThirtyDayDailyForecastCard';
import { ShortTermMultiModelEnsembleCard } from './components/ShortTermMultiModelEnsembleCard';
import { FloatingWeatherBubble } from './components/FloatingWeatherBubble';
import { applyCorrectionToWeather, subscribeToContradictions } from './services/liveContradictionService';
import { PWAInstallNotificationBanner } from './components/PWAInstallNotificationBanner';
import { AtmosphereBackground } from './components/AtmosphereBackground';
import { AtmosphereSelectorModal } from './components/AtmosphereSelectorModal';
import { BottomNavigationDock, NavTabId } from './components/BottomNavigationDock';
import { DesktopLeftSidebar } from './components/DesktopLeftSidebar';
import { TimeOfDay, Season, AtmosphereMode } from './types/atmosphere';
import { calculateTimeOfDay, calculateSeason, getAtmosphereTheme, isChristmasEventActive, setChristmasEventOverride } from './utils/atmosphereTheme';
import { FranceMapView } from './views/FranceMapView';
import { UserWeatherReportModal } from './components/UserWeatherReportModal';
import { WeatherNotificationCenterModal } from './components/WeatherNotificationCenterModal';
import { evaluateLiveThreatAndAlerts } from './services/notificationService';
import { RecalibrationState, getActiveRecalibration, clearActiveRecalibration, applyDirectTemperatureOffset } from './services/userObservationService';
import { WinterSnowObservatoryCard } from './components/WinterSnowObservatoryCard';
import { FrostAndColdObservatoryCard } from './components/FrostAndColdObservatoryCard';
import { HomePage } from './views/HomePage';
import { DirectAlertBanner } from './components/DirectAlertBanner';
import { AdminAnnouncementBanner } from './components/AdminAnnouncementBanner';
import type { TerritorySectionId } from './views/TerritoriesAndNatureHubView';
import { LegalAndPrivacyModal } from './components/LegalAndPrivacyModal';
import { PseudoModal } from './components/PseudoModal';
import { PageBlockCustomizerModal } from './components/PageBlockCustomizerModal';
import { ensurePlayerProfileRestored } from './services/competitiveGameService';
import { isAdminAuthenticated } from './services/cloudflareD1Service';
import { isPageVisible } from './services/displayPreferencesService';
import { UpdateNotificationPrompt } from './components/UpdateNotificationPrompt';
import { BottomIconCarousel } from './components/BottomIconCarousel';
import { DynamicWeatherAffiliateBanner } from './components/DynamicWeatherAffiliateBanner';
import { AffiliateStoreFooter } from './components/AffiliateStoreFooter';
import { SeoPageGuideCard } from './components/SeoPageGuideCard';
import { SeoHead } from './components/SeoHead';
import { updateDocumentSeo, updateDocumentSeoForStation, setNotFoundSeo } from './utils/seoVerification';
import {
  getTabIdForPath,
  getSeoDataForPath,
  getPathForTabId,
  getMajorCityConfigFromPath,
  getMajorCityPathForStationId,
  stripLocalePrefix,
  buildLocalizedPath,
  isValidSeoPath,
  THEMATIC_URL_ALIASES,
  MAJOR_FRENCH_CITY_SEO_LIST,
} from './seo/pagesSeoData';
import { getActiveSiteLocale, getNativeSiteLanguage } from './i18n/siteTranslations';
import { sendHeartbeatAndFetchStats, notifyVisitorLeave } from './services/siteStatsService';
import { PWASplashScreen } from './components/PWASplashScreen';
import { isLaunchedFromAndroidApk } from './utils/apkDetection';
import { FourteenDayDetailedTrendsCard } from './components/FourteenDayDetailedTrendsCard';
import { WorldWebcamsView } from './views/WorldWebcamsView';

function isDynamicImportError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk \d+ failed/i.test(msg);
}

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (!isDynamicImportError(err) || attempt === retries) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
      }
    }
    throw lastError;
  });
}

const SmartwatchRoundView = lazyWithRetry(() => import('./components/SmartwatchRoundView').then((m) => ({ default: m.SmartwatchRoundView })));
const DossierExportModal = lazyWithRetry(() => import('./components/DossierExportModal').then((m) => ({ default: m.DossierExportModal })));
const MultiStationComparatorModal = lazyWithRetry(() => import('./components/MultiStationComparatorModal').then((m) => ({ default: m.MultiStationComparatorModal })));
const GigaRadarView = lazyWithRetry(() => import('./views/GigaRadarView').then((m) => ({ default: m.GigaRadarView })));
const GigaBulletinView = lazyWithRetry(() => import('./views/GigaBulletinView').then((m) => ({ default: m.GigaBulletinView })));
const SeasonalEightMonthTrendsCard = lazyWithRetry(() => import('./components/SeasonalEightMonthTrendsCard').then((m) => ({ default: m.SeasonalEightMonthTrendsCard })));
const MultiDayVigilanceMatrixCard = lazyWithRetry(() => import('./components/MultiDayVigilanceMatrixCard').then((m) => ({ default: m.MultiDayVigilanceMatrixCard })));
const InstallAppModal = lazyWithRetry(() => import('./components/InstallAppModal').then((m) => ({ default: m.InstallAppModal })));
const CloudNephologyObservatoryCard = lazyWithRetry(() => import('./components/CloudNephologyObservatoryCard').then((m) => ({ default: m.CloudNephologyObservatoryCard })));
const HistoricalTrendsAndRealtimeView = lazyWithRetry(() => import('./views/HistoricalTrendsAndRealtimeView').then((m) => ({ default: m.HistoricalTrendsAndRealtimeView })));
const WorldDisastersView = lazyWithRetry(() => import('./views/WorldDisastersView').then((m) => ({ default: m.WorldDisastersView })));
const CompetitiveGamingView = lazyWithRetry(() => import('./views/CompetitiveGamingView').then((m) => ({ default: m.CompetitiveGamingView })));
const DiscussionGroupView = lazyWithRetry(() => import('./views/DiscussionGroupView').then((m) => ({ default: m.DiscussionGroupView })));
const TerritoriesAndNatureHubView = lazyWithRetry(() => import('./views/TerritoriesAndNatureHubView').then((m) => ({ default: m.TerritoriesAndNatureHubView })));
const SkyMapView = lazyWithRetry(() => import('./views/SkyMapView').then((m) => ({ default: m.SkyMapView })));
const AdminPanelModal = lazyWithRetry(() => import('./components/AdminPanelModal').then((m) => ({ default: m.AdminPanelModal })));
const CommunityWeatherMap = lazyWithRetry(() => import('./components/CommunityWeatherMap').then((m) => ({ default: m.CommunityWeatherMap })));
const CertifiedLiveSiteStatsCard = lazyWithRetry(() => import('./components/CertifiedLiveSiteStatsCard').then((m) => ({ default: m.CertifiedLiveSiteStatsCard })));
const ShareAndQrCodeModal = lazyWithRetry(() => import('./components/ShareAndQrCodeModal').then((m) => ({ default: m.ShareAndQrCodeModal })));
import type { EuropeanMountainRegion } from './services/mountainWeatherService';

const LazyViewFallback = () => (
  <div className="flex flex-col items-center justify-center py-20">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
    <p className="mt-3 text-xs font-bold text-slate-400">Chargement de l'observatoire...</p>
  </div>
);

interface ViewErrorBoundaryProps {
  children: React.ReactNode;
  onReset: () => void;
}

interface ViewErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class ViewErrorBoundary extends React.Component<ViewErrorBoundaryProps, ViewErrorBoundaryState> {
  constructor(props: ViewErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ViewErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Erreur inattendue lors de l’affichage' };
  }

  componentDidCatch(error: Error) {
    console.error('ViewErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl border border-slate-700/70 bg-slate-900/95 p-6 text-slate-100 shadow-xl my-4">
          <h2 className="text-lg font-black text-amber-300">Affichage momentanément interrompu</h2>
          <p className="mt-1 text-sm text-slate-300">{this.state.message}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (isDynamicImportError(this.state.message)) {
                  window.location.reload();
                  return;
                }
                this.setState({ hasError: false, message: '' });
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
            >
              Recharger la page
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onReset();
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-600 cursor-pointer"
            >
              Retour à l’accueil Direct
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function isStandaloneAppHtmlPath(rawPathname: string): boolean {
  const lower = (rawPathname || '').toLowerCase().split('?')[0].split('#')[0];
  return (
    lower === '/transports-3d.html' ||
    lower === '/transports-3d' ||
    lower === '/transports' ||
    lower === '/en/transports-3d.html' ||
    lower === '/en/transports-3d' ||
    lower === '/en/transports'
  );
}

function checkIs404Path(rawPathname: string): boolean {
  if (isStandaloneAppHtmlPath(rawPathname)) return false;
  const lower = (rawPathname || '').toLowerCase().split('?')[0].split('#')[0];
  if (lower === '/tendances-14-jours.html' || lower === '/tendances-14-jours') return false;
  const { path } = stripLocalePrefix(rawPathname || '/');
  if (path === '/skymap' || THEMATIC_URL_ALIASES[path]) return false;
  if (rawPathname.includes('.') && !rawPathname.endsWith('.html')) return false;
  return !isValidSeoPath(rawPathname);
}

function WeatherApp() {
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const lower = window.location.pathname.toLowerCase();
      if (lower === '/tendances-14-jours.html' || lower === '/tendances-14-jours') {
        window.location.replace('/14-jours' + window.location.search + window.location.hash);
        return;
      }
      if (isStandaloneAppHtmlPath(window.location.pathname)) {
        window.location.replace('/transports-3d.html' + window.location.search + window.location.hash);
        return;
      }
      const { locale, path } = stripLocalePrefix(window.location.pathname);
      if (path === '/skymap' || path === '/skymap3d' || path === '/carte-3d' || path === '/ciel-3d') {
        window.location.replace(buildLocalizedPath('/skymap', locale) + window.location.hash);
      }
    }
  }, []);

  const [notFoundRoute, setNotFoundRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return checkIs404Path(window.location.pathname);
  });

  const [currentStation, setCurrentStation] = useState<LocationPoint>(() => {
    try {
      if (typeof window !== 'undefined') {
        const urlParams = new URLSearchParams(window.location.search);
        const queryCity = urlParams.get('ville') || urlParams.get('q') || urlParams.get('city') || urlParams.get('station');
        if (queryCity) {
          const matchByQuery = FRENCH_STATIONS.find((s) => 
            s.name.toLowerCase().includes(queryCity.toLowerCase()) || 
            s.id.toLowerCase().includes(queryCity.toLowerCase())
          );
          if (matchByQuery) return matchByQuery;
        }

        const cityCfg = getMajorCityConfigFromPath(window.location.pathname);
        if (cityCfg) {
          const matched = FRENCH_STATIONS.find((s) => s.id === cityCfg.stationId);
          if (matched) {
            return { ...matched, name: cityCfg.cityName, postalCode: cityCfg.postalCode || matched.postalCode };
          }
          return {
            id: cityCfg.stationId || cityCfg.slug,
            name: cityCfg.cityName,
            department: cityCfg.department,
            region: cityCfg.region,
            latitude: cityCfg.latitude,
            longitude: cityCfg.longitude,
            altitude: cityCfg.altitude,
            climateZone: cityCfg.climateZone,
            allTimeRecordMax: cityCfg.recordMax,
            allTimeRecordMin: cityCfg.recordMin,
            allTimeRecordRain24h: cityCfg.recordRain24h,
            postalCode: cityCfg.postalCode,
          };
        }
      }
      const saved = localStorage.getItem('instant_meteo_last_station') || localStorage.getItem('climafrance_last_selected_locality');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.name && parsed.latitude && parsed.longitude) {
          return parsed;
        }
      }
      const recents = localStorage.getItem('climafrance_recent_localities');
      if (recents) {
        const parsedList = JSON.parse(recents);
        if (Array.isArray(parsedList) && parsedList.length > 0 && parsedList[0]?.name) {
          return parsedList[0];
        }
      }
    } catch (e) {
      console.warn("Failed to load persisted station:", e);
    }
    return FRENCH_STATIONS[0];
  });
  const initialFallbackRef = useRef(getFallbackWeatherData(currentStation));
  const [weather, setWeather] = useState<CurrentWeather | null>(() => initialFallbackRef.current.current);
  const rawWeatherRef = useRef<CurrentWeather | null>(initialFallbackRef.current.current);
  const [hourly, setHourly] = useState<HourlyForecast[]>(() => initialFallbackRef.current.hourly);
  const [daily, setDaily] = useState<DailyForecast[]>(() => initialFallbackRef.current.daily);
  const [anomaly, setAnomaly] = useState<ClimateAnomaly | null>(() => initialFallbackRef.current.anomaly);

  // Écoute dynamique des contradictions & régénérations haute intensité
  useEffect(() => {
    const unsubscribe = subscribeToContradictions(() => {
      if (rawWeatherRef.current && currentStation) {
        const { weather: rectified } = applyCorrectionToWeather(currentStation.id, rawWeatherRef.current);
        setWeather(rectified);
      }
    });
    return unsubscribe;
  }, [currentStation]);

  const getTerritorySectionFromPath = (rawPathname: string): TerritorySectionId => {
    const { path: clean } = stripLocalePrefix(rawPathname || '/');
    if (['/plages', '/plage', '/littoral', '/mer', '/marees', '/meteo-des-plages'].includes(clean)) {
      return 'beaches';
    }
    if (['/secheresse-incendie', '/vigi-secheresse-incendie', '/secheresse', '/incendie', '/feux', '/qualite-air', '/risque-incendie-secheresse'].includes(clean)) {
      return 'droughtFire';
    }
    if (['/cours-d-eau', '/vigicrues', '/crues', '/rivieres'].includes(clean)) {
      return 'watercourses';
    }
    return 'mountain';
  };

  const getMountainRegionFromPath = (rawPathname: string): 'ALL' | 'LOCAL' | EuropeanMountainRegion | undefined => {
    const { path: clean } = stripLocalePrefix(rawPathname || '/');
    if (clean === '/risque-avalanche-alpes') return 'FRANCE_ALPES_NORD';
    if (clean === '/enneigement-pyrenees') return 'FRANCE_PYRENEES';
    return undefined;
  };

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [territorySection, setTerritorySection] = useState<TerritorySectionId>(() => {
    if (typeof window !== 'undefined') {
      return getTerritorySectionFromPath(window.location.pathname);
    }
    return 'mountain';
  });
  const [mountainRegionPreset, setMountainRegionPreset] = useState<'ALL' | 'LOCAL' | EuropeanMountainRegion | undefined>(() => {
    if (typeof window !== 'undefined') {
      return getMountainRegionFromPath(window.location.pathname);
    }
    return undefined;
  });
  const [activeTab, setActiveTab] = useState<NavTabId>(() => {
    if (typeof window !== 'undefined') {
      const tabFromPath = getTabIdForPath(window.location.pathname) as NavTabId;
      if (tabFromPath) return tabFromPath;
    }
    return 'realtime';
  });

  const handleNavigateTab = (tab: string) => {
    setNotFoundRoute(false);
    if (tab === 'skymap') {
      window.location.href = buildLocalizedPath('/skymap', getActiveSiteLocale());
      return;
    }
    if (tab === 'transports3d') {
      window.location.href = buildLocalizedPath('/transports-3d', getActiveSiteLocale());
      return;
    }
    if (tab === 'mountain' || tab === 'beaches' || tab === 'droughtFire' || tab === 'watercourses') {
      setTerritorySection(tab);
      setActiveTab('natureTerritories');
      return;
    }
    setActiveTab(tab as NavTabId);
  };

  const [currentPath, setCurrentPath] = useState<string>(() => {
    return typeof window !== 'undefined' ? window.location.pathname : '/';
  });

  const scrollToTopInstant = () => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

  const prevTabForScrollRef = useRef<NavTabId>(activeTab);
  useLayoutEffect(() => {
    if (prevTabForScrollRef.current !== activeTab) {
      prevTabForScrollRef.current = activeTab;
      scrollToTopInstant();
      const rafId = window.requestAnimationFrame(() => scrollToTopInstant());
      const timerId = window.setTimeout(() => scrollToTopInstant(), 60);
      return () => {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
      };
    }
  }, [activeTab]);

  // Synchronisation SEO DOM dynamique & auto-référentielle lors des changements de page et de commune
  useEffect(() => {
    if (notFoundRoute) {
      if (typeof window !== 'undefined') {
        setNotFoundSeo(window.location.pathname);
        setCurrentPath(window.location.pathname);
      }
      return;
    }
    if (activeTab === 'skymap') {
      window.location.replace(buildLocalizedPath('/skymap', getActiveSiteLocale()));
      return;
    }
    if (activeTab === 'realtime') {
      updateDocumentSeoForStation(currentStation, false);
    } else {
      updateDocumentSeo(activeTab, true);
    }
    if (typeof window !== 'undefined') {
      setCurrentPath(window.location.pathname);
    }
  }, [activeTab, currentStation, notFoundRoute]);

  useEffect(() => {
    const syncFromPath = (p: string) => {
      setCurrentPath(p);
      if (checkIs404Path(p)) {
        setNotFoundRoute(true);
        setNotFoundSeo(p);
        return;
      }
      setNotFoundRoute(false);

      const cityCfg = getMajorCityConfigFromPath(p);
      if (cityCfg) {
        const matched = FRENCH_STATIONS.find((s) => s.id === cityCfg.stationId);
        const st: LocationPoint = matched
          ? { ...matched, name: cityCfg.cityName, postalCode: cityCfg.postalCode || matched.postalCode }
          : {
              id: cityCfg.stationId || cityCfg.slug,
              name: cityCfg.cityName,
              department: cityCfg.department,
              region: cityCfg.region,
              latitude: cityCfg.latitude,
              longitude: cityCfg.longitude,
              altitude: cityCfg.altitude,
              climateZone: cityCfg.climateZone,
              allTimeRecordMax: cityCfg.recordMax,
              allTimeRecordMin: cityCfg.recordMin,
              allTimeRecordRain24h: cityCfg.recordRain24h,
              postalCode: cityCfg.postalCode,
            };
        setCurrentStation(st);
        setActiveTab('realtime');
        updateDocumentSeoForStation(st, false);
        return;
      }

      const tabFromPath = getTabIdForPath(p) as NavTabId;
      if (tabFromPath) {
        if (tabFromPath === 'natureTerritories') {
          setTerritorySection(getTerritorySectionFromPath(p));
          setMountainRegionPreset(getMountainRegionFromPath(p));
        }
        setActiveTab(tabFromPath);
        if (tabFromPath === 'realtime') {
          updateDocumentSeo(p, false);
        } else {
          updateDocumentSeo(tabFromPath, false);
        }
      }
    };

    const handlePopState = () => {
      if (typeof window !== 'undefined') {
        syncFromPath(window.location.pathname);
      }
    };
    const handlePathChange = (e: Event) => {
      const custom = e as CustomEvent<{ path?: string }>;
      if (custom.detail?.path) {
        syncFromPath(custom.detail.path);
      } else if (typeof window !== 'undefined') {
        syncFromPath(window.location.pathname);
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('instant_meteo_path_change', handlePathChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('instant_meteo_path_change', handlePathChange);
    };
  }, []);
  const [seniorMode, setSeniorMode] = useState<boolean>(false);
  // Mode Simplifié par défaut pour les nouveaux visiteurs (vue épurée essentielle)
  // avec option de passer en Mode Complet (Expert) mémorisée localement
  const [simplifiedMode, setSimplifiedMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('instant_meteo_simplified_mode');
      if (saved !== null) {
        return saved === 'true';
      }
    } catch (_) {}
    return true; // Défaut pour nouveaux visiteurs : mode simplifié épuré
  });

  const handleToggleSimplifiedMode = () => {
    setSimplifiedMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('instant_meteo_simplified_mode', String(next));
      } catch (_) {}
      return next;
    });
  };

  const [tempUnit, setTempUnit] = useState<'C' | 'F'>('C');
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('instant_meteo_theme_mode');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (_) {}
    return 'dark'; // Mode noir par défaut sur l'ensemble du site
  });

  const handleToggleThemeMode = () => {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('instant_meteo_theme_mode', next);
      } catch (_) {}
      return next;
    });
  };

  // Mode Montre Connectée Ronde (Wear OS / Pixel Watch / Galaxy Watch)
  const [isWatchMode, setIsWatchMode] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined') {
        if (window.matchMedia && window.matchMedia('(shape: round)').matches) return true;
        if (window.innerWidth <= 420 && window.innerHeight <= 420 && Math.abs(window.innerWidth - window.innerHeight) <= 30) return true;
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('watch') === 'true' || urlParams.get('round') === 'true') return true;
        const saved = localStorage.getItem('instant_meteo_watch_mode');
        if (saved !== null) return saved === 'true';
      }
    } catch (_) {}
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const roundQuery = window.matchMedia('(shape: round)');
    const handleRoundChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsWatchMode(true);
      }
    };
    try {
      roundQuery.addEventListener('change', handleRoundChange);
    } catch (_) {
      try {
        (roundQuery as any).addListener(handleRoundChange);
      } catch (_) {}
    }
    return () => {
      try {
        roundQuery.removeEventListener('change', handleRoundChange);
      } catch (_) {
        try {
          (roundQuery as any).removeListener(handleRoundChange);
        } catch (_) {}
      }
    };
  }, []);

  const handleToggleWatchMode = () => {
    setIsWatchMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('instant_meteo_watch_mode', String(next));
      } catch (_) {}
      return next;
    });
  };

  useEffect(() => {
    if (themeMode === 'light') {
      document.documentElement.classList.add('theme-light');
      document.documentElement.classList.remove('dark');
      document.body.classList.add('theme-light');
      document.body.classList.remove('dark');
      document.body.style.backgroundColor = '#f1f5f9';
      document.body.style.color = '#0f172a';
    } else {
      document.documentElement.classList.remove('theme-light');
      document.documentElement.classList.add('dark');
      document.body.classList.remove('theme-light');
      document.body.classList.add('dark');
      document.body.style.backgroundColor = '#020617';
      document.body.style.color = '#f8fafc';
    }
  }, [themeMode]);
  const [isDossierModalOpen, setIsDossierModalOpen] = useState<boolean>(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState<boolean>(false);
  const [isComparatorModalOpen, setIsComparatorModalOpen] = useState<boolean>(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('install') === 'pwa'
  );
  const [isAtmosphereModalOpen, setIsAtmosphereModalOpen] = useState<boolean>(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState<boolean>(false);
  const [isPseudoModalOpen, setIsPseudoModalOpen] = useState<boolean>(false);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState<boolean>(false);
  const [isPageBlockCustomizerOpen, setIsPageBlockCustomizerOpen] = useState<boolean>(false);
  const [isStatsModalOpen, setIsStatsModalOpen] = useState<boolean>(false);
  const [isLegalModalOpen, setIsLegalModalOpen] = useState<boolean>(false);
  const [legalModalTab, setLegalModalTab] = useState<'privacy' | 'cgu' | 'mentions' | 'sources' | 'rgpd' | 'contact'>('privacy');
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [shareModalTab, setShareModalTab] = useState<'share' | 'qrcode'>('share');
  const [isAdmin, setIsAdmin] = useState<boolean>(() => isAdminAuthenticated());

  // Télémétrie de présence temps réel globale (Fréquentation certifiée)
  useEffect(() => {
    // 1. Premier heartbeat immédiat à l'arrivée
    sendHeartbeatAndFetchStats().catch(() => {});

    // 2. Heartbeat toutes les 8s pour certifier la présence en direct
    const statsInterval = setInterval(() => {
      sendHeartbeatAndFetchStats().catch(() => {});
    }, 8000);

    // 3. Départ immédiat sur fermeture ou changement de page
    const handleLeave = () => {
      notifyVisitorLeave();
    };

    window.addEventListener('beforeunload', handleLeave);
    window.addEventListener('pagehide', handleLeave);

    return () => {
      clearInterval(statsInterval);
      window.removeEventListener('beforeunload', handleLeave);
      window.removeEventListener('pagehide', handleLeave);
      notifyVisitorLeave();
    };
  }, []);

  useEffect(() => {
    ensurePlayerProfileRestored();
    const syncAdminSession = () => {
      setIsAdmin(isAdminAuthenticated());
    };
    window.addEventListener('instant_meteo_admin_session_changed', syncAdminSession);
    return () => window.removeEventListener('instant_meteo_admin_session_changed', syncAdminSession);
  }, []);

  // Écoute de l'événement universel pour ouvrir le modal de partage ou QR code
  useEffect(() => {
    const handleOpenShare = (e: any) => {
      setShareModalTab(e?.detail?.tab === 'qrcode' ? 'qrcode' : 'share');
      setIsShareModalOpen(true);
    };
    window.addEventListener('instant_meteo_open_share', handleOpenShare);
    return () => window.removeEventListener('instant_meteo_open_share', handleOpenShare);
  }, []);

  const [activeRecalibration, setActiveRecalibration] = useState<RecalibrationState | null>(() => getActiveRecalibration());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showFloatingBubble, setShowFloatingBubble] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('instant_meteo_bubble_active');
      return saved !== null ? saved === 'true' : true;
    } catch (e) {
      return true;
    }
  });

  const handleToggleFloatingBubble = () => {
    setShowFloatingBubble((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('instant_meteo_bubble_active', String(next));
      } catch (e) {}
      return next;
    });
  };

  // Live Threat Evaluation & Selective Alert Engine
  const liveThreat = evaluateLiveThreatAndAlerts(currentStation, weather, hourly, daily);
  const activeAlertCount = liveThreat.activeAlerts.length;

  // Atmosphere dynamic background state
  const [atmosphereMode, setAtmosphereMode] = useState<AtmosphereMode>('AUTO');
  const [selectedTimeOfDay, setSelectedTimeOfDay] = useState<TimeOfDay>('DAY');
  const [selectedSeason, setSelectedSeason] = useState<Season>('SUMMER');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('ALL');
  const [atmosphereEventTrigger, setAtmosphereEventTrigger] = useState<number>(0);

  // Compute live auto time of day and season based on station position & real clock
  const autoTimeOfDay = calculateTimeOfDay(new Date(), currentStation.latitude, currentStation.longitude);
  const autoSeason = calculateSeason(new Date(), currentStation.latitude);

  const effectiveTimeOfDay = atmosphereMode === 'AUTO' ? autoTimeOfDay : selectedTimeOfDay;
  const effectiveSeason = atmosphereMode === 'AUTO' ? autoSeason : selectedSeason;
  // theme computation is reactive to atmosphereEventTrigger and live weather conditions
  const currentTheme = getAtmosphereTheme(
    effectiveTimeOfDay, 
    effectiveSeason, 
    false, 
    atmosphereMode === 'AUTO' && weather ? {
      weatherCode: weather.weatherCode,
      precipitation: weather.precipitation,
      temperature: weather.temperature,
      thunderstormRisk: weather.thunderstormAnalysis?.globalStormRiskScore,
      cloudCover: weather.synopticConditions?.cloudCoverTotalPct,
      isDay: weather.isDay
    } : undefined
  );
  const isChristmasActive = isChristmasEventActive();

  const handleTriggerSecretCode = (code: string): boolean => {
    const cleanCode = code.trim().toLowerCase();
    if (cleanCode === 'admin') {
      setIsAdminPanelOpen(true);
      return true;
    }
    if (cleanCode === 'noel' || cleanCode === 'christmas') {
      setChristmasEventOverride('noel');
      setAtmosphereEventTrigger((prev) => prev + 1);
      return true;
    }
    if (
      cleanCode === 'clear' ||
      cleanCode === 'reset' ||
      cleanCode === 'off' ||
      cleanCode === 'stop' ||
      cleanCode === 'desactiver' ||
      cleanCode === 'désactiver' ||
      cleanCode === 'effacer'
    ) {
      setChristmasEventOverride('clear');
      setAtmosphereEventTrigger((prev) => prev + 1);
      return true;
    }
    return false;
  };

  // Fullscreen state listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch((err) => {
          console.log('Fullscreen error:', err);
        });
      } else if ((document.documentElement as any).webkitRequestFullscreen) {
        (document.documentElement as any).webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if ((document as any).webkitExitFullscreen) {
        (document as any).webkitExitFullscreen();
      }
    }
  };

  // Auto-refresh 3-Tier Multi-Cadence Engine:
  // 1. < 24h Prévisions & Live Obs : Continu (60s loop)
  // 2. Vigilances & 24h à 14 jours : 5 min (300s loop)
  // 3. Toutes les autres (> 14j, 30j, Climat AR6, ENSO) : 30 min (1800s loop)
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string>('');
  const [isUsingCachedData, setIsUsingCachedData] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [cachedAtTime, setCachedAtTime] = useState<string>('');
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(true);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(300); // 5 min (300s) default cadence
  const [nextRefreshSeconds, setNextRefreshSeconds] = useState<number>(300);
  const [vigilanceRefreshSeconds, setVigilanceRefreshSeconds] = useState<number>(300); // 5 min (300s)
  const [macroRefreshSeconds, setMacroRefreshSeconds] = useState<number>(1800); // 30 min (1800s)

  // Automatic and Manual High-Precision GPS Geolocation
  const handleLocateGps = () => {
    if (typeof window !== 'undefined' && navigator.geolocation) {
      setIsLoading(true);
      const applyGeoPosition = async (position: GeolocationPosition) => {
        const userLat = position.coords.latitude;
        const userLon = position.coords.longitude;

        try {
          const preciseLocality = await getLocalityFromCoordinates(userLat, userLon);
          if (preciseLocality && preciseLocality.name) {
            setCurrentStation(preciseLocality);
            return;
          }
        } catch (geoErr) {
          console.warn("High-precision reverse geocoding error, falling back:", geoErr);
        }

        let closest = FRENCH_STATIONS[0];
        let minDistance = Number.MAX_VALUE;

        FRENCH_STATIONS.forEach((st) => {
          const dLat = st.latitude - userLat;
          const dLon = st.longitude - userLon;
          const dist = Math.sqrt(dLat * dLat + dLon * dLon);
          if (dist < minDistance) {
            minDistance = dist;
            closest = st;
          }
        });

        const fallbackStation: LocationPoint = {
          id: `gps-${userLat.toFixed(4)}-${userLon.toFixed(4)}`,
          name: `Position (${userLat.toFixed(2)}°, ${userLon.toFixed(2)}°)`,
          department: closest.department,
          region: closest.region,
          latitude: Number(userLat.toFixed(4)),
          longitude: Number(userLon.toFixed(4)),
          altitude: closest.altitude || 150,
          climateZone: closest.climateZone || 'Tempéré',
          allTimeRecordMax: closest.allTimeRecordMax || 40.5,
          allTimeRecordMin: closest.allTimeRecordMin || -15.0,
          allTimeRecordRain24h: closest.allTimeRecordRain24h || 75.0,
          isMountain: closest.altitude ? closest.altitude >= 800 : false
        };
        setCurrentStation(fallbackStation);
      };

      const isApk = isLaunchedFromAndroidApk();
      navigator.geolocation.getCurrentPosition(
        applyGeoPosition,
        (err) => {
          if (err.code !== 1) {
            navigator.geolocation.getCurrentPosition(
              applyGeoPosition,
              (err2) => {
                console.log("GPS geolocation fallback to default station:", err2.message);
                setIsLoading(false);
              },
              { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
            );
            return;
          }
          console.log("GPS geolocation permission denied:", err.message);
          setIsLoading(false);
        },
        { enableHighAccuracy: true, timeout: isApk ? 25000 : 12000, maximumAge: 0 }
      );
    }
  };

  // Load weather when current station changes & persist station selection
  const loadStationData = async (station: LocationPoint, showLoading: boolean = true) => {
    if (showLoading && !weather) setIsLoading(true);
    try {
      const data = await fetchWeatherData(station);

      rawWeatherRef.current = data.current;
      // Applique une éventuelle rectification par régénération haute intensité en cours
      const { weather: rectifiedWeather } = applyCorrectionToWeather(station.id, data.current);

      setWeather(rectifiedWeather);
      setHourly(data.hourly);
      setDaily(data.daily);
      setAnomaly(data.anomaly);

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const shortTimeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      setLastUpdatedTime(timeStr);

      const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (data.isFromCache || isOfflineNow) {
        setIsUsingCachedData(true);
        setCachedAtTime(data.cachedAt || shortTimeStr);
      } else {
        setIsUsingCachedData(false);
        setCachedAtTime(shortTimeStr);
      }

      setNextRefreshSeconds(autoRefreshInterval);
    } catch (err) {
      console.error("Failed to load weather:", err);
      setIsUsingCachedData(true);
    } finally {
      if (showLoading) setIsLoading(false);
    }
  };

  // Surveillance temps réel de la connexion réseau (Gestion du hors-ligne)
  useEffect(() => {
    const handleOffline = () => {
      setIsUsingCachedData(true);
      setCachedAtTime((prev) => prev || new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
    };
    const handleOnline = () => {
      loadStationData(currentStation, false);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [currentStation]);

  const handleSelectStationWithSeo = (st: LocationPoint) => {
    setNotFoundRoute(false);
    setCurrentStation(st);
    if (typeof window !== 'undefined' && activeTab === 'realtime') {
      const locale = getActiveSiteLocale();
      const { path: baseCurrent } = stripLocalePrefix(currentPath);
      const majorCityPath = getMajorCityPathForStationId(st.id, st.name);
      const baseNextPath = majorCityPath || (baseCurrent === '/direct' ? '/direct' : '/');
      const nextPath = buildLocalizedPath(baseNextPath, locale);
      if (window.location.pathname !== nextPath) {
        setCurrentPath(nextPath);
        window.history.pushState(null, '', `${nextPath}${window.location.search || ''}`);
      }
      updateDocumentSeoForStation(st, false);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('instant_meteo_last_station', JSON.stringify(currentStation));
      localStorage.setItem('climafrance_last_selected_locality', JSON.stringify(currentStation));
      
      const recentsStr = localStorage.getItem('climafrance_recent_localities');
      let recentsList: LocationPoint[] = [];
      if (recentsStr) {
        try {
          recentsList = JSON.parse(recentsStr);
        } catch (e) {
          recentsList = [];
        }
      }
      recentsList = [currentStation, ...recentsList.filter(s => s.name !== currentStation.name && s.id !== currentStation.id)].slice(0, 10);
      localStorage.setItem('climafrance_recent_localities', JSON.stringify(recentsList));
    } catch (e) {
      console.warn("Failed to persist currentStation:", e);
    }
    loadStationData(currentStation, true);
  }, [currentStation]);

  // Periodic Auto-refresh 3-Tier Multi-Cadence Timer
  useEffect(() => {
    if (!autoRefreshEnabled) return;

    const timer = setInterval(() => {
      // 1. Cadence < 24h & Temps Réel : En Continu (toutes les 60s)
      setNextRefreshSeconds((prev) => {
        if (prev <= 1) {
          loadStationData(currentStation, false);
          return autoRefreshInterval;
        }
        return prev - 1;
      });

      // 2. Cadence Vigilance & Prévisions 24h à 14 jours : 5 minutes (300s)
      setVigilanceRefreshSeconds((prev) => {
        if (prev <= 1) {
          loadStationData(currentStation, false);
          return 300; // Reset 5 min
        }
        return prev - 1;
      });

      // 3. Cadence Macro > 14 jours, 30 jours : 30 minutes (1800s)
      setMacroRefreshSeconds((prev) => {
        if (prev <= 1) {
          loadStationData(currentStation, false);
          return 1800; // Reset 30 min
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoRefreshEnabled, autoRefreshInterval, currentStation, weather, anomaly]);

  const handleRefresh = () => {
    loadStationData(currentStation, true);
    setNextRefreshSeconds(autoRefreshInterval);
    setVigilanceRefreshSeconds(300);
    setMacroRefreshSeconds(1800);
  };

  const handleClearRecalibration = () => {
    clearActiveRecalibration();
    setActiveRecalibration(null);
    loadStationData(currentStation, false);
  };

  const handleApplyDirectOffset = (offset: number) => {
    applyDirectTemperatureOffset(currentStation.id, currentStation.name, offset);
    setActiveRecalibration(getActiveRecalibration());
    loadStationData(currentStation, false);
  };

  const handleResetToDefaultStation = () => {
    const defaultStation = FRENCH_STATIONS[0]; // Paris-Montsouris
    clearActiveRecalibration();
    setActiveRecalibration(null);
    setCurrentStation(defaultStation);
    loadStationData(defaultStation, true);
  };

  const categories = [
    { id: 'ALL', label: 'Toutes les prévisions (13)' },
    { id: 'DIRECT', label: '⚡ Direct, Nuages & Alertes (4)' },
    { id: 'MEDIUM', label: '⏱️ 0 à 14 Jours (2)' },
    { id: 'LONG', label: '📅 30 Jours, 8 Mois & Évolution / Archives (2)' },
    { id: 'MAPS', label: '🗺️ SkyMap 3D, Radar, Montagne & Nature (4)' },
  ];

  const navItems = [
    { id: 'realtime', category: 'DIRECT', label: '1. ⚡ Temps Réel & Observatoire Direct', icon: Sun },
    { id: 'skymap', category: 'MAPS', label: '2. 🗺️ SkyMap 3D — Carte 3D, Ciel & Navigation GPS', icon: Compass, highlight: true },
    { id: 'cloudNephology', category: 'DIRECT', label: '3. ☁️ Observatoire Néphologique & Nuages 48h', icon: Cloud, highlight: true },
    { id: 'vigilance', category: 'DIRECT', label: '4. ⚠️ Vigilances & Alertes Multi-Jours', icon: ShieldAlert, highlight: true },
    { id: 'scenarios14d', category: 'MEDIUM', label: '5. 📊 Tendances & Scénarios 14 Jours', icon: Split, highlight: true },
    { id: 'radar', category: 'MAPS', label: '6. 📡 Radar Précipitations, Feux NASA & Vents', icon: CloudRain, highlight: true },
    { id: 'eightMonths', category: 'LONG', label: '7. 📈 Tendances 8 Mois (Dép / Région / Pays)', icon: Globe, highlight: true },
    { id: 'historicalTrends', category: 'LONG', label: '8. 📈 Évolution 2000, Temps Réel & Archives Météo', icon: History, highlight: true },
    { id: 'worldDisasters', category: 'MAPS', label: '9. 🌍 Atlas des catastrophes — Monde en direct', icon: Radio },
    { id: 'bulletin', category: 'MEDIUM', label: '10. 🇫🇷 Bulletins Prévisions (J+7 & 4 Semaines)', icon: FileText, highlight: true },
    { id: 'competitive', category: 'DIRECT', label: '11. 🏆 Mode Compétitif & Classement', icon: Trophy, highlight: true },
    { id: 'discussionGroup', category: 'DIRECT', label: '12. 💬 Groupe de Discussion & Salon Météo', icon: MessageSquare, highlight: true },
    { id: 'natureTerritories', category: 'MAPS', label: "13. 🏔️ Montagne, Neige, Plage, Mer, Sécheresse & Feux, Cours d'eau", icon: Mountain, highlight: true },
    { id: 'webcams', category: 'DIRECT', label: '14. 📷 Webcams Monde (1 par commune)', icon: Camera, highlight: true },
  ].filter((item) => isPageVisible(item.id));

  // Quick navigation helper
  const currentNavIndex = navItems.findIndex(item => item.id === activeTab);
  const handlePrevTab = () => {
    if (currentNavIndex > 0) {
      setActiveTab(navItems[currentNavIndex - 1].id as any);
    } else {
      setActiveTab(navItems[navItems.length - 1].id as any);
    }
  };
  const handleNextTab = () => {
    if (currentNavIndex < navItems.length - 1) {
      setActiveTab(navItems[currentNavIndex + 1].id as any);
    } else {
      setActiveTab(navItems[0].id as any);
    }
  };

  // Keyboard Shortcuts for Desktop / Computer Users
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      if (
        activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeElement.tagName)
      ) {
        return;
      }

      if (e.key === 'ArrowRight') {
        handleNextTab();
      } else if (e.key === 'ArrowLeft') {
        handlePrevTab();
      } else if (e.key === 's' || e.key === 'S') {
        if (!e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setIsSearchModalOpen(true);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        if (!e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          handleToggleFullscreen();
        }
      } else if (e.key === 'h' || e.key === 'H') {
        if (!e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setActiveTab('realtime');
        }
      } else if (e.key === 'a' || e.key === 'A') {
        if (!e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setIsAtmosphereModalOpen(true);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentNavIndex]);

  useEffect(() => {
    const handleOpenLegal = (e: Event) => {
      const custom = e as CustomEvent<{ tab?: 'privacy' | 'cgu' | 'mentions' | 'sources' | 'rgpd' | 'contact' }>;
      if (custom.detail?.tab) setLegalModalTab(custom.detail.tab);
      setIsLegalModalOpen(true);
    };
    window.addEventListener('instant_meteo_open_legal', handleOpenLegal);
    return () => window.removeEventListener('instant_meteo_open_legal', handleOpenLegal);
  }, []);

  // Mode Bulle Flottante Détachée (Extérieure à l'application / Bureau / Widget)
  const isMiniBubbleMode = typeof window !== 'undefined' && window.location.search.includes('mini_bubble=true');
  if (isMiniBubbleMode && weather) {
    const info = getRichWeatherInfo(weather.weatherCode, weather.isDay ?? true, weather.precipitation, weather.windGust);
    const tempDisp = tempUnit === 'F' ? `${Math.round(weather.temperature * 9/5 + 32)}°F` : `${weather.temperature > 0 ? '+' : ''}${Math.round(weather.temperature * 10) / 10}°C`;

    return (
      <div className="w-screen h-screen bg-[#020617] flex items-center justify-center p-2 text-white select-none overflow-hidden font-sans">
        <div className="w-full h-full rounded-2xl bg-gradient-to-br from-[#0c1424] via-[#071533] to-[#0e2247] border-2 border-sky-400/60 p-3.5 shadow-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-black text-sky-400 truncate">
              <span>📍</span>
              <span className="truncate">{currentStation.name}</span>
            </div>
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-[9px] text-emerald-300 font-black shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>EN DIRECT</span>
            </div>
          </div>
          <div className="flex items-center justify-between my-1">
            <div>
              <div className="text-3xl sm:text-4xl font-black text-white tracking-tight">{tempDisp}</div>
              <div className="text-xs text-slate-300 font-medium truncate max-w-[200px]">{info.shortLabel || weather.weatherDescription}</div>
            </div>
            <div className="text-4xl shrink-0">{info.emoji || '☀️'}</div>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[10px] text-slate-400">
            <span>💨 {weather.windSpeed} km/h • 💧 {weather.precipitation > 0 ? `${weather.precipitation} mm` : `${weather.humidity}% hum.`}</span>
            <button
              onClick={() => window.open('/', '_blank')}
              className="text-sky-400 hover:text-sky-300 font-bold underline cursor-pointer"
            >
              Ouvrir Appli
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isDirectPage = activeTab === 'realtime';

  const nonDirectBg = themeMode === 'light' ? '#eef2f6' : '#020617';

  return (
    <div 
      className={`min-h-screen relative flex flex-col w-full max-w-full overflow-x-clip ${themeMode === 'light' ? 'text-slate-900 theme-light' : 'text-slate-100'} ${!isDirectPage ? (themeMode === 'light' ? 'bg-[#eef2f6]' : 'bg-[#020617]') : ''} ${seniorMode ? 'senior-mode' : ''}`}
      style={!isDirectPage ? { backgroundColor: nonDirectBg } : undefined}
    >
      {/* Atmospheric PWA Startup Splash Screen */}
      <PWASplashScreen />

      {/* Dynamic Canonical URL & Head SEO Synchronization */}
      <SeoHead activeTab={activeTab} currentPath={currentPath} />

      {/* Dynamic Seasonal & Time-of-Day Atmospheric Background (Active on Direct Page, Pure Black on All Other Pages) */}
      <AtmosphereBackground 
        theme={currentTheme} 
        station={currentStation}
        seniorMode={seniorMode}
        isLightMode={themeMode === 'light'}
        isDirectPage={isDirectPage}
      />

      {activeTab === 'skymap' ? (
        <Suspense fallback={<LazyViewFallback />}>
          <SkyMapView
            currentStation={currentStation}
            onSelectStation={handleSelectStationWithSeo}
            isLightMode={themeMode === 'light'}
          />
        </Suspense>
      ) : (
        <>
          <div className="sm:flex flex-1 w-full min-w-0">
            {/* PC-ONLY LEFT SIDEBAR (hidden on phones < 640px) */}
            <DesktopLeftSidebar
              activeTab={activeTab as NavTabId}
              onSelectTab={(tab) => {
                setNotFoundRoute(false);
                if (tab === 'skymap') {
                  window.location.href = buildLocalizedPath('/skymap', getActiveSiteLocale());
                  return;
                }
                if (tab === 'transports3d') {
                  window.location.href = buildLocalizedPath('/transports-3d', getActiveSiteLocale());
                  return;
                }
                setActiveTab(tab);
              }}
              currentStation={currentStation}
              weather={weather}
              tempUnit={tempUnit}
              lastUpdatedTime={lastUpdatedTime}
              activeAlertCount={activeAlertCount}
              currentTheme={currentTheme}
              isLightMode={themeMode === 'light'}
              onToggleThemeMode={handleToggleThemeMode}
              onOpenSearchModal={() => setIsSearchModalOpen(true)}
              onOpenAllPagesModal={() => {
                window.dispatchEvent(new CustomEvent('instant_meteo_open_pages_hub'));
              }}
              onOpenAtmosphereModal={() => setIsAtmosphereModalOpen(true)}
              onSelectStation={handleSelectStationWithSeo}
            />

            {/* RIGHT CONTENT COLUMN (Header + Main + Footer) */}
            <div className="flex-1 min-w-0 flex flex-col">
              {/* Header (masqué sur la page Radar pour affichage plein écran) */}
              {activeTab !== 'radar' && (
                <div className="relative z-30 w-full max-w-full">
                  <Header
          currentStation={currentStation}
          onSelectStation={handleSelectStationWithSeo}
          seniorMode={seniorMode}
          onToggleSeniorMode={() => setSeniorMode(!seniorMode)}
          simplifiedMode={simplifiedMode}
          onToggleSimplifiedMode={handleToggleSimplifiedMode}
          themeMode={themeMode}
          onToggleThemeMode={handleToggleThemeMode}
          isWatchMode={isWatchMode}
          onToggleWatchMode={handleToggleWatchMode}
          onOpenAndroidModal={() => setIsInstallModalOpen(true)}
          onOpenDossierModal={() => setIsDossierModalOpen(true)}
          onOpenSearchModal={() => setIsSearchModalOpen(true)}
          onOpenComparatorModal={() => setIsComparatorModalOpen(true)}
          onOpenAtmosphereModal={() => setIsAtmosphereModalOpen(true)}
          onOpenReportModal={() => setIsReportModalOpen(true)}
          activeRecalibration={activeRecalibration}
          currentTheme={currentTheme}
          onRefresh={handleRefresh}
          onLocateGps={handleLocateGps}
          isGpsActive={currentStation.id.startsWith('gps')}
          isLoading={isLoading}
          tempUnit={tempUnit}
          onToggleUnit={() => setTempUnit(tempUnit === 'C' ? 'F' : 'C')}
          lastUpdatedTime={lastUpdatedTime}
          nextRefreshSeconds={nextRefreshSeconds}
          vigilanceRefreshSeconds={vigilanceRefreshSeconds}
          macroRefreshSeconds={macroRefreshSeconds}
          autoRefreshEnabled={autoRefreshEnabled}
          onToggleAutoRefresh={() => setAutoRefreshEnabled(!autoRefreshEnabled)}
          autoRefreshInterval={autoRefreshInterval}
          onChangeRefreshInterval={(sec) => {
            setAutoRefreshInterval(sec);
            setNextRefreshSeconds(sec);
          }}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onOpenVigilanceTab={() => setActiveTab('vigilance')}
          onOpenNotificationsModal={() => setIsNotificationModalOpen(true)}
          activeAlertCount={activeAlertCount}
          onOpenPageBlockCustomizer={() => setIsPageBlockCustomizerOpen(true)}
          onOpenAdminPanel={() => setIsAdminPanelOpen(true)}
          isAdmin={isAdmin}
          onTriggerSecretCode={handleTriggerSecretCode}
          onOpenRadarTab={() => setActiveTab('radar')}
          onSelectTab={(tabId) => {
            setNotFoundRoute(false);
            if (tabId === 'skymap') {
              window.location.href = buildLocalizedPath('/skymap', getActiveSiteLocale());
              return;
            }
            if (tabId === 'transports3d') {
              window.location.href = buildLocalizedPath('/transports-3d', getActiveSiteLocale());
              return;
            }
            setActiveTab(tabId);
          }}
          showFloatingBubble={showFloatingBubble}
          onToggleFloatingBubble={handleToggleFloatingBubble}
          onOpenStatsModal={() => setIsStatsModalOpen(true)}
          onOpenShareModal={() => {
            setShareModalTab('share');
            setIsShareModalOpen(true);
          }}
        />
                </div>
              )}

      {/* Main Container - Full-screen edge-to-edge on Radar, expansive layout otherwise */}
      <main className={`relative z-20 flex-1 w-full overflow-x-hidden ${
        activeTab === 'radar'
          ? 'max-w-none px-2 sm:px-3 py-2 pb-24 sm:pb-2.5'
          : 'mx-auto max-w-[1920px] px-2 sm:px-4 lg:px-6 xl:px-8 py-1.5 sm:py-2.5 pb-28 sm:pb-10'
      }`}>

        <section className="min-w-0 w-full">
        {/* En-tête sémantique unique H1 propre à chaque URL (conservé dans le DOM pour Google / SEO / SEA) */}
        {(() => {
          const activeRoutePath = getPathForTabId(activeTab, currentPath);
          const activePageSeo = getSeoDataForPath(activeRoutePath, getNativeSiteLanguage());
          return (
            <div className="sr-only">
              <div>
                <h1>
                  {activePageSeo.h1} — Instant Météo France · Météo France · Météo Direct · Instant Meteo
                </h1>
                <p>
                  Bienvenue sur Instant Météo France. Retrouvez les prévisions météo en direct gratuites en données ouvertes pour {currentStation.name} et les communes de France.
                </p>
                <p>
                  {activePageSeo.description}
                </p>
              </div>
              <div>
                <span>📍 {currentStation.name} ({currentStation.altitude ?? 0} m) — Météo {currentStation.name} en direct, radar de pluie haute définition et prévisions 14 jours.</span>
              </div>
            </div>
          );
        })()}

        {/* Flash Announcement Banner from Administrator */}
        <AdminAnnouncementBanner />

        {/* Tab Content / Real 404 screen for unknown paths */}
        {notFoundRoute ? (
          (() => {
            const isEn = getActiveSiteLocale() === 'en';
            const homePath = buildLocalizedPath('/', isEn ? 'en' : 'fr');
            return (
              <div className="mx-auto my-12 max-w-xl rounded-3xl border border-slate-700/80 bg-slate-900/90 p-8 text-center shadow-2xl">
                <p className="text-xs font-black uppercase tracking-widest text-sky-400">
                  {isEn ? 'Instant Weather — 404' : 'Instant Météo — 404'}
                </p>
                <h1 className="mt-2 text-2xl sm:text-3xl font-black text-white">
                  {isEn ? 'Page Not Found (404)' : 'Page introuvable (404)'}
                </h1>
                <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                  {isEn
                    ? `The URL "${currentPath}" does not match any weather section or listed French municipality.`
                    : `L’adresse « ${currentPath} » ne correspond à aucune rubrique ou commune répertoriée sur Instant Météo.`}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setNotFoundRoute(false);
                      setCurrentPath(homePath);
                      setActiveTab('realtime');
                      window.history.pushState(null, '', homePath);
                      updateDocumentSeo(homePath, false);
                      scrollToTopInstant();
                    }}
                    className="rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg transition cursor-pointer"
                  >
                    {isEn ? 'Back to Home' : 'Retour à l’accueil Instant Météo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotFoundRoute(false);
                      setIsSearchModalOpen(true);
                    }}
                    className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-5 py-2.5 text-sm font-bold text-slate-200 transition cursor-pointer"
                  >
                    {isEn ? 'Search a city' : 'Rechercher une commune'}
                  </button>
                </div>
              </div>
            );
          })()
        ) : activeTab === 'scenarios14d' ? (
          <ViewErrorBoundary key={`scenarios14d-${currentStation.id}`} onReset={() => setActiveTab('realtime')}>
            <div id="page-scenarios14d" className="scroll-mt-28 space-y-4 motion-view-enter">
              <Suspense fallback={<LazyViewFallback />}>
                <FourteenDayDetailedTrendsCard
                  station={currentStation}
                  currentTemp={weather?.temperature}
                  currentAnomaly={anomaly?.tempAnomaly}
                  dailyForecasts={daily}
                  currentWeather={weather ?? undefined}
                  seniorMode={seniorMode}
                  tempUnit={tempUnit}
                  simplifiedMode={simplifiedMode}
                  isLightMode={themeMode === 'light'}
                />
              </Suspense>
            </div>
          </ViewErrorBoundary>
        ) : activeTab === 'worldDisasters' ? (
          <ViewErrorBoundary key={`worldDisasters-${currentStation.id}`} onReset={() => setActiveTab('realtime')}>
            <div id="page-worldDisasters" className="scroll-mt-28 space-y-5 motion-view-enter">
              <Suspense fallback={<LazyViewFallback />}>
                <WorldDisastersView
                  station={currentStation}
                  weather={weather}
                  seniorMode={seniorMode}
                  simplifiedMode={simplifiedMode}
                  tempUnit={tempUnit}
                  isLightMode={themeMode === 'light'}
                />
              </Suspense>
            </div>
          </ViewErrorBoundary>
        ) : !weather || !anomaly ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-500 border-t-transparent"></div>
            <p className="mt-4 font-bold text-slate-300">
              Chargement des données météo et radar pour {currentStation.name} ({currentStation.altitude} m)...
            </p>
          </div>
        ) : (
          <ViewErrorBoundary key={`${activeTab}-${currentStation.id}`} onReset={() => setActiveTab('realtime')}>
          <div id={`page-${activeTab}`} key={`${activeTab}-${currentStation.id}`} className="scroll-mt-28 space-y-5 motion-view-enter">
            {/* Offline IndexedDB Status Alert Banner */}
            {isUsingCachedData && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs sm:text-sm shadow-md">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  <span>
                    <strong>Mode Hors-Ligne (Connexion perdue)</strong> — Prévisions météo récupérées depuis le stockage local sécurisé <strong>IndexedDB</strong> {cachedAtTime ? `(enregistrées à ${cachedAtTime})` : ''}.
                  </span>
                </div>
                <button
                  onClick={() => loadStationData(currentStation, true)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-500/50 text-amber-100 text-xs font-bold transition shrink-0 cursor-pointer"
                >
                  Réessayer la synchronisation
                </button>
              </div>
            )}

            {/* Direct on-screen weather alert notification banner (Temps Réel uniquement) */}
            {activeTab === 'realtime' && (
              <DirectAlertBanner
                station={currentStation}
                weather={weather}
                onOpenAlerts={() => setActiveTab('vigilance')}
                seniorMode={seniorMode}
              />
            )}

            {(activeTab === 'realtime' || !['skymap', 'cloudNephology', 'vigilance', 'scenarios14d', 'bulletin', 'eightMonths', 'radar', 'historicalTrends', 'worldDisasters', 'weatherArchive', 'competitive', 'discussionGroup', 'natureTerritories', 'communityReports', 'webcams'].includes(activeTab)) && (
              <div className="space-y-4">
                <RealtimeView
                  station={currentStation}
                  weather={weather}
                  hourly={hourly}
                  daily={daily}
                  anomaly={anomaly}
                  seniorMode={seniorMode}
                  simplifiedMode={simplifiedMode}
                  onToggleSimplifiedMode={handleToggleSimplifiedMode}
                  tempUnit={tempUnit}
                  isUsingCachedData={isUsingCachedData}
                  cachedAt={cachedAtTime}
                  onSelectStation={handleSelectStationWithSeo}
                  onOpenSearchModal={() => setIsSearchModalOpen(true)}
                  onOpenGigaRadar={() => setActiveTab('radar')}
                  onNavigateTab={handleNavigateTab}
                  onLocateGps={handleLocateGps}
                  onOpenInstallModal={() => setIsInstallModalOpen(true)}
                  onToggleFullscreen={handleToggleFullscreen}
                  isFullscreen={isFullscreen}
                  onRecalibrate={handleApplyDirectOffset}
                  onResetRecalibration={handleClearRecalibration}
                  showFloatingBubble={showFloatingBubble}
                  onToggleFloatingBubble={handleToggleFloatingBubble}
                  onWeatherRectified={() => {
                    if (rawWeatherRef.current && currentStation) {
                      const { weather: rectified } = applyCorrectionToWeather(currentStation.id, rawWeatherRef.current);
                      setWeather(rectified);
                    }
                  }}
                />
              </div>
            )}

            {activeTab === 'cloudNephology' && (
              <div className="space-y-6">
                <Suspense fallback={<LazyViewFallback />}>
                  <CloudNephologyObservatoryCard
                    station={currentStation}
                    weather={weather}
                    hourlyForecasts={hourly}
                    seniorMode={seniorMode}
                    tempUnit={tempUnit}
                    simplifiedMode={simplifiedMode}
                  />
                </Suspense>
              </div>
            )}

            {activeTab === 'vigilance' && (
              <div className="space-y-6">
                {/* EN-TÊTE H1 SÉMANTIQUE : CARTE OFFICIELLE DE VIGILANCE */}
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg backdrop-blur-md">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                        <span>Dispositif National de Sécurité Civile &bull; Actualisation 24h/24</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-1">
                        Suivi des risques météorologiques par département ({currentStation.name})
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-3xl leading-relaxed">
                        Suivi en direct des 12 risques météo sur les 101 départements français : orages violents, crues, canicule, grand froid, neige-verglas et vent violent pour <strong>{currentStation.name}</strong> ({currentStation.department}).
                      </p>
                    </div>
                    <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
                      <span className="px-3 py-1 rounded-xl bg-amber-950/80 border border-amber-800 text-xs font-bold text-amber-200">
                        12 Phénomènes Météo-France
                      </span>
                    </div>
                  </div>
                </div>

                <Suspense fallback={<LazyViewFallback />}>
                  <MultiDayVigilanceMatrixCard
                    station={currentStation}
                    currentWeather={weather}
                    hourlyForecasts={hourly}
                    dailyForecasts={daily}
                    seniorMode={seniorMode}
                    simplifiedMode={simplifiedMode}
                  />
                </Suspense>
              </div>
            )}

            {activeTab === 'bulletin' && (
              <Suspense fallback={<LazyViewFallback />}>
                <GigaBulletinView
                  currentStation={currentStation}
                  dailyForecasts={daily}
                  seniorMode={seniorMode}
                  tempUnit={tempUnit}
                />
              </Suspense>
            )}

            {activeTab === 'eightMonths' && (
              <Suspense fallback={<LazyViewFallback />}>
                <SeasonalEightMonthTrendsCard
                  station={currentStation}
                  currentTemp={weather.temperature}
                  currentAnomaly={anomaly.tempAnomaly}
                  seniorMode={seniorMode}
                  tempUnit={tempUnit}
                />
              </Suspense>
            )}

            {activeTab === 'radar' && (
              <Suspense fallback={<LazyViewFallback />}>
                <GigaRadarView
                  currentStation={currentStation}
                  onSelectStation={(st) => setCurrentStation(st)}
                  weather={weather}
                  hourly={hourly}
                  daily={daily}
                  seniorMode={seniorMode}
                  simplifiedMode={simplifiedMode}
                  onOpenSearchModal={() => setIsSearchModalOpen(true)}
                  onNavigateTab={handleNavigateTab}
                />
              </Suspense>
            )}

            {(activeTab === 'historicalTrends' || activeTab === 'weatherArchive') && (
              <Suspense fallback={<LazyViewFallback />}>
                <HistoricalTrendsAndRealtimeView
                  station={currentStation}
                  weather={weather}
                  seniorMode={seniorMode}
                  tempUnit={tempUnit}
                  onOpenSearchModal={() => setIsSearchModalOpen(true)}
                />
              </Suspense>
            )}

            {activeTab === 'competitive' && (
              <Suspense fallback={<LazyViewFallback />}>
                <CompetitiveGamingView
                  currentStation={currentStation}
                  weather={weather}
                  seniorMode={seniorMode}
                  onOpenSearchModal={() => setIsSearchModalOpen(true)}
                  onNavigateToTab={handleNavigateTab}
                  onOpenAdminPanel={() => setIsAdminPanelOpen(true)}
                />
              </Suspense>
            )}

            {activeTab === 'discussionGroup' && (
              <Suspense fallback={<LazyViewFallback />}>
                <DiscussionGroupView
                  station={currentStation}
                  seniorMode={seniorMode}
                  onOpenPseudoModal={() => setIsPseudoModalOpen(true)}
                />
              </Suspense>
            )}

            {activeTab === 'natureTerritories' && (
              <Suspense fallback={<LazyViewFallback />}>
                <TerritoriesAndNatureHubView
                  station={currentStation}
                  weather={weather}
                  isLightMode={themeMode === 'light'}
                  activeSection={territorySection}
                  onSectionChange={setTerritorySection}
                  initialMountainRegion={mountainRegionPreset}
                  onNavigateTab={(tabId) => {
                    setNotFoundRoute(false);
                    setActiveTab(tabId);
                    scrollToTopInstant();
                  }}
                />
              </Suspense>
            )}

            {activeTab === 'webcams' && (
              <Suspense fallback={<LazyViewFallback />}>
                <WorldWebcamsView isLightMode={themeMode === 'light'} />
              </Suspense>
            )}

            {activeTab === 'communityReports' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 p-4 rounded-2xl">
                  <button
                    onClick={() => setActiveTab('competitive')}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition border border-slate-700 cursor-pointer active:scale-95"
                  >
                    <ChevronLeft className="h-4 w-4 text-amber-400" />
                    <span>Retour à l'Arène Compétitive</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveTab('radar')}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600/30 hover:bg-blue-600/50 text-blue-200 text-xs font-bold transition border border-blue-500/40 cursor-pointer"
                    >
                      <Radio className="h-3.5 w-3.5 text-blue-400" />
                      <span>Ouvrir Radar & Pluie</span>
                    </button>
                  </div>
                </div>

                <Suspense fallback={<LazyViewFallback />}>
                  <CommunityWeatherMap
                    currentStation={currentStation}
                    seniorMode={seniorMode}
                  />
                </Suspense>
              </div>
            )}

            {/* Recommandations de sites partenaires - Observatoire Climatique Mondial & Cin-Scope (masqué sur Radar) */}
            {activeTab !== 'radar' && (
              <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Partenaire 1 : Observatoire Climatique Mondial */}
              <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl p-4 border shadow-sm transition-all ${
                themeMode === 'light'
                  ? 'bg-emerald-50/90 border-emerald-200 text-slate-800'
                  : 'bg-gradient-to-r from-slate-900/90 via-emerald-950/30 to-slate-900/90 border-emerald-500/30 text-slate-100'
              }`}>
                <div className="flex items-center gap-3 text-left">
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500/20 via-teal-500/20 to-sky-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-500 dark:text-emerald-400 shrink-0 shadow-inner">
                    <Globe className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-bold flex items-center gap-2 flex-wrap">
                      <span>Observatoire Climatique Mondial</span>
                      <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                        Partenaire
                      </span>
                    </p>
                    <p className={`text-[11px] sm:text-xs ${themeMode === 'light' ? 'text-slate-600' : 'text-slate-400'}`}>
                      Suivez l'évolution du climat mondial et les indicateurs écologiques sur notre site partenaire :{' '}
                      <a
                        href="https://observatoire-climatique-mondial.ecologia.workers.dev/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 dark:text-emerald-400 hover:underline font-mono font-medium break-all"
                      >
                        https://observatoire-climatique-mondial.ecologia.workers.dev/
                      </a>
                    </p>
                  </div>
                </div>
                <a
                  href="https://observatoire-climatique-mondial.ecologia.workers.dev/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-bold text-xs shadow-md transition transform active:scale-95 hover:shadow-emerald-500/20 cursor-pointer"
                >
                  <Globe className="h-4 w-4" />
                  <span>Visiter l'Observatoire</span>
                  <span className="text-xs">→</span>
                </a>
              </div>

              {/* Partenaire 2 : Cin-Scope (Films & Cinéma) */}
              <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl p-4 border shadow-sm transition-all ${
                themeMode === 'light'
                  ? 'bg-amber-50/90 border-amber-200 text-slate-800'
                  : 'bg-gradient-to-r from-slate-900/90 via-slate-850/80 to-slate-900/90 border-slate-700/50 text-slate-100'
              }`}>
                <div className="flex items-center gap-3 text-left">
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-500/20 via-red-500/20 to-purple-500/20 border border-amber-500/30 flex items-center justify-center text-amber-500 dark:text-amber-400 shrink-0 shadow-inner">
                    <Film className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-bold flex items-center gap-2 flex-wrap">
                      <span>Envie d'une pause cinéma ?</span>
                      <span className="text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded">
                        Partenaire
                      </span>
                    </p>
                    <p className={`text-[11px] sm:text-xs ${themeMode === 'light' ? 'text-slate-600' : 'text-slate-400'}`}>
                      Découvrez et explorez également notre autre site dédié au cinéma et aux films :{' '}
                      <a
                        href="https://cin-scope.ai.studio"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-amber-600 dark:text-amber-400 hover:underline font-mono font-medium"
                      >
                        https://cin-scope.ai.studio
                      </a>
                    </p>
                  </div>
                </div>
                <a
                  href="https://cin-scope.ai.studio"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-400 hover:to-rose-500 text-white font-bold text-xs shadow-md transition transform active:scale-95 hover:shadow-amber-500/20 cursor-pointer"
                >
                  <Film className="h-4 w-4" />
                  <span>Visiter Cin-Scope</span>
                  <span className="text-xs">→</span>
                </a>
              </div>
            </div>
            )}
          </div>
          </ViewErrorBoundary>
        )}

        {/* Guide & FAQ Météo & Carrousel d'icônes (masqués sur Radar pour mode plein écran pur) */}
        {activeTab !== 'radar' && (
          <>
            <SeoPageGuideCard
              activeTab={activeTab}
              currentPath={currentPath}
              isLightMode={themeMode === 'light'}
              onNavigateRoute={(p, t) => {
                setCurrentPath(p);
                setActiveTab(t as NavTabId);
                window.history.pushState(null, '', p);
                updateDocumentSeo(p, false);
                scrollToTopInstant();
              }}
            />

            {/* Carrousel d'icônes défilant tout en bas de page (Radar, Vidéos, Discord, Direct) */}
            <div className="w-full max-w-7xl mx-auto px-2 pt-4">
              <BottomIconCarousel
                onOpenRadar={() => { setNotFoundRoute(false); setActiveTab('radar'); scrollToTopInstant(); }}
                onNavigateDirect={() => { setNotFoundRoute(false); setActiveTab('realtime'); scrollToTopInstant(); }}
                onOpenSkyMap={() => { window.location.href = buildLocalizedPath('/skymap', getActiveSiteLocale()); }}
                onOpen14Days={() => { setNotFoundRoute(false); setActiveTab('scenarios14d'); scrollToTopInstant(); }}
                onOpenWebcams={() => { setNotFoundRoute(false); setActiveTab('webcams'); scrollToTopInstant(); }}
              />
            </div>
          </>
        )}
        </section>
      </main>

      {/* Footer avec maillage interne complet et URLs canoniques strictes (masqué sur Radar) */}
      {activeTab !== 'radar' && (
      <footer className="border-t border-slate-800/80 bg-slate-950/70 py-8 px-4 text-center text-xs text-slate-500 pb-28 sm:pb-10">
        <div className="mx-auto max-w-7xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/60 pb-4">
            <p className="text-left font-medium">
              © 2026 <strong>Instant Météo</strong> — Prévisions météorologiques de référence, temps réel, 14 jours, 8 mois par département &amp; Vigilances Météo-France.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="https://discord.gg/MjFDekSbnt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#7289da] hover:text-indigo-300 hover:underline font-bold"
                title="Rejoindre le serveur Discord officiel Instant Météo"
              >
                <svg className="h-3.5 w-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
                </svg>
                <span>Discord Officiel</span>
              </a>
              <span>•</span>
              <a
                href="https://observatoire-climatique-mondial.ecologia.workers.dev/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 hover:underline font-bold"
                title="Site partenaire : Observatoire Climatique Mondial"
              >
                <span>🌍 Observatoire Climatique Mondial</span>
              </a>
              <span>•</span>
              <button
                onClick={() => setIsComparatorModalOpen(true)}
                className="text-amber-400 hover:underline font-semibold"
              >
                ⚖️ Comparateur Multi-Villes
              </button>
              <span>•</span>
              <button
                onClick={() => setIsSearchModalOpen(true)}
                className="text-slate-300 hover:underline font-semibold"
              >
                🔍 Recherche 34 965 communes
              </button>
              <span>•</span>
              <button
                onClick={() => setIsInstallModalOpen(true)}
                className="text-cyan-300 hover:underline font-bold"
              >
                📱 Télécharger l&apos;App (APK / PC / iPhone / Samsung / Xiaomi)
              </button>
              <span>•</span>
              <button
                onClick={() => setIsStatsModalOpen(true)}
                className="text-emerald-400 hover:text-emerald-300 hover:underline font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                📊 Fréquentation &amp; Stats Certifiées
              </button>
            </div>
          </div>

          {/* Maillage interne exhaustif des 18 observatoires avec URLs canoniques strictes */}
          <div className="space-y-2 text-left">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Observatoires &amp; Cartographies Instant Météo (Indexation Officielle) :
            </h4>
            <nav aria-label="Index des pages météorologiques" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
              {(() => {
                const activeLocale = getActiveSiteLocale();
                const footerRoutes: Array<{ basePath: string; tabId: NavTabId; labelFr: string; labelEn: string; colorClass: string; external?: boolean }> = [
                  { basePath: '/', tabId: 'realtime', labelFr: 'Accueil France', labelEn: 'France Home', colorClass: 'text-sky-400 hover:text-sky-300' },
                  { basePath: '/direct', tabId: 'realtime', labelFr: 'Météo en Direct', labelEn: 'Live Weather', colorClass: 'text-sky-400 hover:text-sky-300' },
                  { basePath: '/radar', tabId: 'radar', labelFr: 'Radar Précipitations HD', labelEn: 'HD Rain Radar', colorClass: 'text-cyan-400 hover:text-cyan-300' },
                  { basePath: '/vigilances', tabId: 'vigilance', labelFr: 'Vigilances Météo-France', labelEn: 'Weather Alerts', colorClass: 'text-rose-400 hover:text-rose-300' },
                  { basePath: '/nuages', tabId: 'cloudNephology', labelFr: 'Nuages & Néphologie', labelEn: 'Clouds & Models', colorClass: 'text-blue-400 hover:text-blue-300' },
                  { basePath: '/14-jours', tabId: 'scenarios14d', labelFr: 'Tendances 14 Jours', labelEn: '14-Day Trends', colorClass: 'text-blue-400 hover:text-blue-300' },
                  { basePath: '/cartes-thematiques', tabId: 'radar', labelFr: 'Cartes Thématiques (OSM)', labelEn: 'Thematic Maps', colorClass: 'text-emerald-400 hover:text-emerald-300' },
                  { basePath: '/skymap', tabId: 'skymap', labelFr: 'SkyMap 3D', labelEn: 'SkyMap 3D', colorClass: 'text-cyan-400 hover:text-cyan-300', external: true },
                  { basePath: '/transports-3d', tabId: 'transports3d', labelFr: 'Bus & Trains 3D', labelEn: '3D Buses & Trains', colorClass: 'text-amber-300 hover:text-amber-200', external: true },
                  { basePath: '/climat', tabId: 'eightMonths', labelFr: 'Tendances 8 Mois & Climat', labelEn: '8-Month Climate', colorClass: 'text-indigo-400 hover:text-indigo-300' },
                  { basePath: '/montagne-plages-nature', tabId: 'natureTerritories', labelFr: "Montagne, Neige, Plage, Mer, Sécheresse & Feux, Cours d'eau", labelEn: 'Mountain, Beaches, Fire & Rivers', colorClass: 'text-sky-300 hover:text-sky-200' },
                  { basePath: '/webcams', tabId: 'webcams', labelFr: 'Webcams Monde', labelEn: 'World Webcams', colorClass: 'text-cyan-300 hover:text-cyan-200' },
                  { basePath: '/stations-ski', tabId: 'natureTerritories', labelFr: 'Stations de Ski & Pistes 3D', labelEn: 'World Ski Resorts & 3D Pistes', colorClass: 'text-cyan-300 hover:text-cyan-200' },
                  { basePath: '/bulletins', tabId: 'bulletin', labelFr: 'Bulletins & 4 Semaines', labelEn: 'Bulletins & 4 Weeks', colorClass: 'text-violet-400 hover:text-violet-300' },
                  { basePath: '/archives', tabId: 'historicalTrends', labelFr: 'Évolution 2000 & Archives', labelEn: 'Archives & Normals', colorClass: 'text-amber-300 hover:text-amber-200' },
                  { basePath: '/monde-catastrophes', tabId: 'worldDisasters', labelFr: 'Catastrophes Monde', labelEn: 'World Disasters', colorClass: 'text-red-400 hover:text-red-300' },
                  { basePath: '/catastrophes-direct', tabId: 'worldDisasters', labelFr: 'Catastrophes en Direct', labelEn: 'Live Disasters', colorClass: 'text-red-400 hover:text-red-300' },
                  { basePath: '/risque-avalanche-alpes', tabId: 'natureTerritories', labelFr: 'Risque Avalanche Alpes', labelEn: 'Alps Avalanche Risk', colorClass: 'text-sky-300 hover:text-sky-200' },
                  { basePath: '/enneigement-pyrenees', tabId: 'natureTerritories', labelFr: 'Enneigement Pyrénées', labelEn: 'Pyrenees Snow Depth', colorClass: 'text-sky-300 hover:text-sky-200' },
                  { basePath: '/risque-incendie-secheresse', tabId: 'natureTerritories', labelFr: 'Risque Incendie & Sécheresse', labelEn: 'Wildfire & Drought Risk', colorClass: 'text-orange-400 hover:text-orange-300' },
                  { basePath: '/communaute', tabId: 'discussionGroup', labelFr: 'Salon Météo', labelEn: 'Weather Community', colorClass: 'text-sky-300 hover:text-sky-200' },
                  { basePath: '/competition', tabId: 'competitive', labelFr: 'Arène Compétitive', labelEn: 'Quiz & Challenges', colorClass: 'text-yellow-400 hover:text-yellow-300' },
                ];
                return footerRoutes.map((r, idx) => {
                  const href = buildLocalizedPath(r.basePath, activeLocale);
                  return (
                    <React.Fragment key={r.basePath}>
                      {idx > 0 && <span className="text-slate-700">•</span>}
                      <a
                        href={href}
                        onClick={(e) => {
                          e.preventDefault();
                          if (r.external) {
                            window.location.href = href;
                            return;
                          }
                          setNotFoundRoute(false);
                          setCurrentPath(href);
                          if (r.tabId === 'natureTerritories') {
                            setTerritorySection(getTerritorySectionFromPath(r.basePath));
                            setMountainRegionPreset(getMountainRegionFromPath(r.basePath));
                          }
                          setActiveTab(r.tabId);
                          window.history.pushState(null, '', href);
                          updateDocumentSeo(href, false);
                          scrollToTopInstant();
                        }}
                        className={`${r.colorClass} hover:underline font-medium`}
                      >
                        {activeLocale === 'en' ? r.labelEn : r.labelFr}
                      </a>
                    </React.Fragment>
                  );
                });
              })()}
            </nav>

            {/* SEO Localisé : Pages dédiées par Grande Ville de France (/paris, /lyon, /marseille, etc.) */}
            <div className="pt-3 mt-3 border-t border-slate-800/60 space-y-1.5">
              <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                {getActiveSiteLocale() === 'en'
                  ? 'Major French Cities Weather (Direct Access):'
                  : 'Météo des Grandes Villes de France (Accès Direct) :'}
              </h5>
              <nav aria-label="Météo des grandes villes de France" className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px]">
                {MAJOR_FRENCH_CITY_SEO_LIST.map((city, idx) => {
                  const activeLocale = getActiveSiteLocale();
                  const cityHref = buildLocalizedPath(city.path, activeLocale);
                  return (
                    <React.Fragment key={city.slug}>
                      {idx > 0 && <span className="text-slate-700">•</span>}
                      <a
                        href={cityHref}
                        onClick={(e) => {
                          e.preventDefault();
                          setNotFoundRoute(false);
                          const matched = FRENCH_STATIONS.find((s) => s.id === city.stationId);
                          if (matched) {
                            setCurrentStation({ ...matched, name: city.cityName, postalCode: city.postalCode || matched.postalCode });
                          }
                          setCurrentPath(cityHref);
                          setActiveTab('realtime');
                          window.history.pushState(null, '', `${cityHref}${window.location.search || ''}`);
                          updateDocumentSeo(cityHref, false);
                          scrollToTopInstant();
                        }}
                        className={`hover:underline font-medium cursor-pointer ${
                          stripLocalePrefix(currentPath).path === city.path
                            ? 'text-amber-300 font-bold'
                            : 'text-emerald-400 hover:text-emerald-300'
                        }`}
                      >
                        {activeLocale === 'en' ? `${city.cityName} Weather` : `Météo ${city.cityName}`}
                      </a>
                    </React.Fragment>
                  );
                })}
              </nav>
            </div>

            {/* Liens de versions linguistiques localisées avec hreflang (Français & Anglais) */}
            <div className="pt-3 mt-3 border-t border-slate-800/60 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] text-slate-400">
              <span className="font-semibold text-slate-300">
                {getActiveSiteLocale() === 'en' ? 'Available languages:' : 'Versions linguistiques disponibles :'}
              </span>
              {([
                { code: 'fr', label: 'Français (FR)' },
                { code: 'en', label: 'English (EN)' },
              ] as const).map((langItem, idx) => {
                const routePath = getPathForTabId(activeTab, currentPath);
                const hrefUrl = buildLocalizedPath(routePath, langItem.code);
                return (
                  <React.Fragment key={langItem.code}>
                    {idx > 0 && <span className="text-slate-700">•</span>}
                    <a
                      href={hrefUrl}
                      hrefLang={langItem.code}
                      onClick={(e) => {
                        e.preventDefault();
                        window.dispatchEvent(
                          new CustomEvent('instant_meteo_select_lang', { detail: { code: langItem.code } })
                        );
                      }}
                      className="text-sky-400 hover:text-sky-300 hover:underline font-medium cursor-pointer"
                    >
                      {langItem.label}
                    </a>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Pages obligatoires (Mentions Légales, Confidentialité & Cookies, RGPD, Contact) */}
            <div className="pt-3 mt-3 border-t border-slate-800/60 flex flex-wrap items-center justify-between gap-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-400">
                <button
                  type="button"
                  onClick={() => {
                    setLegalModalTab('mentions');
                    setIsLegalModalOpen(true);
                  }}
                  className="hover:text-slate-200 hover:underline cursor-pointer transition-colors"
                >
                  Mentions Légales
                </button>
                <span className="text-slate-700">•</span>
                <button
                  type="button"
                  onClick={() => {
                    setLegalModalTab('privacy');
                    setIsLegalModalOpen(true);
                  }}
                  className="hover:text-slate-200 hover:underline cursor-pointer transition-colors"
                >
                  Politique de Confidentialité &amp; Cookies
                </button>
                <span className="text-slate-700">•</span>
                <button
                  type="button"
                  onClick={() => {
                    setLegalModalTab('rgpd');
                    setIsLegalModalOpen(true);
                  }}
                  className="hover:text-slate-200 hover:underline cursor-pointer transition-colors"
                >
                  Protection RGPD
                </button>
                <span className="text-slate-700">•</span>
                <button
                  type="button"
                  onClick={() => {
                    setLegalModalTab('cgu');
                    setIsLegalModalOpen(true);
                  }}
                  className="hover:text-slate-200 hover:underline cursor-pointer transition-colors"
                >
                  Conditions Générales (CGU)
                </button>
                <span className="text-slate-700">•</span>
                <button
                  type="button"
                  onClick={() => {
                    setLegalModalTab('sources');
                    setIsLegalModalOpen(true);
                  }}
                  className="hover:text-slate-200 hover:underline cursor-pointer transition-colors"
                >
                  Données Publiques Open Data
                </button>
                <span className="text-slate-700">•</span>
                <button
                  type="button"
                  onClick={() => {
                    setLegalModalTab('contact');
                    setIsLegalModalOpen(true);
                  }}
                  className="text-sky-400 hover:text-sky-300 font-bold hover:underline cursor-pointer transition-colors inline-flex items-center gap-1"
                >
                  ✉️ Contact &amp; Support
                </button>
              </div>
              <div className="text-[11px] text-slate-500">
                Service météorologique indépendant • Données ouvertes 100 % gratuites
              </div>
            </div>
          </div>
        </div>
      </footer>
      )}

            </div>
          </div>

          {/* Mobile-Only Bottom 5-Slot Navigation Dock & Universal Pages Hub Modal */}
          <BottomNavigationDock
            activeTab={activeTab as NavTabId}
            onSelectTab={(tab) => {
              setNotFoundRoute(false);
              if (tab === 'skymap') {
                window.location.href = buildLocalizedPath('/skymap', getActiveSiteLocale());
                return;
              }
              if (tab === 'transports3d') {
                window.location.href = buildLocalizedPath('/transports-3d', getActiveSiteLocale());
                return;
              }
              setActiveTab(tab);
            }}
            onOpenAtmosphereModal={() => setIsAtmosphereModalOpen(true)}
            onOpenSearchModal={() => setIsSearchModalOpen(true)}
            onOpenNotificationsModal={() => setIsNotificationModalOpen(true)}
            onOpenComparatorModal={() => setIsComparatorModalOpen(true)}
            onOpenAndroidModal={() => setIsInstallModalOpen(true)}
            onSelectStation={handleSelectStationWithSeo}
            simplifiedMode={simplifiedMode}
            onToggleSimplifiedMode={handleToggleSimplifiedMode}
            onToggleThemeMode={handleToggleThemeMode}
            showFloatingBubble={showFloatingBubble}
            onToggleFloatingBubble={handleToggleFloatingBubble}
            currentTheme={currentTheme}
            seniorMode={seniorMode}
            isLightMode={themeMode === 'light'}
          />
        </>
      )}

      {/* Global Interactive Weather Bubble (Draggable, Detachable Picture-in-Picture & Home Screen Widget) */}
      {showFloatingBubble && weather && activeTab !== 'skymap' && activeTab !== 'worldDisasters' && activeTab !== 'scenarios14d' && (
        <FloatingWeatherBubble
          station={currentStation}
          weather={weather}
          tempUnit={tempUnit}
          onClose={handleToggleFloatingBubble}
          onOpenSearchModal={() => setIsSearchModalOpen(true)}
          onRefresh={handleRefresh}
        />
      )}

      {/* Real-time Weather Push Notification Center Modal */}
      <WeatherNotificationCenterModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
        station={currentStation}
        currentWeather={weather}
        hourlyForecasts={hourly}
        dailyForecasts={daily}
        seniorMode={seniorMode}
      />

      {/* Atmosphere Selector & Day/Season Customizer Modal */}
      <AtmosphereSelectorModal
        isOpen={isAtmosphereModalOpen}
        onClose={() => setIsAtmosphereModalOpen(false)}
        currentStation={currentStation}
        atmosphereMode={atmosphereMode}
        onSetAtmosphereMode={setAtmosphereMode}
        selectedTimeOfDay={selectedTimeOfDay}
        onSelectTimeOfDay={setSelectedTimeOfDay}
        selectedSeason={selectedSeason}
        onSelectSeason={setSelectedSeason}
        currentTheme={currentTheme}
        autoTimeOfDay={autoTimeOfDay}
        autoSeason={autoSeason}
        isChristmasActive={isChristmasActive}
        onTriggerCode={handleTriggerSecretCode}
      />

      {/* Mobile PWA & Fullscreen Install Modal */}
      {isInstallModalOpen && (
        <Suspense fallback={null}>
          <InstallAppModal
            isOpen={isInstallModalOpen}
            onClose={() => setIsInstallModalOpen(false)}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
          />
        </Suspense>
      )}

      {/* Share and QR Code Generator Modal */}
      {isShareModalOpen && (
        <Suspense fallback={null}>
          <ShareAndQrCodeModal
            isOpen={isShareModalOpen}
            onClose={() => setIsShareModalOpen(false)}
            currentStation={currentStation}
            currentTab={activeTab}
            initialTab={shareModalTab}
          />
        </Suspense>
      )}

      {/* Automatic Browser & Device App Download Notification Banner (Chrome, Firefox, Edge, Safari — PC & Mobile) */}
      <PWAInstallNotificationBanner
        onOpenInstallModal={() => setIsInstallModalOpen(true)}
      />

      {/* Universal Locality Search Modal */}
      <LocalitySearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        currentStation={currentStation}
        onSelectStation={handleSelectStationWithSeo}
        seniorMode={seniorMode}
      />

      {/* Multi-Station Comparator Modal */}
      {isComparatorModalOpen && (
        <Suspense fallback={null}>
          <MultiStationComparatorModal
            isOpen={isComparatorModalOpen}
            onClose={() => setIsComparatorModalOpen(false)}
            baseStation={currentStation}
            seniorMode={seniorMode}
          />
        </Suspense>
      )}

      {/* User Weather Observation & Error Reporting Modal */}
      <UserWeatherReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        currentStation={currentStation}
        currentWeather={weather}
        activeRecalibration={activeRecalibration}
        onRecalibrationUpdated={(recal) => {
          setActiveRecalibration(recal);
          loadStationData(currentStation, false);
        }}
      />

      {/* Dossier Export Modal */}
      {isDossierModalOpen && weather && anomaly && (
        <Suspense fallback={null}>
          <DossierExportModal
            isOpen={isDossierModalOpen}
            onClose={() => setIsDossierModalOpen(false)}
            station={currentStation}
            weather={weather}
            anomaly={anomaly}
            seniorMode={seniorMode}
          />
        </Suspense>
      )}

      {/* Direct Page Push Notification Permission Prompt */}
      <UpdateNotificationPrompt
        isDirectPage={activeTab === 'realtime'}
        onEnableNotifications={() => setIsNotificationModalOpen(true)}
        onOpenPseudoModal={() => setIsPseudoModalOpen(true)}
        onOpenAdminPanel={() => setIsAdminPanelOpen(true)}
      />

      {/* Pseudo Creation Modal */}
      <PseudoModal
        isOpen={isPseudoModalOpen}
        onClose={() => setIsPseudoModalOpen(false)}
        onOpenAdminPanel={() => setIsAdminPanelOpen(true)}
      />

      {/* Admin Panel Modal (Authenticated on Server) */}
      {isAdminPanelOpen && (
        <Suspense fallback={null}>
          <AdminPanelModal
            isOpen={isAdminPanelOpen}
            onClose={() => setIsAdminPanelOpen(false)}
          />
        </Suspense>
      )}

      {/* Page & Block Customizer Modal */}
      <PageBlockCustomizerModal
        isOpen={isPageBlockCustomizerOpen}
        onClose={() => setIsPageBlockCustomizerOpen(false)}
      />

      {/* Modal Télémétrie & Fréquentation */}
      {isStatsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
          <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-700 shadow-2xl p-4 sm:p-6">
            <button
              onClick={() => setIsStatsModalOpen(false)}
              className="absolute top-4 right-4 h-9 w-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition z-10"
              title="Fermer"
            >
              ✕
            </button>
            <Suspense fallback={<LazyViewFallback />}>
              <CertifiedLiveSiteStatsCard seniorMode={seniorMode} />
            </Suspense>
          </div>
        </div>
      )}

      {/* Modal Conformité Légale, RGPD, Cookies & Contact */}
      <LegalAndPrivacyModal
        isOpen={isLegalModalOpen}
        onClose={() => setIsLegalModalOpen(false)}
        initialTab={legalModalTab}
      />

      {/* Mode Montre Connectée Ronde (Wear OS, Google Pixel Watch, Samsung Galaxy Watch) */}
      {isWatchMode && (
        <Suspense fallback={null}>
          <SmartwatchRoundView
            currentStation={currentStation}
            weather={weather}
            hourly={hourly}
            daily={daily}
            onSelectStation={handleSelectStationWithSeo}
            onRefresh={handleRefresh}
            onLocateGps={handleLocateGps}
            themeMode={themeMode}
            onToggleThemeMode={handleToggleThemeMode}
            onCloseWatchMode={() => {
              setIsWatchMode(false);
              try {
                localStorage.setItem('instant_meteo_watch_mode', 'false');
              } catch (_) {}
            }}
          />
        </Suspense>
      )}
    </div>
  );
}


export function App() {
  const [showWeatherApp, setShowWeatherApp] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (isLaunchedFromAndroidApk()) return true;
    return window.location.hash !== '#presentation' && window.location.hash !== '#accueil';
  });

  useEffect(() => {
    const syncRoute = () => {
      setShowWeatherApp(
        isLaunchedFromAndroidApk() ||
          (window.location.hash !== '#presentation' && window.location.hash !== '#accueil')
      );
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  }, []);

  if (!showWeatherApp) {
    return (
      <HomePage
        onEnterApp={() => {
          window.location.hash = '';
          setShowWeatherApp(true);
        }}
      />
    );
  }

  return <WeatherApp />;
}
