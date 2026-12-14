// BIMBE-COMPLETA (PO 2026-12-14): colore e simbolo, spese condivise, documenti e visite delle bimbe, migration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  campiConScadenza, campiConSimbolo, cent, chiE, coloriPresi, documentiInScadenza, documentoPulito, effetto, mascheraNumero, miaScheda,
  percorsoFile, rigaPareggio, saldo, saluteInArrivo, segnoSimbolo, simboloDi, speseMese, spesaPulita, statoDocumento, testoQuota, testoSaldo,
  testoSaldoPer, totaliMese, visiteDi,
} from '../personal/src/lib/bimbeCasa.js';
import { campiCosa, daCompilare, nuovaCosa, testoCosa, campiDi } from '../personal/src/lib/mieCose.js';
import { coloreBimba } from '../personal/src/lib/bimbeScuola.js';

const read = (p) => readFileSync(p, 'utf8');
const ID_A = '11111111-1111-4111-8111-111111111111', ID_G = '22222222-2222-4222-8222-222222222222';
const bimba = (id, nome, colore) => ({ ...nuovaCosa('bimbe', 'bimba', nome), id, colore });

test('colore e simbolo: si salvano nella scheda, non sporcano dati, testo e «da compilare»', () => {
  const s = bimba(ID_A, 'Anna Rossi', 'viola');
  const prima = daCompilare(s);
  const campi = campiConSimbolo(s.campi, 'stella');
  assert.equal(simboloDi({ campi }), 'stella');
  assert.equal(segnoSimbolo('stella'), '★');
  assert.equal(daCompilare({ ...s, campi }), prima);
  assert.ok(!campiDi({ ...s, campi }, 'bimba').some((c) => c.tipo === 'simbolo'));
  assert.ok(!testoCosa({ ...s, campi }).includes('Simbolo'));
  const salvati = campiCosa({ campi, colore: 'arancio' }, 'bimbe');
  assert.equal(salvati.colore, 'arancio');
  assert.equal(salvati.campi.find((c) => c.tipo === 'simbolo').valore, 'stella');
  assert.equal(campiCosa({ colore: 'arancio' }, 'auto').colore, 'blu', 'le tinte nuove sono solo delle bimbe');
  assert.equal(campiCosa({ campi: [{ tipo: 'simbolo', valore: '<script>' }] }, 'bimbe').campi[0].valore, '');
  assert.equal(campiConSimbolo(campi, '').some((c) => c.tipo === 'simbolo'), false);
  assert.equal(coloreBimba({ colore: 'arancio' }), '#d0561b');
  const presi = coloriPresi([s, bimba(ID_G, 'Giulia', 'arancio')], ID_A);
  assert.equal(presi.get('arancio'), 'Giulia');
  assert.equal(presi.has('viola'), false);
});

test('chi è collegato: Luca, la mamma o una bimba (e la sua scheda)', () => {
  assert.deepEqual(chiE('proprietario', null), { chi: 'luca', nome: 'Luca' });
  assert.deepEqual(chiE('famiglia', { ruolo: 'adulto', nome: 'Monica' }), { chi: 'mamma', nome: 'Monica' });
  assert.equal(chiE('famiglia', { ruolo: 'bimba', nome: 'Anna' }).chi, 'bimba');
  assert.equal(chiE('famiglia', null).chi, 'mamma');
  const schede = [bimba(ID_A, 'Anna Rossi', 'viola'), bimba(ID_G, 'Giulia Rossi', 'arancio')];
  assert.equal(miaScheda(schede, { nome: 'giulia' }).id, ID_G);
  assert.equal(miaScheda(schede, { nome: '' }), null);
});

