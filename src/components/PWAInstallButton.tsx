import React from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  compact = false,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Affiché uniquement quand le navigateur autorise l'installation et que l'appli n'est pas déjà installée
  if (!isInstallable || isInstalled) {
    return null;
  }

  return (
    <button
      id="pwa-install-app-btn"
      type="button"
      onClick={() => {
        void install();
      }}
      title="Installer l'application Instant Météo"
      aria-label="Installer l'application"
      className={
        className ||
        `inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow-sm transition active:scale-95 shrink-0 whitespace-nowrap cursor-pointer ${
          compact ? 'px-2.5 py-1 text-[10px]' : 'px-2.5 py-1.5 text-[11px] leading-tight'
        }`
      }
    >
      <Download className="h-3.5 w-3.5 shrink-0" />
      <span>Installer l&apos;application</span>
    </button>
  );
};
