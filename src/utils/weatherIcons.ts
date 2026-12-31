import { HourlyForecast, DailyForecast } from '../types/weather';

export interface WeatherCodeInfo {
  code: number;
  label: string;
  detailedLabel?: string;
  shortLabel: string;
  emoji: string;
  nightEmoji: string;
  iconName: string; // Lucide icon name
  skyCondition: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  description: string;
}

export const WEATHER_CODES_MAP: Record<number, WeatherCodeInfo> = {
  0: {
    code: 0,
    label: "Ciel parfaitement dégagé et ensoleillé",
    shortLabel: "Ciel Dégagé",
    emoji: "☀️",
    nightEmoji: "🌙",
    iconName: "Sun",
    skyCondition: "Plein Soleil",
    badgeBg: "bg-amber-500/10",
    badgeText: "text-amber-300",
    badgeBorder: "border-amber-500/30",
    description: "Ensoleillement maximal sans aucun obstacle nuageux."
  },
  1: {
    code: 1,
    label: "Ciel principalement clair avec quelques cirrus / voiles",
    shortLabel: "Peu nuageux",
    emoji: "🌤️",
    nightEmoji: "🌌",
    iconName: "SunDim",
    skyCondition: "Ensoleillé Voilé",
    badgeBg: "bg-amber-500/10",
    badgeText: "text-amber-200",
    badgeBorder: "border-amber-500/20",
    description: "Très beau temps lumineux, voiles d'altitude discrets."
  },
  2: {
    code: 2,
    label: "Ciel éclairci avec passages nuageux et belles éclaircies",
    shortLabel: "Éclaircies",
    emoji: "⛅",
    nightEmoji: "🌥️",
    iconName: "CloudSun",
    skyCondition: "Belles Éclaircies",
    badgeBg: "bg-sky-500/10",
    badgeText: "text-sky-300",
    badgeBorder: "border-sky-500/30",
    description: "Alternance agréable de soleil et de cumulus inoffensifs."
  },
  3: {
    code: 3,
    label: "Ciel très nuageux, plafond bas ou couvert dense",
    shortLabel: "Ciel Couvert",
    emoji: "☁️",
    nightEmoji: "☁️",
    iconName: "Cloud",
    skyCondition: "Ciel Bouché",
    badgeBg: "bg-slate-500/10",
    badgeText: "text-slate-300",
    badgeBorder: "border-slate-500/30",
    description: "Couverture nuageuse compacte, luminosité atténuée."
  },
  45: {
    code: 45,
    label: "Brouillard épais ou brume dense (visibilité < 1 km)",
    shortLabel: "Brouillard Épais",
    emoji: "🌫️",
    nightEmoji: "🌫️",
    iconName: "CloudFog",
    skyCondition: "Brouillard",
    badgeBg: "bg-slate-600/20",
    badgeText: "text-slate-200",
    badgeBorder: "border-slate-500/40",
    description: "Nappe de brouillard au sol avec visibilité fortement réduite."
  },
  48: {
    code: 48,
    label: "Brouillard givrant avec dépôts de gelée blanche au sol",
    shortLabel: "Brouillard Givrant",
    emoji: "❄️🌫️",
    nightEmoji: "❄️🌫️",
    iconName: "CloudFog",
    skyCondition: "Brouillard Givrant",
    badgeBg: "bg-indigo-600/20",
    badgeText: "text-indigo-200",
    badgeBorder: "border-indigo-500/40",
    description: "Brouillard par température négative créant des dépôts de givre."
  },
  51: {
    code: 51,
    label: "Bruine faible intermittente ou crachin léger",
    shortLabel: "Bruine Légère",
    emoji: "🌦️",
    nightEmoji: "🌧️",
    iconName: "CloudDrizzle",
    skyCondition: "Crachin Léger",
    badgeBg: "bg-cyan-500/10",
    badgeText: "text-cyan-300",
    badgeBorder: "border-cyan-500/30",
    description: "Micro-gouttelettes en suspension avec léger mouillage du sol."
  },
  53: {
    code: 53,
    label: "Bruine modérée continue",
    shortLabel: "Bruine Continue",
    emoji: "🌧️",
    nightEmoji: "🌧️",
    iconName: "CloudDrizzle",
    skyCondition: "Bruine Régulière",
    badgeBg: "bg-cyan-600/15",
    badgeText: "text-cyan-200",
    badgeBorder: "border-cyan-500/40",
    description: "Bruine persistante détrempant rapidement les surfaces extérieures."
  },
  55: {
    code: 55,
    label: "Bruine forte et dense",
    shortLabel: "Bruine Forte",
    emoji: "🌧️💦",
    nightEmoji: "🌧️💦",
    iconName: "CloudRain",
    skyCondition: "Bruine Dense",
    badgeBg: "bg-cyan-700/20",
    badgeText: "text-cyan-100",
    badgeBorder: "border-cyan-400/50",
    description: "Bruine très serrée réduisant la visibilité horizontale."
  },
  56: {
    code: 56,
    label: "Bruine verglaçante légère formant une pellicule de verglas",
    shortLabel: "Bruine Verglaçante",
    emoji: "🧊💧",
    nightEmoji: "🧊💧",
    iconName: "CloudSnow",
    skyCondition: "Verglas Léger",
    badgeBg: "bg-purple-600/20",
    badgeText: "text-purple-200",
    badgeBorder: "border-purple-500/40",
    description: "Gouttelettes surfusionnées gelant immédiatement au contact du sol."
  },
  57: {
    code: 57,
    label: "Bruine verglaçante dense et généralisée",
    shortLabel: "Forte Bruine Verglaçante",
    emoji: "🧊💦",
    nightEmoji: "🧊💦",
    iconName: "CloudSnow",
    skyCondition: "Verglas Généralisé",
    badgeBg: "bg-purple-700/30",
    badgeText: "text-purple-100",
    badgeBorder: "border-purple-400/60",
    description: "Conditions glissantes sévères sur chaussées et trottoirs."
  },
  61: {
    code: 61,
    label: "Pluie faible continue et régulière",
    shortLabel: "Pluie Faible",
    emoji: "🌧️",
    nightEmoji: "🌧️",
    iconName: "CloudRain",
    skyCondition: "Petite Pluie",
    badgeBg: "bg-blue-500/10",
    badgeText: "text-blue-300",
    badgeBorder: "border-blue-500/30",
    description: "Pluie continue de faible intensité (0.5 à 1.5 mm/h)."
  },
  63: {
    code: 63,
    label: "Pluie modérée soutenue",
    shortLabel: "Pluie Modérée",
    emoji: "🌧️🌧️",
    nightEmoji: "🌧️🌧️",
    iconName: "CloudRain",
    skyCondition: "Pluie Soutenue",
    badgeBg: "bg-blue-600/20",
    badgeText: "text-blue-200",
    badgeBorder: "border-blue-500/40",
    description: "Pluie active et régulière générant des flaques nettes (1.5 à 4 mm/h)."
  },
  65: {
    code: 65,
    label: "Forte pluie continue et battante",
    shortLabel: "Forte Pluie Battante",
    emoji: "🌧️🌊",
    nightEmoji: "🌧️🌊",
    iconName: "CloudRainWind",
    skyCondition: "Pluie Battante",
    badgeBg: "bg-blue-700/30",
    badgeText: "text-blue-100",
    badgeBorder: "border-blue-400/50",
    description: "Précipitations abondantes avec ruissellement marqué (> 4 mm/h)."
  },
  66: {
    code: 66,
    label: "Pluie verglaçante modérée (risque de verglas)",
    shortLabel: "Pluie Verglaçante",
    emoji: "🧊🌧️",
    nightEmoji: "🧊🌧️",
    iconName: "CloudSnow",
    skyCondition: "Pluie Verglaçante",
    badgeBg: "bg-purple-800/30",
    badgeText: "text-purple-200",
    badgeBorder: "border-purple-400/50",
    description: "Pluie tombant sur un sol gelé causant un verglas immédiat."
  },
  67: {
    code: 67,
    label: "Forte pluie verglaçante dangereuse",
    shortLabel: "Forte Pluie Verglaçante",
    emoji: "⚠️🧊",
    nightEmoji: "⚠️🧊",
    iconName: "CloudSnow",
    skyCondition: "Verglas Majeur",
    badgeBg: "bg-rose-900/40",
    badgeText: "text-rose-200",
    badgeBorder: "border-rose-500/50",
    description: "Épisode de verglas majeur avec lourdes charges sur arbres et câbles."
  },
  68: {
    code: 68,
    label: "Pluie et neige mêlées faibles à modérées",
    shortLabel: "Pluie-neige",
    emoji: "🌨️💧",
    nightEmoji: "🌨️💧",
    iconName: "CloudSnow",
    skyCondition: "Pluie et Neige Mêlées",
    badgeBg: "bg-violet-600/25",
    badgeText: "text-violet-200",
    badgeBorder: "border-violet-400/50",
    description: "Précipitations mixtes associant gouttes de pluie et flocons fondants."
  },
  69: {
    code: 69,
    label: "Forte pluie et neige mêlées soutenues",
    shortLabel: "Forte Pluie-neige",
    emoji: "🌨️🌧️",
    nightEmoji: "🌨️🌧️",
    iconName: "CloudSnow",
    skyCondition: "Pluie-neige Soutenue",
    badgeBg: "bg-violet-700/30",
    badgeText: "text-violet-100",
    badgeBorder: "border-violet-400/60",
    description: "Passages soutenus de pluie et neige mêlées pouvant tenir dès les premiers reliefs."
  },
  71: {
    code: 71,
    label: "Chute de neige faible intermittente ou continue",
    shortLabel: "Neige Faible",
    emoji: "🌨️",
    nightEmoji: "🌨️",
    iconName: "CloudSnow",
    skyCondition: "Petite Neige",
    badgeBg: "bg-indigo-500/10",
    badgeText: "text-indigo-200",
    badgeBorder: "border-indigo-500/30",
    description: "Flocons épars ou chute continue légère (< 1 cm/h)."
  },
  73: {
    code: 73,
    label: "Chute de neige modérée tenant rapidement au sol",
    shortLabel: "Neige Modérée",
    emoji: "🌨️❄️",
    nightEmoji: "🌨️❄️",
    iconName: "CloudSnow",
    skyCondition: "Neige Tenace",
    badgeBg: "bg-indigo-600/20",
    badgeText: "text-indigo-100",
    badgeBorder: "border-indigo-400/40",
    description: "Accumulation de neige régulière sur la végétation et les routes."
  },
  75: {
    code: 75,
    label: "Forte chute de neige abondante et continue",
    shortLabel: "Neige Forte & Abondante",
    emoji: "❄️❄️❄️",
    nightEmoji: "❄️❄️❄️",
    iconName: "CloudSnow",
    skyCondition: "Neige Abondante",
    badgeBg: "bg-indigo-700/30",
    badgeText: "text-white",
    badgeBorder: "border-indigo-300/50",
    description: "Blizzard ou fortes accumulations rapides (> 3 cm/h)."
  },
  77: {
    code: 77,
    label: "Grains de neige fins ou neige en grains",
    shortLabel: "Grains de Neige",
    emoji: "🌨️",
    nightEmoji: "🌨️",
    iconName: "CloudSnow",
    skyCondition: "Neige en Grains",
    badgeBg: "bg-indigo-500/15",
    badgeText: "text-indigo-200",
    badgeBorder: "border-indigo-500/30",
    description: "Petits granules de glace opaques tombant des stratus."
  },
  80: {
    code: 80,
    label: "Averses de pluie faibles et passagères",
    shortLabel: "Averses Faibles",
    emoji: "🌦️",
    nightEmoji: "🌧️",
    iconName: "CloudRain",
    skyCondition: "Giboulées Légères",
    badgeBg: "bg-sky-500/15",
    badgeText: "text-sky-300",
    badgeBorder: "border-sky-500/30",
    description: "Ondées de courte durée alternant avec des éclaircies."
  },
  81: {
    code: 81,
    label: "Averses de pluie modérées",
    shortLabel: "Averses Modérées",
    emoji: "🌧️🌦️",
    nightEmoji: "🌧️",
    iconName: "CloudRain",
    skyCondition: "Ondées Actives",
    badgeBg: "bg-blue-600/20",
    badgeText: "text-blue-300",
    badgeBorder: "border-blue-500/40",
    description: "Passages d'averses intenses mais de durée limitée."
  },
  82: {
    code: 82,
    label: "Averses de pluie violentes et torrentielles",
    shortLabel: "Averses Violentes",
    emoji: "⛈️🌧️",
    nightEmoji: "⛈️🌧️",
    iconName: "CloudRainWind",
    skyCondition: "Déluge Passager",
    badgeBg: "bg-blue-800/30",
    badgeText: "text-cyan-200",
    badgeBorder: "border-cyan-400/50",
    description: "Averses brutales à fort débit d'eau (> 15 mm/h instantané)."
  },
  85: {
    code: 85,
    label: "Averses de neige légères intermittentes",
    shortLabel: "Averses de Neige",
    emoji: "🌨️❄️",
    nightEmoji: "🌨️❄️",
    iconName: "CloudSnow",
    skyCondition: "Giboulées Neigeuses",
    badgeBg: "bg-indigo-500/20",
    badgeText: "text-indigo-200",
    badgeBorder: "border-indigo-400/30",
    description: "Giboulées de neige avec blanchiment temporaire."
  },
  86: {
    code: 86,
    label: "Averses de neige fortes avec bourrasques de vent",
    shortLabel: "Fortes Averses de Neige",
    emoji: "🌨️💨",
    nightEmoji: "🌨️💨",
    iconName: "CloudSnow",
    skyCondition: "Bourrasques de Neige",
    badgeBg: "bg-indigo-700/30",
    badgeText: "text-white",
    badgeBorder: "border-indigo-400/50",
    description: "Bourrasques soudaines avec visibilité quasi nulle."
  },
  95: {
    code: 95,
    label: "Orage modéré avec foudre, tonnerre et averses",
    shortLabel: "Orage Modéré",
    emoji: "⛈️⚡",
    nightEmoji: "⛈️⚡",
    iconName: "CloudLightning",
    skyCondition: "Activité Orageuse",
    badgeBg: "bg-amber-600/20",
    badgeText: "text-amber-300",
    badgeBorder: "border-amber-500/40",
    description: "Cellule orageuse active avec éclairs et coups de tonnerre."
  },
  96: {
    code: 96,
    label: "Orage fort avec petites chutes de grêle",
    shortLabel: "Orage avec Grêle",
    emoji: "⛈️🧊",
    nightEmoji: "⛈️🧊",
    iconName: "CloudLightning",
    skyCondition: "Orage de Grêle",
    badgeBg: "bg-orange-600/25",
    badgeText: "text-orange-200",
    badgeBorder: "border-orange-500/50",
    description: "Orage vigoureux accompagné de grêlons (diamètre 0.5 à 2 cm)."
  },
  99: {
    code: 99,
    label: "Orage violent destructeur avec grosses grêles et fortes rafales",
    shortLabel: "Orage Violent Destructeur",
    emoji: "⛈️⚡💥",
    nightEmoji: "⛈️⚡💥",
    iconName: "CloudLightning",
    skyCondition: "Orage Supercellulaire",
    badgeBg: "bg-rose-700/30",
    badgeText: "text-rose-200",
    badgeBorder: "border-rose-500/60",
    description: "Phénomène orageux extrême avec risque de rafales destructrices et gros grêlons."
  }
};

