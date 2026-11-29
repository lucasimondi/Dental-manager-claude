// BANCHE passo 2 (PO 2026-11-29): Enable Banking e SumUp in sola lettura. Solo dati di esempio, nessuna rete.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, verify } from 'node:crypto';
import * as L from '../supabase/archivio/functions/banche-collega/logica.js';
import { chiedi, daRinnovare, esitoRitorno, filtraBanche, indirizzoRitorno, perGiorno, testoCollegamento } from '../personal/src/lib/bancheCollegamenti.js';

const ORA = Date.parse('2026-11-29T10:00:00Z');

test('Enable Banking: JWT RS256 con kid = applicazione, firmato con la chiave .pem (PKCS#8 e PKCS#1)', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  for (const tipo of ['pkcs8', 'pkcs1']) {
    const pem = privateKey.export({ type: tipo, format: 'pem' });
    const jwt = await L.jwtEnable('app-di-prova', pem, ORA);
    const [h, c, f] = jwt.split('.');
    const dec = (s) => JSON.parse(Buffer.from(s, 'base64url').toString());
    assert.deepEqual(dec(h), { typ: 'JWT', alg: 'RS256', kid: 'app-di-prova' });
    assert.deepEqual(dec(c), { iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: ORA / 1000, exp: ORA / 1000 + 3600 });
    assert.ok(verify('RSA-SHA256', Buffer.from(`${h}.${c}`), publicKey, Buffer.from(f, 'base64url')), `firma valida (${tipo})`);
  }
  const conA_capo = privateKey.export({ type: 'pkcs8', format: 'pem' }).replace(/\n/g, '\\n');
  assert.ok(await L.jwtEnable('x', conA_capo, ORA), 'anche con gli a capo scritti come \\n nel segreto');
  await assert.rejects(L.jwtEnable('x', 'niente', ORA), /\.pem/);
  await assert.rejects(L.jwtEnable('', 'x', ORA), /id dell'applicazione/);
});

test('consenso: 180 giorni o meno se la banca lo chiede; ritorno solo verso le app Poliedron', () => {
  assert.equal(L.validoFino(undefined, ORA), new Date(ORA + (180 * 86400 - 600) * 1000).toISOString());
  assert.equal(L.validoFino(90 * 86400, ORA), new Date(ORA + (90 * 86400 - 600) * 1000).toISOString());
  assert.equal(L.validoFino(400 * 86400, ORA), L.validoFino(undefined, ORA));
  assert.equal(L.ritornoSicuro('https://personal.poliedrasoft.it/banche/?x=1#a'), 'https://personal.poliedrasoft.it/banche/');
  assert.equal(L.ritornoSicuro('https://dental-manager-git-x.vercel.app/poliedron/banche/'), 'https://dental-manager-git-x.vercel.app/poliedron/banche/');
  assert.equal(L.ritornoSicuro('http://localhost:5173/poliedron/banche/'), 'http://localhost:5173/poliedron/banche/');
  for (const u of ['https://esempio.com/', 'http://personal.poliedrasoft.it/', 'javascript:alert(1)', 'https://poliedrasoft.it.esempio.com/', '']) assert.equal(L.ritornoSicuro(u), null, u);
});

