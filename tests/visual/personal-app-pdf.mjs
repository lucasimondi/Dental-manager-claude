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
      // PDF-PRO fase 1: dentro l'APK (ponte PoliedraPdf finto) «Scansiona» apre lo scanner Google; le due pagine
      // JPEG tornano già ritagliate e si apre lo scanner con le pagine. Annullato → si resta sulla Home.
      const jpeg = await p2.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 560; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 560); x.fillStyle = '#1E1B2E'; x.font = '28px sans-serif'; x.fillText('PAGINA GOOGLE', 40, 80); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; });
      for (const esito of ['annullata', 'pagine']) {
        const p3 = await context.newPage(); p3.on('pageerror', (e) => errors.push(e.message));
        await p3.addInitScript(([dati, esito]) => {
          window.__inviati = [];
          window.PoliedraPdf = { postMessage(m) { const x = JSON.parse(m); window.__inviati.push(x.tipo);
            const r = (y) => setTimeout(() => window.PoliedraPdf.onmessage({ data: JSON.stringify(y) }), 30);
            if (x.tipo === 'capacita') r({ tipo: 'capacita', elenco: ['scanner_google', 'ocr_google', 'codice_google'] });
            if (x.tipo === 'ocr') r({ tipo: 'ocr', id: x.id, pagine: [{ larghezza: 400, altezza: 560, testo: '', blocchi: [{ testo: '', box: [40, 50, 360, 90], righe: ['LUCE E GAS ESEMPIO', 'Totale da pagare 84,50 €', 'Scadenza 12/03/2026'].map((t, i) => ({ testo: t, box: [40, 50 + i * 40, 360, 80 + i * 40], parole: t.split(' ').map((w, j) => ({ testo: w, box: [40 + j * 60, 50 + i * 40, 90 + j * 60, 80 + i * 40] })) })) }] }] });
            if (x.tipo === 'codice') r({ tipo: 'codice', id: x.id, valore: 'PAGOPA|002|301000000012345678|01234567890|8450', formato: 256 });
            if (x.tipo === 'scansiona') r(esito === 'annullata' ? { tipo: 'scansione', annullata: true } : { tipo: 'scansione', files: [1, 2].map((n) => ({ nome: `Scansione ${n}.jpg`, mime: 'image/jpeg', dati })) });
          } };
        }, [jpeg, esito]);
        await p3.goto('http://127.0.0.1:5181/tests/visual/personal-app-pdf.html');
        await p3.locator('.pdf-home').waitFor();
        // Barra dell'ora (APK 0.1.5): dentro l'APK pp-apk sul body, niente viewport-fit, tema mandato all'app.
        await p3.evaluate(() => import('/personal/src/pdf/nativo.js').then((m) => m.avviaApk()));
        assert.ok(await p3.evaluate(() => document.body.classList.contains('pp-apk')));
        assert.doesNotMatch(await p3.evaluate(() => document.querySelector('meta[name="viewport"]').content), /viewport-fit/);
        assert.ok(await p3.evaluate(() => window.__inviati.includes('tema')));
        await p3.locator('.pdf-strumento-scanner').click();
        if (esito === 'annullata') {
          await p3.waitForFunction(() => window.__inviati.includes('scansiona'));
          await p3.waitForTimeout(300);
          assert.equal(await p3.locator('.pp-pagina-titolo').count(), 0, 'annullata: si resta sulla Home');
        } else {
          await p3.locator('.pp-pagina-titolo', { hasText: 'Scanner' }).waitFor();
          await p3.locator('.pp-scansione-pagina img').nth(1).waitFor();
          assert.equal(await p3.locator('.pp-scansione-pagina').count(), 2);
          assert.equal(await p3.locator('.pp-scan-auto').count(), 0, 'pagine Google: nessuna prospettiva rifatta');
          // PDF-PRO fase 2: l'OCR propone il titolo (non lo applica); «Leggi codice» legge l'avviso pagoPA.
          await p3.locator('.pp-proposta strong', { hasText: 'LUCE E GAS ESEMPIO - 12-03-2026 - 84,50 euro' }).waitFor();
          assert.equal(await p3.locator('input[placeholder="Es. Referto ecografia"]').inputValue(), '', 'la proposta non rinomina da sola');
          await p3.locator('.pp-leggi-codice').click();
          await p3.locator('.pp-codice-letto strong', { hasText: '84,50 € · scadenza 12/03/2026' }).waitFor();
          assert.equal(await p3.locator('input[placeholder="Es. Referto ecografia"]').inputValue(), 'Avviso pagoPA 345678');
          await p3.screenshot({ path: `${out}/${schema}-4-scanner-google.png` });
          await p3.locator('.pp-proposta').first().getByRole('button', { name: 'Usa' }).click();
          assert.equal(await p3.locator('input[placeholder="Es. Referto ecografia"]').inputValue(), 'LUCE E GAS ESEMPIO - 12-03-2026 - 84,50 euro');
          await p3.locator('.scan-output-actions .pp-bottone', { hasText: 'Archivia il PDF' }).click();
          await p3.locator('.pp-letto-codice input[type="date"]').waitFor();
          assert.equal(await p3.locator('.pp-letto-codice input[type="date"]').inputValue(), '2026-03-12');
          assert.equal(await p3.locator('.pp-letto-codice input[inputmode="decimal"]').inputValue(), '84,5');
          await p3.screenshot({ path: `${out}/${schema}-5-salva-pagopa.png` });
        }
        await p3.close();
      }
    }
    assert.deepEqual(errors, [], errors.join('\n'));
    await context.close();
  }
  console.log('personal-app-pdf PASS');
} finally { await browser?.close(); server.kill(); }
