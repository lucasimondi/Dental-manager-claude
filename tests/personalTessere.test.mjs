// IDENTITA-TESSERE (PO 2026-12-11): tessere raggruppate e ordinate, dati da copiare, scheda e «togli».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tipoTessera, raggruppaTessere, ordinaTessere, campiCopiabili, dataItaliana, etichettaCampo } from '../personal/src/lib/tessere.js';

const leggi = (p) => readFileSync(new URL(`../personal/src/${p}`, import.meta.url), 'utf8');
const voce = (id, persona, categoria, scadenza, creato = '2026-01-01') => ({ id, _persona: persona, categoria, nomeCategoria: null, titolo: id, creato_il: creato, avviso: scadenza ? { data: scadenza } : null });

test('tipo della tessera da categoria, nome o titolo', () => {
  assert.equal(tipoTessera({ categoria: 'carta_identita' }), 'ci');
  assert.equal(tipoTessera({ titolo: 'CIE Anna' }), 'ci');
  assert.equal(tipoTessera({ nomeCategoria: 'Patente' }), 'patente');
  assert.equal(tipoTessera({ categoria: 'passaporto' }), 'passaporto');
  assert.equal(tipoTessera({ titolo: 'Tessera sanitaria Bruno' }), 'cf');
  assert.equal(tipoTessera({ titolo: 'Tesserino palestra' }), 'altro');
});

test('una tessera per persona e tipo: resta la scadenza più lontana, le altre sono copie', () => {
  const g = raggruppaTessere([
    voce('vecchia', 'Anna', 'carta_identita', '2025-01-10'),
    voce('nuova', 'Anna', 'carta_identita', '2031-11-15'),
    voce('retro', 'Anna', 'carta_identita', null, '2026-05-01'),
    voce('bruno', 'Bruno', 'carta_identita', '2030-01-01'),
    voce('x1', 'Anna', null, null), voce('x2', 'Anna', null, null),
  ]);
  const anna = g.find((t) => t._persona === 'Anna' && t.tipo === 'ci');
  assert.equal(anna.id, 'nuova');
  assert.deepEqual(anna.copie.map((c) => c.id), ['vecchia', 'retro']);
  assert.equal(g.filter((t) => t.tipo === 'altro').length, 2, '«altro» non si unisce');
  assert.equal(g.length, 4);
});

test('ordine fisso: persona come in Impostazioni, poi carta, patente, passaporto, codice fiscale, altro', () => {
  const t = raggruppaTessere([voce('cf', 'Anna', 'codice_fiscale', null), voce('pass', 'Anna', 'passaporto', null), voce('b', 'Bruno', 'patente', null), voce('ci', 'Anna', 'carta_identita', null), voce('pat', 'Anna', 'patente', null), voce('alt', 'Anna', null, null)]);
  assert.deepEqual(ordinaTessere(t, ['Anna', 'Bruno']).map((x) => x.id), ['ci', 'pat', 'pass', 'cf', 'alt', 'b']);
});

test('dati da copiare: niente PIN/PUK/password, date italiane, ordine utile', () => {
  const c = campiCopiabili({ dati_estratti: { comune_rilascio: 'Torino', 'numero documento': 'CA12345AB', pin: '1234', PUK: '9999', password_spid: 'x', scadenza_documento: '2031-11-15', data_di_nascita: '1990-02-03', vuoto: '', oggetto: { a: 1 } } });
  assert.deepEqual(c.map((x) => x.etichetta), ['Numero documento', 'Data di nascita', 'Comune rilascio', 'Scadenza documento']);
  assert.equal(c.find((x) => x.etichetta === 'Data di nascita').valore, '03/02/1990');
  assert.equal(dataItaliana('2031-11-15'), '15/11/2031');
  assert.equal(dataItaliana('15 nov'), '15 nov');
  assert.equal(etichettaCampo('codice_fiscale'), 'Codice fiscale');
  assert.deepEqual(campiCopiabili({}), []);
});

test('togliere da Identità archivia (Documenti vecchi), non cancella; si può annullare', () => {
  for (const f of ['sezioni/documenti/Identita.jsx', 'sezioni/documenti/Tessera.jsx']) {
    const src = leggi(f);
    assert.match(src, /archiviaPersonale\(archivioDb, [a-z]+, true\)/, f);
    assert.match(src, /etichetta: 'Annulla'/, f);
    assert.match(src, /archiviaPersonale\(archivioDb, [a-z]+, false\)/, f);
    assert.doesNotMatch(src, /eliminaDocumento|cestinaSuDrive|\.delete\(/, f);
  }
});

test('scheda: documento intero, dati copiabili, PIN e PUK con la cifratura di sempre', () => {
  const src = leggi('sezioni/documenti/Tessera.jsx');
  assert.match(src, /<Anteprima doc=\{doc\} avvisoSenza \/>/);
  assert.match(src, /import \{ leggiCodici, decifraCodici, salvaCodici \} from '..\/..\/lib\/codiciDocumento.js'/);
  assert.match(src, /navigator\.clipboard\.writeText/);
  assert.match(leggi('sezioni/documenti/index.jsx'), /'scheda-documento': \{ titolo: 'Documento', render: /);
  assert.match(leggi('sezioni/documenti/Identita.jsx'), /apri\(\{ tipo: 'scheda-documento', id: v\.id \}\)/);
  assert.match(leggi('sezioni/documenti/DocumentiNuovo.jsx'), /apri\(\{ tipo: 'scheda-documento', id: v\.id \}\)/);
});
