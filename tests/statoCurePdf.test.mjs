import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStatoCurePdf, buildSituazioneIncassiPdf } from '../src/lib/documenti/statoCurePdf.js';

// Dati sintetici: nessun dato di produzione.
const si = { nome: 'Studio Prova', tel: '000', vertical: 'dentistico' };
const plans = [{ id: 10, pazienteId: 1, titolo: 'Piano A', sconto: 100, scontoTipo: 'eur', voci: [
  { dente: '24', prestazione: 'Impianto', prezzo: 500, eseguita: true, dataEsec: '2026-12-01' },
  { dente: '26', prestazione: 'Impianto', prezzo: 500, eseguita: false }] }];
const rows = [
  { piano_id: 10, paziente_id: 1, data: '2026-11-01', titolo: 'Piano A', totale_piano: 900, totale_eseguito: 450, totale_pagato: 200, saldo_piano: 700, eseguito_non_pagato: 250, acconto: 0, giorni_apertura: 44 },
  { piano_id: 11, paziente_id: 2, data: '2026-11-01', titolo: 'Piano B', totale_piano: 90, totale_eseguito: 90, totale_pagato: 0, saldo_piano: 90, eseguito_non_pagato: 90, acconto: 0, giorni_apertura: 3 },
];
const decode = (dataUrl) => Buffer.from(dataUrl.split(',')[1], 'base64').toString('latin1');

test('stato delle cure: PDF del paziente con il suo nome e solo i suoi piani', () => {
  const out = buildStatoCurePdf({ si, paziente: { id: 1, nome: 'Maria', cognome: 'Prova' }, rows, plans, payments: [{ pazienteId: 1, pianoId: 10, data: '2026-12-01', importo: 200, metodo: 'Contanti', stato: 'pagato' }], data: '2026-12-15' });
  assert.equal(out.filename, 'Maria Prova - stato delle cure.pdf');
  const pdf = decode(out.dataUrl);
  assert.match(pdf, /^%PDF/);
  assert.match(pdf, /Piano A/);
  assert.doesNotMatch(pdf, /Piano B/);
  assert.match(pdf, /700/); // resta da saldare = saldo_piano del server
});

test('situazione incassi: una riga per piano aperto, totali dal server', () => {
  const out = buildSituazioneIncassiPdf({ si, rows, plans, patients: [{ id: 1, nome: 'Maria', cognome: 'Prova' }, { id: 2, nome: 'Luigi', cognome: 'Prova' }], data: '2026-12-15' });
  const pdf = decode(out.dataUrl);
  assert.match(out.filename, /^Situazione incassi 15-12-2026\.pdf$/);
  assert.match(pdf, /Piano A/);
  assert.match(pdf, /Piano B/);
  assert.match(pdf, /340/); // da prendere ora = 250 + 90
});

test('testo in fondo dalle Impostazioni: compare solo se scritto', () => {
  const base = { paziente: { id: 1, nome: 'Maria', cognome: 'Prova' }, rows, plans, payments: [], data: '2026-12-15' };
  const con = decode(buildStatoCurePdf({ ...base, si: { ...si, documenti_settings: { testo_fondo_stato_cure: 'Ci trova in studio dal lunedi' } } }).dataUrl);
  assert.match(con, /Ci trova in studio dal lunedi/);
  const senza = decode(buildStatoCurePdf({ ...base, si }).dataUrl);
  assert.doesNotMatch(senza, /prossima visita|Come saldare/);
  const interno = decode(buildSituazioneIncassiPdf({ si: { ...si, documenti_settings: { testo_fondo_situazione_incassi: 'Richiamare entro venerdi' } }, rows, plans, patients: [] }).dataUrl);
  assert.match(interno, /Richiamare entro venerdi/);
});