/**
 * Map of night-specific labels, descriptions, and icons for standard WMO codes
 */
const NIGHT_CODES_OVERRIDE: Record<number, Partial<WeatherCodeInfo>> = {
  0: {
    label: "Ciel nocturne parfaitement dégagé et nuit étoilée",
    shortLabel: "Nuit Claire",
    skyCondition: "Nuit Claire & Étoilée",
    iconName: "Moon",
    badgeBg: "bg-indigo-950/40",
    badgeText: "text-indigo-200",
    badgeBorder: "border-indigo-500/30",
    description: "Voûte céleste limpide sans aucun obstacle nuageux, excellente visibilité astronomique."
  },
  1: {
    label: "Nuit calme et ciel principalement clair avec fins voiles",
    shortLabel: "Nuit Peu Nuageuse",
    skyCondition: "Nuit Calme & Voilée",
    iconName: "Moon",
    badgeBg: "bg-indigo-950/40",
    badgeText: "text-indigo-200",
    badgeBorder: "border-indigo-500/20",
    description: "Nuit claire et paisible avec quelques discrets voiles nuageux d'altitude."
  },
  2: {
    label: "Nuit avec passages nuageux et belles éclaircies nocturnes",
    shortLabel: "Éclaircies Nocturnes",
    skyCondition: "Éclaircies Nocturnes",
    iconName: "CloudMoon",
    badgeBg: "bg-slate-800/60",
    badgeText: "text-sky-200",
    badgeBorder: "border-sky-500/30",
    description: "Alternance de passages nuageux et de belles trouées permettant d'observer la lune et les étoiles."
  },
  3: {
    label: "Nuit très nuageuse, plafond bas ou ciel couvert dense",
    shortLabel: "Nuit Couverte",
    skyCondition: "Nuit Bouchée",
    iconName: "Cloud",
    badgeBg: "bg-slate-900/80",
    badgeText: "text-slate-300",
    badgeBorder: "border-slate-700/60",
    description: "Couverture nuageuse compacte masquant le ciel nocturne et les étoiles."
  },
  45: {
    label: "Brouillard nocturne ou brume dense (visibilité < 1 km)",
    shortLabel: "Brouillard Nocturne",
    skyCondition: "Brouillard Nocturne",
    iconName: "CloudFog",
    description: "Nappe de brouillard au sol avec visibilité fortement réduite durant la nuit."
  },
  48: {
    label: "Brouillard givrant nocturne avec dépôts de gelée blanche",
    shortLabel: "Brouillard Givrant",
    skyCondition: "Brouillard Givrant",
    iconName: "CloudFog",
    description: "Brouillard par température négative créant des dépôts de givre au cours de la nuit."
  },
  80: {
    label: "Averses nocturnes faibles et intermittentes",
    shortLabel: "Averses Nocturnes",
    skyCondition: "Averses Nocturnes",
    iconName: "CloudRain",
    description: "Averses passagères se déclenchant en cours de nuit."
  },
  81: {
    label: "Averses nocturnes modérées",
    shortLabel: "Averses Nocturnes",
    skyCondition: "Averses Nocturnes",
    iconName: "CloudRain",
    description: "Passages pluvieux réguliers au cours de la nuit."
  },
  82: {
    label: "Fortes averses nocturnes violentes",
    shortLabel: "Fortes Averses Nocturnes",
    skyCondition: "Averses Nocturnes",
    iconName: "CloudRain",
    description: "Lignes d'averses intenses et soutenues en cours de nuit."
  }
};

