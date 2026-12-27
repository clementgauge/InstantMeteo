/**
 * Module Temps Réel Transports pour Cloudflare Workers (100% Web Standard API + D1 Quota)
 * Réplique exactement les endpoints /api/transit/* de server.ts pour que
 * public/transports-3d.html fonctionne à l'identique sur Cloudflare Workers via GitHub.
 */

export interface TransitWorkerEnv {
  DB: D1Database;
  PRIM_API_KEY?: string;
  AI_STUDIO_ORIGIN?: string;
}

type JsonHeadersBuilder = (request: Request) => Record<string, string>;

const TRANSIT_REF_REGEX = /^[A-Za-z0-9:._-]{3,80}$/;
const TRANSIT_API_KEY_REGEX = /^[A-Za-z0-9._-]{16,128}$/;

function workerJson(
  request: Request,
  buildCorsHeaders: JsonHeadersBuilder,
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...buildCorsHeaders(request),
      'Content-Type': 'application/json; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function normalizeTransitText(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function decodeXmlAndStripHtml(raw: string): string {
  const decoded = String(raw || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
  return decoded
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTagValue(block: string, tagName: string): string {
  const m = block.match(new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  return m ? decodeXmlAndStripHtml(m[1]) : '';
}

function extractFrenchXmlTagValue(block: string, tagName: string): string {
  const frMatch = block.match(new RegExp(`<${tagName}[^>]*xml:lang=["']FR["'][^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  if (frMatch) return decodeXmlAndStripHtml(frMatch[1]);
  return extractXmlTagValue(block, tagName);
}

const STATION_SEARCH_ALIASES: Record<string, string[]> = {
  'gare du nord': ['paris nord', 'gare du nord'],
  'gare de l est': ['paris est', 'gare de l est'],
  'gare de lyon': ['paris gare de lyon', 'gare de lyon'],
  'gare saint lazare': ['paris saint lazare', 'haussmann saint lazare', 'saint lazare'],
  'gare d austerlitz': ['paris austerlitz', 'austerlitz'],
  'montparnasse bienvenue': ['paris montparnasse', 'montparnasse'],
  'chatelet les halles': ['chatelet les halles', 'chatelet'],
  'charles de gaulle etoile': ['charles de gaulle etoile', 'etoile'],
  'la defense': ['la defense', 'la grande arche de la defense'],
  'aeroport cdg 2 tgv': ['roissy charles de gaulle', 'charles de gaulle', 'aeroport cdg'],
  'aeroport d orly': ['orly', 'pont de rungis aeroport d orly'],
  'massy palaiseau': ['massy palaiseau', 'massy tgv'],
  'versailles chateau rive gauche': ['versailles chateau', 'versailles rive gauche'],
  'denfert rochereau': ['denfert rochereau'],
  'saint michel notre dame': ['saint michel notre dame', 'st michel notre dame'],
};

function expandStationTerms(query: string): string[] {
  const norm = normalizeTransitText(query);
  if (!norm) return [];
  const terms = new Set<string>([norm]);
  const withoutDistrict = norm
    .replace(/\b\d+(?:er|ere|e|eme)?\s*arrondissement\b/g, '')
    .replace(/\b(?:arrondissement)\b/g, '')
    .replace(/\b(?:paris|lyon|marseille)\s+\d+(?:er|e|eme)?\b/g, (m) => m.split(' ')[0])
    .replace(/\s+/g, ' ')
    .trim();
  if (withoutDistrict && withoutDistrict.length >= 2) {
    terms.add(withoutDistrict);
  }
  const withoutGare = norm.replace(/^gare\s+(?:de\s+l\s+|de\s+la\s+|de\s+|du\s+|des\s+|d\s+)/, '').trim();
  if (withoutGare && withoutGare.length >= 3) {
    terms.add(withoutGare);
  }
  for (const [aliasKey, synonyms] of Object.entries(STATION_SEARCH_ALIASES)) {
    if (norm.includes(aliasKey) || aliasKey.includes(norm)) {
      synonyms.forEach((s) => terms.add(s));
    }
  }
  return Array.from(terms).filter((t) => t.length >= 2);
}

function downsampleLineCoords(coords: any[], maxPts = 70): [number, number][] {
  if (!Array.isArray(coords) || coords.length === 0) return [];
  const clean: [number, number][] = [];
  for (const pt of coords) {
    if (Array.isArray(pt) && pt.length >= 2 && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1]))) {
      clean.push([Number(pt[0]), Number(pt[1])]);
    }
  }
  if (clean.length <= maxPts) return clean;
  const step = (clean.length - 1) / (maxPts - 1);
  const out: [number, number][] = [];
  for (let i = 0; i < maxPts - 1; i++) {
    out.push(clean[Math.round(i * step)]);
  }
  out.push(clean[clean.length - 1]);
  return out;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function sha256HexShort(val: string): Promise<string> {
  const data = new TextEncoder().encode(val);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 12);
}

// Isolate-level caches (Worker also leverages Cache API for public GET routes)
interface ParsedMobiliteCall {
  station: string;
  stationNorm: string;
  line: string;
  lineNorm: string;
  mode: string;
  origin: string;
  destination: string;
  trainNumber: string;
  aimedTime: string;
  expectedTime: string;
  expectedMs: number;
  delayMinutes: number;
  platform: string;
  status: string;
}

interface ParsedMobiliteSituation {
  id: string;
  participant: string;
  severity: string;
  summary: string;
  detail: string;
  startTime: string;
  endTime: string;
  searchTextNorm: string;
}

let mobiliteEtCache: { fetchedAt: number; updatedAt: string; calls: ParsedMobiliteCall[] } | null = null;
let mobiliteSxCache: { fetchedAt: number; updatedAt: string; situations: ParsedMobiliteSituation[] } | null = null;
let idfmRefCatalogCache: { fetchedAt: number; rows: any[] } | null = null;
const memCache = new Map<string, { fetchedAt: number; payload: any }>();

const PRIM_DAILY_HARD_LIMIT = 920;
const PRIM_BG_SOFT_LIMIT = 760;

async function ensurePrimQuotaTable(db: D1Database): Promise<void> {
  try {
    await db.prepare(
      'CREATE TABLE IF NOT EXISTS prim_quota (date TEXT PRIMARY KEY, used INTEGER NOT NULL DEFAULT 0)'
    ).run();
  } catch {}
}

async function getWorkerPrimQuotaSnapshot(db: D1Database) {
  const today = new Date().toISOString().slice(0, 10);
  let used = 0;
  try {
    await ensurePrimQuotaTable(db);
    const row = await db.prepare('SELECT used FROM prim_quota WHERE date = ?1').bind(today).first<{ used: number }>();
    used = Number(row?.used || 0);
  } catch {}
  return {
    date: today,
    used,
    limit: 1000,
    hardCap: PRIM_DAILY_HARD_LIMIT,
    remaining: Math.max(0, 1000 - used),
  };
}

async function consumeWorkerPrimQuota(db: D1Database, count = 1, interactive = false): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  const cap = interactive ? PRIM_DAILY_HARD_LIMIT : PRIM_BG_SOFT_LIMIT;
  try {
    await ensurePrimQuotaTable(db);
    const row = await db.prepare('SELECT used FROM prim_quota WHERE date = ?1').bind(today).first<{ used: number }>();
    const current = Number(row?.used || 0);
    if (current + count > cap) return false;
    await db.prepare(
      'INSERT INTO prim_quota (date, used) VALUES (?1, ?2) ON CONFLICT(date) DO UPDATE SET used = prim_quota.used + ?2'
    ).bind(today, count).run();
    return true;
  } catch {
    return true;
  }
}

async function getMobiliteFranceEstimatedCalls(): Promise<{ updatedAt: string; calls: ParsedMobiliteCall[] }> {
  const now = Date.now();
  if (mobiliteEtCache && now - mobiliteEtCache.fetchedAt < 60_000) {
    return { updatedAt: mobiliteEtCache.updatedAt, calls: mobiliteEtCache.calls };
  }
  const response = await fetch('https://proxy.transport.data.gouv.fr/resource/sncf-siri-lite-estimated-timetable', {
    signal: AbortSignal.timeout(18_000),
    headers: { 'Accept': 'application/xml, text/xml', 'User-Agent': 'InstantMeteo-Transports/1.0' },
  });
  if (!response.ok) {
    throw new Error(`PAN SIRI ET HTTP ${response.status}`);
  }
  const xml = await response.text();
  const calls: ParsedMobiliteCall[] = [];
  const journeyRegex = /<EstimatedVehicleJourney>([\s\S]*?)<\/EstimatedVehicleJourney>/g;
  let jm: RegExpExecArray | null;

  while ((jm = journeyRegex.exec(xml)) !== null) {
    const jBlock = jm[1];
    const rawPublished = extractXmlTagValue(jBlock, 'PublishedLineName');
    const rawLineRef = extractXmlTagValue(jBlock, 'LineRef');
    const mode = extractXmlTagValue(jBlock, 'VehicleMode') || 'rail';
    const subMode = extractXmlTagValue(jBlock, 'RailSubmode') || '';
    let line = rawPublished || rawLineRef || 'Train';
    if (/^(?:FR|STIF):Line:/i.test(line) || line.length > 24) {
      const mLow = `${mode} ${subMode}`.toLowerCase();
      line = mLow.includes('highspeed') || mLow.includes('tgv') ? 'TGV'
        : mLow.includes('intercity') ? 'Intercités'
        : mLow.includes('regional') || mLow.includes('ter') ? 'TER'
        : 'Train';
    }
    const lineNorm = normalizeTransitText(line);
    const origin = extractXmlTagValue(jBlock, 'OriginName');
    const destination = extractXmlTagValue(jBlock, 'DestinationName') || 'Terminus';
    const trainNumber = extractXmlTagValue(jBlock, 'TrainNumberRef');

    const callRegex = /<EstimatedCall>([\s\S]*?)<\/EstimatedCall>/g;
    let cm: RegExpExecArray | null;
    while ((cm = callRegex.exec(jBlock)) !== null) {
      const cBlock = cm[1];
      const station = extractXmlTagValue(cBlock, 'StopPointName');
      if (!station) continue;
      const aimedTime = extractXmlTagValue(cBlock, 'AimedDepartureTime') || extractXmlTagValue(cBlock, 'AimedArrivalTime');
      const expectedTime = extractXmlTagValue(cBlock, 'ExpectedDepartureTime') || extractXmlTagValue(cBlock, 'ExpectedArrivalTime') || aimedTime;
      if (!expectedTime) continue;
      const expectedMs = Date.parse(expectedTime);
      if (!Number.isFinite(expectedMs)) continue;
      const aimedMs = Date.parse(aimedTime || expectedTime);
      const delayMinutes = Number.isFinite(aimedMs) ? Math.max(0, Math.round((expectedMs - aimedMs) / 60_000)) : 0;
      const platform = extractXmlTagValue(cBlock, 'DeparturePlatformName') || extractXmlTagValue(cBlock, 'ArrivalPlatformName');
      const depStatus = extractXmlTagValue(cBlock, 'DepartureStatus') || extractXmlTagValue(cBlock, 'ArrivalStatus') || 'onTime';

      calls.push({
        station,
        stationNorm: normalizeTransitText(station),
        line,
        lineNorm,
        mode,
        origin,
        destination,
        trainNumber,
        aimedTime: aimedTime || expectedTime,
        expectedTime,
        expectedMs,
        delayMinutes,
        platform,
        status: depStatus,
      });
    }
  }

  const updatedAt = new Date().toISOString();
  mobiliteEtCache = { fetchedAt: Date.now(), updatedAt, calls };
  return { updatedAt, calls };
}

async function getMobiliteFranceSituations(): Promise<{ updatedAt: string; situations: ParsedMobiliteSituation[] }> {
  const now = Date.now();
  if (mobiliteSxCache && now - mobiliteSxCache.fetchedAt < 120_000) {
    return { updatedAt: mobiliteSxCache.updatedAt, situations: mobiliteSxCache.situations };
  }
  const response = await fetch('https://proxy.transport.data.gouv.fr/resource/sncf-siri-lite-situation-exchange', {
    signal: AbortSignal.timeout(15_000),
    headers: { 'Accept': 'application/xml, text/xml', 'User-Agent': 'InstantMeteo-Transports/1.0' },
  });
  if (!response.ok) {
    throw new Error(`PAN SIRI SX HTTP ${response.status}`);
  }
  const xml = await response.text();
  const situations: ParsedMobiliteSituation[] = [];
  const sitRegex = /<PtSituationElement>([\s\S]*?)<\/PtSituationElement>/g;
  let sm: RegExpExecArray | null;

  while ((sm = sitRegex.exec(xml)) !== null) {
    const sBlock = sm[1];
    const summary = extractFrenchXmlTagValue(sBlock, 'Summary');
    const detail = extractFrenchXmlTagValue(sBlock, 'Detail');
    if (!summary && !detail) continue;

    const id = extractXmlTagValue(sBlock, 'SituationNumber') || `sx-${situations.length + 1}`;
    const participant = extractXmlTagValue(sBlock, 'ParticipantRef') || 'PAN';
    const severity = extractXmlTagValue(sBlock, 'Severity') || 'normal';
    const startTime = extractXmlTagValue(sBlock, 'StartTime');
    const endTime = extractXmlTagValue(sBlock, 'EndTime');

    situations.push({
      id,
      participant,
      severity,
      summary: summary || 'Information trafic',
      detail,
      startTime,
      endTime,
      searchTextNorm: normalizeTransitText(`${summary} ${detail} ${participant}`),
    });
  }

  const updatedAt = new Date().toISOString();
  mobiliteSxCache = { fetchedAt: Date.now(), updatedAt, situations };
  return { updatedAt, situations };
}

const mapNavitiaMode = (modeName: string, lineName: string): 'METRO' | 'RAIL' | 'TRAM' | 'BUS' => {
  const m = normalizeTransitText(`${modeName} ${lineName}`);
  if (m.includes('metro')) return 'METRO';
  if (m.includes('tram')) return 'TRAM';
  if (m.includes('rer') || m.includes('rail') || m.includes('train') || m.includes('transilien') || m.includes('ter')) return 'RAIL';
  return 'BUS';
};

const classifyDisruptionSeverity = (effectRaw: string, sevNameRaw: string, msgRaw: string): 'INTERROMPU' | 'TRAVAUX' | 'PERTURBE' => {
  const hay = normalizeTransitText(`${effectRaw} ${sevNameRaw} ${msgRaw}`);
  if (hay.includes('no_service') || hay.includes('interromp') || hay.includes('bloque') || hay.includes('ferme')) {
    return 'INTERROMPU';
  }
  if (hay.includes('travaux') || hay.includes('chantier') || hay.includes('modified_service')) {
    return 'TRAVAUX';
  }
  return 'PERTURBE';
};

async function tryProxyToAiStudio(
  request: Request,
  env: TransitWorkerEnv,
  path: string,
  search: string,
  buildCorsHeaders: JsonHeadersBuilder
): Promise<Response | null> {
  const origin = (env.AI_STUDIO_ORIGIN || 'https://instantmeteo-fr.ai.studio').replace(/\/$/, '');
  try {
    const hdrs: Record<string, string> = {
      'Accept': 'application/json',
      'User-Agent': 'InstantMeteo-Cloudflare-Worker/1.0',
    };
    const xPrim = request.headers.get('x-prim-apikey');
    if (xPrim) hdrs['x-prim-apikey'] = xPrim;

    const up = await fetch(`${origin}${path}${search}`, {
      method: 'GET',
      signal: AbortSignal.timeout(5500),
      headers: hdrs,
    });
    if (!up.ok && up.status >= 500) return null;
    const ct = up.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    const text = await up.text();
    return new Response(text, {
      status: up.status,
      headers: {
        ...buildCorsHeaders(request),
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  } catch {
    return null;
  }
}

export async function handleTransitRoutes(
  request: Request,
  url: URL,
  env: TransitWorkerEnv,
  buildCorsHeaders: JsonHeadersBuilder
): Promise<Response | null> {
  const path = url.pathname;
  if (!path.startsWith('/api/transit/') || request.method !== 'GET') {
    return null;
  }

  const hdrs = { 'Accept': 'application/json', 'User-Agent': 'InstantMeteo-Transports/1.0' };
  const serverPrimKey = (env.PRIM_API_KEY || '').trim();
  const headerPrimKey = String(request.headers.get('x-prim-apikey') || '').trim();
  const validHeaderPrimKey = headerPrimKey && TRANSIT_API_KEY_REGEX.test(headerPrimKey) ? headerPrimKey : '';
  const activePrimKey = validHeaderPrimKey || serverPrimKey;

  // 1. CONFIG
  if (path === '/api/transit/config') {
    if (!serverPrimKey) {
      const proxied = await tryProxyToAiStudio(request, env, path, url.search, buildCorsHeaders);
      if (proxied && proxied.ok) return proxied;
    }
    const quota = await getWorkerPrimQuotaSnapshot(env.DB);
    return workerJson(request, buildCorsHeaders, {
      primConfigured: Boolean(serverPrimKey),
      primQuota: quota,
      sources: [
        { id: 'prim', name: 'PRIM Île-de-France Mobilités', authRequired: !Boolean(serverPrimKey) },
        { id: 'mobilite-france', name: 'Mobilité France PAN (transport.data.gouv.fr)', authRequired: false },
        { id: 'idfm-opendata', name: 'IDFM Open Data Public', authRequired: false },
        { id: 'sncf-opendata', name: 'SNCF Gares & Réseau Ferré', authRequired: false },
      ],
    }, 200, { 'Cache-Control': 'no-store' });
  }

  // 2. PRIM STOP MONITORING
  if (path === '/api/transit/prim/stop-monitoring') {
    const monitoringRef = String(url.searchParams.get('monitoringRef') || '').trim();
    if (!monitoringRef || !TRANSIT_REF_REGEX.test(monitoringRef)) {
      return workerJson(request, buildCorsHeaders, { error: 'Paramètre monitoringRef invalide' }, 400);
    }
    if (!activePrimKey) {
      const proxied = await tryProxyToAiStudio(request, env, path, url.search, buildCorsHeaders);
      if (proxied) return proxied;
      return workerJson(request, buildCorsHeaders, {
        needsApiKey: true,
        error: 'Clé API PRIM requise (secret Cloudflare PRIM_API_KEY)',
      }, 401);
    }

    const forceFresh = url.searchParams.get('fresh') === '1';
    const cKey = `stopmon:${monitoringRef}`;
    const cached = memCache.get(cKey);
    const now = Date.now();
    if (cached && now - cached.fetchedAt < (forceFresh ? 20_000 : 28_000)) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, { 'Cache-Control': 'no-store' });
    }
    if (!(await consumeWorkerPrimQuota(env.DB, 1, true))) {
      if (cached) return workerJson(request, buildCorsHeaders, { ...cached.payload, stale: true }, 200);
      return workerJson(request, buildCorsHeaders, { error: 'Budget quotidien API PRIM préservé' }, 429);
    }

    try {
      const upstream = await fetch(
        `https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=${encodeURIComponent(monitoringRef)}`,
        { signal: AbortSignal.timeout(9000), headers: { 'Accept': 'application/json', 'apikey': activePrimKey, 'User-Agent': 'InstantMeteo-Transports/1.0' } }
      );
      if (!upstream.ok) {
        if (cached) return workerJson(request, buildCorsHeaders, { ...cached.payload, stale: true }, 200);
        return workerJson(request, buildCorsHeaders, { error: `PRIM HTTP ${upstream.status}` }, upstream.status);
      }
      const payload = await upstream.json();
      if (memCache.size > 160) memCache.clear();
      memCache.set(cKey, { fetchedAt: Date.now(), payload });
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'no-store' });
    } catch {
      if (cached) return workerJson(request, buildCorsHeaders, { ...cached.payload, stale: true }, 200);
      return workerJson(request, buildCorsHeaders, { error: 'API PRIM temporairement inaccessible' }, 502);
    }
  }

  // 3. PRIM GENERAL MESSAGE
  if (path === '/api/transit/prim/general-message') {
    const lineRef = String(url.searchParams.get('lineRef') || '').trim();
    if (lineRef && !TRANSIT_REF_REGEX.test(lineRef)) {
      return workerJson(request, buildCorsHeaders, { error: 'Paramètre lineRef invalide' }, 400);
    }
    if (!activePrimKey) {
      const proxied = await tryProxyToAiStudio(request, env, path, url.search, buildCorsHeaders);
      if (proxied) return proxied;
      return workerJson(request, buildCorsHeaders, { needsApiKey: true, error: 'Clé API PRIM requise' }, 401);
    }
    try {
      const qs = lineRef ? `?LineRef=${encodeURIComponent(lineRef)}` : '';
      const upstream = await fetch(`https://prim.iledefrance-mobilites.fr/marketplace/general-message${qs}`, {
        signal: AbortSignal.timeout(9000),
        headers: { 'Accept': 'application/json', 'apikey': activePrimKey, 'User-Agent': 'InstantMeteo-Transports/1.0' },
      });
      if (!upstream.ok) return workerJson(request, buildCorsHeaders, { error: `PRIM HTTP ${upstream.status}` }, upstream.status);
      const payload = await upstream.json();
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'no-store' });
    } catch {
      return workerJson(request, buildCorsHeaders, { error: 'API PRIM messages trafic indisponible' }, 502);
    }
  }

  // 4. PRIM IDF TRAFFIC
  if (path === '/api/transit/prim/idf-traffic') {
    if (!activePrimKey) {
      const proxied = await tryProxyToAiStudio(request, env, path, url.search, buildCorsHeaders);
      if (proxied) return proxied;
      return workerJson(request, buildCorsHeaders, { needsApiKey: true, error: 'Clé API PRIM requise' }, 401);
    }
    const keyHash = validHeaderPrimKey ? await sha256HexShort(activePrimKey) : 'shared';
    const cKey = `idftraffic:${keyHash}`;
    const cached = memCache.get(cKey);
    const now = Date.now();
    if (cached && now - cached.fetchedAt < 120_000) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, { 'Cache-Control': 'no-store' });
    }
    if (!(await consumeWorkerPrimQuota(env.DB, 1, false))) {
      if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
      return workerJson(request, buildCorsHeaders, {
        source: 'PRIM IDFM (Quota journalier préservé)',
        updatedAt: new Date().toISOString(),
        quota: await getWorkerPrimQuotaSnapshot(env.DB),
        disruptions: [],
        lineStatuses: [],
      });
    }

    try {
      const upstream = await fetch('https://prim.iledefrance-mobilites.fr/marketplace/v2/navitia/line_reports/line_reports', {
        signal: AbortSignal.timeout(12_000),
        headers: { 'Accept': 'application/json', 'apikey': activePrimKey, 'User-Agent': 'InstantMeteo-Transports/1.0' },
      });
      if (!upstream.ok) {
        if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
        return workerJson(request, buildCorsHeaders, { error: `PRIM LineReports HTTP ${upstream.status}` }, upstream.status);
      }
      const raw: any = await upstream.json();
      const disruptionById = new Map<string, any>();
      if (Array.isArray(raw?.disruptions)) {
        for (const d of raw.disruptions) {
          if (d?.id) disruptionById.set(String(d.id), d);
        }
      }
      const activeDisruptions: any[] = [];
      const lineStatusMap = new Map<string, any>();
      const lineReports = Array.isArray(raw?.line_reports) ? raw.line_reports : [];
      for (const rep of lineReports) {
        const line = rep?.line || {};
        const lineIdRaw = String(line.id || '');
        const shortCode = String(line.code || line.name || '').trim();
        if (!shortCode) continue;
        const modeName = String(line.commercial_mode?.name || line.physical_modes?.[0]?.name || '');
        const mode = mapNavitiaMode(modeName, line.name || shortCode);
        const color = line.color ? `#${String(line.color).replace(/^#/, '')}` : '#38bdf8';
        const textColor = line.text_color ? `#${String(line.text_color).replace(/^#/, '')}` : '#ffffff';
        const lineKey = lineIdRaw || `${mode}:${shortCode}`;

        const impactedDisruptions: any[] = [];
        const ptObjs = Array.isArray(rep?.pt_objects) ? rep.pt_objects : [];
        for (const obj of ptObjs) {
          const refs = Array.isArray(obj?.line?.links) ? obj.line.links : [];
          for (const lk of refs) {
            if (lk?.type === 'disruption' && lk?.id && disruptionById.has(String(lk.id))) {
              impactedDisruptions.push(disruptionById.get(String(lk.id)));
            }
          }
        }
        if (Array.isArray(line?.links)) {
          for (const lk of line.links) {
            if (lk?.type === 'disruption' && lk?.id && disruptionById.has(String(lk.id))) {
              impactedDisruptions.push(disruptionById.get(String(lk.id)));
            }
          }
        }

        const uniqueImpacted = Array.from(new Map(impactedDisruptions.map((d) => [d.id, d])).values());
        let worstLevel: 'NORMAL' | 'TRAVAUX' | 'PERTURBE' | 'INTERROMPU' = 'NORMAL';
        const disrSummaries: any[] = [];

        for (const d of uniqueImpacted) {
          const st = String(d?.status || '').toLowerCase();
          if (st && st !== 'active') continue;
          const effect = String(d?.severity?.effect || '');
          const sevName = String(d?.severity?.name || '');
          const msgs = Array.isArray(d?.messages) ? d.messages : [];
          const msgObj = msgs.find((m: any) => m?.channel?.name === 'titre' || m?.channel?.name === 'moteur') || msgs[0];
          const textClean = decodeXmlAndStripHtml(String(msgObj?.text || sevName || 'Perturbation signalée'));
          const level = classifyDisruptionSeverity(effect, sevName, textClean);
          if (level === 'INTERROMPU') worstLevel = 'INTERROMPU';
          else if (level === 'PERTURBE' && worstLevel !== 'INTERROMPU') worstLevel = 'PERTURBE';
          else if (level === 'TRAVAUX' && worstLevel === 'NORMAL') worstLevel = 'TRAVAUX';

          const disrEntry = {
            id: String(d.id),
            lineCode: shortCode,
            lineName: String(line.name || shortCode),
            mode,
            color,
            textColor,
            severityLevel: level,
            severityName: sevName || level,
            message: textClean.slice(0, 260),
          };
          disrSummaries.push(disrEntry);
          activeDisruptions.push(disrEntry);
        }

        lineStatusMap.set(lineKey, {
          id: lineIdRaw.split(':').pop() || lineKey,
          code: shortCode,
          name: String(line.name || shortCode),
          mode,
          color,
          textColor,
          level: worstLevel,
          activeCount: disrSummaries.length,
          disruptions: disrSummaries.slice(0, 3),
        });
      }

      const rank = { INTERROMPU: 0, PERTURBE: 1, TRAVAUX: 2, NORMAL: 3 } as const;
      activeDisruptions.sort((a, b) => (rank[a.severityLevel as keyof typeof rank] ?? 3) - (rank[b.severityLevel as keyof typeof rank] ?? 3));
      const lineStatuses = Array.from(lineStatusMap.values()).sort(
        (a, b) => (rank[a.level as keyof typeof rank] ?? 3) - (rank[b.level as keyof typeof rank] ?? 3)
      );

      const payload = {
        source: 'PRIM IDFM — Line Reports Temps Réel (v2)',
        updatedAt: new Date().toISOString(),
        quota: await getWorkerPrimQuotaSnapshot(env.DB),
        disruptionsCount: activeDisruptions.length,
        disruptions: activeDisruptions.slice(0, 60),
        lineStatuses: lineStatuses.slice(0, 120),
      };
      memCache.set(cKey, { fetchedAt: Date.now(), payload });
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'no-store' });
    } catch {
      if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
      return workerJson(request, buildCorsHeaders, { error: 'Flux trafic PRIM IDF indisponible' }, 502);
    }
  }

  // 5. PRIM ESTIMATED TIMETABLE
  if (path === '/api/transit/prim/estimated-timetable') {
    const lineRef = String(url.searchParams.get('lineRef') || '').trim();
    if (!lineRef || !TRANSIT_REF_REGEX.test(lineRef)) {
      return workerJson(request, buildCorsHeaders, { error: 'Paramètre lineRef invalide' }, 400);
    }
    if (!activePrimKey) {
      const proxied = await tryProxyToAiStudio(request, env, path, url.search, buildCorsHeaders);
      if (proxied) return proxied;
      return workerJson(request, buildCorsHeaders, { needsApiKey: true, error: 'Clé API PRIM requise' }, 401);
    }
    const cKey = `et:${lineRef}`;
    const cached = memCache.get(cKey);
    const now = Date.now();
    if (cached && now - cached.fetchedAt < 45_000) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, { 'Cache-Control': 'no-store' });
    }
    try {
      const upstream = await fetch(
        `https://prim.iledefrance-mobilites.fr/marketplace/estimated-timetable?LineRef=${encodeURIComponent(lineRef)}`,
        { signal: AbortSignal.timeout(10_000), headers: { 'Accept': 'application/json', 'apikey': activePrimKey, 'User-Agent': 'InstantMeteo-Transports/1.0' } }
      );
      if (!upstream.ok) return workerJson(request, buildCorsHeaders, { error: `PRIM HTTP ${upstream.status}` }, upstream.status);
      const payload = await upstream.json();
      memCache.set(cKey, { fetchedAt: now, payload });
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'no-store' });
    } catch {
      if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
      return workerJson(request, buildCorsHeaders, { error: 'API PRIM Prochains passages indisponible' }, 502);
    }
  }

  // 6. PRIM LINES ETAS (REAL-TIME VEHICLE SEGMENTS + CALL TIMELINES)
  if (path === '/api/transit/prim/lines-etas') {
    if (!activePrimKey) {
      const proxied = await tryProxyToAiStudio(request, env, path, url.search, buildCorsHeaders);
      if (proxied) return proxied;
      return workerJson(request, buildCorsHeaders, { needsApiKey: true, error: 'Clé API PRIM requise' }, 401);
    }
    const rawIds = String(url.searchParams.get('lineIds') || '').trim();
    const lineIds = Array.from(
      new Set(rawIds.split(',').map((s) => s.trim()).filter((s) => /^[A-Za-z0-9_-]{2,24}$/.test(s)))
    ).slice(0, 24);

    if (!lineIds.length) {
      return workerJson(request, buildCorsHeaders, {
        byLine: {},
        quota: await getWorkerPrimQuotaSnapshot(env.DB),
        updatedAt: new Date().toISOString(),
      });
    }

    const nearStopsParam = String(url.searchParams.get('nearStops') || '').trim().slice(0, 700);
    const nearStopTokens = nearStopsParam
      ? nearStopsParam.split('|').map((s) => normalizeTransitText(s)).filter((s) => s.length >= 3).slice(0, 24)
      : [];

    const resolveWorkerJourneyAtNow = (j: any, curMs: number) => {
      const calls: any[] = Array.isArray(j?.calls) ? j.calls : [];
      if (!calls.length) {
        const waitSec = Math.max(0, Math.round((Number(j.arrivalMs) - curMs) / 1000));
        if (Number(j.arrivalMs) < curMs - 240_000 || waitSec > 2700) return null;
        return { ...j, waitSeconds: waitSec };
      }

      let prevCall: any = null;
      let nextIdx = -1;
      for (let ci = 0; ci < calls.length; ci++) {
        const depOrArr = Number(calls[ci].departureMs || calls[ci].arrivalMs);
        if (depOrArr >= curMs - 10_000) {
          nextIdx = ci;
          break;
        }
        prevCall = calls[ci];
      }

      let pastLastKnownCall = false;
      if (nextIdx === -1) {
        const lastCall = calls[calls.length - 1];
        const lastMs = Number(lastCall?.departureMs || lastCall?.arrivalMs || 0);
        if (!lastCall || curMs - lastMs > 240_000) return null;
        nextIdx = calls.length - 1;
        prevCall = calls.length >= 2 ? calls[calls.length - 2] : null;
        pastLastKnownCall = true;
      }

      const nextCall = calls[nextIdx];
      const diffSec = Math.round((nextCall.arrivalMs - curMs) / 1000);
      if (!pastLastKnownCall && (diffSec > 2700 || (!prevCall && diffSec > 900))) return null;

      const sliceStart = Math.max(0, nextIdx - 1);
      const upcomingCalls = calls.slice(sliceStart, sliceStart + 18);
      const delayMinutes = Math.max(0, Math.round((nextCall.arrivalMs - nextCall.aimedMs) / 60_000));

      return {
        journeyId: j.journeyId,
        directionRef: j.directionRef,
        destination: j.destination,
        prevStop: prevCall ? prevCall.name : '',
        prevStopRef: prevCall ? prevCall.stopRef : '',
        prevDepartureMs: prevCall ? prevCall.departureMs : 0,
        nextStop: nextCall.name,
        nextStopRef: nextCall.stopRef,
        arrivalTimeIso: new Date(nextCall.arrivalMs).toISOString(),
        arrivalMs: nextCall.arrivalMs,
        departureMs: nextCall.departureMs,
        aimedMs: nextCall.aimedMs,
        waitSeconds: Math.max(0, diffSec),
        delayMinutes,
        atStop: !pastLastKnownCall && (nextCall.atStop || (curMs >= nextCall.arrivalMs - 6000 && curMs <= Math.max(nextCall.departureMs, nextCall.arrivalMs + 10_000))),
        pastLastKnownCall,
        platform: nextCall.platform || '',
        occupancy: j.occupancy || '',
        proximityText: nextCall.proximityText || '',
        upcomingStops: calls.slice(nextIdx, nextIdx + 8).map((c) => ({
          name: c.name,
          stopRef: c.stopRef,
          arrivalMs: c.arrivalMs,
          departureMs: c.departureMs,
          platform: c.platform,
        })),
        upcomingCalls,
      };
    };

    const pickLocalJourneys = (list: any[]) => {
      const curMs = Date.now();
      const active = list
        .map((j) => resolveWorkerJourneyAtNow(j, curMs))
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((a, b) => a.waitSeconds - b.waitSeconds);
      if (nearStopTokens.length) {
        const localMatches = active.filter((j) => {
          const checkNames = [
            j.prevStop || '',
            j.nextStop || '',
            ...(Array.isArray(j.upcomingCalls) ? j.upcomingCalls.slice(0, 8).map((c: any) => c.name || '') : []),
          ];
          return checkNames.some((nm) => {
            const stNorm = normalizeTransitText(nm);
            return stNorm && nearStopTokens.some((tok) => stNorm.includes(tok) || tok.includes(stNorm));
          });
        });
        if (localMatches.length > 0) return localMatches.slice(0, 24);
      }
      return active.slice(0, 24);
    };

    const keyHash = validHeaderPrimKey ? await sha256HexShort(activePrimKey) : 'shared';
    const nowMs = Date.now();
    const byLine: Record<string, any[]> = {};
    const toFetch: string[] = [];

    for (const id of lineIds) {
      const cKey = `lineeta:${keyHash}:${id}`;
      const hit = memCache.get(cKey);
      if (hit && nowMs - hit.fetchedAt < 180_000) {
        byLine[id] = pickLocalJourneys(hit.payload);
      } else {
        toFetch.push(id);
      }
    }

    const fetchTargets = toFetch.slice(0, 16);
    for (const skippedId of toFetch.slice(16)) {
      const stale = memCache.get(`lineeta:${keyHash}:${skippedId}`);
      byLine[skippedId] = stale ? pickLocalJourneys(stale.payload) : [];
    }

    if (fetchTargets.length > 0) {
      await Promise.all(
        fetchTargets.map(async (id) => {
          const cKey = `lineeta:${keyHash}:${id}`;
          if (!(await consumeWorkerPrimQuota(env.DB, 1, false))) {
            const stale = memCache.get(cKey);
            byLine[id] = stale ? pickLocalJourneys(stale.payload) : [];
            return;
          }
          try {
            const r = await fetch(
              `https://prim.iledefrance-mobilites.fr/marketplace/estimated-timetable?LineRef=${encodeURIComponent(`STIF:Line::${id}:`)}`,
              { signal: AbortSignal.timeout(7500), headers: { 'Accept': 'application/json', 'apikey': activePrimKey, 'User-Agent': 'InstantMeteo-Transports/1.0' } }
            );
            if (!r.ok) {
              byLine[id] = [];
              return;
            }
            const json: any = await r.json();
            const frames = json?.Siri?.ServiceDelivery?.EstimatedTimetableDelivery?.[0]?.EstimatedJourneyVersionFrame;
            const rawJourneys = Array.isArray(frames) && Array.isArray(frames[0]?.EstimatedVehicleJourney)
              ? frames[0].EstimatedVehicleJourney
              : [];

            const parsed: Array<{ sortWait: number; journey: any }> = [];
            for (let jIdx = 0; jIdx < rawJourneys.length; jIdx++) {
              const vj = rawJourneys[jIdx];
              const calls = Array.isArray(vj?.EstimatedCalls?.EstimatedCall) ? vj.EstimatedCalls.EstimatedCall : [];
              if (!calls.length) continue;
              const callPoints: any[] = [];

              for (const call of calls) {
                const arrIso = call?.ExpectedArrivalTime || call?.AimedArrivalTime || call?.ExpectedDepartureTime || call?.AimedDepartureTime;
                const depIso = call?.ExpectedDepartureTime || call?.AimedDepartureTime || arrIso;
                const aimIso = call?.AimedArrivalTime || call?.AimedDepartureTime || arrIso;
                if (!arrIso) continue;
                const arrMs = Date.parse(arrIso);
                const depMs = Date.parse(depIso || arrIso);
                const aimMs = Date.parse(aimIso || arrIso);
                if (!Number.isFinite(arrMs)) continue;
                const statusStr = String(call?.DepartureStatus || call?.ArrivalStatus || '').toLowerCase();
                if (statusStr === 'cancelled' || statusStr === 'canceled') continue;

                const plat =
                  (call?.DeparturePlatformName && (call.DeparturePlatformName.value || call.DeparturePlatformName[0]?.value)) ||
                  (call?.ArrivalPlatformName && (call.ArrivalPlatformName.value || call.ArrivalPlatformName[0]?.value)) ||
                  '';

                callPoints.push({
                  name: String(call?.StopPointName?.[0]?.value || '').trim(),
                  stopRef: String(call?.StopPointRef?.value || ''),
                  arrivalMs: arrMs,
                  departureMs: Number.isFinite(depMs) ? Math.max(arrMs, depMs) : arrMs,
                  aimedMs: Number.isFinite(aimMs) ? aimMs : arrMs,
                  atStop: Boolean(call?.VehicleAtStop),
                  platform: String(plat || '').trim(),
                  proximityText: String(call?.ArrivalProximityText || ''),
                });
              }
              if (!callPoints.length) continue;

              let nextIdx = -1;
              for (let ci = 0; ci < callPoints.length; ci++) {
                if (callPoints[ci].departureMs >= nowMs - 15_000) {
                  nextIdx = ci;
                  break;
                }
              }
              if (nextIdx === -1) {
                const lastCall = callPoints[callPoints.length - 1];
                if (!lastCall || nowMs - lastCall.departureMs > 180_000) continue;
                nextIdx = callPoints.length - 1;
              }
              const nextCall = callPoints[nextIdx];
              const diffSec = Math.round((nextCall.arrivalMs - nowMs) / 1000);
              if (diffSec > 2700 || (nextIdx === 0 && diffSec > 900)) continue;

              const dirRaw = String(vj?.DirectionName?.[0]?.value || vj?.DirectionRef?.value || '').trim();
              const dirNorm = normalizeTransitText(dirRaw);
              const directionRef = dirNorm.includes('retour') || dirRaw === '2' ? 'Retour' : 'Aller';
              const dest = String(
                vj?.DestinationName?.[0]?.value ||
                vj?.DestinationShortName?.[0]?.value ||
                vj?.DirectionName?.[0]?.value ||
                ''
              ).trim();
              const jIdRaw = String(vj?.DatedVehicleJourneyRef?.value || vj?.DatedVehicleJourneyRef || `${id}_${jIdx}`);
              const startKeep = Math.max(0, nextIdx - 1);

              parsed.push({
                sortWait: Math.max(0, diffSec),
                journey: {
                  journeyId: jIdRaw,
                  directionRef,
                  destination: dest,
                  occupancy: String(vj?.Occupancy || vj?.MonitoredCall?.Occupancy || '').trim(),
                  calls: callPoints.slice(startKeep, startKeep + 32),
                },
              });
            }

            parsed.sort((a, b) => a.sortWait - b.sortWait);
            const picked: any[] = [];
            const seenKeys = new Set<string>();
            for (const p of parsed) {
              const dk = `${p.journey.journeyId}`;
              if (seenKeys.has(dk)) continue;
              seenKeys.add(dk);
              picked.push(p.journey);
              if (picked.length >= 64) break;
            }
            if (memCache.size > 200) memCache.clear();
            memCache.set(cKey, { fetchedAt: Date.now(), payload: picked });
            byLine[id] = pickLocalJourneys(picked);
          } catch {
            const stale = memCache.get(cKey);
            byLine[id] = stale ? pickLocalJourneys(stale.payload) : [];
          }
        })
      );
    }

    return workerJson(request, buildCorsHeaders, {
      byLine,
      quota: await getWorkerPrimQuotaSnapshot(env.DB),
      updatedAt: new Date().toISOString(),
    }, 200, { 'Cache-Control': 'no-store' });
  }

  // 7. MOBILITE FRANCE PAN: DEPARTURES
  if (path === '/api/transit/mobilite-france/departures') {
    const qRaw = String(url.searchParams.get('q') || url.searchParams.get('station') || '').trim().slice(0, 80);
    const lineRaw = String(url.searchParams.get('line') || '').trim().slice(0, 40);
    const limit = Math.max(1, Math.min(40, parseInt(String(url.searchParams.get('limit') || '14'), 10) || 14));
    try {
      const { updatedAt, calls } = await getMobiliteFranceEstimatedCalls();
      const stationTerms = expandStationTerms(qRaw);
      const lineNorm = normalizeTransitText(lineRaw);
      const nowMs = Date.now() - 120_000;
      const wantsGareDeLyon = stationTerms.some((t) => t.includes('gare de lyon') || t.includes('paris'));

      const upcoming = calls.filter((c) => {
        if (c.expectedMs < nowMs) return false;
        if (stationTerms.length > 0) {
          if (!wantsGareDeLyon && c.stationNorm.includes('gare de lyon')) return false;
          if (!stationTerms.some((t) => c.stationNorm.includes(t))) return false;
        }
        if (lineNorm && !c.lineNorm.includes(lineNorm)) return false;
        return true;
      });
      upcoming.sort((a, b) => {
        if (stationTerms.length > 0) {
          const aStarts = stationTerms.some((t) => a.stationNorm.startsWith(t)) ? 0 : 1;
          const bStarts = stationTerms.some((t) => b.stationNorm.startsWith(t)) ? 0 : 1;
          if (aStarts !== bStarts) return aStarts - bStarts;
        }
        return a.expectedMs - b.expectedMs;
      });
      const results = upcoming.slice(0, limit).map((c) => ({
        station: c.station,
        line: c.line,
        mode: c.mode,
        origin: c.origin,
        destination: c.destination,
        trainNumber: c.trainNumber,
        aimedDeparture: c.aimedTime,
        expectedDeparture: c.expectedTime,
        waitSeconds: Math.max(0, Math.round((c.expectedMs - Date.now()) / 1000)),
        delayMinutes: c.delayMinutes,
        platform: c.platform,
        status: c.status,
      }));
      return workerJson(request, buildCorsHeaders, {
        source: 'Mobilité France — PAN transport.data.gouv.fr (SIRI-Lite)',
        updatedAt,
        totalCallsInFeed: calls.length,
        matchCount: upcoming.length,
        departures: results,
      }, 200, { 'Cache-Control': 'public, max-age=30' });
    } catch {
      return workerJson(request, buildCorsHeaders, { error: 'Flux horaires Mobilité France indisponible' }, 502);
    }
  }

  // 8. MOBILITE FRANCE PAN: TRAFFIC
  if (path === '/api/transit/mobilite-france/traffic') {
    const qRaw = String(url.searchParams.get('q') || '').trim().slice(0, 80);
    try {
      const { updatedAt, situations } = await getMobiliteFranceSituations();
      const qNorm = normalizeTransitText(qRaw);
      const filtered = qNorm ? situations.filter((s) => s.searchTextNorm.includes(qNorm)) : situations;
      return workerJson(request, buildCorsHeaders, {
        source: 'Mobilité France — PAN transport.data.gouv.fr (SituationExchange)',
        updatedAt,
        totalCount: filtered.length,
        alerts: filtered.slice(0, 30).map((s) => ({
          id: s.id,
          participant: s.participant,
          severity: s.severity,
          summary: s.summary,
          detail: s.detail,
          startTime: s.startTime,
          endTime: s.endTime,
        })),
      }, 200, { 'Cache-Control': 'public, max-age=60' });
    } catch {
      return workerJson(request, buildCorsHeaders, { error: 'Flux perturbations Mobilité France indisponible' }, 502);
    }
  }

  // 9. MOBILITE FRANCE PAN: DATASETS
  if (path === '/api/transit/mobilite-france/datasets') {
    const qRaw = String(url.searchParams.get('q') || '').trim().slice(0, 80);
    const cacheKey = `pandatasets:${normalizeTransitText(qRaw) || '__default__'}`;
    const cached = memCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < 300_000) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, { 'Cache-Control': 'public, max-age=300' });
    }
    try {
      const dsUrl = qRaw
        ? `https://transport.data.gouv.fr/api/datasets?q=${encodeURIComponent(qRaw)}`
        : 'https://transport.data.gouv.fr/api/datasets';
      const up = await fetch(dsUrl, { signal: AbortSignal.timeout(10_000), headers: hdrs });
      if (!up.ok) throw new Error(`PAN HTTP ${up.status}`);
      const list = await up.json();
      const rows = Array.isArray(list) ? list : [];
      const qNorm = normalizeTransitText(qRaw);
      const filteredRows = qNorm
        ? rows.filter((d: any) => {
            if (!d) return false;
            const hay = normalizeTransitText([
              d.title, d.slug, d.publisher?.name,
              ...(Array.isArray(d.covered_area) ? d.covered_area.map((a: any) => a?.nom || a?.name || '') : []),
              ...(Array.isArray(d.tags) ? d.tags : []),
            ].join(' '));
            return hay.includes(qNorm);
          })
        : rows;

      const isRealtimeDataset = (d: any) =>
        Array.isArray(d?.resources) && d.resources.some((r: any) => Boolean(r?.is_realtime) || /gtfs-rt|siri/i.test(String(r?.format || '')));
      const rtRows = filteredRows
        .filter((d: any) => d && (d.type === 'public-transit' || isRealtimeDataset(d)))
        .sort((a: any, b: any) => Number(isRealtimeDataset(b)) - Number(isRealtimeDataset(a)))
        .slice(0, 18)
        .map((d: any) => ({
          id: d.id,
          title: d.title || d.slug,
          aom: d.publisher?.name || d.covered_area?.[0]?.nom || d.covered_area?.[0]?.name || 'France',
          modes: Array.isArray(d?.sub_types) ? d.sub_types.slice(0, 4) : ['public-transit'],
          hasRealtime: isRealtimeDataset(d),
          pageUrl: d.page_url || '',
        }));
      const payload = {
        source: 'Point d’Accès National transport.data.gouv.fr',
        totalCount: filteredRows.length,
        realtimeCount: filteredRows.filter(isRealtimeDataset).length,
        datasets: rtRows,
      };
      memCache.set(cacheKey, { fetchedAt: Date.now(), payload });
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'public, max-age=300' });
    } catch {
      if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
      return workerJson(request, buildCorsHeaders, { error: 'Catalogue Mobilité France indisponible' }, 502);
    }
  }

  // 10. IDFM PUBLIC: LINES & STOPS
  if (path === '/api/transit/idfm-public/lines') {
    const qRaw = String(url.searchParams.get('q') || '').trim().slice(0, 60);
    const modeRaw = String(url.searchParams.get('mode') || '').trim().toLowerCase().slice(0, 20);
    const limit = Math.max(1, Math.min(50, parseInt(String(url.searchParams.get('limit') || '20'), 10) || 20));
    const cKey = `idfmlines:${normalizeTransitText(qRaw)}:${modeRaw}:${limit}`;
    const cached = memCache.get(cKey);
    if (cached && Date.now() - cached.fetchedAt < 300_000) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, { 'Cache-Control': 'public, max-age=300' });
    }
    try {
      const clauses: string[] = [];
      if (modeRaw && ['metro', 'rail', 'bus', 'tram'].includes(modeRaw)) clauses.push(`transportmode='${modeRaw}'`);
      const safeQ = qRaw.replace(/["'\\]/g, '').trim();
      if (safeQ) clauses.push(`search(name_line, "${safeQ}") OR search(shortname_groupoflines, "${safeQ}")`);
      const params = new URLSearchParams({ limit: String(limit) });
      if (clauses.length > 0) params.set('where', clauses.join(' AND '));
      const up = await fetch(`https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/referentiel-des-lignes/records?${params.toString()}`, {
        signal: AbortSignal.timeout(9000), headers: hdrs,
      });
      if (!up.ok) throw new Error(`IDFM HTTP ${up.status}`);
      const raw: any = await up.json();
      const lines = (Array.isArray(raw?.results) ? raw.results : []).map((r: any) => ({
        id: r.id_line,
        lineRef: r.id_line ? `STIF:Line::${r.id_line}:` : '',
        code: r.shortname_line || r.name_line,
        name: r.name_line,
        routeLabel: r.shortname_groupoflines || '',
        mode: r.transportmode || 'bus',
        operator: r.operatorname || '',
        network: r.networkname || '',
        color: r.colourweb_hexa ? `#${String(r.colourweb_hexa).replace(/^#/, '')}` : '#38bdf8',
        textColor: r.textcolourweb_hexa ? `#${String(r.textcolourweb_hexa).replace(/^#/, '')}` : '#ffffff',
        accessible: r.accessibility === 'true' || r.accessibility === true,
      }));
      const payload = { source: 'IDFM Open Data (Référentiel des lignes)', totalCount: raw?.total_count || lines.length, lines };
      memCache.set(cKey, { fetchedAt: Date.now(), payload });
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'public, max-age=300' });
    } catch {
      if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
      return workerJson(request, buildCorsHeaders, { error: 'Référentiel lignes IDFM indisponible' }, 502);
    }
  }

  if (path === '/api/transit/idfm-public/stops') {
    const qRaw = String(url.searchParams.get('q') || '').trim().slice(0, 60);
    const limit = Math.max(1, Math.min(30, parseInt(String(url.searchParams.get('limit') || '15'), 10) || 15));
    const safeQ = qRaw.replace(/["'\\]/g, '').trim();
    const cKey = `idfmstops:${normalizeTransitText(safeQ)}:${limit}`;
    const cached = memCache.get(cKey);
    if (cached && Date.now() - cached.fetchedAt < 300_000) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, { 'Cache-Control': 'public, max-age=300' });
    }
    try {
      const params = new URLSearchParams({ limit: String(limit) });
      if (safeQ) params.set('where', `search(zdaname, "${safeQ}") OR search(zdatown, "${safeQ}")`);
      const up = await fetch(`https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/zones-d-arrets/records?${params.toString()}`, {
        signal: AbortSignal.timeout(9000), headers: hdrs,
      });
      if (!up.ok) throw new Error(`IDFM Stops HTTP ${up.status}`);
      const raw: any = await up.json();
      const stops = (Array.isArray(raw?.results) ? raw.results : []).map((r: any) => ({
        id: r.zdaid,
        stopRef: r.zdaid ? `STIF:StopArea:SP:${r.zdaid}:` : '',
        name: r.zdaname || '',
        town: r.zdatown || '',
        type: r.zdatype || '',
      }));
      const payload = { source: 'IDFM Open Data (Zones d’arrêts)', totalCount: raw?.total_count || stops.length, stops };
      memCache.set(cKey, { fetchedAt: Date.now(), payload });
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'public, max-age=300' });
    } catch {
      if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
      return workerJson(request, buildCorsHeaders, { error: 'Référentiel arrêts IDFM indisponible' }, 502);
    }
  }

  // 11. IDFM PUBLIC: LOCAL NETWORK (TRACES + GAIRES + BUS STOPS)
  if (path === '/api/transit/idfm-public/idf-network') {
    const lat = Number.isFinite(Number(url.searchParams.get('lat'))) ? Number(url.searchParams.get('lat')) : 48.8566;
    const lon = Number.isFinite(Number(url.searchParams.get('lon'))) ? Number(url.searchParams.get('lon')) : 2.3522;
    const clampedLat = Math.max(48.0, Math.min(49.4, lat));
    const clampedLon = Math.max(1.3, Math.min(3.6, lon));
    const isFull = url.searchParams.get('full') === '1';
    const radiusKm = Math.max(1.5, Math.min(10, Number(url.searchParams.get('radiusKm')) || 3.5));
    const cacheKey = isFull
      ? `idfnet:full:${clampedLat.toFixed(2)}:${clampedLon.toFixed(2)}`
      : `idfnet:local:${clampedLat.toFixed(2)}:${clampedLon.toFixed(2)}:${radiusKm.toFixed(1)}`;
    const now = Date.now();
    const cached = memCache.get(cacheKey);
    if (cached && now - cached.fetchedAt < 600_000) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, { 'Cache-Control': 'public, max-age=600' });
    }

    try {
      const pointWkt = `geom'POINT(${clampedLon.toFixed(5)} ${clampedLat.toFixed(5)})'`;
      let refRows: any[] = [];
      if (idfmRefCatalogCache && now - idfmRefCatalogCache.fetchedAt < 3_600_000) {
        refRows = idfmRefCatalogCache.rows;
      } else {
        const refUrl = `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/referentiel-des-lignes/records?limit=100&where=${encodeURIComponent("transportmode IN ('metro','rail','tram')")}`;
        const refJson: any = await fetch(refUrl, { signal: AbortSignal.timeout(9000), headers: hdrs }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        refRows = Array.isArray(refJson?.results) ? refJson.results : [];
        if (refRows.length > 0) idfmRefCatalogCache = { fetchedAt: now, rows: refRows };
      }

      const busRadius = Math.min(3.0, Math.max(1.2, radiusKm * 0.75));
      const tracesMetroUrl = isFull
        ? `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/traces-des-lignes-de-transport-en-commun-idfm/records?limit=20&where=${encodeURIComponent("route_type='Subway'")}`
        : `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/traces-des-lignes-de-transport-en-commun-idfm/records?limit=10&where=${encodeURIComponent(`route_type='Subway' AND within_distance(shape, ${pointWkt}, ${radiusKm.toFixed(1)}km)`)}`;
      const tracesRailUrl = isFull
        ? `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/traces-des-lignes-de-transport-en-commun-idfm/records?limit=70&where=${encodeURIComponent("route_type IN ('Rail','Tram')")}`
        : `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/traces-des-lignes-de-transport-en-commun-idfm/records?limit=10&where=${encodeURIComponent(`route_type IN ('Rail','Tram') AND within_distance(shape, ${pointWkt}, ${radiusKm.toFixed(1)}km)`)}`;
      const tracesBusUrl = `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/traces-des-lignes-de-transport-en-commun-idfm/records?limit=${isFull ? 20 : 35}&where=${encodeURIComponent(`route_type='Bus' AND NOT startswith(route_short_name,'N') AND within_distance(shape, ${pointWkt}, ${busRadius.toFixed(1)}km)`)}`;
      const garesLocalUrl = `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/emplacement-des-gares-idf/records?limit=${isFull ? 45 : 24}&where=${encodeURIComponent(`within_distance(geo_point_2d, ${pointWkt}, ${(isFull ? 25 : radiusKm).toFixed(1)}km)`)}`;
      const busStopsLocalUrl = `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/arrets-lignes/records?limit=100&where=${encodeURIComponent(`within_distance(pointgeo, ${pointWkt}, ${Math.min(2.6, radiusKm).toFixed(1)}km)`)}`;

      const [tracesMetroRes, tracesRailRes, tracesBusRes, garesLocalRes, busStopsRes] = await Promise.allSettled([
        fetch(tracesMetroUrl, { signal: AbortSignal.timeout(9000), headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
        fetch(tracesRailUrl, { signal: AbortSignal.timeout(9000), headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
        fetch(tracesBusUrl, { signal: AbortSignal.timeout(9000), headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
        fetch(garesLocalUrl, { signal: AbortSignal.timeout(9000), headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
        isFull
          ? Promise.resolve(null)
          : fetch(busStopsLocalUrl, { signal: AbortSignal.timeout(8000), headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
      ]);

      const clipPolylineOrdered = (rawCoords: any[], maxPts: number): [number, number][][] => {
        if (!Array.isArray(rawCoords) || rawCoords.length < 2) return [];
        if (isFull) {
          const pts = downsampleLineCoords(rawCoords, maxPts);
          return pts.length >= 2 ? [pts] : [];
        }
        const maxClipDist = radiusKm + 1.6;
        const subSegments: [number, number][][] = [];
        let current: [number, number][] = [];
        for (let i = 0; i < rawCoords.length; i++) {
          const p = rawCoords[i];
          const pLon = Number(p?.[0]);
          const pLat = Number(p?.[1]);
          if (!Number.isFinite(pLon) || !Number.isFinite(pLat)) continue;
          const d = haversineKm(clampedLat, clampedLon, pLat, pLon);
          if (d <= maxClipDist) {
            if (current.length === 0 && i > 0) {
              const prev = rawCoords[i - 1];
              if (Number.isFinite(Number(prev?.[0])) && Number.isFinite(Number(prev?.[1]))) {
                current.push([Number(prev[0]), Number(prev[1])]);
              }
            }
            current.push([pLon, pLat]);
          } else if (current.length > 0) {
            current.push([pLon, pLat]);
            if (current.length >= 2) subSegments.push(current);
            current = [];
          }
        }
        if (current.length >= 2) subSegments.push(current);
        return subSegments.sort((a, b) => b.length - a.length).slice(0, 2).map((seg) => downsampleLineCoords(seg, maxPts));
      };

      const traceMap = new Map<string, any>();
      const rawBusRowsInitial: any[] = tracesBusRes.status === 'fulfilled' && Array.isArray((tracesBusRes.value as any)?.results) ? (tracesBusRes.value as any).results : [];
      const rawBusStopsEarly: any[] = busStopsRes.status === 'fulfilled' && Array.isArray((busStopsRes.value as any)?.results) ? (busStopsRes.value as any).results : [];

      const stopPriorityLineRank = new Map<string, number>();
      const sortedNearbyBusStopRows = rawBusStopsEarly
        .filter((bs: any) => Number.isFinite(Number(bs?.stop_lat)) && Number.isFinite(Number(bs?.stop_lon)))
        .sort((a: any, b: any) =>
          haversineKm(clampedLat, clampedLon, Number(a.stop_lat), Number(a.stop_lon)) -
          haversineKm(clampedLat, clampedLon, Number(b.stop_lat), Number(b.stop_lon))
        );
      for (let i = 0; i < sortedNearbyBusStopRows.length; i++) {
        const bs = sortedNearbyBusStopRows[i];
        const lid = String(bs?.id || '').replace(/^IDFM:/i, '');
        if (lid && !stopPriorityLineRank.has(lid) && !/^N\d/i.test(String(bs?.shortname || ''))) {
          stopPriorityLineRank.set(lid, i);
        }
      }

      const fetchedBusIds = new Set(rawBusRowsInitial.map((r: any) => String(r?.route_id || '').replace(/^IDFM:/i, '')));
      const missingPriorityIds = !isFull
        ? Array.from(stopPriorityLineRank.keys()).filter((id) => /^C0\d+$/i.test(id) && !fetchedBusIds.has(id)).slice(0, 14)
        : [];
      let extraBusRows: any[] = [];
      if (missingPriorityIds.length > 0) {
        try {
          const inExpr = `route_id IN (${missingPriorityIds.map((id) => `'IDFM:${id}'`).join(',')})`;
          const extraJson: any = await fetch(
            `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/traces-des-lignes-de-transport-en-commun-idfm/records?limit=20&where=${encodeURIComponent(inExpr)}`,
            { signal: AbortSignal.timeout(7000), headers: hdrs }
          ).then((r) => (r.ok ? r.json() : null)).catch(() => null);
          if (Array.isArray(extraJson?.results)) extraBusRows = extraJson.results;
        } catch {}
      }

      const combinedBusRows = [...rawBusRowsInitial, ...extraBusRows];
      const allTraceRows = [
        ...(tracesMetroRes.status === 'fulfilled' && Array.isArray((tracesMetroRes.value as any)?.results) ? (tracesMetroRes.value as any).results : []),
        ...(tracesRailRes.status === 'fulfilled' && Array.isArray((tracesRailRes.value as any)?.results) ? (tracesRailRes.value as any).results : []),
        ...combinedBusRows,
      ];

      for (const tr of allTraceRows) {
        const rid = String(tr?.route_id || '').replace(/^IDFM:/i, '');
        if (!rid) continue;
        const geom = tr?.shape?.geometry;
        let segments: [number, number][][] = [];
        const localMaxPts = isFull ? 80 : 240;
        if (geom?.type === 'LineString' && Array.isArray(geom.coordinates)) {
          segments = clipPolylineOrdered(geom.coordinates, localMaxPts);
        } else if (geom?.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
          for (const branch of geom.coordinates.slice(0, isFull ? 4 : 6)) {
            segments.push(...clipPolylineOrdered(branch, localMaxPts));
          }
          segments = segments.sort((a, b) => b.length - a.length).slice(0, isFull ? 4 : 3);
        }
        traceMap.set(rid, {
          routeType: String(tr.route_type || ''),
          shortName: String(tr.route_short_name || ''),
          longName: String(tr.route_long_name || ''),
          color: tr.route_color ? `#${String(tr.route_color).replace(/^#/, '')}` : '',
          segments,
        });
      }

      const linesMap = new Map<string, any>();
      for (const r of refRows) {
        if (!r?.id_line) continue;
        const id = String(r.id_line);
        const trace = traceMap.get(id);
        if (!isFull && (!trace || !trace.segments.length)) continue;

        const rawMode = String(r.transportmode || '').toLowerCase();
        const subMode = String(r.transportsubmode || '').toLowerCase();
        const net = String(r.networkname || '');
        const code = String(r.shortname_line || r.name_line || id).trim();

        let mode: 'METRO' | 'RAIL' | 'TRAM' | 'BUS' = 'RAIL';
        if (rawMode === 'metro') mode = 'METRO';
        else if (rawMode === 'tram') mode = 'TRAM';
        else if (rawMode === 'bus') mode = 'BUS';
        else mode = 'RAIL';

        const isRer = normalizeTransitText(net).includes('rer') || ['A', 'B', 'C', 'D', 'E'].includes(code.toUpperCase());
        const isTransilien = normalizeTransitText(net).includes('transilien') || subMode.includes('suburban');
        const categoryLabel =
          mode === 'METRO' ? `Métro ${code}` :
          mode === 'TRAM' ? `Tram ${code}` :
          isRer ? `RER ${code}` :
          isTransilien ? `Transilien ${code}` :
          (normalizeTransitText(net) === normalizeTransitText(code) ? `Train ${code}` : `${net || 'Train'} ${code}`);

        linesMap.set(id, {
          id,
          lineRef: `STIF:Line::${id}:`,
          code: mode === 'RAIL' && isRer ? `RER ${code}` : mode === 'METRO' && !code.startsWith('M') ? `M${code}` : code,
          rawCode: code,
          name: categoryLabel,
          shortRoute: String(r.shortname_groupoflines || net || r.operatorname || 'Île-de-France'),
          mode,
          network: net || (mode === 'METRO' ? 'RATP Métro' : mode === 'TRAM' ? 'Tramway IDF' : 'SNCF / RER'),
          operator: String(r.operatorname || ''),
          color: r.colourweb_hexa ? `#${String(r.colourweb_hexa).replace(/^#/, '')}` : (trace?.color || '#38bdf8'),
          textColor: r.textcolourweb_hexa ? `#${String(r.textcolourweb_hexa).replace(/^#/, '')}` : '#ffffff',
          segments: trace?.segments || [],
        });
      }

      if (!isFull) {
        for (const [id, trace] of traceMap.entries()) {
          if (linesMap.has(id) || !trace.segments.length) continue;
          const rt = String(trace.routeType || '').toLowerCase();
          if (rt === 'bus') continue;
          const code = String(trace.shortName || id).trim();
          const mode: 'METRO' | 'RAIL' | 'TRAM' = rt === 'subway' ? 'METRO' : rt === 'tram' ? 'TRAM' : 'RAIL';
          const isRer = ['A', 'B', 'C', 'D', 'E'].includes(code.toUpperCase());
          linesMap.set(id, {
            id,
            lineRef: `STIF:Line::${id}:`,
            code: mode === 'RAIL' && isRer ? `RER ${code}` : mode === 'METRO' && !code.startsWith('M') ? `M${code}` : code,
            rawCode: code,
            name: mode === 'METRO' ? `Métro ${code}` : mode === 'TRAM' ? `Tram ${code}` : isRer ? `RER ${code}` : `Train ${code}`,
            shortRoute: String(trace.longName || 'Proximité'),
            mode,
            network: mode === 'METRO' ? 'RATP Métro' : mode === 'TRAM' ? 'Tramway IDF' : 'SNCF / RER',
            operator: '',
            color: trace.color || (mode === 'METRO' ? '#0ea5e9' : '#d946ef'),
            textColor: '#ffffff',
            segments: trace.segments,
          });
        }
      }

      const sortedBusTraces = combinedBusRows.slice().sort((a: any, b: any) => {
        const aNight = /^N\d/i.test(String(a?.route_short_name || '')) ? 1 : 0;
        const bNight = /^N\d/i.test(String(b?.route_short_name || '')) ? 1 : 0;
        if (aNight !== bNight) return aNight - bNight;
        const aId = String(a?.route_id || '').replace(/^IDFM:/i, '');
        const bId = String(b?.route_id || '').replace(/^IDFM:/i, '');
        const aRank = stopPriorityLineRank.has(aId) ? (stopPriorityLineRank.get(aId) as number) : 9999;
        const bRank = stopPriorityLineRank.has(bId) ? (stopPriorityLineRank.get(bId) as number) : 9999;
        return aRank - bRank;
      });
      for (const tr of sortedBusTraces) {
        const id = String(tr?.route_id || '').replace(/^IDFM:/i, '');
        if (!id || linesMap.has(id)) continue;
        const trace = traceMap.get(id);
        if (!trace || !trace.segments.length) continue;
        const code = String(tr.route_short_name || id).trim();
        linesMap.set(id, {
          id,
          lineRef: `STIF:Line::${id}:`,
          code: code.slice(0, 8),
          rawCode: code,
          name: `Bus ${code}${tr.route_long_name && tr.route_long_name !== code ? ` · ${tr.route_long_name}` : ''}`,
          shortRoute: String(tr.networkname || tr.operatorname || 'Bus local'),
          mode: 'BUS',
          network: String(tr.networkname || 'Bus IDF'),
          operator: String(tr.operatorname || ''),
          color: trace.color || '#facc15',
          textColor: '#090d16',
          segments: trace.segments,
        });
      }

      const stationsMap = new Map<string, any>();
      const rawGares: any[] = garesLocalRes.status === 'fulfilled' && Array.isArray((garesLocalRes.value as any)?.results) ? (garesLocalRes.value as any).results : [];
      for (const g of rawGares) {
        const pt = g?.geo_point_2d;
        const name = String(g?.nom_gares || g?.nom_zda || '').trim();
        if (!name || !pt || !Number.isFinite(Number(pt.lat)) || !Number.isFinite(Number(pt.lon))) continue;
        const zdcKey = String(g.id_ref_zdc || g.id_gares || normalizeTransitText(name));
        const gLat = Number(pt.lat);
        const gLon = Number(pt.lon);
        const lineBadge = String(g.res_com || g.indice_lig || '').trim();
        const modeRaw = normalizeTransitText(String(g.mode || ''));
        const kind = modeRaw.includes('metro') ? 'metro' : modeRaw.includes('tram') ? 'tram' : 'rail';
        const prev = stationsMap.get(zdcKey);
        if (prev) {
          if (lineBadge && !prev.lines.includes(lineBadge) && prev.lines.length < 6) prev.lines.push(lineBadge);
          if (kind === 'rail') prev.kind = 'rail';
        } else {
          stationsMap.set(zdcKey, {
            id: `IDF_${zdcKey}`,
            name,
            lat: gLat,
            lon: gLon,
            lines: lineBadge ? [lineBadge] : [],
            kind,
            stopRef: g.id_ref_zda ? `STIF:StopArea:SP:${g.id_ref_zda}:` : '',
            operator: String(g.exploitant || ''),
            principal: g.principal === '1' || g.principal === 1,
          });
        }
      }

      const rawBusStops: any[] = busStopsRes.status === 'fulfilled' && Array.isArray((busStopsRes.value as any)?.results) ? (busStopsRes.value as any).results : [];
      const arrIdToZdaId = new Map<string, string>();
      const rawArrIds = Array.from(
        new Set(rawBusStops.map((bs: any) => String(bs?.stop_id || '').replace(/^IDFM:/i, '').trim()).filter((s: string) => /^\d{3,10}$/.test(s)))
      ).slice(0, 75);
      if (rawArrIds.length > 0) {
        try {
          const arrWhere = `arrid IN (${rawArrIds.map((id) => `'${id}'`).join(',')})`;
          const arrRes: any = await fetch(
            `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/arrets/records?limit=100&where=${encodeURIComponent(arrWhere)}`,
            { signal: AbortSignal.timeout(6000), headers: hdrs }
          ).then((r) => (r.ok ? r.json() : null)).catch(() => null);
          if (Array.isArray(arrRes?.results)) {
            for (const ar of arrRes.results) {
              if (ar?.arrid && ar?.zdaid) arrIdToZdaId.set(String(ar.arrid), String(ar.zdaid));
            }
          }
        } catch {}
      }

      for (const bs of rawBusStops) {
        const name = String(bs?.stop_name || '').trim();
        const bLat = Number(bs?.stop_lat);
        const bLon = Number(bs?.stop_lon);
        if (!name || !Number.isFinite(bLat) || !Number.isFinite(bLon)) continue;
        const rawModeStr = normalizeTransitText(String(bs?.mode || 'bus'));
        const stopKind: 'bus' | 'metro' | 'rail' | 'tram' = rawModeStr.includes('rail')
          ? 'rail'
          : rawModeStr.includes('metro')
            ? 'metro'
            : rawModeStr.includes('tram')
              ? 'tram'
              : 'bus';
        const key = `${stopKind.toUpperCase()}_${normalizeTransitText(name)}`;
        const lineShort = String(bs?.shortname || '').trim();
        const lineId = String(bs?.id || '').replace(/^IDFM:/i, '');
        const rawArrId = String(bs?.stop_id || '').replace(/^IDFM:/i, '').trim();
        const resolvedZda = rawArrId ? arrIdToZdaId.get(rawArrId) : '';
        const computedStopRef = resolvedZda
          ? `STIF:StopArea:SP:${resolvedZda}:`
          : (/^\d{3,10}$/.test(rawArrId) ? `STIF:StopPoint:Q:${rawArrId}:` : '');
        const prev = stationsMap.get(key);
        if (prev) {
          if (!prev.stopRef && computedStopRef) prev.stopRef = computedStopRef;
          if (lineShort && !prev.lines.includes(lineShort) && prev.lines.length < 6) prev.lines.push(lineShort);
          if (lineId && Array.isArray(prev.lineIds) && !prev.lineIds.includes(lineId)) prev.lineIds.push(lineId);
        } else {
          const nearbySame = Array.from(stationsMap.values()).find(
            (s) => normalizeTransitText(s.name) === normalizeTransitText(name) && haversineKm(s.lat, s.lon, bLat, bLon) < 0.2
          );
          if (nearbySame) {
            if (!nearbySame.stopRef && computedStopRef) nearbySame.stopRef = computedStopRef;
            if (lineShort && !nearbySame.lines.includes(lineShort) && nearbySame.lines.length < 6) nearbySame.lines.push(lineShort);
            if (lineId) {
              if (!Array.isArray(nearbySame.lineIds)) nearbySame.lineIds = [];
              if (!nearbySame.lineIds.includes(lineId)) nearbySame.lineIds.push(lineId);
            }
          } else {
            stationsMap.set(key, {
              id: `IDF_BS_${String(bs.stop_id || key).replace(/[^a-zA-Z0-9_]/g, '')}`,
              name,
              lat: bLat,
              lon: bLon,
              lines: lineShort ? [lineShort] : ['Bus'],
              lineIds: lineId ? [lineId] : [],
              kind: stopKind,
              stopRef: computedStopRef,
              operator: String(bs.operator_name || ''),
              principal: false,
            });
          }
        }
      }

      const allLinesArr = Array.from(linesMap.values());
      const lines = isFull
        ? allLinesArr.slice(0, 160)
        : [
            ...allLinesArr.filter((l) => l.mode !== 'BUS').slice(0, 11),
            ...allLinesArr.filter((l) => l.mode === 'BUS').slice(0, 15),
          ];

      const activeLineIdSet = new Set(lines.map((l) => l.id));
      const activeLineCodeSet = new Set(lines.map((l) => normalizeTransitText(l.rawCode || l.code)));
      const isStopConnectedToActiveLine = (st: any) => {
        if (isFull) return true;
        const ids: string[] = Array.isArray(st.lineIds) ? st.lineIds : [];
        if (ids.some((id) => activeLineIdSet.has(id))) return true;
        const codes: string[] = Array.isArray(st.lines) ? st.lines : [];
        if (codes.some((c) => activeLineCodeSet.has(normalizeTransitText(c)))) return true;
        for (const l of lines) {
          const segs: any[] = Array.isArray(l.segments) ? l.segments : [];
          for (const seg of segs) {
            for (let i = 0; i < seg.length; i += 2) {
              if (haversineKm(st.lat, st.lon, Number(seg[i][1]), Number(seg[i][0])) <= 0.14) return true;
            }
          }
        }
        return false;
      };

      const stations = Array.from(stationsMap.values())
        .filter(isStopConnectedToActiveLine)
        .sort((a, b) => haversineKm(clampedLat, clampedLon, a.lat, a.lon) - haversineKm(clampedLat, clampedLon, b.lat, b.lon))
        .slice(0, isFull ? 40 : 75);

      const payload = {
        source: isFull ? 'IDFM Open Data (Référentiel complet IDF)' : `IDFM Open Data (Proximité ${radiusKm} km)`,
        radiusKm,
        isFull,
        updatedAt: new Date().toISOString(),
        counts: {
          totalLines: lines.length,
          metro: lines.filter((l) => l.mode === 'METRO').length,
          rail: lines.filter((l) => l.mode === 'RAIL').length,
          tram: lines.filter((l) => l.mode === 'TRAM').length,
          bus: lines.filter((l) => l.mode === 'BUS').length,
          stations: stations.length,
        },
        lines,
        stations,
      };
      memCache.set(cacheKey, { fetchedAt: now, payload });
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'public, max-age=600' });
    } catch {
      if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
      return workerJson(request, buildCorsHeaders, { error: 'Réseau Île-de-France indisponible' }, 502);
    }
  }

  // 12. NEARBY STOPS (NATIONAL SNCF)
  if (path === '/api/transit/nearby-stops') {
    const lat = Number(url.searchParams.get('lat'));
    const lon = Number(url.searchParams.get('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return workerJson(request, buildCorsHeaders, { error: 'Coordonnées lat/lon invalides' }, 400);
    }
    const radiusKm = Math.max(5, Math.min(50, parseInt(String(url.searchParams.get('radiusKm') || '25'), 10) || 25));
    const limit = Math.max(5, Math.min(40, parseInt(String(url.searchParams.get('limit') || '24'), 10) || 24));
    const cacheKey = `near:${lat.toFixed(2)}:${lon.toFixed(2)}:${radiusKm}:${limit}`;
    const cached = memCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < 300_000) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, { 'Cache-Control': 'public, max-age=300' });
    }
    try {
      const pointWkt = `geom'POINT(${lon.toFixed(5)} ${lat.toFixed(5)})'`;
      const garesParams = new URLSearchParams({ where: `within_distance(position_geographique, ${pointWkt}, ${radiusKm}km)`, limit: '60' });
      const listeParams = new URLSearchParams({ where: `voyageurs='O' AND within_distance(c_geo, ${pointWkt}, ${radiusKm}km)`, limit: '60' });
      const [garesRes, listeRes] = await Promise.allSettled([
        fetch(`https://data.sncf.com/api/explore/v2.1/catalog/datasets/gares-de-voyageurs/records?${garesParams.toString()}`, { signal: AbortSignal.timeout(8000), headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
        fetch(`https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/liste-des-gares/records?${listeParams.toString()}`, { signal: AbortSignal.timeout(8000), headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
      ]);
      const stopsMap = new Map<string, any>();
      const garesRows: any[] = garesRes.status === 'fulfilled' && Array.isArray((garesRes.value as any)?.results) ? (garesRes.value as any).results : [];
      for (const r of garesRows) {
        const coords = r?.position_geographique;
        if (!r?.nom || !coords || !Number.isFinite(Number(coords.lat)) || !Number.isFinite(Number(coords.lon))) continue;
        const sLat = Number(coords.lat);
        const sLon = Number(coords.lon);
        const normKey = normalizeTransitText(r.nom);
        stopsMap.set(normKey, {
          id: String(r.codes_uic || r.id || normKey),
          uic: String(r.codes_uic || ''),
          name: String(r.nom),
          shortCode: String(r.libellecourt || ''),
          segment: String(r.segment_drg || ''),
          lat: sLat,
          lon: sLon,
          distanceKm: Number(haversineKm(lat, lon, sLat, sLon).toFixed(2)),
          mode: 'rail',
          source: 'SNCF Gares de voyageurs',
        });
      }
      const listeRows: any[] = listeRes.status === 'fulfilled' && Array.isArray((listeRes.value as any)?.results) ? (listeRes.value as any).results : [];
      for (const r of listeRows) {
        const coords = r?.c_geo || r?.geo_point_2d;
        if (!r?.libelle || !coords || !Number.isFinite(Number(coords.lat)) || !Number.isFinite(Number(coords.lon))) continue;
        const normKey = normalizeTransitText(r.libelle);
        const existing = stopsMap.get(normKey);
        if (existing) {
          existing.commune = existing.commune || r.commune || '';
          existing.department = existing.department || r.departemen || '';
        } else {
          const sLat = Number(coords.lat);
          const sLon = Number(coords.lon);
          stopsMap.set(normKey, {
            id: String(r.code_uic || normKey),
            uic: String(r.code_uic || ''),
            name: String(r.libelle),
            commune: String(r.commune || ''),
            department: String(r.departemen || ''),
            segment: '',
            lat: sLat,
            lon: sLon,
            distanceKm: Number(haversineKm(lat, lon, sLat, sLon).toFixed(2)),
            mode: 'rail',
            source: 'SNCF Réseau Open Data',
          });
        }
      }
      const segWeight = (seg: string) => (seg === 'A' ? 0 : seg === 'B' ? 1 : seg === 'C' ? 2 : 3);
      const stops = Array.from(stopsMap.values())
        .sort((a, b) => (a.distanceKm + segWeight(a.segment) * 1.5) - (b.distanceKm + segWeight(b.segment) * 1.5))
        .slice(0, limit);
      const payload = { source: 'SNCF Open Data', center: { lat, lon, radiusKm }, totalCount: stops.length, stops };
      memCache.set(cacheKey, { fetchedAt: Date.now(), payload });
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'public, max-age=300' });
    } catch {
      if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
      return workerJson(request, buildCorsHeaders, { error: 'Référentiel gares nationales indisponible' }, 502);
    }
  }

  // 13. LINE STOPS (ORDERED STOPS ALONG ROUTE FOR 3D STOPS & LINE DIAGRAM)
  if (path === '/api/transit/line-stops') {
    const rawLineId = String(url.searchParams.get('lineId') || '').trim();
    if (!rawLineId || !/^[A-Za-z0-9:_-]{2,64}$/.test(rawLineId)) {
      return workerJson(request, buildCorsHeaders, { error: 'Paramètre lineId invalide' }, 400);
    }
    const aliasMap: Record<string, string> = {
      M1: 'C01371', M4: 'C01374', M14: 'C01384',
      RERA: 'C01742', RERB: 'C01743', RERD: 'C01728',
      B1: 'C01062', B24: 'C01065',
    };
    const cleanedId = rawLineId.replace(/^STIF:Line::/i, '').replace(/^IDFM:/i, '').replace(/:$/, '');
    const resolvedId = aliasMap[cleanedId.toUpperCase()] || cleanedId;
    const reqLat = Number.isFinite(Number(url.searchParams.get('lat'))) ? Number(url.searchParams.get('lat')) : null;
    const reqLon = Number.isFinite(Number(url.searchParams.get('lon'))) ? Number(url.searchParams.get('lon')) : null;
    const cKey = `linestops:${resolvedId}:${reqLat !== null ? reqLat.toFixed(2) : 'x'}:${reqLon !== null ? reqLon.toFixed(2) : 'x'}`;
    const cached = memCache.get(cKey);
    if (cached && Date.now() - cached.fetchedAt < 3_600_000) {
      return workerJson(request, buildCorsHeaders, cached.payload, 200, { 'Cache-Control': 'public, max-age=3600' });
    }

    try {
      if (resolvedId.startsWith('REG_') || !/^C0\d+$/i.test(resolvedId)) {
        const stops: any[] = [];
        if (reqLat !== null && reqLon !== null) {
          const pointWkt = `geom'POINT(${reqLon.toFixed(5)} ${reqLat.toFixed(5)})'`;
          const gJson: any = await fetch(
            `https://data.sncf.com/api/explore/v2.1/catalog/datasets/gares-de-voyageurs/records?where=${encodeURIComponent(`within_distance(position_geographique, ${pointWkt}, 35km)`)}&limit=20`,
            { signal: AbortSignal.timeout(7000), headers: hdrs }
          ).then((r) => (r.ok ? r.json() : null)).catch(() => null);
          const rows = Array.isArray(gJson?.results) ? gJson.results : [];
          rows.forEach((r: any, idx: number) => {
            const coords = r?.position_geographique;
            if (!r?.nom || !coords || !Number.isFinite(Number(coords.lat)) || !Number.isFinite(Number(coords.lon))) return;
            stops.push({
              id: String(r.codes_uic || r.id || `SNCF_${idx}`),
              stopRef: r.codes_uic ? `SNCF:${r.codes_uic}` : '',
              name: String(r.nom),
              lat: Number(coords.lat),
              lon: Number(coords.lon),
              kind: 'rail',
              mode: 'rail',
              principal: r.segment_drg === 'A' || r.segment_drg === 'B',
              order: idx,
              progress: rows.length > 1 ? idx / (rows.length - 1) : 0,
              lines: [],
            });
          });
        }
        const payload = { source: 'SNCF Open Data', lineId: rawLineId, resolvedId, isIndicativeOnly: true, directions: [], stops };
        memCache.set(cKey, { fetchedAt: Date.now(), payload });
        return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'public, max-age=3600' });
      }

      const whereLine = `id='IDFM:${resolvedId}'`;
      const traceWhere = `route_id='IDFM:${resolvedId}'`;
      const [page1Res, traceRes] = await Promise.allSettled([
        fetch(`https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/arrets-lignes/records?limit=100&where=${encodeURIComponent(whereLine)}`, { signal: AbortSignal.timeout(8500), headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
        fetch(`https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/traces-des-lignes-de-transport-en-commun-idfm/records?limit=5&where=${encodeURIComponent(traceWhere)}`, { signal: AbortSignal.timeout(8500), headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
      ]);
      const page1: any = page1Res.status === 'fulfilled' ? page1Res.value : null;
      let rawStopRows: any[] = Array.isArray(page1?.results) ? page1.results : [];
      if (Number(page1?.total_count || 0) > 100 && rawStopRows.length === 100) {
        const page2: any = await fetch(
          `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/arrets-lignes/records?limit=100&offset=100&where=${encodeURIComponent(whereLine)}`,
          { signal: AbortSignal.timeout(7000), headers: hdrs }
        ).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (Array.isArray(page2?.results)) rawStopRows = rawStopRows.concat(page2.results);
      }

      const arrIds = Array.from(new Set(rawStopRows.map((r: any) => String(r?.stop_id || '').replace(/^IDFM:/i, '').trim()).filter((s: string) => /^\d{3,10}$/.test(s)))).slice(0, 100);
      const arrToZda = new Map<string, string>();
      if (arrIds.length > 0) {
        const arrWhere = `arrid IN (${arrIds.map((id) => `'${id}'`).join(',')})`;
        const arrJson: any = await fetch(
          `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/arrets/records?limit=100&where=${encodeURIComponent(arrWhere)}`,
          { signal: AbortSignal.timeout(7000), headers: hdrs }
        ).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (Array.isArray(arrJson?.results)) {
          for (const ar of arrJson.results) {
            if (ar?.arrid && ar?.zdaid) arrToZda.set(String(ar.arrid), String(ar.zdaid));
          }
        }
      }

      const traceRow: any = traceRes.status === 'fulfilled' && Array.isArray((traceRes.value as any)?.results) ? (traceRes.value as any).results[0] : null;
      const geom = traceRow?.shape?.geometry;
      let backbone: [number, number][] = [];
      if (geom?.type === 'LineString' && Array.isArray(geom.coordinates)) {
        backbone = geom.coordinates.filter((c: any) => Array.isArray(c) && Number.isFinite(Number(c[0])) && Number.isFinite(Number(c[1])));
      } else if (geom?.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
        for (const branch of geom.coordinates) {
          if (Array.isArray(branch) && branch.length > backbone.length) backbone = branch;
        }
      }

      const cumKm: number[] = [0];
      for (let i = 1; i < backbone.length; i++) {
        cumKm.push(cumKm[i - 1] + haversineKm(Number(backbone[i - 1][1]), Number(backbone[i - 1][0]), Number(backbone[i][1]), Number(backbone[i][0])));
      }
      const totalKm = Math.max(0.1, cumKm[cumKm.length - 1] || 0.1);

      const dedupedByName = new Map<string, any>();
      for (const r of rawStopRows) {
        const name = String(r?.stop_name || '').trim();
        const sLat = Number(r?.stop_lat);
        const sLon = Number(r?.stop_lon);
        if (!name || !Number.isFinite(sLat) || !Number.isFinite(sLon)) continue;
        const modeStr = normalizeTransitText(String(r?.mode || 'bus'));
        const kind: 'bus' | 'metro' | 'rail' | 'tram' = modeStr.includes('rail')
          ? 'rail'
          : modeStr.includes('metro')
            ? 'metro'
            : modeStr.includes('tram')
              ? 'tram'
              : 'bus';
        const rawArrId = String(r?.stop_id || '').replace(/^IDFM:/i, '').trim();
        const zdaId = rawArrId ? arrToZda.get(rawArrId) : '';
        const stopRef = zdaId
          ? `STIF:StopArea:SP:${zdaId}:`
          : (/^\d{3,10}$/.test(rawArrId) ? `STIF:StopPoint:Q:${rawArrId}:` : '');
        let progress = 0;
        if (backbone.length >= 2) {
          let bestDist = Infinity;
          let bestIdx = 0;
          for (let i = 0; i < backbone.length; i++) {
            const d = haversineKm(sLat, sLon, Number(backbone[i][1]), Number(backbone[i][0]));
            if (d < bestDist) { bestDist = d; bestIdx = i; }
          }
          progress = Math.max(0, Math.min(1, (cumKm[bestIdx] || 0) / totalKm));
        }
        const key = normalizeTransitText(name);
        if (!dedupedByName.has(key)) {
          dedupedByName.set(key, {
            id: `IDF_LS_${resolvedId}_${rawArrId || key}`,
            stopRef,
            name,
            town: String(r?.nom_commune || ''),
            lat: sLat,
            lon: sLon,
            kind,
            mode: modeStr || kind,
            principal: kind !== 'bus' || Boolean(zdaId && (r?.shortname || '').length > 0 && /gare|mairie|station|place|centre/i.test(name)),
            progress,
            lines: r?.shortname ? [String(r.shortname)] : [],
            lineIds: [resolvedId],
          });
        }
      }

      const orderedStops = Array.from(dedupedByName.values())
        .sort((a, b) => a.progress - b.progress)
        .map((st, idx, arr) => ({ ...st, order: idx, principal: st.principal || idx === 0 || idx === arr.length - 1 || idx % 5 === 0 }));
      const firstName = orderedStops[0]?.name || 'Départ';
      const lastName = orderedStops[orderedStops.length - 1]?.name || 'Terminus';
      const payload = {
        source: 'IDFM Open Data (Arrêts de lignes & Tracés)',
        lineId: rawLineId,
        resolvedId,
        directions: orderedStops.length >= 2
          ? [
              { id: '0', label: `${firstName} → ${lastName}`, stops: orderedStops },
              { id: '1', label: `${lastName} → ${firstName}`, stops: orderedStops.slice().reverse() },
            ]
          : [{ id: '0', label: firstName, stops: orderedStops }],
        stops: orderedStops,
      };
      memCache.set(cKey, { fetchedAt: Date.now(), payload });
      return workerJson(request, buildCorsHeaders, payload, 200, { 'Cache-Control': 'public, max-age=3600' });
    } catch {
      if (cached) return workerJson(request, buildCorsHeaders, cached.payload, 200);
      return workerJson(request, buildCorsHeaders, { error: 'Arrêts de la ligne indisponibles' }, 502);
    }
  }

  // 16. JOURNEY DETAIL + REAL IDFM STATION CROWDING (mirrors server.ts)
  if (path === '/api/transit/journey-detail') {
    const stationRaw = String(url.searchParams.get('station') || '').trim().slice(0, 80);
    const lineRaw = String(url.searchParams.get('line') || '').trim().slice(0, 40);
    const trainNumberRaw = String(url.searchParams.get('trainNumber') || '').trim().slice(0, 40);
    const destRaw = String(url.searchParams.get('destination') || '').trim().slice(0, 80);
    const regionRaw = String(url.searchParams.get('region') || '').trim().toLowerCase();

    let journey: any = null;
    try {
      const et = await getMobiliteFranceEstimatedCalls();
      const tnNorm = normalizeTransitText(trainNumberRaw);
      const destNorm = normalizeTransitText(destRaw);
      const numMatch = trainNumberRaw.match(/\d{4,6}/)?.[0] || '';
      if (tnNorm || numMatch) {
        const matchedCalls = et.calls.filter((c) => {
          const cTn = normalizeTransitText(c.trainNumber);
          if (!cTn) return false;
          const tnHit = (tnNorm && cTn === tnNorm) || (numMatch && cTn.includes(numMatch));
          if (!tnHit) return false;
          if (destNorm && normalizeTransitText(c.destination).includes(destNorm)) return true;
          return true;
        });
        if (matchedCalls.length > 0) {
          matchedCalls.sort((a, b) => a.expectedMs - b.expectedMs);
          const first = matchedCalls[0];
          const nowMs = Date.now();
          journey = {
            trainNumber: first.trainNumber,
            line: first.line,
            mode: first.mode,
            origin: first.origin,
            destination: first.destination,
            stops: matchedCalls.slice(0, 30).map((c) => ({
              station: c.station,
              aimedTime: c.aimedTime,
              expectedTime: c.expectedTime,
              delayMinutes: c.delayMinutes,
              platform: c.platform,
              status: c.status,
              passed: c.expectedMs < nowMs - 30_000,
            })),
          };
        }
      }
    } catch {}

    // Real IDFM hourly validation share strictly for Île-de-France stations (cached 6h)
    let stationCrowding: any = null;
    if (stationRaw && regionRaw !== 'fr') {
      try {
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Europe/Paris',
          weekday: 'short',
          hour: '2-digit',
          hourCycle: 'h23',
        }).formatToParts(new Date());
        const hrPart = parts.find((p) => p.type === 'hour')?.value || '12';
        const wdPart = (parts.find((p) => p.type === 'weekday')?.value || 'Mon').toLowerCase();
        const hr = Math.max(0, Math.min(23, parseInt(hrPart, 10) || 0));
        const catJour = wdPart.startsWith('sun') ? 'DIJFP' : (wdPart.startsWith('sat') ? 'SAHV' : 'JOHV');
        const trnc = `${hr}H-${hr + 1}H`;
        const cleanSt = stationRaw
          .replace(/\b(?:gare\s+de\s+|gare\s+du\s+|gare\s+des\s+|gare\s+d'|gare\s+)/gi, '')
          .replace(/["\\]/g, '')
          .trim()
          .slice(0, 50);
        const cKey = `crowd:${normalizeTransitText(cleanSt)}|${catJour}|${trnc}`;
        const cachedCrowd = memCache.get(cKey);
        if (cachedCrowd && Date.now() - cachedCrowd.fetchedAt < 21_600_000) {
          stationCrowding = cachedCrowd.payload;
        } else if (cleanSt.length >= 3) {
          const where = `search(libelle_arret,"${cleanSt}") AND cat_jour="${catJour}" AND trnc_horr_60="${trnc}"`;
          const crowdUrl = `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/validations-reseau-ferre-profils-horaires-par-jour-type-1er-trimestre/records?limit=3&where=${encodeURIComponent(where)}`;
          const r = await fetch(crowdUrl, { signal: AbortSignal.timeout(5500), headers: hdrs });
          if (r.ok) {
            const d: any = await r.json();
            const rec = Array.isArray(d?.results) && d.results[0];
            if (rec && Number.isFinite(Number(rec.pourcentage_validations))) {
              const pct = Number(rec.pourcentage_validations);
              const level = pct >= 10 ? 'Forte affluence (heure de pointe)' : pct >= 6 ? 'Affluence soutenue' : pct >= 3 ? 'Affluence modérée' : 'Calme';
              const dayLabel = catJour === 'DIJFP' ? 'Dimanche / JF' : (catJour === 'SAHV' ? 'Samedi' : 'Semaine');
              stationCrowding = {
                stationLabel: rec.libelle_arret || cleanSt,
                slot: trnc,
                dayType: dayLabel,
                sharePercent: Number(pct.toFixed(2)),
                level,
              };
            }
          }
          if (memCache.size > 400) memCache.clear();
          memCache.set(cKey, { fetchedAt: Date.now(), payload: stationCrowding });
        }
      } catch {}
    }

    let alerts: any[] = [];
    try {
      const sx = await getMobiliteFranceSituations();
      const terms = [normalizeTransitText(lineRaw), normalizeTransitText(trainNumberRaw)].filter((t) => t.length >= 2);
      if (terms.length) {
        alerts = sx.situations
          .filter((s) => terms.some((t) => s.searchTextNorm.includes(t)))
          .slice(0, 4)
          .map((s) => ({ id: s.id, severity: s.severity, summary: s.summary, detail: s.detail }));
      }
    } catch {}

    return workerJson(request, buildCorsHeaders, {
      journey,
      stationCrowding,
      alerts,
    }, 200, { 'Cache-Control': 'public, max-age=30' });
  }

  return null;
}
