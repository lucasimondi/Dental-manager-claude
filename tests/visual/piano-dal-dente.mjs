// PIANO-DAL-DENTE (PO 2026-12-22) — Pixel 7, synthetic data, no network: tooth → item → draft → PDF.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-piano-dal-dente', base = 'http://127.0.0.1:5188'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5188', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const errors = [];
  for (const tema of ['light', 'dark']) {
    const p = await (await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true })).newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' || r.request().url().startsWith('blob:') ? r.continue() : r.abort()));
    await p.goto(`${base}/tests/visual/preventivo-tre-tocchi.html?vista=scheda&tema=${tema}`);
    const foto = (n) => p.screenshot({ path: `${out}/${n}-${tema}.png` }), b = (name, exact = true) => p.locator('.pdc').getByRole('button', { name, exact }), dente = (n) => p.locator('.pdc-denti').getByRole('button', { name: new RegExp(`^Dente ${n}`) });
    const nuovo = () => p.evaluate(() => window.__plans.at(-1));
    // From the record: one tap on a tooth opens the item panel; what is already to do on it is on top.
    await p.locator('.patient-dental-chart').getByRole('button', { name: /^Dente 21 / }).click();
    await p.locator('.pdc').getByRole('heading', { name: 'Dente 21' }).waitFor(); await b('Annulla').click(); await b('Indietro').click(); await b('Chiudi').click();
    await p.locator('.patient-dental-chart').getByRole('button', { name: /^Dente 14 / }).click(); await p.getByText('Da fare, € 1.500,00').waitFor(); await foto('0-dalla-scheda');
    assert.equal(await p.getByLabel('Nome del piano').inputValue(), 'Ponte');
    await b(/^Segna eseguita/, false).click(); await p.waitForFunction(() => window.__plans.find((x) => x.id === 2).voci[0].eseguita); await b('Fatto').click(); await b('Indietro').click(); await b('Chiudi').click();
    await p.getByRole('button', { name: 'Piani di cura', exact: true }).click();
    await b('Nuovo piano di cura').waitFor(); await foto('1-elenco');
    await b('Nuovo piano di cura').click();
    assert.equal(await p.getByLabel('Nome del piano').inputValue(), 'Piano di cura 3');
    await dente(26).click(); await foto('2-dente');
    await b(/^Impianto osteointegrato/, false).click(); await b('10%').click(); await foto('3-prezzo');
    assert.match(await p.locator('.pdc-pannello-piede').innerText(), /990,00/);
    await b('Aggiungi al piano').click(); await p.getByText('Nel piano: Impianto osteointegrato').waitFor();
    let piano = await nuovo(); assert.deepEqual([piano.titolo, piano.voci[0].dente, piano.voci[0].prezzo, piano.voci[0].prezzoListino, piano.stato], ['Piano di cura 3', '26', 990, 1100, 'attivo']);
    // Same tooth again: the crown on that implant is not a duplicate. By hand, discount in euro.
    await b(/^Corona su impianto/, false).click(); await b('Aggiungi al piano').click(); await p.getByText('Nel piano: Corona su impianto').waitFor();
    await b(/Scrivi a mano/, false).click(); assert.ok(await b('Aggiungi al piano').isDisabled());
    await p.getByLabel('Nome della prestazione').fill('Rimozione vecchia corona'); await p.getByLabel('Prezzo').fill('60,50'); await b('Sconto in euro').click(); await p.getByLabel('Sconto', { exact: true }).fill('10');
    await foto('4-a-mano'); await b('Aggiungi al piano').click(); await p.getByText('Nel piano: Rimozione').waitFor(); await b('Fatto').click();
    assert.equal((await nuovo()).voci[2].prezzo, 50.5);
    // Bridge; then the same cure twice asks first.
    for (const n of [45, 46, 47]) await dente(n).click();
    await b(/^Ponte in ceramica/, false).click(); await foto('5-ponte'); await b('Aggiungi al piano').click(); await p.getByText('Nel piano: Ponte').waitFor();
    await b(/^Ponte in ceramica/, false).click(); await b('Aggiungi al piano').click(); await p.getByText(/già preventivata/).waitFor(); await b('Aggiungi comunque').waitFor(); await b('Annulla').click();
    assert.equal((await nuovo()).voci.length, 4); assert.equal((await nuovo()).voci[3].dente, '45, 46, 47');
    await p.getByLabel('Nome del piano').fill('Riabilitazione'); await p.getByLabel('Nome del piano').press('Enter');
    await p.waitForFunction(() => window.__plans.at(-1).titolo === 'Riabilitazione'); await foto('6-piano');
    // Draft: leave one out, change one, discount on the total.
    await b('Prepara preventivo').click(); await p.getByLabel(/^Nel preventivo: Rimozione/).uncheck();
    await b(/^Modifica Corona su impianto/, false).click(); await p.getByLabel('Prezzo').fill('700'); await foto('7-modifica'); await b('Salva').click();
    await b('Sconto totale in euro').click(); await p.getByLabel('Sconto totale', { exact: true }).fill('190'); await foto('8-bozza');
    assert.match(await p.locator('.pdc-piede').innerText(), /3\.000,00/); assert.match(await p.locator('.pdc-conti').innerText(), /solo per questo preventivo/);
    await b('Genera').click(); await p.locator('.pdc-foglio img').first().waitFor(); await p.waitForTimeout(300); await foto('9-documento');
    const doc = await p.evaluate(() => window.__documenti.at(-1)); assert.equal(doc.plan_snapshot.voci.length, 3); assert.equal((await nuovo()).sconto, 0, 'the plan keeps its own total');
    await b('Invia').click(); await p.getByText('File condiviso', { exact: false }).waitFor(); assert.equal(await p.evaluate(() => window.__condivisi.length), 1);
    const [file] = await Promise.all([p.waitForEvent('download'), b('Scarica').click()]); assert.match(file.suggestedFilename(), /Paola.*\.pdf$/);
    await b('Stampa').click(); await p.waitForFunction(() => window.__stampe.length === 1); assert.equal(await p.evaluate(() => window.__stampe[0]), 1);
    await p.emulateMedia({ media: 'print' }); await foto('10-stampa'); assert.ok(await p.locator('.stampa-pdf img').isVisible()); assert.equal(await p.locator('.pdc').isVisible(), false); await p.emulateMedia({ media: 'screen' });
    // Same draft again: the same document, no duplicate.
    const quanti = await p.evaluate(() => window.__documenti.length); await b('Modifica').click(); await b('Genera').click(); await p.locator('.pdc-foglio img').first().waitFor();
    assert.equal(await p.evaluate(() => window.__documenti.length), quanti);
    await b('Il paziente ha accettato').click(); await p.getByText('Accettato dal paziente').waitFor();
    await p.waitForFunction((id) => window.__documenti.find((d) => d.id === id).accettato_il, doc.id); assert.equal((await nuovo()).stato, 'accettato');
    // Back to the list: standby and refused are different.
    for (let i = 0; i < 3; i++) await b('Indietro').click();
    await b(/^Stato di Riabilitazione: Accettato/, false).click(); await foto('11-stati'); await b(/^Standby/, false).click(); await p.waitForFunction(() => window.__plans.at(-1).stato === 'standby');
    // Remove an item, with confirmation.
    await b(/^Riabilitazione/, false).click(); await b(/^Modifica Rimozione/, false).click(); await b('Togli').click(); await b('Sì, togli').click(); await p.waitForFunction(() => window.__plans.at(-1).voci.length === 3);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // Small height (keyboard open): the item panel still reaches its button.
    await dente(11).click(); await b(/^Otturazione/, false).click(); await p.setViewportSize({ width: 412, height: 430 }); await b('Aggiungi al piano').scrollIntoViewIfNeeded(); const box = await b('Aggiungi al piano').boundingBox(); assert.ok(box.y + box.height <= 430); await foto('12-tastiera');
  }
  assert.deepEqual(errors, []);
  console.log('piano-dal-dente: PASS');
} finally { await browser?.close(); server.kill(); }