/**
 * Return rich weather information for any WMO code, taking day/night into account
 */
export function getRichWeatherInfo(
  code: number, 
  isDay: boolean = true,
  rainMm: number = 0,
  windGust: number = 0
): WeatherCodeInfo {
  const base = WEATHER_CODES_MAP[code] || {
    code,
    label: "Temps variable de saison",
    shortLabel: "Variable",
    emoji: isDay ? "⛅" : "🌥️",
    nightEmoji: "🌥️",
    iconName: isDay ? "CloudSun" : "CloudMoon",
    skyCondition: isDay ? "Variable" : "Nuit Variable",
    badgeBg: "bg-slate-800/80",
    badgeText: "text-slate-300",
    badgeBorder: "border-slate-700",
    description: "Conditions atmosphériques habituelles de saison."
  };

  const activeEmoji = isDay ? base.emoji : base.nightEmoji;

  if (!isDay) {
    const nightOverride = NIGHT_CODES_OVERRIDE[code];
    let label = nightOverride?.label || base.label;
    let shortLabel = nightOverride?.shortLabel || base.shortLabel;
    let skyCondition = nightOverride?.skyCondition || base.skyCondition;
    let iconName = nightOverride?.iconName || (base.iconName === 'Sun' || base.iconName === 'SunDim' ? 'Moon' : base.iconName === 'CloudSun' ? 'CloudMoon' : base.iconName);
    let description = nightOverride?.description || base.description;
    let badgeBg = nightOverride?.badgeBg || base.badgeBg;
    let badgeText = nightOverride?.badgeText || base.badgeText;
    let badgeBorder = nightOverride?.badgeBorder || base.badgeBorder;

    // Strict safety sanitizer against any remaining daylight words appearing at night
    label = label
      .replace(/parfaitement dégagé et ensoleillé/gi, 'parfaitement dégagé et nuit étoilée')
      .replace(/ensoleillé/gi, 'clair et étoilé')
      .replace(/Ensoleillé/gi, 'Clair et Étoilé')
      .replace(/Plein Soleil/gi, 'Nuit Claire')
      .replace(/soleil/gi, 'ciel nocturne');

    description = description
      .replace(/Ensoleillement maximal/gi, 'Voûte céleste parfaitement dégagée')
      .replace(/ensoleillement/gi, 'visibilité céleste')
      .replace(/soleil/gi, 'lune et étoiles');

    skyCondition = skyCondition
      .replace(/Plein Soleil/gi, 'Nuit Claire & Étoilée')
      .replace(/Ensoleillé Voilé/gi, 'Nuit Calme & Voilée')
      .replace(/Belles Éclaircies/gi, 'Éclaircies Nocturnes');

    return {
      ...base,
      label,
      detailedLabel: label,
      shortLabel,
      emoji: activeEmoji,
      iconName,
      skyCondition,
      description,
      badgeBg,
      badgeText,
      badgeBorder
    };
  }

  return {
    ...base,
    detailedLabel: base.label,
    emoji: activeEmoji
  };
}

