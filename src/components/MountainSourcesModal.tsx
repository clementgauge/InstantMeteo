import React from 'react';
import { X, Database, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { MountainSourceAge } from '../types/mountain';
import { formatAgeLabel } from '../services/mountainStore';

interface MountainSourcesModalProps {
  open: boolean;
  onClose: () => void;
  sources: MountainSourceAge[];
  resortName: string;
  isLightMode?: boolean;
}

export const MountainSourcesModal: React.FC<MountainSourcesModalProps> = ({
  open,
  onClose,
  sources,
  resortName,
  isLightMode = false,
}) => {
  if (!open) return null;

  const panelCls = isLightMode ? 'bg-white text-slate-900 border-slate-200' : 'bg-[#0b1324] text-slate-100 border-slate-800';
  const rowBorder = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const muted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mountain-sources-title"
    >
      <div className={`w-full max-w-2xl max-h-[85vh] flex flex-col rounded-xl border ${panelCls} shadow-2xl overflow-hidden`}>
        <div className={`px-5 py-4 border-b ${rowBorder} flex items-center justify-between gap-3`}>
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
              <Database className="h-4 w-4" />
              <span>Traçabilité, âges &amp; licences · {resortName}</span>
            </div>
            <h2 id="mountain-sources-title" className="text-base font-bold mt-0.5">
              Sources de données &amp; mentions légales
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-lg border ${rowBorder} p-1.5 hover:border-sky-500 cursor-pointer`}
            aria-label="Fermer le tiroir des sources"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto divide-y divide-slate-800/30 p-5 space-y-3">
          {sources.map((src) => {
            const isOk = src.status === 'OK';
            return (
              <div key={src.id} className="pt-3 first:pt-0 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    {isOk ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
                    )}
                    <span>{src.label}</span>
                  </div>
                  <span className="text-xs tabular-nums flex items-center gap-1 text-sky-400 font-medium">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{formatAgeLabel(src.ageMinutes, src.status === 'UNCONFIGURED' ? 'Clé serveur requise' : 'N/D')}</span>
                  </span>
                </div>
                <div className={`text-xs ${muted}`}>
                  Fournisseur : <span className={`font-semibold ${isLightMode ? 'text-slate-900' : 'text-slate-200'}`}>{src.provider}</span> · Licence : {src.license}
                </div>
                <div className={`text-xs ${muted}`}>
                  {src.detail}
                  {src.updatedAt ? ` · Horodatage : ${new Date(src.updatedAt).toLocaleString('fr-FR')}` : ''}
                </div>
              </div>
            );
          })}

          <div className={`mt-4 pt-3 border-t ${rowBorder} text-[11px] ${muted} leading-relaxed`}>
            Mention légale Suisse : mesures automatiques IMIS et bulletins CAAML fournis par{' '}
            <a
              href="https://www.slf.ch/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-400 underline"
            >
              WSL Institute for Snow and Avalanche Research SLF
            </a>{' '}
            (CC BY 4.0). Bulletins et observations France : Météo-France (Licence Ouverte 2.0). Relief : Mapterhorn / Terrarium ; neige optique satellite : NASA EOSDIS GIBS.
          </div>
        </div>
      </div>
    </div>
  );
};
