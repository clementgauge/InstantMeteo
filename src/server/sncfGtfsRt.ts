import fs from 'fs';
import path from 'path';

export interface SncfGtfsRtCall {
  station: string;
  stationNorm: string;
  uic: string;
  line: string;
  lineNorm: string;
  mode: string;
  railSubmode: string;
  origin: string;
  destination: string;
  trainNumber: string;
  journeyRef: string;
  operatorRef: string;
  monitored: boolean;
  aimedTime: string;
  expectedTime: string;
  expectedMs: number;
  delayMinutes: number;
  platform: string;
  status: string;
  cancelled: boolean;
}

export interface SncfGtfsRtJourneyStop {
  station: string;
  uic: string;
  aimedTime: string;
  expectedTime: string;
  delayMinutes: number;
  platform: string;
  status: string;
  passed: boolean;
}

export interface SncfGtfsRtJourney {
  journeyRef: string;
  trainNumber: string;
  line: string;
  mode: string;
  railSubmode: string;
  origin: string;
  destination: string;
  operatorRef: string;
  monitored: boolean;
  dataSource: string;
  cancelled: boolean;
  stops: SncfGtfsRtJourneyStop[];
}

export interface SncfGtfsRtAlert {
  id: string;
  participant: string;
  severity: 'severe' | 'warning' | 'normal';
  cause: string;
  effect: string;
  summary: string;
  detail: string;
  startTime: string;
  endTime: string;
  trainNumbers: string[];
  routeIds: string[];
  stopUics: string[];
  searchTextNorm: string;
}

interface WireField {
  fn: number;
  wt: number;
  val: bigint | Buffer;
}

const ALERTS_FILENAME = 'sncf-gtfs-rt-service-alerts';
const TRIP_UPDATES_FILENAME = 'sncf-gtfs-rt-trip-updates';
const UIC_CACHE_FILE = '/tmp/sncf_uic_stations_cache.json';

function normalizeText(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function readVarint(buf: Buffer, pos: number): { val: bigint; pos: number } {
  let result = 0n;
  let shift = 0n;
  let p = pos;
  while (p < buf.length) {
    const b = buf[p++];
    result |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return { val: result, pos: p };
    }
    shift += 7n;
    if (shift > 70n) {
      throw new Error('Protobuf varint overflow');
    }
  }
  throw new Error('Unexpected EOF reading protobuf varint');
}

function parseProtoMessage(buf: Buffer, start = 0, end = buf.length): WireField[] {
  const fields: WireField[] = [];
  let pos = start;
  while (pos < end) {
    const tag = readVarint(buf, pos);
    pos = tag.pos;
    const fn = Number(tag.val >> 3n);
    const wt = Number(tag.val & 7n);
    if (wt === 0) {
      const v = readVarint(buf, pos);
      pos = v.pos;
      fields.push({ fn, wt, val: v.val });
    } else if (wt === 1) {
      if (pos + 8 > end) break;
      fields.push({ fn, wt, val: buf.subarray(pos, pos + 8) });
      pos += 8;
    } else if (wt === 2) {
      const lenRes = readVarint(buf, pos);
      pos = lenRes.pos;
      const len = Number(lenRes.val);
      if (len < 0 || pos + len > end) break;
      fields.push({ fn, wt, val: buf.subarray(pos, pos + len) });
      pos += len;
    } else if (wt === 5) {
      if (pos + 4 > end) break;
      fields.push({ fn, wt, val: buf.subarray(pos, pos + 4) });
      pos += 4;
    } else {
      throw new Error(`Unsupported protobuf wire type ${wt} at offset ${pos}`);
    }
  }
  return fields;
}

function getBytesField(fields: WireField[], fn: number): Buffer | null {
  const f = fields.find((x) => x.fn === fn && x.wt === 2);
  return f ? (f.val as Buffer) : null;
}

