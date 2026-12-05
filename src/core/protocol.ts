/**
 * MeshImmune wire protocol.
 *
 * Every alert must fit in a single legacy BLE advertisement (31 bytes total,
 * ~24 usable bytes of manufacturer data), so messages are a fixed 18-byte frame.
 *
 *  offset size field
 *  0      1    version
 *  1      1    type        (1 = alert, 2 = all-clear)
 *  2      1    ttl         (hops left)
 *  3      4    id          (random uint32, used for de-duplication)
 *  7      4    origin      (rotating ephemeral id of the reporter, never a real identity)
 *  11     1    severity    (0..3)
 *  12     2    symptoms    (bitmask, see SYMPTOMS)
 *  14     4    createdMin  (minutes since Unix epoch)
 */

export const PROTOCOL_VERSION = 1;
export const FRAME_SIZE = 18;
/** 0xFFFF is the Bluetooth SIG "testing" company id. Replace with a real one for production. */
export const COMPANY_ID = 0xffff;
/** Service UUID advertised alongside the payload so scanners can filter quickly. */
export const SERVICE_UUID = '6d657368-696d-6d75-6e65-000000000001';

export const MsgType = {
  Alert: 1,
  AllClear: 2,
} as const;
export type MsgType = (typeof MsgType)[keyof typeof MsgType];

export interface Symptom {
  key: string;
  label: string;
  weight: number;
}

/** Order matters: index = bit position in the 16-bit mask. Append only. */
export const SYMPTOMS: readonly Symptom[] = [
  { key: 'fever', label: 'Ateş', weight: 3 },
  { key: 'cough', label: 'Öksürük', weight: 2 },
  { key: 'breath', label: 'Nefes darlığı', weight: 4 },
  { key: 'smell', label: 'Tat / koku kaybı', weight: 3 },
  { key: 'fatigue', label: 'Halsizlik', weight: 1 },
  { key: 'throat', label: 'Boğaz ağrısı', weight: 1 },
  { key: 'headache', label: 'Baş ağrısı', weight: 1 },
  { key: 'diarrhea', label: 'İshal', weight: 2 },
  { key: 'vomiting', label: 'Kusma', weight: 2 },
  { key: 'rash', label: 'Döküntü', weight: 2 },
  { key: 'muscle', label: 'Kas ağrısı', weight: 1 },
  { key: 'chills', label: 'Titreme', weight: 1 },
  { key: 'diagnosed', label: 'Test ile doğrulandı', weight: 6 },
];

export interface MeshMessage {
  version: number;
  type: MsgType;
  ttl: number;
  id: number;
  origin: number;
  severity: number;
  symptoms: number;
  createdMin: number;
}

export function symptomsToMask(keys: readonly string[]): number {
  let mask = 0;
  for (const key of keys) {
    const i = SYMPTOMS.findIndex((s) => s.key === key);
    if (i >= 0) mask |= 1 << i;
  }
  return mask & 0xffff;
}

export function maskToSymptoms(mask: number): Symptom[] {
  return SYMPTOMS.filter((_, i) => (mask & (1 << i)) !== 0);
}

/** 0 = none, 1 = mild, 2 = moderate, 3 = severe. */
export function severityFromMask(mask: number): number {
  const score = maskToSymptoms(mask).reduce((sum, s) => sum + s.weight, 0);
  if (score === 0) return 0;
  if (score <= 3) return 1;
  if (score <= 7) return 2;
  return 3;
}

export function encode(msg: MeshMessage): Uint8Array {
  const buf = new Uint8Array(FRAME_SIZE);
  const view = new DataView(buf.buffer);
  view.setUint8(0, msg.version);
  view.setUint8(1, msg.type);
  view.setUint8(2, msg.ttl);
  view.setUint32(3, msg.id >>> 0);
  view.setUint32(7, msg.origin >>> 0);
  view.setUint8(11, msg.severity);
  view.setUint16(12, msg.symptoms);
  view.setUint32(14, msg.createdMin >>> 0);
  return buf;
}

/** Returns null for anything that is not a well-formed frame of a known version. */
export function decode(bytes: Uint8Array): MeshMessage | null {
  if (bytes.length < FRAME_SIZE) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint8(0);
  const type = view.getUint8(1);
  const ttl = view.getUint8(2);
  const severity = view.getUint8(11);
  if (version !== PROTOCOL_VERSION) return null;
  if (type !== MsgType.Alert && type !== MsgType.AllClear) return null;
  if (ttl > 16 || severity > 3) return null;
  return {
    version,
    type,
    ttl,
    id: view.getUint32(3),
    origin: view.getUint32(7),
    severity,
    symptoms: view.getUint16(12),
    createdMin: view.getUint32(14),
  };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Small dependency-free base64 helpers (React Native has no Buffer). */
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

export function fromBase64(str: string): Uint8Array {
  const clean = str.replace(/[^A-Za-z0-9+/]/g, '');
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (B64.indexOf(clean[i]) << 18) |
      (B64.indexOf(clean[i + 1]) << 12) |
      ((clean[i + 2] ? B64.indexOf(clean[i + 2]) : 0) << 6) |
      (clean[i + 3] ? B64.indexOf(clean[i + 3]) : 0);
    out.push((n >> 16) & 255);
    if (clean[i + 2]) out.push((n >> 8) & 255);
    if (clean[i + 3]) out.push(n & 255);
  }
  return new Uint8Array(out);
}
