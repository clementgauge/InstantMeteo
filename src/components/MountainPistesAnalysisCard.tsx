import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CableCar,
  Compass,
  ExternalLink,
  Mountain,
  Route,
  Search,
  Snowflake,
  Wind,
} from 'lucide-react';
import { MountainTelemetrySnapshot } from '../types/mountain';
import { formatAgeLabel } from '../services/mountainStore';

interface MountainPistesAnalysisCardProps {
  snapshot: MountainTelemetrySnapshot;
  isLightMode?: boolean;
}

type WinterActivityId =
  | 'alpine'
  | 'nordic'
  | 'freeride'
  | 'snowboard'
  | 'skitour'
  | 'sled_hike';

interface ActivityDescriptor {
  id: WinterActivityId;
  label: string;
  osmKeys: string[];
  accentClass: string;
}

const WINTER_ACTIVITIES: ActivityDescriptor[] = [
  { id: 'alpine', label: 'Ski alpin', osmKeys: ['downhill'], accentClass: 'text-sky-400' },
  { id: 'nordic', label: 'Ski de fond', osmKeys: ['nordic'], accentClass: 'text-cyan-400' },
  { id: 'freeride', label: 'Freeride & Hors-piste', osmKeys: ['freeride'], accentClass: 'text-fuchsia-400' },
  { id: 'snowboard', label: 'Snowboard & Snowpark', osmKeys: ['snow_park', 'downhill'], accentClass: 'text-orange-400' },
  { id: 'skitour', label: 'Ski de randonnée', osmKeys: ['skitour'], accentClass: 'text-purple-400' },
  { id: 'sled_hike', label: 'Raquettes & Luge', osmKeys: ['hike', 'sled'], accentClass: 'text-amber-400' },
];

function computeOpenPct(open: number | null | undefined, total: number | null | undefined): number | null {
  if (typeof open !== 'number' || typeof total !== 'number' || total <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((open / total) * 100)));
}

