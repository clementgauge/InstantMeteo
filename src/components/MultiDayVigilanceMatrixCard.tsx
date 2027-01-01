import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Clock,
  RefreshCw,
  Calendar,
  CheckCircle2,
  Layers,
  HelpCircle,
  ChevronDown,
  ExternalLink,
  Landmark,
  AlertTriangle,
  Filter,
  Eye,
  EyeOff,
  Building2,
  BellRing,
  Sparkles,
  CloudLightning,
  CloudRain,
  Wind,
  Snowflake,
  Flame,
  CloudFog,
  Mountain
} from 'lucide-react';
import {
  LocationPoint,
  DailyForecast,
  HourlyForecast,
  DailyVigilanceAlertItem,
  VigilanceLevel,
  MultiDayVigilanceMatrix,
  MultiDayVigilanceDay,
  VigilancePhenomenon
} from '../types/weather';
import { computeMultiDayVigilanceMatrix } from '../services/dailyVigilanceService';
import {
  resolveFrenchDepartmentAuthority,
  getAuthorityResponsibility
} from '../utils/officialAuthorityInfo';

interface MultiDayVigilanceMatrixCardProps {
  station: LocationPoint;
  daily?: DailyForecast[];
  dailyForecasts?: DailyForecast[];
  hourly?: HourlyForecast[];
  hourlyForecasts?: HourlyForecast[];
  currentWeather?: any;
  seniorMode?: boolean;
  simplifiedMode?: boolean;
  tempUnit?: 'C' | 'F';
  onForceRefresh?: () => void;
  nextVigilanceRefreshSeconds?: number;
  lastUpdatedTime?: string;
}

interface OfficialMeteoFranceText {
  event: string;
  severity: string;
  level: 'JAUNE' | 'ORANGE' | 'ROUGE';
  headline: string;
  description: string;
  instruction: string;
  onset?: string;
  expires?: string;
  sourceUrl: string;
}

interface OfficialCommuniqueItem {
  title: string;
  source: string;
  publishedAt: string;
  link: string;
  snippet: string;
  isGouvFr: boolean;
}

interface PrefectureBulletinsPayload {
  deptCode: string;
  city: string;
  fetchedAtIso: string;
  fetchedAtLabel: string;
  officialMeteoFranceMessages: OfficialMeteoFranceText[];
  prefectureCommuniques: OfficialCommuniqueItem[];
  sourceNote: string;
}

type CategoryId =
  | 'ORAGES_CONVECTIF'
  | 'EAU_INONDATIONS'
  | 'VENT_LITTORAL'
  | 'NEIGE_GLACE_FROID'
  | 'CHALEUR_INCENDIES'
  | 'VISIBILITE_BROUILLARD'
  | 'MONTAGNE_RELIEF';

interface RiskCategoryDef {
  id: CategoryId;
  label: string;
  shortLabel: string;
  borderClass: string;
  badgeClass: string;
  icon: React.ReactNode;
  subRisks: string[];
  phenomena: VigilancePhenomenon[];
}

