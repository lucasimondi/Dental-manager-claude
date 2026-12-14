// LISTINI-CONVENZIONI — Poliedron (agente-assistente) reads the patient's convention prices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { listinoPaziente } from '../supabase/functions/agente-assistente/listino-paziente.js';

function client(db, fail = {}) {
  return { from(table) {
    const filters = []; let one = false;
    const q = { select() { return q; }, eq(k, v) { filters.push((r) => r[k] === v); return q; }, maybeSingle() { one = true; return q; },
      then(res, rej) { return Promise.resolve().then(() => {
        if (fail[table]) return { data: null, error: new Error('down') };
        const rows = (db[table] || []).filter((r) => filters.every((f) => f(r)));
        return { data: one ? rows[0] || null : rows, error: null };
      }).then(res, rej); } };
    return q;
  } };
}
const db = {
  pricelist: [{ id: 1, nome: 'Otturazione semplice', prezzo: 90, studio_id: 's1' }, { id: 2, nome: 'Ablazione tartaro', prezzo: 50, studio_id: 's1' }, { id: 3, nome: 'Altro studio', prezzo: 9, studio_id: 's2' }],
  patients: [{ id: 10, studio_id: 's1', listino_id: 7 }, { id: 11, studio_id: 's1', listino_id: null }, { id: 12, studio_id: 's1', listino_id: 8 }],
  listini: [{ id: 7, studio_id: 's1', nome: 'Argonauti', prezzi: { 1: 65 }, voci_extra: [{ nome: 'Scheletrato', prezzo: 700 }] }, { id: 8, studio_id: 's2', nome: 'Altrui', prezzi: {} }],
};

test('without patient or without list: base list of the studio only', async () => {
  for (const id of [null, 11]) {
    const out = await listinoPaziente(client(db), 's1', id);
    assert.equal(out.listino, null);
    assert.deepEqual(out.righe.map((r) => [r.nome, r.prezzo]), [['Otturazione semplice', 90], ['Ablazione tartaro', 50]]);
  }
});

test('convention patient: convention price, base where missing, extra voci', async () => {
  const out = await listinoPaziente(client(db), 's1', 10);
  assert.equal(out.listino, 'Argonauti');
  assert.deepEqual(out.righe.map((r) => [r.nome, r.prezzo]), [['Otturazione semplice', 65], ['Ablazione tartaro', 50], ['Scheletrato', 700]]);
});

test('list of another studio or unreadable list: error, never base prices in its place', async () => {
  assert.ok((await listinoPaziente(client(db), 's1', 12)).error);
  assert.ok((await listinoPaziente(client(db, { listini: true }), 's1', 10)).error);
  assert.ok((await listinoPaziente(client(db, { patients: true }), 's1', 10)).error);
  assert.ok((await listinoPaziente(client(db, { pricelist: true }), 's1', 10)).error);
});
