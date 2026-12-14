// DA-PRENDERE (PO 2026-12-14): soldi da prendere e preventivi eseguiti, telefono e computer, chiaro e scuro.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-da-prendere';
await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5182', '--strictPort'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5182')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
  for (const tema of ['chiaro', 'scuro']) for (const viewport of [{ width: 412, height: 915 }, { width: 1280, height: 800 }]) {
    const page = await browser.newPage({ viewport }); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.fulfill({ json: [] }));
    await page.goto(`http://127.0.0.1:5182/tests/visual/da-prendere.html?tema=${tema}`);
    const dp = page.locator('.dp');
    await dp.waitFor();
    const testo = await dp.innerText();
    assert.match(testo, /Da prendere ora/);
    assert.match(testo, /3\.?010\s€/);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(scroll <= 0, `scroll orizzontale ${scroll}px`);
    await page.screenshot({ path: `${out}/${tema}-${viewport.width}-soldi.png`, fullPage: true });
    await dp.getByRole('button', { name: /^Incassa/ }).first().click();
    assert.equal(await page.evaluate(() => window.__incassa), 1);
    await dp.getByRole('tab', { name: /Preventivi eseguiti/ }).click();
    assert.match(await dp.innerText(), /3 di 5 cure/);
    const scroll2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(scroll2 <= 0, `scroll orizzontale preventivi ${scroll2}px`);
    await page.screenshot({ path: `${out}/${tema}-${viewport.width}-preventivi.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await page.close();
  }
  await browser.close();
  console.log('da-prendere PASS');
} finally { server.kill(); }
