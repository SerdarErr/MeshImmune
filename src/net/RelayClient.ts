import { isSafeRelayUrl, parseServerMessage, PROTOCOL_VERSION, type AlertKind, type ClientMessage, type DiseaseKey, type LatLng } from '../core/protocol';
import type { NetHandlers, Network } from './types';

/** Talks to a MeshImmune relay over WebSocket and reconnects with backoff. */
export class RelayClient implements Network {
  private ws: WebSocket | null = null;
  private h: NetHandlers | null = null;
  private id = '';
  private pos: LatLng = { lat: 0, lng: 0 };
  private radiusKm = 3;
  private stopped = true;
  private retryMs = 1000;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private push: { token: string | null; lang: string } | null = null;

  constructor(private readonly url: string) {}

  start(handlers: NetHandlers, id: string, pos: LatLng, radiusKm: number): void {
    this.h = handlers;
    this.id = id;
    this.pos = pos;
    this.radiusKm = radiusKm;
    this.stopped = false;
    this.connect();
  }

  private connect(): void {
    if (this.stopped) return;
    // Never send location over an unencrypted link to anything but a local test relay.
    if (!isSafeRelayUrl(this.url)) return this.h?.onStatus('offline');
    this.h?.onStatus('connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      return this.scheduleRetry();
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retryMs = 1000;
      this.send({ t: 'hello', v: PROTOCOL_VERSION, id: this.id, pos: this.pos, radiusKm: this.radiusKm });
    };
    ws.onmessage = (e) => {
      const msg = parseServerMessage(String(e.data));
      if (!msg || !this.h) return;
      if (msg.t === 'welcome') {
        this.h.onStatus('online');
        if (this.push) this.send({ t: 'push', ...this.push });
      }
      else if (msg.t === 'nearby') this.h.onNearby(msg.members);
      else if (msg.t === 'alert') this.h.onAlert(msg.alert);
      else if (msg.t === 'error' && msg.code === 'rate_limited') this.h.onRateLimited();
    };
    ws.onclose = () => {
      this.ws = null;
      if (!this.stopped) {
        this.h?.onStatus('offline');
        this.scheduleRetry();
      }
    };
    ws.onerror = () => ws.close();
  }

  private scheduleRetry(): void {
    if (this.stopped || this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, this.retryMs);
    this.retryMs = Math.min(30_000, this.retryMs * 2);
  }

  private send(msg: ClientMessage): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  update(pos: LatLng, radiusKm: number): void {
    this.pos = pos;
    this.radiusKm = radiusKm;
    this.send({ t: 'pos', pos, radiusKm });
  }

  report(kind: AlertKind, symptoms: number, disease?: DiseaseKey): boolean {
    return this.send({ t: 'report', kind, symptoms, ...(disease ? { disease } : {}) });
  }

  setPush(token: string | null, lang: string): void {
    this.push = { token, lang };
    this.send({ t: 'push', token, lang });
  }

  stop(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.ws?.close();
    this.ws = null;
  }
}
