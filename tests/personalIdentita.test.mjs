// IDENTITA-NUOVA + DOCUMENTI-NUOVO (PO 2026-12-10, passo 3): dati sintetici.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vociIdentita, bollino, riepilogoIdentita, nomeBreve } from '../personal/src/lib/identita.js';

const persone = ['Anna Prova', 'Bruno Prova'];
const categorie = [
  { id: 'carta_identita', nome: "Carta d'identità", parole: ["carta d'identità"] },
  { id: 'patente', nome: 'Patente', parole: ['patente'] },
  { id: 'passaporto', nome: 'Passaporto', parole: ['passaporto'] },
];
const oggi = '2026-12-10';
const doc = (id, titolo, persona, scadenza, extra = {}) => ({ id, titolo, persona, fascicolo: 'identita', tag: ['portafoglio'], dati_estratti: scadenza ? { scadenza_documento: scadenza } : {}, ...extra });
const DOCS = [
  doc('1', "Carta d'identità", 'Anna Prova', '2031-05-01'),
  doc('2', 'Patente B', 'Anna Prova', '2027-01-19'),
  doc('3', 'Passaporto', 'Anna Prova', '2026-03-02'),
  doc('4', "Carta d'identità", 'Bruno Prova', null),
  doc('5', 'Fototessera Anna', 'Anna Prova', null, { tipo_documento: 'fotografia' }),
  doc('6', 'Patente vecchia', 'Anna Prova', '2020-01-01', { tag: ['documento-personale-storico'] }),
  doc('7', "Carta d'identità paziente", 'Anna Prova', null, { fascicolo: 'clinico_pazienti' }),
  doc('8', "Carta d'identità", 'Persona Esterna', null),
];

test('vociIdentita: solo persone di casa, niente foto, storici o clinici; scaduti prima', () => {
  const v = vociIdentita(DOCS, { persone, categorie }, oggi);
  assert.deepEqual(v.map((x) => x.id), ['3', '2', '1', '4']);
  assert.equal(v[0].stato, 'scaduto');
  assert.equal(v[1].stato, 'in-scadenza');
  assert.equal(v[1].avviso.giorni, 40);
  assert.equal(v[3].stato, 'senza-data');
  assert.equal(v[0].nomeCategoria, 'Passaporto');
  assert.deepEqual(vociIdentita(null, { persone, categorie }, oggi), []);
});

test('bollino', () => {
  const v = vociIdentita(DOCS, { persone, categorie }, oggi);
  assert.deepEqual(v.map(bollino).map((b) => b.testo), ['Scaduto', 'Scade tra 40 g', 'Valido', 'Senza scadenza']);
});

test('riepilogoIdentita: per tutti e per una persona', () => {
  const v = vociIdentita(DOCS, { persone, categorie }, oggi);
  assert.equal(riepilogoIdentita(v), 'Passaporto di Anna scaduto · Patente di Anna scade tra 40 giorni');
  assert.equal(riepilogoIdentita(v, 'Anna Prova'), 'Passaporto scaduto · Patente scade tra 40 giorni');
  assert.equal(riepilogoIdentita(v, 'Bruno Prova'), null);
  assert.equal(nomeBreve('Anna Prova'), 'Anna');
});

test('Identità e Home Documenti: solo letture, niente pazienti', () => {
  for (const f of ['Identita.jsx', 'DocumentiNuovo.jsx']) {
    const src = readFileSync(`personal/src/sezioni/documenti/${f}`, 'utf8');
    assert.doesNotMatch(src, /\.insert\(|\.update\(|\.delete\(|\.upsert\(/, f);
  }
  assert.match(readFileSync('personal/src/sezioni/documenti/DocumentiNuovo.jsx', 'utf8'), /fascicolo !== 'clinico_pazienti'/);
});

test('Cornice «Classico»: Documenti di prima, Identità nuova solo come pagina', () => {
  const src = readFileSync('personal/src/sezioni/documenti/Documenti.jsx', 'utf8');
  assert.match(src, /if \(barraNuova\) return <DocumentiNuovo ctx=\{ctx\} Classica=\{VistaClassica\} \/>;/);
  assert.match(src, /return <VistaDocumentiClassica ctx=\{ctx\} \/>;/);
  assert.match(readFileSync('personal/src/sezioni/documenti/index.jsx', 'utf8'), /identita: \{ titolo: 'Identità'/);
});

test('IDENTITA-TESSERE: tipo della tessera dal documento, stato mai solo col colore', async () => {
  const { readFileSync } = await import('node:fs');
  const leggi = (p) => readFileSync(new URL(`../personal/src/${p}`, import.meta.url), 'utf8');
  assert.match(leggi('lib/tessere.js'), /export function tipoTessera/);
  assert.match(leggi('sezioni/documenti/TessereUi.jsx'), /<span className=\{`ppi-stato \$\{b\.stato\}`\}><svg[^>]*aria-hidden="true">\{SEGNI\[b\.stato\]\}<\/svg>\{b\.testo\}<\/span>/);
  assert.match(leggi('sezioni/documenti/Identita.jsx'), /role: 'checkbox', 'aria-checked': scelta/);
});
