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
    // From the record: several teeth in place, a low bar, no list until letters are typed.
    const barra = p.locator('.pdc-barra'), campo = barra.getByRole('combobox', { name: 'Prestazione' }), lista = barra.locator('[role=option]'), scheda = (n) => p.locator('.patient-dental-chart').getByRole('button', { name: new RegExp(`^Dente ${n} `) });
    const scelti = () => p.locator('.patient-dental-chart button[aria-pressed="true"]').count(), aggiungi = () => barra.getByRole('button', { name: /^Aggiungi/ });
    for (const n of [21, 22, 23]) await scheda(n).click();
    assert.equal(await scelti(), 3); assert.ok((await barra.boundingBox()).height < 125, 'the bar stays low'); await foto('0-scheda-denti');
    await campo.click(); assert.equal(await lista.count(), 0, 'no list before typing'); await campo.pressSequentially('ot'); assert.deepEqual(await lista.allInnerTexts().then((t) => t.map((x) => x.split('\n')[0])), ['Otturazione']); assert.ok((await barra.boundingBox()).height < 125, 'still low while typing'); await foto('0-scheda-tendina');
    await lista.first().click(); assert.equal(await lista.count(), 0); assert.match(await aggiungi().innerText(), /285,00/); await foto('0-scheda-prezzo');
    await barra.getByLabel('Piano di cura').selectOption({ label: 'Impianto 36' }); await aggiungi().click();
    await p.waitForFunction(() => window.__plans.find((x) => x.id === 1).voci.length === 6); await barra.waitFor({ state: 'detached' }); assert.equal(await scelti(), 0, 'teeth are released');
    // Another cure on the same tooth: tap it again, or «Un'altra».
    await scheda(21).click(); await barra.getByLabel('Piano di cura').selectOption({ label: 'Impianto 36' }); await campo.fill('Estrazione'); await campo.press('Enter'); assert.match(await aggiungi().innerText(), /80,00/); await aggiungi().click(); await p.waitForFunction(() => window.__plans.find((x) => x.id === 1).voci.length === 7);
    await foto('0-scheda-fatto'); await p.getByRole('button', { name: 'Un’altra sul 21' }).click(); assert.equal(await scelti(), 1); await campo.waitFor(); await barra.getByRole('button', { name: 'Deseleziona i denti' }).click(); assert.equal(await scelti(), 0);
    const metti = async (testo, voce) => { await campo.fill(''); await campo.pressSequentially(testo); await barra.locator('[role=option]').filter({ hasText: voce }).click(); };
    await p.getByRole('button', { name: 'Piani di cura', exact: true }).click();
    await b('Nuovo piano di cura').waitFor(); await foto('1-elenco');
    await b('Nuovo piano di cura').click();
    assert.equal(await p.getByLabel('Nome del piano').inputValue(), 'Piano di cura 3');
    await dente(26).click(); await foto('2-dente'); await metti('imp', /^Impianto osteointegrato/);
    await barra.getByLabel('Sconto', { exact: true }).fill('10'); await foto('3-prezzo'); assert.match(await aggiungi().innerText(), /990,00/); await aggiungi().click(); await p.getByText('Impianto osteointegrato in Piano di cura 3').waitFor();
    let piano = await nuovo(); assert.deepEqual([piano.titolo, piano.voci[0].dente, piano.voci[0].prezzo, piano.voci[0].prezzoListino, piano.stato], ['Piano di cura 3', '26', 990, 1100, 'attivo']);
    assert.equal(await p.locator('.pdc-denti button[aria-pressed="true"]').count(), 0);
    // Same tooth again: the crown on that implant is not a duplicate. By hand, discount in euro.
    await dente(26).click(); await metti('corona', /^Corona su impianto/); await aggiungi().click(); await p.getByText('Corona su impianto in').waitFor();
    await b('Un’altra sul 26').click(); await campo.fill('Rimozione vecchia corona'); await campo.press('Enter'); await barra.getByLabel('Prezzo').fill('60,50'); await b('Sconto in euro').click(); await barra.getByLabel('Sconto', { exact: true }).fill('10');
    await foto('4-a-mano'); await aggiungi().click(); await p.getByText('Rimozione vecchia corona in').waitFor(); assert.equal((await nuovo()).voci[2].prezzo, 50.5);
    // Bridge; then the same cure twice asks first.
    for (const n of [45, 46, 47]) await dente(n).click();
    await metti('ponte', /^Ponte/); await foto('5-ponte'); await aggiungi().click(); await p.getByText('Ponte in ceramica in').waitFor();
    for (const n of [45, 46, 47]) await dente(n).click(); await metti('ponte', /^Ponte/); await aggiungi().click(); await p.getByText(/già preventivata/).waitFor(); await b(/^Aggiungi comunque/, false).waitFor(); await b('Deseleziona i denti').click();
    assert.equal((await nuovo()).voci.length, 4); assert.equal((await nuovo()).voci[3].dente, '45, 46, 47');
    await p.getByLabel('Nome del piano').fill('Riabilitazione'); await p.getByLabel('Nome del piano').press('Enter');
    await p.waitForFunction(() => window.__plans.at(-1).titolo === 'Riabilitazione'); await foto('6-piano');
    // Draft: leave one out, change one, discount on the total.
    await b('Prepara preventivo').click(); await p.getByLabel(/^Nel preventivo: Rimozione/).uncheck();
    await b(/^Modifica Corona su impianto/, false).click(); await barra.getByLabel('Prezzo').fill('700'); await foto('7-modifica'); await b(/^Salva/, false).click(); await barra.waitFor({ state: 'detached' });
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
    await b(/^Modifica Corona su impianto/, false).click(); await b('Eseguita').click(); await p.waitForFunction(() => window.__plans.at(-1).voci.some((v) => v.eseguita));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // Small height (keyboard open): the item panel still reaches its button.
    await dente(11).click(); await p.setViewportSize({ width: 412, height: 430 }); await campo.pressSequentially('i'); await foto('12-tastiera'); const tendina = await barra.getByRole('listbox').boundingBox(); assert.ok(tendina.y >= 0); await lista.first().click(); const box = await aggiungi().boundingBox(); assert.ok(box.y + box.height <= 430);
  }
  assert.deepEqual(errors, []);
  console.log('piano-dal-dente: PASS');
} finally { await browser?.close(); server.kill(); }
