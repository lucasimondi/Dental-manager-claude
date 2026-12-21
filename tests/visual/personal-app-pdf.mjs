// PDF-APP — Pixel 7, light and dark: «Poliedron PDF» opens on its Home (Apri un PDF, Firma, Compila modulo,
// tool grid, Dal telefono / Poliedron / Da Scan, PDF recenti). A synthetic PDF chosen from «Firma» opens the
// manager with the signature pad; «Scansiona» opens Scan's scanner inside the PDF app. Nothing leaves the device.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
const out = 'tests/visual/results-personal-app-pdf'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5181', '--strictPort'], { stdio: 'ignore' });
let browser;
const pdfFinto = async () => { const d = await PDFDocument.create(); const p = d.addPage([595, 842]); p.drawText('MODULO DI PROVA', { x: 60, y: 760, size: 22, font: await d.embedFont(StandardFonts.HelveticaBold) }); return Buffer.from(await d.save()); };
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5181')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const schema of ['light', 'dark']) {
    const context = await browser.newContext({ ...devices['Pixel 7'], colorScheme: schema }); const page = await context.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.goto('http://127.0.0.1:5181/tests/visual/personal-app-pdf.html');
    await page.getByText('Nessun PDF recente').waitFor();
    assert.ok(await page.evaluate(() => document.body.classList.contains('scan-app') && document.body.classList.contains('pdf-app')));
    for (const n of ['Apri un PDF', 'Firma', 'Compila modulo', 'Pagine', 'Testo e timbro', 'Comprimi', 'Unisci in un PDF', 'Scansiona', 'Dal telefono', 'Poliedron', 'Da Scan']) await page.getByRole('button', { name: n }).first().waitFor();
    assert.equal(await page.locator('.scan-griglia .scan-strumento').count(), 8);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'no horizontal overflow on Home');
    await page.screenshot({ path: `${out}/${schema}-1-home.png` });
    if (schema === 'light') {
      // Firma → choose a PDF → manager opens with the signature pad.
      const chooser = page.waitForEvent('filechooser');
      await page.locator('.pdf-hero-firma').click();
      await (await chooser).setFiles({ name: 'modulo.pdf', mimeType: 'application/pdf', buffer: await pdfFinto() });
      await page.locator('.pdf-manager').waitFor();
      await page.locator('[aria-label="Firma, sigla o data"]').waitFor(); // the signature pad opens by itself
      await page.screenshot({ path: `${out}/${schema}-2-firma.png` });
      // Unisci in un PDF → Scan's scanner page inside the PDF app (fresh page, same context).
      const p2 = await context.newPage(); p2.on('pageerror', (e) => errors.push(e.message));
      await p2.goto('http://127.0.0.1:5181/tests/visual/personal-app-pdf.html');
      await p2.getByText(/Nessun PDF recente|modulo/).first().waitFor();
      await p2.locator('.pdf-strumento-unisci').click();
      await p2.locator('.pp-pagina-titolo', { hasText: 'Scanner' }).waitFor();
      await p2.screenshot({ path: `${out}/${schema}-3-scanner.png` });
      // SCAN-INDIETRO (PO 2026-12-15): Poliedron › Annulla, poi il tasto Indietro del telefono torna alla Home (prima usciva dall'app).
      await p2.getByRole('button', { name: 'Poliedron' }).last().click(); await p2.locator('.scan-finestra').waitFor();
      await p2.locator('.scan-finestra-annulla').click(); await p2.locator('.scan-finestra').waitFor({ state: 'detached' });
      await p2.goBack(); await p2.waitForTimeout(300);
      assert.ok(p2.url().includes('personal-app-pdf'), 'Indietro resta nell\'app'); assert.equal(await p2.locator('.pp-pagina-titolo').count(), 0); await p2.locator('.pdf-home').waitFor();
      // POLIEDRA-PDF-PRO fase 1: dentro l'APK (ponte PoliedraPdf simulato) «Scansiona» usa lo scanner di Google:
      // le pagine arrivano già ritagliate (nessuna seconda prospettiva), niente viewport-fit, tema mandato all'app.
      const p3 = await context.newPage(); p3.on('pageerror', (e) => errors.push(e.message));
      await p3.addInitScript(() => {
        window.__inviati = [];
        window.PoliedraPdf = { postMessage(m) {
          const d = JSON.parse(m); window.__inviati.push(d);
          const rispondi = (x) => setTimeout(() => window.PoliedraPdf.onmessage?.({ data: JSON.stringify(x) }), 0);
          if (d.tipo === 'capacita') rispondi({ tipo: 'capacita', lista: ['scanner_google', 'fotocamera', 'condividi', 'salva', 'tema'] });
          if (d.tipo === 'scansiona') {
            const c = new OffscreenCanvas(620, 877), g = c.getContext('2d');
            g.fillStyle = '#fff'; g.fillRect(0, 0, 620, 877); g.fillStyle = '#111'; g.font = 'bold 40px sans-serif'; g.fillText('PAGINA GOOGLE', 60, 120);
            c.convertToBlob({ type: 'image/jpeg' }).then((b) => b.arrayBuffer()).then((a) => {
              let s = ''; new Uint8Array(a).forEach((x) => { s += String.fromCharCode(x); });
              rispondi({ tipo: 'scansione', files: [{ nome: 'Scansione 01.jpg', mime: 'image/jpeg', dati: btoa(s) }] });
            });
          }
        } };
      });
      await p3.goto('http://127.0.0.1:5181/tests/visual/personal-app-pdf.html');
      await p3.locator('.pdf-home').waitFor();
      await p3.evaluate(() => import('/personal/src/pdf/nativo.js').then((m) => m.avviaApk()));
      assert.ok(await p3.evaluate(() => document.body.classList.contains('pp-apk')));
      assert.doesNotMatch(await p3.evaluate(() => document.querySelector('meta[name="viewport"]').content), /viewport-fit/);
      await p3.locator('.pdf-strumento-scanner').click();
      await p3.locator('.pp-pagina-titolo', { hasText: 'Scanner' }).waitFor();
      await p3.locator('.pp-scansione-pagina img').first().waitFor();
      assert.equal(await p3.locator('.pp-scan-auto').count(), 0, 'pagina Google non rifatta in prospettiva');
      assert.equal(await p3.locator('.scan-camera').count(), 0, 'nessuna fotocamera della pagina');
      const tipi = await p3.evaluate(() => window.__inviati.map((m) => m.tipo));
      for (const t of ['tema', 'capacita', 'pronto', 'scansiona']) assert.ok(tipi.includes(t), t);
      await p3.screenshot({ path: `${out}/${schema}-4-scanner-google.png` });
    }
    assert.deepEqual(errors, [], errors.join('\n'));
    await context.close();
  }
  console.log('personal-app-pdf PASS');
} finally { await browser?.close(); server.kill(); }
