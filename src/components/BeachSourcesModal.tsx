import React from 'react';
import { X, Database, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { BeachFullSnapshot } from '../services/beachWeatherService';

interface BeachSourcesModalProps {
  open: boolean;
  onClose: () => void;
  spotName: string;
  sources: BeachFullSnapshot['sources'];
  isLightMode?: boolean;
}

export const BeachSourcesModal: React.FC<BeachSourcesModalProps> = ({
  open,
  onClose,
  spotName,
  sources,
  isLightMode = false,
}) => {
  if (!open) return null;

  const panelCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#0b1324] border-slate-800 text-slate-100';
  const rowCls = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-900/60 border-slate-800';
  const mutedCls = isLightMode ? 'text-slate-500' : 'text-slate-400';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Sources des données marines et côtières"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-2xl rounded-xl border shadow-2xl overflow-hidden ${panelCls}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-500" />
            <div>
              <h3 className="text-sm sm:text-base font-bold">Sources &amp; méthodologie marine</h3>
              <p className={`text-xs ${mutedCls}`}>{spotName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-cyan-500 cursor-pointer ${mutedCls}`}
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
          {sources.map((src) => (
            <div key={src.name} className={`p-3.5 rounded-lg border space-y-1 ${rowCls}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{src.name}</span>
                <span className={`inline-flex items-center gap-1 text-xs font-medium ${
                  src.status === 'OK'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}>
                  {src.status === 'OK' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  <span>{src.status === 'OK' ? 'Connecté' : src.status === 'PARTIAL' ? 'Portail externe' : 'Secours'}</span>
                </span>
              </div>
              <div className={`text-xs ${mutedCls}`}>{src.role} · {src.resolution}</div>
              <div className="text-xs">{src.note}</div>
            </div>
          ))}

          <p className={`text-[11px] leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800 ${mutedCls}`}>
            Les horaires et hauteurs de marée sont estimés par modèle astronomique (cycle synodique lunaire et déphasage portuaire local). Pour toute navigation professionnelle ou approche de chenal, référez-vous aux prédictions officielles du SHOM. La puissance de houle est calculée en eau profonde selon P ≈ 0,49 × Hs² × Tp (kW/m).
          </p>
        </div>
      </div>
    </div>
  );
};
