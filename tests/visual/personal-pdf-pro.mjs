// PDF-PRO fase 3 (PO 2026-12-21, opzione B: pdf.js 6 + pdf-lib) — ricerca con risultati, «Oscura tutti»,
// oscuramento VERO (verificato rileggendo il file esportato), nota PDF vera, compressione che tiene il testo.
// Solo dati fittizi, rete esterna bloccata: tutto succede nel browser.
import { chromium, devices } from 'playwright';
import { PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const out = 'tests/visual/results-personal-pdf'; await mkdir(out, { recursive: true });
const d = await PDFDocument.create(), font = await d.embedFont(StandardFonts.Helvetica);
const p1 = d.addPage([595, 842]);
p1.drawText('Referto di esempio', { x: 50, y: 760, font, size: 20 });
p1.drawText('Paziente ROSSINI MARIO nato il 01/02/1970', { x: 50, y: 700, font, size: 14 });
p1.drawText('Codice fiscale ESEMPIO0000', { x: 50, y: 670, font, size: 14 });
const tela = createCanvas(2400, 1600), ctx = tela.getContext('2d');
for (let i = 0; i < 4000; i++) { ctx.fillStyle = `hsl(${(i * 37) % 360},60%,${25 + (i % 50)}%)`; ctx.fillRect((i * 97) % 2400, (i * 53) % 1600, 30 + (i % 70), 20 + (i % 40)); }
const p2 = d.addPage([595, 842]);
p2.drawImage(await d.embedJpg(await tela.encode('jpeg', 95)), { x: 40, y: 380, width: 515, height: 343 });
p2.drawText('Anche qui ROSSINI compare una volta', { x: 50, y: 330, font, size: 14 });
const input = Buffer.from(await d.save());

const testoPdf = async (bytes) => {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0 }).promise;
  const pagine = [];
  for (let n = 1; n <= doc.numPages; n++) pagine.push((await (await doc.getPage(n)).getTextContent()).items.map(i => i.str).join(' '));
  await doc.loadingTask.destroy(); return pagine;
};

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5177', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5177')).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext({ ...devices['Pixel 7'] }); const page = await context.newPage(), errors = [], esterne = [];
  page.on('pageerror', e => { errors.push(e.message); if (process.env.DEBUG_PDF) console.log(e.stack); });
  await page.route('**/*', route => { const u = new URL(route.request().url()); if (u.hostname === '127.0.0.1') return route.continue(); esterne.push(u.hostname); return route.abort(); });
  await page.goto('http://127.0.0.1:5177/tests/visual/personal-pdf.html');
  await page.locator('input[type=file]').first().setInputFiles({ name: 'referto-fittizio.pdf', mimeType: 'application/pdf', buffer: input });
  await page.locator('.pdfViewer .page[data-page-number="1"] canvas').waitFor();
  await page.waitForFunction(() => !document.querySelector('.pdf-primary').disabled);
  for (const nome of ['Penna', 'Evidenzia', 'Nota', 'Oscura']) assert.equal(await page.getByRole('button', { name: nome, exact: true }).count(), 1, `strumento ${nome}`);

  // Ricerca: conteggio mentre si scrive, › passa al risultato dopo.
  await page.getByRole('button', { name: 'Cerca nel testo' }).click();
  await page.getByLabel('Cerca nel PDF').fill('rossini');
  const conta = page.locator('.pdf-search-conta');
  await page.waitForFunction(() => /di 2$/.test(document.querySelector('.pdf-search-conta')?.textContent || ''), null, { timeout: 15000 });
  assert.equal(await conta.textContent(), '1 di 2');
  await page.getByRole('button', { name: 'Risultato successivo' }).click();
  await page.waitForFunction(() => document.querySelector('.pdf-search-conta')?.textContent === '2 di 2');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'barra di ricerca senza sforamenti');
  await page.screenshot({ path: `${out}/pro-ricerca.png` });

  // «Oscura tutti»: un riquadro nero per ogni occorrenza.
  await page.getByRole('button', { name: 'Oscura tutti' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.pdf-oscura').length === 2);
  assert.match(await page.locator('.pdf-oscura-barra').textContent(), /2 riquadri da oscurare/);

  // Nota vera del PDF.
  await page.getByRole('button', { name: 'Nota', exact: true }).click();
  const foglioNota = page.getByRole('dialog', { name: 'Aggiungi nota' });
  await foglioNota.getByLabel('Testo della nota').fill('Controllare la data di nascita');
  await foglioNota.getByRole('button', { name: 'Aggiungi nota' }).click();
  await page.locator('.pdf-nota').first().waitFor();
  await page.locator('.pdfViewer').evaluate(el => el.closest('.pdf-scroll').scrollTo(0, 0));
  await page.screenshot({ path: `${out}/pro-riquadri-nota.png` });

  // Salva con riquadri in sospeso → prima chiede di applicare l'oscuramento.
  await page.getByRole('button', { name: 'Salva / Invia', exact: true }).click();
  const conferma = page.getByRole('alertdialog', { name: 'Applica oscuramento' });
  await conferma.waitFor();
  await page.screenshot({ path: `${out}/pro-oscura-conferma.png` });
  await conferma.getByRole('button', { name: 'Applica oscuramento' }).click();
  await page.waitForFunction(() => /Verificato/.test(document.querySelector('.pdf-status')?.textContent || ''), null, { timeout: 60000 });
  assert.match(await page.locator('.pdf-status').textContent(), /2 riquadri su 2 pagine, 2 parole tolte/);
  assert.equal(await page.locator('.pdf-oscura').count(), 0);
  await page.locator('.pdfViewer .page[data-page-number="1"] canvas').waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/pro-oscurato.png` });

  // Compressione «Leggera»: solo immagini, il testo resta.
  await page.getByRole('button', { name: 'Comprimi', exact: true }).click();
  await page.getByRole('dialog', { name: 'Comprimi PDF' }).waitFor();
  await page.screenshot({ path: `${out}/pro-comprimi.png` });
  await page.getByRole('button', { name: /^Leggera/ }).click();
  await page.waitForFunction(() => /PDF compresso|già leggere|Nessuna immagine/.test(document.querySelector('.pdf-status')?.textContent || ''), null, { timeout: 60000 });
  const esito = await page.locator('.pdf-status').textContent();
  assert.match(esito, /PDF compresso: da .* a .*Testo, campi e firme intatti/, esito);

  // Evidenziatore di pdf.js 6 sul testo rimasto ricercabile della pagina oscurata.
  await page.locator('.pdf-status button[aria-label="Chiudi avviso"]').click();
  await page.locator('.pdfViewer').evaluate(el => el.closest('.pdf-scroll').scrollTo(0, 0));
  await page.getByRole('button', { name: 'Evidenzia', exact: true }).click();
  const riga = page.locator('.pdfViewer .page[data-page-number="1"] .textLayer span', { hasText: 'Referto' }).first();
  await riga.waitFor();
  const rb = await riga.boundingBox();
  await page.mouse.move(rb.x + 1, rb.y + rb.height / 2); await page.mouse.down();
  await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2, { steps: 5 }); await page.mouse.move(rb.x + rb.width - 1, rb.y + rb.height / 2, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/pro-evidenzia.png` });
  await page.getByRole('button', { name: 'Leggi', exact: true }).click();

  await page.getByRole('button', { name: 'Salva / Invia', exact: true }).click();
  await page.getByRole('button', { name: 'Condividi PDF', exact: true }).click();
  await page.waitForFunction(() => window.pdfTest.shares.length === 1);
  const bytes = Uint8Array.from(await page.evaluate(() => window.pdfTest.shares[0].bytes));
  assert.ok(bytes.length < input.length * 0.9, `più leggero (${input.length} → ${bytes.length})`);
  const [t1, t2] = await testoPdf(bytes);
  assert.doesNotMatch(t1 + t2, /ROSSINI/i, 'il nome oscurato non si estrae più');
  assert.match(t1, /Paziente/); assert.match(t1, /Codice/); assert.match(t1, /1970/); assert.match(t2, /Anche/); assert.match(t2, /compare/);
  const { inflateSync } = await import('node:zlib');
  const grezzo = Buffer.from(bytes).toString('latin1') + (await PDFDocument.load(bytes)).context.enumerateIndirectObjects().map(([, o]) => { try { return o.contents ? inflateSync(Buffer.from(o.contents)).toString('latin1') : ''; } catch { return ''; } }).join('');
  for (const forma of ['ROSSINI', Buffer.from('ROSSINI', 'latin1').toString('hex').toUpperCase()]) assert.ok(!grezzo.toUpperCase().includes(forma), `«ROSSINI» assente anche nel file grezzo (${forma})`);
  const risultato = await PDFDocument.load(bytes);
  const note = risultato.getPages().flatMap(pg => (pg.node.Annots()?.asArray() || []).map(a => risultato.context.lookup(a))).filter(a => a.get(PDFName.of('Subtype'))?.toString() === '/Text');
  const tipi = risultato.getPages().flatMap(pg => (pg.node.Annots()?.asArray() || []).map(a => risultato.context.lookup(a).get(PDFName.of('Subtype'))?.toString()));
  assert.ok(tipi.includes('/Highlight') || tipi.includes('/Ink'), `evidenziatura salvata (${tipi})`);
  assert.equal(note.length, 1, 'una nota PDF'); assert.equal(note[0].lookup(PDFName.of('Contents')).decodeText(), 'Controllare la data di nascita');
  assert.deepEqual(errors, []);
  assert.deepEqual(esterne, [], 'nessuna richiesta fuori dal dispositivo');
  console.log('PASS Pixel 7: ricerca con conteggio, evidenziatore, «Oscura tutti», oscuramento vero verificato sul file, nota PDF, compressione che tiene il testo; nessuna richiesta esterna.');
} finally { await browser?.close(); server.kill(); }
