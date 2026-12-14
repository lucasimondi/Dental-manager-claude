import test from 'node:test';
import assert from 'node:assert/strict';
import { connectorTools, runConnector } from '../supabase/functions/agente-assistente/connector.js';
import { PAZIENTI_TOOLS, executePazienti } from '../supabase/functions/agente-assistente/pazienti.js';

// Chainable fake of the Supabase client: every query is recorded and answered by `answer`.
function fakeClient(answer) {
  const log = [];
  const builder = (table) => {
    const q = { table, ops: [] };
    const chain = new Proxy({}, {
      get(_t, prop) {
        if (prop === 'then') { log.push(q); const r = answer(q); return (ok, ko) => Promise.resolve(r).then(ok, ko); }
        return (...args) => { q.ops.push([prop, ...args]); return chain; };
      },
    });
    return chain;
  };
  return { log, from: builder, rpc: async (name, args) => { log.push({ rpc: name, args }); return answer({ rpc: name, args }); } };
}
const has = (q, op, ...args) => q.ops?.some(([o, ...a]) => o === op && JSON.stringify(a.slice(0, args.length)) === JSON.stringify(args));
const STUDIO = 's1';
const LISTINI = [{ id: 1, nome: 'Argonauti' }];
const UUID = '3515bf34-63c4-42ba-97c0-99cf7435d2bd';
const baseTools = [{ name: 'cerca_pazienti', description: 'cerca', input_schema: { type: 'object', properties: {} } }, ...PAZIENTI_TOOLS];
const allowed = new Set(baseTools.map((t) => t.name));

function db(extra = () => undefined) {
  return fakeClient((q) => {
    const custom = extra(q); if (custom) return custom;
    if (q.rpc === 'has_studio_capability_v1') return { data: true, error: null };
    if (q.table === 'poliedra_connector_clients') return { data: { client_id: UUID, enabled: true, resource_uri: 'https://www.poliedrasoft.it/api/mcp' }, error: null };
    if (q.table === 'listini') return has(q, 'maybeSingle') ? { data: LISTINI[0], error: null } : { data: LISTINI, error: null };
    if (q.table === 'patients' && has(q, 'ilike')) return { data: [], error: null };
    if (q.table === 'patients') return { data: { id: 7, nome: 'Mario', cognome: 'Rossi', listino_id: null, telefono: null }, error: null };
    if (q.table === 'poliedra_connector_requests') return has(q, 'gte') ? { data: [], error: null } : { error: null };
    return { data: null, error: null };
  });
}
const claims = { client_id: UUID, aud: ['authenticated', 'https://www.poliedrasoft.it/api/mcp'], app_metadata: { studio_id: STUDIO } };
const call = (client, name, args) => runConnector({ request: { operation: 'call', name, arguments: args }, client, claims, studioId: STUDIO, userId: 'u1', allowedNames: allowed, tools: baseTools, secret: 'x'.repeat(40), read: async () => ({ ok: true }), verifyGrant: async () => true });

test('the connector exposes the patient tools of the app, with the listino', () => {
  const names = connectorTools(allowed, baseTools).map((t) => t.name);
  for (const n of ['scheda_paziente', 'prepara_paziente', 'prepara_modifica_paziente', 'prepara_nota_paziente', 'prepara_richiamo', 'prepara_promemoria', 'prepara_impegno']) assert.ok(names.includes(n), n);
  const crea = connectorTools(allowed, baseTools).find((t) => t.name === 'prepara_paziente');
  assert.ok(crea.inputSchema.properties.listino);
  assert.equal(crea.annotations.readOnlyHint, false);
  assert.doesNotMatch(crea.description, /Eseguito subito/);
});

test('new patient with listino Argonauti: registered at once, summary of what was done', async () => {
  const client = db((q) => {
    if (q.rpc === 'poliedron_execute_pazienti_v1') return { data: 99, error: null };
    if (q.table === 'patients' && has(q, 'update')) return { data: [{ id: 99, listino_id: 1 }], error: null };
  });
  const out = await call(client, 'prepara_paziente', { nome: 'Paziente', cognome: 'Prova', listino: 'argonauti' });
  assert.equal(out.status, 'done');
  assert.match(out.summary, /Nuovo paziente\nPaziente Prova\nListino: Argonauti/);
  assert.match(out.message, /Registrato in Poliedra.*riepilogo integrale/);
  const rpc = client.log.find((q) => q.rpc === 'poliedron_execute_pazienti_v1');
  assert.deepEqual(rpc.args.p_dati, { nome: 'Paziente', cognome: 'Prova' });
  assert.ok(client.log.some((q) => q.table === 'patients' && has(q, 'update', { listino_id: 1 })));
  const req = client.log.find((q) => q.table === 'poliedra_connector_requests' && has(q, 'update'));
  assert.ok(has(req, 'update', { status: 'done', result: { text: req.ops[0][1].result.text, changed: ['patients'], uncertain: false } }));
});

test('write tools say they register at once; only the signed prescription keeps Conferma', async () => {
  const tools = connectorTools(new Set([...allowed, 'crea_ricetta_firmata']), baseTools);
  assert.match(tools.find((t) => t.name === 'prepara_paziente').description, /^REGISTRA SUBITO/);
  assert.match(tools.find((t) => t.name === 'prepara_ricetta_firmata').description, /non registra ancora.*Conferma o Annulla/);
  assert.match(tools.find((t) => t.name === 'conferma_richiesta').description, /^Solo per la ricetta firmata/);
});

