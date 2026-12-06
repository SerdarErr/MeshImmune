import { createServer, type ServerResponse } from 'node:http';
import { Relay } from './relay.ts';
import { acceptUpgrade, clientIp } from './ws.ts';

/**
 * MeshImmune relay server.
 *
 *   node server/main.ts             (Node 22.18+ / 24, no npm install needed)
 *   PORT=8080 node server/main.ts
 *
 * HTTP  GET /health  -> {"ok":true,"online":N,"alerts":N,"push":N}
 * WS    /ws          -> MeshImmune protocol (see src/core/protocol.ts)
 */

export interface ServerOptions {
  /** Proxies allowed to set X-Forwarded-For (0 = trust nobody). */
  trustProxyHops?: number;
  maxConnections?: number;
  maxConnectionsPerIp?: number;
  /** Messages a connection may send per 10 seconds before it is cut off. */
  maxMessagesPer10s?: number;
  /** A connection must say hello within this time. */
  helloTimeoutMs?: number;
}

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'cache-control': 'no-store',
};

function reply(res: ServerResponse, status: number, type: string, body: string) {
  res.writeHead(status, { 'content-type': type, ...SECURITY_HEADERS });
  res.end(body);
}

export function startServer(port: number, relay = new Relay(), options: ServerOptions = {}) {
  const o = {
    trustProxyHops: 0,
    maxConnections: 20_000,
    maxConnectionsPerIp: 30,
    maxMessagesPer10s: 40,
    helloTimeoutMs: 15_000,
    ...options,
  };
  const perIp = new Map<string, number>();
  let open = 0;

  const server = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply(res, 405, 'text/plain; charset=utf-8', 'Method not allowed\n');
    if (req.url === '/health') {
      return reply(
        res,
        200,
        'application/json',
        JSON.stringify({ ok: true, online: relay.onlineCount, alerts: relay.alertCount, push: relay.subscriptionCount }),
      );
    }
    reply(res, 200, 'text/plain; charset=utf-8', 'MeshImmune relay. Connect the app to wss://<this host>/ws\n');
  });
  // Slow or half-open requests should not tie up the server.
  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 50;

  server.on('upgrade', (req, socket) => {
    const ip = clientIp(req, o.trustProxyHops);
    if (req.url !== '/ws' && !req.url?.startsWith('/ws?')) return socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
    if (open >= o.maxConnections || (perIp.get(ip) ?? 0) >= o.maxConnectionsPerIp) {
      return socket.end('HTTP/1.1 503 Service Unavailable\r\nRetry-After: 30\r\n\r\n');
    }
    const ws = acceptUpgrade(req, socket, { trustProxyHops: o.trustProxyHops });
    if (!ws) return;
    open++;
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);

    const conn = { ip: ws.ip, send: (t: string) => ws.send(t) };
    let windowStart = Date.now();
    let count = 0;
    const helloTimer = setTimeout(() => {
      if (!relay.isMember(conn)) ws.close(1008);
    }, o.helloTimeoutMs);
    helloTimer.unref?.();

    ws.onMessage = (text) => {
      const now = Date.now();
      if (now - windowStart > 10_000) {
        windowStart = now;
        count = 0;
      }
      if (++count > o.maxMessagesPer10s) return ws.close(1008);
      relay.handle(conn, text);
    };
    ws.onClose = () => {
      clearTimeout(helloTimer);
      open--;
      const n = (perIp.get(ip) ?? 1) - 1;
      if (n > 0) perIp.set(ip, n);
      else perIp.delete(ip);
      relay.disconnect(conn);
    };
  });

  const timer = setInterval(() => relay.tick(), 10_000);
  server.on('close', () => clearInterval(timer));
  return new Promise<typeof server>((resolve) => server.listen(port, () => resolve(server)));
}
