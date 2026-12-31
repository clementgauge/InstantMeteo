import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ExternalLink,
  Image as ImageIcon,
  Maximize2,
  Play,
  RefreshCw,
  X,
  Compass,
  Clock,
  MapPin,
} from 'lucide-react';
import type { BeachWebcamItem, BeachWebcamsPayload } from '../services/beachWeatherService';

interface BeachWebcamsSectionProps {
  spotName: string;
  payload: BeachWebcamsPayload | null;
  loading: boolean;
  isLightMode?: boolean;
  featured?: boolean;
  radiusKm?: number;
  onRadiusChange?: (radiusKm: number) => void;
  onRefresh: () => void;
}

const RADIUS_OPTIONS = [15, 30, 60, 100];

function isSignedStorageUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('amazonaws.com') ||
    lower.includes('x-amz-signature=') ||
    lower.includes('x-amz-credential=') ||
    lower.includes('signature=')
  );
}

function appendCacheBuster(url: string | null | undefined, tick: number): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed || undefined;
  }
  if (isSignedStorageUrl(trimmed)) return trimmed;
  const sep = trimmed.includes('?') ? '&' : '?';
  return `${trimmed}${sep}_rt=${tick}`;
}

function buildSafeProxyUrl(url: string | null | undefined, tick: number): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!/^https:\/\//i.test(trimmed)) return undefined;
  return `/api/webcam-image?url=${encodeURIComponent(trimmed)}&_rt=${tick}`;
}

function formatAgeMinutes(ageMinutes: number | null): string | null {
  if (ageMinutes === null || !Number.isFinite(ageMinutes)) return null;
  if (ageMinutes <= 1) return 'à l’instant';
  if (ageMinutes < 60) return `il y a ${Math.round(ageMinutes)} min`;
  const h = Math.floor(ageMinutes / 60);
  const m = Math.round(ageMinutes % 60);
  return m > 0 ? `il y a ${h} h ${m}` : `il y a ${h} h`;
}

