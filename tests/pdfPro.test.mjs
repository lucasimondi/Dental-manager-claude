// PDF-PRO fase 3 (PO 2026-12-21, opzione B): un solo pdf.js (6), oscuramento vero verificato
// rileggendo il file, compressione delle sole immagini, note PDF vere, ricerca con risultati.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, PDFName, StandardFonts, degrees } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as raster from './fixtures/rasterNode.mjs';
import { paroleDaTesto, riquadriTrovati, tocca, limitaRiquadro, progressivi, oscuraPdf, verificaOscuramento, togliNonRaggiungibili } from '../personal/src/pdf/oscura.js';
import { comprimiImmagini, senzaPredittore, LIVELLI_IMMAGINI } from '../personal/src/pdf/immaginiPdf.js';
import { incorporaFirme } from '../personal/src/pdf/operazioni.js';
import { filePdfjs, BASE_PDFJS, VERSIONE_PDFJS } from '../scripts/vitePdfjsAssets.mjs';

const leggi = (f) => readFileSync(f, 'utf8');
const testoPagine = async (bytes) => {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0 }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) out.push((await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim());
  await doc.loadingTask.destroy();
  return out;
};
async function referto({ ruota = 0 } = {}) {
  const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica);
  const p = d.addPage([595, 842]);
  p.drawText('Paziente ROSSINI MARIO nato il 01/02/1970', { x: 50, y: 700, size: 14, font: f });
  p.drawText('Questa riga resta visibile', { x: 50, y: 600, size: 14, font: f });
  const campo = d.getForm().createTextField('cognome'); campo.setText('ROSSINI'); campo.addToPage(p, { x: 50, y: 500, width: 200, height: 20 });
  if (ruota) p.setRotation(degrees(ruota));
  const p2 = d.addPage([595, 842]); p2.drawText('Pagina due intatta', { x: 50, y: 700, size: 14, font: f });
  const altro = d.getForm().createTextField('citta'); altro.setText('Torino'); altro.addToPage(p2, { x: 50, y: 500, width: 200, height: 20 });
  return { bytes: await d.save(), font: f };
}

test('un solo pdf.js: versione 6, niente pdfjs-dist 3 né alias pdfjs-personal 4', () => {
  const pkg = JSON.parse(leggi('package.json'));
  assert.match(pkg.dependencies['pdfjs-dist'], /^6\./);
  assert.equal(pkg.dependencies['pdfjs-personal'], undefined);
  assert.equal(VERSIONE_PDFJS.split('.')[0], '6');
  const file = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? file(join(dir, f)) : [join(dir, f)]));
  const sorgenti = [...file('src'), ...file('personal/src'), ...file('shared')].filter((f) => /\.(m?js|jsx)$/.test(f));
  for (const f of sorgenti) {
    const s = leggi(f);
    assert.doesNotMatch(s, /pdfjs-personal|legacy\/build\/pdf\.js'|pdf\.worker\.min\.js\?url/, `${f}: vecchio pdf.js`);
    if (!f.endsWith(join('shared', 'pdf', 'pdfjs.js'))) assert.doesNotMatch(s, /pdfjs-dist\/(legacy\/)?build\/pdf(\.worker\.min)?\.mjs/, `${f}: carica pdf.js da shared/pdf/pdfjs.js`);
  }
  const unico = leggi('shared/pdf/pdfjs.js');
  assert.match(unico, /isEvalSupported: false/); assert.match(unico, /enableXfa: false/); assert.match(unico, /wasmUrl/);
});