export const MountainPistesAnalysisCard: React.FC<MountainPistesAnalysisCardProps> = ({
  snapshot,
  isLightMode = false,
}) => {
  const { resort, domainOperations: ops, pistesData, avalancheBulletin: bra } = snapshot;
  const [activeActivity, setActiveActivity] = useState<WinterActivityId>('alpine');
  const [directoryTab, setDirectoryTab] = useState<'slopes' | 'lifts'>('slopes');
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

  const peakWind = snapshot.windPeakSpeed.value ?? 0;
  const peakGust = snapshot.windPeakGust.value ?? peakWind;
  const lpnM = snapshot.rainSnowLimit.value;
  const visPeak = snapshot.visibilityPeak?.value ?? null;
  const peakSnowCm = snapshot.snowStationPeak.value ?? snapshot.physicalEstimatePeakCm.value;
  const baseSnowCm = snapshot.snowStationBase.value ?? snapshot.physicalEstimateBaseCm.value;

  const osmActivities = pistesData?.summary?.activities || [];
  const osmDiff = pistesData?.summary?.downhillByDifficulty;
  const osmStatsByAct = pistesData?.summary?.openSkiMapStats?.runs?.byActivity || {};

  const getActivityStats = (keys: string[]) => {
    let count = 0;
    let lengthKm = 0;
    for (const k of keys) {
      const osmAct = osmActivities.find((a) => a.activity === k);
      if (osmAct) {
        count += osmAct.count;
        lengthKm += osmAct.lengthKm;
      } else if (osmStatsByAct?.[k]?.byDifficulty) {
        for (const d of Object.values(osmStatsByAct[k].byDifficulty) as any[]) {
          if (typeof d?.count === 'number') count += d.count;
          if (typeof d?.lengthInKm === 'number') lengthKm += d.lengthInKm;
        }
      }
    }
    return { count, lengthKm: Number(lengthKm.toFixed(1)) };
  };

  // Difficulty cards (align LiftRadar open/total with OSM geometric track data)
  const difficultyRows = useMemo(() => {
    const lrDiff = ops.slopesByDifficulty;
    return [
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
            ? `Douceur sous ${lpnM} m en bas de station · neige de printemps l’après-midi`
            : 'Neige travaillée / damée sur le bas et le cœur du domaine',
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
            ? 'Bonne accroche sèche sur la majorité des secteurs intermédiaires'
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
            ? `Pentes raides exposées aux rafales (${peakGust} km/h) · neige travaillée par le vent`
            : 'Secteurs raides d’altitude · neige froide et technique',
      },
    ];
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
        windRisk: peakGust >= 65 ? 'Risque de fermeture vent fort' : peakGust >= 50 ? 'Sensible aux rafales' : 'Normale',
      },
      {
        label: 'Télésièges',
        open: lrLifts?.chairlift?.open ?? null,
        total: lrLifts?.chairlift?.total ?? null,
        osmCount: osmLifts.chair_lift ?? 0,
        windRisk: peakGust >= 70 ? 'Exposition crêtes élevée' : peakGust >= 55 ? 'Ralentissement possible' : 'Normale',
      },
      {
        label: 'Téléskis',
        open: lrLifts?.drag_lift?.open ?? null,
        total: lrLifts?.drag_lift?.total ?? null,
        osmCount: (osmLifts.drag_lift ?? 0) + (osmLifts.platter ?? 0) + (osmLifts['t-bar'] ?? 0),
        windRisk: 'Très bonne tenue au vent',
      },
      {
        label: 'Tapis & Fils neige',
        open: lrLifts?.carpet?.open ?? null,
        total: lrLifts?.carpet?.total ?? null,
        osmCount: (osmLifts.magic_carpet ?? 0) + (osmLifts.rope_tow ?? 0),
        windRisk: 'Abrités en front de neige',
      },
    ];
    return items.filter((it) => it.total !== null || it.osmCount > 0);
  }, [ops.liftsByType, pistesData?.summary?.liftsByType, peakGust]);

  // Activity advisory synthesis (strictly derived from real meteorological, LPN, wind, snow & BRA metrics)
  const activityAnalysis = useMemo(() => {
    const desc = WINTER_ACTIVITIES.find((a) => a.id === activeActivity) || WINTER_ACTIVITIES[0];
    const stats = getActivityStats(desc.osmKeys);

    let conditionVerdict = 'Conditions favorables';
    let toneCls = 'text-emerald-400';
    const bullets: string[] = [];

    if (activeActivity === 'alpine') {
      if (slopesPct !== null && slopesPct >= 75) {
        conditionVerdict = `Très bonne ouverture (${slopesPct}% des pistes)`;
      } else if (slopesPct !== null && slopesPct < 35) {
        conditionVerdict = `Ouverture partielle (${slopesPct}% des pistes)`;
        toneCls = 'text-amber-400';
      } else if (baseSnowCm !== null && baseSnowCm < 15) {
        conditionVerdict = 'Bas du domaine juste enneigé · privilégier l’altitude';
        toneCls = 'text-amber-400';
      }
      bullets.push(
        `Enneigement du domaine : ${snapshot.snowStationBase.value ?? snapshot.physicalEstimateBaseCm.value ?? 'N/D'} cm en station (${resort.altitudeBase} m) jusqu’à ${peakSnowCm ?? 'N/D'} cm au sommet (${resort.altitudePeak} m).`
      );
      bullets.push(
        lpnM !== null
          ? `Tenue sur piste : la limite pluie-neige se situe vers ${lpnM} m (${snapshot.snowPhysicsPeak?.title || 'neige d’altitude'} au sommet).`
          : `Températures actuelles de ${snapshot.tempBase.value ?? 'N/D'} °C en bas à ${snapshot.tempPeak.value ?? 'N/D'} °C au sommet.`
      );
      bullets.push(
        visPeak !== null && visPeak < 800
          ? `Visibilité réduite en altitude (${visPeak} m) · privilégier les pistes bordées de sapins.`
          : `Visibilité correcte en altitude${peakGust >= 55 ? ` mais rafales à ${peakGust} km/h sur les crêtes.` : '.'}`
      );
    } else if (activeActivity === 'nordic') {
      const hasNordic = stats.count > 0 || stats.lengthKm > 0;
      if (!hasNordic) {
        conditionVerdict = 'Boucles nordiques non tracées ou très limitées ici';
        toneCls = 'text-slate-400';
      } else if (baseSnowCm !== null && baseSnowCm < 20) {
        conditionVerdict = 'Vigilance sur les boucles basses de vallée';
        toneCls = 'text-amber-400';
      } else {
        conditionVerdict = `${stats.lengthKm > 0 ? `${stats.lengthKm} km de boucles` : 'Domaine nordique'} favorable`;
      }
      bullets.push(
        stats.lengthKm > 0
          ? `${stats.count} tronçons de ski de fond cartographiés (${stats.lengthKm} km cumulés sur le secteur).`
          : 'Aucun itinéraire nordique balisé OpenStreetMap détecté dans le périmètre immédiat.'
      );
      bullets.push(
        `Température fond de piste (${resort.altitudeBase} m) : ${snapshot.tempBase.value ?? 'N/D'} °C · glisse ${
          (snapshot.tempBase.value ?? 0) <= -1 ? 'rapide sur neige froide' : 'plus humide en après-midi'
        }.`
      );
      bullets.push('Vent généralement plus modéré sur les plateaux et vallées abritées que sur les crêtes alpines.');
    } else if (activeActivity === 'freeride' || activeActivity === 'skitour') {
      if (bra.available && bra.dangerLevel && bra.dangerLevel >= 4) {
        conditionVerdict = `Risque avalanche fort (${bra.dangerLabel}) · sorties exposées déconseillées`;
        toneCls = 'text-rose-400';
      } else if (bra.available && bra.dangerLevel === 3) {
        conditionVerdict = `Risque avalanche marqué (${bra.dangerLabel}) · vigilance plaques à vent`;
        toneCls = 'text-amber-400';
      } else if (bra.available && bra.dangerLevel) {
        conditionVerdict = `Bulletin officiel ${bra.dangerLabel}`;
      } else {
        conditionVerdict = 'Bulletin avalanche officiel non raccordé sur ce massif';
        toneCls = 'text-slate-400';
      }
      bullets.push(
        bra.available
          ? `Risque officiel : ${bra.dangerLabel}${bra.problems.length > 0 ? ` — ${bra.problems.map((p) => p.problemType).join(', ')}` : ''}.`
          : 'Consulter impérativement les secours en montagne locaux avant toute sortie hors des pistes balisées.'
      );
      bullets.push(
        peakGust >= 35
          ? `Vent de sommet à ${peakWind} km/h (rafales ${peakGust} km/h) générant un transport actif de neige et des accumulations sous le vent.`
          : `Vent modéré (${peakWind} km/h) limitant le transport éolien récent.`
      );
      bullets.push('Équipement DVA / pelle / sonde obligatoire hors domaine balisé.');
    } else if (activeActivity === 'snowboard') {
      conditionVerdict = peakGust >= 60 ? 'Attention aux sections plates & télésièges exposés au vent' : 'Bonnes conditions de ride';
      if (peakGust >= 60) toneCls = 'text-amber-400';
      bullets.push(
        `${stats.lengthKm > 0 ? `${stats.lengthKm} km de pistes adaptées et snowparks` : 'Secteurs freestyle selon ouverture du domaine'}.`
      );
      bullets.push(
        `Qualité de surface : ${snapshot.snowPhysicsPeak?.title || 'neige damée'} en altitude (${peakSnowCm ?? 'N/D'} cm) · attention aux zones verglacées tôt le matin sur les versants Nord.`
      );
      bullets.push(
        `Rafales en haut : ${peakGust} km/h · réception souple en journée au-dessus de ${lpnM ?? resort.altitudeMid} m.`
      );
    } else {
      conditionVerdict =
        baseSnowCm !== null && baseSnowCm >= 15
          ? 'Front de neige & sentiers enneigés pratiquables'
          : 'Enneigement léger en bas de station · préférer les sentiers d’altitude';
      if (baseSnowCm !== null && baseSnowCm < 15) toneCls = 'text-amber-400';
      bullets.push(
        stats.lengthKm > 0
          ? `${stats.count} sentiers raquettes/piétons ou pistes de luge tracés (${stats.lengthKm} km) sur OpenStreetMap.`
          : 'Espaces luge et promenades hivernales disponibles au départ du front de neige selon ouverture station.'
      );
      bullets.push(
        `Ressenti thermique au village (${resort.altitudeBase} m) : ${snapshot.windChillBase?.value ?? snapshot.tempBase.value ?? 'N/D'} °C · ensoleillement prévu ${snapshot.sunEvents?.sunshineHoursToday ?? 'N/D'} h.`
      );
      bullets.push('Privilégier le créneau de fin de matinée / début d’après-midi pour les familles et enfants.');
    }

    return { desc, stats, conditionVerdict, toneCls, bullets };
  }, [activeActivity, slopesPct, baseSnowCm, peakSnowCm, snapshot, resort, lpnM, visPeak, peakGust, peakWind, bra, osmActivities, osmStatsByAct]);

  // Unified browsable directory rows (LiftRadar live details first, OSM trails fallback)
  const directoryRows = useMemo(() => {
    const q = trailQuery.trim().toLowerCase();
    if (directoryTab === 'slopes') {
      const liveSlopes = ops.individualSlopes || [];
      const rows =
        liveSlopes.length > 0
          ? liveSlopes.map((s) => ({
              id: s.id,
              name: s.name,
              tag: s.colour || s.difficulty || 'Piste',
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
                  : '#64748b',
            }))
          : (pistesData?.pistesGeoJson?.features || []).map((f: any, idx: number) => ({
              id: `osm-p-${f.properties?.id || idx}`,
              name: String(f.properties?.name || `Piste #${idx + 1}`),
              tag: `${f.properties?.activityLabel || 'Ski'} · ${f.properties?.difficultyLabel || ''}`.replace(/\s*·\s*$/, ''),
              status: 'unknown' as const,
              lengthLabel: typeof f.properties?.lengthKm === 'number' ? `${f.properties.lengthKm} km` : '—',
              elevLabel: 'OSM',
              dotColor: String(f.properties?.color || '#2563eb'),
            }));

      return rows.filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (q && !r.name.toLowerCase().includes(q) && !r.tag.toLowerCase().includes(q)) return false;
        return true;
      });
    }

    const liveLifts = ops.individualLifts || [];
    const rows =
      liveLifts.length > 0
        ? liveLifts.map((l) => ({
            id: l.id,
            name: l.name,
            tag: l.type || 'Remontée',
            status: l.status,
            lengthLabel: l.lengthM ? `${(l.lengthM / 1000).toFixed(2)} km` : '—',
            elevLabel: l.bottomM && l.topM ? `${l.bottomM}–${l.topM} m` : '—',
            dotColor: '#f59e0b',
          }))
        : (pistesData?.liftsGeoJson?.features || []).map((f: any, idx: number) => ({
            id: `osm-l-${f.properties?.id || idx}`,
            name: String(f.properties?.name || `Remontée #${idx + 1}`),
            tag: String(f.properties?.typeLabel || 'Remontée'),
            status: 'unknown' as const,
            lengthLabel: typeof f.properties?.lengthKm === 'number' ? `${f.properties.lengthKm} km` : '—',
            elevLabel: 'OSM',
            dotColor: '#f59e0b',
          }));

    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.tag.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [directoryTab, ops.individualSlopes, ops.individualLifts, pistesData, statusFilter, trailQuery]);

  const visibleRows = showAllRows ? directoryRows : directoryRows.slice(0, 12);

  return (
    <section id="analyse-pistes" className={`rounded-xl border p-5 md:p-6 space-y-6 ${cardCls}`}>
      {/* Header */}
      <div className={`flex flex-wrap items-start justify-between gap-4 pb-4 border-b ${borderCls}`}>
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-500">
            <Route className="h-4 w-4" />
            <span>Domaine skiable &amp; activités d’hiver · {resort.name}</span>
          </div>
          <h2 className="text-lg md:text-xl font-bold">
            Ouverture des pistes, remontées &amp; conditions multi-glisses
          </h2>
          <p className={`text-xs ${mutedCls}`}>
            {ops.source !== 'Non raccordé'
              ? `Statut en direct : ${ops.source} (${formatAgeLabel(ops.ageMinutes)}) + tracé OpenStreetMap`
              : 'Cartographie multi-activités OpenStreetMap & OpenSkiMap · bulletin d’ouverture exploitant non publié'}
            {ops.seasonOpens && ops.seasonCloses ? ` · Saison ${ops.seasonOpens} → ${ops.seasonCloses}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="text-right tabular-nums">
            <div className={`text-[11px] font-medium ${mutedCls}`}>Statut domaine</div>
            <div
              className={`font-bold ${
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

          {ops.officialWebsite && (
            <a
              href={ops.officialWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition hover:border-sky-500 ${
                isLightMode ? 'border-slate-300 text-slate-800' : 'border-slate-700 text-slate-200'
              }`}
            >
              <span>Site station</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Top 4 Headline KPI Strips (Zero-Pill flat grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className={`rounded-xl border p-4 space-y-1.5 ${subBoxCls}`}>
          <div className={`text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>Pistes ouvertes</div>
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
          <div className={`text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>Kilomètres skiables</div>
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
          {ops.linkedDomainName && (
            <div className={`text-[11px] ${mutedCls}`}>
              Domaine relié : <strong className={isLightMode ? 'text-slate-900' : 'text-slate-200'}>{ops.linkedDomainName}</strong>
              {ops.linkedDomainKm ? ` (${ops.linkedDomainKm} km)` : ''}
            </div>
          )}
          {kmPct !== null && !ops.linkedDomainName && (
            <div className="text-[11px] text-sky-400 font-semibold">{kmPct}% ouverts</div>
          )}
        </div>

        <div className={`rounded-xl border p-4 space-y-1.5 ${subBoxCls}`}>
          <div className={`text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>Remontées mécaniques</div>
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
          <div className={`text-[11px] font-semibold uppercase tracking-wide ${mutedCls}`}>Dénivelé skiable</div>
          <div className="text-2xl font-extrabold">
            {Math.max(0, resort.altitudePeak - resort.altitudeBase)} m
          </div>
          <div className={`text-[11px] ${mutedCls}`}>
            {resort.altitudeBase} m (station) → {resort.altitudePeak} m (sommet)
          </div>
        </div>
      </div>

      {/* Difficulty breakdown */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Mountain className="h-4 w-4 text-sky-500" />
            <span>Répartition &amp; tenue de neige par niveau de piste</span>
          </h3>
          <span className={`text-[11px] ${mutedCls}`}>Vertes, bleues, rouges &amp; noires</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 tabular-nums">
          {difficultyRows.map((d) => {
            const pct = computeOpenPct(d.open, d.total);
            return (
              <div key={d.key} className={`rounded-xl border p-4 space-y-2 ${subBoxCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-bold text-xs">
                    <span className={`inline-block h-2.5 w-2.5 rounded-full ${d.dotCls}`} />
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
                        {d.osmCount} <span className={`text-xs font-medium ${mutedCls}`}>tracés OSM</span>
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

      {/* Interactive Winter Multi-Activity Analysis */}
      <div className={`rounded-xl border p-4 md:p-5 space-y-4 ${subBoxCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Activity className="h-4 w-4 text-indigo-400" />
            <span>Analyse selon votre activité hivernale</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WINTER_ACTIVITIES.map((act) => {
              const active = act.id === activeActivity;
              const stats = getActivityStats(act.osmKeys);
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => setActiveActivity(act.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer tabular-nums ${
                    active
                      ? 'bg-sky-600 border-sky-500 text-white'
                      : isLightMode
                      ? 'bg-white border-slate-200 text-slate-700 hover:border-sky-400'
                      : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {act.label}
                  {stats.lengthKm > 0 ? ` (${stats.lengthKm} km)` : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <div className="lg:col-span-2 space-y-2">
            <div className={`text-sm font-bold ${activityAnalysis.toneCls}`}>
              {activityAnalysis.conditionVerdict}
            </div>
            <ul className={`space-y-1.5 text-xs leading-relaxed ${mutedCls}`}>
              {activityAnalysis.bullets.map((b, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Snowflake className="h-3.5 w-3.5 mt-0.5 shrink-0 text-sky-400" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Real Lifts Park Breakdown & Wind Hold Notice */}
          {liftBreakdown.length > 0 && (
            <div className={`rounded-lg border p-3.5 space-y-2 ${cardCls}`}>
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
                        : `${lb.osmCount} tracés`}
                    </span>
                  </div>
                ))}
              </div>
              {peakGust >= 55 && (
                <div className="pt-1.5 border-t border-slate-700/40 flex items-start gap-1.5 text-[11px] text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>Rafales soutenues en crête pouvant ralentir les appareils d’altitude.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Individual Slopes & Lifts Live Directory */}
      {directoryRows.length > 0 || trailQuery || statusFilter !== 'all' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className={`inline-flex rounded-lg border ${borderCls} overflow-hidden text-xs`}>
              <button
                type="button"
                onClick={() => {
                  setDirectoryTab('slopes');
                  setShowAllRows(false);
                }}
                className={`px-3 py-1.5 font-semibold cursor-pointer transition ${
                  directoryTab === 'slopes'
                    ? 'bg-sky-600 text-white'
                    : isLightMode
                    ? 'bg-white text-slate-700 hover:bg-slate-50'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Détail des pistes ({ops.individualSlopes?.length || pistesData?.summary?.pistesCount || 0})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDirectoryTab('lifts');
                  setShowAllRows(false);
                }}
                className={`px-3 py-1.5 font-semibold cursor-pointer transition ${
                  directoryTab === 'lifts'
                    ? 'bg-amber-600 text-white'
                    : isLightMode
                    ? 'bg-white text-slate-700 hover:bg-slate-50'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                Détail des remontées ({ops.individualLifts?.length || pistesData?.summary?.liftsCount || 0})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {(ops.individualSlopes?.length || 0) > 0 && (
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'closed')}
                  aria-label="Filtrer par état d'ouverture"
                  className={`px-2.5 py-1.5 rounded-lg border ${borderCls} text-xs cursor-pointer ${
                    isLightMode ? 'bg-white text-slate-800' : 'bg-slate-900 text-slate-100'
                  }`}
                >
                  <option value="all">Tous états</option>
                  <option value="open">Ouvertes uniquement</option>
                  <option value="closed">Fermées uniquement</option>
                </select>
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
              Aucune piste ou remontée ne correspond à ce filtre.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs tabular-nums">
                {visibleRows.map((row) => (
                  <div
                    key={row.id}
                    className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${subBoxCls}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold truncate">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: row.dotColor }}
                        />
                        <span className="truncate">{row.name}</span>
                      </div>
                      <div className={`text-[11px] truncate ${mutedCls}`}>
                        {row.tag} · {row.lengthLabel}
                        {row.elevLabel !== 'OSM' && row.elevLabel !== '—' ? ` · ${row.elevLabel}` : ''}
                      </div>
                    </div>

                    {row.status !== 'unknown' && (
                      <span
                        className={`shrink-0 text-[11px] font-bold ${
                          row.status === 'open' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.status === 'open' ? 'Ouverte' : 'Fermée'}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {directoryRows.length > 12 && (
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
                      : `Afficher les ${directoryRows.length} éléments (${directoryRows.length - 12} de plus)`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className={`rounded-lg border p-3.5 flex items-center gap-2 text-xs ${subBoxCls} ${mutedCls}`}>
          <Compass className="h-4 w-4 text-sky-400 shrink-0" />
          <span>Chargement de la cartographie OpenStreetMap des pistes et remontées du secteur…</span>
        </div>
      )}
    </section>
  );
};
