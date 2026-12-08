// RADIOGRAFIE-IMPORTA: synthetic data only. Bulk import: DICOM matched by name+birth, by name only,
// homonyms left to the user, photo matched by file name, unknown file, ignored file; then upload.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-radiografie'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5188', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5188')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [nome, dev] of [['desktop', { viewport: { width: 1280, height: 900 } }], ['pixel7', devices['Pixel 7']]]) {
    const context = await browser.newContext({ ...dev, deviceScaleFactor: 1 });
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => (new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
    await page.goto('http://127.0.0.1:5188/tests/visual/radiografie.html?vista=importa');
    await page.getByRole('button', { name: 'Scegli cartella' }).waitFor();
    const bytes = (expr) => page.evaluate(async (e) => Array.from(new Uint8Array(await (await eval(e)).arrayBuffer())), expr);
    const files = [
      { name: 'IMG0001', mimeType: 'application/octet-stream', buffer: Buffer.from(await bytes("window.rxTest.dicom(200, 100, { nome: 'DOTTORE^BEPPE', nascita: '19600110' })")) },
      { name: 'IMG0002', mimeType: 'application/octet-stream', buffer: Buffer.from(await bytes("window.rxTest.dicom(200, 100, { nome: 'ROSSI^MARIO' })")) },
      { name: 'IMG0003.dcm', mimeType: 'application/dicom', buffer: Buffer.from(await bytes("window.rxTest.dicom(200, 100, { nome: 'NERI^PAOLO' })")) },
      { name: 'Verdi Anna OPT.png', mimeType: 'image/png', buffer: Buffer.from(await bytes('window.rxTest.panoramica(300, 150)')) },
      { name: 'DICOMDIR', mimeType: 'application/octet-stream', buffer: Buffer.from('x') },
    ];
    await page.getByTestId('importa-file').setInputFiles(files);
    await page.getByTestId('importa-riga').first().waitFor();
    assert.match(await page.getByTestId('importa-riepilogo').innerText(), /4 radiografie trovate · 1 file ignorati \(non immagini\) · 1 sicure · 1 da controllare · 2 senza paziente/);
    const sel = (f) => page.getByLabel(`Paziente per ${f}`);
    assert.equal(await sel('IMG0001').inputValue(), 'p-beppe');
    assert.equal(await sel('IMG0002').inputValue(), '');
    assert.equal(await sel('IMG0003.dcm').inputValue(), '');
    assert.equal(await sel('Verdi Anna OPT.png').inputValue(), 'p-anna');
    assert.match(await page.getByTestId('importa-riga').nth(1).innerText(), /più pazienti con lo stesso nome/);
    await page.screenshot({ path: `${out}/${nome}-importa-controlla.png`, fullPage: true });
    await sel('IMG0002').selectOption('p-r2');
    assert.equal(await page.getByRole('button', { name: 'Carica 3 panoramiche' }).count(), 1);
    await page.getByRole('button', { name: 'Carica 3 panoramiche' }).click();
    await page.getByText(/3 caricate\./).waitFor();
    const scritte = await page.evaluate(() => window.rxTest.scritture);
    assert.ok(scritte.some((p) => /^p-beppe\/rx\/\d+_LABEL_Panoramica_03-11-2025\.dcm$/.test(p)), String(scritte));
    assert.ok(scritte.some((p) => /^p-beppe\/rx\/meta\/.*\.dcm\.jpg$/.test(p)), 'anteprima');
    assert.ok(scritte.some((p) => /^p-r2\/rx\/\d+_LABEL_Panoramica_03-11-2025\.dcm$/.test(p)));
    assert.ok(scritte.some((p) => /^p-anna\/rx\/\d+_LABEL_Verdi_Anna_OPT\.png$/.test(p)));
    assert.ok(!scritte.some((p) => p.startsWith('p-r1/')), 'nessun file all\'omonimo non scelto');
    await page.screenshot({ path: `${out}/${nome}-importa-fatto.png`, fullPage: true });
    const largo = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(largo <= 0, `scroll orizzontale ${largo}px`);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${nome}`);
  }
} finally { await browser?.close(); server.kill(); }
