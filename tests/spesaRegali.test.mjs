// SPESA-REGALI (PO 2026-11-28): lista della spesa da spuntare e idee regalo per persona (anche «io»).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  campiPersona, campiVoce, coloreNuovo, COLORI, euro, iniziale, nomeCartella, ordinaPersone, ordinaSpesa, prezzo, riepilogoPersona, statoVoce, testoConta,
  testoSpesa, togliSpuntati, daSmistare, pulisciLette, leggiRegaliDaFoto, importo, totali, cambioStato, statoDi, linkValido, eliminaRegalo,
} from '../personal/src/lib/liste.js';
import { appCosaDaIndirizzo, indirizzoAppCosa } from '../personal/src/lib/appCose.js';
import { AGGIUNTE } from '../personal/src/lib/barra.js';
import { idIconaColore } from '../personal/src/lib/iconeColore.js';

const PERSONE = [
  { id: 'io', nome: 'Io', io: true, ordine: 0 },
  { id: 'm', nome: 'Martina', ordine: 1, colore: COLORI[1] },
  { id: 'g', nome: 'Giulia', ordine: 0, colore: COLORI[0] },
];
const VOCI = [
  { id: 1, lista: 'regali', persona_id: 'g', testo: 'Sciarpa', prezzo: 35, preso: false },
  { id: 2, lista: 'regali', persona_id: 'g', testo: 'Profumo', prezzo: 60, preso: true },
  { id: 3, lista: 'regali', persona_id: 'g', testo: 'Libro', prezzo: null, preso: false },
  { id: 4, lista: 'regali', persona_id: 'io', testo: 'Zaino', prezzo: 90, preso: false },
];

test('spesa: prima le cose da prendere nell’ordine scritto, poi quelle nel carrello; testo da condividere', () => {
  const s = [
    { id: 'a', testo: 'Pane', preso: true, creato_il: '2026-11-28T08:00:00Z' },
    { id: 'b', testo: 'Latte', quantita: '2 l', preso: false, creato_il: '2026-11-28T09:00:00Z' },
    { id: 'c', testo: 'Mele', preso: false, creato_il: '2026-11-28T07:00:00Z' },
  ];
  assert.deepEqual(ordinaSpesa(s).map((v) => v.id), ['c', 'b', 'a']);
  assert.equal(testoSpesa(s), 'Lista della spesa\n- Mele\n- Latte (2 l)');
  assert.equal(testoSpesa([{ testo: 'Pane', preso: true }]), '');
});

test('persone: gli altri per ordine e nome, «io» per ultimo; colori in giro; iniziale', () => {
  assert.deepEqual(ordinaPersone(PERSONE).map((p) => p.id), ['g', 'm', 'io']);
  assert.equal(coloreNuovo(PERSONE), COLORI[2]);
  assert.equal(coloreNuovo([]), COLORI[0]);
  assert.equal(iniziale('  giulia '), 'G');
  assert.equal(iniziale(''), '?');
  assert.equal(nomeCartella(PERSONE[0]), 'Io (desideri)');
  assert.equal(nomeCartella(PERSONE[2]), 'Giulia');
});

test('regali: riepilogo per persona, stato Idea / Vorrei / Ordinato', () => {
  const g = PERSONE[2], io = PERSONE[0];
  assert.deepEqual(riepilogoPersona(g, VOCI), { n: 3, presi: 1, spesi: 60, totale: 95, senzaPrezzo: 1, mancano: 2 });
  assert.equal(testoConta(g, riepilogoPersona(g, VOCI)), '1/3 presi');
  assert.equal(testoConta(io, riepilogoPersona(io, VOCI)), '1 desiderio');
  assert.equal(statoVoce(VOCI[0], g), 'Idea');
  assert.equal(statoVoce(VOCI[3], io), 'Vorrei');
  assert.equal(statoVoce(VOCI[1], g), 'Ordinato');
  assert.equal(statoVoce({ ...VOCI[1], stato: 'arrivato' }, g), 'Arrivato');
});

