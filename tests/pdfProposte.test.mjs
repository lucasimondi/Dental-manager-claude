// PDF-PRO fase 2 (PO 2026-12-21): titolo proposto dall'OCR e codici pagoPA / bonifico. Dati inventati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { propostaTitolo, trovaScadenza, trovaImporto, trovaDate, dataIso, numeroEuro, leggiCodicePagamento } from '../personal/src/pdf/proposte.js';
import { paroleDaGoogle, testoDaGoogle } from '../personal/src/pdf/testo.js';

const BOLLETTA = 'LUCE E GAS ESEMPIO S.p.A.\nBolletta luce e gas\nData emissione 03/02/2026\nTotale da pagare 84,50 €\nScadenza 12.03.2026';

test('Titolo proposto: prima riga vera, prima data, importo', () => {
  assert.equal(propostaTitolo(BOLLETTA), 'LUCE E GAS ESEMPIO S p A - 03-02-2026 - 84,50 euro');
  assert.equal(propostaTitolo('Referto ecografia addome\nEseguito il 5 marzo 2026'), 'Referto ecografia addome - 05-03-2026');
  assert.equal(propostaTitolo('www.esempio.it\n12345\nRicevuta di pagamento'), 'Ricevuta di pagamento');
  assert.equal(propostaTitolo('Fattura n. 12/2026: Studio Rossi'), 'Fattura n 12 2026 Studio Rossi');
  for (const vuoto of ['', '1234 5678', null]) assert.equal(propostaTitolo(vuoto), null);
});

test('Date, scadenza e importi', () => {
  assert.equal(dataIso(31, 2, 2026), null); assert.equal(dataIso(1, 2, 26), '2026-02-01');
  assert.deepEqual(trovaDate('dal 01/02/2026 al 3 aprile 2026').map((d) => d.iso), ['2026-02-01', '2026-04-03']);
  assert.equal(trovaScadenza(BOLLETTA), '2026-03-12');
  assert.equal(trovaScadenza('Da pagare entro il 30-06-2026'), '2026-06-30');
  assert.equal(trovaScadenza('nessuna data'), null);
  assert.equal(trovaImporto(BOLLETTA), 84.5);
  assert.equal(trovaImporto('Imponibile 100,00 € IVA 22,00 € totale documento 1.234,56'), 1234.56);
  assert.equal(trovaImporto('caffè € 1,20 e pasta 3,50 €'), 3.5);
  assert.equal(numeroEuro(''), null); assert.equal(numeroEuro('1.234,56'), 1234.56); assert.equal(numeroEuro('12.30'), 12.3);
});

test('Codici: QR pagoPA, DataMatrix del bollettino, QR di bonifico SEPA, altro → null', () => {
  assert.deepEqual(leggiCodicePagamento('PAGOPA|002|301000000012345678|01234567890|8450'),
    { tipo: 'pagopa', codiceAvviso: '301000000012345678', ente: '01234567890', importo: 84.5, scadenza: null, nome: 'Avviso pagoPA 345678' });
  const dm = `codfase=NBPA;18301000000012345678120000123456781000000084503896012345678900000000000000000${'ESEMPIO'.padEnd(40)}${'TARI 2026 RATA 1'.padEnd(110)}A`;
  const d = leggiCodicePagamento(dm);
  assert.equal(d.tipo, 'pagopa'); assert.equal(d.importo, 84.5); assert.equal(d.nome, 'TARI 2026 RATA 1');
  const b = leggiCodicePagamento('BCD\n002\n1\nSCT\n\nStudio Esempio\nIT60X0542811101000000123456\nEUR120.00\n\n\nFattura 12');
  assert.deepEqual(b, { tipo: 'bonifico', iban: 'IT60X0542811101000000123456', importo: 120, scadenza: null, nome: 'Studio Esempio · Fattura 12' });
  for (const x of ['https://esempio.it', 'PAGOPA|002|123|1|1', '', null]) assert.equal(leggiCodicePagamento(x), null);
});

test('OCR Google: parole con riquadro in pixel e testo a blocchi', () => {
  const pagina = { blocchi: [
    { righe: [{ testo: 'Bolletta', parole: [{ testo: 'Bolletta', box: [10, 20, 90, 40] }, { testo: 'x', box: null }, { testo: 'rotto', box: [5, 5, 5, 9] }] }, { testo: 'luce', parole: [{ testo: 'luce', box: [10, 50, 50, 70] }] }] },
    { righe: [{ testo: 'Totale 84,50', parole: [] }] },
  ] };
  assert.deepEqual(paroleDaGoogle(pagina), [{ testo: 'Bolletta', x0: 10, y0: 20, x1: 90, y1: 40 }, { testo: 'luce', x0: 10, y0: 50, x1: 50, y1: 70 }]);
  assert.equal(testoDaGoogle(pagina), 'Bolletta\nluce\n\nTotale 84,50');
});

test('Scanner: proposta del titolo mai applicata da sola; codice solo letto e precompilato nel foglio', () => {
  const agg = readFileSync('personal/src/Aggiungi.jsx', 'utf8');
  assert.match(agg, /if \(p\) setProposta\(p\)/);
  assert.doesNotMatch(agg, /setNome\(propostaTitolo|setNome\(p\)/);
  assert.match(agg, /onClick=\{\(\) => \{ setNome\(proposta\); setProposta\(null\); \}\}>Usa</);
  assert.match(agg, /pagamentoLetto: codice/);
  const carica = readFileSync('personal/src/sezioni/documenti/Carica.jsx', 'utf8');
  assert.match(carica, /opzioni\.pagamentoLetto/);
  assert.match(carica, /solo promemoria, non paga nulla/);
  assert.doesNotMatch(readFileSync('personal/src/pdf/proposte.js', 'utf8'), /fetch\(|supabase|https?:\/\//);
  const ocr = readFileSync('personal/src/pdf/ocr.js', 'utf8');
  assert.match(ocr, /ocrNativo\(/); assert.match(ocr, /aggiungiTestoOcr\(sorgente, pagine\)/); assert.match(ocr, /avviaMotore\(onAvanzamento\)/);
});
