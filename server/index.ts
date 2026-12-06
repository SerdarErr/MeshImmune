import { createServer, type ServerResponse } from 'node:http';
import { Relay } from './relay.ts';
import { Hub, type HubOptions } from './hub.ts';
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

export interface ServerOptions extends HubOptions {
  /** Proxies allowed to set X-Forwarded-For (0 = trust nobody). */
  trustProxyHops?: number;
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

/** A bare HTTP response for refusing a WebSocket upgrade on the raw socket. */
function httpStatus(status: string, ...headers: string[]): string {
  return [`HTTP/1.1 ${status}`, ...headers, '', ''].join(String.fromCharCode(13, 10));
}

export function startServer(port: number, relay = new Relay(), options: ServerOptions = {}) {
  const trustProxyHops = options.trustProxyHops ?? 0;
  const hub = new Hub(relay, options);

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
    const ip = clientIp(req, trustProxyHops);
    if (req.url !== '/ws' && !req.url?.startsWith('/ws?')) return socket.end(httpStatus('404 Not Found'));
    if (!hub.canAdmit(ip)) return socket.end(httpStatus('503 Service Unavailable', 'Retry-After: 30'));
    const ws = acceptUpgrade(req, socket, { trustProxyHops });
    if (!ws) return;
    const session = hub.admit(ip, ws)!;
    ws.onMessage = (text) => session.message(text);
    ws.onClose = () => session.closed();
  });

  const timer = setInterval(() => relay.tick(), 10_000);
  server.on('close', () => clearInterval(timer));
  return new Promise<typeof server>((resolve) => server.listen(port, () => resolve(server)));
}
