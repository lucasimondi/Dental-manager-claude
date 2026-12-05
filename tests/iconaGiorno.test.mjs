import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { msAllaMezzanotte } from '../shared/altro/giorno.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('il giorno cambia alla mezzanotte locale', () => {
  assert.equal(msAllaMezzanotte(new Date(2026, 11, 5, 23, 59, 0)), 60_000);
  assert.equal(msAllaMezzanotte(new Date(2026, 11, 31, 0, 0, 0)), 24 * 3600_000);
});

test('Personal usa l\'icona col giorno in testata e accesso; la Home del telefono resta fissa', () => {
  assert.match(read('personal/src/App.jsx'), /<IconaGiorno size=\{24\}/);
  assert.equal(read('personal/src/Accesso.jsx').match(/<IconaGiorno size=\{56\}/g)?.length, 2);
  assert.match(read('public/personal.webmanifest'), /poliedron-v3-512\.png/);
  const src = read('shared/altro/IconaGiorno.jsx');
  assert.match(src, /visibilitychange/);
  assert.match(src, /getDate\(\)/);
});
