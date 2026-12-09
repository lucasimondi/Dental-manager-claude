// SCHEDA-TELEFONO (PO 2026-12-08): nuova grafica sul telefono, nessuna funzione tolta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const jsx = readFileSync(new URL('../src/components/SchedaPaz.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/components/SchedaTelefono.css', import.meta.url), 'utf8');
test('Scheda telefono: azioni e riepilogo usano le stesse funzioni di prima', () => {
  assert.match(jsx, /className="pm-ricetta" aria-label="Nuova ricetta" onClick=\{\(\) => setDocumentFlow\('ricetta'\)\}/);
  assert.match(jsx, /pm-anamnesi--\$\{anamnesiState\}`\} onClick=\{\(\) => setAnamnesiPopup\(true\)\}/);
  assert.match(jsx, /onNuovoAppuntamento && <button type="button" aria-label="Fissa prossimo nell’agenda" onClick=\{\(\) => onNuovoAppuntamento\(paz\.id\)\}>Fissa prossimo/);
  assert.equal((jsx.match(/kpiVoci\.map/g) || []).length, 2, 'stessi 4 numeri su telefono e computer');
  assert.match(jsx, /waAbilitato\(features\) && <a href=\{waUrl\(paz\.telefono\)\}[^>]*className="pm-wa"/);
});
test('Scheda telefono: i blocchi nuovi esistono solo sul telefono', () => {
  assert.match(css, /^\.patient-mobile-azioni, \.patient-mobile-riepilogo \{ display:none; \}/m);
  assert.ok(css.indexOf('@media(max-width:719px)') < css.indexOf('.patient-mobile-azioni { display:grid'));
});
