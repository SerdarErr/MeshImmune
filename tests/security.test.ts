import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request, type IncomingMessage } from 'node:http';
import { Relay, type Conn } from '../server/relay.ts';
import { startServer } from '../server/index.ts';
import { clientIp, parseFrame } from '../server/ws.ts';
import { offset } from '../src/core/geo.ts';
import {
  ALERT_TTL_MS,
  isSafeRelayUrl,
  MAX_NEARBY_MEMBERS,
  parseServerMessage,
  PROTOCOL_VERSION,
  symptomsToMask,
  type ServerMessage,
} from '../src/core/protocol.ts';

const home = { lat: 41.0082, lng: 28.9784 };

function client(ip = '1.1.1.1') {
  const inbox: ServerMessage[] = [];
  const conn: Conn = { ip, send: (t) => inbox.push(JSON.parse(t)) };
  const of = <T extends ServerMessage['t']>(t: T) => inbox.filter((m) => m.t === t) as Extract<ServerMessage, { t: T }>[];
  return { conn, inbox, of };
}

const hello = (id: string, pos = home, radiusKm = 3) =>
  JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, id, pos, radiusKm });
const pos = (p: typeof home, radiusKm = 3) => JSON.stringify({ t: 'pos', pos: p, radiusKm });

test('one hello per connection, and ids cannot be hijacked', () => {
  const relay = new Relay();
  const a = client('1.1.1.1');
  const b = client('2.2.2.2');
  relay.handle(a.conn, hello('aaaaaaaa'));
  relay.handle(a.conn, hello('a2a2a2a2'));
  assert.equal(a.of('error').at(-1)?.code, 'bad_message', 'second hello resets nothing');

  relay.handle(b.conn, hello('aaaaaaaa'));
  assert.equal(b.of('error').at(-1)?.code, 'bad_message', 'a live id cannot be taken over');
  assert.equal(b.of('welcome').length, 0);
});

test('position updates are throttled and teleporting is capped', () => {
  let now = 1_000_000;
  const relay = new Relay({ now: () => now });
  const a = client();
  relay.handle(a.conn, hello('aaaaaaaa'));
  const nearby = () => a.of('nearby').length;

  const before = nearby();
  relay.handle(a.conn, pos(offset(home, 0.5, 0)));
  assert.equal(nearby(), before, 'updates closer together than the minimum interval are dropped');

  // Jump 50 km every 5 seconds: the first few count as real travel or GPS fixes, then they are ignored.
  let accepted = 0;
  for (let i = 1; i <= 6; i++) {
    now += 5_000;
    const n = nearby();
    relay.handle(a.conn, pos(offset(home, 50 * i, 90)));
    if (nearby() > n) accepted++;
  }
  assert.equal(accepted, 3);

  // Walking-speed moves from the last accepted spot still go through.
  now += 60_000;
  const n = nearby();
  relay.handle(a.conn, pos(offset(offset(home, 150, 90), 0.3, 0)));
  assert.equal(nearby(), n + 1);
});

test('one area cannot be flooded with alerts from many phones', () => {
  const relay = new Relay({ alertsPerCell: 2, reportsPerIp: 100 });
  const viewer = client('9.9.9.9');
  relay.handle(viewer.conn, hello('ffffffff'));
  const codes: (string | undefined)[] = [];
  for (let i = 0; i < 4; i++) {
    const c = client(`10.0.0.${i + 1}`);
    relay.handle(c.conn, hello(`a${i}a${i}a${i}a${i}`));
    relay.handle(c.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: symptomsToMask(['cough']) }));
    codes.push(c.of('error').at(-1)?.code);
  }
  assert.deepEqual(codes, [undefined, undefined, 'rate_limited', 'rate_limited']);
  assert.equal(viewer.of('alert').length, 2);
});

test('X-Forwarded-For is ignored unless a proxy is trusted', () => {
  const req = (xff?: string) =>
    ({ socket: { remoteAddress: '203.0.113.9' }, headers: xff ? { 'x-forwarded-for': xff } : {} }) as unknown as IncomingMessage;
  assert.equal(clientIp(req('1.2.3.4')), '203.0.113.9', 'spoofed header is ignored by default');
  assert.equal(clientIp(req('6.6.6.6, 1.2.3.4'), 1), '1.2.3.4', 'one trusted hop: the address the proxy saw');
  assert.equal(clientIp(req('6.6.6.6, 1.2.3.4'), 2), '6.6.6.6');
  assert.equal(clientIp(req('<script>'), 1), '203.0.113.9', 'garbage falls back to the socket address');
  assert.equal(clientIp(req(), 1), '203.0.113.9');
});

function clientFrame(opcode: number, payload: Buffer, { mask = true, fin = true, rsv = 0 } = {}) {
  const key = Buffer.from([1, 2, 3, 4]);
  const len = payload.length;
  const head = Buffer.alloc(len < 126 ? 2 : 4);
  head[0] = (fin ? 0x80 : 0) | rsv | opcode;
  head[1] = (mask ? 0x80 : 0) | (len < 126 ? len : 126);
  if (len >= 126) head.writeUInt16BE(len, 2);
  const body = mask ? Buffer.from(payload.map((b, i) => b ^ key[i & 3])) : payload;
  return Buffer.concat([head, ...(mask ? [key] : []), body]);
}

