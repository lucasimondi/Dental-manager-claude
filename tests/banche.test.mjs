// BANCHE (PO 2026-11-28): conti e carte da copiare, Cassaforte dei codici cifrata nel browser. Solo dati di esempio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  campiDaModificare, campiVoce, carteInScadenza, cerca, codiciPuliti, coloreDi, contiPerBanca, datiIbanItaliano, ibanLeggibile, ibanValido,
  campiConIban, contiDellaScheda, promemoriaCarte, scadenzeInDaFare, sincronizzaScadenzeCarte,
  leggiCodici, numeroLeggibile, salvaCodici, scadenzaDa, sigla, statoScadenza, testoBonifico, testoPagamento, testoScadenza, valoreCodice,
} from '../personal/src/lib/banche.js';
import { apriCassaforte, apriConImpronta, attivaImpronta, cambiaPassword, cifra, decifra, preparaCassaforte, salvaCassaforte, togliImpronta } from '../personal/src/lib/cassaforte.js';

const OGGI = new Date('2026-11-28T10:00:00');
const IBAN = 'IT60X0542811101000000123456'; // IBAN di esempio delle specifiche, controllo giusto

test('IBAN: controllo modulo 97, gruppi da quattro, ABI CAB e conto da un IBAN italiano', () => {
  assert.equal(ibanValido(IBAN), true);
  assert.equal(ibanValido('it60 x054 2811 1010 0000 0123 456'), true, 'spazi e minuscole');
  assert.equal(ibanValido('IT61X0542811101000000123456'), false, 'cifra di controllo sbagliata');
  assert.equal(ibanValido('IT60X054281110100000012345'), false, 'italiano corto');
  assert.equal(ibanLeggibile(IBAN), 'IT60 X054 2811 1010 0000 0123 456');
  assert.deepEqual(datiIbanItaliano(IBAN), { abi: '05428', cab: '11101', numero_conto: '000000123456' });
  assert.equal(datiIbanItaliano('DE89370400440532013000'), null);
});

test('campi: IBAN e BIC puliti, IBAN storto rifiutato, scadenza MM/AA a fine mese', () => {
  assert.deepEqual(campiVoce({ iban: 'it60 x054 2811 1010 0000 0123 456', bic: 'bcit itmm' }), { iban: IBAN, bic: 'BCITITMM' });
  assert.throws(() => campiVoce({ iban: 'IBAN DA CHIEDERE' }), /IBAN non valido/);
  assert.throws(() => campiVoce({ bic: 'ABC' }), /BIC/);
  assert.throws(() => campiVoce({ banca: '  ' }), /banca/);
  assert.throws(() => campiVoce({ ultime4: '123' }), /4/);
  assert.equal(campiVoce({ scadenza: '01/27' }).scadenza, '2027-01-31');
  assert.equal(campiVoce({ scadenza: '2/2028' }).scadenza, '2028-02-29');
  assert.equal(campiVoce({ scadenza: '' }).scadenza, null);
  assert.throws(() => campiVoce({ scadenza: '13/27' }), /Scadenza/);
  assert.equal(scadenzaDa('2027-01'), '2027-01-31');
  assert.equal(testoScadenza('2027-01-31'), '01/27');
  assert.deepEqual(campiVoce({ tipo_carta: 'oro', colore: 'fucsia', conto_id: '' }), { tipo_carta: null, colore: null, conto_id: null });
});

test('scadenze: avviso entro 60 giorni, scaduta dopo la fine del mese', () => {
  assert.equal(statoScadenza('2027-01-31', OGGI).stato, 'ok', '64 giorni: ancora presto per avvisare');
  assert.deepEqual(statoScadenza('2026-12-31', OGGI), { giorni: 33, stato: 'presto', quando: 'scade tra 33 giorni' });
  assert.equal(statoScadenza('2026-10-31', OGGI).stato, 'scaduta');
  assert.equal(statoScadenza('2028-09-30', OGGI).stato, 'ok');
  const voci = [{ id: 'a', tipo: 'carta', scadenza: '2026-12-31' }, { id: 'b', tipo: 'carta', scadenza: '2029-01-31' }, { id: 'c', tipo: 'conto' }, { id: 'd', tipo: 'carta', scadenza: '2026-10-31' }];
  assert.deepEqual(carteInScadenza(voci, OGGI).map((x) => x.v.id), ['d', 'a']);
});

