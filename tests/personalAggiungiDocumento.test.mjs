// DOCUMENTI-NUOVO passo 3 — «Aggiungi un documento» in due passi: funzioni pure e collegamenti.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { titoloProposto, pesoLeggibile, rigaFile, tipoAnteprima, dataValida, contaPagine } from '../personal/src/lib/aggiungiDocumento.js';

const leggi = (p) => readFileSync(new URL(`../personal/src/${p}`, import.meta.url), 'utf8');

test('titolo proposto dal nome del file, vuoto per i nomi automatici del telefono', () => {
  assert.equal(titoloProposto('Contratto_luce_2026.pdf'), 'Contratto luce 2026');
  assert.equal(titoloProposto('polizza auto - rinnovo.pdf'), 'Polizza auto rinnovo');
  for (const n of ['IMG_2041.png', 'scan_0001.pdf', '20261210_101112.jpg', 'PXL_20261210_1012.jpg', 'Screenshot 2026-12-10 10.12.33.png', 'documento.pdf', '', undefined]) assert.equal(titoloProposto(n), '', String(n));
});

test('peso, pagine e tipo di anteprima', () => {
  assert.equal(pesoLeggibile(300), '1 KB');
  assert.equal(pesoLeggibile(2.5 * 1048576), '2,5 MB');
  assert.equal(rigaFile({ size: 2048 }, 3), '3 pagine · 2 KB');
  assert.equal(rigaFile({ size: 2048 }, 1), '1 pagina · 2 KB');
  assert.equal(rigaFile({ size: 2048 }, null), '2 KB');
  assert.equal(tipoAnteprima({ type: 'image/jpeg', name: 'a.jpg' }), 'immagine');
  assert.equal(tipoAnteprima({ type: '', name: 'a.PDF' }), 'pdf');
  assert.equal(tipoAnteprima({ type: 'application/msword', name: 'a.doc' }), 'file');
});

test('scadenza: solo date vere', () => {
  assert.ok(dataValida('2027-03-31'));
  assert.ok(!dataValida('2027-02-30'));
  assert.ok(!dataValida('31/03/2027'));
  assert.ok(!dataValida(''));
});

test('pagine di un PDF lette sul telefono', async () => {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create(); pdf.addPage(); pdf.addPage(); pdf.addPage();
  const byte = await pdf.save();
  const file = { type: 'application/pdf', name: 'x.pdf', arrayBuffer: async () => byte };
  assert.equal(await contaPagine(file), 3);
  assert.equal(await contaPagine({ type: 'image/png', name: 'x.png' }), 1);
  assert.equal(await contaPagine({ type: 'application/pdf', name: 'rotto.pdf', arrayBuffer: async () => new Uint8Array([1, 2, 3]) }), null);
  assert.equal(await contaPagine({ type: 'text/plain', name: 'a.txt' }), null);
});

test('il salvataggio riusa la stessa strada di «Archivia un documento» e non tocca la cartella clinica', () => {
  const src = leggi('sezioni/documenti/AggiungiDocumento.jsx');
  assert.match(src, /caricaDocumento\(\{/);
  assert.match(src, /archivioDb\.from\('documenti'\)\.select\('id'\)\.eq\('id', r\.id\)\.maybeSingle\(\)/, 'verifica nell’archivio');
  assert.match(src, /salvaValidita\(archivioDb, [^)]*\{ promemoria: ricorda \}\)/);
  assert.match(src, /f\.codice !== 'clinico_pazienti'/);
  assert.doesNotMatch(src, /\.(insert|delete|upsert)\(/);
});

test('collegamenti: + di Documenti, gemma, Identità e scanner che torna al passo 2', () => {
  assert.match(leggi('sezioni/documenti/index.jsx'), /'aggiungi-documento': \{ titolo: 'Aggiungi un documento'/);
  assert.match(leggi('sezioni/documenti/index.jsx'), /<PaginaScansione ctx=\{ctx\} opzioni=\{p\.opzioni\} files=\{p\.files\}/);
  assert.match(leggi('lib/ingressi.js'), /documentoNuovo: \{ tipo: 'aggiungi-documento' \}/);
  assert.match(leggi('BarraTelefono.jsx'), /\['documentoNuovo', 'Documento',/);
  assert.match(leggi('sezioni/documenti/DocumentiNuovo.jsx'), /aria-label="Aggiungi un documento" onClick=\{\(\) => ctx\.apri\(\{ tipo: 'aggiungi-documento' \}\)\}/);
  assert.match(leggi('sezioni/documenti/Identita.jsx'), /apri\(\{ tipo: 'aggiungi-documento', opzioni: \{ persona: p, fascicolo: 'identita', portafoglio: true \} \}\)/);
  const scan = leggi('Aggiungi.jsx');
  assert.match(scan, /if \(opzioni\.ritorno\) \{ sostituisci\(\{ tipo: opzioni\.ritorno, file,/);
  assert.match(scan, /opzioni\.ritorno \? 'Continua' : 'Archivia il PDF'/);
});

test('salvaValidita: senza promemoria salva solo la data', () => {
  const src = leggi('lib/portafoglio.js');
  assert.match(src, /export async function salvaValidita\(db,doc,data,\{promemoria=true\}=\{\}\)/);
  assert.match(src, /if\(!promemoria\)return;\n  const existing/);
});
