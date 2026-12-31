import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
  ChevronRight,
  Sparkles,
  Clock,
  Wind,
  CloudRain,
  Snowflake,
  Zap,
  ThermometerSnowflake,
  ThermometerSun,
} from 'lucide-react';
import { LocationPoint, CurrentWeather, HourlyForecast, DailyForecast } from '../types/weather';

interface StationVigilanceSpotlightBannerProps {
  station: LocationPoint;
  weather: CurrentWeather;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
  onOpenVigilance?: () => void;
  onAskAi?: (prompt: string) => void;
}

type VigLevel = 'VERT' | 'JAUNE' | 'ORANGE' | 'ROUGE';

const LEVEL_RANK: Record<VigLevel, number> = {
  VERT: 0,
  JAUNE: 1,
  ORANGE: 2,
  ROUGE: 3,
};

const DEPT_NAME_MAP: Record<string, string> = {
  'pas-de-calais': '62',
  nord: '59',
  somme: '80',
  oise: '60',
  aisne: '02',
  paris: '75',
  'seine-maritime': '76',
  calvados: '14',
  manche: '50',
  orne: '61',
  finistère: '29',
  finistere: '29',
  "côtes-d'armor": '22',
  morbihan: '56',
  'ille-et-vilaine': '35',
  'loire-atlantique': '44',
  'maine-et-loire': '49',
  vendée: '85',
  sarthe: '72',
  mayenne: '53',
  gironde: '33',
  'pyrénées-atlantiques': '64',
  landes: '40',
  dordogne: '24',
  'lot-et-garonne': '47',
  rhône: '69',
  isère: '38',
  loire: '42',
  'haute-savoie': '74',
  savoie: '73',
  'puy-de-dôme': '63',
  'haute-garonne': '31',
  hérault: '34',
  gard: '30',
  aude: '11',
  'pyrénées-orientales': '66',
  'bouches-du-rhône': '13',
  var: '83',
  'alpes-maritimes': '06',
  vaucluse: '84',
  'bas-rhin': '67',
  'haut-rhin': '68',
  moselle: '57',
  'meurthe-et-moselle': '54',
  'corse-du-sud': '2A',
  'haute-corse': '2B',
};

function extractDeptCode(st: LocationPoint): string | null {
  if (st.department) {
    const num = st.department.match(/\b(\d{2,3}|2A|2B)\b/i);
    if (num) return num[1].toUpperCase();
    const clean = st.department.trim().toLowerCase();
    if (DEPT_NAME_MAP[clean]) return DEPT_NAME_MAP[clean];
    for (const [name, code] of Object.entries(DEPT_NAME_MAP)) {
      if (clean.includes(name)) return code;
    }
  }
  return null;
}

interface SpotlightAlertItem {
  id: string;
  level: VigLevel;
  title: string;
  detail: string;
  icon: 'storm' | 'wind' | 'snow' | 'ice' | 'rain' | 'heat' | 'cold' | 'general';
}

function renderIcon(kind: SpotlightAlertItem['icon']) {
  switch (kind) {
    case 'storm':
      return <Zap className="h-3.5 w-3.5 shrink-0" />;
    case 'wind':
      return <Wind className="h-3.5 w-3.5 shrink-0" />;
    case 'snow':
      return <Snowflake className="h-3.5 w-3.5 shrink-0" />;
    case 'ice':
      return <ThermometerSnowflake className="h-3.5 w-3.5 shrink-0" />;
    case 'rain':
      return <CloudRain className="h-3.5 w-3.5 shrink-0" />;
    case 'heat':
      return <ThermometerSun className="h-3.5 w-3.5 shrink-0" />;
    case 'cold':
      return <Snowflake className="h-3.5 w-3.5 shrink-0" />;
    default:
      return <AlertTriangle className="h-3.5 w-3.5 shrink-0" />;
  }
}