test('elenco: conti per banca, società in fondo; ricerca per banca, IBAN o ultime cifre', () => {
  const voci = [
    { id: '1', tipo: 'conto', banca: 'Fineco', nome: 'Conto studio', iban: 'IT02L0301503200000003456789' },
    { id: '2', tipo: 'conto', banca: 'Intesa Sanpaolo', nome: 'Conto personale', iban: IBAN },
    { id: '3', tipo: 'conto', banca: 'Intesa Sanpaolo', nome: 'Aziendale', societa: true, intestatario: 'Studio Esempio Srl' },
    { id: '4', tipo: 'carta', banca: 'Fineco', nome: 'Mastercard', ultime4: '4821' },
  ];
  assert.deepEqual(contiPerBanca(voci).map((g) => [g.banca, g.societa, g.conti.map((c) => c.id)]), [['Fineco', false, ['1']], ['Intesa Sanpaolo', false, ['2']], ['Studio Esempio Srl', true, ['3']]]);
  assert.deepEqual(cerca(voci, 'intesa').map((v) => v.id), ['2', '3']);
  assert.deepEqual(cerca(voci, '4821').map((v) => v.id), ['4']);
  assert.deepEqual(cerca(voci, 'X054 2811').map((v) => v.id), ['2'], 'IBAN cercato con gli spazi');
  assert.equal(sigla('Intesa Sanpaolo'), 'IS');
  assert.equal(coloreDi({ banca: 'Fineco' }), coloreDi({ banca: 'fineco' }), 'stessa banca, stesso colore');
  assert.equal(coloreDi({ banca: 'Fineco', colore: 'oro' }), 'oro');
});

test('testi da copiare: bonifico e dati per pagare online', () => {
  assert.equal(testoBonifico({ banca: 'Intesa Sanpaolo', intestatario: 'Luca Esempio', iban: IBAN, bic: 'BCITITMM', filiale: 'Torino 12' }),
    'Intestatario: Luca Esempio\nIBAN: IT60 X054 2811 1010 0000 0123 456\nBIC/SWIFT: BCITITMM\nBanca: Intesa Sanpaolo, Torino 12');
  assert.equal(testoPagamento({ scadenza: '2027-01-31', intestatario: 'Luca Esempio' }, '5412 7534 0091 4821'), 'Numero: 5412 7534 0091 4821\nScadenza: 01/27\nTitolare: LUCA ESEMPIO');
  assert.equal(numeroLeggibile('5412753400914821'), '5412 7534 0091 4821');
});

test('codici: modello per carta e conto, campi vuoti tolti', () => {
  assert.deepEqual(campiDaModificare('carta', null).map((c) => [c.etichetta, c.coperto]), [['Numero carta', false], ['CVV', false], ['PIN', true], ['Password acquisti online (3D Secure)', true]]);
  const m = campiDaModificare('conto', { campi: [{ etichetta: 'Codice cliente', valore: '123', coperto: false }, { etichetta: 'Token', valore: 'x', coperto: true }] });
  assert.equal(m[0].valore, '123'); assert.equal(m[1].etichetta, 'Token'); assert.ok(m.some((c) => c.etichetta === 'PIN di accesso'));
  assert.deepEqual(codiciPuliti([{ etichetta: ' CVV ', valore: ' 317 ' }, { etichetta: 'PIN', valore: '' }, { etichetta: '', valore: 'x' }]), { campi: [{ etichetta: 'CVV', valore: '317', coperto: false }] });
});

