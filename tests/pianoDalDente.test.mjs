// PIANO-DAL-DENTE (PO 2026-12-22) — synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { controllaVoce, documentoDaPiano, indiciDaDocumento, leggiImporto, listinoVoce, nettoVoce, pianoPerDenti, preventivoUguale, prossimoNomePiano, suggerisci, voceModificata, vociNuove } from '../src/lib/domain/pianoDalDente.js';
import { salvaPiano, suVoce } from '../src/lib/pianoPersistenza.js';
import { registraStato } from '../src/lib/statoPiano.js';
import { updateTreatmentItem } from '../src/lib/domain/treatmentPlanService.js';
import { confrontaPreventivo, stessaCura } from '../src/lib/domain/preventivoValidita.js';
import { totaliPreventivo, buildPreventivoPdf } from '../src/lib/documenti/preventivoPdf.js';
import { isActivePlan } from '../src/lib/domain/incassiActions.js';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('amounts typed by hand: comma, dot, thousands; anything else is refused', () => {
  for (const [t, n] of [['', 0], ['60', 60], ['60,5', 60.5], ['1100.50', 1100.5], ['1.100', 1100], ['1.100,50', 1100.5], ['€ 20', 20]]) assert.equal(leggiImporto(t), n, t);
  for (const t of ['abc', '-5', '1,2,3']) assert.equal(leggiImporto(t), null, t);
});

test('discount on one item: prezzo stays the final price, so every existing total is right', () => {
  assert.equal(nettoVoce(1100, 10, 'pct'), 990); assert.equal(nettoVoce(60, 10, 'eur'), 50); assert.equal(nettoVoce(99.99, 33.3, 'pct'), 66.69);
  const [v] = vociNuove({ denti: [36], nome: 'Impianto osteointegrato', prezzo: 1100, sconto: 10, tipo: 'pct' });
  assert.deepEqual(v, { prestazione: 'Impianto osteointegrato', dente: '36', prezzo: 990, prezzoListino: 1100, sconto: 10, scontoTipo: 'pct', eseguita: false, incassata: false });
  assert.deepEqual(vociNuove({ nome: 'Igiene', prezzo: 80 }), [{ prestazione: 'Igiene', dente: '', prezzo: 80, eseguita: false, incassata: false }]);
  assert.equal(totaliPreventivo({ voci: [v], sconto: 90, scontoTipo: 'eur' }).totale, 900);
  assert.deepEqual(listinoVoce(v), { prezzo: 1100, sconto: 10, tipo: 'pct' });
  assert.deepEqual(voceModificata({ ...v, eseguita: true, dataEsec: '2026-12-22' }, { nome: 'Impianto', prezzo: 1000, sconto: 0, tipo: 'pct' }), { prestazione: 'Impianto', dente: '36', prezzo: 1000, eseguita: true, dataEsec: '2026-12-22', incassata: false });
  const altrove = updateTreatmentItem({ voci: [v] }, 0, { prezzo: '900' }).voci[0];
  assert.deepEqual([altrove.prezzo, altrove.sconto, altrove.prezzoListino], [900, undefined, undefined], 'a price rewritten elsewhere drops the old discount');
  assert.equal(updateTreatmentItem({ voci: [v] }, 0, { prezzo: '990', dente: '37' }).voci[0].prezzoListino, 1100);
});

test('several teeth: one item each, or one item for the bridge; «Impianto» still splits as decided', () => {
  assert.deepEqual(vociNuove({ denti: [13, 14], nome: 'Otturazione', prezzo: 95 }).map((v) => v.dente), ['13', '14']);
  assert.deepEqual(vociNuove({ denti: [13, 14, 15], unica: true, nome: 'Ponte', prezzo: 1500 }).map((v) => [v.dente, v.prezzo]), [['13, 14, 15', 1500]]);
  const impianto = vociNuove({ denti: [36], nome: 'Impianto', prezzo: 1500, sconto: 100, tipo: 'eur' });
  assert.equal(impianto.length, 3); assert.equal(impianto.reduce((s, v) => s + v.prezzo, 0), 1400);
  assert.equal(vociNuove({ denti: [36], nome: 'Impianto', prezzo: 1500, sconto: 10, tipo: 'pct' }).reduce((s, v) => s + v.prezzo, 0), 1350);
});

test('invalid items never get saved', () => {
  assert.match(controllaVoce({ nome: ' ', prezzo: 1, sconto: 0 }), /nome/); assert.match(controllaVoce({ nome: 'X', prezzo: null, sconto: 0 }), /prezzo/);
  assert.match(controllaVoce({ nome: 'X', prezzo: 10, sconto: 101, tipo: 'pct' }), /100%/); assert.match(controllaVoce({ nome: 'X', prezzo: 10, sconto: 11, tipo: 'eur' }), /più alto/);
  assert.equal(controllaVoce({ nome: 'X', prezzo: 0, sconto: 0, tipo: 'pct' }), '');
});

