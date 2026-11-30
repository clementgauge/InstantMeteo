import React from 'react';
import { ShieldCheck, Cpu, SlidersHorizontal, AlertTriangle, Clock } from 'lucide-react';

export type DataProvenanceType = 'Officiel' | 'Calculé' | 'Estimé';

export function formatFreshnessLabel(isoOrDate?: string | number | Date | null): string {
  if (!isoOrDate) return 'Horodatage non disponible';
  const ts = isoOrDate instanceof Date ? isoOrDate.getTime() : new Date(isoOrDate).getTime();
  if (!Number.isFinite(ts)) return String(isoOrDate);
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'À l’instant';
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 48) return `Il y a ${diffH} h`;
  const diffD = Math.round(diffH / 24);
  return `Il y a ${diffD} j`;
}

interface DataProvenanceBadgeProps {
  provenance: DataProvenanceType;
  source?: string;
  updatedAt?: string | number | Date | null;
  compact?: boolean;
  isLightMode?: boolean;
  className?: string;
}

export const DataProvenanceBadge: React.FC<DataProvenanceBadgeProps> = ({
  provenance,
  source,
  updatedAt,
  compact = false,
  isLightMode = false,
  className = '',
}) => {
  const palette =
    provenance === 'Officiel'
      ? isLightMode
        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
        : 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
      : provenance === 'Calculé'
      ? isLightMode
        ? 'bg-sky-50 text-sky-800 border-sky-300'
        : 'bg-sky-950/70 text-sky-300 border-sky-500/40'
      : isLightMode
      ? 'bg-amber-50 text-amber-800 border-amber-300'
      : 'bg-amber-950/70 text-amber-300 border-amber-500/40';

  const Icon =
    provenance === 'Officiel' ? ShieldCheck : provenance === 'Calculé' ? Cpu : SlidersHorizontal;

  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono font-semibold tracking-tight ${palette}`}
        title={`Qualification de la donnée : ${provenance}${source ? ` — ${source}` : ''}`}
      >
        <Icon className="w-3 h-3 shrink-0" />
        <span>{provenance}</span>
      </span>
      {!compact && source && (
        <span
          className={`text-[11px] font-medium truncate max-w-[260px] ${
            isLightMode ? 'text-slate-700' : 'text-slate-300'
          }`}
          title={source}
        >
          Source : {source}
        </span>
      )}
      {updatedAt && (
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-mono tabular-nums ${
            isLightMode ? 'text-slate-600' : 'text-slate-400'
          }`}
        >
          <Clock className="w-3 h-3 shrink-0" />
          <span>{formatFreshnessLabel(updatedAt)}</span>
        </span>
      )}
    </div>
  );
};

interface MountainSafetyNoticeProps {
  isLightMode?: boolean;
  className?: string;
}

export const MountainSafetyNotice: React.FC<MountainSafetyNoticeProps> = ({
  isLightMode = false,
  className = '',
}) => {
  return (
    <div
      role="region"
      aria-label="Avertissement de sécurité en montagne"
      className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        isLightMode
          ? 'bg-amber-50 border-amber-300 text-amber-950'
          : 'bg-amber-950/40 border-amber-500/40 text-amber-100'
      } ${className}`}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className={`w-5 h-5 shrink-0 mt-0.5 ${
            isLightMode ? 'text-amber-700' : 'text-amber-400'
          }`}
        />
        <div className="text-xs sm:text-sm leading-relaxed">
          <span className="font-bold uppercase tracking-wider text-[11px] block mb-0.5">
            Prudence &amp; Référentiel Officiel Montagne
          </span>
          Consulter la vigilance officielle de Météo-France (
          <a
            href="https://vigilance.meteofrance.fr"
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold hover:opacity-80"
          >
            vigilance.meteofrance.fr
          </a>
          ) et le BERA officiel avant toute sortie en montagne.
        </div>
      </div>
      <DataProvenanceBadge provenance="Officiel" source="Vigilance Météo-France" compact isLightMode={isLightMode} />
    </div>
  );
};
