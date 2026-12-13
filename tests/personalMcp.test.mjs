import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersonalMcpHandler, personalConfig, checkPersonalClaims, authenticatePersonal, PERCORSO } from '../server/personalMcp.js';
import { TOOLS, preparaRiga, senzaSegreti, eseguiStrumento, CLINICO } from '../server/personalTools.js';

// CONNETTORE-PERSONAL (PO 2026-12-13). Synthetic data only, no network.
const env = { PERSONAL_MCP_URL: 'https://personal.example/api/personal-mcp', ARCHIVIO_SUPABASE_URL: 'https://arch.example', ARCHIVIO_SUPABASE_ANON_KEY: 'public-test-key' };
const CID = '11111111-1111-4111-8111-111111111111';
const claims = () => ({ sub: 'u1', client_id: CID, role: 'authenticated', iss: 'https://arch.example/auth/v1', aud: 'authenticated', exp: Date.now() / 1000 + 600 });
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

// Minimal in-memory PostgREST-like client.
function fakeDb(seed) {
  const t = structuredClone(seed); const calls = [];
  const builder = (table) => {
    const st = { filters: [], op: 'select', select: '*', single: false, maybe: false, limit: null };
    const rows = () => (t[table] || []).filter((r) => st.filters.every((f) => f(r)));
    const shape = (r) => {
      const out = { ...r };
      if (st.select.includes('documento:documenti')) out.documento = (t.documenti || []).find((d) => d.id === r.documento_id) || null;
      return out;
    };
    const run = () => {
      calls.push({ table, op: st.op, values: st.values });
      if (st.op === 'insert') { const row = { id: uuid((t[table] ||= []).length + 900), stato: undefined, ...st.values }; if (table === 'connettore_richieste') { row.stato = 'in_attesa'; } t[table].push(row); return { data: st.single ? row : [row], error: null }; }
      if (st.op === 'update') { const hit = rows(); hit.forEach((r) => Object.assign(r, st.values)); return { data: hit.map(shape), error: null }; }
      let data = rows().map(shape); if (st.limit) data = data.slice(0, st.limit);
      if (st.single || st.maybe) return { data: data[0] || null, error: st.single && !data[0] ? { message: 'none' } : null };
      return { data, error: null };
    };
    const b = {
      select(s = '*') { st.select = s; return b; }, insert(v) { st.op = 'insert'; st.values = v; return b; }, update(v) { st.op = 'update'; st.values = v; return b; },
      eq(k, v) { st.filters.push((r) => r[k] === v); return b; }, neq(k, v) { st.filters.push((r) => r[k] !== v); return b; },
      is(k, v) { st.filters.push((r) => (r[k] ?? null) === v); return b; }, in(k, v) { st.filters.push((r) => v.includes(r[k])); return b; },
      gt(k, v) { st.filters.push((r) => r[k] > v); return b; }, lte(k, v) { st.filters.push((r) => r[k] <= v); return b; },
      ilike(k, v) { const n = v.replace(/%/g, '').trim().toLowerCase(); st.filters.push((r) => String(r[k] || '').toLowerCase().includes(n)); return b; },
      order() { return b; }, limit(n) { st.limit = n; return b; },
      single() { st.single = true; return b; }, maybeSingle() { st.maybe = true; return b; },
      then(ok, ko) { return Promise.resolve(run()).then(ok, ko); },
    };
    return b;
  };
  return { t, calls, from: builder, rpc: async (name, args) => { calls.push({ rpc: name, args }); if (name === 'cerca_archivio_v2') return { data: (t.documenti || []).filter((d) => JSON.stringify(d).toLowerCase().includes(args.p_testo.toLowerCase())), error: null }; return { data: null, error: { message: 'no' } }; } };
}

const seed = () => ({
  documenti: [
    { id: uuid(1), titolo: 'Bolletta luce', fascicolo: 'utenze', riassunto: 'Bolletta Enel', drive_url: 'https://drive/x', dati_estratti: { pin: '1234', importo: 80 } },
    { id: uuid(2), titolo: 'Bolletta referto paziente', fascicolo: CLINICO, riassunto: 'Referto clinico' },
  ],
  documenti_testo: [{ documento_id: uuid(1), testo: 'testo della bolletta', stato: 'ok' }, { documento_id: uuid(2), testo: 'CLINICO SEGRETO' }],
  scadenze: [{ id: uuid(3), data: '2026-12-20', descrizione: 'Luce', completata: false, storica: false, documento_id: uuid(1) }, { id: uuid(4), data: '2026-12-21', descrizione: 'Paziente', completata: false, storica: false, documento_id: uuid(2) }],
  promemoria_azioni: [{ id: uuid(5), titolo: 'Pagare IMU', stato: 'aperto' }, { id: uuid(6), titolo: 'Clinico', stato: 'aperto', documento_id: uuid(2) }],
  banche: [{ id: uuid(7), banca: 'Banca', iban: 'IT00', cassaforte: { pin: '9999' }, archiviato_il: null }],
  mie_cose: [{ id: uuid(8), ambito: 'auto', nome: 'Auto', campi: [{ etichetta: 'PIN autoradio', valore: '1111' }, { etichetta: 'Targa', valore: 'AB123' }], archiviata_il: null }],
  rubrica: [{ id: uuid(9), nome: 'Idraulico Rossi', archiviato_il: null }],
  regali_persone: [{ id: uuid(10), nome: 'Anna', archiviato_il: null }],
  connettore_richieste: [],
});