test('progressive plan names, per patient', () => {
  const p = (pazienteId, titolo) => ({ pazienteId, titolo });
  assert.equal(prossimoNomePiano([], 7), 'Piano di cura 1');
  assert.equal(prossimoNomePiano([p(7, 'Piano di cura 1'), p(8, 'Piano di cura 9')], 7), 'Piano di cura 2');
  assert.equal(prossimoNomePiano([p(7, 'Estetica'), p(7, 'Piano di cura 4')], 7), 'Piano di cura 5');
  assert.equal(prossimoNomePiano([p(7, 'Estetica'), p(7, 'Protesi')], 7), 'Piano di cura 3');
});

test('quote with only some items: own discount, valid against the plan, reused only when identical', () => {
  const piano = { id: 1, pazienteId: 7, titolo: 'P', sconto: 0, scontoTipo: 'pct', voci: vociNuove({ denti: [11, 12, 13], nome: 'Corona', prezzo: 100 }) };
  const parte = documentoDaPiano(piano, [0, 2], { sconto: 20, tipo: 'eur' });
  assert.equal(parte.parziale, true); assert.equal(totaliPreventivo(parte).totale, 180);
  assert.equal(confrontaPreventivo(parte, piano).valido, true, 'the discount belongs to the document only');
  assert.equal(confrontaPreventivo(documentoDaPiano(piano, [0, 1, 2], { sconto: 20, tipo: 'eur' }), piano).valido, false);
  const q = [{ id: 'a', piano_id: 1, plan_snapshot: { ...parte, numeroPreventivo: 'X' } }];
  assert.equal(preventivoUguale(q, parte).id, 'a');
  assert.equal(preventivoUguale(q, documentoDaPiano(piano, [0, 2], { sconto: 21, tipo: 'eur' })), null);
  assert.equal(preventivoUguale(q, documentoDaPiano(piano, [0, 1], { sconto: 20, tipo: 'eur' })), null);
  assert.deepEqual(indiciDaDocumento(piano, parte), [0, 2]);
});

test('a crown on an implant is not the same cure as the implant', () => {
  assert.equal(stessaCura('Corona su impianto', 'Impianto osteointegrato'), false);
  assert.equal(stessaCura('Corona su impianto', 'Corona in zirconio'), true);
  assert.equal(stessaCura('Impianto', 'Impianto osteointegrato'), true);
  assert.equal(stessaCura('Rimozione vecchia corona', 'Corona su impianto'), false);
});

test('saving works on the plan re-read from the server and stops if that item changed meanwhile', async () => {
  const v = { prestazione: 'Corona', dente: '11', prezzo: 100 }; let riga = { id: 1, titolo: 'P', voci: [v, { prestazione: 'Aggiunta altrove', prezzo: 5 }] }, scritto;
  const db = { getById: async () => structuredClone(riga), update: async (k, id, c) => { scritto = c; riga = { ...riga, ...c }; }, insert: async (k, r) => ({ ...r, id: 9 }) };
  const applicati = [];
  await salvaPiano({ db, id: 1, trasforma: suVoce(0, v, (vv, i) => vv.map((x, j) => (j === i ? { ...x, prezzo: 90 } : x))), onApplied: (r) => applicati.push(r) });
  assert.deepEqual(Object.keys(scritto), ['voci'], 'only what changed is written'); assert.equal(riga.voci.length, 2); assert.equal(applicati.length, 1);
  await assert.rejects(() => salvaPiano({ db, id: 1, trasforma: suVoce(0, v, (x) => x) }), /cambiata nel frattempo/);
  assert.equal((await salvaPiano({ db, nuovo: { id: 123, titolo: 'N', voci: [v] } })).id, 9);
  await assert.rejects(() => salvaPiano({ db: { ...db, getById: async () => null }, id: 1, trasforma: (p) => p }), /leggere/);
});

const archivio = (righe) => ({ auth: { getSession: async () => ({ data: { session: { user: { id: 'u', app_metadata: { studio_id: 's' } } } } }) }, from: () => {
  const f = []; let cambia = null, uno = false;
  const c = { select: () => c, update: (x) => { cambia = x; return c; }, eq: (k, v) => { f.push((r) => String(r[k]) === String(v)); return c; }, not: (k) => { f.push((r) => r[k] != null); return c; }, single: () => { uno = true; return c; },
    then: (ok, no) => { const sue = righe.filter((r) => f.every((t) => t(r))); if (cambia) sue.forEach((r) => Object.assign(r, cambia)); return Promise.resolve({ data: uno ? sue[0] : sue, error: null }).then(ok, no); } };
  return c; } });

