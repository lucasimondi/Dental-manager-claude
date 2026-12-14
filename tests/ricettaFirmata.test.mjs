import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { connectorTools } from '../supabase/functions/agente-assistente/connector.js';
import { prepareRicettaFirmata, executeRicettaFirmata, RICETTA_FIRMATA_TOOL } from '../supabase/functions/agente-assistente/ricettaFirmata.js';

const FIRMA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
function fake({ owner = true, firma = FIRMA, insert = { data: { id: 55 }, error: null }, preferiti = null } = {}) {
  const log = [];
  const state = { firma };
  const from = (table) => {
    const q = { table, ops: [] };
    const chain = new Proxy({}, { get(_t, p) {
      if (p === 'then') {
        log.push(q);
        let r = { data: null, error: null };
        if (table === 'patients') r = { data: { id: 7, nome: 'Paziente', cognome: 'Prova', data_nascita: '1980-05-02' }, error: null };
        if (table === 'studio_info') r = { data: { nome: 'Studio Test', spec: 'Odontoiatria', firma_b64: state.firma, farmaci_preferiti: preferiti }, error: null };
        if (table === 'studios') r = { data: { vertical: 'dentistico' }, error: null };
        if (table === 'poliedron_action_claims') r = { error: null };
        if (table === 'documenti_medici') r = insert;
        return (ok, ko) => Promise.resolve(r).then(ok, ko);
      }
      return (...a) => { q.ops.push([p, ...a]); return chain; };
    } });
    return chain;
  };
  return { log, state, from, rpc: async (name, args) => { log.push({ rpc: name, args }); return { data: name === 'has_studio_capability_v1' ? (args.p_capability === 'studio.owner' ? owner : true) : null, error: null }; } };
}
const input = { paziente_id: 7, farmaci: [{ farmaco: 'Amoxicillina 1 g', posologia: '1 compressa ogni 12 ore', durata: 'per 6 giorni' }], data: '2026-12-14' };

test('the signed prescription is offered only when the owner is allowed', () => {
  const tools = [RICETTA_FIRMATA_TOOL];
  assert.ok(!connectorTools(new Set(), tools).some((t) => t.name === 'prepara_ricetta_firmata'));
  const tool = connectorTools(new Set(['crea_ricetta_firmata']), tools).find((t) => t.name === 'prepara_ricetta_firmata');
  assert.ok(tool && tool.annotations.readOnlyHint === false);
  assert.match(tool.description, /Conferma solo in chat/);
});

test('summary lists patient, every drug and the signature; nothing written', async () => {
  const c = fake();
  const out = await prepareRicettaFirmata(c, input, 's1');
  assert.match(out.summary, /Ricetta medica FIRMATA\nPaziente: Paziente Prova \(nato\/a il 2 maggio 1980\)\nData: 14 dicembre 2026\n1\. Amoxicillina 1 g — dosaggio 1 g — 1 compressa ogni 12 ore — per 6 giorni \[dosaggio dai Farmaci frequenti di Poliedra\]/);
  assert.match(out.summary, /Firma: quella caricata in Impostazioni/);
  assert.equal(out.firma.length, 64);
  assert.ok(!JSON.stringify(out).includes('iVBOR'), 'the signature image never enters the proposal');
  assert.ok(!c.log.some((q) => q.table === 'documenti_medici'));
});

test('refusals: not the owner, no signature, missing posology, future date', async () => {
  await assert.rejects(() => prepareRicettaFirmata(fake({ owner: false }), input, 's1'), /solo il titolare/);
  await assert.rejects(() => prepareRicettaFirmata(fake({ firma: null }), input, 's1'), /Nessuna firma caricata/);
  await assert.rejects(() => prepareRicettaFirmata(fake(), { ...input, farmaci: [{ farmaco: 'Farmaco sconosciuto' }] }, 's1'), /non presente tra i Farmaci frequenti di Poliedra/);
  await assert.rejects(() => prepareRicettaFirmata(fake(), { ...input, data: '2999-01-01' }, 's1'), /Data della ricetta/);
});