test('unknown listino is refused with the real list, never invented', async () => {
  await assert.rejects(() => call(db(), 'prepara_paziente', { nome: 'A', cognome: 'B', listino: 'Unipol' }), /Listino "Unipol" non trovato.*Argonauti/);
});

test('creating a patient does not need an existing patient id', async () => {
  await assert.rejects(() => call(db(), 'prepara_paziente', { nome: 'A', cognome: 'B', paziente_id: 7 }), /non richiede un paziente/);
});

test('changing only the listino of an existing patient', async () => {
  const out = await call(db(), 'prepara_modifica_paziente', { paziente_id: 7, listino: 'Argonauti' });
  assert.match(out.summary, /Listino: Base → Argonauti/);
});

test('execute: the patient is created, then the listino is set and read back', async () => {
  const client = db((q) => {
    if (q.rpc === 'poliedron_execute_pazienti_v1') return { data: 99, error: null };
    if (q.table === 'patients' && has(q, 'update')) return { data: [{ id: 99, listino_id: 1 }], error: null };
  });
  const out = await executePazienti(client, { id: 'p1', studioId: STUDIO, name: 'crea_paziente', pazienti: { dati: { nome: 'Paziente', cognome: 'Prova', listino_id: 1, listino: 'Argonauti' }, before: null, done: 'Paziente creato' } });
  const rpc = client.log.find((q) => q.rpc === 'poliedron_execute_pazienti_v1');
  assert.deepEqual(rpc.args.p_dati, { nome: 'Paziente', cognome: 'Prova' });
  const upd = client.log.find((q) => q.table === 'patients' && has(q, 'update'));
  assert.ok(has(upd, 'update', { listino_id: 1 }) && has(upd, 'eq', 'id', 99) && has(upd, 'eq', 'studio_id', STUDIO));
  assert.equal(out.uncertain, undefined);
  assert.equal(out.recordId, 99);
});

test('execute: listino not confirmed on read-back is reported as uncertain', async () => {
  const client = db((q) => {
    if (q.rpc === 'poliedron_execute_pazienti_v1') return { data: 99, error: null };
    if (q.table === 'patients' && has(q, 'update')) return { data: [], error: null };
  });
  const out = await executePazienti(client, { id: 'p1', studioId: STUDIO, name: 'crea_paziente', pazienti: { dati: { nome: 'A', cognome: 'B', listino_id: 1 }, before: null } });
  assert.equal(out.uncertain, true);
});

test('execute: only the listino changes → single-use claim, no RPC, optimistic update', async () => {
  const client = db((q) => {
    if (q.table === 'poliedron_action_claims') return { error: null };
    if (q.table === 'patients' && has(q, 'update')) return { data: [{ id: 7, listino_id: 1 }], error: null };
  });
  const out = await executePazienti(client, { id: 'p2', studioId: STUDIO, userId: 'u1', name: 'modifica_paziente', pazienti: { dati: { paziente_id: 7, listino_id: 1, listino: 'Argonauti' }, before: { listino_id: null } } });
  assert.ok(!client.log.some((q) => q.rpc === 'poliedron_execute_pazienti_v1'));
  assert.ok(client.log.some((q) => q.table === 'poliedron_action_claims' && has(q, 'insert')));
  assert.ok(has(client.log.find((q) => q.table === 'patients' && has(q, 'update')), 'is', 'listino_id', null));
  assert.notEqual(out.uncertain, true);
});

test('appointment change/cancel needs a real appointment of the studio', async () => {
  const tools = [...baseTools, { name: 'elimina_appuntamento', description: 'Annulla', input_schema: { type: 'object', properties: { appuntamento_id: { type: 'integer' } }, required: ['appuntamento_id'] } }];
  const ok = new Set(tools.map((t) => t.name));
  assert.ok(connectorTools(ok, tools).some((t) => t.name === 'prepara_annulla_appuntamento'));
  const client = db((q) => (q.table === 'appointments' ? { data: null, error: { message: 'none' } } : undefined));
  await assert.rejects(() => runConnector({ request: { operation: 'call', name: 'prepara_annulla_appuntamento', arguments: { appuntamento_id: 5 } }, client, claims, studioId: STUDIO, userId: 'u1', allowedNames: ok, tools, secret: 'x'.repeat(40), read: async () => ({}), verifyGrant: async () => true }), /Appuntamento non disponibile/);
});

test('the signed prescription is never executed without the in-chat Conferma', async () => {
  const client = db((q) => {
    if (q.table === 'studio_info') return { data: { nome: 'Studio', firma_b64: 'data:image/png;base64,AAAA', farmaci_preferiti: [] }, error: null };
    if (q.table === 'studios') return { data: { vertical: 'dentistico' }, error: null };
  });
  const names = new Set([...allowed, 'crea_ricetta_firmata']);
  const out = await runConnector({ request: { operation: 'call', name: 'prepara_ricetta_firmata', arguments: { paziente_id: 7, farmaci: [{ farmaco: 'Ibuprofene 600 mg', posologia: '1 cp al bisogno' }] } }, client, claims, studioId: STUDIO, userId: 'u1', allowedNames: names, tools: baseTools, secret: 'x'.repeat(40), read: async () => ({}), verifyGrant: async () => true });
  assert.equal(out.status, 'pending');
  assert.match(out.message, /chiedi Conferma o Annulla/);
  assert.ok(!client.log.some((q) => q.table === 'documenti_medici' || q.table === 'poliedron_action_claims'));
});
