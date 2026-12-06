// BIMBE-PASSWORD (PO 2026-12-06): account e password della scuola nelle schede Bimbe, tasto «Apri Classroom».
// Solo dati di esempio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACCOUNT_BIMBE, ambito, campiCosa, filtra, indirizzoClassroom, nuovaCosa, testoCosa, TIPI_CAMPO } from '../personal/src/lib/mieCose.js';

const bimba = () => {
  const s = { id: 'b1', ...nuovaCosa('bimbe', 'bimba', 'Bimba di prova', 0) };
  const metti = (etichetta, valore) => { s.campi.find((c) => c.etichetta === etichetta).valore = valore; };
  metti('Account Google della scuola (Classroom)', 'Prova.Bimba@Scuola.Esempio.IT');
  metti('Password Google della scuola', 'segreta  con spazi ');
  return s;
};

test('bimbe: gruppo «Account e password» con Classroom e registro elettronico', () => {
  assert.ok(TIPI_CAMPO.some(([t]) => t === 'password'));
  assert.ok(ambito('bimbe').gruppi.some(([g, n]) => g === 'account' && n === 'Account e password'));
  assert.deepEqual(ACCOUNT_BIMBE.map((c) => c.tipo), ['testo', 'password', 'testo', 'password']);
  const s = bimba();
  assert.equal(s.campi.filter((c) => c.gruppo === 'account').length, 4);
});

test('Classroom si apre con l\'account della scuola della bimba', () => {
  assert.equal(indirizzoClassroom(bimba()), 'https://classroom.google.com/?authuser=prova.bimba%40scuola.esempio.it');
  assert.equal(indirizzoClassroom({ campi: [] }), 'https://classroom.google.com/');
  assert.equal(indirizzoClassroom({ campi: [{ etichetta: 'Account Google della scuola (Classroom)', valore: 'non email' }] }), 'https://classroom.google.com/');
});

test('le password restano com\'erano e non escono con «Copia tutto» né nella ricerca', () => {
  const s = bimba();
  const salvata = campiCosa({ campi: s.campi }, 'bimbe').campi.find((c) => c.tipo === 'password' && c.valore);
  assert.equal(salvata.valore, 'segreta  con spazi ');
  assert.doesNotMatch(testoCosa(s), /segreta/);
  assert.match(testoCosa(s), /prova\.bimba@scuola/i);
  assert.equal(filtra([s], 'segreta').length, 0);
});

test('app: password nascoste finché non si tocca «Mostra», tasto Apri Classroom', () => {
  const v = readFileSync('personal/src/cose/AppCose.jsx', 'utf8');
  assert.match(v, /type=\{c\.tipo === 'data' \? 'date' : segreta \? 'password' : 'text'\}/);
  assert.match(v, /\{vedi \? 'Nascondi' : 'Mostra'\}/);
  assert.match(v, /window\.open\(indirizzoClassroom\(s\), '_blank', 'noopener'\)/);
  assert.match(v, /\+ Aggiungi Classroom e registro elettronico/);
});