const RISK_CATEGORIES: RiskCategoryDef[] = [
  {
    id: 'ORAGES_CONVECTIF',
    label: 'Orages & phénomènes convectifs',
    shortLabel: 'Orages & grêle',
    borderClass: 'border-amber-500/40',
    badgeClass: 'bg-amber-950/70 text-amber-200 border-amber-500/40',
    icon: <CloudLightning className="h-4 w-4 text-amber-400" />,
    subRisks: ['Orages', 'Grêle', 'Activité électrique / foudre', 'Micro-rafales & tornade'],
    phenomena: ['ORAGES'],
  },
  {
    id: 'EAU_INONDATIONS',
    label: 'Eau, pluie & inondations',
    shortLabel: 'Pluie & crues',
    borderClass: 'border-blue-500/40',
    badgeClass: 'bg-blue-950/70 text-blue-200 border-blue-500/40',
    icon: <CloudRain className="h-4 w-4 text-blue-400" />,
    subRisks: ['Pluie-Inondation', 'Ruissellement urbain', 'Crues & débordements (Vigicrues)'],
    phenomena: ['PLUIE_INONDATION'],
  },
  {
    id: 'VENT_LITTORAL',
    label: 'Vent violent, tempêtes & littoral',
    shortLabel: 'Vent & littoral',
    borderClass: 'border-teal-500/40',
    badgeClass: 'bg-teal-950/70 text-teal-200 border-teal-500/40',
    icon: <Wind className="h-4 w-4 text-teal-400" />,
    subRisks: ['Vent violent', 'Rafales de tempête', 'Vagues-Submersion / littoral'],
    phenomena: ['VENT_VIOLENT_TORNADE'],
  },
  {
    id: 'NEIGE_GLACE_FROID',
    label: 'Neige, glace & grand froid',
    shortLabel: 'Neige & froid',
    borderClass: 'border-cyan-500/40',
    badgeClass: 'bg-cyan-950/70 text-cyan-200 border-cyan-500/40',
    icon: <Snowflake className="h-4 w-4 text-cyan-300" />,
    subRisks: ['Chutes de neige', 'Verglas & pluie verglaçante', 'Grand froid', 'Gelées marquées'],
    phenomena: ['NEIGE_VERGLAS', 'GRAND_FROID_GEL'],
  },
  {
    id: 'CHALEUR_INCENDIES',
    label: 'Chaleur, sécheresse & incendies',
    shortLabel: 'Chaleur & feux',
    borderClass: 'border-rose-500/40',
    badgeClass: 'bg-rose-950/70 text-rose-200 border-rose-500/40',
    icon: <Flame className="h-4 w-4 text-rose-400" />,
    subRisks: ['Canicule persistante', 'Forte chaleur', 'Sécheresse & feux de forêt', 'Indice UV extrême'],
    phenomena: ['CANICULE_CHALEUR'],
  },
  {
    id: 'VISIBILITE_BROUILLARD',
    label: 'Visibilité & brouillards',
    shortLabel: 'Brouillard',
    borderClass: 'border-slate-600/60',
    badgeClass: 'bg-slate-800 text-slate-200 border-slate-600/60',
    icon: <CloudFog className="h-4 w-4 text-slate-300" />,
    subRisks: ['Brouillard givrant', 'Brouillard dense', 'Rayonnement', 'Advection', 'Vallée', 'Orographique'],
    phenomena: [
      'BROUILLARD_GIVRANT',
      'BROUILLARD_DENSE',
      'BROUILLARD_RAYONNEMENT',
      'BROUILLARD_ADVECTION',
      'BROUILLARD_VALLEE',
      'BROUILLARD_OROGRAPHIQUE',
    ],
  },
  {
    id: 'MONTAGNE_RELIEF',
    label: 'Montagne & relief',
    shortLabel: 'Montagne',
    borderClass: 'border-purple-500/40',
    badgeClass: 'bg-purple-950/70 text-purple-200 border-purple-500/40',
    icon: <Mountain className="h-4 w-4 text-purple-400" />,
    subRisks: ['Avalanches (BRA)', 'Vent de crête en altitude', 'Refroidissement en sommet'],
    phenomena: ['AVALANCHES'],
  },
];

function getCategoryForPhenomenon(p: VigilancePhenomenon): RiskCategoryDef {
  return RISK_CATEGORIES.find((c) => c.phenomena.includes(p)) || RISK_CATEGORIES[0];
}

const LEVEL_RANK: Record<VigilanceLevel, number> = {
  VERT: 0,
  JAUNE: 1,
  ORANGE: 2,
  ROUGE: 3,
};

function getLevelStyle(level: VigilanceLevel) {
  switch (level) {
    case 'ROUGE':
      return {
        border: 'border-rose-500',
        bg: 'bg-rose-950/40',
        pill: 'bg-rose-600 text-white border-rose-500',
        dot: 'bg-rose-500',
      };
    case 'ORANGE':
      return {
        border: 'border-amber-500',
        bg: 'bg-amber-950/35',
        pill: 'bg-amber-500 text-slate-950 border-amber-400',
        dot: 'bg-amber-400',
      };
    case 'JAUNE':
      return {
        border: 'border-yellow-500/70',
        bg: 'bg-yellow-950/25',
        pill: 'bg-yellow-400 text-slate-950 border-yellow-300',
        dot: 'bg-yellow-400',
      };
    default:
      return {
        border: 'border-slate-800',
        bg: 'bg-slate-950/70',
        pill: 'bg-emerald-950 text-emerald-300 border-emerald-500/40',
        dot: 'bg-emerald-400',
      };
  }
}

