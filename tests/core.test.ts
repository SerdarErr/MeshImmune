import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  maskToSymptoms,
  parseClientMessage,
  PROTOCOL_VERSION,
  severityFromMask,
  symptomsToMask,
  type Alert,
} from '../src/core/protocol.ts';
import { circlePolygon, distanceKm, offset, snapToGrid } from '../src/core/geo.ts';
import { assess, worstLevel } from '../src/core/risk.ts';

const istanbul = { lat: 41.0082, lng: 28.9784 };

test('symptom masks and severity', () => {
  const mask = symptomsToMask(['fever', 'breath']);
  assert.deepEqual(maskToSymptoms(mask), ['fever', 'breath']);
  assert.equal(severityFromMask(0), 0);
  assert.equal(severityFromMask(symptomsToMask(['fatigue'])), 1);
  assert.equal(severityFromMask(mask), 2);
  assert.equal(severityFromMask(symptomsToMask(['fever', 'breath', 'cough'])), 3);
});

test('client messages are strictly validated', () => {
  const hello = { t: 'hello', v: PROTOCOL_VERSION, id: 'abcdef0123456789', pos: istanbul, radiusKm: 3 };
  assert.deepEqual(parseClientMessage(JSON.stringify(hello)), hello);
  assert.equal(parseClientMessage(JSON.stringify({ ...hello, radiusKm: 500 })), null);
  assert.equal(parseClientMessage(JSON.stringify({ ...hello, id: '<script>' })), null);
  assert.equal(parseClientMessage(JSON.stringify({ ...hello, pos: { lat: 200, lng: 0 } })), null);
  assert.equal(parseClientMessage(JSON.stringify({ t: 'report', kind: 'alert', symptoms: 0 })), null);
  assert.equal(parseClientMessage(JSON.stringify({ t: 'report', kind: 'alert', symptoms: 1 << 20 })), null);
  assert.equal(parseClientMessage('not json'), null);
  assert.equal(parseClientMessage('x'.repeat(5000)), null);
});

test('geo helpers', () => {
  const p = offset(istanbul, 2, 90);
  assert.ok(Math.abs(distanceKm(istanbul, p) - 2) < 0.01);
  const a = snapToGrid(istanbul);
  const b = snapToGrid({ lat: istanbul.lat + 0.0001, lng: istanbul.lng + 0.0001 });
  assert.deepEqual(a, b, 'nearby points share one grid cell');
  assert.ok(distanceKm(istanbul, a) < 0.2);
  const ring = circlePolygon(istanbul, 1, 36);
  assert.equal(ring.length, 37);
  assert.deepEqual(ring[0], ring[36]);
});

test('risk depends on severity, distance and age', () => {
  const now = Date.now();
  const alert = (sev: number, km: number, ageMin = 0, mask = 1): Alert => ({
    id: 'x', kind: 'alert', symptoms: mask, severity: sev, ...offset(istanbul, km, 0), createdAt: now - ageMin * 60_000,
  });
  assert.equal(assess(alert(3, 0.1), istanbul, now).level, 'high');
  assert.equal(assess(alert(2, 0.8), istanbul, now).level, 'medium');
  assert.equal(assess(alert(1, 8), istanbul, now).level, 'low');
  assert.ok(assess(alert(3, 0.1, 0, symptomsToMask(['breath'])), istanbul, now).advice.includes('advice.breath'));
  assert.equal(assess({ ...alert(0, 0.1), kind: 'clear' }, istanbul, now).level, 'low');
  assert.equal(worstLevel(['low', 'high']), 'high');
  assert.equal(worstLevel([]), null);
});

test('diseases: validation, severity floor and advice', async () => {
  const { DISEASES, severityOf } = await import('../src/core/protocol.ts');
  const keys = DISEASES.map((d) => d.key);
  assert.equal(new Set(keys).size, keys.length, 'disease keys are unique');
  for (const d of DISEASES) for (const s of d.symptoms) assert.ok(maskToSymptoms(symptomsToMask([s])).includes(s), `${d.key}: ${s}`);

  const report = (x: object) => parseClientMessage(JSON.stringify({ t: 'report', kind: 'alert', ...x }));
  assert.deepEqual(report({ symptoms: 0, disease: 'measles' }), { t: 'report', kind: 'alert', symptoms: 0, disease: 'measles' });
  assert.equal(report({ symptoms: 1, disease: 'ebola-x' }), null, 'unknown disease is rejected');
  assert.equal(report({ symptoms: 0 }), null, 'nothing reported is rejected');

  assert.equal(severityOf(symptomsToMask(['eyes']), 'measles'), 3, 'disease raises severity');
  assert.equal(severityOf(symptomsToMask(['fever', 'breath', 'cough'])), 3);
  assert.equal(severityOf(symptomsToMask(['fever', 'breath', 'cough']), 'cold'), 3, 'disease never lowers it');

  const now = Date.now();
  const a = (disease: string, mask: number) =>
    assess({ id: 'x', kind: 'alert', symptoms: mask, severity: 2, disease: disease as any, ...istanbul, createdAt: now }, istanbul, now).advice;
  assert.ok(a('measles', 1).includes('advice.air') && a('measles', 1).includes('advice.vaccine'));
  const noro = a('norovirus', symptomsToMask(['diarrhea']));
  assert.ok(noro.includes('advice.water') && !noro.includes('advice.gut'), 'no duplicate stomach advice');
  assert.ok(!a('scabies', 1).includes('advice.vaccine'));
});