/**
 * Rain Probability and Expected Quantity Educational Clarifier
 * Explains clearly what a given probability (%) and a given volume (mm) mean together.
 */
export interface RainRiskExplanation {
  probabilityPercent: number;
  expectedVolumeMm: number;
  probabilityLevel: 'TEMPS_SEC' | 'RISQUE_FAIBLE' | 'RISQUE_MODERE' | 'PLUIE_PROBABLE' | 'PLUIE_CERTAINE';
  probabilityLabel: string;
  quantityLabel: string;
  combinedExplanation: string;
  shortSummaryBadge: string;
  riskShortBadge: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  gaugeVisual: string;
  waterVolumeLitresM2: number;
  dailyAdvice: string;
}

export function getRainRiskExplanation(
  probabilityPercent: number,
  expectedVolumeMm: number,
  durationHours: number = 0
): RainRiskExplanation {
  const prob = Math.max(0, Math.min(100, Math.round(probabilityPercent)));
  const mm = Math.max(0, Number(expectedVolumeMm.toFixed(1)));

  let probabilityLevel: RainRiskExplanation['probabilityLevel'] = 'TEMPS_SEC';
  let probabilityLabel = "Temps Sec Quasi-Garanti";
  let badgeBg = "bg-emerald-950/40";
  let badgeText = "text-emerald-300";
  let badgeBorder = "border-emerald-500/30";
  let gaugeVisual = "◯◯◯◯◯";

  if (prob <= 10 && mm < 0.1) {
    probabilityLevel = 'TEMPS_SEC';
    probabilityLabel = "Temps Sec Garanti (≤10%)";
    badgeBg = "bg-emerald-950/40";
    badgeText = "text-emerald-300";
    badgeBorder = "border-emerald-500/30";
    gaugeVisual = "◯◯◯◯◯ (0%)";
  } else if (prob <= 30) {
    probabilityLevel = 'RISQUE_FAIBLE';
    probabilityLabel = `Risque Faible (${prob}%)`;
    badgeBg = "bg-sky-950/40";
    badgeText = "text-sky-300";
    badgeBorder = "border-sky-500/30";
    gaugeVisual = "⬤◯◯◯◯ (20-30%)";
  } else if (prob <= 60) {
    probabilityLevel = 'RISQUE_MODERE';
    probabilityLabel = `Risque Modéré / Averses (${prob}%)`;
    badgeBg = "bg-blue-950/50";
    badgeText = "text-blue-300";
    badgeBorder = "border-blue-500/40";
    gaugeVisual = "⬤⬤⬤◯◯ (40-60%)";
  } else if (prob <= 80) {
    probabilityLevel = 'PLUIE_PROBABLE';
    probabilityLabel = `Pluie Très Probable (${prob}%)`;
    badgeBg = "bg-cyan-950/60";
    badgeText = "text-cyan-200";
    badgeBorder = "border-cyan-400/50";
    gaugeVisual = "⬤⬤⬤⬤◯ (70-80%)";
  } else {
    probabilityLevel = 'PLUIE_CERTAINE';
    probabilityLabel = `Pluie Confirmée / Certaine (${prob}%)`;
    badgeBg = "bg-indigo-950/70";
    badgeText = "text-indigo-200";
    badgeBorder = "border-indigo-400/60";
    gaugeVisual = "⬤⬤⬤⬤⬤ (90-100%)";
  }

  // Quantity classification
  let quantityLabel = "0 mm (Aucun cumul)";
  if (mm > 0 && mm < 0.5) quantityLabel = `${mm} mm (Trace / Bruine fine <0.5 L/m²)`;
  else if (mm >= 0.5 && mm < 2) quantityLabel = `${mm} mm (Pluie faible 0.5-2 L/m²)`;
  else if (mm >= 2 && mm < 8) quantityLabel = `${mm} mm (Pluie modérée 2-8 L/m²)`;
  else if (mm >= 8 && mm < 20) quantityLabel = `${mm} mm (Forte pluie 8-20 L/m²)`;
  else if (mm >= 20) quantityLabel = `${mm} mm (Pluie torrentielle >20 L/m²)`;

  // Detailed combined explanation to dispel user confusion between % and mm
  let combinedExplanation = "";
  let shortSummaryBadge = "";
  let dailyAdvice = "";

  if (mm <= 0.02 && prob <= 12) {
    combinedExplanation = `Probabilité de pluie négligeable (${prob}%). Aucun passage pluvieux significatif prévu.`;
    shortSummaryBadge = prob > 0 ? `${prob}% • Sec` : `0% • Temps sec`;
    dailyAdvice = "Conditions favorables pour les activités extérieures sans parapluie.";
  } else if (prob >= 60 && mm < 0.8) {
    combinedExplanation = `Probabilité élevée (${prob}%) d'un passage humide sous forme de bruine, crachin ou pluie fine (cumul faible de ${mm} mm = ${mm} L/m²).`;
    shortSummaryBadge = `${prob}% • Bruine / pluie fine (${mm} mm)`;
    dailyAdvice = "Sol humide et fines gouttes attendues. Vêtement déperlant ou capuche conseillée.";
  } else if (prob >= 20 && mm < 0.8) {
    combinedExplanation = `Risque réel de bruine, crachin ou fines gouttes (${prob}% de probabilité, cumul estimé ${mm > 0 ? `${mm} mm` : 'traces < 0.1 mm'}).`;
    shortSummaryBadge = `${prob}% • Risque de bruine${mm > 0 ? ` (${mm} mm)` : ''}`;
    dailyAdvice = "Nuages bas ou averses brèves possibles : prévoyez une veste légère déperlante.";
  } else if (prob >= 70 && mm >= 0.8) {
    combinedExplanation = `Pluie quasi-certaine (${prob}%) avec un cumul franc estimé à ${mm} mm (${mm} Litres par m²${durationHours > 0 ? ` sur ${durationHours}h` : ''}).`;
    shortSummaryBadge = `${prob}% • Pluie confirmée (${mm} mm)`;
    dailyAdvice = "Parapluie ou imperméable indispensable. Chaussées détrempées.";
  } else if (prob <= 40 && mm >= 3.0) {
    combinedExplanation = `Risque d'averse localisé (${prob}% de probabilité sur la zone), mais si une cellule pluvieuse traverse votre commune, elle apportera une averse soutenue de ${mm} mm.`;
    shortSummaryBadge = `${prob}% risque • Averse isolée (${mm} mm)`;
    dailyAdvice = "Averses éparses : gardez un parapluie à portée au cas où votre quartier serait touché.";
  } else if (prob <= 40 && mm < 3.0) {
    combinedExplanation = `Risque d'ondée ou de pluie faible (${prob}%, cumul estimé ${mm} mm).`;
    shortSummaryBadge = `${prob}% risque • Ondée (${mm} mm)`;
    dailyAdvice = "Gouttes ou averse passagère possibles. Gardez un coupe-vent déperlant.";
  } else {
    combinedExplanation = `Risque de pluie modéré (${prob}%) avec un cumul attendu de ${mm} mm (${mm} L/m²).`;
    shortSummaryBadge = `${prob}% • ${mm} mm`;
    dailyAdvice = "Instabilité présente : prévoir un vêtement de pluie d'appoint.";
  }

  return {
    probabilityPercent: prob,
    expectedVolumeMm: mm,
    probabilityLevel,
    probabilityLabel,
    quantityLabel,
    combinedExplanation,
    shortSummaryBadge,
    riskShortBadge: shortSummaryBadge,
    badgeBg,
    badgeText,
    badgeBorder,
    gaugeVisual,
    waterVolumeLitresM2: mm,
    dailyAdvice
  };
}

