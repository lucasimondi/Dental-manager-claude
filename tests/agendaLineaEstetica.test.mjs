import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { regoleLinee, eLinea, lineeAttive, separaLinee, orarioLinea, posizioneLinea, spessoreLinea, leggiBeautyNascosto, salvaBeautyNascosto } from '../shared/agenda/lineeRisorse.js';

const settings = { lineeRisorse: [{ operatoreId: 7, poltronaId: 3 }, { operatoreId: '9', poltronaId: null }, { poltronaId: 1 }, null] };

test('regole: id come stringhe, senza operatore scartate', () => {
  assert.deepEqual(regoleLinee(settings), [{ operatoreId: '7', poltronaId: '3' }, { operatoreId: '9', poltronaId: null }]);
  assert.deepEqual(regoleLinee({}), []);
  assert.deepEqual(regoleLinee(null), []);
});

test('eLinea: operatore + poltrona, poltrona null = qualsiasi', () => {
  const r = regoleLinee(settings);
  assert.equal(eLinea({ operatoreId: 7, poltronaId: 3 }, r), true);
  assert.equal(eLinea({ operatoreId: 7, poltronaId: 2 }, r), false);
  assert.equal(eLinea({ operatoreId: 7, poltronaId: null }, r), false);
  assert.equal(eLinea({ operatoreId: 9, poltronaId: 5 }, r), true);
  assert.equal(eLinea({ operatoreId: null, poltronaId: 3 }, r), false);
  assert.equal(eLinea({ operatoreId: 1, poltronaId: 3 }, r), false);
});

test('linee solo con multi-agenda e filtri su Tutti', () => {
  const regole = regoleLinee(settings);
  assert.equal(lineeAttive({ multiOperatore: true, filtroOperatore: 'tutti', filtroPoltrona: 'tutti', regole }), true);
  assert.equal(lineeAttive({ multiOperatore: true, filtroOperatore: '7', filtroPoltrona: 'tutti', regole }), false);
  assert.equal(lineeAttive({ multiOperatore: true, filtroOperatore: 'tutti', filtroPoltrona: '3', regole }), false);
  assert.equal(lineeAttive({ multiOperatore: false, filtroOperatore: 'tutti', filtroPoltrona: 'tutti', regole }), false);
  assert.equal(lineeAttive({ multiOperatore: true, filtroOperatore: 'tutti', filtroPoltrona: 'tutti', regole: [] }), false);
});

test('separaLinee toglie dalla griglia solo gli appuntamenti delle regole', () => {
  const regole = regoleLinee(settings);
  const apps = [{ id: 1, operatoreId: 7, poltronaId: 3 }, { id: 2, operatoreId: 1, poltronaId: 3 }, { id: 3, operatoreId: 7, poltronaId: 1 }];
  const on = separaLinee(apps, regole, true);
  assert.deepEqual(on.linee.map(a => a.id), [1]);
  assert.deepEqual(on.blocchi.map(a => a.id), [2, 3]);
  const off = separaLinee(apps, regole, false);
  assert.equal(off.blocchi, apps);
  assert.deepEqual(off.linee, []);
});

test('orario e posizione della linea', () => {
  assert.equal(orarioLinea({ ora: '14:00', durata: 180 }), '14:00–17:00');
  assert.equal(orarioLinea({ ora: '09:30', durata: 45 }), '09:30–10:15');
  const p = posizioneLinea({ ora: '10:00', durata: 60 }, { oraInizioMin: 8 * 60, slotMin: 30, slotH: 20 });
  assert.equal(p.top, 81);
  assert.equal(p.height, 38);
});

test('linea sottile: 2 px telefono settimana, 3 px settimana, 4 px giorno', () => {
  assert.equal(spessoreLinea({ isMobile: true, giorni: 7 }), 2);
  assert.equal(spessoreLinea({ isMobile: false, giorni: 6 }), 3);
  assert.equal(spessoreLinea({ isMobile: false, giorni: 1 }), 4);
  assert.equal(spessoreLinea({ isMobile: true, giorni: 1 }), 3);
});

test('agenda e impostazioni usano le regole', () => {
  const agenda = readFileSync(new URL('../src/components/Agenda.jsx', import.meta.url), 'utf8');
  assert.match(agenda, /separaLinee\(/);
  assert.match(agenda, /lineeAttive\(\{ multiOperatore: features\?\.multi_operatore, filtroOperatore, filtroPoltrona/);
  assert.match(agenda, /<LineaRisorsa /);
  const imp = readFileSync(new URL('../src/components/Impostazioni.jsx', import.meta.url), 'utf8');
  assert.match(imp, /lineeRisorse: nuove/);
});

test('tasto Beauty: nascosto resta finché non si riattiva', () => {
  const mem = new Map();
  const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  assert.equal(leggiBeautyNascosto(storage), false);
  salvaBeautyNascosto(true, storage);
  assert.equal(leggiBeautyNascosto(storage), true);
  salvaBeautyNascosto(false, storage);
  assert.equal(leggiBeautyNascosto(storage), false);
  assert.equal(leggiBeautyNascosto({ getItem: () => { throw new Error('bloccato'); } }), false);
  const agenda = readFileSync(new URL('../src/components/Agenda.jsx', import.meta.url), 'utf8');
  assert.match(agenda, /className="agenda-tasto-beauty" aria-pressed=\{!beautyNascosto\}/);
  assert.match(agenda, /const dayLinee = lineeNascoste \? \[\] : tutteLinee;/);
});