export const MultiDayVigilanceMatrixCard: React.FC<MultiDayVigilanceMatrixCardProps> = ({
  station,
  daily,
  dailyForecasts,
  hourly,
  hourlyForecasts,
  simplifiedMode = false,
  onForceRefresh,
  lastUpdatedTime,
}) => {
  const actualDaily = daily || dailyForecasts || [];
  const actualHourly = hourly || hourlyForecasts || [];

  const deptAuthority = useMemo(
    () => resolveFrenchDepartmentAuthority(station.department, station.name),
    [station.department, station.name]
  );

  const [liveVigilanceOverride, setLiveVigilanceOverride] = useState<{
    level: VigilanceLevel;
    phenom: string;
    label: string;
  } | null>(null);
  const [liveHazards, setLiveHazards] = useState<
    Array<{ level: string; phenomenon: string; label: string; expiresAt?: string }>
  >([]);

  useEffect(() => {
    let isMounted = true;
    setLiveVigilanceOverride(null);
    setLiveHazards([]);
    fetch('/api/vigilance-meteofrance')
      .then((res) => res.json())
      .then((res) => {
        if (!isMounted || !res?.success) return;
        const targetDept = deptAuthority?.code;
        if (targetDept && res.departmentAlerts?.[targetDept] && res.departmentAlerts[targetDept] !== 'VERT') {
          const det = res.departmentDetails?.[targetDept];
          setLiveVigilanceOverride({
            level: res.departmentAlerts[targetDept] as VigilanceLevel,
            phenom: det?.phenomenon || 'ORAGES',
            label: det?.label || `Vigilance ${res.departmentAlerts[targetDept]}`,
          });
          setLiveHazards(Array.isArray(res.departmentHazards?.[targetDept]) ? res.departmentHazards[targetDept] : []);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [station.id, deptAuthority?.code]);

  const [prefectureData, setPrefectureData] = useState<PrefectureBulletinsPayload | null>(null);
  const [prefectureLoading, setPrefectureLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!deptAuthority?.code && !station.name) return;
    setPrefectureLoading(true);
    const params = new URLSearchParams();
    if (deptAuthority?.code) params.set('dept', deptAuthority.code);
    if (station.name) params.set('city', station.name);
    fetch(`/api/prefecture-bulletins?${params.toString()}`)
      .then((r) => r.json())
      .then((json: PrefectureBulletinsPayload) => {
        if (!active) return;
        setPrefectureData(json);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setPrefectureLoading(false);
      });
    return () => {
      active = false;
    };
  }, [deptAuthority?.code, station.name]);

  const matrix: MultiDayVigilanceMatrix = useMemo(() => {
    return computeMultiDayVigilanceMatrix(
      station,
      actualDaily,
      actualHourly,
      liveVigilanceOverride
        ? {
            level: liveVigilanceOverride.level,
            phenomenon: (liveVigilanceOverride.phenom as any) || 'ORAGES',
            label: liveVigilanceOverride.label,
          }
        : null
    );
  }, [station, actualDaily, actualHourly, liveVigilanceOverride]);

  const isMountainStation = (station.altitude || 0) >= 600 || station.isMountain;

  const [viewMode, setViewMode] = useState<'a_surveiller' | 'categories' | 'matrix_14d' | 'guide'>('a_surveiller');
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);
  const [showCalmAlerts, setShowCalmAlerts] = useState<boolean>(false);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<CategoryId | 'ALL'>('ALL');
  const [expandedAlertKey, setExpandedAlertKey] = useState<string | null>(null);
  const [guideCategory, setGuideCategory] = useState<CategoryId>('ORAGES_CONVECTIF');

  const daysList: MultiDayVigilanceDay[] = useMemo(() => {
    return matrix.days.map((d, idx) => {
      if (idx !== 0 || !liveVigilanceOverride) return d;
      const clonedAlerts = [...d.alerts];
      if (liveHazards.length > 0) {
        for (const h of liveHazards) {
          const exists = clonedAlerts.some((a) => a.phenomenon === h.phenomenon && a.level === h.level);
          if (!exists) {
            clonedAlerts.unshift({
              id: `live-${h.phenomenon}-${h.level}`,
              phenomenon: (h.phenomenon as VigilancePhenomenon) || 'ORAGES',
              phenomenonLabel: h.label,
              level: h.level as VigilanceLevel,
              emoji: '⚠️',
              title: h.label,
              message: `Vigilance officielle Météo-France active pour ${station.name}${deptAuthority ? ` (${deptAuthority.name})` : ''}.`,
              vigilanceStartHour: 'En cours',
              vigilanceEndHour: h.expiresAt
                ? new Date(h.expiresAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                : '23h59',
              eventStartHour: 'En cours',
              eventPeakHour: 'Évolution continue',
              eventEndHour: h.expiresAt
                ? new Date(h.expiresAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                : '23h59',
              riskSlotLabel: 'Vigilance officielle en cours',
              startHourFormatted: 'En cours',
              peakHourFormatted: 'Suivi direct',
              endHourFormatted: '23h59',
              durationHours: 12,
              severityMetric: `Vigilance officielle ${h.level}`,
              safetyInstructions: ['Suivez les consignes de la préfecture et de Météo-France.'],
              lastUpdatedTimestamp: 'Direct',
            });
          }
        }
      }
      const maxLv =
        LEVEL_RANK[liveVigilanceOverride.level] > LEVEL_RANK[d.maxLevel]
          ? liveVigilanceOverride.level
          : d.maxLevel;
      return { ...d, maxLevel: maxLv, alerts: clonedAlerts };
    });
  }, [matrix.days, liveVigilanceOverride, liveHazards, station.name, deptAuthority]);

  const selectedDay = daysList[selectedDayIndex] || daysList[0];

  const allNotableAlerts14d = useMemo(() => {
    const items: Array<{ dayIdx: number; dayLabel: string; alert: DailyVigilanceAlertItem; category: RiskCategoryDef }> = [];
    daysList.forEach((d, idx) => {
      d.alerts.forEach((a) => {
        if (a.level === 'VERT') return;
        if (a.phenomenon === 'AVALANCHES' && !isMountainStation) return;
        items.push({ dayIdx: idx, dayLabel: d.dayLabel, alert: a, category: getCategoryForPhenomenon(a.phenomenon) });
      });
    });
    return items.sort((a, b) => LEVEL_RANK[b.alert.level] - LEVEL_RANK[a.alert.level] || a.dayIdx - b.dayIdx);
  }, [daysList, isMountainStation]);

  const alertsForSelectedDay = useMemo(() => {
    const list = (selectedDay?.alerts || []).filter((a) => {
      if (a.phenomenon === 'AVALANCHES' && !isMountainStation && a.level === 'VERT') return false;
      if (!showCalmAlerts && a.level === 'VERT') return false;
      if (selectedCategoryFilter !== 'ALL' && getCategoryForPhenomenon(a.phenomenon).id !== selectedCategoryFilter) {
        return false;
      }
      return true;
    });
    return list.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]);
  }, [selectedDay, isMountainStation, showCalmAlerts, selectedCategoryFilter]);

  const activeCountToday = (selectedDay?.alerts || []).filter((a) => a.level !== 'VERT').length;
  const totalNotableDays = daysList.filter((d) => d.maxLevel !== 'VERT').length;

  const renderAuthorityBlock = (alertItem: DailyVigilanceAlertItem) => {
    const resp = getAuthorityResponsibility(alertItem.phenomenon, deptAuthority);
    const matchingMfTexts = (prefectureData?.officialMeteoFranceMessages || []).filter((m) => {
      const ev = `${m.event} ${m.headline}`.toLowerCase();
      const ph = alertItem.phenomenon.toLowerCase();
      if (ph.includes('orage')) return ev.includes('orage') || ev.includes('thunder');
      if (ph.includes('pluie') || ph.includes('crue')) return ev.includes('pluie') || ev.includes('rain') || ev.includes('inond') || ev.includes('flood') || ev.includes('crue');
      if (ph.includes('vent')) return ev.includes('vent') || ev.includes('wind');
      if (ph.includes('neige') || ph.includes('verglas')) return ev.includes('neige') || ev.includes('snow') || ev.includes('verglas') || ev.includes('ice');
      if (ph.includes('canicule') || ph.includes('chaleur')) return ev.includes('canicule') || ev.includes('heat') || ev.includes('chaleur');
      if (ph.includes('froid')) return ev.includes('froid') || ev.includes('cold');
      if (ph.includes('avalanche')) return ev.includes('avalanche');
      return false;
    });
    const pressItems = prefectureData?.prefectureCommuniques || [];

    return (
      <div className="rounded-xl border border-indigo-500/35 bg-indigo-950/20 p-3.5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-indigo-500/20 pb-2">
          <div className="flex items-start gap-2">
            <Landmark className="h-4 w-4 text-indigo-300 shrink-0 mt-0.5" />
            <div>
              <h6 className="text-xs font-bold text-white">Message &amp; consignes des autorités locales</h6>
              <p className="text-[11px] text-indigo-200/90 mt-0.5">
                Territoire concerné : <strong>{station.name}</strong>
                {deptAuthority ? ` · ${deptAuthority.name} (${deptAuthority.code}) — ${deptAuthority.region}` : ''}
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
            {resp.primaryAuthority.split('&')[0].trim()}
          </span>
        </div>

        <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-indigo-200 flex items-center gap-1">
            <Building2 className="h-3.5 w-3.5" /> Autorités compétentes :
          </span>
          <span>{resp.primaryAuthority}</span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-400">{resp.secondaryAuthorities.join(', ')}</span>
        </div>

        {matchingMfTexts.length > 0 && (
          <div className="space-y-2">
            {matchingMfTexts.map((mf, i) => (
              <div key={i} className="rounded-lg bg-slate-950/90 border border-amber-500/35 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-amber-300">Bulletin officiel Météo-France — {mf.headline}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 font-bold">{mf.level}</span>
                </div>
                {mf.description && <p className="text-[11px] text-slate-200 leading-relaxed">{mf.description}</p>}
                {mf.instruction && (
                  <p className="text-[11px] text-emerald-300 leading-relaxed">
                    <strong>Consigne officielle :</strong> {mf.instruction}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
            <BellRing className="h-3.5 w-3.5 text-sky-400" />
            <span>Communiqués récents de la Préfecture / du Préfet :</span>
          </div>
          {prefectureLoading ? (
            <p className="text-[11px] text-slate-400 italic">Vérification des communiqués officiels publiés...</p>
          ) : pressItems.length > 0 ? (
            <div className="space-y-1.5">
              {pressItems.map((item, idx) => (
                <a
                  key={idx}
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg bg-slate-950/80 hover:bg-slate-900 border border-slate-800 hover:border-indigo-400/50 p-2.5 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-white leading-snug">{item.title}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px]">
                    <span className={`font-bold ${item.isGouvFr ? 'text-emerald-300' : 'text-sky-300'}`}>
                      {item.isGouvFr ? 'Officiel · ' : ''}{item.source}
                    </span>
                    {item.publishedAt && <span className="text-slate-400">{item.publishedAt}</span>}
                  </div>
                  {item.snippet && <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{item.snippet}</p>}
                </a>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
              Aucun communiqué préfectoral spécifique récent n’est publié en ligne pour ce risque à{' '}
              <strong>{deptAuthority ? `${deptAuthority.name} (${deptAuthority.code})` : station.name}</strong>.
              Consultez le portail officiel ci-dessous pour vérifier d’éventuels arrêtés locaux.
            </p>
          )}
        </div>

        <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
            Consignes officielles de prudence (Gouvernement / Météo-France)
          </span>
          <ul className="space-y-1">
            {resp.standardGuidance.map((g, i) => (
              <li key={i} className="text-[11px] text-slate-200 flex items-start gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>{g}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {deptAuthority && (
            <a
              href={deptAuthority.prefectureUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-400/40 text-[11px] font-bold text-indigo-200 transition"
            >
              <Landmark className="h-3.5 w-3.5" />
              <span>Site officiel de la {deptAuthority.prefectureTitle}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <a
            href={resp.officialPortalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-sky-300 transition"
          >
            <span>{resp.officialPortalLabel}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    );
  };

  const renderInlineAlertAccordion = (alertItem: DailyVigilanceAlertItem, dayIdx: number, dayLabel: string) => {
    const key = `${dayIdx}-${alertItem.phenomenon}`;
    const isOpen = expandedAlertKey === key;
    const style = getLevelStyle(alertItem.level);
    const cat = getCategoryForPhenomenon(alertItem.phenomenon);
    const isActive = alertItem.level !== 'VERT';

    return (
      <div
        key={key}
        className={`rounded-xl border transition overflow-hidden ${isOpen ? `${style.border} bg-slate-950` : `${style.border} ${style.bg} hover:bg-slate-950/90`}`}
      >
        <button
          type="button"
          onClick={() => setExpandedAlertKey(isOpen ? null : key)}
          className="w-full p-3.5 text-left flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <span className="text-xl p-2 rounded-lg bg-slate-900 border border-slate-800 shrink-0">
              {alertItem.emoji || '⚠️'}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${style.pill}`}>{alertItem.level}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${cat.badgeClass}`}>{cat.shortLabel}</span>
                {isActive && (
                  <span className="text-[11px] font-mono text-amber-300 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {alertItem.eventStartHour || alertItem.startHourFormatted} → {alertItem.eventEndHour || alertItem.endHourFormatted}
                  </span>
                )}
              </div>
              <h4 className="text-sm font-bold text-white mt-1 leading-snug">{alertItem.phenomenonLabel || alertItem.title}</h4>
              <p className="text-xs text-slate-300 mt-0.5 line-clamp-2">{alertItem.message}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <span className="text-[11px] font-bold text-sky-300">{isOpen ? 'Réduire' : 'Détails & Préfet'}</span>
            <ChevronDown className={`h-4 w-4 text-sky-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </div>
        </button>

        {isOpen && (
          <div className="border-t border-slate-800 bg-slate-900/60 p-4 space-y-3 text-xs">
            {isActive ? (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                    <h5 className="font-bold text-slate-200 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-amber-400" />
                      Chronologie &amp; intensité ({dayLabel})
                    </h5>
                    <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                      <div className="rounded bg-slate-900 border border-slate-800 p-1.5">
                        <span className="block text-[9px] text-slate-400">Début</span>
                        <span className="text-amber-300 font-bold">{alertItem.eventStartHour || alertItem.startHourFormatted}</span>
                      </div>
                      <div className="rounded bg-slate-900 border border-slate-800 p-1.5">
                        <span className="block text-[9px] text-slate-400">Pic</span>
                        <span className="text-rose-300 font-bold">{alertItem.eventPeakHour || alertItem.peakHourFormatted}</span>
                      </div>
                      <div className="rounded bg-slate-900 border border-slate-800 p-1.5">
                        <span className="block text-[9px] text-slate-400">Fin</span>
                        <span className="text-sky-300 font-bold">{alertItem.eventEndHour || alertItem.endHourFormatted}</span>
                      </div>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{alertItem.eventDescription || alertItem.message}</p>
                    {alertItem.severityMetric && (
                      <div className="rounded bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-[11px]">
                        <strong className="text-slate-300">Mesure / seuil : </strong>
                        <span className="text-amber-300 font-mono">{alertItem.severityMetric}</span>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                    <h5 className="font-bold text-slate-200 flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                      Recommandations pratiques
                    </h5>
                    <ul className="space-y-1.5">
                      {(alertItem.safetyInstructions || []).map((inst, idx) => (
                        <li key={idx} className="flex items-start gap-1.5 text-slate-200">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{inst}</span>
                        </li>
                      ))}
                    </ul>
                    {alertItem.localityClimatologyContext && (
                      <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-800">
                        <strong className="text-sky-300">Contexte local :</strong> {alertItem.localityClimatologyContext}
                      </p>
                    )}
                  </div>
                </div>

                {alertItem.fogDiagnosis && (
                  <div className="rounded-xl bg-slate-950 border border-slate-700 p-3 text-[11px] text-slate-300 space-y-1">
                    <div className="font-bold text-amber-300">
                      Diagnostic brouillard : {alertItem.fogDiagnosis.label} (dissipation estimée ~{alertItem.fogDiagnosis.dissipationExpectedHour})
                    </div>
                    <p>{alertItem.fogDiagnosis.scientificMechanism}</p>
                  </div>
                )}

                {renderAuthorityBlock(alertItem)}
              </>
            ) : (
              <div className="rounded-xl bg-slate-950 border border-emerald-500/30 p-3 text-slate-300 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-emerald-300">Niveau calme (Vert)</strong> — Aucun dépassement de seuil prévu pour ce risque à{' '}
                  <strong>{station.name}</strong> sur cette journée.
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 sm:p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${getLevelStyle(matrix.currentActiveLevel).dot}`} />
              <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-400" />
                <span>Alertes &amp; vigilances météo — {station.name}</span>
              </h2>
              <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${getLevelStyle(matrix.currentActiveLevel).pill}`}>
                Actuel : {matrix.currentActiveLevel}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              {deptAuthority
                ? `${deptAuthority.name} (${deptAuthority.code}) · ${deptAuthority.region} · `
                : `${station.department || ''} · `}
              <strong>{totalNotableDays}</strong> journée(s) à surveiller sur les 14 prochains jours ({allNotableAlerts14d.length} alerte(s) classée(s) en 7 catégories).
            </p>
          </div>

          <div className="flex items-center gap-2">
            {lastUpdatedTime && (
              <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">MàJ {lastUpdatedTime}</span>
            )}
            {onForceRefresh && (
              <button
                type="button"
                onClick={onForceRefresh}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Actualiser</span>
              </button>
            )}
          </div>
        </div>

        {!simplifiedMode && (
          <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('a_surveiller')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'a_surveiller' ? 'bg-amber-500 text-slate-950 shadow' : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>À surveiller (14 jours)</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-black/20">{allNotableAlerts14d.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('categories')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'categories' ? 'bg-sky-600 text-white shadow' : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Par catégories (7)</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('matrix_14d')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'matrix_14d' ? 'bg-indigo-600 text-white shadow' : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Calendrier 15 jours</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('guide')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'guide' ? 'bg-slate-700 text-white shadow' : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Seuils officiels</span>
            </button>
          </div>
        )}
      </div>

      {viewMode === 'a_surveiller' && (
        <div className="space-y-4">
          {allNotableAlerts14d.length > 0 && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-950/15 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Vigilances retenues à surveiller sur les 14 jours</span>
                </span>
                <span className="text-[11px] text-slate-400">Cliquez une pastille pour l’ouvrir directement</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {allNotableAlerts14d.slice(0, 12).map((item) => {
                  const st = getLevelStyle(item.alert.level);
                  return (
                    <button
                      key={`jump-${item.dayIdx}-${item.alert.phenomenon}`}
                      type="button"
                      onClick={() => {
                        setSelectedDayIndex(item.dayIdx);
                        setSelectedCategoryFilter('ALL');
                        setExpandedAlertKey(`${item.dayIdx}-${item.alert.phenomenon}`);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer hover:brightness-110 ${st.border} ${st.bg} text-white`}
                    >
                      <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                      <span className="text-slate-300">{item.dayIdx === 0 ? 'Auj.' : item.dayIdx === 1 ? 'Dem.' : `J+${item.dayIdx}`}</span>
                      <span>{item.alert.phenomenonLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-sky-400" />
                <span>Sélectionnez un jour</span>
              </span>
              <button
                type="button"
                onClick={() => setShowCalmAlerts((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-200 hover:border-sky-400 transition cursor-pointer"
              >
                {showCalmAlerts ? <EyeOff className="h-3.5 w-3.5 text-amber-300" /> : <Eye className="h-3.5 w-3.5 text-emerald-300" />}
                <span>{showCalmAlerts ? 'Masquer les risques calmes (Vert)' : 'Afficher aussi les risques calmes (Vert)'}</span>
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1">
              {daysList.map((day, idx) => {
                const isSel = idx === selectedDayIndex;
                const st = getLevelStyle(day.maxLevel);
                const count = day.alerts.filter((a) => a.level !== 'VERT').length;
                return (
                  <button
                    key={day.date + idx}
                    type="button"
                    onClick={() => {
                      setSelectedDayIndex(idx);
                      setExpandedAlertKey(null);
                    }}
                    className={`flex-shrink-0 w-24 rounded-xl p-2 text-center transition cursor-pointer border ${
                      isSel ? 'border-sky-400 bg-slate-950 ring-1 ring-sky-500/40' : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      {idx === 0 ? 'Auj.' : idx === 1 ? 'Demain' : `J+${idx}`}
                    </div>
                    <div className="text-[11px] font-semibold text-white truncate">
                      {day.dayLabel.split('(')[1]?.replace(')', '') || day.dayLabel}
                    </div>
                    <div className={`mt-1.5 rounded py-0.5 px-1 text-[10px] font-black border ${st.pill}`}>{day.maxLevel}</div>
                    <div className="mt-1 text-[10px] text-slate-400">{count > 0 ? `${count} à suivre` : 'Calme'}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategoryFilter('ALL')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                selectedCategoryFilter === 'ALL' ? 'bg-sky-600 text-white border-sky-500' : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              Toutes ({selectedDay.alerts.filter((a) => showCalmAlerts || a.level !== 'VERT').length})
            </button>
            {RISK_CATEGORIES.map((cat) => {
              const cnt = selectedDay.alerts.filter(
                (a) => (showCalmAlerts || a.level !== 'VERT') && getCategoryForPhenomenon(a.phenomenon).id === cat.id
              ).length;
              if (cnt === 0 && !showCalmAlerts) return null;
              const isActive = selectedCategoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryFilter(isActive ? 'ALL' : cat.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                    isActive ? `${cat.badgeClass} ring-1 ring-white/30` : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {cat.icon}
                  <span>{cat.shortLabel}</span>
                  <span className="opacity-75">({cnt})</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h3 className="text-sm font-black text-white">
                {selectedDay.dayLabel} — {activeCountToday === 0 ? 'Aucun risque à signaler' : `${activeCountToday} vigilance(s) à surveiller`}
              </h3>
              <span className="text-[11px] text-slate-400">
                Cliquez sur une alerte pour déplier le détail et les consignes du Préfet juste en dessous
              </span>
            </div>

            {alertsForSelectedDay.length > 0 ? (
              <div className="space-y-2.5">
                {alertsForSelectedDay.map((alertItem) =>
                  renderInlineAlertAccordion(alertItem, selectedDayIndex, selectedDay.dayLabel)
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-6 text-center space-y-2">
                <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
                <h4 className="text-base font-black text-white">Journée calme — Aucune vigilance particulière</h4>
                <p className="text-xs text-slate-300 max-w-xl mx-auto">
                  Pour <strong>{station.name}</strong> ce {selectedDay.dayLabel.toLowerCase()}, aucun phénomène météo dangereux n’est prévu.
                  Utilisez « Afficher aussi les risques calmes (Vert) » si vous souhaitez vérifier chaque catégorie manuellement.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {viewMode === 'categories' && (
        <div className="space-y-3">
          {RISK_CATEGORIES.map((cat) => {
            const catAlerts = allNotableAlerts14d.filter((x) => x.category.id === cat.id);
            const worstLevel: VigilanceLevel = catAlerts.length > 0 ? catAlerts[0].alert.level : 'VERT';
            const worstStyle = getLevelStyle(worstLevel);

            return (
              <div key={cat.id} className={`rounded-2xl border bg-slate-900/90 p-4 space-y-3 ${catAlerts.length > 0 ? cat.borderClass : 'border-slate-800'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">{cat.icon}</div>
                    <div>
                      <h4 className={`text-sm font-black ${catAlerts.length > 0 ? 'text-white' : 'text-slate-300'}`}>{cat.label}</h4>
                      <p className="text-[11px] text-slate-400">Sous-risques suivis : {cat.subRisks.join(' · ')}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${worstStyle.pill}`}>
                    {catAlerts.length > 0 ? `${catAlerts.length} alerte(s) · Max ${worstLevel}` : 'Calme (14 j)'}
                  </span>
                </div>

                {catAlerts.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {catAlerts.map((item) => renderInlineAlertAccordion(item.alert, item.dayIdx, item.dayLabel))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'matrix_14d' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-black text-white">Vue synthétique par catégorie sur 15 jours</h3>
              <p className="text-xs text-slate-400">
                Seules les cases actives sont colorées. Cliquez sur une case pour ouvrir le détail et les consignes du Préfet.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 px-3 bg-slate-950 sticky left-0 z-10">Catégorie</th>
                  {daysList.map((d, i) => (
                    <th key={d.date + i} className="py-2 px-1 text-center text-[10px]">
                      {i === 0 ? 'Auj.' : i === 1 ? 'Dem.' : `J+${i}`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {RISK_CATEGORIES.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 bg-slate-950 sticky left-0 z-10 font-semibold text-slate-200 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        {cat.icon}
                        <span>{cat.shortLabel}</span>
                      </span>
                    </td>
                    {daysList.map((d, dIdx) => {
                      const matching = d.alerts
                        .filter((a) => getCategoryForPhenomenon(a.phenomenon).id === cat.id && a.level !== 'VERT')
                        .sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level])[0];
                      const lv: VigilanceLevel = matching?.level || 'VERT';
                      const cls =
                        lv === 'ROUGE'
                          ? 'bg-rose-600 text-white font-black'
                          : lv === 'ORANGE'
                          ? 'bg-amber-500 text-slate-950 font-black'
                          : lv === 'JAUNE'
                          ? 'bg-yellow-400 text-slate-950 font-black'
                          : 'bg-slate-950 text-slate-600';
                      return (
                        <td key={d.date + cat.id + dIdx} className="py-1.5 px-1 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDayIndex(dIdx);
                              setSelectedCategoryFilter(cat.id);
                              setShowCalmAlerts(!matching);
                              setExpandedAlertKey(matching ? `${dIdx}-${matching.phenomenon}` : null);
                              setViewMode('a_surveiller');
                            }}
                            title={`${cat.label} — ${d.dayLabel} : ${lv}`}
                            className={`mx-auto w-7 h-7 rounded-md text-[10px] flex items-center justify-center transition cursor-pointer ${cls}`}
                          >
                            {lv === 'ROUGE' ? 'R' : lv === 'ORANGE' ? 'O' : lv === 'JAUNE' ? 'J' : '·'}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewMode === 'guide' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 sm:p-5 space-y-4">
          <div>
            <h3 className="text-sm font-black text-white">Comprendre les niveaux de vigilance par catégorie</h3>
            <p className="text-xs text-slate-400 mt-0.5">Sélectionnez une catégorie pour voir les seuils Jaune, Orange et Rouge.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {RISK_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setGuideCategory(c.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition ${
                  guideCategory === c.id ? `${c.badgeClass} ring-1 ring-white/30` : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {c.icon}
                <span>{c.shortLabel}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-yellow-500/40 bg-yellow-950/20 p-3.5 space-y-1.5">
              <span className="px-2 py-0.5 rounded bg-yellow-400 text-slate-950 font-black text-[10px]">JAUNE — Soyez attentif</span>
              <p className="text-slate-200 leading-relaxed">
                Phénomène localement habituel mais potentiellement dangereux pour les activités exposées (sorties en mer, randonnée, route, chantiers).
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/60 bg-amber-950/25 p-3.5 space-y-1.5">
              <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-black text-[10px]">ORANGE — Soyez très vigilant</span>
              <p className="text-slate-200 leading-relaxed">
                Phénomène dangereux pouvant provoquer des dégâts importants ou perturber la circulation. Consultez les consignes de la préfecture.
              </p>
            </div>
            <div className="rounded-xl border border-rose-500 bg-rose-950/35 p-3.5 space-y-1.5">
              <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-black text-[10px]">ROUGE — Vigilance absolue</span>
              <p className="text-slate-200 leading-relaxed">
                Phénomène d’intensité exceptionnelle. Suivez impérativement les arrêtés et consignes de sécurité émis par le Préfet et les secours.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
