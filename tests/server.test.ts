import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Relay, type Conn } from '../server/relay.ts';
import { startServer } from '../server/index.ts';
import type { PushMessage, Pusher } from '../server/push.ts';
import { offset } from '../src/core/geo.ts';
import { PROTOCOL_VERSION, symptomsToMask, type ServerMessage } from '../src/core/protocol.ts';

const home = { lat: 41.0082, lng: 28.9784 };

function client(ip = '1.1.1.1') {
  const inbox: ServerMessage[] = [];
  const conn: Conn = { ip, send: (t) => inbox.push(JSON.parse(t)) };
  const of = <T extends ServerMessage['t']>(t: T) => inbox.filter((m) => m.t === t) as Extract<ServerMessage, { t: T }>[];
  return { conn, inbox, of };
}

const hello = (id: string, pos = home, radiusKm = 3) =>
  JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, id, pos, radiusKm });

test('alerts reach members inside their radius only', () => {
  const relay = new Relay();
  const a = client('1.1.1.1');
  const near = client('2.2.2.2');
  const far = client('3.3.3.3');
  relay.handle(a.conn, hello('aaaaaaaa'));
  relay.handle(near.conn, hello('bbbbbbbb', offset(home, 1, 45)));
  relay.handle(far.conn, hello('cccccccc', offset(home, 12, 45)));

  relay.handle(a.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: symptomsToMask(['fever', 'breath']) }));

  assert.equal(near.of('alert').length, 1);
  assert.equal(near.of('alert')[0].alert.severity, 2);
  assert.equal(far.of('alert').length, 0);
  assert.equal(a.of('alert').length, 0, 'reporter does not get its own alert');
});

test('positions are blurred and nearby lists respect the radius', () => {
  const relay = new Relay({ minPosIntervalMs: 0 });
  const a = client();
  const b = client('2.2.2.2');
  const exact = offset(home, 0.5, 10);
  relay.handle(b.conn, hello('bbbbbbbb', exact));
  relay.handle(a.conn, hello('aaaaaaaa', home, 1));
  const list = a.of('nearby').at(-1)!.members;
  assert.equal(list.length, 1);
  assert.notDeepEqual({ lat: list[0].lat, lng: list[0].lng }, exact, 'exact location is never shared');
  assert.equal(list[0].id.length, 6, 'only a short id prefix is shared');

  relay.handle(a.conn, JSON.stringify({ t: 'pos', pos: offset(home, 20, 180), radiusKm: 1 }));
  assert.equal(a.of('nearby').at(-1)!.members.length, 0);
});

test('reported members are coloured on the map until they send all-clear', () => {
  let now = 1_000_000;
  const relay = new Relay({ now: () => now });
  const sick = client('1.1.1.1');
  const viewer = client('2.2.2.2');
  relay.handle(sick.conn, hello('aaaaaaaa'));
  relay.handle(viewer.conn, hello('bbbbbbbb'));
  relay.handle(sick.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: 1 }));
  relay.tick();
  assert.equal(viewer.of('nearby').at(-1)!.members[0].severity, 1);
  now += 31 * 60_000;
  relay.handle(sick.conn, JSON.stringify({ t: 'report', kind: 'clear', symptoms: 0 }));
  relay.tick();
  assert.equal(viewer.of('nearby').at(-1)!.members[0].severity, undefined);
});

test('rate limiting per person and per IP, and late joiners get recent alerts', () => {
  let now = 5_000_000;
  const relay = new Relay({ now: () => now, reportsPerIp: 2 });
  const a = client('9.9.9.9');
  relay.handle(a.conn, hello('aaaaaaaa'));
  relay.handle(a.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: 1 }));
  relay.handle(a.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: 1 }));
  assert.equal(a.of('error').at(-1)!.code, 'rate_limited');

  const b = client('9.9.9.9');
  relay.handle(b.conn, hello('bbbbbbbb'));
  relay.handle(b.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: 2 }));
  const c = client('9.9.9.9');
  relay.handle(c.conn, hello('cccccccc'));
  relay.handle(c.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: 2 }));
  assert.equal(c.of('error').at(-1)!.code, 'rate_limited', 'third report from the same IP is blocked');

  const late = client('4.4.4.4');
  relay.handle(late.conn, hello('dddddddd'));
  assert.equal(late.of('alert').length, 2);

  now += 25 * 60 * 60_000;
  const later = client('5.5.5.5');
  relay.handle(later.conn, hello('eeeeeeee'));
  assert.equal(later.of('alert').length, 0, 'alerts expire after 24 h');
});

test('invalid messages are rejected', () => {
  const relay = new Relay();
  const a = client();
  relay.handle(a.conn, '{"t":"report","kind":"alert","symptoms":1}');
  assert.equal(a.of('error')[0].code, 'not_ready');
  relay.handle(a.conn, 'garbage');
  assert.equal(a.of('error')[1].code, 'bad_message');
});

