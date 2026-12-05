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
] as const;
export type SymptomKey = (typeof SYMPTOMS)[number]['key'];
const ALL_SYMPTOMS_MASK = (1 << SYMPTOMS.length) - 1;

export type AlertKind = 'alert' | 'clear';

export interface Alert {
  id: string;
  kind: AlertKind;
  symptoms: number;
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
  | { t: 'report'; kind: AlertKind; symptoms: number };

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
      if (m.kind === 'alert' && m.symptoms === 0) return null;
      return { t: 'report', kind: m.kind, symptoms: m.kind === 'clear' ? 0 : m.symptoms };
    default:
      return null;
  }
}

export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const m = JSON.parse(raw);
    return m && typeof m.t === 'string' ? (m as ServerMessage) : null;
  } catch {
    return null;
  }
}
