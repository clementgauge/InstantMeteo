import type { MountainTelemetrySnapshot } from '../types/mountain';

export function extractSeasonDateString(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof val === 'object' && val !== null) {
    const candidate = (val as { date?: unknown }).date;
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return null;
}

const STRIP_TOKENS = new Set([
  'piste',
  'secteur',
  'boucle',
  'itineraire',
  'ski',
  'route',
  'skiroute',
  'tc',
  'tsd',
  'tsd4',
  'tsd6',
  'tsd8',
  'tsf',
  'ts',
  'tk',
  'tph',
  'tm',
  'tf',
  'telecabine',
  'telesiege',
  'teleski',
  'telepherique',
  'telemix',
  'funiculaire',
  'gondola',
  'chairlift',
  'lift',
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'l',
  'd',
  'au',
  'aux',
  'en',
  'et',
]);

const ABBREV_EXPANSIONS: Record<string, string> = {
  bd: 'boulevard',
  blvd: 'boulevard',
  rte: 'route',
  ch: 'chemin',
  gd: 'grand',
  gde: 'grande',
  pt: 'petit',
  pte: 'petite',
  st: 'saint',
  ste: 'sainte',
  mt: 'mont',
  nts: 'monts',
  nd: 'notre dame',
  col: 'col',
  haut: 'haut',
  bas: 'bas',
};

const COLOUR_SUFFIX_TOKENS = new Set([
  'verte',
  'bleue',
  'rouge',
  'noire',
  'green',
  'blue',
  'red',
  'black',
]);

export function normalizeTrailRaw(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function splitLeadingRefAndCore(name: string): { leadingRef: string | null; withoutRef: string } {
  const cleaned = (name || '').trim();
  const match = cleaned.match(/^(\d{1,4}[a-zA-Z]?)\s*(?:[•·\-–:.\s])\s*(.+)$/);
  if (match && match[2].trim().length >= 2) {
    return {
      leadingRef: match[1].toLowerCase(),
      withoutRef: match[2].trim(),
    };
  }
  return { leadingRef: null, withoutRef: cleaned };
}

export function normalizeTrailNameForMatch(name: string, stripColours = false): string {
  const { withoutRef } = splitLeadingRefAndCore(name);
  const tokens = normalizeTrailRaw(withoutRef)
    .split(/\s+/)
    .map((t) => ABBREV_EXPANSIONS[t] || t)
    .flatMap((t) => t.split(/\s+/))
    .filter((t) => t.length > 0 && !STRIP_TOKENS.has(t) && (!stripColours || !COLOUR_SUFFIX_TOKENS.has(t)));
  return tokens.join(' ');
}

export function matchTrailToLiveRecord<T extends { name: string }>(
  osmName: string,
  records: T[],
  osmRef?: string | null
): T | null {
  if ((!osmName && !osmRef) || records.length === 0) return null;

  const rawTarget = normalizeTrailRaw(osmName);
  const cleanTarget = normalizeTrailNameForMatch(osmName, false);
  const noColTarget = normalizeTrailNameForMatch(osmName, true);
  const compactTarget = cleanTarget.replace(/\s+/g, '');
  const compactNoColTarget = noColTarget.replace(/\s+/g, '');
  const normRef = osmRef ? normalizeTrailRaw(osmRef) : '';

  // 1. Exact raw, normalized, compact (handles "planpraz" vs "plan praz"), or leading ref + name match
  for (const r of records) {
    const rawRec = normalizeTrailRaw(r.name);
    if (rawTarget && rawRec === rawTarget) return r;

    const cleanRec = normalizeTrailNameForMatch(r.name, false);
    if (cleanTarget && cleanRec && cleanRec === cleanTarget) return r;

    const compactRec = cleanRec.replace(/\s+/g, '');
    if (compactTarget.length >= 4 && compactRec === compactTarget) return r;

    const { leadingRef } = splitLeadingRefAndCore(r.name);
    if (normRef && leadingRef && leadingRef === normRef) return r;

    const noColRec = normalizeTrailNameForMatch(r.name, true);
    const compactNoColRec = noColRec.replace(/\s+/g, '');
    if (compactNoColTarget.length >= 4 && compactNoColRec === compactNoColTarget) return r;
  }

  // 2. Containment / token overlap scoring
  if (compactTarget.length < 4 && !normRef) return null;
  const targetTokens = new Set(noColTarget.split(' ').filter((t) => t.length >= 2));

  let best: T | null = null;
  let bestScore = 0;

  for (const r of records) {
    const cleanRec = normalizeTrailNameForMatch(r.name, false);
    const noColRec = normalizeTrailNameForMatch(r.name, true);
    const compactRec = noColRec.replace(/\s+/g, '');
    if (compactRec.length < 4) continue;

    if (compactNoColTarget.length >= 4 && (compactRec.includes(compactNoColTarget) || compactNoColTarget.includes(compactRec))) {
      const lenRatio =
        Math.min(compactRec.length, compactNoColTarget.length) /
        Math.max(compactRec.length, compactNoColTarget.length);
      const score = 0.68 + lenRatio * 0.32;
      if (score > bestScore) {
        bestScore = score;
        best = r;
      }
      continue;
    }

    const recTokens = noColRec.split(' ').filter((t) => t.length >= 2);
    if (recTokens.length === 0 || targetTokens.size === 0) continue;
    let common = 0;
    for (const t of recTokens) {
      if (targetTokens.has(t)) common++;
    }
    if (common > 0) {
      const jaccard = common / (targetTokens.size + recTokens.length - common);
      const subsetCoverage = common / Math.min(targetTokens.size, recTokens.length);
      const score = Math.max(jaccard, subsetCoverage >= 1 && Math.min(targetTokens.size, recTokens.length) >= 1 && common >= 1 && noColRec.length >= 4 && noColTarget.length >= 4 ? 0.62 : 0);
      if (score >= 0.6 && score > bestScore) {
        bestScore = score;
        best = r;
      }
    }
  }

  return bestScore >= 0.6 ? best : null;
}

export function normalizeLiftWaitKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(tc|tsd|tsd4|tsd6|tsd8|tsf|ts|tk|tph|tp|tm|tf|telecabine|telesiege|teleski|telepherique|telemix|funiculaire)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
}

