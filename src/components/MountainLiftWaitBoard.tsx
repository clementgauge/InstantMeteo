import React, { useMemo, useState } from 'react';
import {
  CableCar,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  formatLiftStatusDetailFr,
  formatLiftWaitAgeFr,
  LiftWaitAggregate,
  LiftWaitCrowdState,
  resolveLiftWaitForDisplay,
} from '../services/liftWaitService';

export interface LiftDirectoryRow {
  id: string;
  name: string;
  ref: string | null;
  typeLabel: string;
  aerialway: string;
  liveStatus: 'open' | 'closed' | 'unknown';
  statusDetail: string | null;
  hours: string | null;
  lengthKm: number | null;
  capacity: number | null;
  occupancy: number | null;
  durationMin: number | null;
  officialWaitMin: number | null;
  bubble: boolean;
  heating: boolean;
  feature: any;
  waitDisplay: ReturnType<typeof resolveLiftWaitForDisplay>;
}

const QUICK_WAIT_OPTIONS: Array<{ label: string; minutes: number | null; state: LiftWaitCrowdState; cls: string }> = [
  { label: '0 min', minutes: 0, state: 'fluid', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20' },
  { label: '2 min', minutes: 2, state: 'fluid', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20' },
  { label: '5 min', minutes: 5, state: 'fluid', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20' },
  { label: '10 min', minutes: 10, state: 'moderate', cls: 'border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20' },
  { label: '15 min', minutes: 15, state: 'busy', cls: 'border-orange-500/40 bg-orange-500/10 text-orange-500 hover:bg-orange-500/20' },
  { label: '20 min', minutes: 20, state: 'busy', cls: 'border-rose-500/40 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20' },
  { label: '30+ min', minutes: 30, state: 'busy', cls: 'border-rose-500/50 bg-rose-500/15 text-rose-500 hover:bg-rose-500/25' },
  { label: 'Arrêt', minutes: null, state: 'stopped', cls: 'border-slate-500/40 bg-slate-500/10 text-slate-400 hover:bg-slate-500/20' },
];

export const LiftWaitQuickReporter: React.FC<{
  liftName: string;
  isLightMode: boolean;
  submitting: boolean;
  feedback?: { type: 'ok' | 'err'; text: string } | null;
  onReport: (liftName: string, minutes: number | null, state: LiftWaitCrowdState) => void;
}> = ({ liftName, isLightMode, submitting, feedback, onReport }) => {
  const [customMin, setCustomMin] = useState<string>('');
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_WAIT_OPTIONS.map((opt) => (
          <button
            key={opt.label}
            type="button"
            disabled={submitting}
            onClick={() => onReport(liftName, opt.minutes, opt.state)}
            className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${opt.cls}`}
          >
            {opt.label}
          </button>
        ))}
        <form
          className="inline-flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            const v = Number(customMin);
            if (!Number.isFinite(v) || v < 0 || v > 120) return;
            const st: LiftWaitCrowdState = v >= 15 ? 'busy' : v >= 6 ? 'moderate' : 'fluid';
            onReport(liftName, Math.round(v), st);
            setCustomMin('');
          }}
        >
          <input
            type="number"
            min={0}
            max={120}
            value={customMin}
            onChange={(e) => setCustomMin(e.target.value)}
            placeholder="Autre"
            aria-label="Autre temps d'attente en minutes"
            className={`w-16 rounded-md border px-2 py-1 text-[11px] tabular-nums outline-none ${
              isLightMode
                ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                : 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500'
            }`}
          />
          <button
            type="submit"
            disabled={submitting || !customMin}
            className="px-2 py-1 rounded-md bg-sky-600 text-white text-[11px] font-semibold hover:bg-sky-500 disabled:opacity-40 cursor-pointer"
          >
            OK
          </button>
        </form>
      </div>
      {feedback ? (
        <div
          className={`text-[11px] font-medium ${
            feedback.type === 'ok' ? 'text-emerald-500' : 'text-rose-500'
          }`}
        >
          {feedback.text}
        </div>
      ) : (
        <div className={`text-[10.5px] ${mutedCls}`}>
          Partagez l’attente réelle observée au départ : visible par tous pendant 90 min.
        </div>
      )}
    </div>
  );
};

interface MountainLiftWaitBoardProps {
  rows: LiftDirectoryRow[];
  waitsByLift: Record<string, LiftWaitAggregate>;
  windowMinutes: number;
  isLightMode: boolean;
  loadingWaits: boolean;
  submittingLift: string | null;
  reportFeedback: { liftName: string; type: 'ok' | 'err'; text: string } | null;
  onRefreshWaits: () => void;
  onFocusLift: (row: LiftDirectoryRow) => void;
  onReportWait: (liftName: string, minutes: number | null, state: LiftWaitCrowdState) => void;
}

export const MountainLiftWaitBoard: React.FC<MountainLiftWaitBoardProps> = ({
  rows,
  windowMinutes,
  isLightMode,
  loadingWaits,
  submittingLift,
  reportFeedback,
  onRefreshWaits,
  onFocusLift,
  onReportWait,
}) => {
  const [expanded, setExpanded] = useState<boolean>(true);
  const [query, setQuery] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'all' | 'open' | 'with_wait' | 'closed'>('all');
  const [reportingLiftId, setReportingLiftId] = useState<string | null>(null);

  const surfaceCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/75 border-slate-800 text-slate-100';
  const rowCls = isLightMode
    ? 'bg-slate-50/80 border-slate-200 hover:bg-slate-100/80'
    : 'bg-slate-950/60 border-slate-800/90 hover:bg-slate-800/50';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const stats = useMemo(() => {
    let open = 0;
    let closed = 0;
    let withWait = 0;
    for (const r of rows) {
      if (r.liveStatus === 'open') open++;
      else if (r.liveStatus === 'closed') closed++;
      if (r.waitDisplay.source !== 'none') withWait++;
    }
    return { total: rows.length, open, closed, withWait };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (filterMode === 'open' && r.liveStatus !== 'open') return false;
        if (filterMode === 'closed' && r.liveStatus !== 'closed') return false;
        if (filterMode === 'with_wait' && r.waitDisplay.source === 'none') return false;
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.typeLabel.toLowerCase().includes(q) ||
          (r.ref && r.ref.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const aHas = a.waitDisplay.source !== 'none' ? 0 : 1;
        const bHas = b.waitDisplay.source !== 'none' ? 0 : 1;
        if (aHas !== bHas) return aHas - bHas;
        const statusRank = (s: LiftDirectoryRow['liveStatus']) => (s === 'open' ? 0 : s === 'unknown' ? 1 : 2);
        const sr = statusRank(a.liveStatus) - statusRank(b.liveStatus);
        if (sr !== 0) return sr;
        return a.name.localeCompare(b.name, 'fr');
      });
  }, [rows, query, filterMode]);

  if (rows.length === 0) return null;

  return (
    <div className={`rounded-xl border overflow-hidden ${surfaceCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/70 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex flex-wrap items-center gap-2 text-left cursor-pointer"
        >
          <CableCar className="h-4 w-4 text-amber-500 shrink-0" />
          <span className="text-sm font-bold tracking-tight">
            Remontées mécaniques &amp; temps d’attente
          </span>
          <span className={`text-xs tabular-nums ${mutedCls}`}>
            {stats.open > 0 ? `${stats.open}/${stats.total} ouvertes` : `${stats.total} lignes`}
            {' · '}
            {stats.withWait > 0
              ? `${stats.withWait} avec attente en direct`
              : 'Aucune attente signalée pour l’instant'}
          </span>
          {expanded ? <ChevronUp className="h-4 w-4 opacity-70" /> : <ChevronDown className="h-4 w-4 opacity-70" />}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefreshWaits}
            disabled={loadingWaits}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
              isLightMode
                ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
            } disabled:opacity-50`}
          >
            <RefreshCw className={`h-3 w-3 ${loadingWaits ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-3 sm:p-4 space-y-3">
          {/* Transparent honesty note + filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {(
                [
                  { id: 'all', label: `Toutes (${stats.total})` },
                  { id: 'open', label: `Ouvertes (${stats.open})` },
                  { id: 'with_wait', label: `Attente connue (${stats.withWait})` },
                  { id: 'closed', label: `Fermées (${stats.closed})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer transition ${
                    filterMode === tab.id
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : isLightMode
                      ? 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className={`h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${mutedCls}`} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher une remontée…"
                className={`pl-8 pr-7 py-1.5 rounded-lg border text-xs outline-none w-52 sm:w-60 ${
                  isLightMode
                    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                    : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500'
                }`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Effacer"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer ${mutedCls}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <p className={`text-[11px] leading-relaxed ${mutedCls}`}>
            Les temps d’attente publics n’étant pas diffusés en open data par les exploitants, aucune durée n’est inventée :{' '}
            <strong>N/C</strong> signifie qu’aucun capteur officiel ni signalement skieur récent (moins de {windowMinutes} min) n’est disponible. Cliquez sur <strong>Attente</strong> pour partager le temps réel devant une remontée.
          </p>

          {/* Compact Lift Lines List */}
          <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
            {filtered.length === 0 ? (
              <div className={`text-xs py-6 text-center ${mutedCls}`}>
                Aucune remontée ne correspond à ce filtre.
              </div>
            ) : (
              filtered.map((row) => {
                const isReporting = reportingLiftId === row.id;
                const statusTxt = formatLiftStatusDetailFr(row.liveStatus, row.statusDetail);
                const statusDotCls =
                  row.liveStatus === 'open'
                    ? 'bg-emerald-500'
                    : row.statusDetail === 'delayed' || row.statusDetail === 'on_hold'
                    ? 'bg-orange-500'
                    : row.liveStatus === 'closed'
                    ? 'bg-slate-400'
                    : 'bg-amber-400';

                return (
                  <div key={row.id} className={`rounded-lg border p-2.5 transition ${rowCls}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className={`inline-block h-2.5 w-2.5 rounded-full shrink-0 ${statusDotCls}`}
                          title={statusTxt}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold truncate">
                              {row.ref ? `${row.ref} · ` : ''}
                              {row.name}
                            </span>
                            <span className={`text-[10.5px] font-medium ${mutedCls}`}>
                              {row.typeLabel}
                            </span>
                          </div>
                          <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] tabular-nums ${mutedCls}`}>
                            <span>{statusTxt}</span>
                            {row.hours && <span>· {row.hours}</span>}
                            {row.durationMin !== null && <span>· Trajet ~{row.durationMin} min</span>}
                            {row.capacity !== null && <span>· {row.capacity.toLocaleString('fr-FR')} p/h</span>}
                            {row.lengthKm !== null && row.lengthKm > 0 && <span>· {row.lengthKm.toFixed(2)} km</span>}
                            {row.waitDisplay.source === 'community' && row.waitDisplay.latestAt && (
                              <span className="inline-flex items-center gap-0.5 text-sky-400">
                                <Users className="h-2.5 w-2.5" />
                                {row.waitDisplay.reportCount} avis · {formatLiftWaitAgeFr(row.waitDisplay.latestAt)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold tabular-nums ${row.waitDisplay.badgeTextCls}`}
                          title={
                            row.waitDisplay.source === 'official'
                              ? 'Temps d’attente officiel'
                              : row.waitDisplay.source === 'community'
                              ? `Temps d’attente signalé (${row.waitDisplay.reportCount} avis récent${row.waitDisplay.reportCount > 1 ? 's' : ''})`
                              : 'Temps d’attente non communiqué'
                          }
                        >
                          <Clock className="h-3 w-3" />
                          <span>{row.waitDisplay.shortLabel}</span>
                        </span>

                        <button
                          type="button"
                          onClick={() => onFocusLift(row)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer transition ${
                            isLightMode
                              ? 'border-cyan-300 bg-cyan-50 text-cyan-800 hover:bg-cyan-100'
                              : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                          }`}
                          title="Centrer la carte 3D sur cette ligne de remontée"
                        >
                          <Crosshair className="h-3 w-3" />
                          <span>Voir</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setReportingLiftId((cur) => (cur === row.id ? null : row.id))}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer transition ${
                            isReporting
                              ? 'bg-sky-600 border-sky-600 text-white'
                              : isLightMode
                              ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                              : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          <span>Attente</span>
                        </button>
                      </div>
                    </div>

                    {isReporting && (
                      <div className={`mt-2 pt-2 border-t ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
                        <LiftWaitQuickReporter
                          liftName={row.name}
                          isLightMode={isLightMode}
                          submitting={submittingLift === row.name}
                          feedback={
                            reportFeedback && reportFeedback.liftName === row.name
                              ? { type: reportFeedback.type, text: reportFeedback.text }
                              : null
                          }
                          onReport={onReportWait}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
