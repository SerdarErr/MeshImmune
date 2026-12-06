/**
 * MeshImmune network protocol, shared by the app and the relay server.
 * Messages are small JSON objects sent over a WebSocket.
 */

export const PROTOCOL_VERSION = 2;
/** Alerts older than this are dropped everywhere. */
export const ALERT_TTL_MS = 24 * 60 * 60 * 1000;
/** Members can look at most this far around them. */
export const MAX_RADIUS_KM = 25;
export const RADIUS_CHOICES_KM = [1, 3, 10, 25] as const;
/** Minimum gap between two reports from the same person. */
export const REPORT_COOLDOWN_MS = 30 * 60 * 1000;
/** A phone that has not connected for this long stops getting background alerts. */
export const PUSH_SUBSCRIPTION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** At most one background alert per phone in this window, so a busy area does not spam. */
export const PUSH_COOLDOWN_MS = 10 * 60 * 1000;
/** Expo push tokens look like ExponentPushToken[xxxxxxxx]. */
export const PUSH_TOKEN_RE = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$/;

export interface LatLng {
  lat: number;
  lng: number;
}

/** Order matters: index = bit position in the mask. Append only. Labels live in i18n. */
export const SYMPTOMS = [
  { key: 'fever', weight: 3 },
  { key: 'cough', weight: 2 },
  { key: 'breath', weight: 4 },
  { key: 'smell', weight: 3 },
  { key: 'fatigue', weight: 1 },
  { key: 'throat', weight: 1 },
  { key: 'headache', weight: 1 },
  { key: 'diarrhea', weight: 2 },
  { key: 'vomiting', weight: 2 },
  { key: 'rash', weight: 2 },
  { key: 'muscle', weight: 1 },
  { key: 'chills', weight: 1 },
  { key: 'diagnosed', weight: 6 },
  { key: 'eyes', weight: 1 },
] as const;
export type SymptomKey = (typeof SYMPTOMS)[number]['key'];
const ALL_SYMPTOMS_MASK = (1 << SYMPTOMS.length) - 1;

/** How a disease mainly passes from person to person; drives the advice people get. */
export type Route = 'air' | 'droplet' | 'contact' | 'water';

interface DiseaseInfo {
  key: string;
  route: Route | null;
  /** A vaccine is widely available. */
  vaccine: boolean;
  /** Minimum severity a report of this disease carries (1..3). */
  severity: number;
  /** Typical symptoms, pre-selected when the disease is picked. */
  symptoms: readonly SymptomKey[];
}

/**
 * Common contagious diseases that spread between people, most frequent first.
 * Keys are part of the wire protocol: never rename, only append.
 */
export const DISEASES = [
  { key: 'covid', route: 'air', vaccine: true, severity: 2, symptoms: ['fever', 'cough', 'fatigue', 'smell'] },
  { key: 'flu', route: 'droplet', vaccine: true, severity: 2, symptoms: ['fever', 'cough', 'muscle', 'fatigue', 'chills', 'headache'] },
  { key: 'cold', route: 'droplet', vaccine: false, severity: 1, symptoms: ['throat', 'cough', 'headache'] },
  { key: 'norovirus', route: 'water', vaccine: false, severity: 2, symptoms: ['vomiting', 'diarrhea', 'fever'] },
  { key: 'strep', route: 'droplet', vaccine: false, severity: 1, symptoms: ['throat', 'fever', 'headache'] },
  { key: 'rsv', route: 'droplet', vaccine: true, severity: 1, symptoms: ['cough', 'fever', 'breath'] },
  { key: 'chickenpox', route: 'air', vaccine: true, severity: 2, symptoms: ['rash', 'fever', 'fatigue'] },
  { key: 'measles', route: 'air', vaccine: true, severity: 3, symptoms: ['fever', 'rash', 'cough', 'eyes'] },
  { key: 'pinkeye', route: 'contact', vaccine: false, severity: 1, symptoms: ['eyes'] },
  { key: 'hfmd', route: 'contact', vaccine: false, severity: 1, symptoms: ['fever', 'rash', 'throat'] },
  { key: 'pertussis', route: 'droplet', vaccine: true, severity: 2, symptoms: ['cough', 'vomiting', 'fatigue'] },
  { key: 'mumps', route: 'droplet', vaccine: true, severity: 2, symptoms: ['fever', 'headache', 'muscle', 'fatigue'] },
  { key: 'rubella', route: 'droplet', vaccine: true, severity: 2, symptoms: ['rash', 'fever', 'eyes'] },
  { key: 'scabies', route: 'contact', vaccine: false, severity: 1, symptoms: ['rash'] },
  { key: 'hepa', route: 'water', vaccine: true, severity: 2, symptoms: ['fatigue', 'vomiting', 'fever'] },
  { key: 'tb', route: 'air', vaccine: true, severity: 3, symptoms: ['cough', 'fever', 'fatigue', 'breath'] },
  { key: 'meningitis', route: 'droplet', vaccine: true, severity: 3, symptoms: ['fever', 'headache', 'vomiting'] },
  { key: 'mpox', route: 'contact', vaccine: true, severity: 2, symptoms: ['rash', 'fever', 'muscle'] },
  { key: 'cholera', route: 'water', vaccine: true, severity: 3, symptoms: ['diarrhea', 'vomiting'] },
  { key: 'other', route: null, vaccine: false, severity: 1, symptoms: [] },
] as const satisfies readonly DiseaseInfo[];
export type DiseaseKey = (typeof DISEASES)[number]['key'];

