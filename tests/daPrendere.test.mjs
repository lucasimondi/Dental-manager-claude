import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fasciaAttesa, percentuale, riepilogoDaPrendere, rigaDaPrendere, statoPreventivo } from '../src/lib/domain/daPrendere.js';

const leggi = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

// Synthetic rows shaped like get_saldi_aperti_studio (open plans only).
const r = (id, pz, tot, ese, pag, giorni) => {
  const saldo = tot - pag;
  return { piano_id: id, paziente_id: pz, titolo: `Piano ${id}`, giorni_apertura: giorni, totale_piano: tot, totale_eseguito: ese, totale_pagato: pag, saldo_piano: saldo, eseguito_non_pagato: Math.max(0, ese - pag), acconto: Math.max(0, pag - ese) };
};
const rows = [
  r(1, 10, 4200, 2400, 1000, 42),
  r(2, 11, 3200, 1300, 500, 18),
  r(3, 12, 1800, 900, 1200, 25),
  r(4, 13, 650, 650, 200, 75),
  r(5, 14, 360, 360, 0, 9),
  r(6, 15, 900, 0, 0, 4),
];
const voci = (fatte, totali) => Array.from({ length: totali }, (_, i) => ({ prestazione: 'x', prezzo: 1, eseguita: i < fatte }));
const plans = [
  { id: 1, voci: voci(3, 5) }, { id: 2, voci: voci(1, 3) }, { id: 3, voci: voci(2, 4) },
  { id: 4, voci: voci(3, 3) }, { id: 5, voci: voci(2, 2) }, { id: 6, voci: voci(0, 2) },
];

test('DA-PRENDERE: le tre parti della barra sono le colonne del database e sommano al preventivo', () => {
  for (const row of rows) {
    const riga = rigaDaPrendere(row, null);
    assert.equal(riga.daPrendere, row.eseguito_non_pagato);
    assert.equal(riga.parti.reduce((s, p) => s + p.valore, 0), row.totale_piano);
  }
  const acconto = rigaDaPrendere(rows[2], null);
  assert.deepEqual(acconto.parti.map((p) => p.valore), [1200, 0, 600]);
});

test('DA-PRENDERE: totali, conteggi e «ancora da fare»', () => {
  const d = riepilogoDaPrendere(rows, plans);
  assert.equal(d.totali.daPrendere, 1400 + 800 + 450 + 360);
  assert.equal(d.totali.totale, 4200 + 3200 + 1800 + 650 + 360 + 900);
  assert.equal(d.totali.pagato + d.totali.daPrendere + d.totali.daFare, d.totali.totale);
  assert.equal(d.totali.ancoraDaFare, d.totali.totale - (2400 + 1300 + 900 + 650 + 360));
  assert.equal(d.totali.acconti, 300);
  assert.equal(d.totali.pazientiDaPrendere, 4);
  assert.deepEqual(d.conteggi, { eseguiti: 5, in_corso: 3, completato: 2, da_iniziare: 1, soldi: 4, attesa: 2 });
});

test('DA-PRENDERE: ordine per importo o per attesa, filtro oltre 30 giorni', () => {
  assert.deepEqual(riepilogoDaPrendere(rows, plans).soldi.map((x) => x.pianoId), [1, 2, 4, 5]);
  assert.deepEqual(riepilogoDaPrendere(rows, plans, { ordine: 'giorni' }).soldi.map((x) => x.pianoId), [4, 1, 2, 5]);
  assert.deepEqual(riepilogoDaPrendere(rows, plans, { soloAttesa: true }).soldi.map((x) => x.pianoId), [1, 4]);
});

test('DA-PRENDERE: filtri dei preventivi e stato senza voci caricate', () => {
  const ids = (f) => riepilogoDaPrendere(rows, plans, { filtroPreventivi: f }).preventivi.map((x) => x.pianoId).sort();
  assert.deepEqual(ids('eseguiti'), [1, 2, 3, 4, 5]);
  assert.deepEqual(ids('in_corso'), [1, 2, 3]);
  assert.deepEqual(ids('completato'), [4, 5]);
  assert.deepEqual(ids('da_iniziare'), [6]);
  assert.equal(statoPreventivo(rows[3], null), 'completato');
  assert.equal(statoPreventivo(rows[0], null), 'in_corso');
  assert.equal(statoPreventivo(rows[5], null), 'da_iniziare');
});

test('DA-PRENDERE: fasce di attesa e percentuali', () => {
  assert.equal(fasciaAttesa(30), null);
  assert.equal(fasciaAttesa(31), 'media');
  assert.equal(fasciaAttesa(61), 'lunga');
  assert.equal(percentuale(1, 3), 33);
  assert.equal(percentuale(5, 0), 0);
});

test('DA-PRENDERE: nessun saldo ricalcolato, colori Pastello e tema scuro, testo accanto ai colori', async () => {
  const dominio = await leggi('src/lib/domain/daPrendere.js');
  assert.doesNotMatch(dominio, /totale_piano\s*-\s*totale_pagato/);
  assert.doesNotMatch(dominio, /supabase/);
  const css = await leggi('src/components/DaPrendere.css');
  assert.match(css, /--dp-pagato: #4fb58c/);
  assert.match(css, /--dp-prendere: #6d55d8/);
  assert.match(css, /--dp-fare: #e2789f/);
  assert.match(css, /:root\[data-theme="dark"\] \.dp \{/);
  assert.match(css, /@media \(max-width: 719px\)/);
  assert.match(css, /prefers-reduced-motion/);
  const jsx = await leggi('src/components/DaPrendere.jsx');
  assert.match(jsx, /role="img" aria-label=\{testo\} title=\{testo\}/);
  assert.match(jsx, /aria-live="polite"/);
  assert.match(jsx, /role="tablist"/);
});