test('config: https resource on /api/personal-mcp, archive project by default', () => {
  assert.equal(personalConfig(env).resource, env.PERSONAL_MCP_URL);
  assert.equal(personalConfig({ PERSONAL_MCP_URL: env.PERSONAL_MCP_URL }).issuer, 'https://tkcwvjzjkfhcuebrjvsp.supabase.co/auth/v1');
  for (const p of [{ PERSONAL_MCP_URL: '' }, { PERSONAL_MCP_URL: 'http://personal.example/api/personal-mcp' }, { PERSONAL_MCP_URL: 'https://personal.example/api/mcp' }]) assert.throws(() => personalConfig({ ...env, ...p }));
  assert.equal(PERCORSO, '/api/personal-mcp');
});

test('claims: issuer, expiry, role, client and foreign resource audience fail closed', () => {
  const c = personalConfig(env);
  checkPersonalClaims(claims(), c);
  checkPersonalClaims({ ...claims(), aud: ['authenticated', env.PERSONAL_MCP_URL] }, c);
  for (const p of [{ iss: 'https://evil/auth/v1' }, { exp: 0 }, { role: 'service_role' }, { client_id: null }, { aud: 'other' }, { aud: ['authenticated', 'https://clinic.example/api/mcp'] }]) assert.throws(() => checkPersonalClaims({ ...claims(), ...p }, c));
});

function authClient({ grant = true, approved = { client_id: CID, resource_uri: env.PERSONAL_MCP_URL, attivo: true }, userId = 'u1', db } = {}) {
  const base = db || fakeDb(seed());
  return () => ({ ...base, auth: { getClaims: async () => ({ data: { claims: claims() } }), getUser: async () => ({ data: { user: { id: userId } } }) },
    rpc: async (n, a) => (n === 'connettore_grant_attivo' ? { data: grant, error: null } : base.rpc(n, a)),
    from: (tb) => (tb === 'connettore_clienti' ? { select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: approved, error: null }) }) }) }) } : base.from(tb)) });
}

test('revoked consent, unknown client (family account), wrong resource and other user are refused', async () => {
  const c = personalConfig(env);
  await authenticatePersonal('t', c, authClient());
  for (const o of [{ grant: false }, { approved: null }, { approved: { resource_uri: 'https://x/api/personal-mcp' } }, { userId: 'u2' }]) await assert.rejects(() => authenticatePersonal('t', c, authClient(o)));
});

async function call(handler, body, headers = { authorization: 'Bearer t', 'content-type': 'application/json' }, method = 'POST') {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; }, end() { return this; } };
  await handler({ method, headers, body }, res); return res;
}

