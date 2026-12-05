import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en } from '../src/i18n/en.ts';
import { tr } from '../src/i18n/tr.ts';
import { es } from '../src/i18n/es.ts';
import { de } from '../src/i18n/de.ts';
import { fr } from '../src/i18n/fr.ts';
import { pt } from '../src/i18n/pt.ts';
import { DISEASES, SYMPTOMS } from '../src/core/protocol.ts';

const others = { tr, es, de, fr, pt };
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('every language has exactly the English keys', () => {
  const keys = Object.keys(en).sort();
  for (const [code, dict] of Object.entries(others)) {
    assert.deepEqual(Object.keys(dict).sort(), keys, `${code} keys differ`);
  }
});

test('every translation keeps the same placeholders and is not empty', () => {
  for (const [code, dict] of Object.entries(others)) {
    for (const [key, value] of Object.entries(dict)) {
      assert.ok(value.trim().length > 0, `${code}.${key} is empty`);
      assert.deepEqual(placeholders(value), placeholders(en[key as keyof typeof en]), `${code}.${key} placeholders`);
    }
  }
});

test('every symptom has a label', () => {
  for (const s of SYMPTOMS) assert.ok(`sym.${s.key}` in en, `missing sym.${s.key}`);
});

test('every disease has a label', () => {
  for (const d of DISEASES) assert.ok(`disease.${d.key}` in en, `missing disease.${d.key}`);
  assert.ok('disease.unknown' in en);
});