export function diseaseInfo(key: string | undefined): DiseaseInfo | undefined {
  return DISEASES.find((d) => d.key === key);
}

export type AlertKind = 'alert' | 'clear';

export interface Alert {
  id: string;
  kind: AlertKind;
  symptoms: number;
  /** Set when the reporter knows what they have. */
  disease?: DiseaseKey;
  /** 0 none, 1 mild, 2 moderate, 3 severe */
  severity: number;
  /** Approximate position (snapped to a grid), never the exact location. */
  lat: number;
  lng: number;
  createdAt: number;
}

export interface Member {
  id: string;
  lat: number;
  lng: number;
  /** Set when this member reported symptoms in the last 24 h. */
  severity?: number;
}

export type ClientMessage =
  | { t: 'hello'; v: number; id: string; pos: LatLng; radiusKm: number }
  | { t: 'pos'; pos: LatLng; radiusKm: number }
  | { t: 'report'; kind: AlertKind; symptoms: number; disease?: DiseaseKey }
  /** Background alerts: a push token to reach this phone while the app is closed, or null to stop. */
  | { t: 'push'; token: string | null; lang: string };

export type ServerMessage =
  | { t: 'welcome'; serverTime: number }
  | { t: 'nearby'; members: Member[] }
  | { t: 'alert'; alert: Alert }
  | { t: 'error'; code: 'bad_message' | 'rate_limited' | 'not_ready' };

export function symptomsToMask(keys: readonly string[]): number {
  let mask = 0;
  for (const key of keys) {
    const i = SYMPTOMS.findIndex((s) => s.key === key);
    if (i >= 0) mask |= 1 << i;
  }
  return mask;
}

export function maskToSymptoms(mask: number): SymptomKey[] {
  return SYMPTOMS.filter((_, i) => (mask & (1 << i)) !== 0).map((s) => s.key);
}

/** Severity of a report: the symptoms' score, but never below what the disease implies. */
export function severityOf(mask: number, disease?: string): number {
  return Math.max(severityFromMask(mask), diseaseInfo(disease)?.severity ?? 0);
}

