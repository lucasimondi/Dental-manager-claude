// RADIOGRAFIE: synthetic data only. Upload DICOM, open panoramic, calibrate, measure, draw implant/crown/post, save.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-radiografie'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5187', '--strictPort'], { stdio: 'ignore' });
let browser;
const trascina = async (page, da, a, passi = 8) => {
  const box = await page.locator('.rxv-tela canvas').boundingBox();
  await page.mouse.move(box.x + da[0], box.y + da[1]); await page.mouse.down();
  await page.mouse.move(box.x + a[0], box.y + a[1], { steps: passi }); await page.mouse.up();
};
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5187')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [nome, dev] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['tablet', { viewport: { width: 820, height: 1180 } }]]) { // telefono: radiografie-telefono.mjs
    const context = await browser.newContext({ ...dev, deviceScaleFactor: 1, hasTouch: false, isMobile: false });
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? (/millimetri/.test(d.message()) ? '30' : 'Controllo 36') : undefined));
    await page.route('**/*', (route) => (new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
    await page.goto('http://127.0.0.1:5187/tests/visual/radiografie.html');
    await page.getByText('OPT_marzo').waitFor();
    // Carica un DICOM (senza estensione: riconosciuto dalla firma DICM)
    const buf = await page.evaluate(async () => Array.from(new Uint8Array(await window.rxTest.dicom().arrayBuffer())));
    await page.getByTestId('rx-input').setInputFiles({ name: 'IMG0001', mimeType: 'application/octet-stream', buffer: Buffer.from(buf) });
    await page.getByRole('button', { name: 'Apri IMG0001' }).waitFor();
    assert.equal(await page.getByRole('alert').count(), 0, await page.getByRole('alert').allInnerTexts().then(String));
    const scritte = await page.evaluate(() => window.rxTest.scritture);
    assert.ok(scritte.some((p) => /^paziente-test\/rx\/\d+_LABEL_IMG0001\.dcm$/.test(p)), String(scritte));
    assert.ok(scritte.some((p) => /^paziente-test\/rx\/meta\/\d+_LABEL_IMG0001\.dcm\.jpg$/.test(p)), 'anteprima DICOM');
    await page.screenshot({ path: `${out}/${nome}-elenco.png`, fullPage: true });

    // DICOM: calibrata dal file
    await page.getByRole('button', { name: 'Apri IMG0001' }).click();
    await page.locator('.rxv-cal.ok').waitFor();
    assert.match(await page.locator('.rxv-cal').innerText(), /Calibrata · dal DICOM/);
    await page.locator('.rxv-strumenti').getByRole('button', { name: 'Righello' }).click();
    const tela = await page.locator('.rxv-tela').boundingBox();
    await trascina(page, [tela.width * 0.3, tela.height * 0.5], [tela.width * 0.6, tela.height * 0.5]);
    await page.getByRole('button', { name: /Misure \(1\)/ }).click();
    const misura = await page.locator('.rxv-elenco').innerText();
    assert.match(misura, /Misura \d+,\d mm/);
    await page.screenshot({ path: `${out}/${nome}-dicom.png` });
    await page.getByRole('button', { name: 'Chiudi' }).click(); // conferma «chiudere senza salvare» accettata

    // Panoramica PNG: non calibrata → calibra → impianto, corona, perno, angolo, nota → salva
    await page.getByRole('button', { name: 'Apri OPT_marzo' }).click();
    await page.locator('.rxv-cal').waitFor();
    assert.match(await page.locator('.rxv-cal').innerText(), /Non calibrata/);
    await page.locator('.rxv-strumenti').getByRole('button', { name: 'Calibra' }).click();
    const t2 = await page.locator('.rxv-tela').boundingBox();
    await trascina(page, [t2.width * 0.2, t2.height * 0.2], [t2.width * 0.5, t2.height * 0.2]);
    await page.locator('.rxv-cal.ok').waitFor();
    assert.match(await page.locator('.rxv-cal').innerText(), /manuale/);
    await page.locator('.rxv-strumenti').getByRole('button', { name: 'Impianto' }).click();
    await page.getByLabel('Misure della prossima sagoma').getByRole('combobox').nth(0).selectOption('4.1');
    await page.getByLabel('Misure della prossima sagoma').getByRole('combobox').nth(1).selectOption('11.5');
    await trascina(page, [t2.width * 0.47, t2.height * 0.55], [t2.width * 0.47, t2.height * 0.75]);
    await page.getByLabel('Misure della sagoma selezionata').getByPlaceholder('es. 36').fill('36');
    await page.locator('.rxv-strumenti').getByRole('button', { name: 'Corona' }).click();
    await trascina(page, [t2.width * 0.6, t2.height * 0.5], [t2.width * 0.6, t2.height * 0.38]);
    await page.locator('.rxv-strumenti').getByRole('button', { name: 'Perno' }).click();
    await trascina(page, [t2.width * 0.35, t2.height * 0.5], [t2.width * 0.35, t2.height * 0.72]);
    await page.locator('.rxv-strumenti').getByRole('button', { name: 'Angolo' }).click();
    await trascina(page, [t2.width * 0.7, t2.height * 0.3], [t2.width * 0.8, t2.height * 0.5]);
    const box = await page.locator('.rxv-tela canvas').boundingBox();
    await page.mouse.click(box.x + t2.width * 0.9, box.y + t2.height * 0.5);
    await page.locator('.rxv-strumenti').getByRole('button', { name: 'Nota' }).click();
    await page.mouse.click(box.x + t2.width * 0.15, box.y + t2.height * 0.85);
    await page.getByRole('button', { name: /Misure \(\d+\)/ }).click();
    const elenco = await page.locator('.rxv-elenco').innerText();
    assert.match(elenco, /Calibrazione 30,0 mm/);
    assert.match(elenco, /Impianto Ø 4,1 × 11,5 mm · dente 36/);
    assert.match(elenco, /Corona 9 × 8 mm/);
    assert.match(elenco, /Perno Ø 1,4 × 14 mm/);
    assert.match(elenco, /Angolo \d+,\d°/);
    assert.match(elenco, /Nota «Controllo 36»/);
    await page.getByRole('button', { name: 'Misure (6)' }).click();
    await page.screenshot({ path: `${out}/${nome}-panoramica.png` });
    // annulla e ripristino con «Sposta»: seleziona l'impianto dall'elenco
    await page.getByRole('button', { name: 'Salva', exact: true }).click();
    await page.getByRole('button', { name: 'Salvato ✓' }).waitFor();
    const json = await page.evaluate(async () => { const k = [...window.rxTest.archivio.keys()].find((x) => x.endsWith('OPT_marzo.png.json')); return k && JSON.parse(await window.rxTest.archivio.get(k).text()); });
    assert.equal(json.figure.length, 6); assert.equal(json.fonteCalibrazione, 'manuale'); assert.ok(json.mmPerPx > 0);
    const piccoli = await page.locator('.rxv button').evaluateAll((b) => b.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 44).map((x) => x.textContent));
    assert.deepEqual(piccoli, [], 'tasti sotto 44px');
    await page.getByRole('button', { name: 'Chiudi' }).click();
    await page.getByText('Misure', { exact: true }).first().waitFor();
    // riapro: i disegni tornano
    await page.getByRole('button', { name: 'Apri OPT_marzo' }).click();
    await page.getByRole('button', { name: 'Misure (6)' }).waitFor();
    await page.getByRole('button', { name: 'Chiudi' }).click();
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${nome}`);
  }
} finally { await browser?.close(); server.kill(); }