test('Enable Banking: conti, saldo preferito, movimenti contabilizzati con segno; quelli in attesa no', async () => {
  assert.deepEqual(L.contoDaEnable({ uid: 'u1', account_id: { iban: 'IT60 X054 2811 1010 0000 0123 456' }, name: 'PERSONA ESEMPIO', product: 'Conto corrente', currency: 'EUR' }, 'Banca Esempio'),
    { esterno_uid: 'u1', iban: 'IT60X0542811101000000123456', nome: 'Conto corrente', banca: 'Banca Esempio', intestatario: 'PERSONA ESEMPIO', valuta: 'EUR' });
  assert.equal(L.contoDaEnable({ uid: 'u2', cash_account_type: 'CARD' }, 'B').nome, 'Carta');
  assert.deepEqual(L.saldoDaEnable([{ balance_amount: { amount: '100.5', currency: 'EUR' }, balance_type: 'CLBD' }, { balance_amount: { amount: '80', currency: 'EUR' }, balance_type: 'ITAV' }]), { saldo: 80, saldo_valuta: 'EUR', saldo_tipo: 'ITAV' });
  assert.equal(L.saldoDaEnable([]), null);
  const uscita = await L.movimentoDaEnable({ entry_reference: 'E1', status: 'BOOK', transaction_amount: { amount: '42.10', currency: 'EUR' }, credit_debit_indicator: 'DBIT', booking_date: '2026-11-20', value_date: '2026-11-21', remittance_information: ['Bolletta', 'luce'], creditor: { name: 'Fornitore Esempio' } }, 'v1');
  assert.deepEqual(uscita, { voce_id: 'v1', id_esterno: 'E1', data: '2026-11-20', data_valuta: '2026-11-21', importo: -42.1, valuta: 'EUR', descrizione: 'Bolletta luce', controparte: 'Fornitore Esempio', tipo: null });
  const entrata = await L.movimentoDaEnable({ transaction_amount: { amount: '1000', currency: 'EUR' }, credit_debit_indicator: 'CRDT', booking_date: '2026-11-21', debtor: { name: 'Cliente Esempio' } }, 'v1');
  assert.equal(entrata.importo, 1000); assert.equal(entrata.controparte, 'Cliente Esempio'); assert.match(entrata.id_esterno, /^h:[0-9a-f]{24}$/);
  assert.equal((await L.movimentoDaEnable({ transaction_amount: { amount: '1000', currency: 'EUR' }, credit_debit_indicator: 'CRDT', booking_date: '2026-11-21', debtor: { name: 'Cliente Esempio' } }, 'v1')).id_esterno, entrata.id_esterno, 'stesso movimento, stesso id: niente doppioni');
  assert.equal(await L.movimentoDaEnable({ status: 'PDNG', transaction_amount: { amount: '5' }, booking_date: '2026-11-21' }, 'v1'), null);
  assert.equal(await L.movimentoDaEnable({ status: 'BOOK', transaction_amount: { amount: 'x' }, booking_date: '2026-11-21' }, 'v1'), null);
  assert.equal(L.daQuando(null, ORA), '2026-08-31', 'la prima volta 90 giorni');
  assert.equal(L.daQuando('2026-11-28T05:40:00Z', ORA), '2026-11-22', 'poi dall\'ultimo aggiornamento con 5 giorni di margine');
});

test('SumUp: codice esercente, pagine, incassi con commissione e accredito; rimborsi negativi', () => {
  assert.equal(L.codiceEsercente({ items: [{ type: 'merchant', status: 'accepted', resource: { id: 'MESEMPIO1', type: 'merchant' } }] }), 'MESEMPIO1');
  assert.equal(L.codiceEsercente({ items: [] }), null);
  assert.equal(L.prossimaPagina([{ rel: 'next', href: 'limit=100&oldest_ref=abc' }]), 'limit=100&oldest_ref=abc');
  assert.equal(L.prossimaPagina([{ rel: 'next', href: 'https://api.sumup.com/v2.1/merchants/M/transactions/history?limit=100&oldest_ref=abc' }]), 'limit=100&oldest_ref=abc');
  assert.equal(L.prossimaPagina([]), null);
  const comm = L.commissioniPerTransazione([{ transaction_code: 'T1', fee: 0.87, date: '2026-11-22', amount: 49.13 }]);
  assert.deepEqual(L.movimentoDaSumup({ transaction_code: 'T1', amount: 50, currency: 'EUR', timestamp: '2026-11-20T10:56:56Z', status: 'SUCCESSFUL', type: 'PAYMENT', payment_type: 'POS', card_type: 'VISA', payout_date: null }, 'v2', comm),
    { voce_id: 'v2', id_esterno: 'sumup:T1', data: '2026-11-20', importo: 50, valuta: 'EUR', descrizione: 'Incasso · POS · VISA', commissione: 0.87, accredito_il: '2026-11-22', tipo: 'PAYMENT' });
  assert.equal(L.movimentoDaSumup({ transaction_code: 'T2', amount: 20, timestamp: '2026-11-20T10:00:00Z', status: 'SUCCESSFUL', type: 'REFUND' }, 'v2').importo, -20);
  assert.equal(L.movimentoDaSumup({ transaction_code: 'T3', amount: 20, timestamp: '2026-11-20T10:00:00Z', status: 'FAILED', type: 'PAYMENT' }, 'v2'), null);
});

