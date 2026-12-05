import {
  decode,
  encode,
  PROTOCOL_VERSION,
  severityFromMask,
  type MeshMessage,
  MsgType,
} from './protocol.ts';
import { assessExposure, type Exposure } from './risk.ts';

/** Anything that can send and receive raw frames: BLE, a simulator, a test harness. */
export interface Transport {
  start(onFrame: (bytes: Uint8Array, rssi: number | null) => void): Promise<void>;
  /** Broadcast a frame repeatedly for durationMs (BLE advertising is lossy, repetition matters). */
  broadcast(bytes: Uint8Array, durationMs: number): Promise<void>;
  stop(): Promise<void>;
}

export interface AlertEvent {
  message: MeshMessage;
  exposure: Exposure;
  receivedAt: number;
}

export interface MeshOptions {
  transport: Transport;
  /** Returns a random uint32. Injected so the core stays platform independent and testable. */
  random: () => number;
  now?: () => number;
  /** Maximum hops an alert travels. 4 hops of BLE covers roughly a building or a city block. */
  maxTtl?: number;
  /** Alerts older than this are ignored and not relayed. */
  maxAgeMin?: number;
  /** How long each frame (own or relayed) is advertised. */
  broadcastMs?: number;
  /** Minimum gap between two of our own reports, to limit spam. */
  reportCooldownMin?: number;
  /** Rotate the ephemeral id this often so we cannot be tracked. */
  idRotationMin?: number;
  onAlert?: (event: AlertEvent) => void;
}

export class MeshNode {
  private readonly o: Required<Omit<MeshOptions, 'onAlert'>> & Pick<MeshOptions, 'onAlert'>;
  private readonly seen = new Map<number, number>();
  private ephemeral = 0;
  private ephemeralSince = -Infinity;
  private lastReportMin = -Infinity;
  private running = false;
  relayed = 0;

  constructor(options: MeshOptions) {
    this.o = {
      now: () => Date.now(),
      maxTtl: 4,
      maxAgeMin: 24 * 60,
      broadcastMs: 60_000,
      reportCooldownMin: 30,
      idRotationMin: 15,
      ...options,
    };
  }

  private nowMin(): number {
    return Math.floor(this.o.now() / 60_000);
  }

  /** Current anonymous id. Changes every idRotationMin minutes. */
  ephemeralId(): number {
    const now = this.nowMin();
    if (now - this.ephemeralSince >= this.o.idRotationMin) {
      this.ephemeral = this.o.random() >>> 0;
      this.ephemeralSince = now;
    }
    return this.ephemeral;
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    await this.o.transport.start((bytes, rssi) => {
      void this.receive(bytes, rssi);
    });
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.o.transport.stop();
  }

  canReport(): boolean {
    return this.nowMin() - this.lastReportMin >= this.o.reportCooldownMin;
  }

  minutesUntilReport(): number {
    return Math.max(0, this.o.reportCooldownMin - (this.nowMin() - this.lastReportMin));
  }

  /** Share our own symptoms (or an all-clear). Returns the message, or null when rate limited. */
  async report(symptomMask: number, type: MsgType = MsgType.Alert): Promise<MeshMessage | null> {
    if (!this.canReport()) return null;
    const msg: MeshMessage = {
      version: PROTOCOL_VERSION,
      type,
      ttl: this.o.maxTtl,
      id: this.o.random() >>> 0,
      origin: this.ephemeralId(),
      severity: type === MsgType.Alert ? severityFromMask(symptomMask) : 0,
      symptoms: type === MsgType.Alert ? symptomMask : 0,
      createdMin: this.nowMin(),
    };
    this.lastReportMin = msg.createdMin;
    this.markSeen(msg.id);
    await this.o.transport.broadcast(encode(msg), this.o.broadcastMs);
    return msg;
  }

  /** Handles one incoming frame. Returns the alert event if it was new. */
  async receive(bytes: Uint8Array, rssi: number | null): Promise<AlertEvent | null> {
    const msg = decode(bytes);
    if (!msg) return null;
    const now = this.nowMin();
    this.prune(now);
    if (this.seen.has(msg.id)) return null;
    if (msg.origin === this.ephemeral) return null;
    if (msg.createdMin > now + 5 || now - msg.createdMin > this.o.maxAgeMin) return null;
    if (msg.ttl === 0 || msg.ttl > this.o.maxTtl) return null;
    this.markSeen(msg.id);

    const event: AlertEvent = {
      message: msg,
      exposure: assessExposure(msg, rssi, this.o.maxTtl, now),
      receivedAt: this.o.now(),
    };
    this.o.onAlert?.(event);

    // Gossip: pass it on with one hop less, so it fades out after maxTtl hops.
    if (msg.ttl > 1) {
      this.relayed++;
      await this.o.transport.broadcast(encode({ ...msg, ttl: msg.ttl - 1 }), this.o.broadcastMs);
    }
    return event;
  }

  private markSeen(id: number): void {
    this.seen.set(id, this.nowMin() + this.o.maxAgeMin);
  }

  private prune(now: number): void {
    for (const [id, expires] of this.seen) if (expires < now) this.seen.delete(id);
  }
}
