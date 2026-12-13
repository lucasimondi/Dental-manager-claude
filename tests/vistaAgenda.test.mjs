// LA-MIA-VISTA (PO 2026-12-13): ogni account guarda l'agenda a modo suo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizzaVista, filtriIniziali, operatoriVisibili } from '../src/lib/vistaAgenda.js';

const memoria = (v) => ({ getItem: (k) => (k === 'poliedra_agenda_beauty_nascosto' ? v : null) });

test('vista di partenza: niente linea sottile, filtri su tutto lo studio, Beauty dalla scelta del dispositivo', () => {
  assert.deepEqual(normalizzaVista(null, { storage: memoria(null) }), { lineaSottile: false, beautyNascosto: false, operatoriRapidi: null, apertura: 'ultimi', ultimiFiltri: { operatore: 'tutti', poltrona: 'tutti' } });
  assert.equal(normalizzaVista({}, { storage: memoria('1') }).beautyNascosto, true);
  assert.equal(normalizzaVista({ beautyNascosto: false }, { storage: memoria('1') }).beautyNascosto, false);
});

test('valori strani ripuliti', () => {
  const v = normalizzaVista({ lineaSottile: 'si', apertura: 'boh', operatoriRapidi: [7, '7', '', 3], ultimiFiltri: { operatore: 7, poltrona: '' } }, { storage: null });
  assert.equal(v.lineaSottile, false);
  assert.equal(v.apertura, 'ultimi');
  assert.deepEqual(v.operatoriRapidi, ['7', '3']);
  assert.deepEqual(v.ultimiFiltri, { operatore: '7', poltrona: 'tutti' });
});

test('apertura: ultimi filtri oppure sempre tutto lo studio', () => {
  assert.deepEqual(filtriIniziali({ apertura: 'ultimi', ultimiFiltri: { operatore: '7', poltrona: '3' } }), { operatore: '7', poltrona: '3' });
  assert.deepEqual(filtriIniziali({ apertura: 'tutti', ultimiFiltri: { operatore: '7', poltrona: '3' } }), { operatore: 'tutti', poltrona: 'tutti' });
});

test('viste rapide: solo gli operatori scelti, più quello filtrato ora', () => {
  const ops = [{ id: 1 }, { id: 7 }, { id: 9 }];
  assert.equal(operatoriVisibili(ops, { operatoriRapidi: null }).length, 3);
  assert.deepEqual(operatoriVisibili(ops, { operatoriRapidi: ['7'] }).map((o) => o.id), [7]);
  assert.deepEqual(operatoriVisibili(ops, { operatoriRapidi: ['7'] }, '9').map((o) => o.id), [7, 9]);
});

test('agenda: linee solo per chi le sceglie; Beauty toglie gli appuntamenti beauty nella vista generale', () => {
  const a = readFileSync(new URL('../src/components/Agenda.jsx', import.meta.url), 'utf8');
  assert.match(a, /const lineeOn = vista\.lineaSottile && lineeAttive\(/);
  assert.match(a, /&& !\(beautyFuori && eLinea\(a, regoleLinea\)\)\);/);
  assert.match(a, /regoleLinea\.length > 0 && \(\s*<button type="button" className="agenda-tasto-beauty"/);
  const m = readFileSync(new URL('../supabase/migrations/20261213210000_agenda_vista_utente.sql', import.meta.url), 'utf8');
  assert.match(m, /using \(user_id = \(select auth\.uid\(\)\)\)\n\s+with check \(user_id = \(select auth\.uid\(\)\)\);/);
  assert.doesNotMatch(m, /alter table public\.(?!agenda_viste_utente)/);
});