test('end to end over a real WebSocket', async () => {
  const server = await startServer(0);
  const port = (server.address() as { port: number }).port;
  const url = `ws://127.0.0.1:${port}/ws`;

  const open = (id: string, pos: typeof home) =>
    new Promise<{ ws: WebSocket; inbox: ServerMessage[] }>((resolve, reject) => {
      const ws = new WebSocket(url);
      const inbox: ServerMessage[] = [];
      ws.onmessage = (e) => inbox.push(JSON.parse(String(e.data)));
      ws.onerror = reject;
      ws.onopen = () => {
        ws.send(hello(id, pos));
        resolve({ ws, inbox });
      };
    });

  const a = await open('aaaaaaaa', home);
  const b = await open('bbbbbbbb', offset(home, 0.4, 90));
  await new Promise((r) => setTimeout(r, 100));
  a.ws.send(JSON.stringify({ t: 'report', kind: 'alert', symptoms: symptomsToMask(['cough']) }));
  await new Promise((r) => setTimeout(r, 200));

  assert.ok(b.inbox.some((m) => m.t === 'welcome'));
  const alert = b.inbox.find((m) => m.t === 'alert');
  assert.ok(alert && alert.t === 'alert' && alert.alert.symptoms === symptomsToMask(['cough']));

  const health = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
  assert.equal(health.online, 2);

  a.ws.close();
  b.ws.close();
  await new Promise((r) => setTimeout(r, 100));
  server.close();
  server.closeAllConnections?.();
});

test('a named disease travels with the alert and sets its minimum severity', () => {
  const relay = new Relay();
  const a = client('1.1.1.1');
  const b = client('2.2.2.2');
  relay.handle(a.conn, hello('aaaaaaaa'));
  relay.handle(b.conn, hello('bbbbbbbb'));
  relay.handle(a.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: 0, disease: 'meningitis' }));
  const got = b.of('alert')[0].alert;
  assert.equal(got.disease, 'meningitis');
  assert.equal(got.severity, 3);
});

const TOKEN_A = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';
const TOKEN_B = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';

function fakePusher(gone: string[] = []) {
  const sent: PushMessage[] = [];
  const pusher: Pusher = {
    send: async (messages) => {
      sent.push(...messages);
      return messages.map((m) => ({ to: m.to, gone: gone.includes(m.to) }));
    },
  };
  return { pusher, sent };
}
const push = (token: string | null, lang = 'en') => JSON.stringify({ t: 'push', token, lang });
const flush = () => new Promise((r) => setTimeout(r, 0));

test('phones with the app closed get a push in their language, connected ones do not', async () => {
  let now = 1_000_000;
  const { pusher, sent } = fakePusher();
  const relay = new Relay({ now: () => now, pusher });
  const sleeper = client('2.2.2.2');
  relay.handle(sleeper.conn, hello('bbbbbbbb', offset(home, 1, 0)));
  relay.handle(sleeper.conn, push(TOKEN_B, 'tr'));
  relay.disconnect(sleeper.conn);

  const awake = client('3.3.3.3');
  relay.handle(awake.conn, hello('cccccccc', offset(home, 1, 90)));
  relay.handle(awake.conn, push(TOKEN_A));

  const sick = client('1.1.1.1');
  relay.handle(sick.conn, hello('aaaaaaaa'));
  relay.handle(sick.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: symptomsToMask(['fever', 'breath']) }));
  await flush();

  assert.equal(sent.length, 1, 'only the disconnected phone is pushed');
  assert.equal(sent[0].to, TOKEN_B);
  assert.ok(sent[0].title.length > 0);
  assert.ok(sent[0].body.includes('Ateş'), 'text is in the phone language');
  assert.equal(awake.of('alert').length, 1, 'the connected phone gets it over the socket');
});

test('pushes respect the radius, low risk, cooldown, unsubscribe and dead tokens', async () => {
  let now = 5_000_000;
  const { pusher, sent } = fakePusher([TOKEN_A]);
  const relay = new Relay({ now: () => now, pusher });
  const far = client('2.2.2.2');
  relay.handle(far.conn, hello('bbbbbbbb', offset(home, 8, 0), 3));
  relay.handle(far.conn, push(TOKEN_B));
  relay.disconnect(far.conn);
  const near = client('3.3.3.3');
  relay.handle(near.conn, hello('cccccccc', offset(home, 2, 0)));
  relay.handle(near.conn, push(TOKEN_A));
  relay.disconnect(near.conn);

  const report = (ip: string, id: string, symptoms: string[]) => {
    const c = client(ip);
    relay.handle(c.conn, hello(id));
    relay.handle(c.conn, JSON.stringify({ t: 'report', kind: 'alert', symptoms: symptomsToMask(symptoms) }));
  };
  report('1.1.1.1', 'aaaaaaaa', ['headache']);
  await flush();
  assert.equal(sent.length, 0, 'a low risk report wakes nobody');

  report('1.1.1.2', 'dddddddd', ['fever', 'breath']);
  await flush();
  assert.deepEqual(sent.map((m) => m.to), [TOKEN_A], 'out of radius is not pushed');
  assert.equal(relay.subscriptionCount, 1, 'a token the push service rejects is forgotten');

  const again = client('3.3.3.3');
  relay.handle(again.conn, hello('eeeeeeee', offset(home, 0.5, 0)));
  relay.handle(again.conn, push(TOKEN_A));
  relay.handle(again.conn, push(null));
  relay.disconnect(again.conn);
  assert.equal(relay.subscriptionCount, 1, 'turning background alerts off removes the subscription');

  now += 8 * 24 * 60 * 60_000;
  relay.tick();
  assert.equal(relay.subscriptionCount, 0, 'subscriptions expire after a week away');
});

test('push messages are validated', () => {
  const relay = new Relay();
  const a = client();
  relay.handle(a.conn, hello('aaaaaaaa'));
  relay.handle(a.conn, push('not-a-token'));
  relay.handle(a.conn, push(TOKEN_A, 'english'));
  assert.equal(a.of('error').filter((e) => e.code === 'bad_message').length, 2);
  assert.equal(relay.subscriptionCount, 0);
});
