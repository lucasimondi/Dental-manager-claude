// PREVENTIVO-TRE-TOCCHI (PO 2026-12-21) — synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accettaPiano, passoPiano, preventivoIdentico, validitaPreventivo } from '../src/lib/domain/flussoPiano.js';
import { elencoPreventiviEmessi } from '../src/lib/preventivi.js';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const v = (prestazione, dente, prezzo, eseguita = false) => ({ prestazione, dente, prezzo, eseguita });
const piano = { id: 1, pazienteId: 7, titolo: 'Impianto', stato: 'attivo', sconto: 10, scontoTipo: 'pct', voci: [v('Impianto', '36', 1100), v('Corona', '36', 750)] };
const doc = (id, plan_snapshot, extra = {}) => ({ id, piano_id: 1, data: '2026-12-01', created_at: `2026-12-0${id}T10:00:00Z`, plan_snapshot, ...extra });

test('every plan has one next step, from what is already saved', () => {
  const passo = (p, q) => passoPiano(p, q).id;
  assert.equal(passo({ ...piano, voci: [] }, []), 'vuoto');
  assert.equal(passo(piano, []), 'da_inviare');
  assert.equal(passo(piano, [doc(1, piano)]), 'in_attesa');
  const cambiato = { ...piano, voci: [...piano.voci.slice(0, 1), v('Corona', '36', 800)] };
  assert.equal(passo(cambiato, [doc(1, piano)]), 'da_rifare');
  assert.equal(passo(cambiato, [doc(1, piano), doc(2, cambiato)]), 'in_attesa', 'the new version counts');
  assert.equal(passo(piano, [doc(1, piano, { archiviato: true })]), 'da_inviare');
  assert.equal(passo(piano, [doc(1, piano, { piano_id: 2 })]), 'da_inviare');
  const [ok] = accettaPiano([piano], '1');
  assert.equal(passo(ok, []), 'da_iniziare');
  assert.equal(passo({ ...ok, voci: [{ ...ok.voci[0], eseguita: true }, ok.voci[1]] }, []), 'in_corso');
  assert.equal(passo({ ...ok, voci: ok.voci.map((x) => ({ ...x, eseguita: true })) }, []), 'concluso');
  assert.equal(passo({ ...piano, stato: 'rifiutato' }, [doc(1, piano)]), 'rifiutato');
  for (const stato of ['standby', 'annullato', 'archiviato']) assert.equal(passo({ ...piano, stato }, [doc(1, piano)]), 'standby');
});

test('accepting changes only that plan state', () => {
  const altro = { ...piano, id: 2 };
  const dopo = accettaPiano([piano, altro], 1);
  assert.deepEqual(dopo[0], { ...piano, stato: 'accettato' }); assert.equal(dopo[1], altro);
});

test('a quote made from two plans is valid until one of its voci changes', () => {
  const secondo = { id: 2, pazienteId: 7, stato: 'attivo', voci: [v('Igiene', '', 80)] };
  const snapshot = { voci: [piano.voci[0], secondo.voci[0]], sconto: 0, scontoTipo: 'pct' };
  assert.equal(validitaPreventivo(snapshot, piano, [piano, secondo]).valido, true);
  assert.equal(passoPiano(piano, [doc(1, snapshot)], [piano, secondo]).id, 'in_attesa');
  assert.equal(validitaPreventivo(snapshot, piano, [piano, { ...secondo, voci: [v('Igiene', '', 90)] }]).valido, false);
  assert.equal(validitaPreventivo(snapshot, piano, [piano, { ...secondo, pazienteId: 8 }]).valido, false, 'never another patient');
  assert.equal(validitaPreventivo({ ...piano, voci: [piano.voci[0], piano.voci[0]] }, piano, [piano]).valido, false);
});

test('an unchanged plan sends the same document again; any difference makes a new one', () => {
  assert.equal(preventivoIdentico([doc(1, piano)], piano).id, 1);
  assert.equal(preventivoIdentico([doc(1, piano)], { ...piano, sconto: 5 }), null);
  assert.equal(preventivoIdentico([doc(1, { ...piano, voci: piano.voci.slice(0, 1), sconto: 0 })], piano), null, 'an extract is not the whole plan');
  assert.equal(preventivoIdentico([doc(1, piano)], { ...piano, titolo: 'Altro' }), null);
  assert.equal(preventivoIdentico([doc(1, piano)], { ...piano, voci: piano.voci.map((x) => ({ ...x, eseguita: true })) }), null);
});

test('issued quotes are read page by page, for this studio only', async () => {
  const righe = Array.from({ length: 5 }, (_, i) => ({ id: i })), filtri = [];
  const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u', app_metadata: { studio_id: 's' } } } } }) }, from: () => {
    const q = { select: () => q, order: () => q, eq: (...f) => { filtri.push(f); return q; }, range: async (a, b) => ({ data: righe.slice(a, b + 1), error: null }) }; return q; } };
  assert.equal((await elencoPreventiviEmessi(client, { patientId: 7, pagina: 2 })).length, 5);
  assert.deepEqual(filtri.slice(0, 3), [['studio_id', 's'], ['archiviato', false], ['paziente_id', 7]]);
});

test('wiring: one form for a new plan, one quote sheet, mascherine kept in «Modifica piano»', () => {
  const piani = read('../src/components/Piani.jsx');
  assert.doesNotMatch(piani, /Odontogramma|Salva piano/); assert.match(piani, /<PianiPaziente /);
  assert.match(read('../src/components/PianoDrillDown.jsx'), /Mascherine invisibili/);
  assert.match(read('../src/components/SchedaPaz.jsx'), /const nuovoPiano = \(\) => \(onCreateQuote \? onCreateQuote\(\{\}\) : onNuovoPiano\(paz\.id\)\);/);
  assert.match(read('../src/components/PatientPlanEntry.jsx'), /useState\(!sourcePlan\);/);
  assert.match(read('../src/components/PatientPlanEntry.jsx'), /!quote && altreVoci && scopeChoices/);
});