/**
 * Detailed Cloud Cover Strata & Sky Condition Diagnostic (WMO / Météo-France standards)
 */
export interface CloudCoverDetail {
  totalPercent: number;
  label: string;
  shortLabel: string;
  octas: number;
  octasLabel: string; // e.g. "2/8 octas"
  emoji: string;
  layers: {
    lowPercent: number;
    midPercent: number;
    highPercent: number;
    strataSummary: string;
    dominantStrata: 'BAS' | 'MOYEN' | 'HAUT' | 'MIXTE' | 'AUCUN';
  };
  lightingQuality: string;
  colorClass: string;
}

/**
 * Calculates exact octas (0/8 to 8/8) based on international WMO synoptic standard
 */
export function getOctasFromPercent(pct: number): number {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  if (p <= 6) return 0;
  if (p <= 18) return 1;
  if (p <= 31) return 2;
  if (p <= 43) return 3;
  if (p <= 56) return 4;
  if (p <= 68) return 5;
  if (p <= 81) return 6;
  if (p <= 94) return 7;
  return 8;
}

export function getDetailedCloudCover(
  totalPercent: number,
  low: number = 0,
  mid: number = 0,
  high: number = 0,
  isDay: boolean = true
): CloudCoverDetail {
  const total = Math.max(0, Math.min(100, Math.round(totalPercent)));
  const l = Math.max(0, Math.min(100, Math.round(low)));
  const m = Math.max(0, Math.min(100, Math.round(mid)));
  const h = Math.max(0, Math.min(100, Math.round(high)));
  
  const octas = getOctasFromPercent(total);
  const octasLabel = `${octas}/8 octas`;

  let label = "Ciel Dégagé & Limpide";
  let shortLabel = "Dégagé";
  let emoji = isDay ? "☀️" : "🌙";
  let lightingQuality = "Ensoleillement franc sans obstacle";
  let colorClass = "text-amber-300";
  let dominantStrata: CloudCoverDetail['layers']['dominantStrata'] = 'AUCUN';

  // Determine dominant strata if any
  if (total <= 6) {
    dominantStrata = 'AUCUN';
  } else if (l >= m && l >= h && l >= 20) {
    dominantStrata = 'BAS';
  } else if (m >= l && m >= h && m >= 20) {
    dominantStrata = 'MOYEN';
  } else if (h >= l && h >= m && h >= 20) {
    dominantStrata = 'HAUT';
  } else {
    dominantStrata = 'MIXTE';
  }

  // WMO Synoptic classification
  if (octas === 0) {
    label = isDay ? "Ciel Serein & Parfaitement Dégagé (0-6%)" : "Nuit Claire & Étoilée (0-6%)";
    shortLabel = isDay ? "Plein Soleil" : "Nuit Claire";
    emoji = isDay ? "☀️" : "🌙";
    lightingQuality = isDay ? "Luminosité maximale, azur pur sans nébulosité" : "Visibilité astronomique parfaite";
    colorClass = "text-amber-400";
  } else if (octas <= 2) {
    // 1-2 octas: Peu nuageux
    if (dominantStrata === 'HAUT' && h >= 25) {
      label = "Peu Nuageux • Cirrus fins d'altitude (7-30%)";
      shortLabel = "Cirrus Fins";
      emoji = isDay ? "🌤️" : "🌌";
      lightingQuality = "Ensoleillement continu avec quelques mèches de cirrus";
    } else {
      label = "Peu Nuageux • Belles Éclaircies (7-30%)";
      shortLabel = "Belles Éclaircies";
      emoji = isDay ? "🌤️" : "🌌";
      lightingQuality = "Très large ensoleillement entrecoupé de discrets cumulus";
    }
    colorClass = "text-amber-200";
  } else if (octas <= 4) {
    // 3-4 octas: Éclaircies / Partiellement nuageux
    if (dominantStrata === 'HAUT' && h >= 50 && l <= 15) {
      label = "Voile de Cirrus • Soleil Tamisé (30-55%)";
      shortLabel = "Voile Tamisé";
      emoji = isDay ? "🌤️" : "🌥️";
      lightingQuality = "Lumière solaire filtrée par un voile de haute altitude";
    } else {
      label = "Partiellement Nuageux • Éclaircies Larges (30-55%)";
      shortLabel = "Éclaircies";
      emoji = isDay ? "⛅" : "🌥️";
      lightingQuality = "Alternance équilibrée de passages nuageux et de soleil";
    }
    colorClass = "text-sky-300";
  } else if (octas <= 6) {
    // 5-6 octas: Très nuageux
    if (dominantStrata === 'HAUT' && h >= 70 && l <= 20) {
      label = "Ciel Fortement Voilé (Cirrostratus) (55-80%)";
      shortLabel = "Fortement Voilé";
      emoji = isDay ? "⛅" : "🌥️";
      lightingQuality = "Halo solaire diffus, ciel laiteux sans pluie";
    } else if (dominantStrata === 'BAS' && l >= 60) {
      label = "Très Nuageux • Stratocumulus denses (55-80%)";
      shortLabel = "Très Nuageux (Bas)";
      emoji = "☁️";
      lightingQuality = "Ombres absentes, ciel gris et compact";
    } else {
      label = "Très Nuageux • Rares Éclaircies (55-80%)";
      shortLabel = "Très Nuageux";
      emoji = "☁️";
      lightingQuality = "Lumière diffuse, ciel dominé par les nuages";
    }
    colorClass = "text-slate-300";
  } else if (octas === 7) {
    // 7 octas: Presque couvert
    label = "Ciel Presque Couvert • Rares Trouées (80-95%)";
    shortLabel = "Presque Couvert";
    emoji = "☁️";
    lightingQuality = "Plafond gris sombre, luminosité très atténuée";
    colorClass = "text-slate-400";
  } else {
    // 8 octas: Ciel couvert
    label = "Ciel Totalement Couvert & Bouché (95-100%)";
    shortLabel = "Ciel Couvert";
    emoji = "☁️";
    lightingQuality = "Plafond bas et uniforme, absence totale d'ensoleillement direct";
    colorClass = "text-slate-400";
  }

  const strataSummary = `Bas: ${l}% • Moyens: ${m}% • Hauts (voile): ${h}%`;

  return {
    totalPercent: total,
    label,
    shortLabel,
    octas,
    octasLabel,
    emoji,
    layers: {
      lowPercent: l,
      midPercent: m,
      highPercent: h,
      strataSummary,
      dominantStrata
    },
    lightingQuality,
    colorClass
  };
}

