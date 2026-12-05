import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decode,
  encode,
  fromBase64,
  maskToSymptoms,
  MsgType,
  severityFromMask,
  symptomsToMask,
  toBase64,
  type MeshMessage,
} from '../src/core/protocol.ts';
import { MeshNode, type AlertEvent, type Transport } from '../src/core/mesh.ts';
import { estimateDistance } from '../src/core/risk.ts';

let seed = 1;
const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0);

/** In-memory radio: each node hears its neighbours' broadcasts. */
class FakeRadio {
  private nodes = new Map<string, (b: Uint8Array, rssi: number) => void>();
  private links = new Map<string, Set<string>>();
  link(a: string, b: string) {
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!this.links.has(x)) this.links.set(x, new Set());
      this.links.get(x)!.add(y);
    }
  }
  transport(name: string): Transport {
    return {
      start: async (cb) => void this.nodes.set(name, cb),
      stop: async () => void this.nodes.delete(name),
      broadcast: async (bytes) => {
        for (const peer of this.links.get(name) ?? []) this.nodes.get(peer)?.(bytes, -60);
      },
    };
  }
}

const sample: MeshMessage = {
  version: 1,
  type: MsgType.Alert,
  ttl: 4,
  id: 0xdeadbeef,
  origin: 0x12345678,
  severity: 2,
  symptoms: symptomsToMask(['fever', 'cough']),
  createdMin: 29_000_000,
};

test('frame round-trips through encode/decode and base64', () => {
  const bytes = encode(sample);
  assert.equal(bytes.length, 18);
  assert.deepEqual(decode(fromBase64(toBase64(bytes))), sample);
});

test('decode rejects garbage and unknown versions', () => {
  assert.equal(decode(new Uint8Array(5)), null);
  const bad = encode(sample);
  bad[0] = 9;
  assert.equal(decode(bad), null);
});

test('symptom masks and severity', () => {
  const mask = symptomsToMask(['fever', 'breath']);
  assert.deepEqual(maskToSymptoms(mask).map((s) => s.key), ['fever', 'breath']);
  assert.equal(severityFromMask(0), 0);
  assert.equal(severityFromMask(symptomsToMask(['fatigue'])), 1);
  assert.equal(severityFromMask(mask), 2);
  assert.equal(severityFromMask(symptomsToMask(['fever', 'breath', 'cough'])), 3);
});

test('distance estimate is monotonic', () => {
  assert.ok(estimateDistance(-50) < estimateDistance(-70));
});

test('alert spreads over the mesh, loses a hop each time and stops at ttl', async () => {
  // Chain: a - b - c - d - e - f   (maxTtl 4 => reaches 4 hops from a: b,c,d,e)
  const radio = new FakeRadio();
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  for (let i = 0; i < names.length - 1; i++) radio.link(names[i], names[i + 1]);
  const got: Record<string, AlertEvent[]> = {};
  const nodes = names.map((n) => {
    got[n] = [];
    return new MeshNode({ transport: radio.transport(n), random, onAlert: (e) => got[n].push(e) });
  });
  for (const node of nodes) await node.start();

  await nodes[0].report(symptomsToMask(['fever', 'breath']));

  assert.equal(got.a.length, 0, 'reporter does not alert itself');
  assert.equal(got.b.length, 1);
  assert.equal(got.b[0].exposure.hops, 0);
  assert.equal(got.c[0].exposure.hops, 1);
  assert.equal(got.e.length, 1);
  assert.equal(got.f.length, 0, 'ttl exhausted');
  assert.equal(got.b[0].exposure.level, 'high');
});

test('duplicates in a loop are delivered once', async () => {
  const radio = new FakeRadio();
  radio.link('a', 'b');
  radio.link('b', 'c');
  radio.link('c', 'a');
  const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
  const nodes = ['a', 'b', 'c'].map(
    (n) => new MeshNode({ transport: radio.transport(n), random, onAlert: () => counts[n]++ }),
  );
  for (const node of nodes) await node.start();
  await nodes[0].report(symptomsToMask(['cough']));
  assert.deepEqual(counts, { a: 0, b: 1, c: 1 });
});

test('reports are rate limited and stale alerts are ignored', async () => {
  let now = 29_000_000 * 60_000;
  const radio = new FakeRadio();
  radio.link('a', 'b');
  let alerts = 0;
  const a = new MeshNode({ transport: radio.transport('a'), random, now: () => now });
  const b = new MeshNode({ transport: radio.transport('b'), random, now: () => now, onAlert: () => alerts++ });
  await a.start();
  await b.start();
  assert.ok(await a.report(1));
  assert.equal(await a.report(1), null);
  now += 31 * 60_000;
  assert.ok(await a.report(1));
  assert.equal(alerts, 2);

  const old = encode({ ...sample, id: 42, createdMin: Math.floor(now / 60_000) - 25 * 60 });
  assert.equal(await b.receive(old, -60), null);
});

test('ephemeral id rotates', () => {
  let now = 0;
  const node = new MeshNode({ transport: new FakeRadio().transport('x'), random, now: () => now });
  const first = node.ephemeralId();
  assert.equal(node.ephemeralId(), first);
  now += 16 * 60_000;
  assert.notEqual(node.ephemeralId(), first);
});
