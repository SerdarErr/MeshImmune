import { randomBytes } from 'node:crypto';
import { distanceKm, snapToGrid } from '../src/core/geo.ts';
import {
  ALERT_TTL_MS,
  parseClientMessage,
  REPORT_COOLDOWN_MS,
  severityOf,
  type Alert,
  type LatLng,
  type Member,
  type ServerMessage,
} from '../src/core/protocol.ts';

export interface Conn {
  send(text: string): void;
  ip: string;
}

interface MemberState {
  id: string;
  pos: LatLng;
  radiusKm: number;
}

export interface RelayOptions {
  now?: () => number;
  /** Grid size used to blur every position before it is stored or shared. */
  gridMeters?: number;
  /** Reports allowed per IP per cooldown window (several people can share one IP). */
  reportsPerIp?: number;
  maxNearby?: number;
}

/**
 * The relay keeps who is online and the alerts of the last 24 hours, all in
 * memory. Nothing is written to disk: restart the server and it forgets.
 */
export class Relay {
  private readonly members = new Map<Conn, MemberState>();
  private alerts: Alert[] = [];
  private readonly lastReportById = new Map<string, number>();
  private readonly reportsByIp = new Map<string, number[]>();
  /** Latest severity reported by a member id, for colouring the map. */
  private readonly activeSeverity = new Map<string, { severity: number; at: number }>();
  private readonly o: Required<RelayOptions>;

  constructor(options: RelayOptions = {}) {
    this.o = { now: Date.now, gridMeters: 200, reportsPerIp: 4, maxNearby: 400, ...options };
  }

  get onlineCount(): number {
    return this.members.size;
  }

  get alertCount(): number {
    return this.alerts.length;
  }

  disconnect(conn: Conn): void {
    this.members.delete(conn);
  }

  handle(conn: Conn, raw: string): void {
    const msg = parseClientMessage(raw);
    if (!msg) return this.send(conn, { t: 'error', code: 'bad_message' });
    const now = this.o.now();

    if (msg.t === 'hello' || msg.t === 'pos') {
      const prev = this.members.get(conn);
      if (msg.t === 'pos' && !prev) return this.send(conn, { t: 'error', code: 'not_ready' });
      const state: MemberState = {
        id: msg.t === 'hello' ? msg.id : prev!.id,
        pos: snapToGrid(msg.pos, this.o.gridMeters),
        radiusKm: msg.radiusKm,
      };
      this.members.set(conn, state);
      if (msg.t === 'hello') {
        this.send(conn, { t: 'welcome', serverTime: now });
        this.prune(now);
        for (const alert of this.alerts) {
          if (distanceKm(state.pos, alert) <= state.radiusKm) this.send(conn, { t: 'alert', alert });
        }
      }
      this.sendNearby(conn, state);
      return;
    }

    // report
    const me = this.members.get(conn);
    if (!me) return this.send(conn, { t: 'error', code: 'not_ready' });
    const last = this.lastReportById.get(me.id) ?? -Infinity;
    const ipTimes = (this.reportsByIp.get(conn.ip) ?? []).filter((t) => now - t < REPORT_COOLDOWN_MS);
    if (now - last < REPORT_COOLDOWN_MS || ipTimes.length >= this.o.reportsPerIp) {
      return this.send(conn, { t: 'error', code: 'rate_limited' });
    }
    this.lastReportById.set(me.id, now);
    this.reportsByIp.set(conn.ip, [...ipTimes, now]);

    const alert: Alert = {
      id: randomBytes(8).toString('hex'),
      kind: msg.kind,
      symptoms: msg.symptoms,
      ...(msg.disease ? { disease: msg.disease } : {}),
      severity: msg.kind === 'alert' ? severityOf(msg.symptoms, msg.disease) : 0,
      lat: me.pos.lat,
      lng: me.pos.lng,
      createdAt: now,
    };
    this.alerts.push(alert);
    if (alert.kind === 'alert') this.activeSeverity.set(me.id, { severity: alert.severity, at: now });
    else this.activeSeverity.delete(me.id);

    for (const [other, state] of this.members) {
      if (other === conn) continue;
      if (distanceKm(state.pos, alert) <= state.radiusKm) this.send(other, { t: 'alert', alert });
    }
  }

  /** Periodic housekeeping: drop expired data and refresh everyone's member list. */
  tick(): void {
    const now = this.o.now();
    this.prune(now);
    for (const [conn, state] of this.members) this.sendNearby(conn, state);
  }

  private prune(now: number): void {
    this.alerts = this.alerts.filter((a) => now - a.createdAt < ALERT_TTL_MS);
    for (const [id, v] of this.activeSeverity) if (now - v.at >= ALERT_TTL_MS) this.activeSeverity.delete(id);
    for (const [id, t] of this.lastReportById) if (now - t >= REPORT_COOLDOWN_MS) this.lastReportById.delete(id);
    for (const [ip, times] of this.reportsByIp) {
      const keep = times.filter((t) => now - t < REPORT_COOLDOWN_MS);
      if (keep.length) this.reportsByIp.set(ip, keep);
      else this.reportsByIp.delete(ip);
    }
  }

  private sendNearby(conn: Conn, me: MemberState): void {
    const members: Member[] = [];
    for (const [other, s] of this.members) {
      if (other === conn || s.id === me.id) continue;
      if (distanceKm(me.pos, s.pos) > me.radiusKm) continue;
      const sev = this.activeSeverity.get(s.id);
      members.push({ id: s.id.slice(0, 6), lat: s.pos.lat, lng: s.pos.lng, ...(sev ? { severity: sev.severity } : {}) });
      if (members.length >= this.o.maxNearby) break;
    }
    this.send(conn, { t: 'nearby', members });
  }

  private send(conn: Conn, msg: ServerMessage): void {
    try {
      conn.send(JSON.stringify(msg));
    } catch {
      this.members.delete(conn);
    }
  }
}
