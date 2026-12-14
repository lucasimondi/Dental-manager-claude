// CONNETTORE-PERSONAL (PO 2026-12-14): Claude/ChatGPT read and write Poliedra Personal with the
// owner's delegated token; no DELETE, no clinical documents, no Cassaforte codes, Gmail only drafts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPersonalMcpHandler, personalConfig, personalMetadata, checkPersonalClaims, authenticatePersonal, filtroQuery, selectOk, ordinaOk, pulisci, TOOLS, AZIONI, SCRIVIBILI } from '../server/personalMcp.js';

const env = { POLIEDRA_MCP_URL: 'https://clinic.example/api/mcp' };
const ISS = 'https://tkcwvjzjkfhcuebrjvsp.supabase.co/auth/v1';
const claims = () => ({ sub: 'u1', client_id: 'c1', session_id: 's', role: 'authenticated', iss: ISS, aud: 'authenticated', email: 'luca.simondi@gmail.com', exp: Date.now() / 1000 + 600 });

function setup({ patch = {}, grant = true, user = {}, rest = () => [], script = () => ({ ok: true }) } = {}) {
  const calls = [];
  const createClient = () => ({
    auth: { getClaims: async () => ({ data: { claims: { ...claims(), ...patch } } }), getUser: async () => ({ data: { user: { id: 'u1', email: 'luca.simondi@gmail.com', email_confirmed_at: '2026-01-01', ...user } } }) },
    rpc: async (name, args) => { calls.push({ rpc: name, args }); return { data: grant, error: null }; },
  });
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.startsWith('https://script.google.com')) return { ok: true, json: async () => script(JSON.parse(options.body)) };
    const out = rest(url, options);
    const body = out?.body !== undefined ? out.body : out;
    return { ok: out?.status ? out.status < 400 : true, status: out?.status || 200, headers: { get: k => (k === 'content-range' ? out?.range || null : null) }, text: async () => JSON.stringify(body) };
  };
  return { handler: createPersonalMcpHandler({ env, createClient, fetchImpl }), calls, createClient, fetchImpl };
}
async function request(handler, body = { jsonrpc: '2.0', id: 1, method: 'tools/list' }, headers = { authorization: 'Bearer tok', 'content-type': 'application/json' }, method = 'POST') {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; }, end() { return this; } };
  await handler({ method, headers, body }, res); return res;
}
const call = (name, args) => ({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name, arguments: args } });
const restCalls = s => s.calls.filter(c => c.url?.includes('/rest/v1/'));

test('config: resource on the studio origin, archive Auth as authorization server', () => {
  const c = personalConfig(env);
  assert.equal(c.resource, 'https://clinic.example/api/personal-mcp');
  assert.deepEqual(personalMetadata(c).authorization_servers, [ISS]);
  for (const bad of [{}, { POLIEDRA_PERSONAL_MCP_URL: 'http://clinic.example/api/personal-mcp' }, { POLIEDRA_PERSONAL_MCP_URL: 'https://clinic.example/api/mcp' }]) assert.throws(() => personalConfig(bad));
});

test('claims: only the owner, the archive issuer, a live OAuth session; foreign resources refused', () => {
  const c = personalConfig(env);
  checkPersonalClaims(claims(), c);
  checkPersonalClaims({ ...claims(), aud: ['authenticated', c.resource] }, c);
  for (const p of [{ email: 'altro@example.com' }, { iss: 'https://evil.test/auth/v1' }, { client_id: null }, { session_id: null }, { role: 'service_role' }, { exp: 0 }, { aud: ['authenticated', 'https://clinic.example/api/mcp'] }, { aud: 'other' }]) assert.throws(() => checkPersonalClaims({ ...claims(), ...p }, c), JSON.stringify(p));
});

test('revoked consent, other user or unconfirmed email fail closed; consent read from the database', async () => {
  const c = personalConfig(env);
  const ok = setup(); await authenticatePersonal('tok', c, ok.createClient);
  assert.deepEqual(ok.calls.find(x => x.rpc), { rpc: 'poliedra_connector_grant_attivo', args: { p_client_id: 'c1' } });
  for (const o of [{ grant: false }, { user: { id: 'u2' } }, { user: { email: 'x@y.it' } }, { user: { email_confirmed_at: null } }]) { const s = setup(o); await assert.rejects(() => authenticatePersonal('tok', c, s.createClient)); }
});

test('no token or foreign origin: 401/403 with metadata challenge and no data access', async () => {
  const s = setup();
  const r = await request(s.handler, undefined, {}); assert.equal(r.code, 401); assert.match(r.headers['WWW-Authenticate'], /oauth-protected-resource\/api\/personal-mcp/);
  assert.equal((await request(s.handler, undefined, { authorization: 'Bearer tok', origin: 'https://evil.test' })).code, 403);
  assert.equal(s.calls.length, 0);
});