test('confirm: real signed PDF saved in the patient documents', async () => {
  const c = fake();
  const ricetta = await prepareRicettaFirmata(c, input, 's1');
  const out = await executeRicettaFirmata(c, { id: 'r1', studioId: 's1', userId: 'u1', name: 'crea_ricetta_firmata', ricetta }, { jsPDF });
  assert.equal(out.recordId, 55);
  const ins = c.log.find((q) => q.table === 'documenti_medici').ops.find(([o]) => o === 'insert')[1][0];
  assert.equal(ins.tipo, 'ricetta'); assert.equal(ins.paziente_id, 7); assert.equal(ins.data, '2026-12-14');
  assert.match(ins.pdf_base64, /^data:application\/pdf/);
  const pdf = Buffer.from(ins.pdf_base64.split(',')[1], 'base64').toString('latin1');
  assert.match(pdf, /\/Subtype \/Image/, 'the signature image is in the PDF');
  assert.ok(c.log.findIndex((q) => q.table === 'poliedron_action_claims') < c.log.findIndex((q) => q.table === 'documenti_medici'));
});

test('confirm stops before writing if the signature changed after the summary', async () => {
  const c = fake();
  const ricetta = await prepareRicettaFirmata(c, input, 's1');
  c.state.firma = FIRMA.replace('kJggg', 'kJggA');
  await assert.rejects(() => executeRicettaFirmata(c, { id: 'r1', studioId: 's1', ricetta }, { jsPDF }), /firma è cambiata/);
  assert.ok(!c.log.some((q) => q.table === 'poliedron_action_claims' || q.table === 'documenti_medici'));
});

test('failed save is reported as uncertain', async () => {
  const c = fake({ insert: { data: null, error: { message: 'x' } } });
  const ricetta = await prepareRicettaFirmata(c, input, 's1');
  const out = await executeRicettaFirmata(c, { id: 'r1', studioId: 's1', ricetta }, { jsPDF });
  assert.equal(out.uncertain, true);
});

test('posology taken from Poliedra when not dictated, and the summary says so', async () => {
  const out = await prepareRicettaFirmata(fake(), { ...input, farmaci: [{ farmaco: 'augmentin' }, { farmaco: 'Ibuprofene 600 mg', posologia: '1 compressa la sera' }] }, 's1');
  assert.equal(out.farmaci[0].farmaco, 'Amoxicillina + acido clavulanico (Augmentin)');
  assert.equal(out.farmaci[0].posologia, "1 compressa ogni 8 ore, all'inizio dei pasti");
  assert.equal(out.farmaci[0].durata, 'Per 5 giorni');
  assert.match(out.summary, /1\. Amoxicillina \+ acido clavulanico \(Augmentin\) — dosaggio 875 mg \+ 125 mg — 1 compressa ogni 8 ore.*Per 5 giorni.*\[dosaggio, posologia, durata.* dai Farmaci frequenti di Poliedra\]/);
  assert.equal(out.farmaci[1].posologia, '1 compressa la sera', 'dictated posology always wins');
  assert.match(out.summary, /2\. Ibuprofene 600 mg — dosaggio 600 mg — 1 compressa la sera — Per 3 giorni \[dosaggio, durata dai Farmaci frequenti di Poliedra\]/);
  assert.ok(!out.farmaci.some((f) => 'daStudio' in f), 'markers never reach the PDF');
});

test('ambiguous drug name without posology: asks which one, never picks', async () => {
  await assert.rejects(() => prepareRicettaFirmata(fake(), { ...input, farmaci: [{ farmaco: 'amoxicillina' }] }, 's1'), /corrisponde a più farmaci dello studio: Amoxicillina 1 g; Amoxicillina \+ acido clavulanico/);
});

test("the studio's own saved list wins over the initial one", async () => {
  const out = await prepareRicettaFirmata(fake({ preferiti: [{ id: 'x', farmaco: 'Augmentin 1 g', posologia: '1 cp ogni 12 ore', durata: '7 giorni' }] }), { ...input, farmaci: [{ farmaco: 'Augmentin' }] }, 's1');
  assert.equal(out.farmaci[0].posologia, '1 cp ogni 12 ore');
  assert.equal(out.farmaci[0].durata, '7 giorni');
});
