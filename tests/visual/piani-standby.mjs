// PIANI-STANDBY + FATTURA-RIMBORSO-DA-PRESTAZIONI — Pixel 7, synthetic plans, no network.
// Two plans: state chip per plan; Standby closes the plan (its to-do no longer counted), Apri reopens it;
// «+ Prestazione» passes that plan; ticked prestazioni open Fattura / Rimborso filled.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-piani-standby'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5183', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5183')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('http://127.0.0.1:5183/tests/visual/piani-standby.html');
  await page.locator('.patient-dental-plan-head').first().waitFor();
  assert.equal(await page.locator('.patient-dental-plan-head').count(), 2);
  assert.deepEqual(await page.locator('.patient-dental-plan-tools .patient-dental-plan-stato').allInnerTexts(), ['In attesa', 'Accettato']);
  assert.equal(await page.locator('.patient-dental-row').count(), 6);
  await page.locator('.patient-dental-history').screenshot({ path: `${out}/1-due-piani.png` });
  // Piano A → Standby: closes, its 3 to-do leave «Da eseguire».
  await page.getByRole('button', { name: /Stato del piano Piano A: In attesa/ }).click();
  await page.locator('.patient-dental-plan-states').screenshot({ path: `${out}/2-menu-stato.png` });
  await page.locator('.patient-dental-plan-states button.is-rifiutato').click();
  assert.equal(await page.evaluate(() => window.__plans.find((p) => p.id === 'pA').stato), 'rifiutato');
  assert.equal(await page.locator('.patient-dental-row').count(), 3);
  assert.match(await page.locator('.patient-dental-plan-head').first().innerText(), /Standby[\s\S]*Apri/);
  assert.equal(await page.getByRole('button', { name: 'Aggiungi prestazione al piano Piano A' }).count(), 0);
  assert.match(await page.locator('.patient-dental-history-head').innerText(), /Tutte 3[\s\S]*Da eseguire 2/);
  await page.locator('.patient-dental-history').screenshot({ path: `${out}/3-standby-chiuso.png` });
  // «Tutte» ticks only what is in view.
  await page.locator('.patient-dental-pickall input').check();
  assert.match(await page.locator('.patient-dental-quote-create').innerText(), /3 prestazioni/);
  await page.locator('.patient-dental-pickall input').uncheck();
  // Apri shows it again (still Standby).
  await page.getByRole('button', { name: 'Apri il piano Piano A' }).click();
  assert.equal(await page.locator('.patient-dental-row').count(), 6);
  await page.getByRole('button', { name: 'Chiudi il piano Piano A' }).click();
  assert.equal(await page.locator('.patient-dental-row').count(), 3);
  // «+ Prestazione» on the accepted plan.
  await page.getByRole('button', { name: 'Aggiungi prestazione al piano Preventivo' }).click();
  assert.equal(await page.evaluate(() => window.__add.planId), 'pB');
  // Fattura / Rimborso from ticked rows.
  assert.equal(await page.locator('.patient-dental-fiscal button:disabled').count(), 2);
  await page.getByRole('checkbox', { name: 'Includi nel preventivo: Estrazione sul 44' }).check();
  await page.getByRole('checkbox', { name: 'Includi nel preventivo: Devitalizzazione sul 23' }).check();
  await page.locator('.patient-dental-quotebar').screenshot({ path: `${out}/4-barra-fattura-rimborso.png` });
  await page.getByRole('button', { name: /Genera rimborso/ }).click();
  const f = await page.evaluate(() => window.__fiscale);
  assert.equal(f.tipo, 'rimborso');
  assert.deepEqual(f.voci.map((v) => [v.desc, v.importo]), [['Estrazione (d.44)', '50'], ['Devitalizzazione (d.23)', '90']]);
  await page.getByRole('button', { name: /Genera fattura/ }).click();
  assert.equal(await page.evaluate(() => window.__fiscale.tipo), 'fattura');
  // Back to Accettato reopens the plan.
  await page.getByRole('button', { name: /Stato del piano Piano A: Standby/ }).click();
  await page.locator('.patient-dental-plan-states button.is-accettato').click();
  assert.equal(await page.locator('.patient-dental-row').count(), 6);
  await page.screenshot({ path: `${out}/5-pagina.png`, fullPage: true });
  assert.deepEqual(errors, []);
  console.log('piani-standby PASS');
} finally { await browser?.close(); server.kill(); }
