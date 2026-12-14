import test from 'node:test';
import assert from 'node:assert/strict';
import { pricelistPerPaziente, normalizzaListino, listinoDelPaziente, nomeListinoPaziente } from '../src/lib/listini.js';

const base = [
  { id: 1, cat: 'Chirurgia', nome: 'Estrazione semplice', prezzo: 80 },
  { id: 2, cat: 'Endodonzia', nome: 'Devitalizzazione premolare', prezzo: 190 },
  { id: 3, cat: 'Igiene', nome: 'Ablazione tartaro', prezzo: 50 },
];
const listini = [{ id: 7, nome: 'Argonauti', prezzi: { 1: 50, 2: 120 }, vociExtra: [{ nome: 'Modifica scheletrato', cat: 'Protesi Mobile', prezzo: 350 }, { nome: 'estrazione semplice', prezzo: 1 }, { nome: '', prezzo: 3 }] }];

test('paziente senza listino: listino base invariato (stesso oggetto)', () => {
  assert.equal(pricelistPerPaziente(base, { id: 1 }, listini), base);
  assert.equal(pricelistPerPaziente(base, null, listini), base);
  assert.equal(pricelistPerPaziente(base, { listinoId: 99 }, listini), base);
});

test('paziente Argonauti: prezzi convenzione, base dove manca, voci extra valide', () => {
  const out = pricelistPerPaziente(base, { listinoId: '7' }, listini);
  assert.deepEqual(out.map((p) => [p.nome, p.prezzo]), [
    ['Estrazione semplice', 50], ['Devitalizzazione premolare', 120], ['Ablazione tartaro', 50], ['Modifica scheletrato', 350],
  ]);
  assert.equal(out[0].prezzoBase, 80);
  assert.equal(out[0].listinoNome, 'Argonauti');
  assert.equal(out[2].listinoNome, undefined);
  assert.equal(out[3].soloListino, true);
  assert.equal(base[0].prezzo, 80, 'il listino base non viene modificato');
});

test('applicare due volte non duplica le voci né cambia i prezzi', () => {
  const una = pricelistPerPaziente(base, { listinoId: 7 }, listini);
  const due = pricelistPerPaziente(una, { listinoId: 7 }, listini);
  assert.deepEqual(due.map((p) => [p.nome, p.prezzo]), una.map((p) => [p.nome, p.prezzo]));
});

test('normalizzaListino scarta prezzi non validi e voci vuote', () => {
  const n = normalizzaListino({ nome: '  Argonauti  ', prezzi: { 1: '50', 2: '', 3: '-4', x: 9, 4: 'abc', 5: 0 }, vociExtra: [{ nome: ' Scheletrato ', prezzo: '700' }, { nome: 'Vuota', prezzo: '' }] });
  assert.deepEqual(n, { nome: 'Argonauti', prezzi: { 1: 50, 5: 0 }, vociExtra: [{ nome: 'Scheletrato', cat: 'Altro', prezzo: 700 }], note: null });
});

test('nome del listino del paziente', () => {
  assert.equal(listinoDelPaziente({ listinoId: 7 }, listini).nome, 'Argonauti');
  assert.equal(nomeListinoPaziente({ listinoId: 7 }, listini), 'Argonauti');
  assert.equal(nomeListinoPaziente({}, listini), '');
});
