import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { C_LIGHT, C_DARK } from '../src/lib/utils.js';

const leggi = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('PASTELLO-TUTTO: palette dell\'app Studio lilla/rosa, stessi nomi di prima', () => {
  assert.equal(C_LIGHT.pri, '#6D55D8');
  assert.equal(C_LIGHT.priD, '#5A43C0');
  assert.equal(C_LIGHT.txt, '#1E1B2E');
  assert.equal(C_DARK.pri, '#8471EC');
  for (const k of ['bg', 'sur', 'pri', 'priL', 'priD', 'acc', 'suc', 'sucL', 'war', 'dan', 'danL', 'pur', 'purL', 'txt', 'txm', 'txl', 'brd']) {
    assert.match(C_LIGHT[k], /^#[0-9A-F]{6}$/, `C_LIGHT.${k}`);
    assert.match(C_DARK[k], /^#[0-9A-F]{6}$/, `C_DARK.${k}`);
  }
});

test('PASTELLO-TUTTO: i token Pastello si caricano dopo gli altri fogli', async () => {
  const app = await leggi('src/App.jsx');
  assert.ok(app.indexOf("import './styles/pastelloTutto.css'") > app.indexOf("import './components/DesktopGrafica.css'"));
  const css = await leggi('src/styles/pastelloTutto.css');
  assert.match(css, /:root:root \{[^}]*--pol-brand-pri: #6d55d8;/);
  assert.match(css, /:root:root\[data-theme="dark"\] \{[^}]*--pol-brand-pri: #8471ec;/);
});

test('PASTELLO-TUTTO: nell\'app Studio la gemma è sempre quella pastello', () => {
  const resti = execSync('grep -rl "icon-poliedra-gem.png" src || true', { encoding: 'utf8' }).trim();
  assert.equal(resti, '');
});

test('PASTELLO-TUTTO: la palette di Personal (shared/agenda/palette.js) non cambia', async () => {
  const shared = await leggi('shared/agenda/palette.js');
  assert.match(shared, /pri: '#185FA5'/);
});
