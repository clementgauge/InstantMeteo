import React, { useState, useEffect } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  ExternalLink,
  Monitor,
  HelpCircle,
  ShieldCheck,
  QrCode,
  Download,
  Smartphone,
  Share,
  CheckCircle2,
  Laptop,
  Copy,
  Check
} from 'lucide-react';
import { detectBrowserAndDevice, triggerPwaInstallPrompt } from '../hooks/usePWAInstall';
import { markAndroidApkDownloaded } from '../utils/apkDetection';

const APK_METADATA = {
  fileName: 'InstantMétéo.apk',
  url: '/InstantMétéo.apk',
  sizeLabel: '2,4 Mo (2 522 254 octets)',
  version: '2.6.1',
  packageName: 'com.climafrance.precision',
  sha256: 'd15652c1cde1ca8d2165c082193e6a74b1f40f7c2eb9d645c112b59911d706a5',
};

const AAB_METADATA = {
  fileName: 'InstantMétéo.aab',
  url: '/InstantMétéo.aab',
  sizeLabel: '2,5 Mo (2 596 295 octets)',
  sha256: '7f6575d98cd53f09357ab5d1175de3a5da2870311e73ac3c2cace5922b287276',
};

interface InstallAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

type InstallDeviceTab = 'apk' | 'pwa_ios' | 'pc' | 'fullscreen';

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  isOpen,
  onClose,
  isFullscreen,
  onToggleFullscreen
}) => {
  const [activeTab, setActiveTab] = useState<InstallDeviceTab>(() => {
    const profile = detectBrowserAndDevice();
    if (profile.isAndroid) return 'apk';
    if (profile.isIOS) return 'pwa_ios';
    return 'pc';
  });
  const [apkDownloaded, setApkDownloaded] = useState(false);
  const [aabDownloaded, setAabDownloaded] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const profile = detectBrowserAndDevice();
    if (profile.isAndroid) setActiveTab('apk');
    else if (profile.isIOS) setActiveTab('pwa_ios');
    else setActiveTab('pc');
  }, [isOpen]);

  const appUrl =
    typeof window !== 'undefined'
      ? window.location.origin.includes('run.app')
        ? window.location.href.split('?')[0]
        : 'https://instantmeteo.instantmeteofr.workers.dev'
      : 'https://instantmeteo.instantmeteofr.workers.dev';

  if (!isOpen) return null;

  const handleInstallPWA = async () => {
    onClose();
    await triggerPwaInstallPrompt();
  };

  const handleOpenNewTab = () => {
    const tabLink = document.createElement('a');
    tabLink.href = appUrl;
    tabLink.target = '_blank';
    tabLink.rel = 'noopener noreferrer';
    tabLink.click();
  };

  const handleApkDownloadClick = async (e?: React.MouseEvent<HTMLAnchorElement>) => {
    if (e) e.preventDefault();
    markAndroidApkDownloaded();
    setApkDownloaded(true);
    try {
      const res = await fetch(APK_METADATA.url, { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && !contentType.includes('text/html')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = APK_METADATA.fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      } else {
        window.location.href = APK_METADATA.url;
      }
    } catch {
      window.location.href = APK_METADATA.url;
    }
    setTimeout(() => setApkDownloaded(false), 5000);
  };

  const handleAabDownloadClick = async (e?: React.MouseEvent<HTMLAnchorElement>) => {
    if (e) e.preventDefault();
    setAabDownloaded(true);
    try {
      const res = await fetch(AAB_METADATA.url, { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && !contentType.includes('text/html')) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = AAB_METADATA.fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      } else {
        window.location.href = AAB_METADATA.url;
      }
    } catch {
      window.location.href = AAB_METADATA.url;
    }
    setTimeout(() => setAabDownloaded(false), 5000);
  };

  const handleCopySha = async () => {
    try {
      await navigator.clipboard.writeText(APK_METADATA.sha256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2500);
    } catch (_) {}
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-lg sm:max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">

        {/* Modal Header with Official Logo */}
        <div className="border-b border-slate-800 bg-gradient-to-r from-blue-950/80 via-slate-900 to-emerald-950/60 p-4 sm:p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <img
                src="/icon-192.png"
                alt="Logo Officiel Instant Météo"
                className="h-11 w-11 sm:h-12 sm:w-12 rounded-2xl border-2 border-blue-400/50 shadow-lg shadow-blue-500/25 object-cover"
              />
              <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded bg-emerald-600 text-[8px] font-black uppercase text-white ring-2 ring-slate-900">
                APK/PWA
              </span>
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-white truncate">
                Télécharger &amp; Installer Instant Météo
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                APK Android &amp; PWA • PC, Téléphone, iPhone, Samsung, Xiaomi…
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-xl border border-slate-800 bg-slate-800/80 p-2 text-slate-400 hover:border-slate-600 hover:bg-slate-800 hover:text-white transition cursor-pointer shrink-0"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        {/* Universal Quick-Action Bar (Always visible on Mobile & PC) */}
        <div className="bg-slate-950/80 border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <a
            href={APK_METADATA.url}
            download={APK_METADATA.fileName}
            onClick={handleApkDownloadClick}
            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs shadow-lg shadow-emerald-600/25 transition active:scale-95 cursor-pointer"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{apkDownloaded ? 'APK téléchargé !' : 'Installer APK'}</span>
          </a>

          <a
            href={AAB_METADATA.url}
            download={AAB_METADATA.fileName}
            onClick={handleAabDownloadClick}
            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-500 hover:from-indigo-500 hover:to-violet-400 text-white font-black text-xs shadow-lg shadow-indigo-600/25 transition active:scale-95 cursor-pointer"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{aabDownloaded ? 'AAB téléchargé !' : 'Installer AAB'}</span>
          </a>

          <button
            type="button"
            onClick={handleInstallPWA}
            className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white font-black text-xs shadow-lg shadow-blue-600/25 transition active:scale-95 cursor-pointer"
          >
            <img src="/icon-32.png" alt="" className="h-4 w-4 rounded-sm object-cover" />
            <span>Installer en PWA</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              window.dispatchEvent(new CustomEvent('instant_meteo_open_share', { detail: { tab: 'qrcode' } }));
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-bold text-xs transition active:scale-95 cursor-pointer"
            title="Scanner le QR Code sur un autre appareil"
          >
            <QrCode className="h-4 w-4 text-sky-400" />
            <span className="hidden sm:inline">QR Code</span>
          </button>
        </div>

        {/* Navigation Tabs (Visible on BOTH Mobile and PC) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-2 bg-slate-950/90 border-b border-slate-800">
          <button
            onClick={() => setActiveTab('apk')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
              activeTab === 'apk'
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5 shrink-0" />
            <span>Android / APK</span>
          </button>

          <button
            onClick={() => setActiveTab('pwa_ios')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
              activeTab === 'pwa_ios'
                ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/30'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            }`}
          >
            <Share className="h-3.5 w-3.5 shrink-0" />
            <span>iPhone &amp; iPad</span>
          </button>

          <button
            onClick={() => setActiveTab('pc')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
              activeTab === 'pc'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            }`}
          >
            <Laptop className="h-3.5 w-3.5 shrink-0" />
            <span>PC / Mac / Linux</span>
          </button>

          <button
            onClick={() => setActiveTab('fullscreen')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
              activeTab === 'fullscreen'
                ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/30'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            }`}
          >
            <Maximize2 className="h-3.5 w-3.5 shrink-0" />
            <span>Plein Écran F11</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">

          {/* TAB 1: ANDROID & APK (Samsung, Xiaomi, Pixel, Oppo, OnePlus, Honor...) */}
          {activeTab === 'apk' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/50 via-slate-900 to-slate-950 p-4 sm:p-5 space-y-4 shadow-lg">
                <div className="flex items-start gap-3.5">
                  <img
                    src="/icon-192.png"
                    alt="Logo Instant Météo APK"
                    className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border-2 border-emerald-400/60 shadow-lg object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base sm:text-lg font-black text-white">
                        Paquet Android Officiel (.APK)
                      </h3>
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                        Signé v1 / v2 / v3
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Compatible tous smartphones et tablettes Android : <strong>Samsung Galaxy</strong>, <strong>Xiaomi / Redmi / POCO</strong>, <strong>Google Pixel</strong>, <strong>Oppo</strong>, <strong>OnePlus</strong>, <strong>Honor</strong>, <strong>Motorola</strong>, etc.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <a
                    href={APK_METADATA.url}
                    download={APK_METADATA.fileName}
                    onClick={handleApkDownloadClick}
                    className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-600/30 transition active:scale-95 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Télécharger {APK_METADATA.fileName}</span>
                  </a>

                  <a
                    href={AAB_METADATA.url}
                    download={AAB_METADATA.fileName}
                    onClick={handleAabDownloadClick}
                    className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs shadow-lg shadow-indigo-600/30 transition active:scale-95 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Télécharger {AAB_METADATA.fileName}</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleInstallPWA}
                    className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-bold text-xs transition active:scale-95 cursor-pointer"
                  >
                    <img src="/icon-32.png" alt="" className="h-4 w-4 rounded-sm" />
                    <span>Ou installer en PWA (sans APK)</span>
                  </button>
                </div>

                {apkDownloaded && (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-950/80 border border-emerald-500/40 px-3 py-2 text-xs font-semibold text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Téléchargement de {APK_METADATA.fileName} lancé ! Ouvrez le fichier depuis vos notifications ou « Mes fichiers ».</span>
                  </div>
                )}

                {aabDownloaded && (
                  <div className="flex items-center gap-2 rounded-xl bg-indigo-950/80 border border-indigo-500/40 px-3 py-2 text-xs font-semibold text-indigo-200">
                    <CheckCircle2 className="h-4 w-4 text-indigo-400 shrink-0" />
                    <span>Téléchargement de {AAB_METADATA.fileName} lancé !</span>
                  </div>
                )}

                {/* APK Integrity & Certificate Info */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3.5 space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="rounded-lg bg-slate-900/90 border border-slate-800 px-2.5 py-1.5">
                      <div className="text-slate-400">Taille du fichier</div>
                      <div className="font-bold text-white">{APK_METADATA.sizeLabel}</div>
                    </div>
                    <div className="rounded-lg bg-slate-900/90 border border-slate-800 px-2.5 py-1.5">
                      <div className="text-slate-400">Version</div>
                      <div className="font-bold text-emerald-300">v{APK_METADATA.version}</div>
                    </div>
                    <div className="rounded-lg bg-slate-900/90 border border-slate-800 px-2.5 py-1.5 col-span-2 sm:col-span-1">
                      <div className="text-slate-400">Identifiant Android</div>
                      <div className="font-mono font-semibold text-sky-300 truncate">{APK_METADATA.packageName}</div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        <span>Empreinte SHA-256 du fichier {APK_METADATA.fileName}</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleCopySha}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-200 cursor-pointer shrink-0"
                      >
                        {copiedSha ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedSha ? 'Copié' : 'Copier'}</span>
                      </button>
                    </div>
                    <div className="rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-emerald-300 break-all select-all">
                      {APK_METADATA.sha256}
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Fichier AAB ({AAB_METADATA.sizeLabel}) — SHA-256 : <code className="text-indigo-300 break-all">{AAB_METADATA.sha256}</code>
                    </p>
                  </div>
                </div>
              </div>

              {/* Pas-à-pas générique Android : Autoriser les sources inconnues */}
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5 space-y-2">
                <h4 className="text-xs font-black text-amber-300">
                  Autoriser les sources inconnues (tous Android)
                </h4>
                <ol className="text-[11px] text-slate-300 space-y-1 list-decimal list-inside leading-relaxed">
                  <li>Ouvrez les <strong>Paramètres</strong> de votre téléphone puis <strong>Applications</strong> (ou <em>Sécurité et confidentialité</em>).</li>
                  <li>Touchez <strong>Accès spéciaux</strong> → <strong>Installer des applications inconnues</strong>.</li>
                  <li>Sélectionnez votre navigateur (<strong>Chrome</strong>, <strong>Samsung Internet</strong>…) ou <strong>Mes fichiers</strong> et activez <strong>Autoriser depuis cette source</strong>.</li>
                  <li>Revenez sur <strong>InstantMétéo.apk</strong> dans vos téléchargements et appuyez sur <strong>Installer</strong>.</li>
                </ol>
              </div>

              {/* Samsung / Xiaomi / Android guide */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-1.5">
                  <h4 className="text-xs font-black text-sky-300">📱 Samsung Galaxy (One UI)</h4>
                  <ol className="text-[11px] text-slate-300 space-y-1 list-decimal list-inside leading-relaxed">
                    <li>Téléchargez <strong>InstantMétéo.apk</strong> ou ouvrez Chrome / Samsung Internet.</li>
                    <li>Dans <em>Mes fichiers → Téléchargements</em>, touchez le fichier <code>.apk</code>.</li>
                    <li>Si demandé, activez <em>« Autoriser à partir de cette source »</em> puis touchez <strong>Installer</strong>.</li>
                  </ol>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-1.5">
                  <h4 className="text-xs font-black text-amber-300">📲 Xiaomi / Redmi / POCO (HyperOS / MIUI)</h4>
                  <ol className="text-[11px] text-slate-300 space-y-1 list-decimal list-inside leading-relaxed">
                    <li>Téléchargez <strong>InstantMétéo.apk</strong> depuis Chrome ou Mi Browser.</li>
                    <li>Ouvrez le gestionnaire de fichiers Xiaomi → dossier <em>Download</em>.</li>
                    <li>Autorisez l&apos;installation de sources inconnues pour votre navigateur puis validez <strong>Installer</strong>.</li>
                  </ol>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: IPHONE / IPAD & PWA UNIVERSELLE */}
          {activeTab === 'pwa_ios' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="rounded-2xl border border-sky-500/40 bg-gradient-to-br from-sky-950/50 via-slate-900 to-slate-950 p-4 sm:p-5 space-y-4 shadow-lg">
                <div className="flex items-start gap-3.5">
                  <img
                    src="/icon-192.png"
                    alt="Logo Officiel Instant Météo"
                    className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border-2 border-sky-400/60 shadow-lg object-cover shrink-0"
                  />
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white">
                      iPhone, iPad (iOS / iPadOS) &amp; PWA Mobile
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Sur iPhone et iPad, Apple n&apos;autorise pas les fichiers <code>.apk</code> (réservés à Android) : installez directement l&apos;application PWA officielle sur votre écran d&apos;accueil avec son icône native.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-2">
                  <h4 className="text-xs font-black text-sky-300 flex items-center gap-1.5">
                    <Share className="h-3.5 w-3.5" />
                    <span>Installation en 3 étapes sur iPhone / iPad (Safari ou Chrome iOS) :</span>
                  </h4>
                  <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                    <li>Touchez le bouton <strong>Partager</strong> (carré avec flèche vers le haut) dans la barre du navigateur.</li>
                    <li>Faites défiler et sélectionnez <strong>« Sur l&apos;écran d&apos;accueil »</strong>.</li>
                    <li>Touchez <strong>« Ajouter »</strong> en haut à droite : l&apos;icône Instant Météo apparaît parmi vos applis.</li>
                  </ol>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleInstallPWA}
                    className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs shadow-lg shadow-sky-600/30 transition active:scale-95 cursor-pointer"
                  >
                    <img src="/icon-32.png" alt="" className="h-4 w-4 rounded-sm" />
                    <span>Lancer l&apos;installation PWA</span>
                  </button>

                  <a
                    href={APK_METADATA.url}
                    download={APK_METADATA.fileName}
                    onClick={handleApkDownloadClick}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-bold text-xs transition cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>APK Android</span>
                  </a>

                  <a
                    href={AAB_METADATA.url}
                    download={AAB_METADATA.fileName}
                    onClick={handleAabDownloadClick}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 font-bold text-xs transition cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>AAB Android</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PC / ORDINATEUR (Windows, macOS, Linux, Chromebook) */}
          {activeTab === 'pc' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="rounded-2xl border border-blue-500/40 bg-gradient-to-br from-blue-950/60 via-slate-900 to-slate-950 p-4 sm:p-5 shadow-lg space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="relative shrink-0">
                    <img
                      src="/icon-128.png"
                      alt="Logo Instant Météo Bureau"
                      className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border-2 border-blue-400/40 shadow-xl object-cover"
                    />
                    <div className="absolute -bottom-1.5 -right-1.5 bg-blue-600 text-white rounded-full p-1 border border-slate-900 shadow">
                      <Monitor className="h-3 w-3" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base sm:text-lg font-black text-white">
                        PC Windows, macOS, Linux &amp; Chromebook
                      </h3>
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                        ✓ Application Bureau + APK
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                      Installez Instant Météo sur votre Bureau / Dock / Menu Démarrer via Chrome, Edge ou Brave, ou téléchargez l&apos;APK pour l&apos;installer sur un téléphone ou sous-système Android.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={handleInstallPWA}
                    className="flex-1 min-w-[200px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs transition shadow-lg shadow-blue-600/30 active:scale-95 cursor-pointer"
                  >
                    <img src="/icon-32.png" alt="" className="h-4 w-4 rounded" />
                    <span>Installer l&apos;Application Bureau (PWA)</span>
                  </button>

                  <a
                    href={APK_METADATA.url}
                    download={APK_METADATA.fileName}
                    onClick={handleApkDownloadClick}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white font-black text-xs transition shadow-lg shadow-emerald-600/20 active:scale-95 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Installer APK</span>
                  </a>

                  <a
                    href={AAB_METADATA.url}
                    download={AAB_METADATA.fileName}
                    onClick={handleAabDownloadClick}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600/90 hover:bg-indigo-500 text-white font-black text-xs transition shadow-lg shadow-indigo-600/20 active:scale-95 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Installer AAB</span>
                  </a>

                  <button
                    onClick={handleOpenNewTab}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 transition cursor-pointer"
                  >
                    <ExternalLink className="h-4 w-4 text-cyan-400" />
                    <span>Nouvel onglet</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-2">
                <h4 className="font-black text-xs text-white flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-blue-400" />
                  Comment installer sur ordinateur (Windows 10/11, Mac, Linux) :
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Cliquez sur <strong>« Installer l&apos;Application Bureau (PWA) »</strong> ou sur l&apos;icône d&apos;installation dans la barre d&apos;adresse (Chrome / Edge / Brave) pour créer une application autonome hors-ligne sur votre ordinateur.
                </p>
              </div>
            </div>
          )}

          {/* TAB 4: GRAND ÉCRAN */}
          {activeTab === 'fullscreen' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-950/40 via-slate-900 to-slate-950 p-5">
                <div className="flex items-start gap-4">
                  <div className="h-12 w-12 rounded-2xl bg-amber-600/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                    <Monitor className="h-6 w-6" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-base font-black text-white">
                      Affichage Grand Écran &amp; Mode Observatoire
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Profitez des cartes radars Doppler en haute résolution et des prévisions complètes en plein écran sur PC, tablette ou TV.
                    </p>

                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        onClick={onToggleFullscreen}
                        className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition shadow-lg shadow-amber-500/30 active:scale-95 cursor-pointer"
                      >
                        {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                        <span>{isFullscreen ? 'Quitter le Plein Écran' : 'Activer le Plein Écran (F11)'}</span>
                      </button>

                      <button
                        onClick={handleOpenNewTab}
                        className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs border border-slate-700 transition cursor-pointer"
                      >
                        <ExternalLink className="h-4 w-4 text-blue-400" />
                        <span>Ouvrir dans un Nouvel Onglet</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="border-t border-slate-800 bg-slate-950 p-3.5 px-5 flex items-center justify-between gap-2">
          <span className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>Instant Météo • APK Android &amp; PWA Tous Appareils</span>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition cursor-pointer"
          >
            Fermer
          </button>
        </div>

      </div>
    </div>
  );
};
