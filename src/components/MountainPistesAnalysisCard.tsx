import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CableCar,
  Clock,
  Compass,
  ExternalLink,
  Mountain,
  RefreshCw,
  Route,
  Search,
  ShieldAlert,
  Snowflake,
  Wind,
} from 'lucide-react';
import { MountainTelemetrySnapshot } from '../types/mountain';
import { formatAgeLabel } from '../services/mountainStore';
import { matchTrailToLiveRecord, resolveOsmTrailStatus } from '../utils/trailStatusMatcher';
import {
  buildAllSkiDisciplineAnalyses,
  type DisciplineAnalysis,
  type WinterActivityId,
} from '../utils/skiActivityAnalysis';

interface MountainPistesAnalysisCardProps {
  snapshot: MountainTelemetrySnapshot;
  isLightMode?: boolean;
  onRefreshOperations?: () => void;
  isRefreshing?: boolean;
  onSelectTrail?: (name: string, kind: 'piste' | 'lift') => void;
}

type DirectoryActivityFilter = 'all' | 'downhill' | 'nordic' | 'freeride_skitour' | 'snow_park' | 'sled_hike';

const DIRECTORY_ACTIVITY_TABS: Array<{ id: DirectoryActivityFilter; label: string }> = [
  { id: 'all', label: 'Toutes glisses' },
  { id: 'downhill', label: 'Ski alpin' },
  { id: 'nordic', label: 'Ski de fond' },
  { id: 'freeride_skitour', label: 'Freeride & Rando' },
  { id: 'snow_park', label: 'Snowpark' },
  { id: 'sled_hike', label: 'Raquettes & Luge' },
];

function computeOpenPct(open: number | null | undefined, total: number | null | undefined): number | null {
  if (typeof open !== 'number' || typeof total !== 'number' || total <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((open / total) * 100)));
}

function mapOsmActivityToDirFilter(act: string): DirectoryActivityFilter {
  if (act === 'nordic') return 'nordic';
  if (act === 'freeride' || act === 'skitour') return 'freeride_skitour';
  if (act === 'snow_park') return 'snow_park';
  if (act === 'sled' || act === 'hike' || act === 'sleigh') return 'sled_hike';
  return 'downhill';
}

function toneTextClass(tone: DisciplineAnalysis['tone']): string {
  if (tone === 'emerald') return 'text-emerald-400';
  if (tone === 'sky') return 'text-sky-400';
  if (tone === 'amber') return 'text-amber-400';
  if (tone === 'rose') return 'text-rose-400';
  return 'text-slate-400';
}

