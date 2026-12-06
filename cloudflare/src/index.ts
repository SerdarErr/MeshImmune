import { Hub } from '../../server/hub.ts';
import { ExpoPusher } from '../../server/push.ts';
import { Relay } from '../../server/relay.ts';

/**
 * MeshImmune relay on Cloudflare Workers.
 *
 *   GET /health  -> {"ok":true,"online":N,"alerts":N,"push":N}
 *   WS  /ws      -> MeshImmune protocol (see src/core/protocol.ts)
 *
 * Every connection goes to one Durable Object, which runs the same Relay and
 * Hub (connection limits) as the Node server. State lives in memory only:
 * when Cloudflare restarts the object, it forgets, like the Node relay does.
 */

interface Env {
  RELAY: DurableObjectNamespace;
  PUSH?: string;
  EXPO_ACCESS_TOKEN?: string;
}

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'cache-control': 'no-store',
};

function reply(status: number, body: string, type = 'text/plain; charset=utf-8', extra: Record<string, string> = {}) {
  return new Response(body, { status, headers: { 'content-type': type, ...SECURITY_HEADERS, ...extra } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'Method not allowed\n');
    if (url.pathname === '/ws' || url.pathname === '/health') {
      return env.RELAY.get(env.RELAY.idFromName('global')).fetch(request);
    }
    if (url.pathname === '/privacy') {
      return Response.redirect('https://github.com/SerdarErr/MeshImmune/blob/main/docs/privacy.md', 302);
    }
    if (url.pathname === '/') return reply(200, `MeshImmune relay. Connect the app to wss://${url.host}/ws\n`);
    return reply(404, 'Not found\n');
  },
} satisfies ExportedHandler<Env>;

export class RelayRoom implements DurableObject {
  private readonly relay: Relay;
  private readonly hub: Hub;

  constructor(_state: DurableObjectState, env: Env) {
    const pusher = env.PUSH === 'off' ? null : new ExpoPusher(env.EXPO_ACCESS_TOKEN || undefined);
    this.relay = new Relay({ pusher });
    this.hub = new Hub(this.relay);
    setInterval(() => this.relay.tick(), 10_000);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      const body = { ok: true, online: this.relay.onlineCount, alerts: this.relay.alertCount, push: this.relay.subscriptionCount };
      return reply(200, JSON.stringify(body), 'application/json');
    }
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return reply(426, 'Expected a WebSocket upgrade\n');

    // Set by Cloudflare's edge from the real connection; clients cannot fake it.
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!this.hub.canAdmit(ip)) return reply(503, 'Too many connections\n', undefined, { 'retry-after': '30' });

    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    let session: ReturnType<Hub['admit']> = null;
    const peer = {
      send(text: string) {
        try {
          server.send(text);
        } catch {
          // The socket is closing; the close event cleans up.
        }
      },
      close(code: number) {
        try {
          server.close(code, '');
        } catch {
          // Already closed.
        }
        session?.closed();
      },
    };
    session = this.hub.admit(ip, peer);
    if (!session) return reply(503, 'Too many connections\n');
    const s = session;
    server.addEventListener('message', (e) => {
      if (typeof e.data === 'string') s.message(e.data);
      else peer.close(1003); // Binary messages are not part of the protocol.
    });
    server.addEventListener('close', () => s.closed());
    server.addEventListener('error', () => s.closed());
    return new Response(null, { status: 101, webSocket: client });
  }
}