test('transport: 401 with metadata, foreign origin 403, tools list, unknown tool', async () => {
  const h = createPersonalMcpHandler({ env, createClient: authClient() });
  const no = await call(h, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, {});
  assert.equal(no.code, 401); assert.match(no.headers['WWW-Authenticate'], /oauth-protected-resource\/api\/personal-mcp/);
  assert.equal((await call(h, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { authorization: 'Bearer t', origin: 'https://evil.test' })).code, 403);
  const init = await call(h, { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
  assert.equal(init.body.result.serverInfo.name, 'poliedra-personal'); assert.match(init.body.result.instructions, /clinici/);
  const list = await call(h, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.deepEqual(list.body.result.tools.map((t) => t.name), TOOLS.map((t) => t.name));
  assert.ok(list.body.result.tools.filter((t) => t.annotations.readOnlyHint === false).every((t) => ['prepara_aggiunta', 'conferma_richiesta'].includes(t.name)));
  assert.equal((await call(h, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'cancella_tutto' } })).body.result.isError, true);
});

test('no tool deletes, updates domain rows or reads clinical documents', async () => {
  const db = fakeDb(seed());
  const docs = await eseguiStrumento(db, 'cerca_documenti', { testo: 'bolletta' });
  assert.deepEqual(docs.documenti.map((d) => d.titolo), ['Bolletta luce']);
  assert.deepEqual((await eseguiStrumento(db, 'cerca_documenti', { testo: 'x', fascicolo: CLINICO })).documenti, []);
  await assert.rejects(() => eseguiStrumento(db, 'leggi_documento', { id: uuid(2) }), /non disponibile/);
  const letto = await eseguiStrumento(db, 'leggi_documento', { id: uuid(1) });
  assert.equal(letto.testo, 'testo della bolletta'); assert.deepEqual(letto.documento.dati_estratti, { importo: 80 });
  assert.deepEqual((await eseguiStrumento(db, 'scadenze', {})).scadenze.map((s) => s.descrizione), ['Luce']);
  assert.deepEqual((await eseguiStrumento(db, 'da_fare', {})).da_fare.map((s) => s.titolo), ['Pagare IMU']);
  assert.equal(JSON.stringify(await eseguiStrumento(db, 'banche', {})).includes('9999'), false);
  const cose = JSON.stringify(await eseguiStrumento(db, 'le_mie_cose', {}));
  assert.equal(cose.includes('1111'), false); assert.equal(cose.includes('AB123'), true);
  assert.equal(db.calls.some((c) => c.op === 'update' || c.op === 'delete'), false);
});

test('secrets are stripped at any depth; images become a placeholder', () => {
  assert.deepEqual(senzaSegreti({ a: { Password: 'x', b: [{ etichetta: 'PIN', valore: '1' }, { etichetta: 'Targa', valore: 'T' }] }, foto: 'data:image/png;base64,AAA' }), { a: { b: [{ etichetta: 'Targa', valore: 'T' }] }, foto: '[immagine]' });
});

test('prepara_aggiunta validates and maps each type; bad input is refused', () => {
  assert.equal(preparaRiga('da_fare', { titolo: 'Rinnovare passaporto', scadenza: '2027-01-10', priorita: 'alta' }).tabella, 'promemoria_azioni');
  assert.equal(preparaRiga('scadenza', { data: '2027-02-01', descrizione: 'Bollo auto', importo: '210,5' }).riga.importo, 210.5);
  assert.equal(preparaRiga('spesa', { testo: 'Latte', quantita: '2' }).riga.lista, 'spesa');
  assert.equal(preparaRiga('regalo', { testo: 'Libro', persona_id: uuid(10) }).riga.stato, 'idea');
  assert.equal(preparaRiga('contatto', { nome: 'Elettricista', telefono: '333' }).tabella, 'rubrica');
  assert.equal(preparaRiga('promemoria_contatto', { contatto_id: uuid(9), cosa: 'Caldaia', data: '2027-03-01' }).tabella, 'rubrica_promemoria');
  for (const [tipo, dati] of [['da_fare', {}], ['scadenza', { descrizione: 'x', data: '01/02/2027' }], ['spesa', { testo: '' }], ['regalo', { testo: 'x', persona_id: 'zzz' }], ['contatto', {}], ['promemoria_contatto', { cosa: 'x', data: '2027-01-01' }], ['cancella', {}], ['scadenza', { descrizione: 'x', data: '2027-01-01', importo: '-3' }]]) assert.throws(() => preparaRiga(tipo, dati), tipo);
});

test('prepare stores a proposal only; confirm inserts once; cancel and replay do nothing', async () => {
  const db = fakeDb(seed());
  const p = await eseguiStrumento(db, 'prepara_aggiunta', { tipo: 'spesa', dati: { testo: 'Pane' } }, { clientId: CID });
  assert.match(p.riepilogo, /Pane/); assert.equal((db.t.liste_voci || []).length, 0);
  await assert.rejects(() => eseguiStrumento(db, 'conferma_richiesta', { id: p.id, decisione: 'conferma' }, { clientId: 'altro-client' }), /non trovata/);
  assert.equal((db.t.liste_voci || []).length, 0);
  const ok = await eseguiStrumento(db, 'conferma_richiesta', { id: p.id, decisione: 'conferma' }, { clientId: CID });
  assert.equal(ok.stato, 'eseguita'); assert.equal(db.t.liste_voci.length, 1);
  const again = await eseguiStrumento(db, 'conferma_richiesta', { id: p.id, decisione: 'conferma' }, { clientId: CID });
  assert.equal(again.stato, 'eseguita'); assert.equal(db.t.liste_voci.length, 1);
  const q = await eseguiStrumento(db, 'prepara_aggiunta', { tipo: 'da_fare', dati: { titolo: 'X' } }, { clientId: CID });
  assert.equal((await eseguiStrumento(db, 'conferma_richiesta', { id: q.id, decisione: 'annulla' }, { clientId: CID })).stato, 'annullata');
  assert.equal(db.t.promemoria_azioni.length, 2);
  const scaduta = await eseguiStrumento(db, 'prepara_aggiunta', { tipo: 'spesa', dati: { testo: 'Uova' } }, { clientId: CID });
  db.t.connettore_richieste.find((r) => r.id === scaduta.id).scade_il = '2000-01-01T00:00:00Z';
  assert.equal((await eseguiStrumento(db, 'conferma_richiesta', { id: scaduta.id, decisione: 'conferma' }, { clientId: CID })).stato, 'scaduta');
  assert.equal(db.t.liste_voci.length, 1);
});

test('migration: new objects only, owner RLS, immutable proposals, no delete', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync(new URL('../supabase/archivio/migrations/20261213120000_connettore_personal.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(sql, /alter table public\.(documenti|scadenze|promemoria_azioni|liste_voci|rubrica)\b/i);
  assert.doesNotMatch(sql, /^\s*drop table/im);
  assert.match(sql, /e_proprietario/); assert.match(sql, /revoke delete on public\.connettore_richieste from authenticated/);
  assert.match(sql, /la proposta non si modifica/);
});
