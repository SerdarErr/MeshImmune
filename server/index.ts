import { createServer } from 'node:http';
import { Relay } from './relay.ts';
import { acceptUpgrade } from './ws.ts';

/**
 * MeshImmune relay server.
 *
 *   node server/main.ts             (Node 22.18+ / 24, no npm install needed)
 *   PORT=8080 node server/main.ts
 *
 * HTTP  GET /health  -> {"ok":true,"online":N,"alerts":N,"push":N}
 * WS    /ws          -> MeshImmune protocol (see src/core/protocol.ts)
 */

export function startServer(port: number, relay = new Relay()) {
  const server = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, online: relay.onlineCount, alerts: relay.alertCount, push: relay.subscriptionCount }));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('MeshImmune relay. Connect the app to ws://<this host>/ws\n');
  });

  server.on('upgrade', (req, socket) => {
    if (!req.url?.startsWith('/ws')) return socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
    const ws = acceptUpgrade(req, socket);
    if (!ws) return;
    const conn = { ip: ws.ip, send: (t: string) => ws.send(t) };
    ws.onMessage = (text) => relay.handle(conn, text);
    ws.onClose = () => relay.disconnect(conn);
  });

  const timer = setInterval(() => relay.tick(), 10_000);
  server.on('close', () => clearInterval(timer));
  return new Promise<typeof server>((resolve) => server.listen(port, () => resolve(server)));
}
