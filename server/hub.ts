import type { Conn, Relay } from './relay.ts';

/**
 * Connection-level protection shared by every way of running the relay
 * (plain Node and Cloudflare): caps on open connections, a per-connection
 * message rate, a maximum message size and a deadline to say hello.
 */

export interface Peer {
  send(text: string): void;
  close(code: number): void;
}

export interface HubOptions {
  maxConnections?: number;
  maxConnectionsPerIp?: number;
  /** Messages a connection may send per 10 seconds before it is cut off. */
  maxMessagesPer10s?: number;
  /** A connection must say hello within this time. */
  helloTimeoutMs?: number;
  /** Longest accepted message, in characters. */
  maxMessageChars?: number;
}

export interface Session {
  message(text: string): void;
  closed(): void;
}

export class Hub {
  private readonly relay: Relay;
  private readonly o: Required<HubOptions>;
  private readonly perIp = new Map<string, number>();
  private open = 0;

  constructor(relay: Relay, options: HubOptions = {}) {
    this.relay = relay;
    this.o = {
      maxConnections: 20_000,
      maxConnectionsPerIp: 30,
      maxMessagesPer10s: 40,
      helloTimeoutMs: 15_000,
      maxMessageChars: 4 * 1024,
      ...options,
    };
  }

  get openCount(): number {
    return this.open;
  }

  /** Whether one more connection from this IP fits. Check before accepting the upgrade. */
  canAdmit(ip: string): boolean {
    return this.open < this.o.maxConnections && (this.perIp.get(ip) ?? 0) < this.o.maxConnectionsPerIp;
  }

  admit(ip: string, peer: Peer): Session | null {
    if (!this.canAdmit(ip)) return null;
    this.open++;
    this.perIp.set(ip, (this.perIp.get(ip) ?? 0) + 1);

    const conn: Conn = { ip, send: (t) => peer.send(t) };
    let done = false;
    let windowStart = Date.now();
    let count = 0;
    const helloTimer = setTimeout(() => {
      if (!this.relay.isMember(conn)) peer.close(1008);
    }, this.o.helloTimeoutMs);
    (helloTimer as { unref?: () => void }).unref?.();

    return {
      message: (text) => {
        if (done) return;
        if (text.length > this.o.maxMessageChars) return peer.close(1009);
        const now = Date.now();
        if (now - windowStart > 10_000) {
          windowStart = now;
          count = 0;
        }
        if (++count > this.o.maxMessagesPer10s) return peer.close(1008);
        this.relay.handle(conn, text);
      },
      closed: () => {
        if (done) return;
        done = true;
        clearTimeout(helloTimer);
        this.open--;
        const n = (this.perIp.get(ip) ?? 1) - 1;
        if (n > 0) this.perIp.set(ip, n);
        else this.perIp.delete(ip);
        this.relay.disconnect(conn);
      },
    };
  }
}
