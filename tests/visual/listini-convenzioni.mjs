// LISTINI-CONVENZIONI — Pixel 7, synthetic patient (tests/visual/patient-entry fixture, no account,
// no network writes): a patient with a convention price list gets its prices when a voce is picked,
// voci without a convention price keep the base price, voci only in the convention are offered;
// a patient without a list keeps the base prices.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-listini-convenzioni'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5192', '--strictPort'], { stdio: 'ignore' });
let browser;
const scegli = async (page, cerca, voce) => {
  const campo = page.getByRole('combobox', { name: /Prestazione \d/ }).last();
  await campo.fill(cerca);
  await page.getByRole('option', { name: new RegExp(voce) }).click();
  return page.getByLabel(/Prezzo prestazione \d/).last().inputValue();
};
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5192')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());

  await page.goto('http://127.0.0.1:5192/tests/visual/patient-entry.html?listino=1');
  await page.locator('.patient-record-windows').waitFor();
  assert.equal(await page.locator('.patient-clean-listino').innerText(), 'Listino Convenzione Test');
  await page.screenshot({ path: `${out}/1-scheda.png` });
  await page.getByRole('button', { name: '+ Aggiungi' }).click();
  assert.equal(await page.locator('.patient-entry-listino').innerText(), 'Prezzi listino Convenzione Test');
  assert.equal(await scegli(page, 'Ottur', 'Otturazione estetica'), '70');
  await page.getByRole('button', { name: '+ Altra prestazione' }).click();
  assert.equal(await scegli(page, 'Visita', 'Visita di controllo'), '0', 'no convention price = base price');
  await page.getByRole('button', { name: '+ Altra prestazione' }).click();
  assert.equal(await scegli(page, 'scheletrato', 'Modifica scheletrato'), '350', 'voce only in the convention');
  await page.screenshot({ path: `${out}/2-prestazioni.png`, fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll');

  await page.goto('http://127.0.0.1:5192/tests/visual/patient-entry.html');
  await page.locator('.patient-record-windows').waitFor();
  assert.equal(await page.locator('.patient-clean-listino').count(), 0);
  await page.getByRole('button', { name: '+ Aggiungi' }).click();
  assert.equal(await page.locator('.patient-entry-listino').count(), 0);
  assert.equal(await scegli(page, 'Ottur', 'Otturazione estetica'), '100', 'base price without a list');
  assert.equal(await page.getByRole('option', { name: /Modifica scheletrato/ }).count(), 0);
  assert.deepEqual(errors, []);
  console.log('listini-convenzioni PASS');
} finally { await browser?.close(); server.kill(); }