test('accepted: which quote and when; one per plan; standby keeps it, back to waiting clears it', async () => {
  const piano = { id: 1, pazienteId: 7, titolo: 'P', voci: [{ prestazione: 'Corona', dente: '11', prezzo: 100 }] };
  const riga = (id, prezzo, giorno) => ({ id, studio_id: 's', piano_id: 1, archiviato: false, accettato_il: null, created_at: `2026-12-${giorno}T10:00:00Z`, plan_snapshot: { ...piano, voci: [{ ...piano.voci[0], prezzo }] } });
  const righe = [riga('vecchio', 100, '01'), riga('nuovo', 100, '02'), riga('superato', 80, '03')], db = archivio(righe), scritti = () => righe.filter((r) => r.accettato_il).map((r) => r.id);
  await registraStato(db, piano, 'accettato'); assert.deepEqual(scritti(), ['nuovo'], 'the latest still valid');
  const data = righe[1].accettato_il; await registraStato(db, piano, 'accettato'); assert.equal(righe[1].accettato_il, data, 'the first date stays');
  await registraStato(db, piano, 'accettato', { preventivoId: 'vecchio' }); assert.deepEqual(scritti(), ['vecchio']);
  await registraStato(db, piano, 'standby'); assert.deepEqual(scritti(), ['vecchio']);
  await registraStato(db, piano, 'attivo'); assert.deepEqual(scritti(), []);
});

test('PDF shows full price and discount of an item, and the patient signature line', () => {
  const voci = vociNuove({ denti: [36], nome: 'Corona', prezzo: 1000, sconto: 10, tipo: 'pct' });
  const testo = Buffer.from(buildPreventivoPdf({ si: {}, paziente: { nome: 'A' }, piano: { id: 1, titolo: 'Piano di cura 1', voci } }).dataUrl.split(',')[1], 'base64').toString('latin1');
  assert.match(testo, /1\.000,00/); assert.match(testo, /900,00/); assert.match(testo, /-10%/); assert.match(testo, /Per accettazione/);
});

test('standby and refused are two states, both out of the active plans; migration is additive', () => {
  assert.equal(isActivePlan({ stato: 'standby' }), false);
  const sql = read('../supabase/migrations/20261222110000_preventivi_accettato_il.sql').replace(/^--.*$/gm, '');
  assert.match(sql, /ADD COLUMN accettato_il timestamptz;/); assert.match(sql, /GRANT UPDATE \(accettato_il\)/); assert.doesNotMatch(sql, /DROP|POLICY|NOT NULL|anon/);
  assert.match(read('../src/App.jsx'), /onSalvaPiano=\{salvaPianoCura\}/);
});

test('a tooth tapped in the record opens the right plan at once', () => {
  const p = (id, stato, dente, eseguita = false) => ({ id, pazienteId: 7, stato, voci: [{ prestazione: 'X', dente, prezzo: 1, eseguita }] }), id = (plans, d) => pianoPerDenti(plans, 7, d).piano?.id ?? null;
  assert.equal(id([], [36]), null); assert.equal(pianoPerDenti([], 7, [36]).scegli, false, 'no plan: a new one');
  assert.equal(id([p(1, 'accettato', '36'), p(2, 'attivo', '11')], [36]), 1, 'the plan with a cure still to do on that tooth');
  assert.equal(id([p(1, 'accettato', '36', true), p(2, 'attivo', '11')], [36]), 2);
  assert.equal(id([p(1, 'accettato', '11')], [36]), 1); assert.equal(id([p(1, 'standby', '36')], [36]), null);
  assert.equal(pianoPerDenti([p(1, 'accettato', '11'), p(2, 'accettato', '12')], 7, [36]).scegli, true, 'never silently on one of several accepted plans');
});

test('suggestions only while typing, and only what matches the letters', () => {
  const l = ['Otturazione', 'Corona in zirconio', 'Corona su impianto', 'Impianto osteointegrato', 'Ricostruzione', 'Igiene orale'].map((nome, id) => ({ id, nome, prezzo: 1 })), n = (t, u) => suggerisci(l, t, u).map((x) => x.nome);
  assert.deepEqual(n(''), []); assert.deepEqual(n('  '), []);
  assert.deepEqual(n('o'), ['Otturazione', 'Impianto osteointegrato', 'Igiene orale'], 'words that start with the letters, the name first');
  assert.deepEqual(n('cor imp'), ['Corona su impianto']); assert.deepEqual(n('IMP'), ['Impianto osteointegrato', 'Corona su impianto']);
  assert.deepEqual(n('cor', new Map([['Corona su impianto', 9]])), ['Corona su impianto', 'Corona in zirconio'], 'the most used first');
  assert.deepEqual(n('struz'), ['Ricostruzione'], 'inside a word only when nothing starts with it'); assert.deepEqual(n('xyz'), []);
});