test('risorse di pdf.js servite dal nostro sito, versionate, senza interprete di script', () => {
  const file = Object.keys(filePdfjs());
  assert.equal(BASE_PDFJS, `/pdfjs/${VERSIONE_PDFJS}/`);
  assert.ok(file.some((f) => f.endsWith('wasm/openjpeg.wasm')), 'decoder JPEG 2000');
  assert.ok(file.some((f) => f.endsWith('wasm/jbig2.wasm')), 'decoder JBIG2');
  assert.ok(file.some((f) => f.includes('standard_fonts/')), 'font standard');
  assert.ok(!file.some((f) => /quickjs/i.test(f)), 'gli script dei PDF restano spenti');
  const vite = leggi('vite.config.js');
  assert.match(vite, /pdfjsAssets\(\)/); assert.match(vite, /globIgnores: \['ocr\/\*\*', 'pdfjs\/\*\*'\]/);
  assert.match(vite, /\{js,mjs,css,html,png,svg,ico,woff2\}/, 'worker .mjs in cache per l\'uso offline');
  assert.match(leggi('vite.personal.config.js'), /pdfjsAssets\(\)/);
  for (const f of ['personal/src/pdf/oscura.js', 'personal/src/pdf/immaginiPdf.js', 'shared/pdf/pdfjs.js']) assert.doesNotMatch(leggi(f), /fetch\(|XMLHttpRequest|https?:\/\//, `${f}: nessuna rete`);
});

test('i workflow che eseguono i test usano Node 22 (pdf.js 6 lo richiede)', () => {
  for (const f of readdirSync('.github/workflows')) {
    const s = leggi(join('.github/workflows', f));
    if (/npm test|node --test/.test(s)) assert.doesNotMatch(s, /node-version: (1\d|20|21)\b/, f);
  }
});

test('parole e occorrenze: posizione stimata con le larghezze dei caratteri', () => {
  assert.equal(progressivi('ab').length, 3); assert.equal(progressivi('ab').at(-1), 1);
  assert.ok(progressivi('MMii')[2] > 0.7, 'lettere larghe pesano di più');
  const vt = [1, 0, 0, -1, 0, 842];
  const items = [{ str: 'Paziente ROSSINI MARIO', transform: [14, 0, 0, 14, 50, 700], width: 170 }];
  const parole = paroleDaTesto(items, vt, 1);
  assert.deepEqual(parole.map((p) => p.testo), ['Paziente', 'ROSSINI', 'MARIO']);
  assert.ok(parole[0].x0 === 50 && parole[2].x1 > 210 && parole[2].x1 <= 220.5);
  assert.ok(parole.every((p) => p.y0 < 142 && p.y1 > 142), 'altezza attorno alla linea di base');
  const trovati = riquadriTrovati(items, { width: 595, height: 842, scale: 1, transform: vt }, 'rossini');
  assert.equal(trovati.length, 1);
  assert.ok(trovati[0].x > 0.17 && trovati[0].x + trovati[0].width < 0.29, JSON.stringify(trovati[0]));
  assert.deepEqual(riquadriTrovati(items, { width: 595, height: 842, scale: 1, transform: vt }, '  '), []);
  // Basta sfiorare il bordo stimato per NON togliere la parola; coprirne un pezzo vero la toglie.
  const p = { x0: 100, y0: 100, x1: 140, y1: 114 };
  assert.equal(tocca(p, { x0: 139.5, y0: 90, x1: 200, y1: 120 }), false);
  assert.equal(tocca(p, { x0: 130, y0: 90, x1: 200, y1: 120 }), true);
  assert.deepEqual(limitaRiquadro({ x: 0.99, y: -1, width: 0, height: 5 }), { x: 0.98, y: 0, width: 0.02, height: 1 });
});

test('oscuramento vero: testo e campo sotto il riquadro tolti dal file, resto ricercabile, verificato', async () => {
  const { bytes, font } = await referto();
  const w0 = font.widthOfTextAtSize('Paziente ', 14), w1 = font.widthOfTextAtSize('ROSSINI MARIO', 14);
  const riquadri = [
    { page: 1, x: (50 + w0 - 2) / 595, y: (842 - 714) / 842, width: (w1 + 4) / 595, height: 20 / 842 },
    { page: 1, x: 45 / 595, y: (842 - 522) / 842, width: 215 / 595, height: 26 / 842 },
  ];
  const r = await oscuraPdf(bytes, riquadri, { raster });
  assert.equal(r.verificato, true); assert.equal(r.pagine, 1); assert.equal(r.riquadri, 2);
  assert.ok(r.parole >= 2);
  const [t1, t2] = await testoPagine(r.bytes);
  assert.doesNotMatch(t1, /ROSSINI|MARIO/);
  assert.match(t1, /Paziente/); assert.match(t1, /nato/); assert.match(t1, /01\/02\/1970/); assert.match(t1, /Questa riga resta visibile/);
  assert.equal(t2, 'Pagina due intatta');
  const out = await PDFDocument.load(r.bytes);
  assert.deepEqual(out.getForm().getFields().map((f) => f.getName()), ['citta'], 'il campo sulla pagina oscurata è tolto, gli altri restano');
  assert.equal(out.getForm().getTextField('citta').getText(), 'Torino');
  assert.equal(togliNonRaggiungibili(out), 0, 'nessun oggetto orfano (la vecchia pagina non c\'è più)');
  const v = await verificaOscuramento(r.bytes, [{ n: 1, tenute: [], tolte: [{ testo: 'ROSSINI' }] }], raster);
  assert.equal(v.ok, false, 'il controllo trova le parole rimaste (qui: tutte, perché «tenute» è vuoto)');
  const prima = await verificaOscuramento(bytes, [{ n: 1, tenute: [], tolte: [{ testo: 'ROSSINI' }] }], raster);
  assert.equal(prima.ok, false); assert.ok(prima.problemi.some((p) => /rossini/.test(p)));
});

test('oscuramento su pagina ruotata: i riquadri valgono come si vede la pagina', async () => {
  const { bytes } = await referto({ ruota: 90 });
  // Pagina ruotata di 90° in senso orario: la riga «Paziente…» (y=700) è verticale, a destra (x ≈ 700/842 della vista).
  const r = await oscuraPdf(bytes, [{ page: 1, x: 680 / 842, y: 0, width: 40 / 842, height: 1 }], { raster });
  const [t1] = await testoPagine(r.bytes);
  assert.doesNotMatch(t1, /ROSSINI|Paziente/); assert.match(t1, /Questa riga resta visibile/);
  const pg = (await PDFDocument.load(r.bytes)).getPage(0);
  assert.equal(pg.getRotation().angle, 0); assert.deepEqual([Math.round(pg.getWidth()), Math.round(pg.getHeight())], [842, 595]);
});

test('compressione «solo immagini»: immagini più leggere, testo e campi intatti', async () => {
  const tela = createCanvas(2400, 1600), ctx = tela.getContext('2d');
  for (let i = 0; i < 3000; i++) { ctx.fillStyle = `hsl(${(i * 37) % 360},60%,${25 + (i % 50)}%)`; ctx.fillRect((i * 97) % 2400, (i * 53) % 1600, 30 + (i % 70), 20 + (i % 40)); }
  const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica), p = d.addPage([595, 842]);
  p.drawImage(await d.embedJpg(await tela.encode('jpeg', 95)), { x: 40, y: 380, width: 515, height: 343 });
  p.drawText('Testo che deve restare', { x: 50, y: 300, size: 14, font: f });
  d.getForm().createTextField('nome').addToPage(p, { x: 50, y: 100, width: 200, height: 20 });
  const bytes = await d.save();
  const r = await comprimiImmagini(bytes, { livello: 'bilanciata', ricodifica: raster.ricodificaNode });
  assert.equal(r.ridotto, true); assert.equal(r.immagini, 1); assert.ok(r.dopo < r.prima * 0.9, `${r.prima} → ${r.dopo}`);
  assert.deepEqual(await testoPagine(r.bytes), ['Testo che deve restare']);
  const out = await PDFDocument.load(r.bytes);
  assert.deepEqual(out.getForm().getFields().map((x) => x.getName()), ['nome']);
  const img = [...out.context.enumerateIndirectObjects()].map(([, o]) => o).find((o) => o.dict?.get(PDFName.of('Subtype'))?.toString() === '/Image');
  assert.equal(img.dict.get(PDFName.of('Width')).asNumber(), LIVELLI_IMMAGINI.bilanciata.latoMax);
  const { canvas } = await raster.disegnaPagina(await raster.apriDocumento(r.bytes), 1, { scala: 0.5 });
  assert.ok(canvas.width > 0, 'la pagina si disegna ancora');
  // Nulla da alleggerire: il file resta identico.
  const solo = await PDFDocument.create(); solo.addPage().drawText('Solo testo', { font: await solo.embedFont(StandardFonts.Helvetica) });
  const s = await solo.save(), rs = await comprimiImmagini(s, { ricodifica: raster.ricodificaNode });
  assert.equal(rs.ridotto, false); assert.equal(rs.bytes, s);
});

test('predittore PNG tolto correttamente (Sub, Up, Average, Paeth)', () => {
  // 2×2 grigio: riga 0 con Sub, riga 1 con Up → [10,20 / 15,25]
  assert.deepEqual([...senzaPredittore(new Uint8Array([1, 10, 10, 2, 5, 5]), 2, 2, 1)], [10, 20, 15, 25]);
  assert.deepEqual([...senzaPredittore(new Uint8Array([0, 10, 20, 3, 10, 5]), 2, 2, 1)], [10, 20, 15, 22]);
  assert.deepEqual([...senzaPredittore(new Uint8Array([0, 10, 20, 4, 1, 1]), 2, 2, 1)], [10, 20, 11, 21]);
  assert.throws(() => senzaPredittore(new Uint8Array([9, 1]), 1, 1, 1), /Predittore/);
});

test('nota: commento PDF vero (annotazione Text) con il testo scritto', async () => {
  const d = await PDFDocument.create(); d.addPage([595, 842]);
  const out = await PDFDocument.load(await incorporaFirme(await d.save(), [{ page: 1, nota: 'Controllare la data', position: { x: 500, y: 780, width: 24, height: 24, rotation: 0 } }]));
  const annots = out.getPage(0).node.Annots().asArray().map((a) => out.context.lookup(a));
  assert.equal(annots.length, 1);
  assert.equal(annots[0].get(PDFName.of('Subtype')).toString(), '/Text');
  assert.equal(annots[0].lookup(PDFName.of('Contents')).decodeText(), 'Controllare la data');
});

test('gestore: strumenti Penna, Evidenzia, Nota, Oscura; ricerca con conteggio e «Oscura tutti»; tre livelli di compressione', () => {
  const g = leggi('personal/src/pdf/GestorePdf.jsx');
  assert.match(g, /\['Penna', pdfjs\.AnnotationEditorType\.INK\]/); assert.match(g, /\['Evidenzia', pdfjs\.AnnotationEditorType\.HIGHLIGHT\]/);
  assert.match(g, />Nota<\/button>/); assert.match(g, />Oscura<\/button>/); assert.match(g, />Oscura tutti<\/button>/);
  assert.match(g, /updatefindmatchescount/); assert.match(g, /aria-label="Risultato successivo"/);
  assert.match(g, /comprimiImg\('bilanciata'\)/); assert.match(g, /comprimiImg\('forte'\)/); assert.match(g, /comprimi\('forte'\)\}><strong>Massima/);
  assert.match(g, /daOscurare \? setOscuraConferma\(true\)/, 'con riquadri in sospeso si chiede prima di applicare l\'oscuramento');
  assert.match(g, /senzaOscuraInSospeso\(\)/);
  assert.doesNotMatch(g, /mupdf|pdfium|embedpdf/i);
  assert.doesNotMatch(leggi('package.json'), /mupdf|pdfium|embedpdf/i);
});
