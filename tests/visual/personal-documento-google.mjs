// PO 2026-11-30 (phone screenshot): a Google Doc (curriculum) opened from Personal was all black and its
// buttons were under the dock. Pixel 7: the viewer fits inside the window (footer above the dock), a Google
// Doc shows its PDF preview, a Word file shows a clear message instead of a black page.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
const out = 'tests/visual/results-personal-documento-google'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5187', '--strictPort'], { stdio: 'ignore' });
const pdf = await PDFDocument.create(); const font = await pdf.embedFont(StandardFonts.Helvetica);
pdf.addPage([595, 842]).drawText('Curriculum di prova', { x: 60, y: 760, size: 28, font });
const PDF = Buffer.from(await pdf.save()).toString('base64');
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5187')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const tipo of ['google', 'word']) {
    const context = await browser.newContext({ ...devices['Pixel 7'] }); const page = await context.newPage(); const errors = []; const chiamate = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      if (u.hostname.endsWith('supabase.co')) return json(u.pathname.includes('/auth/') ? { access_token: 't', user: { id: 'u' } } : []);
      if (u.hostname === 'script.google.com' && req.postDataJSON()?.azione === 'pdf_da_word') { chiamate.push(req.postDataJSON()); return json({ ok: true, id: 'd9', titolo: 'Prova (PDF)' }); }
      if (u.hostname === 'script.google.com') return json(tipo === 'google' ? { ok: true, nome: 'CV_prova.pdf', mime: 'application/pdf', dati: PDF } : { ok: true, nome: 'lettera.docx', mime: 'application/octet-stream', dati: 'AAAA' });
      return route.abort();
    });
    await page.goto(`http://127.0.0.1:5187/tests/visual/personal-documento-google.html?tipo=${tipo}`);
    await page.locator('.pp-documento-intero footer').waitFor();
    if (tipo === 'google') await page.locator('.pp-anteprima-pdf canvas').first().waitFor({ timeout: 20000 });
    else await page.getByText(/Anteprima non disponibile per questo tipo di file/).waitFor();
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => ({ footer: document.querySelector('.pp-documento-intero footer').getBoundingClientRect().bottom, dock: document.querySelector('.dock-finto').getBoundingClientRect().top }));
    assert.ok(m.footer <= m.dock + 0.5, `footer above the dock: ${JSON.stringify(m)}`);
    await page.getByRole('button', { name: 'Scarica per allegare' }).waitFor();
    await page.getByRole('button', { name: 'Trasforma in PDF' }).waitFor();
    await page.screenshot({ path: `${out}/${tipo}.png` });
    await page.getByRole('button', { name: 'Trasforma in PDF' }).click();
    await page.waitForFunction(() => window.pdfTest.aperte.length === 1);
    assert.deepEqual(await page.evaluate(() => window.pdfTest), { aperte: [{ tipo: 'documento', id: 'd9' }], messaggi: ['PDF creato: Prova (PDF)'], chiusi: 1 });
    assert.equal(chiamate[0].id, tipo === 'word' ? 'd2' : 'd1');
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log('personal-documento-google PASS Pixel 7: Google Doc preview drawn, Word message, footer above the dock, «Trasforma in PDF» calls pdf_da_word and opens the new PDF.');
} finally { await browser?.close(); server.kill(); }