/** 0 = none, 1 = mild, 2 = moderate, 3 = severe. */
export function severityFromMask(mask: number): number {
  const score = SYMPTOMS.reduce((sum, s, i) => ((mask & (1 << i)) !== 0 ? sum + s.weight : sum), 0);
  if (score === 0) return 0;
  if (score <= 3) return 1;
  if (score <= 7) return 2;
  return 3;
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function isLatLng(p: unknown): p is LatLng {
  const o = p as LatLng;
  return !!o && isNum(o.lat) && isNum(o.lng) && Math.abs(o.lat) <= 90 && Math.abs(o.lng) <= 180;
}

/** Strict validation of anything a client sends. Returns null for invalid input. */
export function parseClientMessage(raw: string): ClientMessage | null {
  if (raw.length > 2048) return null;
  let m: any;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const radiusOk = isNum(m.radiusKm) && m.radiusKm > 0 && m.radiusKm <= MAX_RADIUS_KM;
  switch (m.t) {
    case 'hello':
      if (m.v !== PROTOCOL_VERSION || typeof m.id !== 'string' || !/^[a-f0-9]{8,32}$/.test(m.id)) return null;
      if (!isLatLng(m.pos) || !radiusOk) return null;
      return { t: 'hello', v: m.v, id: m.id, pos: { lat: m.pos.lat, lng: m.pos.lng }, radiusKm: m.radiusKm };
    case 'pos':
      if (!isLatLng(m.pos) || !radiusOk) return null;
      return { t: 'pos', pos: { lat: m.pos.lat, lng: m.pos.lng }, radiusKm: m.radiusKm };
    case 'report':
      if (m.kind !== 'alert' && m.kind !== 'clear') return null;
      if (!Number.isInteger(m.symptoms) || m.symptoms < 0 || (m.symptoms & ~ALL_SYMPTOMS_MASK) !== 0) return null;
      if (m.disease !== undefined && !diseaseInfo(m.disease)) return null;
      if (m.kind === 'clear') return { t: 'report', kind: 'clear', symptoms: 0 };
      if (m.symptoms === 0 && m.disease === undefined) return null;
      return { t: 'report', kind: 'alert', symptoms: m.symptoms, ...(m.disease ? { disease: m.disease } : {}) };
    case 'push':
      if (m.token !== null && (typeof m.token !== 'string' || !PUSH_TOKEN_RE.test(m.token))) return null;
      if (typeof m.lang !== 'string' || !/^[a-z]{2}$/.test(m.lang)) return null;
      return { t: 'push', token: m.token, lang: m.lang };
    default:
      return null;
  }
}

/**
 * Strict parsing of what a relay sends. The relay address can be changed in
 * Settings, so the app must not trust it: anything malformed, out of range or
 * oversized is dropped instead of reaching the UI.
 */
export const MAX_NEARBY_MEMBERS = 1000;

export function parseServerMessage(raw: string): ServerMessage | null {
  if (raw.length > 256 * 1024) return null;
  let m: any;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  switch (m.t) {
    case 'welcome':
      return isNum(m.serverTime) ? { t: 'welcome', serverTime: m.serverTime } : null;
    case 'nearby': {
      if (!Array.isArray(m.members) || m.members.length > MAX_NEARBY_MEMBERS) return null;
      const members: Member[] = [];
      for (const x of m.members) {
        if (!x || typeof x.id !== 'string' || !/^[a-f0-9]{1,32}$/.test(x.id) || !isLatLng({ lat: x.lat, lng: x.lng })) return null;
        if (x.severity !== undefined && !isSeverity(x.severity)) return null;
        members.push({ id: x.id, lat: x.lat, lng: x.lng, ...(x.severity !== undefined ? { severity: x.severity } : {}) });
      }
      return { t: 'nearby', members };
    }
    case 'alert': {
      const alert = parseAlert(m.alert);
      return alert ? { t: 'alert', alert } : null;
    }
    case 'error':
      return m.code === 'bad_message' || m.code === 'rate_limited' || m.code === 'not_ready' ? { t: 'error', code: m.code } : null;
    default:
      return null;
  }
}

function isSeverity(x: unknown): x is number {
  return Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 3;
}

function parseAlert(a: any): Alert | null {
  if (!a || typeof a !== 'object') return null;
  if (typeof a.id !== 'string' || !/^[a-f0-9]{1,32}$/.test(a.id)) return null;
  if (a.kind !== 'alert' && a.kind !== 'clear') return null;
  if (!Number.isInteger(a.symptoms) || a.symptoms < 0 || (a.symptoms & ~ALL_SYMPTOMS_MASK) !== 0) return null;
  if (a.disease !== undefined && !diseaseInfo(a.disease)) return null;
  if (!isSeverity(a.severity) || !isLatLng({ lat: a.lat, lng: a.lng }) || !isNum(a.createdAt)) return null;
  // A report from the future, or older than the alert lifetime, is not shown.
  if (a.createdAt > Date.now() + 5 * 60_000 || a.createdAt < Date.now() - ALERT_TTL_MS) return null;
  return {
    id: a.id,
    kind: a.kind,
    symptoms: a.symptoms,
    ...(a.disease !== undefined ? { disease: a.disease } : {}),
    severity: a.severity,
    lat: a.lat,
    lng: a.lng,
    createdAt: a.createdAt,
  };
}

/**
 * Relay addresses must be encrypted (wss://). Plain ws:// is only allowed for
 * a relay on this computer or the local network, for development.
 */
export function isSafeRelayUrl(url: string): boolean {
  const m = /^(wss?):\/\/([^/:?#\s]+|\[[0-9a-fA-F:]+\])(:\d{1,5})?(\/[^\s]*)?$/.exec(url.trim());
  if (!m) return false;
  if (m[1] === 'wss') return true;
  const host = m[2].toLowerCase();
  return (
    host === 'localhost' ||
    host === '[::1]' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}