test('tools: read, search, write, Drive, upload; never a delete tool or a sending action', async () => {
  const s = setup();
  const out = await request(s.handler);
  const nomi = out.body.result.tools.map(t => t.name);
  assert.deepEqual(nomi, TOOLS.map(t => t.name));
  for (const n of ['leggi', 'cerca', 'leggi_documento', 'inserisci', 'aggiorna', 'carica_documento', 'azione_drive']) assert.ok(nomi.includes(n), n);
  assert.equal(nomi.some(n => /elimina|cancella|delete|cestina/.test(n)), false);
  for (const a of ['cestina', 'cestina_email', 'accesso_file', 'esegui_lotto', 'annulla_lotto']) assert.equal(AZIONI.has(a), false, a);
  for (const t of ['push_chiavi', 'famiglia_accessi', 'documenti_testo', 'log_elaborazione']) assert.equal(SCRIVIBILI.has(t), false, t);
  const src = readFileSync(new URL('../server/personalMcp.js', import.meta.url), 'utf8');
  assert.equal(/method:\s*'DELETE'/.test(src), false);
  assert.equal(/service_role|SERVICE_ROLE/.test(src), false);
});

test('leggi: filters encoded, documents always exclude patients, Cassaforte codes removed', async () => {
  const s = setup({ rest: url => (url.includes('/banche') ? [{ id: 1, banca: 'X', cassaforte: { v: 'secret' } }] : [{ id: 'a', fascicolo: 'fiscale' }, { id: 'b', fascicolo: 'clinico_pazienti' }]) });
  let out = await request(s.handler, call('leggi', { tabella: 'documenti', filtri: [{ colonna: 'ente', op: 'ilike', valore: '*enel*' }, { colonna: 'tag', op: 'cs', valore: ['a b'] }], ordina: 'data_documento.desc', limite: 5 }));
  const url = decodeURIComponent(restCalls(s)[0].url);
  assert.match(url, /fascicolo=neq\.clinico_pazienti/); assert.match(url, /ente=ilike\.\*enel\*/); assert.match(url, /tag=cs\.\{"a b"\}/); assert.match(url, /order=data_documento\.desc/); assert.match(url, /limit=5/);
  assert.deepEqual(out.body.result.structuredContent.righe.map(r => r.id), ['a']);
  out = await request(s.handler, call('leggi', { tabella: 'banche' }));
  assert.equal('cassaforte' in out.body.result.structuredContent.righe[0], false);
  out = await request(s.handler, call('leggi', { tabella: 'push_chiavi' }));
  assert.equal(out.body.result.isError, true);
});

test('injection-shaped names, selects and orders are refused before any request', () => {
  assert.throws(() => filtroQuery({ colonna: 'id;drop', op: 'eq', valore: 1 }));
  assert.throws(() => filtroQuery({ colonna: 'id', op: 'or', valore: 1 }));
  assert.throws(() => filtroQuery({ colonna: 'id', op: 'eq', valore: { a: 1 } }));
  assert.throws(() => selectOk('id&delete=1'));
  assert.throws(() => ordinaOk('id;x'));
  assert.equal(filtroQuery({ colonna: 'id', op: 'in', valore: ['a,b', 'c"d'] })[1], 'in.("a,b","c\\"d")');
  assert.deepEqual(pulisci([{ chiave: 'personal:banche-cassaforte' }, { chiave: 'x', doc: { fascicolo: 'clinico_pazienti', titolo: 'paziente' } }]), [{ chiave: 'x', doc: null }]);
});

test('inserisci and aggiorna: allow-listed tables, bounded rows, no Cassaforte, no new documents', async () => {
  const s = setup({ rest: (url, o) => (o.method === 'PATCH' ? [{ id: 1, completata: true }] : o.method === 'POST' ? JSON.parse(o.body) : { body: [{ id: 1 }], range: '0-0/1' }) });
  let out = await request(s.handler, call('inserisci', { tabella: 'scadenze', righe: [{ descrizione: 'Bollo', data: '2027-01-31' }] }));
  assert.equal(out.body.result.structuredContent.quante, 1);
  out = await request(s.handler, call('aggiorna', { tabella: 'scadenze', filtri: [{ colonna: 'id', op: 'eq', valore: 1 }], valori: { completata: true } }));
  assert.equal(out.body.result.structuredContent.quante, 1);
  assert.equal(restCalls(s).filter(c => c.options.method === 'PATCH').length, 1);
  for (const [n, a] of [['inserisci', { tabella: 'documenti', righe: [{ titolo: 'x' }] }], ['inserisci', { tabella: 'famiglia_accessi', righe: [{ email: 'a@b.it' }] }], ['inserisci', { tabella: 'banche', righe: [{ banca: 'x', cassaforte: {} }] }], ['aggiorna', { tabella: 'scadenze', filtri: [], valori: { completata: true } }], ['aggiorna', { tabella: 'impostazioni_app', filtri: [{ colonna: 'chiave', op: 'eq', valore: 'x' }], valori: { chiave: 'personal:banche-cassaforte' } }], ['aggiorna', { tabella: 'documenti', filtri: [{ colonna: 'id', op: 'eq', valore: 'x' }], valori: { fascicolo: 'clinico_pazienti' } }]]) {
    const before = restCalls(s).length;
    const r = await request(s.handler, call(n, a)); assert.equal(r.body.result.isError, true, JSON.stringify(a));
    assert.equal(restCalls(s).length, before, 'refused before any database call');
  }
});