test('prezzo scritto in italiano o con l’euro', () => {
  assert.equal(prezzo('35'), 35);
  assert.equal(prezzo('35,50'), 35.5);
  assert.equal(prezzo('€ 1.234,5'), 1234.5);
  assert.equal(prezzo('12.9'), 12.9);
  assert.equal(prezzo(''), null);
  assert.equal(prezzo('abc'), null);
  assert.equal(prezzo(-3), null);
  assert.match(euro(35), /35/);
});

test('campi: testo pulito, regalo senza persona rifiutato, spesa senza persona', () => {
  assert.deepEqual(campiVoce({ lista: 'spesa', testo: '  latte   intero ', persona_id: 'x' }), { lista: 'spesa', testo: 'latte intero', persona_id: null });
  assert.deepEqual(campiVoce({ lista: 'regali', testo: 'Libro', negozio: ' Amazon ' }), { lista: 'regali', testo: 'Libro', negozio: 'Amazon' }); // fase 2: Da smistare
  assert.throws(() => campiVoce({ lista: 'spesa', testo: '   ' }), /Scrivi/);
  assert.throws(() => campiVoce({ lista: 'altro', testo: 'x' }), /Lista/);
  assert.deepEqual(campiVoce({ prezzo: '20,00', preso: 1 }), { prezzo: 20, preso: true });
  assert.deepEqual(campiPersona({ nome: ' Mamma ', colore: 'rosso' }), { nome: 'Mamma', colore: COLORI[0] });
  assert.throws(() => campiPersona({ nome: '' }), /nome/);
});

test('«Togli spuntati» archivia solo le righe della spesa già prese, mai cancella', async () => {
  const chiamate = [];
  const q = { update: (x) => { chiamate.push(['update', x]); return q; }, in: (...a) => { chiamate.push(['in', ...a]); return q; }, eq: (...a) => { chiamate.push(['eq', ...a]); return q; },
    select: () => Promise.resolve({ data: [{ id: 1 }], error: null }), delete: () => { throw new Error('mai delete'); } };
  const db = { from: (t) => { chiamate.push(['from', t]); return q; } };
  assert.deepEqual(await togliSpuntati(db, []), []);
  assert.equal(chiamate.length, 0);
  await togliSpuntati(db, [1, 2]);
  assert.deepEqual(chiamate[0], ['from', 'liste_voci']);
  assert.ok(chiamate[1][1].archiviato_il);
  assert.deepEqual(chiamate.slice(2), [['in', 'id', [1, 2]], ['eq', 'lista', 'spesa'], ['eq', 'preso', true]]);
});

test('migrazione: tabelle del proprietario, solo aggiunte, nessuna cancellazione né dato vero', () => {
  const sql = readFileSync('supabase/archivio/migrations/20261128100000_spesa_regali.sql', 'utf8');
  const codice = sql.split('\n').filter((r) => !r.trim().startsWith('--')).join('\n');
  for (const t of ['regali_persone', 'liste_voci']) {
    assert.match(codice, new RegExp(`create table if not exists ${t}`));
    assert.match(codice, new RegExp(`alter table ${t} enable row level security`));
    assert.match(codice, new RegExp(`create policy proprietario on ${t} for all to authenticated\\s+using \\(\\(select e_proprietario\\(\\)\\)\\) with check \\(\\(select e_proprietario\\(\\)\\)\\)`));
  }
  assert.match(codice, /revoke all on regali_persone, liste_voci from anon/);
  assert.doesNotMatch(codice, /\b(drop table|delete from|insert into|alter table \w+ drop)\b|^\s*truncate/im);
  assert.match(codice, /on delete restrict/);
});