/**
 * Hourly Micro-Trend Computation (Evolution from Hour H-1 to H, and H to H+1)
 */
export interface HourlyTrendDiagnostic {
  temperatureDelta: number; // e.g. +0.8 or -0.5
  pressureDeltaHpa: number; // e.g. +0.4 or -1.1
  cloudDeltaPercent: number; // e.g. -20 or +30
  trendTag: string; // e.g. "↗ +1.2°C • Éclaircies"
  trendFullText: string;
  trendEmoji: string;
  trendColorClass: string;
}

export function computeHourlyTrend(
  current: HourlyForecast,
  prev?: HourlyForecast,
  next?: HourlyForecast
): HourlyTrendDiagnostic {
  const prevTemp = prev ? prev.temperature : current.temperature;
  const tempDelta = Number((current.temperature - prevTemp).toFixed(1));

  const prevPress = prev?.pressureHpa ?? current.pressureHpa ?? 1015;
  const currPress = current.pressureHpa ?? 1015;
  const pressureDeltaHpa = Number((currPress - prevPress).toFixed(1));

  const prevCloud = prev?.cloudCover ?? current.cloudCover ?? 40;
  const currCloud = current.cloudCover ?? 40;
  const cloudDelta = Math.round(currCloud - prevCloud);

  const isRainingNow = (current.precipitationMm || current.rainMm || 0) > 0.1;
  const wasRaining = prev ? ((prev.precipitationMm || prev.rainMm || 0) > 0.1) : false;

  let trendTag = "→ Temp. Stable";
  let trendFullText = "Conditions météorologiques stables";
  let trendEmoji = "➡️";
  let trendColorClass = "text-slate-300";

  if (isRainingNow && !wasRaining) {
    trendTag = "🌧️ Début Pluie";
    trendFullText = `Arrivée d'un passage pluvieux (${current.rainMm} mm) avec baisse thermique (${tempDelta}°C)`;
    trendEmoji = "🌧️";
    trendColorClass = "text-cyan-300";
  } else if (!isRainingNow && wasRaining) {
    trendTag = "🌤️ Retour au Sec";
    trendFullText = "Fin des précipitations et retour d'éclaircies";
    trendEmoji = "🌤️";
    trendColorClass = "text-emerald-300";
  } else if (tempDelta >= 0.8) {
    trendTag = `↗ +${tempDelta}°C • Hausse`;
    trendFullText = `Réchauffement en cours (+${tempDelta}°C/h)${cloudDelta < -15 ? ' favorisé par les éclaircies' : ''}`;
    trendEmoji = "↗️";
    trendColorClass = "text-amber-300";
  } else if (tempDelta <= -0.8) {
    trendTag = `↘ ${tempDelta}°C • Baisse`;
    trendFullText = `Refroidissement thermique (${tempDelta}°C/h)${cloudDelta > 20 ? " dû à l'ennuagement" : ''}`;
    trendEmoji = "↘️";
    trendColorClass = "text-blue-300";
  } else if (cloudDelta <= -25) {
    trendTag = "☀️ Éclaircies en hausse";
    trendFullText = "Dissipation des nuages et amélioration lumineuse";
    trendEmoji = "☀️";
    trendColorClass = "text-amber-200";
  } else if (cloudDelta >= 25) {
    trendTag = "☁️ Ennuagement";
    trendFullText = "Ciel se couvrant progressivement";
    trendEmoji = "☁️";
    trendColorClass = "text-slate-400";
  } else if (pressureDeltaHpa >= 0.8) {
    trendTag = `↗ Pression (+${pressureDeltaHpa} hPa)`;
    trendFullText = "Hausse barométrique stabilisant la masse d'air";
    trendEmoji = "↗️";
    trendColorClass = "text-teal-300";
  } else if (pressureDeltaHpa <= -0.8) {
    trendTag = `↘ Pression (${pressureDeltaHpa} hPa)`;
    trendFullText = "Baisse barométrique à l'approche d'une perturbation";
    trendEmoji = "↘️";
    trendColorClass = "text-orange-300";
  }

  return {
    temperatureDelta: tempDelta,
    pressureDeltaHpa,
    cloudDeltaPercent: cloudDelta,
    trendTag,
    trendFullText,
    trendEmoji,
    trendColorClass
  };
}

