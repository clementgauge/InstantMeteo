import { normalizeLiftWaitKey } from '../utils/trailStatusMatcher';

export type LiftWaitCrowdState = 'fluid' | 'moderate' | 'busy' | 'stopped';

export interface LiftWaitAggregate {
  liftKey: string;
  liftName: string;
  waitMinutes: number | null;
  minMinutes: number | null;
  maxMinutes: number | null;
  crowdState: LiftWaitCrowdState;
  reportCount: number;
  latestAt: string;
  latestReporter: string;
  source: 'official' | 'community';
}

export interface ResortLiftWaitsSummary {
  resortId: string;
  windowMinutes: number;
  updatedAt: string;
  totalReports: number;
  byLift: Record<string, LiftWaitAggregate>;
}

export async function fetchResortLiftWaits(resortId: string): Promise<ResortLiftWaitsSummary | null> {
  if (!resortId) return null;
  try {
    const res = await fetch(`/api/mountain/lift-waits?resortId=${encodeURIComponent(resortId)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data !== 'object' || !data.byLift) return null;
    return data as ResortLiftWaitsSummary;
  } catch {
    return null;
  }
}

export async function submitLiftWaitReport(params: {
  resortId: string;
  liftName: string;
  waitMinutes: number | null;
  crowdState?: LiftWaitCrowdState;
  reporterPseudo?: string;
}): Promise<{ ok: boolean; summary?: ResortLiftWaitsSummary; error?: string }> {
  try {
    const res = await fetch('/api/mountain/lift-waits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resortId: params.resortId,
        liftKey: normalizeLiftWaitKey(params.liftName),
        liftName: params.liftName,
        waitMinutes: params.waitMinutes,
        crowdState: params.crowdState,
        reporterPseudo: params.reporterPseudo || 'Skieur',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data?.error || 'Impossible d’enregistrer le signalement.' };
    }
    return { ok: true, summary: data?.summary as ResortLiftWaitsSummary | undefined };
  } catch {
    return { ok: false, error: 'Erreur réseau lors de l’envoi du signalement.' };
  }
}

export interface ResolvedLiftWaitDisplay {
  waitMinutes: number | null;
  crowdState: LiftWaitCrowdState | 'unknown';
  source: 'official' | 'community' | 'none';
  reportCount: number;
  latestAt: string | null;
  shortLabel: string;
  colorHex: string;
  badgeTextCls: string;
}

export function resolveLiftWaitForDisplay(params: {
  liftName: string;
  liveStatus: 'open' | 'closed' | 'unknown';
  statusDetail?: string | null;
  officialWaitMin?: number | null;
  waitsByLift?: Record<string, LiftWaitAggregate> | null;
  aerialway?: string | null;
}): ResolvedLiftWaitDisplay {
  const { liftName, liveStatus, statusDetail, officialWaitMin, waitsByLift, aerialway } = params;

  const baseTypeColor =
    aerialway === 'gondola' || aerialway === 'cable_car' || aerialway === 'funicular' || aerialway === 'mixed_lift'
      ? '#38bdf8'
      : aerialway === 'magic_carpet' || aerialway === 'rope_tow'
      ? '#a78bfa'
      : '#f59e0b';

  if (typeof officialWaitMin === 'number' && Number.isFinite(officialWaitMin)) {
    const mins = Math.max(0, Math.round(officialWaitMin));
    const state: LiftWaitCrowdState = mins >= 15 ? 'busy' : mins >= 6 ? 'moderate' : 'fluid';
    const colorHex = state === 'busy' ? '#ef4444' : state === 'moderate' ? '#f97316' : '#10b981';
    return {
      waitMinutes: mins,
      crowdState: state,
      source: 'official',
      reportCount: 1,
      latestAt: null,
      shortLabel: `${mins} min`,
      colorHex,
      badgeTextCls:
        state === 'busy'
          ? 'text-rose-500 border-rose-500/40 bg-rose-500/10'
          : state === 'moderate'
          ? 'text-amber-500 border-amber-500/40 bg-amber-500/10'
          : 'text-emerald-500 border-emerald-500/40 bg-emerald-500/10',
    };
  }

  const key = normalizeLiftWaitKey(liftName);
  const comm = key && waitsByLift ? waitsByLift[key] : undefined;
  if (comm) {
    if (comm.crowdState === 'stopped') {
      return {
        waitMinutes: null,
        crowdState: 'stopped',
        source: 'community',
        reportCount: comm.reportCount,
        latestAt: comm.latestAt,
        shortLabel: 'Arrêt',
        colorHex: '#ef4444',
        badgeTextCls: 'text-rose-500 border-rose-500/40 bg-rose-500/10',
      };
    }
    if (typeof comm.waitMinutes === 'number') {
      const mins = comm.waitMinutes;
      const state: LiftWaitCrowdState = mins >= 15 ? 'busy' : mins >= 6 ? 'moderate' : 'fluid';
      const colorHex = state === 'busy' ? '#ef4444' : state === 'moderate' ? '#f97316' : '#10b981';
      return {
        waitMinutes: mins,
        crowdState: state,
        source: 'community',
        reportCount: comm.reportCount,
        latestAt: comm.latestAt,
        shortLabel: `~${mins} min`,
        colorHex,
        badgeTextCls:
          state === 'busy'
            ? 'text-rose-500 border-rose-500/40 bg-rose-500/10'
            : state === 'moderate'
            ? 'text-amber-500 border-amber-500/40 bg-amber-500/10'
            : 'text-emerald-500 border-emerald-500/40 bg-emerald-500/10',
      };
    }
  }

  if (statusDetail === 'delayed' || statusDetail === 'on_hold') {
    return {
      waitMinutes: null,
      crowdState: 'stopped',
      source: 'none',
      reportCount: 0,
      latestAt: null,
      shortLabel: statusDetail === 'delayed' ? 'Retardée' : 'En pause',
      colorHex: '#f97316',
      badgeTextCls: 'text-orange-500 border-orange-500/40 bg-orange-500/10',
    };
  }

  if (liveStatus === 'closed') {
    return {
      waitMinutes: null,
      crowdState: 'unknown',
      source: 'none',
      reportCount: 0,
      latestAt: null,
      shortLabel: statusDetail === 'scheduled' ? 'Prévue' : 'Fermée',
      colorHex: '#94a3b8',
      badgeTextCls: 'text-slate-400 border-slate-500/30 bg-slate-500/10',
    };
  }

  return {
    waitMinutes: null,
    crowdState: 'unknown',
    source: 'none',
    reportCount: 0,
    latestAt: null,
    shortLabel: 'N/C',
    colorHex: baseTypeColor,
    badgeTextCls: 'text-slate-400 border-slate-500/30 bg-slate-500/10',
  };
}

export function formatLiftWaitAgeFr(iso: string | null): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 1) return 'à l’instant';
  if (mins < 60) return `il y a ${mins} min`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `il y a ${h}h${String(rem).padStart(2, '0')}` : `il y a ${h}h`;
}

export function formatLiftStatusDetailFr(status: 'open' | 'closed' | 'unknown', detail?: string | null): string {
  if (detail === 'delayed') return 'Ouverture retardée';
  if (detail === 'on_hold') return 'En pause / Arrêt temporaire';
  if (detail === 'scheduled') return 'Prévue / Programmée';
  if (detail === 'out_period') return 'Hors période';
  if (status === 'open') return 'Ouverte';
  if (status === 'closed') return 'Fermée';
  return 'Statut N/P';
}