export const MountainPistesAnalysisCard: React.FC<MountainPistesAnalysisCardProps> = ({
  snapshot,
  isLightMode = false,
  onRefreshOperations,
  isRefreshing = false,
  onSelectTrail,
}) => {
  const { resort, domainOperations: ops, pistesData } = snapshot;
  const [activeActivity, setActiveActivity] = useState<WinterActivityId>('alpine');
  const [directoryTab, setDirectoryTab] = useState<'slopes' | 'lifts'>('slopes');
  const [dirActivityFilter, setDirActivityFilter] = useState<DirectoryActivityFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [trailQuery, setTrailQuery] = useState('');
  const [showAllRows, setShowAllRows] = useState(false);

  const cardCls = isLightMode
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : 'bg-[#0b1324] border-slate-800/90 text-slate-100';
  const subBoxCls = isLightMode
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-900/75 border-slate-800 text-slate-100';
  const borderCls = isLightMode ? 'border-slate-200' : 'border-slate-800';
  const mutedCls = isLightMode ? 'text-slate-600' : 'text-slate-400';

  const slopesPct = computeOpenPct(ops.slopesOpen, ops.slopesTotal);
  const liftsPct = computeOpenPct(ops.liftsOpen, ops.liftsTotal);
  const kmPct = computeOpenPct(ops.openKm, ops.totalKm);

  const peakGust = snapshot.windPeakGust.value ?? snapshot.windPeakSpeed.value ?? 0;
  const lpnM = snapshot.rainSnowLimit.value;

  const osmActivities = pistesData?.summary?.activities || [];
  const osmDiff = pistesData?.summary?.downhillByDifficulty;

  // All 6 winter ski disciplines analyzed deeply in parallel
  const disciplineAnalyses = useMemo(() => buildAllSkiDisciplineAnalyses(snapshot), [snapshot]);
  const selectedAnalysis = useMemo(
    () => disciplineAnalyses.find((d) => d.id === activeActivity) || disciplineAnalyses[0],
    [disciplineAnalyses, activeActivity]
  );

  const handleSelectDiscipline = (disc: DisciplineAnalysis) => {
    setActiveActivity(disc.id);
    setDirActivityFilter(disc.directoryFilter);
    setDirectoryTab('slopes');
    setShowAllRows(false);
  };

  // Difficulty breakdown cards (Alpine Vertes/Bleues, Rouges, Noires + Itinéraires/Ski-routes)
  const difficultyRows = useMemo(() => {
    const lrDiff = ops.slopesByDifficulty;
    const rows = [
      {
        key: 'easy',
        label: 'Vertes & Bleues (Faciles)',
        dotCls: 'bg-sky-500',
        barCls: 'bg-sky-500',
        open: lrDiff?.easy?.open ?? null,
        total: lrDiff?.easy?.total ?? null,
        openKm: lrDiff?.easy?.open_km ?? null,
        totalKm: lrDiff?.easy?.total_km ?? null,
        osmCount: (osmDiff?.green?.count ?? 0) + (osmDiff?.blue?.count ?? 0),
        osmKm: Number(((osmDiff?.green?.lengthKm ?? 0) + (osmDiff?.blue?.lengthKm ?? 0)).toFixed(1)),
        altitudeZone: `${resort.altitudeBase}–${resort.altitudeMid} m`,
        snowHint:
          lpnM !== null && lpnM > resort.altitudeBase + 150
            ? `Douceur sous ${lpnM} m en bas · privilégier le matin`
            : 'Neige travaillée / damée sur le bas et cœur du domaine',
      },
      {
        key: 'intermediate',
        label: 'Rouges (Intermédiaires)',
        dotCls: 'bg-rose-500',
        barCls: 'bg-rose-500',
        open: lrDiff?.intermediate?.open ?? null,
        total: lrDiff?.intermediate?.total ?? null,
        openKm: lrDiff?.intermediate?.open_km ?? null,
        totalKm: lrDiff?.intermediate?.total_km ?? null,
        osmCount: osmDiff?.red?.count ?? 0,
        osmKm: Number((osmDiff?.red?.lengthKm ?? 0).toFixed(1)),
        altitudeZone: `${resort.altitudeMid}–${resort.altitudePeak} m`,
        snowHint:
          lpnM !== null && lpnM <= resort.altitudeMid
            ? 'Accroche froide et sèche sur la majorité des secteurs'
            : `Accroche optimale au-dessus de ${lpnM ?? resort.altitudeMid} m`,
      },
      {
        key: 'difficult',
        label: 'Noires (Expertes)',
        dotCls: 'bg-slate-950 border border-slate-500',
        barCls: 'bg-indigo-500',
        open: lrDiff?.difficult?.open ?? null,
        total: lrDiff?.difficult?.total ?? null,
        openKm: lrDiff?.difficult?.open_km ?? null,
        totalKm: lrDiff?.difficult?.total_km ?? null,
        osmCount: osmDiff?.black?.count ?? 0,
        osmKm: Number((osmDiff?.black?.lengthKm ?? 0).toFixed(1)),
        altitudeZone: `${resort.altitudeMid + 150}–${resort.altitudePeak} m`,
        snowHint:
          peakGust >= 50
            ? `Pentes raides exposées aux rafales (${peakGust} km/h)`
            : 'Secteurs raides d’altitude · neige froide et technique',
      },
    ];
    if ((lrDiff?.other && (lrDiff.other.total ?? 0) > 0) || (osmDiff?.other?.count ?? 0) > 0) {
      rows.push({
        key: 'other',
        label: 'Ski-Routes & Itinéraires',
        dotCls: 'bg-purple-500',
        barCls: 'bg-purple-500',
        open: lrDiff?.other?.open ?? null,
        total: lrDiff?.other?.total ?? null,
        openKm: lrDiff?.other?.open_km ?? null,
        totalKm: lrDiff?.other?.total_km ?? null,
        osmCount: osmDiff?.other?.count ?? 0,
        osmKm: Number((osmDiff?.other?.lengthKm ?? 0).toFixed(1)),
        altitudeZone: `${resort.altitudeMid}–${resort.altitudePeak} m`,
        snowHint: 'Itinéraires freeride, zones non damées et liaisons',
      });
    }
    return rows;
  }, [ops.slopesByDifficulty, osmDiff, resort, lpnM, peakGust]);

  // Lifts breakdown by type
  const liftBreakdown = useMemo(() => {
    const lrLifts = ops.liftsByType;
    const osmLifts = pistesData?.summary?.liftsByType || {};
    const items = [
      {
        label: 'Télécabines & Téléphériques',
        open: lrLifts?.gondola?.open ?? null,
        total: lrLifts?.gondola?.total ?? null,
        osmCount: (osmLifts.gondola ?? 0) + (osmLifts.cable_car ?? 0) + (osmLifts.mixed_lift ?? 0) + (osmLifts.funicular ?? 0),
      },
      {
        label: 'Télésièges',
        open: lrLifts?.chairlift?.open ?? null,
        total: lrLifts?.chairlift?.total ?? null,
        osmCount: osmLifts.chair_lift ?? 0,
      },
      {
        label: 'Téléskis',
        open: lrLifts?.drag_lift?.open ?? null,
        total: lrLifts?.drag_lift?.total ?? null,
        osmCount: (osmLifts.drag_lift ?? 0) + (osmLifts.platter ?? 0) + (osmLifts['t-bar'] ?? 0),
      },
      {
        label: 'Tapis & Fils neige',
        open: lrLifts?.carpet?.open ?? null,
        total: lrLifts?.carpet?.total ?? null,
        osmCount: (osmLifts.magic_carpet ?? 0) + (osmLifts.rope_tow ?? 0),
      },
    ];
    return items.filter((it) => it.total !== null || it.osmCount > 0);
  }, [ops.liftsByType, pistesData?.summary?.liftsByType]);

  // Unified, activity-filterable & consolidated directory merging LiftRadar live details + named OSM trails
  const { directoryAllRows, statusCounts } = useMemo(() => {
    const q = trailQuery.trim().toLowerCase();

    type DirectoryRow = {
      id: string;
      name: string;
      tag: string;
      metaNote: string;
      dirGroup: DirectoryActivityFilter;
      status: 'open' | 'closed' | 'unknown';
      lengthLabel: string;
      elevLabel: string;
      dotColor: string;
    };

    let baseRows: DirectoryRow[] = [];

    if (directoryTab === 'slopes') {
      const liveSlopes = ops.individualSlopes || [];
      const osmFeatures = pistesData?.pistesGeoJson?.features || [];

      // Pre-index named OSM metadata by trail name to enrich LiftRadar entries (grooming, lit, snowmaking)
      const osmByName = new Map<string, { snowmaking: boolean; lit: boolean; groomingLabel: string | null }>();
      for (const f of osmFeatures) {
        const p = f?.properties || {};
        if (!p.isNamed && !p.name) continue;
        const k = String(p.name || '').toLowerCase();
        const prev = osmByName.get(k);
        osmByName.set(k, {
          snowmaking: Boolean(prev?.snowmaking || p.snowmaking),
          lit: Boolean(prev?.lit || p.lit),
          groomingLabel: p.groomingLabel || prev?.groomingLabel || null,
        });
      }

      const liveRows: DirectoryRow[] = liveSlopes.map((s) => {
        const lowerName = s.name.toLowerCase();
        const isPark = lowerName.includes('snowpark') || lowerName.includes('boardercross') || lowerName.includes('park');
        const isRoute = s.difficulty === 'ski_route' || lowerName.includes('itinéraire') || lowerName.includes('freeride');
        const dirGroup: DirectoryActivityFilter = isPark ? 'snow_park' : isRoute ? 'freeride_skitour' : 'downhill';

        const osmMeta = osmByName.get(lowerName);
        const notes: string[] = [];
        if (osmMeta?.snowmaking) notes.push('Neige de culture');
        if (osmMeta?.lit) notes.push('Éclairée');
        if (osmMeta?.groomingLabel) notes.push(osmMeta.groomingLabel);

        const diffLabel =
          s.colour === 'green' || s.difficulty === 'novice'
            ? 'Verte'
            : s.colour === 'blue' || s.difficulty === 'easy'
            ? 'Bleue'
            : s.colour === 'red' || s.difficulty === 'intermediate'
            ? 'Rouge'
            : s.colour === 'black' || s.difficulty === 'advanced' || s.difficulty === 'expert'
            ? 'Noire'
            : isPark
            ? 'Snowpark'
            : isRoute
            ? 'Itinéraire / Ski-route'
            : 'Piste alpine';

        return {
          id: `lr-s-${s.id}`,
          name: s.name,
          tag: diffLabel,
          metaNote: notes.join(' · '),
          dirGroup,
          status: s.status,
          lengthLabel: s.lengthM ? `${(s.lengthM / 1000).toFixed(2)} km` : '—',
          elevLabel: s.bottomM && s.topM ? `${s.bottomM}–${s.topM} m` : '—',
          dotColor:
            s.colour === 'green' || s.difficulty === 'novice'
              ? '#22c55e'
              : s.colour === 'blue' || s.difficulty === 'easy'
              ? '#2563eb'
              : s.colour === 'red' || s.difficulty === 'intermediate'
              ? '#ef4444'
              : s.colour === 'black' || s.difficulty === 'advanced'
              ? '#0f172a'
              : isPark
              ? '#f97316'
              : '#a855f7',
        };
      });

      // Consolidate multi-segment named OSM features into 1 trail row with summed km
      // Exclude unnamed generic alpine fragments when LiftRadar already provides real slopes
      const consolidatedOsm = new Map<
        string,
        {
          id: string;
          name: string;
          ref: string | null;
          act: string;
          actLabel: string;
          diffLabel: string;
          totalKm: number;
          segCount: number;
          groomingLabel: string | null;
          lit: boolean;
          snowmaking: boolean;
          color: string;
        }
      >();

      for (let idx = 0; idx < osmFeatures.length; idx++) {
        const f = osmFeatures[idx];
        const props = f?.properties || {};
        const act = String(props.activity || 'downhill');
        const isNamed = props.isNamed !== false;

        // Skip generic unnamed segments ("Ski alpin & Snowboard") and connection micro-links
        if (!isNamed || act === 'connection') continue;

        const fName = String(props.name || '').trim();
        if (!fName) continue;

        // Skip OSM alpine tracks already matched in LiftRadar live records (to avoid duplicates)
        if (act === 'downhill' && liveSlopes.length > 0 && matchTrailToLiveRecord(fName, liveSlopes, props.ref) !== null) {
          continue;
        }

        const dedupKey = `${fName.toLowerCase()}::${act}`;
        const segLen = typeof props.lengthKm === 'number' ? props.lengthKm : 0;
        const prev = consolidatedOsm.get(dedupKey);
        if (prev) {
          prev.totalKm = Number((prev.totalKm + segLen).toFixed(2));
          prev.segCount += 1;
          prev.lit = prev.lit || Boolean(props.lit);
          prev.snowmaking = prev.snowmaking || Boolean(props.snowmaking);
          if (!prev.groomingLabel && props.groomingLabel) prev.groomingLabel = String(props.groomingLabel);
        } else {
          consolidatedOsm.set(dedupKey, {
            id: `osm-p-${props.id || idx}`,
            name: fName,
            ref: props.ref ? String(props.ref) : null,
            act,
            actLabel: String(props.activityLabel || 'Ski'),
            diffLabel: String(props.difficultyLabel || ''),
            totalKm: segLen,
            segCount: 1,
            groomingLabel: props.groomingLabel ? String(props.groomingLabel) : null,
            lit: Boolean(props.lit),
            snowmaking: Boolean(props.snowmaking),
            color: String(props.color || '#2563eb'),
          });
        }
      }

      const osmRows: DirectoryRow[] = [];
      for (const item of consolidatedOsm.values()) {
        // When LiftRadar provides real official downhill list AND domain is open, keep directory crisp:
        // show non-downhill disciplines (Nordic, Freeride, Skitour, Snowpark, Sled/Hike) + alpine only when LiftRadar details are absent
        if (item.act === 'downhill' && liveSlopes.length > 0) continue;

        const resolved = resolveOsmTrailStatus(item.name, 'piste', ops, item.act, item.ref);
        const notes: string[] = [];
        if (item.groomingLabel) notes.push(item.groomingLabel);
        if (item.snowmaking) notes.push('Neige de culture');
        if (item.lit) notes.push('Éclairée');
        if (item.segCount > 1) notes.push(`${item.segCount} tronçons`);

        osmRows.push({
          id: item.id,
          name: item.name,
          tag: `${item.actLabel}${item.diffLabel && item.diffLabel !== 'Non classée / Itinéraire' ? ` · ${item.diffLabel}` : ''}`,
          metaNote: notes.join(' · '),
          dirGroup: mapOsmActivityToDirFilter(item.act),
          status: resolved.status,
          lengthLabel: item.totalKm > 0 ? `${item.totalKm} km` : '—',
          elevLabel: resolved.bottomM && resolved.topM ? `${resolved.bottomM}–${resolved.topM} m` : 'OSM',
          dotColor: item.color,
        });
      }

      baseRows = [...liveRows, ...osmRows];
    } else {
      const liveLifts = ops.individualLifts || [];
      const osmFeatures = pistesData?.liftsGeoJson?.features || [];

      const liveRows: DirectoryRow[] = liveLifts.map((l) => ({
        id: `lr-l-${l.id}`,
        name: l.name,
        tag: l.type || 'Remontée mécanique',
        metaNote: '',
        dirGroup: 'all',
        status: l.status,
        lengthLabel: l.lengthM ? `${(l.lengthM / 1000).toFixed(2)} km` : '—',
        elevLabel: l.bottomM && l.topM ? `${l.bottomM}–${l.topM} m` : '—',
        dotColor: l.status === 'closed' ? '#94a3b8' : '#f59e0b',
      }));

      const extraOsmRows: DirectoryRow[] = [];
      const seenLiftNames = new Set<string>();
      for (let idx = 0; idx < osmFeatures.length; idx++) {
        const f = osmFeatures[idx];
        const props = f?.properties || {};
        if (props.isNamed === false) continue;
        const fName = String(props.name || '').trim();
        if (!fName) continue;
        const alreadyInLive = liveLifts.length > 0 && matchTrailToLiveRecord(fName, liveLifts, props.ref) !== null;
        if (alreadyInLive) continue;
        const dedupKey = fName.toLowerCase();
        if (seenLiftNames.has(dedupKey)) continue;
        seenLiftNames.add(dedupKey);

        const resolved = resolveOsmTrailStatus(fName, 'lift', ops, undefined, props.ref ? String(props.ref) : null);
        extraOsmRows.push({
          id: `osm-l-${props.id || idx}`,
          name: fName,
          tag: String(props.typeLabel || 'Remontée'),
          metaNote: typeof props.capacity === 'number' ? `${props.capacity} pers/h` : '',
          dirGroup: 'all',
          status: resolved.status,
          lengthLabel: typeof props.lengthKm === 'number' ? `${props.lengthKm} km` : '—',
          elevLabel: resolved.bottomM && resolved.topM ? `${resolved.bottomM}–${resolved.topM} m` : 'OSM',
          dotColor: resolved.status === 'closed' ? '#94a3b8' : '#f59e0b',
        });
      }

      baseRows = liveRows.length > 0 ? liveRows : extraOsmRows;
    }

    const activityMatched =
      directoryTab === 'lifts' || dirActivityFilter === 'all'
        ? baseRows
        : baseRows.filter((r) => r.dirGroup === dirActivityFilter);

    const queryMatched = q
      ? activityMatched.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.tag.toLowerCase().includes(q) ||
            r.metaNote.toLowerCase().includes(q)
        )
      : activityMatched;

    const counts = {
      all: queryMatched.length,
      open: queryMatched.filter((r) => r.status === 'open').length,
      closed: queryMatched.filter((r) => r.status === 'closed').length,
      unknown: queryMatched.filter((r) => r.status === 'unknown').length,
    };

    const filtered = queryMatched.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });

    return { directoryAllRows: filtered, statusCounts: counts };
  }, [directoryTab, ops, pistesData, dirActivityFilter, statusFilter, trailQuery]);

  const visibleRows = showAllRows ? directoryAllRows : directoryAllRows.slice(0, 12);

  return (
    <section id="analyse-pistes" className={`rounded-xl border p-5 md:p-6 space-y-6 ${cardCls}`}>
      {/* Header */}
      <div className={`flex flex-wrap items-start justify-between gap-4 pb-4 border-b ${borderCls}`}>
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-500">
            <Route className="h-4 w-4" />
            <span>Domaine skiable &amp; analyse multi-glisses · {resort.name}</span>
          </div>
          <h2 className="text-lg md:text-xl font-bold">
            Ouverture des pistes, remontées &amp; analyses complètes par type de ski
          </h2>
          <p className={`text-xs ${mutedCls}`}>
            {ops.source !== 'Non raccordé'
              ? `Statut en direct : ${ops.source} (${formatAgeLabel(ops.ageMinutes)}) · tracés OpenStreetMap & OpenSkiMap`
              : 'Cartographie multi-activités OpenStreetMap & OpenSkiMap · bulletin d’ouverture exploitant non publié'}
            {ops.seasonOpens
              ? ops.seasonCloses
                ? ` · Saison ${ops.seasonOpens} → ${ops.seasonCloses}`
                : ` · Ouverture annoncée ${ops.seasonOpens}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="text-right tabular-nums">
            <div className={`text-[11px] font-medium ${mutedCls}`}>Statut domaine</div>
            <div
              className={`font-bold whitespace-nowrap shrink-0 ${
                ops.status === 'open'
                  ? 'text-emerald-400'
                  : ops.status === 'closed'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            >
              {ops.statusLabel}
            </div>
          </div>

          {onRefreshOperations && (
            <button
              type="button"
              onClick={onRefreshOperations}
              disabled={isRefreshing}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                isLightMode
                  ? 'border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100'
                  : 'border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
              }`}
              title="Recharger immédiatement l'état ouvert/fermé des pistes et remontées"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Actualisation…' : 'Actualiser'}</span>
            </button>
          )}

          {ops.officialWebsite && (
            <a
              href={ops.officialWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition hover:border-sky-500 whitespace-nowrap shrink-0 ${
                isLightMode ? 'border-slate-300 text-slate-800' : 'border-slate-700 text-slate-200'
              }`}
            >
              <span>Site station</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Top 4 Headline KPI Strips */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className={`rounded-xl border p-4 space-y-1.5 ${subBoxCls}`}>
          <div className={`text-xs font-semibold ${mutedCls}`}>Pistes ouvertes</div>
          <div className="text-2xl font-extrabold">
            {ops.slopesOpen !== null && ops.slopesTotal !== null ? (
              <>
                {ops.slopesOpen}
                <span className={`text-sm font-semibold ${mutedCls}`}> / {ops.slopesTotal}</span>
              </>
            ) : pistesData?.summary?.pistesCount ? (
              <>
                {pistesData.summary.pistesCount}
                <span className={`text-xs font-medium block ${mutedCls}`}>tronçons cartographiés OSM</span>
              </>
            ) : (
              'N/D'
            )}
          </div>
          {slopesPct !== null && (
            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-slate-700/40 overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${slopesPct}%` }} />
              </div>
              <div className="text-[11px] text-emerald-400 font-semibold">{slopesPct}% du domaine</div>
            </div>
          )}
        </div>

        <div className={`rounded-xl border p-4 space-y-1.5 ${subBoxCls}`}>
          <div className={`text-xs font-semibold ${mutedCls}`}>Kilomètres skiables</div>
          <div className="text-2xl font-extrabold">
            {ops.openKm !== null && ops.totalKm !== null ? (
              <>
                {ops.openKm} <span className={`text-sm font-semibold ${mutedCls}`}>/ {ops.totalKm} km</span>
              </>
            ) : (
              <>
                {osmActivities.reduce((acc, a) => acc + a.lengthKm, 0).toFixed(0)} km
                <span className={`text-xs font-medium block ${mutedCls}`}>tracé total OSM</span>
              </>
            )}
          </div>
          {ops.linkedDomainName ? (
            <div className={`text-[11px] ${mutedCls}`}>
              Relié : <strong className={isLightMode ? 'text-slate-900' : 'text-slate-200'}>{ops.linkedDomainName}</strong>
              {ops.linkedDomainKm ? ` (${ops.linkedDomainKm} km)` : ''}
            </div>
          ) : ops.nordicKm ? (
            <div className={`text-[11px] text-cyan-400 font-semibold`}>{ops.nordicKm} km nordiques</div>
          ) : kmPct !== null ? (
            <div className="text-[11px] text-sky-400 font-semibold">{kmPct}% ouverts</div>
          ) : null}
        </div>

        <div className={`rounded-xl border p-4 space-y-1.5 ${subBoxCls}`}>
          <div className={`text-xs font-semibold ${mutedCls}`}>Remontées mécaniques</div>
          <div className="text-2xl font-extrabold">
            {ops.liftsOpen !== null && ops.liftsTotal !== null ? (
              <>
                {ops.liftsOpen}
                <span className={`text-sm font-semibold ${mutedCls}`}> / {ops.liftsTotal}</span>
              </>
            ) : pistesData?.summary?.liftsCount ? (
              <>
                {pistesData.summary.liftsCount}
                <span className={`text-xs font-medium block ${mutedCls}`}>appareils cartographiés</span>
              </>
            ) : (
              'N/D'
            )}
          </div>
          <div className={`text-[11px] ${peakGust >= 55 ? 'text-amber-400 font-semibold' : mutedCls}`}>
            {peakGust >= 55
              ? `Rafales ${peakGust} km/h : vigilance crêtes`
              : liftsPct !== null
              ? `${liftsPct}% en service`
              : 'Vent modéré sur les appareils'}
          </div>
        </div>

        <div className={`rounded-xl border p-4 space-y-1.5 ${subBoxCls}`}>
          <div className={`text-xs font-semibold ${mutedCls}`}>Dénivelé skiable</div>
          <div className="text-2xl font-extrabold">
            {Math.max(0, resort.altitudePeak - resort.altitudeBase)} m
          </div>
          <div className={`text-[11px] ${mutedCls}`}>
            {resort.altitudeBase} m (station) → {resort.altitudePeak} m (sommet)
          </div>
        </div>
      </div>

      {/* Difficulty breakdown (Alpin + Ski-routes) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Mountain className="h-4 w-4 text-sky-500" />
            <span>Répartition &amp; tenue de neige par niveau de piste alpine</span>
          </h3>
          <span className={`text-[11px] ${mutedCls}`}>Vertes, bleues, rouges, noires &amp; ski-routes</span>
        </div>

        <div
          className={`grid grid-cols-1 md:grid-cols-2 ${
            difficultyRows.length >= 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
          } gap-3.5 tabular-nums`}
        >
          {difficultyRows.map((d) => {
            const pct = computeOpenPct(d.open, d.total);
            return (
              <div key={d.key} className={`rounded-xl border p-4 space-y-2 ${subBoxCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-bold text-xs">
                    <span className={`inline-block h-2.5 w-2.5 rounded-sm ${d.dotCls}`} />
                    <span>{d.label}</span>
                  </span>
                  <span className={`text-[11px] ${mutedCls}`}>{d.altitudeZone}</span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-lg font-extrabold">
                    {d.open !== null && d.total !== null ? (
                      <>
                        {d.open} <span className={`text-xs font-medium ${mutedCls}`}>/ {d.total} ouvertes</span>
                      </>
                    ) : d.osmCount > 0 ? (
                      <>
                        {d.osmCount} <span className={`text-xs font-medium ${mutedCls}`}>segments OSM</span>
                      </>
                    ) : (
                      <span className="text-sm font-medium text-slate-500">Non renseigné</span>
                    )}
                  </div>
                  <div className={`text-xs font-semibold ${mutedCls}`}>
                    {typeof d.openKm === 'number' && typeof d.totalKm === 'number'
                      ? `${d.openKm.toFixed(1)} / ${d.totalKm.toFixed(1)} km`
                      : d.osmKm > 0
                      ? `${d.osmKm} km`
                      : ''}
                  </div>
                </div>

                {pct !== null && (
                  <div className="h-1.5 w-full rounded-full bg-slate-700/40 overflow-hidden">
                    <div className={`h-full rounded-full ${d.barCls}`} style={{ width: `${pct}%` }} />
                  </div>
                )}

                <p className={`text-[11px] leading-relaxed ${mutedCls}`}>{d.snowHint}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Comparative Multi-Discipline Matrix (ALL 6 ski types at once) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-400" />
            <span>Synthèse comparative de tous les types de ski &amp; glisses</span>
          </h3>
          <span className={`text-[11px] ${mutedCls}`}>Cliquez sur une discipline pour ouvrir son analyse détaillée en 4 piliers</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 tabular-nums">
          {disciplineAnalyses.map((disc) => {
            const isSelected = disc.id === selectedAnalysis.id;
            return (
              <button
                key={disc.id}
                type="button"
                onClick={() => handleSelectDiscipline(disc)}
                className={`text-left rounded-xl border p-4 space-y-2 transition cursor-pointer ${
                  isSelected
                    ? isLightMode
                      ? 'bg-sky-50/70 border-sky-500 ring-1 ring-sky-500/40'
                      : 'bg-sky-950/35 border-sky-500 ring-1 ring-sky-500/40'
                    : `${subBoxCls} hover:border-sky-500/60`
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-sm">{disc.label}</div>
                  <div className={`text-xs font-semibold shrink-0 ${toneTextClass(disc.tone)}`}>
                    {disc.statusTag}
                  </div>
                </div>

                <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedCls}`}>
                  <span className={isLightMode ? 'text-slate-900 font-semibold' : 'text-slate-200 font-semibold'}>
                    {disc.mappedLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{disc.keyMetricValue}</span>
                </div>

                <p className={`text-xs leading-relaxed line-clamp-2 ${mutedCls}`}>{disc.executiveSummary}</p>

                <div className={`pt-1 flex items-center justify-between gap-2 text-[11px] border-t ${borderCls} ${mutedCls}`}>
                  <span className="truncate">{disc.recommendedZone}</span>
                  <span className="shrink-0 font-semibold text-sky-400">
                    {isSelected ? 'Affichée' : 'Analyser'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Deep 4-Pillar Technical Analysis Panel for Selected Ski Type */}
      <div className={`rounded-xl border p-4 md:p-5 space-y-4 ${subBoxCls}`}>
        <div className={`flex flex-wrap items-start justify-between gap-3 pb-3 border-b ${borderCls}`}>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="text-sky-400">Analyse approfondie</span>
              <span aria-hidden="true" className={mutedCls}>·</span>
              <span className={toneTextClass(selectedAnalysis.tone)}>{selectedAnalysis.statusTag}</span>
            </div>
            <h3 className="text-base md:text-lg font-bold">{selectedAnalysis.label}</h3>
            <p className={`text-xs leading-relaxed max-w-3xl ${mutedCls}`}>
              {selectedAnalysis.executiveSummary}
            </p>
          </div>

          <div className={`flex flex-col sm:items-end gap-1 text-xs tabular-nums ${mutedCls}`}>
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-400 shrink-0" />
              <span>
                Créneau idéal : <strong className={isLightMode ? 'text-slate-900' : 'text-slate-100'}>{selectedAnalysis.bestWindow}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
              <span>
                Zone : <strong className={isLightMode ? 'text-slate-900' : 'text-slate-100'}>{selectedAnalysis.recommendedZone}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* 4 Technical Pillars in clean 2x2 grid */}
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
            {[
              { icon: Route, iconCls: 'text-sky-400', p: selectedAnalysis.pillars.territoire },
              { icon: Snowflake, iconCls: 'text-cyan-400', p: selectedAnalysis.pillars.neigeQualite },
              { icon: Clock, iconCls: 'text-indigo-400', p: selectedAnalysis.pillars.fenetreJournee },
              { icon: ShieldAlert, iconCls: 'text-amber-400', p: selectedAnalysis.pillars.securiteExploitation },
            ].map(({ icon: Icon, iconCls, p }, idx) => (
              <div key={idx} className={`rounded-lg border p-3.5 space-y-1.5 ${cardCls}`}>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${iconCls}`} />
                  <span>{p.title}</span>
                </div>
                <div className={`text-xs font-bold ${isLightMode ? 'text-slate-900' : 'text-slate-100'}`}>
                  {p.headlineMetric}
                </div>
                <p className={`text-[11px] leading-relaxed ${mutedCls}`}>{p.detail}</p>
              </div>
            ))}
          </div>

          {/* Lifts Mechanical Breakdown & Wind Hold Panel */}
          {liftBreakdown.length > 0 && (
            <div className={`rounded-lg border p-3.5 space-y-2.5 ${cardCls}`}>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5">
                  <CableCar className="h-3.5 w-3.5 text-amber-400" />
                  <span>Parc de remontées</span>
                </span>
                <span className={`flex items-center gap-1 text-[11px] tabular-nums ${peakGust >= 55 ? 'text-amber-400' : mutedCls}`}>
                  <Wind className="h-3 w-3" />
                  <span>{peakGust} km/h</span>
                </span>
              </div>
              <div className="space-y-1.5 text-xs tabular-nums">
                {liftBreakdown.map((lb) => (
                  <div key={lb.label} className="flex items-center justify-between gap-2">
                    <span className={mutedCls}>{lb.label}</span>
                    <span className="font-semibold">
                      {lb.open !== null && lb.total !== null
                        ? `${lb.open}/${lb.total}`
                        : `${lb.osmCount} appareils`}
                    </span>
                  </div>
                ))}
              </div>
              {peakGust >= 55 && (
                <div className={`pt-2 border-t ${borderCls} flex items-start gap-1.5 text-[11px] text-amber-400`}>
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>Rafales soutenues en crête pouvant ralentir ou interrompre les appareils d’altitude.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Unified, Activity-Synced, Consolidated Pistes & Lifts Directory */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className={`inline-flex rounded-lg border ${borderCls} overflow-hidden text-xs`}>
              <button
                type="button"
                onClick={() => {
                  setDirectoryTab('slopes');
                  setShowAllRows(false);
                }}
                className={`px-3 py-1.5 font-semibold cursor-pointer transition whitespace-nowrap shrink-0 ${
                  directoryTab === 'slopes'
                    ? 'bg-sky-600 text-white'
                    : isLightMode
                    ? 'bg-white text-slate-700 hover:bg-slate-50'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Pistes &amp; Itinéraires ({ops.slopesTotal ?? (directoryTab === 'slopes' ? statusCounts.all : pistesData?.summary?.pistesCount ?? 0)})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDirectoryTab('lifts');
                  setShowAllRows(false);
                }}
                className={`px-3 py-1.5 font-semibold cursor-pointer transition whitespace-nowrap shrink-0 ${
                  directoryTab === 'lifts'
                    ? 'bg-amber-600 text-white'
                    : isLightMode
                    ? 'bg-white text-slate-700 hover:bg-slate-50'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Remontées ({ops.liftsTotal ?? (ops.individualLifts?.length || pistesData?.summary?.liftsCount || 0)})
              </button>
            </div>

            {directoryTab === 'slopes' && (
              <div className="flex flex-wrap gap-1">
                {DIRECTORY_ACTIVITY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setDirActivityFilter(tab.id);
                      setShowAllRows(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                      dirActivityFilter === tab.id
                        ? 'bg-indigo-600 border-indigo-500 text-white font-semibold'
                        : isLightMode
                        ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(statusCounts.open > 0 || statusCounts.closed > 0) && (
              <div className={`inline-flex rounded-lg border ${borderCls} overflow-hidden text-xs tabular-nums`}>
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-2.5 py-1.5 font-semibold cursor-pointer transition whitespace-nowrap shrink-0 ${
                    statusFilter === 'all'
                      ? 'bg-slate-700 text-white'
                      : isLightMode
                      ? 'bg-white text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Toutes ({statusCounts.all})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('open')}
                  className={`px-2.5 py-1.5 font-semibold cursor-pointer transition whitespace-nowrap shrink-0 ${
                    statusFilter === 'open'
                      ? 'bg-emerald-600 text-white'
                      : isLightMode
                      ? 'bg-white text-emerald-700 hover:bg-emerald-50'
                      : 'bg-slate-900 text-emerald-400 hover:bg-slate-800'
                  }`}
                >
                  Ouvertes ({statusCounts.open})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('closed')}
                  className={`px-2.5 py-1.5 font-semibold cursor-pointer transition whitespace-nowrap shrink-0 ${
                    statusFilter === 'closed'
                      ? 'bg-rose-600 text-white'
                      : isLightMode
                      ? 'bg-white text-rose-700 hover:bg-rose-50'
                      : 'bg-slate-900 text-rose-400 hover:bg-slate-800'
                  }`}
                >
                  Fermées ({statusCounts.closed})
                </button>
              </div>
            )}

            <div className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 ${borderCls} ${isLightMode ? 'bg-white' : 'bg-slate-900'}`}>
              <Search className={`h-3.5 w-3.5 ${mutedCls}`} />
              <input
                type="text"
                value={trailQuery}
                onChange={(e) => setTrailQuery(e.target.value)}
                placeholder={directoryTab === 'slopes' ? 'Filtrer une piste…' : 'Filtrer une remontée…'}
                className="bg-transparent text-xs outline-none w-36 sm:w-44"
              />
            </div>
          </div>
        </div>

        {visibleRows.length === 0 ? (
          <div className={`rounded-lg border p-4 text-xs text-center ${subBoxCls} ${mutedCls}`}>
            {pistesData
              ? 'Aucune piste ou remontée nommée trouvée pour ce filtre sur cette station.'
              : 'Chargement de la cartographie OpenStreetMap des pistes et remontées du secteur…'}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs tabular-nums">
              {visibleRows.map((row) => {
                const interactive = Boolean(onSelectTrail);
                return (
                  <button
                    key={row.id}
                    type="button"
                    disabled={!interactive}
                    onClick={() =>
                      onSelectTrail?.(row.name, directoryTab === 'slopes' ? 'piste' : 'lift')
                    }
                    className={`w-full text-left rounded-lg border px-3 py-2 flex items-center justify-between gap-2 transition ${subBoxCls} ${
                      interactive
                        ? 'cursor-pointer hover:border-sky-500/70'
                        : 'cursor-default'
                    }`}
                    title={
                      interactive
                        ? `Localiser et inspecter « ${row.name} » sur la carte 3D`
                        : undefined
                    }
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold truncate">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: row.dotColor }}
                        />
                        <span className="truncate">{row.name}</span>
                      </div>
                      <div className={`text-[11px] truncate ${mutedCls}`}>
                        {row.tag} · {row.lengthLabel}
                        {row.elevLabel !== 'OSM' && row.elevLabel !== '—' ? ` · ${row.elevLabel}` : ''}
                        {row.metaNote ? ` · ${row.metaNote}` : ''}
                      </div>
                    </div>

                    {row.status !== 'unknown' ? (
                      <span
                        className={`shrink-0 text-[11px] font-bold ${
                          row.status === 'open' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.status === 'open' ? 'Ouverte' : 'Fermée'}
                      </span>
                    ) : (
                      <span className={`shrink-0 text-[10px] ${mutedCls}`}>
                        Carto OSM
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {directoryAllRows.length > 12 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllRows((v) => !v)}
                  className={`px-4 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition hover:border-sky-500 ${
                    isLightMode ? 'border-slate-300 text-slate-700' : 'border-slate-700 text-slate-200'
                  }`}
                >
                  {showAllRows
                    ? 'Réduire la liste'
                    : `Afficher les ${directoryAllRows.length} éléments (${directoryAllRows.length - 12} de plus)`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
