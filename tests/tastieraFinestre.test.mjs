import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fitToVisualViewport } from '../src/components/ui/fitToVisualViewport.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('operatori e poltrone si caricano quando lo studio è noto', () => {
  const src = read('src/components/GestioneRisorseAgenda.jsx');
  assert.match(src, /\[features\?\.multi_operatore, tipo, studioId\]/);
  assert.match(src, /const load = async \(\) => \{\n    if \(!studioId\) return;/);
  assert.match(src, /if \(!form\.nome\.trim\(\) \|\| !studioId\) return;/);
});

test('la chat di Poliedron segue la tastiera anche dentro Poliedra sul telefono', () => {
  assert.match(read('src/App.jsx'), /usePhoneViewport\(\(phoneApp \|\| isMobile\) && page === 'chat'\)/);
});

test('su telefono la finestra non supera mai lo sfondo che segue la tastiera', () => {
  const css = read('src/styles/designTokens.css');
  assert.match(css, /max-height: min\(82dvh, 680px, 100%\) !important;/);
  assert.match(css, /max-height: min\(100dvh, 100%\) !important;/);
});

test('con la tastiera aperta il campo attivo torna in vista', () => {
  const ascoltatori = {};
  const vv = { height: 844, offsetTop: 0, addEventListener: (t, f) => { ascoltatori[t] = f; }, removeEventListener: () => {} };
  let scrollato = null;
  const campo = { tagName: 'INPUT', scrollIntoView: o => { scrollato = o; } };
  const el = { style: { top: '', bottom: '' }, contains: x => x === campo };
  const g = { visualViewport: vv, innerHeight: 844, document: { activeElement: campo }, requestAnimationFrame: f => f() };
  const stop = fitToVisualViewport(el, g);
  assert.equal(scrollato, null);
  vv.height = 500; ascoltatori.resize();
  assert.equal(el.style.bottom, '344px');
  assert.deepEqual(scrollato, { block: 'center', inline: 'nearest' });
  scrollato = null; vv.height = 844; ascoltatori.resize();
  assert.equal(scrollato, null, 'nessuno scroll quando la tastiera si chiude');
  stop();
});