export interface ResolvedOsmTrailStatus {
  status: 'open' | 'closed' | 'unknown';
  matchedName?: string;
  bottomM?: number | null;
  topM?: number | null;
  lengthM?: number | null;
  hours?: string | null;
  statusDetail?: 'open' | 'scheduled' | 'delayed' | 'on_hold' | 'closed' | 'out_period' | 'unknown' | null;
  officialWaitMin?: number | null;
}

export function resolveOsmTrailStatus(
  osmName: string,
  kind: 'piste' | 'lift',
  ops: MountainTelemetrySnapshot['domainOperations'] | undefined,
  activity?: string,
  osmRef?: string | null
): ResolvedOsmTrailStatus {
  if (!ops) return { status: 'unknown' };

  if (kind === 'lift') {
    const matched = matchTrailToLiveRecord(osmName, ops.individualLifts || [], osmRef);
    if (matched) {
      const normalizedStatus: 'open' | 'closed' | 'unknown' =
        matched.status === 'open' || matched.status === 'closed'
          ? matched.status
          : ops.status === 'closed'
          ? 'closed'
          : 'unknown';
      return {
        status: normalizedStatus,
        matchedName: matched.name,
        bottomM: matched.bottomM ?? null,
        topM: matched.topM ?? null,
        lengthM: matched.lengthM ?? null,
        hours: matched.hours ?? null,
        statusDetail: matched.statusDetail ?? null,
        officialWaitMin: typeof matched.officialWaitMin === 'number' ? matched.officialWaitMin : null,
      };
    }
    if (ops.status === 'closed') return { status: 'closed' };
    if (ops.status === 'open' && typeof ops.liftsOpen === 'number' && typeof ops.liftsTotal === 'number' && ops.liftsTotal > 0) {
      if (ops.liftsOpen === ops.liftsTotal) return { status: 'open' };
      if (ops.liftsOpen === 0) return { status: 'closed' };
    }
    return { status: 'unknown' };
  }

  const matched = matchTrailToLiveRecord(osmName, ops.individualSlopes || [], osmRef);
  if (matched && (matched.status === 'open' || matched.status === 'closed')) {
    return {
      status: matched.status,
      matchedName: matched.name,
      bottomM: matched.bottomM ?? null,
      topM: matched.topM ?? null,
      lengthM: matched.lengthM ?? null,
    };
  }

  if (ops.status === 'closed') {
    return { status: 'closed' };
  }

  const isAlpineTrack = !activity || activity === 'downhill' || activity === 'snow_park';
  if (
    isAlpineTrack &&
    ops.status === 'open' &&
    typeof ops.slopesOpen === 'number' &&
    typeof ops.slopesTotal === 'number' &&
    ops.slopesTotal > 0
  ) {
    if (ops.slopesOpen === ops.slopesTotal) return { status: 'open' };
    if (ops.slopesOpen === 0) return { status: 'closed' };
  }

  return { status: 'unknown' };
}