test('Cassaforte: cifra e decifra, password sbagliata rifiutata, blocco legato alla sua voce', async () => {
  const { chiave, valore } = await preparaCassaforte('password di prova lunga', 1000);
  assert.deepEqual(Object.keys(valore).sort(), ['chiave', 'giri', 'impronte', 'sale', 'v']);
  assert.deepEqual(Object.keys(valore.chiave).sort(), ['cipher', 'iv']);
  const blocco = await cifra(chiave, 'v1', { campi: [{ etichetta: 'CVV', valore: '317' }] });
  assert.deepEqual(Object.keys(blocco).sort(), ['cipher', 'iv', 'v'], 'solo i campi ammessi dal vincolo del database');
  assert.doesNotMatch(JSON.stringify(blocco), /317|CVV/, 'nessun codice in chiaro');
  const riaperta = await apriCassaforte(valore, 'password di prova lunga');
  assert.equal((await decifra(riaperta.chiave, 'v1', blocco)).campi[0].valore, '317');
  await assert.rejects(apriCassaforte(valore, 'password sbagliata!!'), /non corretta/);
  await assert.rejects(decifra(riaperta.chiave, 'v2', blocco), /non leggibili/, 'spostato su un\'altra voce non si apre');
  await assert.rejects(preparaCassaforte('corta', 1000), /almeno 12/);
});

test('Cassaforte: salvare i codici della carta manda solo il blocco cifrato e le ultime 4 cifre', async () => {
  const { chiave } = await preparaCassaforte('password di prova lunga', 1000);
  const inviati = [];
  const db = { from: (t) => ({ update: (patch) => { inviati.push({ t, patch }); return { eq: () => ({ select: () => ({ single: async () => ({ data: { id: 'c1', ...patch }, error: null }) }) }) }; } }) };
  const { riga, codici } = await salvaCodici(db, chiave, { id: 'c1', tipo: 'carta' }, [{ etichetta: 'Numero carta', valore: '5412 7534 0091 4821' }, { etichetta: 'PIN', valore: '4092', coperto: true }, { etichetta: 'CVV', valore: '' }]);
  assert.equal(inviati.length, 1); assert.equal(inviati[0].t, 'banche');
  assert.deepEqual(Object.keys(inviati[0].patch).sort(), ['cassaforte', 'ultime4']);
  assert.equal(inviati[0].patch.ultime4, '4821');
  assert.doesNotMatch(JSON.stringify(inviati), /5412|4092/, 'numero e PIN mai in chiaro');
  assert.equal(valoreCodice(codici, 'PIN'), '4092');
  assert.equal(valoreCodice(await leggiCodici(chiave, riga), 'Numero carta'), '5412 7534 0091 4821');
  const vuoto = await salvaCodici(db, chiave, { id: 'c1', tipo: 'conto' }, [{ etichetta: 'PIN', valore: '' }]);
  assert.equal(vuoto.riga.cassaforte, null, 'niente codici, niente blocco');
});

test('migrazione: tabella del proprietario, solo blocchi cifrati nella Cassaforte, niente anon', () => {
  const sql = readFileSync('supabase/archivio/migrations/20261128120000_banche.sql', 'utf8');
  assert.match(sql, /create table if not exists banche/);
  assert.match(sql, /alter table banche enable row level security/);
  assert.match(sql, /create policy proprietario on banche for all to authenticated\s+using \(\(select e_proprietario\(\)\)\) with check \(\(select e_proprietario\(\)\)\)/);
  assert.match(sql, /revoke all on banche from anon/);
  assert.match(sql, /\(cassaforte - array\['v', 'iv', 'cipher'\]\) = '\{\}'::jsonb/);
  assert.doesNotMatch(sql, /\b(cvv|pin)\s+text/i, 'nessuna colonna in chiaro per CVV o PIN');
  assert.doesNotMatch(sql, /drop table|delete from|truncate /i);
});