export const StationVigilanceSpotlightBanner: React.FC<StationVigilanceSpotlightBannerProps> = ({
  station,
  weather,
  hourly,
  daily,
  onOpenVigilance,
  onAskAi,
}) => {
  const [officialAlert, setOfficialAlert] = useState<{
    level: VigLevel;
    label: string;
    detail?: string;
    source?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const dept = extractDeptCode(station);
    if (!dept) {
      setOfficialAlert(null);
      return;
    }

    fetch('/api/vigilance-meteofrance')
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!active || !res?.success) return;
        const rawLevel = (res.departmentAlerts?.[dept] || res.data?.vignettes?.[dept] || 'VERT') as VigLevel;
        const details = res.departmentDetails?.[dept];
        if (rawLevel && rawLevel !== 'VERT') {
          setOfficialAlert({
            level: rawLevel,
            label: details?.label || `Vigilance ${rawLevel}`,
            detail: details?.description || details?.comment || undefined,
            source: res.source || 'Météo-France / MeteoAlarm',
          });
        } else {
          setOfficialAlert(null);
        }
      })
      .catch(() => {
        if (active) setOfficialAlert(null);
      });

    return () => {
      active = false;
    };
  }, [station.id, station.department]);

  const combined = useMemo<{ topLevel: VigLevel; items: SpotlightAlertItem[] }>(() => {
    const items: SpotlightAlertItem[] = [];
    let topLevel: VigLevel = 'VERT';
    const bump = (lvl: VigLevel) => {
      if (LEVEL_RANK[lvl] > LEVEL_RANK[topLevel]) topLevel = lvl;
    };

    if (officialAlert && officialAlert.level !== 'VERT') {
      bump(officialAlert.level);
      const low = officialAlert.label.toLowerCase();
      const icon: SpotlightAlertItem['icon'] = low.includes('orage')
        ? 'storm'
        : low.includes('vent')
        ? 'wind'
        : low.includes('verglas')
        ? 'ice'
        : low.includes('neige')
        ? 'snow'
        : low.includes('pluie') || low.includes('crue') || low.includes('inond')
        ? 'rain'
        : low.includes('canicule') || low.includes('chaud')
        ? 'heat'
        : low.includes('froid')
        ? 'cold'
        : 'general';

      items.push({
        id: 'official',
        level: officialAlert.level,
        title: officialAlert.label,
        detail: officialAlert.detail || `${officialAlert.source || 'Bulletin officiel'} · ${station.department || station.name}`,
        icon,
      });
    }

    const todayAlerts = (daily[0]?.vigilanceAlerts || []).filter((a) => a.level && a.level !== 'VERT');
    todayAlerts.slice(0, 3).forEach((a, idx) => {
      const lvl = (a.level as VigLevel) || 'JAUNE';
      bump(lvl);
      const low = `${a.title} ${a.phenomenonLabel || ''}`.toLowerCase();
      const icon: SpotlightAlertItem['icon'] = low.includes('orage')
        ? 'storm'
        : low.includes('vent') || low.includes('rafale')
        ? 'wind'
        : low.includes('verglas')
        ? 'ice'
        : low.includes('neige')
        ? 'snow'
        : low.includes('pluie')
        ? 'rain'
        : low.includes('chaleur') || low.includes('canicule')
        ? 'heat'
        : low.includes('froid') || low.includes('gel')
        ? 'cold'
        : 'general';
      const windowTxt =
        a.startHourFormatted && a.endHourFormatted
          ? ` (${a.startHourFormatted}–${a.endHourFormatted})`
          : '';
      items.push({
        id: `daily-${idx}`,
        level: lvl,
        title: `${a.title}${windowTxt}`,
        detail: a.message || '',
        icon,
      });
    });

    // Live sensor / next 12h high-impact checks if nothing already surfaced the phenomenon
    const next12 = hourly.slice(0, 12);
    const hasVerglas = next12.some((h) => h.precipPhaseId === 'VERGLAS');
    const maxGust = Math.max(weather.windGust || 0, ...next12.map((h) => h.windGust || 0));
    const hasStorm =
      [95, 96, 99].includes(weather.weatherCode) ||
      next12.some((h) => [95, 96, 99].includes(h.weatherCode) || (h.thunderstormProbability ?? 0) >= 55);
    const snowSum12 = next12.reduce((s, h) => s + (h.snowfallCm ?? 0), 0);

    if (hasVerglas && !items.some((i) => i.icon === 'ice')) {
      bump('ORANGE');
      items.push({
        id: 'live-verglas',
        level: 'ORANGE',
        title: 'Risque de verglas / pluie verglaçante',
        detail: 'Phénomène détecté sur les 12 prochaines heures : chaussées et sentiers glissants.',
        icon: 'ice',
      });
    }
    if (hasStorm && !items.some((i) => i.icon === 'storm')) {
      bump('JAUNE');
      items.push({
        id: 'live-storm',
        level: 'JAUNE',
        title: 'Risque orageux sur 12h',
        detail: 'Cellules instables probables : évitez les crêtes et secteurs exposés.',
        icon: 'storm',
      });
    }
    if (maxGust >= 70 && !items.some((i) => i.icon === 'wind')) {
      const lvl: VigLevel = maxGust >= 95 ? 'ORANGE' : 'JAUNE';
      bump(lvl);
      items.push({
        id: 'live-wind',
        level: lvl,
        title: `Fortes rafales attendues (${Math.round(maxGust)} km/h)`,
        detail: 'Vent soutenu prévu sur la zone dans les prochaines heures.',
        icon: 'wind',
      });
    }
    if (snowSum12 >= 3 && !items.some((i) => i.icon === 'snow')) {
      const lvl: VigLevel = snowSum12 >= 12 ? 'ORANGE' : 'JAUNE';
      bump(lvl);
      items.push({
        id: 'live-snow',
        level: lvl,
        title: `Chutes de neige prévues (~${snowSum12.toFixed(1).replace('.', ',')} cm / 12h)`,
        detail: 'Équipement hivernal recommandé sur la station et en altitude.',
        icon: 'snow',
      });
    }

    return { topLevel, items };
  }, [officialAlert, daily, hourly, weather, station.department, station.name]);

  if (combined.topLevel === 'VERT' || combined.items.length === 0) return null;

  const styleMap: Record<
    Exclude<VigLevel, 'VERT'>,
    {
      wrap: string;
      badge: string;
      iconWrap: string;
      btnPrimary: string;
      label: string;
    }
  > = {
    ROUGE: {
      wrap: 'border-rose-500/70 bg-gradient-to-r from-rose-950/90 via-rose-900/70 to-slate-950 text-white shadow-lg shadow-rose-950/30',
      badge: 'bg-rose-500 text-white',
      iconWrap: 'bg-rose-500/25 border-rose-400/50 text-rose-200',
      btnPrimary: 'bg-rose-500 hover:bg-rose-400 text-white',
      label: 'Vigilance Rouge',
    },
    ORANGE: {
      wrap: 'border-orange-500/70 bg-gradient-to-r from-orange-950/85 via-amber-950/60 to-slate-950 text-white shadow-lg shadow-orange-950/25',
      badge: 'bg-orange-500 text-slate-950',
      iconWrap: 'bg-orange-500/25 border-orange-400/50 text-orange-200',
      btnPrimary: 'bg-orange-500 hover:bg-orange-400 text-slate-950',
      label: 'Vigilance Orange',
    },
    JAUNE: {
      wrap: 'border-amber-400/65 bg-gradient-to-r from-amber-50 via-yellow-50/90 to-white dark:from-amber-950/70 dark:via-slate-900 dark:to-slate-950 text-slate-900 dark:text-white shadow-md',
      badge: 'bg-amber-400 text-slate-950',
      iconWrap: 'bg-amber-400/25 border-amber-500/50 text-amber-800 dark:text-amber-200',
      btnPrimary: 'bg-amber-500 hover:bg-amber-400 text-slate-950',
      label: 'Vigilance Jaune',
    },
  };

  const st = styleMap[combined.topLevel];

  return (
    <section
      id="station-vigilance-spotlight"
      role="alert"
      className={`w-full rounded-2xl border-2 p-3.5 sm:p-4 space-y-3 transition-all ${st.wrap}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${st.iconWrap}`}>
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${st.badge}`}>
                {st.label}
              </span>
              <span className="text-xs sm:text-sm font-black truncate">
                Alertes actives pour {station.name}
              </span>
            </div>
            <p className="text-xs opacity-85 mt-0.5 flex items-center gap-1.5">
              <Clock className="h-3 w-3 shrink-0" />
              <span>
                {combined.items.length} point{combined.items.length > 1 ? 's' : ''} de vigilance mis en avant dès l’ouverture de la station
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onAskAi && (
            <button
              type="button"
              onClick={() =>
                onAskAi(
                  `Fais-moi un point précis sur la vigilance active (${combined.items
                    .map((i) => i.title)
                    .join(', ')}) à ${station.name} avec le radar, l'image satellite et le timing d'arrivée.`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-current/25 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold transition cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Vérifier avec l’IA</span>
            </button>
          )}
          {onOpenVigilance && (
            <button
              type="button"
              onClick={onOpenVigilance}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer ${st.btnPrimary}`}
            >
              <span>Voir le détail</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {combined.items.slice(0, 3).map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-current/15 bg-black/10 dark:bg-black/25 px-3 py-2 text-xs space-y-0.5"
          >
            <div className="flex items-center gap-1.5 font-bold">
              {renderIcon(item.icon)}
              <span className="truncate">{item.title}</span>
            </div>
            {item.detail && (
              <p className="text-[11px] opacity-85 line-clamp-2 leading-snug">{item.detail}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};