test('app: chiede alla funzione con il token, testi dei collegamenti, ritorno dalla banca', async () => {
  const chiamate = [];
  const finto = async (url, o) => { chiamate.push([url, o]); return { ok: true, status: 200, json: async () => ({ ok: true, esiti: [] }) }; };
  await chiedi('aggiorna', {}, { token: 'tok', fetchImpl: finto });
  assert.equal(chiamate[0][0], 'https://tkcwvjzjkfhcuebrjvsp.supabase.co/functions/v1/banche-collega');
  assert.equal(chiamate[0][1].headers.Authorization, 'Bearer tok');
  assert.deepEqual(JSON.parse(chiamate[0][1].body), { azione: 'aggiorna' });
  await assert.rejects(chiedi('stato', {}, { token: null, fetchImpl: finto }), /Sessione/);
  await assert.rejects(chiedi('stato', {}, { token: 't', fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({ ok: false, errore: 'Enable Banking non configurato' }) }) }), /non configurato/);
  assert.equal(indirizzoRitorno({ origin: 'https://personal.poliedrasoft.it', hostname: 'personal.poliedrasoft.it' }), 'https://personal.poliedrasoft.it/banche/');
  assert.equal(indirizzoRitorno({ origin: 'https://esempio.vercel.app', hostname: 'esempio.vercel.app' }), 'https://esempio.vercel.app/poliedron/banche/');
  assert.match(esitoRitorno('?banche=collegata'), /collegata/); assert.match(esitoRitorno('?banche=annullato'), /annullato/); assert.equal(esitoRitorno('?x=1'), null);
  const ora = Date.parse('2026-11-29T10:00:00Z');
  const c = { fornitore: 'enable_banking', stato: 'attivo', valido_fino: '2027-05-20T10:00:00Z' };
  assert.equal(testoCollegamento(c, ora), 'Collegata · rinnovo tra 172 giorni');
  assert.equal(daRinnovare(c, ora), false);
  assert.equal(daRinnovare({ ...c, valido_fino: '2026-12-05T10:00:00Z' }, ora), true);
  assert.equal(daRinnovare({ fornitore: 'sumup', stato: 'attivo' }, ora), false);
  assert.deepEqual(filtraBanche([{ nome: 'Intesa Sanpaolo' }, { nome: 'Revolut' }], 'rev').map((b) => b.nome), ['Revolut']);
  assert.deepEqual(perGiorno([{ data: '2026-11-21', importo: 10 }, { data: '2026-11-21', importo: -2.5 }, { data: '2026-11-20', importo: 1 }]).map((g) => [g.data, g.totale]), [['2026-11-21', 7.5], ['2026-11-20', 1]]);
});

test('migrazioni: l\'app legge e basta, sessione mai leggibile, chiavi mai nel database; aggiornamento del mattino', () => {
  const sql = readFileSync('supabase/archivio/migrations/20261129100000_banche_collegamenti.sql', 'utf8');
  assert.match(sql, /revoke all on banche_collegamenti, banche_movimenti from authenticated/);
  const colonne = sql.match(/grant select \(([^)]*)\) on banche_collegamenti to authenticated/)[1];
  assert.doesNotMatch(colonne, /sessione|stato_ritorno|ritorno_app/);
  assert.match(sql, /create policy proprietario_legge on banche_movimenti for select to authenticated/);
  assert.match(sql, /revoke update on banche from authenticated/);
  const aggiornabili = sql.match(/grant update \(([^)]*)\)\s+on banche to authenticated/)[1];
  assert.doesNotMatch(aggiornabili, /saldo|esterno_uid|collegamento_id/);
  assert.match(aggiornabili, /cassaforte/); assert.match(aggiornabili, /archiviato_il/);
  assert.doesNotMatch(sql, /drop table|delete from|truncate /i);
  assert.doesNotMatch(sql, /BEGIN (RSA )?PRIVATE KEY|sk_live|sk_test/);
  const cron = readFileSync('supabase/archivio/migrations/20261129110000_banche_aggiornamento_mattino.sql', 'utf8');
  assert.match(cron, /cron\.schedule\('banche-mattino'/);
  assert.match(cron, /revoke execute on function banche_token_cron\(\) from public, anon, authenticated/);
  assert.match(cron, /grant execute on function banche_token_cron\(\) to service_role/);
  assert.match(cron, /gen_random_bytes\(32\)/, 'il segreto nasce nel database, nessuno lo scrive');
});

test('funzione: chiavi solo dai segreti, nessun indirizzo email, controlli prima di ogni azione', () => {
  const f = readFileSync('supabase/archivio/functions/banche-collega/index.ts', 'utf8');
  for (const k of ['ENABLE_BANKING_APP_ID', 'ENABLE_BANKING_KEY', 'SUMUP_API_KEY']) assert.match(f, new RegExp(`Deno\\.env\\.get\\('${k}'\\)`));
  assert.doesNotMatch(f, /@[a-z0-9-]+\.[a-z]{2,}/i, 'nessun indirizzo email nel codice');
  assert.match(f, /rpc\('e_proprietario'\)/);
  assert.ok(f.indexOf("if (!(await eProprietario(req)))") < f.indexOf("corpo.azione === 'stato'"), 'il controllo viene prima delle azioni');
  assert.match(f, /stato\.length >= 32/); assert.match(f, /3600000/, 'il ritorno scade dopo un\'ora');
  assert.doesNotMatch(f, /\/payments|payment_request/, 'nessun pagamento');
  const app = readFileSync('personal/src/banche/AppBanche.jsx', 'utf8') + readFileSync('personal/src/lib/bancheCollegamenti.js', 'utf8');
  assert.doesNotMatch(app, /Deno\.env|BEGIN (RSA )?PRIVATE KEY|sk_live|sk_test/, 'l\'app non vede le chiavi');
});