export const BeachWebcamsSection: React.FC<BeachWebcamsSectionProps> = ({
  spotName,
  payload,
  loading,
  isLightMode = false,
  featured = false,
  radiusKm: controlledRadiusKm,
  onRadiusChange,
  onRefresh,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'image' | 'player'>('image');
  const [refreshTick, setRefreshTick] = useState<number>(() => Date.now());
  // 0 = direct HTTPS image, 1 = safe server proxy (/api/webcam-image), 2 = failed
  const [imageStage, setImageStage] = useState<Record<string, 0 | 1 | 2>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [showAllThumbs, setShowAllThumbs] = useState(false);
  const [thumbsLimit, setThumbsLimit] = useState(12);

  const webcams: BeachWebcamItem[] = useMemo(() => payload?.webcams ?? [], [payload?.webcams]);

  useEffect(() => {
    setImageStage({});
    setShowAllThumbs(false);
    setThumbsLimit(12);
    if (webcams.length > 0) {
      setSelectedId((prev) => (prev && webcams.some((w) => w.id === prev) ? prev : webcams[0].id));
    } else {
      setSelectedId(null);
    }
  }, [spotName, webcams]);

  // Continuous 45s auto-refresh + immediate refresh when returning to the tab on mobile/desktop
  useEffect(() => {
    const retryFailedCams = () => {
      setImageStage((prev) => {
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
        setRefreshTick(Date.now());
        retryFailedCams();
      }
    }, 45000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setRefreshTick(Date.now());
        retryFailedCams();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen]);

  const activeCam = useMemo(() => {
    if (webcams.length === 0) return null;
    return webcams.find((w) => w.id === selectedId) ?? webcams[0];
  }, [webcams, selectedId]);

  const resolveCamImageSrc = (cam: BeachWebcamItem | null, useFull: boolean): string | undefined => {
    if (!cam) return undefined;
    const raw = useFull ? cam.fullUrl || cam.previewUrl : cam.previewUrl || cam.fullUrl;
    if (!raw) return undefined;
    const stage = imageStage[cam.id] ?? 0;
    if (stage === 2) return undefined;
    if (stage === 1) return buildSafeProxyUrl(raw, refreshTick);
    return appendCacheBuster(raw, refreshTick);
  };

  const advanceImageStage = (camId: string) => {
    setImageStage((prev) => {
      const current = prev[camId] ?? 0;
      const next: 0 | 1 | 2 = current === 0 ? 1 : 2;
      return { ...prev, [camId]: next };
    });
  };

  const hasImage = Boolean(
    activeCam && (activeCam.fullUrl || activeCam.previewUrl) && (imageStage[activeCam.id] ?? 0) < 2
  );
  const hasPlayer = Boolean(activeCam && activeCam.embedUrl);

  useEffect(() => {
    if (!activeCam) return;
    if (viewMode === 'image' && !hasImage && hasPlayer) {
      setViewMode('player');
    } else if (viewMode === 'player' && !hasPlayer && hasImage) {
      setViewMode('image');
    }
  }, [activeCam, hasImage, hasPlayer, viewMode]);

  const activeImageSrc = resolveCamImageSrc(activeCam, true);

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0b1324] border-slate-800 text-slate-100';
  const subCls = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-900/60 border-slate-800';
  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const handleManualReload = () => {
    setRefreshTick(Date.now());
    setImageStage({});
    onRefresh();
  };

  const ageLabel = activeCam ? formatAgeMinutes(activeCam.ageMinutes) : null;

  const nearestFallback = payload?.nearestFallback ?? null;
  const radiusKm = controlledRadiusKm ?? payload?.radiusKm ?? 30;
  const withinRadiusCount = payload?.withinRadiusCount ?? (nearestFallback ? 0 : webcams.length);
  const providerSummary = payload?.providerCounts
    ? Object.entries(payload.providerCounts)
        .map(([prov, count]) => `${prov} (${count})`)
        .join(' · ')
    : null;
  const visibleWebcams = showAllThumbs ? webcams : webcams.slice(0, thumbsLimit);
  const headingTitle = nearestFallback
    ? `Webcams des plages les plus proches (${nearestFallback.name})`
    : withinRadiusCount > 1
      ? `${withinRadiusCount} webcams légales dans un rayon de ${radiusKm} km · ${spotName.split(',')[0]}`
      : featured
        ? `Webcam principale en direct · ${spotName.split(',')[0]}`
        : `Webcams en direct · ${spotName.split(',')[0]}`;

  return (
    <section id="beach-webcams" className={`rounded-xl border p-3.5 sm:p-5 space-y-4 scroll-mt-20 ${cardCls}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {nearestFallback
                ? `Aucune caméra dans ${radiusKm} km · Plages les plus proches (~${nearestFallback.distanceKm} km)`
                : `Rayon ${radiusKm} km · Sans limite · Réactualisation continue 45 s`}
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-bold mt-0.5 leading-snug">{headingTitle}</h3>
          {providerSummary && (
            <div className={`text-[11px] mt-0.5 ${mutedCls}`}>
              {providerSummary}
              {payload?.totalCatalogCount ? ` · Base active : ${payload.totalCatalogCount} caméras` : ''}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRadiusChange && (
            <div className={`inline-flex rounded-lg border p-0.5 text-xs ${borderCls} ${isLightMode ? 'bg-slate-100' : 'bg-slate-900'}`}>
              {RADIUS_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onRadiusChange(opt)}
                  className={`px-2.5 py-1.5 min-h-[36px] rounded-md font-medium tabular-nums transition cursor-pointer touch-manipulation ${
                    radiusKm === opt
                      ? isLightMode
                        ? 'bg-white text-cyan-700 shadow-sm'
                        : 'bg-cyan-600 text-white'
                      : mutedCls
                  }`}
                >
                  {opt} km
                </button>
              ))}
            </div>
          )}

          {activeCam && (hasImage || hasPlayer) && (
            <div className={`inline-flex rounded-lg border p-0.5 text-xs ${borderCls} ${isLightMode ? 'bg-slate-100' : 'bg-slate-900'}`}>
              <button
                type="button"
                disabled={!hasImage}
                onClick={() => setViewMode('image')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-md font-medium transition touch-manipulation ${
                  viewMode === 'image' && hasImage
                    ? isLightMode
                      ? 'bg-white text-cyan-700 shadow-sm cursor-pointer'
                      : 'bg-cyan-600 text-white cursor-pointer'
                    : hasImage
                      ? `${mutedCls} cursor-pointer`
                      : 'opacity-40 cursor-not-allowed'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Image HD</span>
              </button>
              <button
                type="button"
                disabled={!hasPlayer}
                onClick={() => setViewMode('player')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-md font-medium transition touch-manipulation ${
                  viewMode === 'player' && hasPlayer
                    ? isLightMode
                      ? 'bg-white text-cyan-700 shadow-sm cursor-pointer'
                      : 'bg-cyan-600 text-white cursor-pointer'
                    : hasPlayer
                      ? `${mutedCls} cursor-pointer`
                      : 'opacity-40 cursor-not-allowed'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Direct</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleManualReload}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-medium cursor-pointer transition hover:border-cyan-500 touch-manipulation ${subCls}`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Rafraîchir</span>
          </button>

          {payload?.windyMapUrl && (
            <a
              href={payload.windyMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-medium transition hover:border-cyan-500 touch-manipulation ${subCls}`}
            >
              <MapPin className="w-3.5 h-3.5 text-cyan-500" />
              <span className="hidden sm:inline">Carte Windy Webcams</span>
              <span className="sm:hidden">Windy</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>
          )}
        </div>
      </div>

      {loading && webcams.length === 0 ? (
        <div className={`rounded-xl border p-8 text-center text-sm ${subCls} ${mutedCls}`}>
          Recherche des caméras littorales publiques actives à proximité…
        </div>
      ) : activeCam && (hasImage || hasPlayer) ? (
        <div className="space-y-3">
          <div className={`rounded-xl border overflow-hidden ${subCls}`}>
            <div className={`relative w-full aspect-video min-h-[210px] sm:min-h-[320px] bg-slate-950 ${featured ? 'max-h-[540px]' : ''}`}>
              {viewMode === 'player' && activeCam.embedUrl ? (
                <iframe
                  key={activeCam.id}
                  src={activeCam.embedUrl}
                  title={`Webcam ${activeCam.title}`}
                  className="absolute inset-0 w-full h-full border-0"
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="no-referrer"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
                />
              ) : activeImageSrc ? (
                <>
                  <img
                    src={activeImageSrc}
                    alt={`Webcam côtière ${activeCam.title}`}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    decoding="async"
                    onError={() => advanceImageStage(activeCam.id)}
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white text-xs font-medium border border-white/15 backdrop-blur-sm cursor-pointer touch-manipulation"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Plein écran</span>
                  </button>
                  <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/75 text-white text-[10px] font-semibold backdrop-blur-sm border border-white/10">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Flux auto · 45 s</span>
                  </span>
                </>
              ) : null}
            </div>

            <div className={`px-3.5 sm:px-4 py-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${borderCls}`}>
              <div className="space-y-0.5 min-w-0">
                <div className="font-semibold text-sm truncate">{activeCam.title}</div>
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${mutedCls}`}>
                  <span>{activeCam.provider}</span>
                  {typeof activeCam.distanceKm === 'number' && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <MapPin className="w-3 h-3 text-cyan-500" />
                      {activeCam.distanceKm < 1
                        ? 'sur place'
                        : `à ${activeCam.distanceKm.toFixed(activeCam.distanceKm < 10 ? 1 : 0)} km`}
                    </span>
                  )}
                  {activeCam.orientation && (
                    <span className="inline-flex items-center gap-1">
                      <Compass className="w-3 h-3" />
                      {activeCam.orientation}
                    </span>
                  )}
                  {ageLabel && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {ageLabel}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <span className={`text-[11px] ${mutedCls}`}>Source : {activeCam.licenseCredit}</span>
                {activeCam.playerUrl && (
                  <a
                    href={activeCam.playerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 font-medium hover:underline py-1"
                  >
                    <span>Ouvrir la source</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {webcams.length > 1 && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5">
                {visibleWebcams.map((cam) => {
                  const selected = cam.id === activeCam.id;
                  const thumb = resolveCamImageSrc(cam, false);
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(cam.id);
                        setViewMode('image');
                      }}
                      className={`text-left rounded-lg border overflow-hidden transition cursor-pointer touch-manipulation ${
                        selected
                          ? 'border-cyan-500 ring-1 ring-cyan-500/40'
                          : `${borderCls} hover:border-cyan-400/60`
                      } ${subCls}`}
                    >
                      <div className="aspect-video w-full bg-slate-900 overflow-hidden flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={cam.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => advanceImageStage(cam.id)}
                          />
                        ) : (
                          <Camera className="w-5 h-5 text-slate-500" />
                        )}
                      </div>
                      <div className="p-2">
                        <div className="text-[11px] font-semibold truncate">{cam.title}</div>
                        <div className={`flex items-center justify-between gap-1 text-[10px] ${mutedCls}`}>
                          <span className="truncate">{cam.provider}</span>
                          {typeof cam.distanceKm === 'number' && (
                            <span className="font-mono tabular-nums shrink-0">
                              {cam.distanceKm < 1 ? 'sur place' : `${cam.distanceKm.toFixed(cam.distanceKm < 10 ? 1 : 0)} km`}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              {webcams.length > visibleWebcams.length && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setThumbsLimit((prev) => prev + 24)}
                    className={`px-4 py-2 min-h-[40px] rounded-lg border text-xs font-medium cursor-pointer transition hover:border-cyan-500 touch-manipulation ${subCls}`}
                  >
                    Charger plus ({webcams.length - visibleWebcams.length} restantes)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAllThumbs(true)}
                    className={`px-4 py-2 min-h-[40px] rounded-lg border text-xs font-medium cursor-pointer transition hover:border-cyan-500 touch-manipulation ${subCls}`}
                  >
                    Tout afficher ({webcams.length})
                  </button>
                </div>
              )}
              {showAllThumbs && webcams.length > 12 && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllThumbs(false);
                      setThumbsLimit(12);
                    }}
                    className={`px-4 py-2 min-h-[40px] rounded-lg border text-xs font-medium cursor-pointer transition hover:border-cyan-500 touch-manipulation ${subCls}`}
                  >
                    Réduire la galerie
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className={`rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${subCls}`}>
          <div className="space-y-1">
            <div className="text-sm font-semibold">
              Aucun flux image direct intégré pour ce spot
            </div>
            <p className={`text-xs max-w-2xl leading-relaxed ${mutedCls}`}>
              {payload?.reason ||
                'Les caméras côtières de cette plage sont diffusées sur leur portail officiel ou sur la carte géolocalisée Windy Webcams.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {payload?.officialPortalUrl && (
              <a
                href={payload.officialPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{payload.officialPortalLabel || 'Portail webcams officiel'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {payload?.windyMapUrl && (
              <a
                href={payload.windyMapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-lg border text-xs font-semibold transition hover:border-cyan-500 ${cardCls}`}
              >
                <MapPin className="w-3.5 h-3.5 text-cyan-500" />
                <span>Explorer sur Windy</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      )}

      {payload?.officialPortalUrl && activeCam && (hasImage || hasPlayer) && (
        <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t ${borderCls} ${mutedCls}`}>
          <span>
            {nearestFallback
              ? `Aucune caméra intégrée directement à ${spotName.split(',')[0]} : flux de ${nearestFallback.name} affiché en relais.`
              : 'Diffusion légale issue des flux publics déclarés (Skaping, Vision-Env, Roundshot, API Windy).'}
          </span>
          <a
            href={payload.officialPortalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
          >
            <span>{payload.officialPortalLabel || 'Toutes les webcams de la station'}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {lightboxOpen && activeCam && activeImageSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-3 sm:p-4 backdrop-blur-sm h-[100dvh]"
          role="dialog"
          aria-modal="true"
          aria-label={`Webcam plein écran ${activeCam.title}`}
          onClick={() => setLightboxOpen(false)}
        >
          <div className="relative w-full max-w-6xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-white gap-3">
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-bold truncate">{activeCam.title}</div>
                <div className="text-xs text-slate-300 truncate">
                  {activeCam.provider} · {activeCam.licenseCredit}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="p-2.5 min-w-[44px] min-h-[44px] rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer flex items-center justify-center shrink-0 touch-manipulation"
                aria-label="Fermer le plein écran"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={activeImageSrc}
              alt={`Webcam côtière plein écran ${activeCam.title}`}
              referrerPolicy="no-referrer"
              className="w-full max-h-[80dvh] object-contain rounded-xl bg-black border border-white/10"
            />
          </div>
        </div>
      )}
    </section>
  );
};
