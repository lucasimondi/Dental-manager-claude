// PO 2026-12-12: edit and delete a registered payment from the patient card
// (same synthetic fixture as pagamenti-collegare, no network).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-pagamenti-modifica';
await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5182', '--strictPort'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5182')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
  for (const viewport of [{ width: 412, height: 915 }, { width: 1280, height: 800 }]) {
    const page = await browser.newPage({ viewport }); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.fulfill({ json: [] }));
    await page.goto('http://127.0.0.1:5182/tests/visual/pagamenti-collegare.html');
    const edit = page.getByRole('button', { name: /^Modifica il pagamento di .*500/ });
    await edit.waitFor();
    for (const b of [edit, page.getByRole('button', { name: /^Elimina il pagamento di .*500/ })]) {
      const bb = await b.boundingBox(); assert.ok(bb.width >= 40 && bb.height >= 40, 'button ≥ 40px');
    }
    await page.screenshot({ path: `${out}/${viewport.width}-lista.png`, fullPage: true });
    await edit.click();
    const imp = page.getByLabel('Importo', { exact: true });
    await imp.fill('0');
    await page.getByRole('button', { name: 'Salva' }).click();
    await page.getByRole('alert').waitFor();
    await imp.fill('450');
    await page.getByLabel('Data', { exact: true }).fill('2026-07-30');
    await page.getByLabel('Metodo', { exact: true }).selectOption('Bonifico');
    await page.getByLabel('Piano', { exact: true }).selectOption('40');
    await page.screenshot({ path: `${out}/${viewport.width}-modifica.png` });
    await page.getByRole('button', { name: 'Salva' }).click();
    await page.waitForFunction(() => { const p = window.__payments.find((x) => x.id === 16); return p.importo === 450 && p.data === '2026-07-30' && p.metodo === 'Bonifico' && p.pianoId === 40; });
    assert.equal(await page.getByText('Modifica pagamento').count(), 0);
    page.once('dialog', (d) => d.dismiss());
    await page.getByRole('button', { name: /^Elimina il pagamento di .*600/ }).click();
    assert.equal(await page.evaluate(() => window.__payments.length), 3, 'cancel keeps the payment');
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: /^Elimina il pagamento di .*600/ }).click();
    await page.waitForFunction(() => window.__payments.length === 2 && !window.__payments.some((x) => x.id === 5));
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(scroll <= 1, 'no horizontal scroll');
    await page.screenshot({ path: `${out}/${viewport.width}-dopo.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await page.close();
  }
  await browser.close();
  console.log('pagamenti-modifica PASS');
} finally { server.kill(); }
