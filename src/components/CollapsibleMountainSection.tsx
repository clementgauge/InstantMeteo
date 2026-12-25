import React from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleMountainSectionProps {
  id: string;
  title: string;
  subtitle?: string;
  summary?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  expanded: boolean;
  onToggle: (id: string) => void;
  isLightMode?: boolean;
  children: React.ReactNode;
  bodyClassName?: string;
}

export const CollapsibleMountainSection: React.FC<CollapsibleMountainSectionProps> = ({
  id,
  title,
  subtitle,
  summary,
  icon,
  badge,
  expanded,
  onToggle,
  isLightMode = false,
  children,
  bodyClassName = '',
}) => {
  const cardCls = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-[#0b1324] border-slate-800/90';
  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800/90';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';
  const hoverCls = isLightMode ? 'hover:bg-slate-50/90' : 'hover:bg-slate-900/60';
  const pillCls = isLightMode
    ? 'bg-slate-100 text-slate-700 border-slate-200'
    : 'bg-slate-900/80 text-slate-300 border-slate-700/80';

  return (
    <section
      id={`mountain-section-${id}`}
      className={`rounded-xl border ${cardCls} overflow-hidden transition-colors`}
    >
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={expanded}
        aria-controls={`mountain-section-body-${id}`}
        className={`w-full px-4 sm:px-5 py-3.5 text-left flex flex-wrap items-center justify-between gap-3 cursor-pointer transition-colors ${hoverCls} ${
          expanded ? `border-b ${borderCls}` : ''
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          {icon && (
            <span
              className={`shrink-0 flex h-8 w-8 items-center justify-center rounded-lg border ${
                isLightMode
                  ? 'bg-sky-50 border-sky-200/80 text-sky-600'
                  : 'bg-sky-500/10 border-sky-500/25 text-sky-400'
              }`}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold tracking-tight">{title}</span>
              {badge}
            </div>
            {subtitle && (
              <p className={`text-xs ${mutedCls} mt-0.5 truncate`}>{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 ml-auto">
          {!expanded && summary && (
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium tabular-nums ${pillCls}`}
            >
              {summary}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              expanded
                ? isLightMode
                  ? 'border-sky-300 bg-sky-50 text-sky-700'
                  : 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                : `${borderCls} ${mutedCls}`
            }`}
          >
            <span>{expanded ? 'Replier' : 'Déplier'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </span>
        </div>
      </button>

      {!expanded && summary && (
        <div
          className={`sm:hidden px-4 pb-3 -mt-1 text-[11px] font-medium tabular-nums ${mutedCls}`}
        >
          {summary}
        </div>
      )}

      {expanded && (
        <div id={`mountain-section-body-${id}`} className={bodyClassName}>
          {children}
        </div>
      )}
    </section>
  );
};