test('app: in Start, Home del telefono, finestra e app a sé /poliedron/liste/', () => {
  assert.ok(AGGIUNTE.some((a) => a.id === 'liste' && a.azione.apri.tipo === 'liste'));
  for (const id of ['liste', 'listaSpesa', 'regali']) assert.equal(idIconaColore(id), id);
  assert.match(readFileSync('personal/src/sezioni/altro/HomeTelefono.jsx', 'utf8'), /\['liste', 'Spesa e regali', 'liste', \{ apri: 'liste' \}\]/);
  assert.match(readFileSync('personal/src/IconeFinestre.jsx', 'utf8'), /liste: 'liste'/);
  assert.equal(appCosaDaIndirizzo('/poliedron/liste/'), 'liste');
  assert.equal(appCosaDaIndirizzo('/liste'), 'liste');
  assert.equal(indirizzoAppCosa('liste', { hostname: 'personal.poliedrasoft.it' }), '/liste/');
  const app = readFileSync('personal/src/liste/AppListe.jsx', 'utf8') + readFileSync('personal/src/lib/liste.js', 'utf8');
  // L'unica cancellazione: eliminaRegalo (solo righe dei regali), chiamata dall'app con «Annulla» prima.
  assert.equal((app.match(/\.delete\(/g) || []).length, 1);
  assert.match(app, /delete\(\)\.eq\('id', id\)\.eq\('lista', 'regali'\)/);
});

test('fase 2: Da smistare = idee regalo senza persona', () => {
  const v = [...VOCI, { id: 9, lista: 'regali', persona_id: null, testo: 'Kindle' }, { id: 10, lista: 'spesa', persona_id: null, testo: 'Pane' }];
  assert.deepEqual(daSmistare(v).map((x) => x.id), [9]);
});

test('fase 2: articoli letti dalle foto puliti, senza doppioni, prezzo e quantità', () => {
  const r = pulisciLette([
    { nome: '  Kindle  16 GB ', prezzo: 124.99, quantita: 1, negozio: 'Amazon', spuntato: true },
    { nome: 'kindle 16 gb', prezzo: 124.99 },
    { nome: 'Echo Show 5', prezzo: '64,99', quantita: 2, spuntato: false },
    { nome: '', prezzo: 3 },
  ]);
  assert.deepEqual(r, [
    { testo: 'Kindle 16 GB', prezzo: 124.99, quantita: null, negozio: 'Amazon', scelta: true, titolo: null, immagine: null, riquadro: null },
    { testo: 'Echo Show 5', prezzo: 64.99, quantita: '2', negozio: null, scelta: false, titolo: null, immagine: null, riquadro: null },
  ]);
  assert.deepEqual(pulisciLette(null), []);
});

test('fase 2: le foto vanno allo script con l’azione regali_da_foto; script vecchio → messaggio chiaro', async () => {
  let inviato;
  const ok = async (url, o) => { inviato = { url, body: JSON.parse(o.body) }; return { json: async () => ({ ok: true, voci: [{ nome: 'Lampada', prezzo: 22.89 }] }) }; };
  const r = await leggiRegaliDaFoto({ token: 't', url: 'https://script', immagini: [{ mime: 'image/jpeg', dati: 'AAA', nome: 'x' }] }, ok);
  assert.equal(inviato.body.azione, 'regali_da_foto');
  assert.deepEqual(inviato.body.immagini, [{ mime: 'image/jpeg', dati: 'AAA' }]);
  assert.equal(r[0].testo, 'Lampada');
  const vecchio = async () => ({ json: async () => ({ ok: false, errore: 'File mancante' }) });
  await assert.rejects(leggiRegaliDaFoto({ token: 't', url: 'u', immagini: [{ mime: 'image/jpeg', dati: 'A' }] }, vecchio), /va aggiornato/);
  await assert.rejects(leggiRegaliDaFoto({ token: '', url: 'u', immagini: [] }), /Sessione/);
});

test('fase 2: migrazione allarga solo il vincolo (spesa mai con persona), nessun dato toccato', () => {
  const sql = readFileSync('supabase/archivio/migrations/20261129100000_regali_da_smistare.sql', 'utf8');
  const codice = sql.split('\n').filter((r) => !r.trim().startsWith('--')).join('\n');
  assert.match(codice, /check \(lista = 'regali' or persona_id is null\)/);
  assert.match(codice, /add column if not exists negozio/);
  assert.doesNotMatch(codice, /\b(drop table|drop column|delete from|insert into|update liste_voci)\b/i);
});

test('fase 2: lo script legge le foto solo nell’azione regali_da_foto, senza Drive né archivio', () => {
  const gs = readFileSync('poliedron/archivio/Code.gs', 'utf8');
  assert.match(gs, /if \(req\.azione === 'regali_da_foto'\) return rispostaJson_\(regaliDaFoto_\(req\)\);/);
  const fn = gs.slice(gs.indexOf('function regaliDaFoto_('));
  const corpo = fn.slice(0, fn.indexOf('\n}\n'));
  assert.doesNotMatch(corpo, /DriveApp|registra_documento|sb_\(/);
  assert.match(corpo, /REGALI_FOTO_MAX/);
});

test('fase 3: totale = prezzo × quantità, senza prezzo contati a parte', () => {
  assert.equal(importo({ prezzo: 64.99, quantita: '2' }), 129.98);
  assert.equal(importo({ prezzo: 10, quantita: null }), 10);
  assert.equal(importo({ prezzo: null }), 0);
  assert.deepEqual(totali([{ prezzo: 64.99, quantita: '2', preso: true }, { prezzo: 10 }, { prezzo: null }]), { n: 3, presi: 1, spesi: 129.98, totale: 139.98, senzaPrezzo: 1 });
});

test('fase 3: stato idea → ordinato → arrivato → regalato con le date', () => {
  assert.equal(statoDi({ preso: true }), 'ordinato');
  assert.equal(statoDi({ preso: false }), 'idea');
  assert.equal(statoDi({ stato: 'regalato', preso: true }), 'regalato');
  const o = cambioStato({}, 'ordinato');
  assert.equal(o.preso, true); assert.match(o.ordinato_il, /^\d{4}-\d{2}-\d{2}$/); assert.equal(o.arrivato_il, undefined);
  const a = cambioStato({ ordinato_il: '2026-11-20' }, 'arrivato');
  assert.equal(a.ordinato_il, undefined); assert.match(a.arrivato_il, /^\d{4}/);
  assert.deepEqual(cambioStato({ ordinato_il: '2026-11-20' }, 'idea'), { stato: 'idea', preso: false, ordinato_il: null, arrivato_il: null });
});

test('fase 3: campi della scheda puliti (titolo, link, foto, stato)', () => {
  assert.deepEqual(campiVoce({ stato: 'arrivato' }), { stato: 'arrivato', preso: true });
  assert.deepEqual(campiVoce({ stato: 'boh' }), { stato: null });
  assert.equal(campiVoce({ titolo: '  Coperta   Stranger Things  ' }).titolo, 'Coperta Stranger Things');
  assert.equal(linkValido('amazon.it/dp/123'), 'https://amazon.it/dp/123');
  assert.equal(linkValido('non un link'), null);
  assert.equal(campiVoce({ foto: 'data:image/jpeg;base64,AAAA' }).foto, 'data:image/jpeg;base64,AAAA');
  assert.equal(campiVoce({ foto: 'javascript:alert(1)' }).foto, null);
  assert.equal(campiVoce({ ordinato_il: '2026-11-29', arrivato_il: 'ieri' }).arrivato_il, null);
});

test('fase 3: eliminaRegalo cancella solo una riga dei regali', async () => {
  const chiamate = [];
  const q = { delete: () => { chiamate.push('delete'); return q; }, eq: (...a) => { chiamate.push(a); return q; }, select: () => Promise.resolve({ data: [{ id: 'x' }], error: null }) };
  await eliminaRegalo({ from: (t) => { chiamate.push(t); return q; } }, 'x');
  assert.deepEqual(chiamate, ['liste_voci', 'delete', ['id', 'x'], ['lista', 'regali']]);
  await assert.rejects(eliminaRegalo({}, ''), /mancante/);
});

test('fase 3: migrazione della scheda solo aggiunte', () => {
  const sql = readFileSync('supabase/archivio/migrations/20261129120000_regali_scheda.sql', 'utf8');
  const codice = sql.split('\n').filter((r) => !r.trim().startsWith('--')).join('\n');
  for (const c of ['stato', 'titolo', 'link', 'foto', 'ordinato_il', 'arrivato_il']) assert.match(codice, new RegExp(`add column if not exists ${c} `));
  assert.doesNotMatch(codice, /\b(drop|delete from|insert into|update)\b/i);
});

test('fase 3b: rileggere un carrello già inserito aggiorna i regali presenti (solo campi vuoti), non duplica', async () => {
  const { abbina, patchDaLetta, somiglianza } = await import('../personal/src/lib/liste.js');
  assert.ok(somiglianza('Coperta Stranger Things Mind Flayer', 'Stranger Things Mind Flayer Coperta super morbida') >= 0.6);
  const regali = [{ id: 'a', testo: 'Kindle 16 GB (ultimo modello)' }, { id: 'b', testo: 'Coperta Stranger Things Mind Flayer', foto: 'data:image/jpeg;base64,X' }];
  const r = abbina([{ testo: 'Amazon Kindle 16 GB' }, { testo: 'Coperta Stranger Things Mind Flayer' }, { testo: 'Cluedo Stranger Things' }], regali);
  assert.deepEqual(r.map((x) => x.aggiorna), ['a', 'b', null]);
  assert.deepEqual(patchDaLetta(regali[0], { titolo: 'Kindle completo', prezzo: 124.99, negozio: 'Amazon' }, 'data:image/jpeg;base64,Y'), { foto: 'data:image/jpeg;base64,Y', titolo: 'Kindle completo', prezzo: 124.99, negozio: 'Amazon' });
  assert.deepEqual(patchDaLetta(regali[1], {}, 'data:image/jpeg;base64,Z'), {}); // la foto già presente non si tocca
});

test('etichette: pulite, filtro e totali per etichetta (un regalo con due etichette conta in entrambe)', async () => {
  const { pulisciEtichette, filtraEtichetta, totaliPerEtichetta, alternaEtichetta, etichetteDisponibili, SENZA_ETICHETTA } = await import('../personal/src/lib/liste.js');
  assert.deepEqual(pulisciEtichette([' natale', 'Natale', 'compleanno', '']), ['Natale', 'Compleanno']);
  assert.deepEqual(campiVoce({ etichette: ['natale'] }), { etichette: ['Natale'] });
  const v = [{ id: 1, prezzo: 10, etichette: ['Natale'] }, { id: 2, prezzo: 5, quantita: '2', etichette: ['Natale', 'Compleanno'] }, { id: 3, prezzo: 3 }];
  assert.deepEqual(filtraEtichetta(v, 'natale').map((x) => x.id), [1, 2]);
  assert.deepEqual(filtraEtichetta(v, SENZA_ETICHETTA).map((x) => x.id), [3]);
  assert.equal(filtraEtichetta(v, null).length, 3);
  const t = Object.fromEntries(totaliPerEtichetta(v).map((x) => [x.etichetta, x.totale]));
  assert.deepEqual(t, { Natale: 20, Compleanno: 10, Altro: 0, [SENZA_ETICHETTA]: 3 });
  assert.deepEqual(alternaEtichetta(['Natale'], 'natale'), []);
  assert.deepEqual(alternaEtichetta(['Natale'], 'Festa mamma'), ['Natale', 'Festa mamma']);
  assert.deepEqual(etichetteDisponibili([{ etichette: ['Zio'] }, { etichette: ['Anniversario'] }]), ['Natale', 'Compleanno', 'Altro', 'Anniversario', 'Zio']);
});

test('etichette: migrazione solo aggiunta', () => {
  const sql = readFileSync('supabase/archivio/migrations/20261129140000_regali_etichette.sql', 'utf8');
  const codice = sql.split('\n').filter((r) => !r.trim().startsWith('--')).join('\n');
  assert.match(codice, /add column if not exists etichette text\[\] not null default '\{\}'/);
  assert.doesNotMatch(codice, /\b(drop|delete from|insert into|update)\b/i);
});
