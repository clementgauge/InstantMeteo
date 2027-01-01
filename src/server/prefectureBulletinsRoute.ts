import { Express } from 'express';

export interface OfficialMeteoFranceText {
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

export interface OfficialCommuniqueItem {
  title: string;
  source: string;
  publishedAt: string;
  link: string;
  snippet: string;
  isGouvFr: boolean;
}

export interface PrefectureBulletinsPayload {
  deptCode: string;
  city: string;
  fetchedAtIso: string;
  fetchedAtLabel: string;
  officialMeteoFranceMessages: OfficialMeteoFranceText[];
  prefectureCommuniques: OfficialCommuniqueItem[];
  sourceNote: string;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { ts: number; payload: PrefectureBulletinsPayload }>();
let meteoAlarmRawCache: { ts: number; warnings: any[] } | null = null;

function normText(v: string): string {
  return String(v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-’']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DEPT_NAMES: Record<string, string> = {
  '01': 'Ain', '02': 'Aisne', '03': 'Allier', '04': 'Alpes-de-Haute-Provence', '05': 'Hautes-Alpes',
  '06': 'Alpes-Maritimes', '07': 'Ardèche', '08': 'Ardennes', '09': 'Ariège', '10': 'Aube',
  '11': 'Aude', '12': 'Aveyron', '13': 'Bouches-du-Rhône', '14': 'Calvados', '15': 'Cantal',
  '16': 'Charente', '17': 'Charente-Maritime', '18': 'Cher', '19': 'Corrèze', '2A': 'Corse-du-Sud',
  '2B': 'Haute-Corse', '21': 'Côte-d’Or', '22': 'Côtes-d’Armor', '23': 'Creuse', '24': 'Dordogne',
  '25': 'Doubs', '26': 'Drôme', '27': 'Eure', '28': 'Eure-et-Loir', '29': 'Finistère',
  '30': 'Gard', '31': 'Haute-Garonne', '32': 'Gers', '33': 'Gironde', '34': 'Hérault',
  '35': 'Ille-et-Vilaine', '36': 'Indre', '37': 'Indre-et-Loire', '38': 'Isère', '39': 'Jura',
  '40': 'Landes', '41': 'Loir-et-Cher', '42': 'Loire', '43': 'Haute-Loire', '44': 'Loire-Atlantique',
  '45': 'Loiret', '46': 'Lot', '47': 'Lot-et-Garonne', '48': 'Lozère', '49': 'Maine-et-Loire',
  '50': 'Manche', '51': 'Marne', '52': 'Haute-Marne', '53': 'Mayenne', '54': 'Meurthe-et-Moselle',
  '55': 'Meuse', '56': 'Morbihan', '57': 'Moselle', '58': 'Nièvre', '59': 'Nord',
  '60': 'Oise', '61': 'Orne', '62': 'Pas-de-Calais', '63': 'Puy-de-Dôme', '64': 'Pyrénées-Atlantiques',
  '65': 'Hautes-Pyrénées', '66': 'Pyrénées-Orientales', '67': 'Bas-Rhin', '68': 'Haut-Rhin', '69': 'Rhône',
  '70': 'Haute-Saône', '71': 'Saône-et-Loire', '72': 'Sarthe', '73': 'Savoie', '74': 'Haute-Savoie',
  '75': 'Paris', '76': 'Seine-Maritime', '77': 'Seine-et-Marne', '78': 'Yvelines', '79': 'Deux-Sèvres',
  '80': 'Somme', '81': 'Tarn', '82': 'Tarn-et-Garonne', '83': 'Var', '84': 'Vaucluse',
  '85': 'Vendée', '86': 'Vienne', '87': 'Haute-Vienne', '88': 'Vosges', '89': 'Yonne',
  '90': 'Territoire de Belfort', '91': 'Essonne', '92': 'Hauts-de-Seine', '93': 'Seine-Saint-Denis',
  '94': 'Val-de-Marne', '95': 'Val-d’Oise',
  '971': 'Guadeloupe', '972': 'Martinique', '973': 'Guyane', '974': 'La Réunion', '976': 'Mayotte',
};

function decodeHtmlEntities(str: string): string {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchMeteoAlarmDetailsForDept(deptCode: string): Promise<OfficialMeteoFranceText[]> {
  const deptName = DEPT_NAMES[deptCode];
  if (!deptName) return [];
  const normDept = normText(deptName);

  try {
    if (!meteoAlarmRawCache || Date.now() - meteoAlarmRawCache.ts > 5 * 60 * 1000) {
      const res = await fetch('https://feeds.meteoalarm.org/api/v1/warnings/feeds-france', {
        headers: { Accept: 'application/json', 'User-Agent': 'InstantMeteo/2.6 (contact@instantmeteo.fr)' },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const json = (await res.json()) as { warnings?: any[] };
        meteoAlarmRawCache = { ts: Date.now(), warnings: Array.isArray(json?.warnings) ? json.warnings : [] };
      }
    }
  } catch {
    return [];
  }

  const warnings = meteoAlarmRawCache?.warnings || [];
  const now = Date.now();
  const out: OfficialMeteoFranceText[] = [];
  const seen = new Set<string>();

  for (const item of warnings) {
    const infos = Array.isArray(item?.alert?.info) ? item.alert.info : [];
    const info = infos.find((i: any) => String(i?.language || '').toLowerCase().startsWith('fr')) || infos[0];
    if (!info) continue;

    const expiresMs = info.expires ? Date.parse(String(info.expires)) : NaN;
    if (Number.isFinite(expiresMs) && expiresMs <= now) continue;

    const areas = Array.isArray(info.area) ? info.area : [];
    const matchesDept = areas.some((a: any) => {
      const areaNorm = normText(String(a?.areaDesc || ''));
      return areaNorm === normDept || areaNorm.includes(normDept) || normDept.includes(areaNorm);
    });
    if (!matchesDept) continue;

    const params = Array.isArray(info.parameter) ? info.parameter : [];
    const awLevel = String(params.find((p: any) => p?.valueName === 'awareness_level')?.value || '');
    const sevRaw = String(info.severity || '').trim();
    let level: 'JAUNE' | 'ORANGE' | 'ROUGE' | null = null;
    if (/Extreme|^4;/i.test(`${sevRaw} ${awLevel}`)) level = 'ROUGE';
    else if (/Severe|^3;/i.test(`${sevRaw} ${awLevel}`)) level = 'ORANGE';
    else if (/Moderate|^2;/i.test(`${sevRaw} ${awLevel}`)) level = 'JAUNE';
    if (!level) continue;

    const event = String(info.event || 'Vigilance Météo-France').trim();
    const dedup = `${event}|${level}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);

    out.push({
      event,
      severity: sevRaw,
      level,
      headline: String(info.headline || event).trim(),
      description: String(info.description || '').trim(),
      instruction: String(info.instruction || '').trim(),
      onset: info.onset ? String(info.onset) : undefined,
      expires: info.expires ? String(info.expires) : undefined,
      sourceUrl: 'https://vigilance.meteofrance.fr/fr',
    });
  }
  return out;
}

async function fetchPrefecturePressItems(deptName: string, city: string, phenomenon: string): Promise<OfficialCommuniqueItem[]> {
  if (!deptName && !city) return [];
  const topic = phenomenon && phenomenon !== 'ALL' ? phenomenon.replace(/_/g, ' ').toLowerCase() : 'météo OR vigilance OR orage OR inondation OR crue OR tempête OR neige OR verglas OR canicule';
  const query = `("préfecture" OR "préfet") ("${deptName || city}") (${topic})`;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=fr&gl=FR&ceid=FR:fr`;

  const WEATHER_RE = /m[ée]t[ée]o|vigilance|orage|pluie|inond|crue|vigicrues|vent|rafale|temp[êe]te|neige|verglas|grand froid|gel[ée]|canicule|chaleur|s[ée]cheresse|incendie|feux? de for[êe]t|avalanche|submersion|vagues?|brouillard|gr[êe]le|tornade|intemp[ée]rie/i;
  const EXCLUDE_RE = /manifestation|violence|policier|meurtre|braquage|fusillade|attentat|gr[èe]ve|proc[èe]s/i;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'InstantMeteo/2.6' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = xml.split('<item>').slice(1, 14);
    const results: OfficialCommuniqueItem[] = [];
    const maxAgeMs = 14 * 24 * 60 * 60 * 1000;
    const now = Date.now();

    for (const raw of items) {
      const titleMatch = raw.match(/<title>([\s\S]*?)<\/title>/);
      const linkMatch = raw.match(/<link>([\s\S]*?)<\/link>/);
      const pubMatch = raw.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const descMatch = raw.match(/<description>([\s\S]*?)<\/description>/);
      const srcMatch = raw.match(/<source[^>]*>([\s\S]*?)<\/source>/);

      const title = decodeHtmlEntities(titleMatch?.[1] || '').replace(/\s+-\s+[^-]+$/, '').trim();
      const snippet = decodeHtmlEntities(descMatch?.[1] || '').slice(0, 220);
      const link = decodeHtmlEntities(linkMatch?.[1] || '');
      const source = decodeHtmlEntities(srcMatch?.[1] || '');
      const pubStr = pubMatch?.[1]?.trim() || '';
      const pubMs = pubStr ? Date.parse(pubStr) : NaN;
      if (Number.isFinite(pubMs) && now - pubMs > maxAgeMs) continue;
      if (!title || !link || !/^https?:\/\//i.test(link)) continue;
      const combined = `${title} ${snippet}`;
      if (!WEATHER_RE.test(combined) || EXCLUDE_RE.test(combined)) continue;

      const isGouvFr = /\.gouv\.fr/i.test(link) || /préfecture|gouv\.fr|météo-france|vigicrues|prefecture/i.test(source);
      const publishedAt = Number.isFinite(pubMs)
        ? new Date(pubMs).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
        : '';

      results.push({
        title,
        source: source || (isGouvFr ? 'Source institutionnelle' : 'Presse locale'),
        publishedAt,
        link,
        snippet,
        isGouvFr,
      });
    }

    results.sort((a, b) => Number(b.isGouvFr) - Number(a.isGouvFr));
    return results.slice(0, 4);
  } catch {
    return [];
  }
}

export function registerPrefectureBulletinsRoute(app: Express) {
  app.get('/api/prefecture-bulletins', async (req, res) => {
    const rawDept = String(req.query.dept || '').trim().toUpperCase();
    const deptCode = /^\d$/.test(rawDept) ? `0${rawDept}` : rawDept;
    const city = String(req.query.city || '').trim().slice(0, 80);
    const phenomenon = String(req.query.phenomenon || 'ALL').trim().slice(0, 60);

    const cacheKey = `${deptCode}|${normText(city)}|${normText(phenomenon)}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }

    const deptName = DEPT_NAMES[deptCode] || '';
    const [officialMeteoFranceMessages, prefectureCommuniques] = await Promise.all([
      deptCode ? fetchMeteoAlarmDetailsForDept(deptCode) : Promise.resolve([]),
      deptName || city ? fetchPrefecturePressItems(deptName, city, phenomenon) : Promise.resolve([]),
    ]);

    const now = new Date();
    const payload: PrefectureBulletinsPayload = {
      deptCode,
      city,
      fetchedAtIso: now.toISOString(),
      fetchedAtLabel: now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      officialMeteoFranceMessages,
      prefectureCommuniques,
      sourceNote:
        'Messages officiels extraits des flux publics Météo-France / MeteoAlarm et communiqués préfectoraux récents (sans citation inventée).',
    };

    cache.set(cacheKey, { ts: Date.now(), payload });
    res.json(payload);
  });
}