test('spese: importi in centesimi, metà modificabile, saldo cumulato e pareggio', () => {
  assert.equal(cent('59,90'), 5990); assert.equal(cent('1.234,50'), 123450); assert.equal(cent('120'), 12000); assert.equal(cent('12.5'), 1250); assert.equal(cent(''), null);
  const spese = [
    { id: 1, data: '2026-12-12', descrizione: 'Scarpe', bimba: ID_A, importo: 59.9, pagato_da: 'mamma', quota_luca: 50, tipo: 'spesa' },
    { id: 2, data: '2026-12-10', descrizione: 'Mensa', bimba: null, importo: 120, pagato_da: 'luca', quota_luca: 50, tipo: 'spesa' },
    { id: 3, data: '2026-12-05', descrizione: 'Libri', bimba: ID_G, importo: 43.2, pagato_da: 'mamma', quota_luca: 50, tipo: 'spesa' },
    { id: 4, data: '2026-12-01', descrizione: 'Nuoto', bimba: ID_G, importo: 210, pagato_da: 'luca', quota_luca: 60, tipo: 'spesa' },
    { id: 5, data: '2026-11-28', descrizione: 'Pediatra', bimba: ID_A, importo: 90, pagato_da: 'mamma', quota_luca: 50, tipo: 'spesa' },
    { id: 6, data: '2026-11-20', descrizione: 'Vecchia', bimba: null, importo: 999, pagato_da: 'luca', quota_luca: 50, tipo: 'spesa', archiviata_il: '2026-11-21' },
  ];
  assert.equal(effetto(spese[3]), 8400); // Luca paga 210, la mamma ne deve il 40%
  assert.equal(effetto(spese[0]), -2995);
  const nov = saldo(spese, '2026-11');
  assert.deepEqual(nov, { cent: -4500, chiDeve: 'luca', importo: 4500 }, 'l\'archiviata non conta');
  const dic = saldo(spese, '2026-12');
  // -4500 (nov) -2995 +6000 -2160 +8400 = 4745
  assert.deepEqual(dic, { cent: 4745, chiDeve: 'mamma', importo: 4745 });
  assert.equal(testoSaldo(dic), `${(47.45).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })} la mamma deve a Luca`);
  assert.match(testoSaldoPer(dic, 'mamma'), /^Devi .* a Luca$/);
  assert.match(testoSaldoPer(dic, 'luca'), /^La mamma ti deve /);
  assert.deepEqual(totaliMese(spese, '2026-12'), { luca: 33000, mamma: 10310 });
  assert.deepEqual(speseMese(spese, '2026-12', 'mie', 'mamma').map((r) => r.id), [1, 3]);
  assert.deepEqual(speseMese(spese, '2026-12', ID_G).map((r) => r.id), [3, 4]);
  const p = rigaPareggio(dic, '2026-12-14');
  assert.equal(p.tipo, 'pareggio'); assert.equal(p.pagato_da, 'mamma'); assert.equal(p.quota_luca, 100); assert.equal(p.importo, 47.45);
  assert.deepEqual(saldo([...spese, p], '2026-12'), { cent: 0, chiDeve: null, importo: 0 });
  const pl = rigaPareggio(nov, '2026-11-30');
  assert.equal(saldo([...spese.filter((r) => r.data < '2026-12-01'), pl], '2026-11').cent, 0);
  assert.throws(() => rigaPareggio({ chiDeve: null }), /pari/);
  assert.equal(testoQuota(spese[3]), '60 Luca / 40 mamma'); assert.equal(testoQuota(spese[0]), 'metà');
});

test('spese: controllo prima di salvare', () => {
  assert.deepEqual(spesaPulita({ descrizione: '  Corso  di nuoto ', importo: '210,00', data: '01/12/2026', pagato_da: 'luca', quota_luca: '60' }),
    { data: '2026-12-01', descrizione: 'Corso di nuoto', bimba: null, importo: 210, pagato_da: 'luca', quota_luca: 60, tipo: 'spesa', note: null });
  assert.equal(spesaPulita({ descrizione: 'x', importo: '5', data: '2026-12-01', pagato_da: 'altro', quota_luca: 250 }).pagato_da, 'luca');
  assert.equal(spesaPulita({ descrizione: 'x', importo: '5', data: '2026-12-01', quota_luca: 250 }).quota_luca, 100);
  assert.throws(() => spesaPulita({ descrizione: '', importo: '5', data: '2026-12-01' }), /Scrivi/);
  assert.throws(() => spesaPulita({ descrizione: 'x', importo: '0', data: '2026-12-01' }), /importo/);
  assert.throws(() => spesaPulita({ descrizione: 'x', importo: '5', data: 'ieri' }), /giorno/);
});

test('documenti: numero nascosto, scadenze, avviso entro 90 giorni e scadenza copiata nella scheda', () => {
  assert.equal(mascheraNumero('CA12345482'), 'CA •••• 482');
  assert.equal(mascheraNumero('123'), '••••');
  assert.equal(mascheraNumero(''), '');
  assert.equal(statoDocumento('2027-03-12', '2026-12-14').stato, 'presto');
  assert.equal(statoDocumento('2029-07-04', '2026-12-14').stato, 'valido');
  assert.equal(statoDocumento('2026-12-01', '2026-12-14').stato, 'scaduto');
  assert.equal(statoDocumento('', '2026-12-14'), null);
  const docs = [
    { id: 'a', genere: 'documento', tipo: "Carta d'identità", scadenza: '2027-03-12' },
    { id: 'b', genere: 'documento', tipo: 'Passaporto', scadenza: '2029-07-04' },
    { id: 'c', genere: 'visita', tipo: 'Pediatra', data: '2026-11-28', scadenza: '2026-12-20' },
    { id: 'd', genere: 'documento', tipo: 'Tessera', scadenza: '2026-12-01', archiviato_il: 'x' },
  ];
  assert.deepEqual(documentiInScadenza(docs, '2026-12-14').map((x) => x.d.id), ['a']);
  const s = bimba(ID_A, 'Anna', 'viola');
  const campi = campiConScadenza(s.campi, "Carta d'identità", '2027-03-12');
  assert.equal(campi.find((c) => c.etichetta === "Carta d'identità: scadenza").valore, '2027-03-12');
  assert.equal(campiConScadenza(campi, "Carta d'identità", '2027-03-12'), null, 'stessa data: niente da salvare');
  assert.equal(campiConScadenza(s.campi, 'Tessera sanitaria', '2027-03-12'), null);
});

