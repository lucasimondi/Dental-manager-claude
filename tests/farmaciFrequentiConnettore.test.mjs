import test from 'node:test';
import assert from 'node:assert/strict';
import { connectorTools } from '../supabase/functions/agente-assistente/connector.js';
import { prepareFarmacoFrequente, executeFarmacoFrequente, leggiFarmaciFrequenti } from '../supabase/functions/agente-assistente/farmaciFrequenti.js';

function fake({ owner = true, preferiti = null, update = null } = {}) {
  const log = [];
  const state = { preferiti };
  const from = (table) => {
    const q = { table, ops: [] };
    const chain = new Proxy({}, { get(_t, p) {
      if (p === 'then') {
        log.push(q);
        let r = { data: null, error: null };
        const isUpdate = q.ops.some(([op]) => op === 'update');
        if (table === 'studio_info' && isUpdate) {
          r = update || { data: [{ studio_id: 's1' }], error: null };
          if (!r.error) state.preferiti = q.ops.find(([op]) => op === 'update')[1].farmaci_preferiti;
        } else if (table === 'studio_info') r = { data: { farmaci_preferiti: state.preferiti }, error: null };
        if (table === 'studios') r = { data: { vertical: 'dentistico' }, error: null };
        if (table === 'poliedron_action_claims') r = { error: null };
        return (ok, ko) => Promise.resolve(r).then(ok, ko);
      }
      return (...a) => { q.ops.push([p, ...a]); return chain; };
    } });
    return chain;
  };
  return { log, state, from, rpc: async (_n, args) => ({ data: args.p_capability === 'studio.owner' ? owner : true, error: null }) };
}
const diflucan = { farmaco: 'Diflucan (fluconazolo) 150 mg', dosaggio: '150 mg', posologia: '1 capsula ogni 72 ore per 3 dosi, poi 1 a settimana', durata: '6 mesi', note: 'Candidosi ricorrente' };

test('tools offered only when allowed; write is a draft with chat confirmation', () => {
  const none = connectorTools(new Set(), []);
  assert.ok(!none.some((t) => ['farmaci_frequenti', 'prepara_farmaco_frequente'].includes(t.name)));
  const all = connectorTools(new Set(['farmaci_frequenti', 'salva_farmaco_frequente']), []);
  assert.equal(all.find((t) => t.name === 'farmaci_frequenti').annotations.readOnlyHint, true);
  const w = all.find((t) => t.name === 'prepara_farmaco_frequente');
  assert.ok(w && w.annotations.readOnlyHint === false);
  assert.match(w.description, /Conferma solo in chat/);
});

test('read: initial list when the studio never saved one', async () => {
  const out = await leggiFarmaciFrequenti(fake(), 's1');
  assert.equal(out.origine, 'lista iniziale di Poliedra');
  assert.ok(out.farmaci.some((f) => f.farmaco === 'Amoxicillina 1 g'));
});

test('add: summary, nothing written until confirm, then saved with the initial list', async () => {
  const c = fake();
  const p = await prepareFarmacoFrequente(c, diflucan, 's1');
  assert.match(p.summary, /^Farmaci frequenti — NUOVO\nDiflucan \(fluconazolo\) 150 mg — dosaggio 150 mg — 1 capsula ogni 72 ore per 3 dosi, poi 1 a settimana — 6 mesi — note: Candidosi ricorrente/);
  assert.match(p.summary, /lista iniziale di Poliedra/);
  assert.ok(!c.log.some((q) => q.ops.some(([op]) => op === 'update')));
  assert.deepEqual(p, await prepareFarmacoFrequente(c, diflucan, 's1'), 'deterministic for the review check');
  const out = await executeFarmacoFrequente(c, { id: 'r1', studioId: 's1', userId: 'u1', farmaci: p });
  assert.match(out.text, /^Fatto\. Aggiunto/);
  assert.equal(c.state.preferiti.length, 13);
  assert.equal(c.state.preferiti.at(-1).posologia, diflucan.posologia);
  const ricetta = await import('../supabase/functions/agente-assistente/ricettaFirmata.js');
  const [riga] = ricetta.completaPosologie([{ farmaco: 'Diflucan' }], c.state.preferiti);
  assert.equal(riga.posologia, diflucan.posologia, 'the signed prescription now finds it');
});

test('modify keeps fields not said; rename via sostituisci', async () => {
  const c = fake({ preferiti: [{ id: 'a', ...diflucan }] });
  const p = await prepareFarmacoFrequente(c, { farmaco: diflucan.farmaco, durata: '3 mesi' }, 's1');
  assert.match(p.summary, /MODIFICA\nPrima: .*6 mesi.*\nDopo: .*3 mesi/);
  assert.equal(p.lista[0].posologia, diflucan.posologia);
  const r = await prepareFarmacoFrequente(c, { farmaco: 'Fluconazolo 150 mg', sostituisci: diflucan.farmaco }, 's1');
  assert.equal(r.lista.length, 1);
  assert.equal(r.lista[0].farmaco, 'Fluconazolo 150 mg');
});

test('refusals: not owner, new without posology, unchanged, list changed after summary', async () => {
  await assert.rejects(() => prepareFarmacoFrequente(fake({ owner: false }), diflucan, 's1'), /solo il titolare/);
  await assert.rejects(() => prepareFarmacoFrequente(fake(), { farmaco: 'Nuovo farmaco' }, 's1'), /dimmi la posologia/);
  await assert.rejects(() => prepareFarmacoFrequente(fake({ preferiti: [{ id: 'a', ...diflucan }] }), diflucan, 's1'), /nessuna modifica/);
  await assert.rejects(() => prepareFarmacoFrequente(fake(), { farmaco: 'X', posologia: 'y', sostituisci: 'Inesistente' }, 's1'), /non è tra i Farmaci frequenti/);
  const c = fake({ preferiti: [] });
  const p = await prepareFarmacoFrequente(c, diflucan, 's1');
  c.state.preferiti = [{ id: 'z', farmaco: 'Altro', posologia: 'p' }];
  await assert.rejects(() => executeFarmacoFrequente(c, { id: 'r1', studioId: 's1', userId: 'u1', farmaci: p }), /cambiati dopo il riepilogo/);
  assert.ok(!c.log.some((q) => q.table === 'poliedron_action_claims'));
});

test('update not confirmed is uncertain, never reported as saved', async () => {
  const c = fake({ preferiti: [], update: { data: [], error: null } });
  const p = await prepareFarmacoFrequente(c, diflucan, 's1');
  const out = await executeFarmacoFrequente(c, { id: 'r1', studioId: 's1', userId: 'u1', farmaci: p });
  assert.equal(out.uncertain, true);
});