test('l\'app non manda mai i codici ad altri servizi e non li salva nel browser', () => {
  for (const f of ['personal/src/banche/AppBanche.jsx', 'personal/src/lib/banche.js', 'personal/src/lib/cassaforte.js']) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /localStorage|sessionStorage|indexedDB|console\.(log|info|debug)|fetch\(|esegui\(['"]chat|gemini|anthropic/i, f);
  }
});

test('Cassaforte: cambiare password non tocca i codici, la vecchia non apre più', async () => {
  const p = await preparaCassaforte('password di prova lunga', 1000);
  const blocco = await cifra(p.chiave, 'v1', { campi: [{ etichetta: 'PIN', valore: '4092' }] });
  const nuovo = await cambiaPassword(p.valore, p.grezza, 'altra password molto lunga', 1000);
  assert.notEqual(nuovo.sale, p.valore.sale);
  await assert.rejects(apriCassaforte(nuovo, 'password di prova lunga'), /non corretta/);
  const r = await apriCassaforte(nuovo, 'altra password molto lunga');
  assert.equal((await decifra(r.chiave, 'v1', blocco)).campi[0].valore, '4092', 'stesso blocco, nuova password');
  await assert.rejects(cambiaPassword(p.valore, null, 'altra password molto lunga'), /Apri prima/);
  await assert.rejects(cambiaPassword(p.valore, p.grezza, 'corta'), /almeno 12/);
});

test('Cassaforte: impronta (WebAuthn PRF) apre la stessa chiave; tolta non apre più', async () => {
  // Un finto telefono: il segreto PRF dipende da passkey e sale, come in un autenticatore vero.
  const passkey = new Uint8Array([7, 7, 7, 7]);
  const segreto = async (sale) => new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array([...passkey, ...sale])));
  const risposta = (prf) => ({ rawId: passkey.buffer, getClientExtensionResults: () => ({ prf }) });
  const telefono = {
    create: async ({ publicKey }) => { assert.equal(publicKey.authenticatorSelection.userVerification, 'required'); return risposta({ enabled: true, results: { first: await segreto(publicKey.extensions.prf.eval.first) } }); },
    get: async ({ publicKey }) => { const [[, v]] = Object.entries(publicKey.extensions.prf.evalByCredential); return risposta({ results: { first: await segreto(v.first) } }); },
  };
  const p = await preparaCassaforte('password di prova lunga', 1000);
  const blocco = await cifra(p.chiave, 'v1', { campi: [{ etichetta: 'CVV', valore: '317' }] });
  const conImpronta = await attivaImpronta(p.valore, p.grezza, 'Telefono di prova', telefono);
  assert.equal(conImpronta.impronte.length, 1);
  assert.deepEqual(Object.keys(conImpronta.impronte[0]).sort(), ['cipher', 'creata_il', 'id', 'iv', 'nome', 'sale']);
  const r = await apriConImpronta(conImpronta, telefono);
  assert.equal((await decifra(r.chiave, 'v1', blocco)).campi[0].valore, '317');
  const dopo = await cambiaPassword(conImpronta, r.grezza, 'altra password molto lunga', 1000);
  assert.equal(dopo.impronte.length, 1, 'cambiare password lascia le impronte');
  await assert.rejects(apriConImpronta(togliImpronta(dopo, conImpronta.impronte[0].id), telefono), /Nessuna impronta/);
  const senzaPrf = { create: async () => risposta({ enabled: false }) };
  await assert.rejects(attivaImpronta(p.valore, p.grezza, 'x', senzaPrf), /non permette/);
  const altro = { ...telefono, get: async (o) => { const x = await telefono.get(o); return { ...x, getClientExtensionResults: () => ({ prf: { results: { first: new Uint8Array(32) } } }) }; } };
  await assert.rejects(apriConImpronta(conImpronta, altro), /non valida/);
});

test('Cassaforte: salvataggio con controllo di versione (altro dispositivo = si ferma)', async () => {
  const chiamate = [];
  const db = (risultato) => ({ from: () => ({ update: (riga) => { chiamate.push(riga); const q = { eq: (k, v) => { chiamate.push([k, v]); return q; }, select: () => ({ maybeSingle: async () => risultato }) }; return q; } }) });
  const salvato = await salvaCassaforte(db({ data: { aggiornato_il: 'T2' }, error: null }), { v: 2, sale: 's', aggiornato_il: 'T1' });
  assert.equal(salvato.aggiornato_il, 'T2');
  assert.ok(!('aggiornato_il' in chiamate[0].valore), 'la data non entra nel valore');
  assert.deepEqual(chiamate.slice(1), [['chiave', 'personal:banche-cassaforte'], ['aggiornato_il', 'T1']]);
  await assert.rejects(salvaCassaforte(db({ data: null, error: null }), { v: 2, aggiornato_il: 'T1' }), /altro dispositivo/);
});