test('aggiorna refuses filters that touch more than 50 rows', async () => {
  const s = setup({ rest: () => ({ body: [], range: '0-0/120' }) });
  const r = await request(s.handler, call('aggiorna', { tabella: 'movimenti', filtri: [{ colonna: 'anno', op: 'eq', valore: 2026 }], valori: { note: 'x' } }));
  assert.equal(r.body.result.isError, true); assert.match(r.body.result.content[0].text, /120 righe/);
  assert.equal(restCalls(s).some(c => c.options.method === 'PATCH'), false);
});

test('leggi_documento: patients excluded at the source, text and image returned as data', async () => {
  const png = Buffer.from('fake-png').toString('base64');
  const s = setup({ rest: url => (url.includes('/documenti_testo') ? [{ stato: 'letto', testo: 'POLIZZA 123' }] : [{ id: '11111111-1111-1111-1111-111111111111', fascicolo: 'assicurazioni', drive_file_id: 'abcdefghijkl', mime_type: 'image/png', ricerca: 'tsv' }]), script: b => (b.azione === 'file' ? { ok: true, mime: 'image/png', dati: png } : { ok: false }) });
  const r = await request(s.handler, call('leggi_documento', { id: '11111111-1111-1111-1111-111111111111' }));
  assert.match(decodeURIComponent(restCalls(s)[0].url), /fascicolo=neq\.clinico_pazienti/);
  assert.equal(r.body.result.structuredContent.testo, 'POLIZZA 123');
  assert.equal('ricerca' in r.body.result.structuredContent.documento, false);
  assert.deepEqual(r.body.result.content[1], { type: 'image', data: png, mimeType: 'image/png' });
  const script = s.calls.find(c => c.url?.startsWith('https://script.google.com'));
  assert.deepEqual(JSON.parse(script.options.body), { token: 'tok', azione: 'file', drive_file_id: 'abcdefghijkl' });
});

test('azione_drive: allowed actions only, the token cannot be overridden; upload checks base64', async () => {
  const s = setup({ script: b => ({ ok: true, id: 'new', echo: b.azione }) });
  let r = await request(s.handler, call('azione_drive', { azione: 'bozza', parametri: { documento: 'x', token: 'other' } }));
  assert.equal(r.body.result.isError, false);
  assert.equal(JSON.parse(s.calls.at(-1).options.body).token, 'tok');
  r = await request(s.handler, call('azione_drive', { azione: 'cestina', parametri: { ids: ['a'] } }));
  assert.equal(r.body.result.isError, true);
  r = await request(s.handler, call('carica_documento', { nome: 'a.txt', mime: 'text/plain', dati: 'not base64!' }));
  assert.equal(r.body.result.isError, true);
  r = await request(s.handler, call('carica_documento', { nome: 'a.txt', mime: 'text/plain', dati: Buffer.from('ciao').toString('base64'), fascicolo: 'altro' }));
  assert.equal(r.body.result.structuredContent.id, 'new');
});

test('errors never leak upstream details; write failures say to check before retrying', async () => {
  const s = setup({ rest: () => { throw new Error('secret https://internal token=abc'); } });
  const r = await request(s.handler, call('inserisci', { tabella: 'rubrica', righe: [{ nome: 'A' }] }));
  assert.equal(r.body.result.isError, true); assert.doesNotMatch(r.body.result.content[0].text, /secret|token/); assert.match(r.body.result.content[0].text, /controlla in Personal/);
});

test('vercel exposes the protected-resource metadata for the Personal endpoint', () => {
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const r = v.rewrites.find(x => x.source === '/.well-known/oauth-protected-resource/api/personal-mcp');
  assert.equal(r?.destination, '/api/personal-mcp-metadata');
  assert.ok(v.rewrites.indexOf(r) < v.rewrites.findIndex(x => x.source === '/(.*)'));
});

test('cerca falls back to cerca_documenti when full-text search times out; index columns hidden', async () => {
  const s = setup({ rest: url => (url.includes('cerca_archivio_v2') ? { status: 500, body: { message: 'canceling statement due to statement timeout' } } : [{ id: 'd', fascicolo: 'assicurazioni', ricerca: "'tsv'", testo_ricerca: 'x' }]) });
  const r = await request(s.handler, call('cerca', { testo: 'polizza auto' }));
  assert.equal(r.body.result.isError, false);
  assert.deepEqual(r.body.result.structuredContent.documenti, [{ id: 'd', fascicolo: 'assicurazioni' }]);
  assert.ok(restCalls(s).some(c => c.url.includes('/rpc/cerca_documenti')));
});