test('documenti e visite: controllo prima di salvare, file solo della cartella della bimba', () => {
  const r = documentoPulito({ bimba: ID_A, genere: 'documento', tipo: "Carta d'identità", numero: ' CA 12345 ', scadenza: '12/03/2027',
    file: [{ path: `${ID_A}/x.jpg`, nome: 'f.jpg', mime: 'image/jpeg', lato: 'fronte' }, { path: `${ID_G}/y.jpg`, nome: 'altra' }, { path: '../z' }] });
  assert.equal(r.scadenza, '2027-03-12'); assert.equal(r.numero, 'CA 12345');
  assert.deepEqual(r.file, [{ path: `${ID_A}/x.jpg`, nome: 'f.jpg', mime: 'image/jpeg', lato: 'fronte' }]);
  assert.throws(() => documentoPulito({ genere: 'documento' }), /bimba/);
  assert.throws(() => documentoPulito({ bimba: ID_A, genere: 'visita' }), /giorno/);
  assert.throws(() => documentoPulito({ bimba: ID_A, scadenza: 'presto' }), /Scadenza/);
  assert.equal(documentoPulito({ bimba: ID_A, genere: 'strano' }).genere, 'documento');
  assert.match(percorsoFile(ID_A, 'application/pdf', () => 0.5), new RegExp(`^${ID_A}/[a-z0-9]+-[a-z0-9]+\\.pdf$`));
  assert.throws(() => percorsoFile('../altro', 'image/jpeg'), /Scheda/);
  assert.throws(() => percorsoFile(ID_A, 'text/html'), /foto e PDF/);
  const v = visiteDi([{ id: 1, genere: 'visita', bimba: ID_A, data: '2026-10-14' }, { id: 2, genere: 'visita', bimba: ID_A, data: '2026-11-28' }, { id: 3, genere: 'visita', bimba: ID_G, data: '2026-12-01' }], ID_A);
  assert.deepEqual(v.map((x) => x.id), [2, 1]);
});

test('salute: in arrivo dalle scadenze della scheda e dalle visite in agenda', () => {
  const s = bimba(ID_G, 'Giulia', 'arancio');
  s.campi = s.campi.map((c) => (c.etichetta === 'Prossimo vaccino' ? { ...c, valore: '2026-12-23' } : c.etichetta === 'Controllo dentista' ? { ...c, valore: '2027-06-01' } : c));
  s.registro = [{ id: 'abcd1234', data: '2026-12-18', voce: 'Pediatra', ora: '15:00' }, { id: 'abcd1235', data: '2026-12-16', voce: 'Verifica' }];
  const x = saluteInArrivo([s], '2026-12-14');
  assert.deepEqual(x.map((y) => [y.titolo, y.giorni]), [['Pediatra', 4], ['vaccino', 9]]);
});

test('migration: tabelle con RLS, nessuna cancellazione, file solo nelle cartelle delle schede bimbe', () => {
  const sql = read('supabase/archivio/migrations/20261214180000_bimbe_completa.sql');
  for (const t of ['bimbe_spese', 'bimbe_documenti']) {
    assert.match(sql, new RegExp(`alter table ${t} enable row level security`));
    assert.match(sql, new RegExp(`revoke delete, truncate, references, trigger on ${t} from authenticated`));
    assert.match(sql, new RegExp(`revoke all on ${t} from anon`));
  }
  assert.match(sql, /policy famiglia_adulto on bimbe_spese[\s\S]*?i\.ruolo = 'adulto'/, 'le bimbe non vedono le spese');
  assert.match(sql, /policy famiglia on bimbe_documenti[\s\S]*?scheda_bimbe\(bimba\)/);
  assert.match(sql, /'bimbe', 'bimbe', false, 10485760/, 'bucket privato, 10 MB');
  assert.match(sql, /bimbe_file_leggi on storage\.objects for select/);
  assert.match(sql, /bimbe_file_carica on storage\.objects for insert/);
  assert.doesNotMatch(sql, /on storage\.objects for (update|delete|all)/i, 'i file non si cambiano né si cancellano');
  const codice = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
  assert.doesNotMatch(codice, /drop (policy|table|function)/i);
  assert.doesNotMatch(codice, /policy \w+ on (mie_cose|documenti|famiglia_accessi)\b/i, 'le policy esistenti non cambiano');
  assert.match(codice, /scheda_bimbe\(p uuid\)[\s\S]*?ambito = 'bimbe' and c\.archiviata_il is null/);
});

test('app: Bimbe apre la casa delle bimbe, in Personal e da sola; la famiglia vede le sue parti', () => {
  const sez = read('personal/src/sezioni/bimbe/index.jsx');
  assert.match(sez, /BimbeCasa/);
  assert.match(read('personal/src/cose/AppSola.jsx'), /id === 'bimbe' \? <BimbeCasa/);
  const casa = read('personal/src/cose/BimbeCasa.jsx');
  assert.match(casa, /adulto \|\| p !== 'spese'/, 'niente spese per le bimbe');
  assert.doesNotMatch(read('personal/src/cose/BimbeDocumenti.jsx'), /\.remove\(|delete\(/, 'nessuna cancellazione di file');
});