function getStringField(fields: WireField[], fn: number): string {
  const b = getBytesField(fields, fn);
  return b ? b.toString('utf8') : '';
}

function getInt32Field(fields: WireField[], fn: number): number | null {
  const f = fields.find((x) => x.fn === fn && x.wt === 0);
  if (!f) return null;
  return Number(BigInt.asIntN(32, f.val as bigint));
}

function getUint64Field(fields: WireField[], fn: number): number | null {
  const f = fields.find((x) => x.fn === fn && x.wt === 0);
  if (!f) return null;
  return Number(BigInt.asUintN(64, f.val as bigint));
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripHtml(input: string): string {
  if (!input) return '';
  return decodeHtmlEntities(
    input
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|div|li|tr|h[1-6])\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function pickFrenchTranslation(tsBuf: Buffer | null): string {
  if (!tsBuf) return '';
  const tsFields = parseProtoMessage(tsBuf);
  let fallback = '';
  let untagged = '';
  for (const f of tsFields) {
    if (f.fn !== 1 || f.wt !== 2) continue;
    const tf = parseProtoMessage(f.val as Buffer);
    const text = getStringField(tf, 1);
    const lang = getStringField(tf, 2).trim().toLowerCase();
    if (!text) continue;
    if (lang === 'fr' || lang.startsWith('fr-')) {
      return text;
    }
    if (!lang && !untagged) untagged = text;
    if (!fallback) fallback = text;
  }
  return untagged || fallback;
}

const CAUSE_LABELS: Record<number, string> = {
  1: 'Cause indéterminée',
  2: 'Autre cause',
  3: 'Problème technique',
  4: 'Grève',
  5: 'Manifestation',
  6: 'Accident',
  7: 'Jour férié',
  8: 'Conditions météo',
  9: 'Travaux / maintenance',
  10: 'Incident police',
  11: 'Urgence médicale',
  12: 'Incendie / fumée',
};

const EFFECT_LABELS: Record<number, string> = {
  1: 'Interruption',
  2: 'Service réduit',
  3: 'Retards importants',
  4: 'Déviation',
  5: 'Service supplémentaire',
  6: 'Service modifié',
  7: 'Autre impact',
  8: 'Information trafic',
  9: 'Arrêt déplacé',
};

function effectToSeverity(effect: number): 'severe' | 'warning' | 'normal' {
  if (effect === 1) return 'severe';
  if (effect === 2 || effect === 3 || effect === 4 || effect === 6 || effect === 9) return 'warning';
  return 'normal';
}

function mapSncfModeFromTripId(tripId: string, stopPrefix: string): { line: string; mode: string; railSubmode: string } {
  const tokenMatch = tripId.match(/_F:([^:]+):/);
  const token = (tokenMatch ? tokenMatch[1] : '').toUpperCase();
  const pLow = stopPrefix.toLowerCase();

  if (token === 'OUI' || pLow.includes('inoui')) {
    return { line: 'TGV INOUI', mode: 'rail', railSubmode: 'highSpeedRail' };
  }
  if (token === 'OGO' || pLow.includes('ouigo')) {
    return { line: 'OUIGO', mode: 'rail', railSubmode: 'highSpeedRail' };
  }
  if (token === 'LYR' || pLow.includes('lyria')) {
    return { line: 'Lyria', mode: 'rail', railSubmode: 'highSpeedRail' };
  }
  if (token === 'ICE' || pLow.includes('ice')) {
    return { line: 'ICE', mode: 'rail', railSubmode: 'highSpeedRail' };
  }
  if (token === 'ICN' || pLow.includes('nuit')) {
    return { line: 'Intercités de nuit', mode: 'rail', railSubmode: 'interregionalRail' };
  }
  if (token === 'IC' || pLow.includes('intercites')) {
    return { line: 'Intercités', mode: 'rail', railSubmode: 'interregionalRail' };
  }
  if (pLow.includes('car ter')) {
    return { line: 'Car TER', mode: 'bus', railSubmode: 'replacementBus' };
  }
  if (token === 'TER' || pLow.includes('ter')) {
    return { line: 'TER', mode: 'rail', railSubmode: 'regionalRail' };
  }
  if (token === 'TT' || pLow.includes('tramtrain')) {
    return { line: 'Tram-Train', mode: 'tram', railSubmode: 'tramTrain' };
  }
  if (token === 'NAV' || pLow.includes('navette')) {
    return { line: 'Navette', mode: 'rail', railSubmode: 'shuttle' };
  }
  return { line: 'SNCF', mode: 'rail', railSubmode: 'regionalRail' };
}

function parseTripIdMeta(tripId: string): { trainNumber: string; originUic: string; destUic: string } {
  const trainMatch = tripId.match(/^OCESN(\d+)/i);
  const trainNumber = trainMatch ? trainMatch[1] : '';
  const uicMatch = tripId.match(/::(\d{8}):(\d{8}):/);
  return {
    trainNumber,
    originUic: uicMatch ? uicMatch[1] : '',
    destUic: uicMatch ? uicMatch[2] : '',
  };
}

function parseStopPointId(stopId: string): { prefix: string; uic: string } {
  const m = stopId.match(/^StopPoint:([^-]+)-(\d{7,8})/i);
  if (m) {
    return { prefix: m[1].trim(), uic: m[2] };
  }
  const anyUic = stopId.match(/(\d{8})/);
  return { prefix: '', uic: anyUic ? anyUic[1] : '' };
}

function formatTripStartIso(startDate: string, startTime: string): string {
  if (!/^\d{8}$/.test(startDate) || !/^\d{2}:\d{2}:\d{2}$/.test(startTime)) return '';
  return `${startDate.slice(0, 4)}-${startDate.slice(4, 6)}-${startDate.slice(6, 8)}T${startTime}`;
}

let uicMapCache: { fetchedAt: number; map: Map<string, string> } | null = null;
let uicMapInflight: Promise<Map<string, string>> | null = null;

async function getUicStationNameMap(): Promise<Map<string, string>> {
  const now = Date.now();
  if (uicMapCache && now - uicMapCache.fetchedAt < 24 * 3600_000 && uicMapCache.map.size > 500) {
    return uicMapCache.map;
  }
  if (uicMapInflight) return uicMapInflight;

  uicMapInflight = (async () => {
    const map = new Map<string, string>();
    // 1. Load disk cache first if fresh
    try {
      if (fs.existsSync(UIC_CACHE_FILE)) {
        const stat = fs.statSync(UIC_CACHE_FILE);
        if (now - stat.mtimeMs < 24 * 3600_000) {
          const obj = JSON.parse(fs.readFileSync(UIC_CACHE_FILE, 'utf8'));
          if (obj && typeof obj === 'object') {
            for (const [k, v] of Object.entries(obj)) {
              if (typeof v === 'string' && v.trim()) map.set(k, v.trim());
            }
          }
          if (map.size > 500) {
            uicMapCache = { fetchedAt: stat.mtimeMs, map };
            return map;
          }
        }
      }
    } catch {}

    // 2. Fetch real SNCF station directories (gares-de-voyageurs + liste-des-gares)
    const [gvRes, lgRes] = await Promise.allSettled([
      fetch('https://data.sncf.com/api/explore/v2.1/catalog/datasets/gares-de-voyageurs/exports/json?select=codes_uic,nom', {
        signal: AbortSignal.timeout(12_000),
        headers: { 'User-Agent': 'InstantMeteo-Transports/1.0' },
      }),
      fetch('https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/liste-des-gares/exports/json?select=code_uic,libelle', {
        signal: AbortSignal.timeout(12_000),
        headers: { 'User-Agent': 'InstantMeteo-Transports/1.0' },
      }),
    ]);

    if (gvRes.status === 'fulfilled' && gvRes.value.ok) {
      try {
        const rows = (await gvRes.value.json()) as Array<{ codes_uic?: string; nom?: string }>;
        for (const r of rows) {
          const code = String(r.codes_uic || '').trim();
          const name = String(r.nom || '').trim();
          if (code && name) map.set(code, name);
        }
      } catch {}
    }

    if (lgRes.status === 'fulfilled' && lgRes.value.ok) {
      try {
        const rows = (await lgRes.value.json()) as Array<{ code_uic?: string; libelle?: string }>;
        for (const r of rows) {
          const code = String(r.code_uic || '').trim();
          const name = String(r.libelle || '').trim();
          if (code && name && !map.has(code)) map.set(code, name);
        }
      } catch {}
    }

    if (map.size > 0) {
      uicMapCache = { fetchedAt: Date.now(), map };
      try {
        fs.writeFileSync(UIC_CACHE_FILE, JSON.stringify(Object.fromEntries(map.entries())), 'utf8');
      } catch {}
    } else if (uicMapCache) {
      return uicMapCache.map;
    }
    return map;
  })().finally(() => {
    uicMapInflight = null;
  });

  return uicMapInflight;
}

interface ParsedAlertsState {
  sig: string;
  feedTimestampMs: number;
  updatedAt: string;
  alerts: SncfGtfsRtAlert[];
}

interface ParsedTripUpdatesState {
  sig: string;
  uicCount: number;
  feedTimestampMs: number;
  updatedAt: string;
  tripCount: number;
  delayedCount: number;
  canceledCount: number;
  calls: SncfGtfsRtCall[];
  journeysByRef: Map<string, SncfGtfsRtJourney>;
  journeysByTrain: Map<string, SncfGtfsRtJourney>;
}

let cachedAlerts: ParsedAlertsState | null = null;
let cachedTripUpdates: ParsedTripUpdatesState | null = null;

function resolveFeedFilePath(filename: string): string | null {
  const candidate = path.join(process.cwd(), filename);
  return fs.existsSync(candidate) ? candidate : null;
}

function fileSignature(filePath: string): string {
  const st = fs.statSync(filePath);
  return `${Math.round(st.mtimeMs)}:${st.size}`;
}

export async function loadSncfGtfsRtAlerts(): Promise<ParsedAlertsState | null> {
  const filePath = resolveFeedFilePath(ALERTS_FILENAME);
  if (!filePath) return null;

  const sig = fileSignature(filePath);
  if (cachedAlerts && cachedAlerts.sig === sig) {
    return cachedAlerts;
  }

  const uicMap = await getUicStationNameMap().catch(() => new Map<string, string>());
  const buf = fs.readFileSync(filePath);
  const top = parseProtoMessage(buf);
  const headerBuf = getBytesField(top, 1);
  const headerFields = headerBuf ? parseProtoMessage(headerBuf) : [];
  const tsSec = getUint64Field(headerFields, 3) || Math.floor(Date.now() / 1000);
  const feedTimestampMs = tsSec * 1000;
  const alerts: SncfGtfsRtAlert[] = [];

  for (const field of top) {
    if (field.fn !== 2 || field.wt !== 2) continue;
    const entityFields = parseProtoMessage(field.val as Buffer);
    const id = getStringField(entityFields, 1) || `gtfs-alert-${alerts.length + 1}`;
    const alertBuf = getBytesField(entityFields, 5);
    if (!alertBuf) continue;
    const af = parseProtoMessage(alertBuf);

    const headerTxt = stripHtml(pickFrenchTranslation(getBytesField(af, 10)));
    const descTxt = stripHtml(pickFrenchTranslation(getBytesField(af, 11)));
    if (!headerTxt && !descTxt) continue;

    const causeNum = getInt32Field(af, 6) || 0;
    const effectNum = getInt32Field(af, 7) || 8;
    const cause = CAUSE_LABELS[causeNum] || '';
    const effect = EFFECT_LABELS[effectNum] || 'Information trafic';
    const severity = effectToSeverity(effectNum);

    // Active period (take earliest start and latest end if multiple)
    let startSec = 0;
    let endSec = 0;
    for (const pf of af) {
      if (pf.fn !== 1 || pf.wt !== 2) continue;
      const tr = parseProtoMessage(pf.val as Buffer);
      const s = getUint64Field(tr, 1) || 0;
      const e = getUint64Field(tr, 2) || 0;
      if (s && (!startSec || s < startSec)) startSec = s;
      if (e && e > endSec) endSec = e;
    }

    const trainSet = new Set<string>();
    const routeSet = new Set<string>();
    const uicSet = new Set<string>();
    const stopNameSet = new Set<string>();

    for (const ef of af) {
      if (ef.fn !== 5 || ef.wt !== 2) continue;
      const ief = parseProtoMessage(ef.val as Buffer);
      const routeId = getStringField(ief, 2);
      if (routeId) routeSet.add(routeId);
      const stopId = getStringField(ief, 5);
      if (stopId) {
        const sp = parseStopPointId(stopId);
        if (sp.uic) {
          uicSet.add(sp.uic);
          const sName = uicMap.get(sp.uic);
          if (sName) stopNameSet.add(sName);
        }
      }
      const tripBuf = getBytesField(ief, 4);
      if (tripBuf) {
        const tf = parseProtoMessage(tripBuf);
        const tid = getStringField(tf, 1);
        const tm = tid.match(/^OCESN(\d+)/i);
        if (tm) trainSet.add(tm[1]);
        const trRoute = getStringField(tf, 5);
        if (trRoute) routeSet.add(trRoute);
      }
    }

    const trainNumbers = Array.from(trainSet).slice(0, 60);
    const routeIds = Array.from(routeSet).slice(0, 40);
    const stopUics = Array.from(uicSet).slice(0, 40);
    const stopNames = Array.from(stopNameSet).slice(0, 40);

    const searchRaw = [
      headerTxt,
      descTxt,
      cause,
      effect,
      'sncf',
      ...stopNames,
      ...trainNumbers.slice(0, 30),
      ...routeIds.slice(0, 15),
    ].join(' ');

    alerts.push({
      id,
      participant: 'SNCF (GTFS-RT)',
      severity,
      cause,
      effect,
      summary: headerTxt || effect,
      detail: descTxt,
      startTime: startSec ? new Date(startSec * 1000).toISOString() : '',
      endTime: endSec ? new Date(endSec * 1000).toISOString() : '',
      trainNumbers,
      routeIds,
      stopUics,
      searchTextNorm: normalizeText(searchRaw),
    });
  }

  // Sort severe first, then warnings, then info
  const rank = { severe: 0, warning: 1, normal: 2 };
  alerts.sort((a, b) => rank[a.severity] - rank[b.severity]);

  cachedAlerts = {
    sig,
    feedTimestampMs,
    updatedAt: new Date(feedTimestampMs).toISOString(),
    alerts,
  };
  return cachedAlerts;
}

export async function loadSncfGtfsRtTripUpdates(): Promise<ParsedTripUpdatesState | null> {
  const filePath = resolveFeedFilePath(TRIP_UPDATES_FILENAME);
  if (!filePath) return null;

  const uicMap = await getUicStationNameMap().catch(() => new Map<string, string>());
  const sig = `${fileSignature(filePath)}:${uicMap.size}`;
  if (cachedTripUpdates && cachedTripUpdates.sig === sig) {
    return cachedTripUpdates;
  }

  const buf = fs.readFileSync(filePath);
  const top = parseProtoMessage(buf);
  const headerBuf = getBytesField(top, 1);
  const headerFields = headerBuf ? parseProtoMessage(headerBuf) : [];
  const tsSec = getUint64Field(headerFields, 3) || Math.floor(Date.now() / 1000);
  const feedTimestampMs = tsSec * 1000;

  const calls: SncfGtfsRtCall[] = [];
  const journeysByRef = new Map<string, SncfGtfsRtJourney>();
  const journeysByTrain = new Map<string, SncfGtfsRtJourney>();
  let tripCount = 0;
  let delayedCount = 0;
  let canceledCount = 0;

  for (const field of top) {
    if (field.fn !== 2 || field.wt !== 2) continue;
    const entityFields = parseProtoMessage(field.val as Buffer);
    const tuBuf = getBytesField(entityFields, 3);
    if (!tuBuf) continue;
    const tf = parseProtoMessage(tuBuf);
    const tripBuf = getBytesField(tf, 1);
    if (!tripBuf) continue;
    const tripFields = parseProtoMessage(tripBuf);

    const tripId = getStringField(tripFields, 1) || getStringField(entityFields, 1);
    const startTime = getStringField(tripFields, 2);
    const startDate = getStringField(tripFields, 3);
    const tripSchedRel = getInt32Field(tripFields, 4) || 0; // 3 = CANCELED
    const tripCancelled = tripSchedRel === 3;
    const { trainNumber, originUic, destUic } = parseTripIdMeta(tripId);

    // Collect StopTimeUpdates first so we know real origin/destination stop names & prefix
    const rawStops: Array<{
      prefix: string;
      uic: string;
      arrTimeSec: number | null;
      arrDelaySec: number | null;
      depTimeSec: number | null;
      depDelaySec: number | null;
      skipped: boolean;
    }> = [];

    for (const suf of tf) {
      if (suf.fn !== 2 || suf.wt !== 2) continue;
      const sf = parseProtoMessage(suf.val as Buffer);
      const stopId = getStringField(sf, 4);
      const { prefix, uic } = parseStopPointId(stopId);
      const schedRel = getInt32Field(sf, 5) || 0; // 1 = SKIPPED
      const arrBuf = getBytesField(sf, 2);
      const depBuf = getBytesField(sf, 3);
      const arrFields = arrBuf ? parseProtoMessage(arrBuf) : null;
      const depFields = depBuf ? parseProtoMessage(depBuf) : null;
      rawStops.push({
        prefix,
        uic,
        arrDelaySec: arrFields ? getInt32Field(arrFields, 1) : null,
        arrTimeSec: arrFields ? getUint64Field(arrFields, 2) : null,
        depDelaySec: depFields ? getInt32Field(depFields, 1) : null,
        depTimeSec: depFields ? getUint64Field(depFields, 2) : null,
        skipped: schedRel === 1,
      });
    }

    if (!rawStops.length) continue;

    const firstPrefix = rawStops.find((s) => s.prefix)?.prefix || '';
    const { line, mode, railSubmode } = mapSncfModeFromTripId(tripId, firstPrefix);
    const lineNorm = normalizeText(line);
    const resolveStationName = (uic: string) => (uic ? uicMap.get(uic) || `Gare ${uic}` : 'Gare SNCF');

    const firstUic = originUic || rawStops[0].uic;
    const lastUic = destUic || rawStops[rawStops.length - 1].uic;
    const originName = resolveStationName(firstUic);
    const destName = resolveStationName(lastUic);
    const fallbackStartIso = formatTripStartIso(startDate, startTime);

    const journeyStops: SncfGtfsRtJourneyStop[] = [];
    let tripHasDelay = false;

    for (let idx = 0; idx < rawStops.length; idx++) {
      const s = rawStops[idx];
      const stationName = resolveStationName(s.uic);
      const timeSec = s.depTimeSec ?? s.arrTimeSec;
      const delaySec = s.depDelaySec ?? s.arrDelaySec ?? 0;
      const delayMinutes = Math.max(0, Math.round(delaySec / 60));
      if (delaySec >= 60) tripHasDelay = true;

      const isCancelled = tripCancelled || s.skipped;
      const status = isCancelled ? 'cancelled' : delayMinutes > 0 ? 'delayed' : 'onTime';

      let expectedMs = timeSec ? timeSec * 1000 : NaN;
      if (!Number.isFinite(expectedMs) && fallbackStartIso && idx === 0) {
        expectedMs = Date.parse(fallbackStartIso);
      }
      const expectedTime = Number.isFinite(expectedMs) ? new Date(expectedMs).toISOString() : '';
      const aimedTime = Number.isFinite(expectedMs)
        ? new Date(expectedMs - delaySec * 1000).toISOString()
        : expectedTime;
      const passed = Number.isFinite(expectedMs) && expectedMs < feedTimestampMs - 90_000;

      journeyStops.push({
        station: stationName,
        uic: s.uic,
        aimedTime,
        expectedTime,
        delayMinutes,
        platform: '',
        status,
        passed,
      });

      // Expose non-final stops (or all stops if canceled) as departures
      if (Number.isFinite(expectedMs) && (idx < rawStops.length - 1 || isCancelled)) {
        calls.push({
          station: stationName,
          stationNorm: normalizeText(stationName),
          uic: s.uic,
          line,
          lineNorm,
          mode,
          railSubmode,
          origin: originName,
          destination: destName,
          trainNumber,
          journeyRef: tripId,
          operatorRef: 'SNCF',
          monitored: true,
          aimedTime,
          expectedTime,
          expectedMs,
          delayMinutes,
          platform: '',
          status,
          cancelled: isCancelled,
        });
      }
    }

    tripCount++;
    if (tripCancelled) canceledCount++;
    if (tripHasDelay) delayedCount++;

    const journeyObj: SncfGtfsRtJourney = {
      journeyRef: tripId,
      trainNumber,
      line,
      mode,
      railSubmode,
      origin: originName,
      destination: destName,
      operatorRef: 'SNCF',
      monitored: true,
      dataSource: 'SNCF GTFS-RT (sncf-gtfs-rt-trip-updates)',
      cancelled: tripCancelled,
      stops: journeyStops,
    };

    journeysByRef.set(tripId, journeyObj);
    if (trainNumber) {
      journeysByTrain.set(`${trainNumber}:${normalizeText(destName)}`, journeyObj);
      if (!journeysByTrain.has(trainNumber)) {
        journeysByTrain.set(trainNumber, journeyObj);
      }
    }
  }

  cachedTripUpdates = {
    sig,
    uicCount: uicMap.size,
    feedTimestampMs,
    updatedAt: new Date(feedTimestampMs).toISOString(),
    tripCount,
    delayedCount,
    canceledCount,
    calls,
    journeysByRef,
    journeysByTrain,
  };
  return cachedTripUpdates;
}

export async function getSncfGtfsRtStatus() {
  const [alertsState, tripsState] = await Promise.all([
    loadSncfGtfsRtAlerts().catch(() => null),
    loadSncfGtfsRtTripUpdates().catch(() => null),
  ]);
  return {
    available: Boolean(alertsState || tripsState),
    alertsFile: alertsState ? ALERTS_FILENAME : null,
    tripUpdatesFile: tripsState ? TRIP_UPDATES_FILENAME : null,
    alertsCount: alertsState ? alertsState.alerts.length : 0,
    alertsUpdatedAt: alertsState ? alertsState.updatedAt : null,
    tripUpdatesCount: tripsState ? tripsState.tripCount : 0,
    delayedCount: tripsState ? tripsState.delayedCount : 0,
    canceledCount: tripsState ? tripsState.canceledCount : 0,
    callsCount: tripsState ? tripsState.calls.length : 0,
    stationsResolved: tripsState ? tripsState.uicCount : 0,
    tripUpdatesUpdatedAt: tripsState ? tripsState.updatedAt : null,
  };
}
