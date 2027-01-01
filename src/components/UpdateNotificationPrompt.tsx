import React, { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Download,
  RefreshCw,
  X,
  ChevronDown,
  ChevronUp,
  History,
  ShieldCheck,
  UserPlus,
  Crown,
  Loader2
} from 'lucide-react';
import {
  AppVersionInfo,
  onAppUpdateDetected,
  markUpdateAsSeen,
  applyAppUpdate,
  getNativeAndroidBridge,
  isNativeApkUpgradeAvailable
} from '../services/appUpdateCheckerService';
import { loadPlayerProfile, PlayerProfile } from '../services/competitiveGameService';
import { markAndroidApkDownloaded } from '../utils/apkDetection';

interface UpdateNotificationPromptProps {
  onEnableNotifications?: () => void;
  isDirectPage?: boolean;
  onOpenPseudoModal?: () => void;
  onOpenAdminPanel?: () => void;
}

interface NativeUpdateStatusEvent {
  status: 'downloading' | 'installing' | 'ready' | 'permission' | 'permission_denied' | 'error';
  message: string;
}

interface NativeApkCheckEvent {
  nativeVersionCode: number;
  serverApkVersionCode: number;
  serverApkVersion: string;
  apkUrl: string;
}

export const UpdateNotificationPrompt: React.FC<UpdateNotificationPromptProps> = ({
  onOpenPseudoModal,
  onOpenAdminPanel
}) => {
  const [updateInfo, setUpdateInfo] = useState<AppVersionInfo | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [showDetails, setShowDetails] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [nativeStatus, setNativeStatus] = useState<NativeUpdateStatusEvent | null>(null);
  const [nativeApkCheck, setNativeApkCheck] = useState<NativeApkCheckEvent | null>(null);

  useEffect(() => {
    setProfile(loadPlayerProfile());
    const handleScoreUpdate = () => setProfile(loadPlayerProfile());
    window.addEventListener('instant_meteo_score_updated', handleScoreUpdate);
    return () => window.removeEventListener('instant_meteo_score_updated', handleScoreUpdate);
  }, []);

  useEffect(() => {
    const unsubscribe = onAppUpdateDetected((info) => {
      setUpdateInfo(info);
    });

    const handleNativeStatus = (event: Event) => {
      const detail = (event as CustomEvent<NativeUpdateStatusEvent>).detail;
      if (!detail) return;
      setNativeStatus(detail);
      if (detail.status === 'downloading' || detail.status === 'installing') {
        setIsApplying(true);
      } else {
        setIsApplying(false);
      }
    };

    const handleNativeApkCheck = (event: Event) => {
      const detail = (event as CustomEvent<NativeApkCheckEvent>).detail;
      if (!detail) return;
      setNativeApkCheck(detail);
      setUpdateInfo((prev) => {
        if (prev) return prev;
        return {
          version: detail.serverApkVersion || '2.6.0',
          buildId: `apk-code-${detail.serverApkVersionCode}`,
          updatedAt: new Date().toISOString(),
          apkVersion: detail.serverApkVersion,
          apkVersionCode: detail.serverApkVersionCode,
          apkUrl: detail.apkUrl || '/Instant-Meteo.apk',
          apkInPlaceUpdate: true,
          title: `Nouvelle application Android v${detail.serverApkVersion}`
        };
      });
    };

    window.addEventListener('instant_meteo_native_update_status', handleNativeStatus);
    window.addEventListener('instant_meteo_native_apk_update_check', handleNativeApkCheck);

    return () => {
      unsubscribe();
      window.removeEventListener('instant_meteo_native_update_status', handleNativeStatus);
      window.removeEventListener('instant_meteo_native_apk_update_check', handleNativeApkCheck);
    };
  }, []);

  if (!updateInfo) return null;

  const nativeBridge = getNativeAndroidBridge();
  const currentNativeVersion = nativeBridge?.getAppVersion?.() || '';
  const hasNativeApkUpgrade =
    isNativeApkUpgradeAvailable(updateInfo) ||
    Boolean(nativeApkCheck && nativeApkCheck.serverApkVersionCode > nativeApkCheck.nativeVersionCode);

  const apkUrl = updateInfo.apkUrl || nativeApkCheck?.apkUrl || '/Instant-Meteo.apk';
  const targetVersion = updateInfo.apkVersion || updateInfo.version;

  const changesList: string[] =
    Array.isArray(updateInfo.changes) && updateInfo.changes.length > 0
      ? updateInfo.changes
      : updateInfo.changelog
        ? updateInfo.changelog.split(/\s*•\s*|\.\s+(?=[A-ZÀ-Ÿ])/).filter(Boolean)
        : [];

  const handleDismiss = () => {
    markUpdateAsSeen(updateInfo);
    setUpdateInfo(null);
    setNativeStatus(null);
  };

  const handleInPlaceUpdate = async () => {
    if (isApplying) return;
    if (hasNativeApkUpgrade && nativeBridge?.downloadAndInstallUpdate) {
      setIsApplying(true);
      setNativeStatus({
        status: 'downloading',
        message: 'Lancement du téléchargement pour mise à jour sans désinstaller…'
      });
      nativeBridge.downloadAndInstallUpdate(apkUrl, targetVersion);
      return;
    }
    setIsApplying(true);
    await applyAppUpdate(updateInfo);
  };

  const statusTextColor =
    nativeStatus?.status === 'error' || nativeStatus?.status === 'permission_denied'
      ? 'text-rose-300 border-rose-500/40 bg-rose-950/50'
      : nativeStatus?.status === 'permission'
        ? 'text-amber-200 border-amber-400/40 bg-amber-950/40'
        : 'text-emerald-200 border-emerald-400/40 bg-emerald-950/40';

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Mise à jour disponible sans désinstaller"
      className="fixed top-2.5 sm:top-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-1.25rem)] max-w-xl rounded-2xl border border-emerald-400/50 bg-[#051210]/95 shadow-2xl shadow-black/70 backdrop-blur-2xl overflow-hidden animate-in slide-in-from-top-4 fade-in duration-300"
    >
      {/* Barre supérieure émeraude -> ambre (visuellement distincte de l'ancienne carte cyan) */}
      <div className="h-1 w-full bg-gradient-to-r from-emerald-400 via-teal-400 to-amber-400" />

      <div className="p-3 sm:p-4">
        <div className="flex items-start gap-2.5 sm:gap-3.5">
          {/* Icône dédiée à la mise à jour sur place */}
          <div className="shrink-0 mt-0.5 rounded-xl bg-gradient-to-br from-emerald-500 to-amber-500 p-2 text-slate-950 shadow-md shadow-emerald-900/50">
            {isApplying ? (
              <Loader2 className="h-4 w-4 sm:h-5 sm:w-5 animate-spin" />
            ) : (
              <ArrowUpCircle className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.25]" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
                    Mise à jour sans désinstaller
                  </span>
                  <span className="text-[11px] font-bold text-amber-300 tabular-nums">
                    {currentNativeVersion && currentNativeVersion !== targetVersion
                      ? `v${currentNativeVersion} → v${targetVersion}`
                      : `v${targetVersion}`}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-bold text-white leading-snug mt-0.5 truncate sm:whitespace-normal">
                  {updateInfo.title || `Nouvelle version v${targetVersion} prête`}
                </p>
              </div>

              <button
                type="button"
                onClick={handleDismiss}
                className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
                title="Plus tard"
                aria-label="Fermer la notification de mise à jour"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-emerald-100/80">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="leading-tight">
                {hasNativeApkUpgrade
                  ? "Remplace l'APK existant en conservant vos réglages et votre historique."
                  : 'Applique la nouvelle version immédiatement sans désinstaller ni réinstaller.'}
              </span>
            </div>

            {nativeStatus && (
              <div className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium leading-snug ${statusTextColor}`}>
                {nativeStatus.message}
              </div>
            )}

            {/* Boutons d'action clairs */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={isApplying}
                onClick={handleInPlaceUpdate}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 px-3.5 py-1.5 text-xs font-black text-slate-950 shadow-sm transition active:scale-[0.98] cursor-pointer"
              >
                {hasNativeApkUpgrade ? (
                  <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${isApplying ? 'animate-spin' : ''}`} />
                )}
                <span>
                  {isApplying
                    ? 'Mise à jour…'
                    : hasNativeApkUpgrade
                      ? "Mettre à jour l'APK"
                      : 'Mettre à jour maintenant'}
                </span>
              </button>

              {!hasNativeApkUpgrade && (
                <a
                  href={apkUrl}
                  download="Instant-Meteo.apk"
                  onClick={() => markAndroidApkDownloaded()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 transition cursor-pointer"
                  title="Télécharger le fichier APK pour mettre à jour Android par-dessus l'ancienne version"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span>Fichier .apk</span>
                </a>
              )}

              <button
                type="button"
                onClick={handleDismiss}
                className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition cursor-pointer"
              >
                Plus tard
              </button>

              {changesList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDetails((prev) => !prev)}
                  className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 hover:text-emerald-200 transition cursor-pointer"
                >
                  <span>{showDetails ? 'Masquer' : 'Nouveautés'}</span>
                  {showDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>

            {showDetails && changesList.length > 0 && (
              <div className="mt-1 rounded-xl border border-emerald-500/20 bg-black/35 p-2.5 space-y-2">
                <ul className="space-y-1 max-h-36 overflow-y-auto">
                  {changesList.map((item, idx) => (
                    <li key={idx} className="text-[11px] text-slate-200 leading-snug flex items-start gap-1.5">
                      <span className="text-amber-400 font-black shrink-0">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                  <div className="flex items-center gap-3">
                    {onOpenPseudoModal && (
                      <button
                        type="button"
                        onClick={onOpenPseudoModal}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 hover:underline cursor-pointer"
                      >
                        <UserPlus className="h-3 w-3" />
                        <span>{profile?.pseudo ? profile.pseudo : 'Mon profil'}</span>
                      </button>
                    )}

                    {updateInfo.history && updateInfo.history.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setShowHistory((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        <History className="h-3 w-3" />
                        <span>{showHistory ? 'Fermer historique' : 'Historique'}</span>
                      </button>
                    )}
                  </div>

                  {profile?.isAdmin && onOpenAdminPanel && (
                    <button
                      type="button"
                      onClick={onOpenAdminPanel}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 px-2 py-0.5 text-[10px] font-black uppercase text-white cursor-pointer"
                    >
                      <Crown className="h-3 w-3 text-amber-300" />
                      <span>Admin</span>
                    </button>
                  )}
                </div>

                {showHistory && updateInfo.history && updateInfo.history.length > 1 && (
                  <div className="space-y-1.5 pt-1.5 border-t border-white/10 max-h-28 overflow-y-auto">
                    {updateInfo.history.slice(1).map((rel) => (
                      <div key={rel.buildId} className="text-[10px]">
                        <span className="font-bold text-amber-300">v{rel.version}</span>
                        <span className="text-slate-400"> — {rel.title || 'Mise à jour'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