test('the WebSocket parser rejects malformed and oversized frames', () => {
  const ok = parseFrame(clientFrame(0x1, Buffer.from('hi')));
  assert.ok(typeof ok === 'object' && ok.payload.toString() === 'hi');
  assert.equal(parseFrame(clientFrame(0x1, Buffer.from('hi'), { mask: false })), 'invalid', 'clients must mask');
  assert.equal(parseFrame(clientFrame(0x1, Buffer.from('hi'), { rsv: 0x40 })), 'invalid', 'no extensions');
  assert.equal(parseFrame(clientFrame(0x1, Buffer.from('hi'), { fin: false })), 'invalid', 'no fragmentation');
  assert.equal(parseFrame(clientFrame(0x9, Buffer.alloc(126))), 'invalid', 'control frames are small');
  assert.equal(parseFrame(clientFrame(0x1, Buffer.alloc(5000))), 'too_big');
  const huge = Buffer.from([0x81, 0xff, 0, 0, 0, 0, 0xff, 0xff, 0xff, 0xff]);
  assert.equal(parseFrame(huge), 'too_big', '64-bit lengths are refused before any allocation');
  assert.equal(parseFrame(clientFrame(0x1, Buffer.from('hello')).subarray(0, 5)), 'incomplete');
});

test('the app drops malformed or hostile relay messages', () => {
  const now = Date.now();
  const alert = { id: 'abcdef12', kind: 'alert', symptoms: 1, severity: 1, lat: 41, lng: 29, createdAt: now };
  const ok = (a: object) => parseServerMessage(JSON.stringify({ t: 'alert', alert: { ...alert, ...a } }));

  assert.ok(ok({}));
  assert.equal(ok({ createdAt: now + 3_600_000 }), null, 'reports from the future');
  assert.equal(ok({ createdAt: now - ALERT_TTL_MS - 1 }), null, 'expired reports');
  assert.equal(ok({ severity: 7 }), null);
  assert.equal(ok({ lat: 123 }), null);
  assert.equal(ok({ id: '<img src=x>' }), null);
  assert.equal(ok({ disease: 'made_up' }), null);
  assert.equal(ok({ symptoms: 2 ** 30 }), null, 'unknown symptom bits');

  const member = { id: 'abc123', lat: 41, lng: 29 };
  assert.ok(parseServerMessage(JSON.stringify({ t: 'nearby', members: [member] })));
  const tooMany = Array.from({ length: MAX_NEARBY_MEMBERS + 1 }, () => member);
  assert.equal(parseServerMessage(JSON.stringify({ t: 'nearby', members: tooMany })), null);
  assert.equal(parseServerMessage(JSON.stringify({ t: 'nearby', members: [{ ...member, id: 42 }] })), null);
  assert.equal(parseServerMessage(JSON.stringify({ t: 'error', code: 'please_open_this_link' })), null);
  assert.equal(parseServerMessage(JSON.stringify({ t: 'welcome', serverTime: 'soon' })), null);
  assert.equal(parseServerMessage('x'.repeat(300 * 1024)), null);
});

test('relay addresses must be encrypted unless they are local', () => {
  for (const url of ['wss://relay.example.org/ws', 'wss://[2001:db8::1]:443/ws', 'ws://localhost:8080/ws', 'ws://127.0.0.1:8080/ws', 'ws://192.168.1.20:8080/ws', 'ws://10.0.0.5/ws', 'ws://172.20.0.2/ws', 'ws://[::1]:8080/ws']) {
    assert.ok(isSafeRelayUrl(url), url);
  }
  for (const url of ['ws://relay.example.org/ws', 'ws://8.8.8.8/ws', 'ws://172.32.0.1/ws', 'ws://localhost.evil.com/ws', 'http://relay.example.org', 'javascript:alert(1)', 'wss://', 'wss://a b/ws']) {
    assert.ok(!isSafeRelayUrl(url), url);
  }
});

const openWs = (url: string) =>
  new Promise<WebSocket>((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.onopen = () => resolve(ws);
    ws.onerror = () => reject(new Error('refused'));
  });
const closed = (ws: WebSocket) => new Promise<number>((resolve) => (ws.onclose = (e) => resolve(e.code)));

test('the server caps connections per IP, floods and silent connections', async () => {
  const server = await startServer(0, new Relay(), { maxConnectionsPerIp: 2, maxMessagesPer10s: 5, helloTimeoutMs: 300 });
  const port = (server.address() as { port: number }).port;
  const url = `ws://127.0.0.1:${port}/ws`;
  try {
    const a = await openWs(url);
    a.send(hello('aaaaaaaa'));
    const b = await openWs(url);
    await assert.rejects(openWs(url), 'third connection from the same IP is refused');

    // b never says hello: it is dropped.
    assert.equal(await closed(b), 1008);

    // a floods: it is cut off.
    const aClosed = closed(a);
    for (let i = 0; i < 10; i++) a.send(JSON.stringify({ t: 'pos', pos: home, radiusKm: 3 }));
    assert.equal(await aClosed, 1008);

    const res = await fetch(`http://127.0.0.1:${port}/health`, { method: 'POST' });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const status = await new Promise<number>((resolve, reject) => {
      const r = request({ port, host: '127.0.0.1', path: '/ws', headers: { connection: 'Upgrade', upgrade: 'websocket' } });
      r.on('response', (res) => resolve(res.statusCode ?? 0));
      r.on('upgrade', () => resolve(101));
      r.on('error', reject);
      r.end();
    });
    assert.equal(status, 400, 'an upgrade without a valid key is refused');
  } finally {
    server.close();
    server.closeAllConnections?.();
  }
});