test('Da fare: un promemoria per carta e scadenza, solo per quelle vicine o scadute', async () => {
  const voci = [{ id: 'k1', tipo: 'carta', banca: 'Banca Esempio', nome: 'Carta', ultime4: '4821', scadenza: '2026-12-31' },
    { id: 'k2', tipo: 'carta', banca: 'Banca Esempio', nome: 'Vecchia', scadenza: '2026-10-31' }, { id: 'k3', tipo: 'carta', banca: 'B', nome: 'Lontana', scadenza: '2029-01-31' }, { id: 'c1', tipo: 'conto', banca: 'B', nome: 'Conto' }];
  const r = promemoriaCarte(voci, OGGI);
  assert.deepEqual(r.map((x) => [x.origine, x.priorita, x.categoria]), [['banche:k2:2026-10-31', 'alta', 'soldi'], ['banche:k1:2026-12-31', 'media', 'soldi']]);
  assert.equal(r[1].titolo, 'Carta in scadenza: Carta •••• 4821');
  assert.equal(r[0].titolo, 'Carta scaduta: Vecchia');
  assert.equal(r[1].scadenza, '2026-12-31');
  const chiamate = [];
  const db = { from: (t) => ({
    upsert: (righe, o) => { chiamate.push([t, righe.length, o]); return { select: async () => ({ data: righe, error: null }) }; },
    select: (cols) => { chiamate.push([t, cols]); const q = { eq: () => q, is: () => q, not: async () => ({ data: voci.filter((v) => v.tipo === 'carta'), error: null }) }; return q; },
  }) };
  await sincronizzaScadenzeCarte(db, OGGI);
  assert.deepEqual(chiamate, [['banche', 'id, tipo, banca, nome, ultime4, scadenza'], ['promemoria_azioni', 2, { onConflict: 'origine', ignoreDuplicates: true }]], 'mai la Cassaforte, mai doppioni');
  assert.deepEqual(await scadenzeInDaFare(db, [], OGGI), [], 'niente da scrivere');
  const sql = readFileSync('supabase/archivio/migrations/20261128130000_banche_da_fare.sql', 'utf8');
  assert.match(sql, /add column if not exists origine text/);
  assert.match(sql, /unique \(origine\)/);
  assert.doesNotMatch(sql, /drop |delete from|truncate /i);
});

test('I miei dati: i conti della scheda da Banche, IBAN messo nel primo campo vuoto', () => {
  const conti = [{ id: '1', banca: 'Banca A', nome: 'Personale', intestatario: 'Persona Esempio', iban: IBAN },
    { id: '2', banca: 'Banca B', nome: 'Aziendale', intestatario: 'Società Esempio S.r.l.', societa: true, iban: 'IT87C0306909606100000098765' },
    { id: '3', banca: 'Banca C', nome: 'Senza nome', iban: 'IT02L0301503200000003456789' }, { id: '4', banca: 'D', nome: 'Senza IBAN', intestatario: 'Persona Esempio' }];
  const persona = { tipo: 'persona', nome: 'Persona Esempio', campi: [{ gruppo: 'banca', etichetta: 'IBAN', valore: '' }] };
  const societa = { tipo: 'societa', nome: 'Società Esempio', campi: [{ gruppo: 'fatturazione', etichetta: 'Ragione sociale', valore: 'Società Esempio Srl' }] };
  assert.deepEqual(contiDellaScheda(conti, persona).map((c) => c.id), ['1', '3']);
  assert.deepEqual(contiDellaScheda(conti, societa).map((c) => c.id), ['2']);
  assert.deepEqual(campiConIban(persona.campi, conti[0]), [{ gruppo: 'banca', etichetta: 'IBAN', valore: 'IT60 X054 2811 1010 0000 0123 456' }]);
  const pieni = campiConIban(campiConIban(persona.campi, conti[0]), conti[2]);
  assert.equal(pieni.length, 2); assert.deepEqual(pieni[1], { gruppo: 'banca', etichetta: 'IBAN Banca C', valore: 'IT02 L030 1503 2000 0000 3456 789' });
  assert.equal(campiConIban(pieni, conti[0]), pieni, 'già presente: non si ripete');
});