/**
 * Honest Day Weather Diagnostic
 * Ensures daily forecast icons don't falsely display gloomy, depressing rain clouds (🌧️)
 * when a day only has an isolated, brief 1-hour shower (cumul < 2.5 mm, duration <= 2h).
 * Honestly specifies the exact rain amount in the telemetry badge ("0.8 mm (ondée brève 1h)")
 * while displaying sunny intervals (⛅ / 🌤️) reflecting the dominant daytime weather.
 */
export interface HonestDayWeatherResult {
  weatherCode: number;
  label: string;
  shortLabel: string;
  emoji: string;
  iconName: string;
  isBriefShower: boolean;
  honestRainNotice?: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

export function getHonestDayWeather(day: DailyForecast): HonestDayWeatherResult {
  const rawCode = day.weatherCode;
  const rainMm = Number((day.precipitationSumMm ?? day.rainMm ?? 0).toFixed(1));
  const prob = day.precipitationProbability ?? 0;
  const hours = day.precipitationHours ?? 0;
  const sun = day.sunshineHours ?? 0;
  const cloud = day.cloudCoverMean ?? 50;

  // Rain WMO codes: 51..57 (bruine), 61..67 (pluie continue), 80..82 (averses)
  const isRainCode = (rawCode >= 51 && rawCode <= 67) || (rawCode >= 80 && rawCode <= 82);

  // Criteria for an isolated/brief shower (ondée passagère) vs true rainy day:
  // 1) Explicit duration <= 2h with reasonable cumul (<= 3.5 mm)
  // 2) Or tiny cumul <= 2.0 mm with moderate probability
  // 3) Or decent sunshine (sun >= 3.5h) or low cloud cover (< 72%) with cumul <= 2.5 mm
  const isBriefShower = isRainCode && (
    (hours > 0 && hours <= 2 && rainMm <= 3.5) ||
    (hours === 0 && rainMm > 0 && rainMm <= 2.0 && prob < 75) ||
    (rainMm <= 2.5 && (sun >= 3.5 || cloud < 72))
  );

  if (isBriefShower) {
    const durationLabel = hours > 0 
      ? `ondée brève ~${hours}h` 
      : (rainMm < 1 ? 'ondée brève <1h' : 'ondée passagère');

    return {
      weatherCode: 2, // WMO Code 2: Éclaircies & passages nuageux (non déprimant !)
      label: `Belles éclaircies avec brève ondée passagère (${rainMm} mm, ${durationLabel})`,
      shortLabel: "Éclaircies (brève ondée)",
      emoji: "⛅",
      iconName: "CloudSun",
      isBriefShower: true,
      honestRainNotice: `${rainMm} mm (${durationLabel})`,
      badgeBg: "bg-sky-500/10",
      badgeText: "text-sky-300",
      badgeBorder: "border-sky-500/30"
    };
  }

  // Standard rich info for all other situations (clear, cloud, sustained rain, thunderstorm, snow)
  const rich = getRichWeatherInfo(rawCode, true, rainMm);
  return {
    weatherCode: rich.code,
    label: rich.label,
    shortLabel: rich.shortLabel,
    emoji: rich.emoji,
    iconName: rich.iconName,
    isBriefShower: false,
    honestRainNotice: rainMm > 0 ? `${rainMm} mm` : undefined,
    badgeBg: rich.badgeBg,
    badgeText: rich.badgeText,
    badgeBorder: rich.badgeBorder
  };
}
