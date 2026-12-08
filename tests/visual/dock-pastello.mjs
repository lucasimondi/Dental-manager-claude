// TELEFONO-PASTELLO (PO 2026-12-08): dock nei colori Pastello; nascosto mentre la scheda paziente è aperta.
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-dock-pastello';
await mkdir(out, { recursive: true });
const PORT = 5195;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
  for (const tema of ['light', 'dark']) {
    const ctx = await browser.newContext(devices['Pixel 7']); const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.fulfill({ json: [] }));
    await page.goto(`http://127.0.0.1:${PORT}/tests/visual/dock-pastello.html?tema=${tema}`);
    const dock = page.locator('.poliedron-mobile-dock'); await dock.waitFor();
    const attivo = page.locator('.poliedron-mobile-dock__item.is-active');
    const colori = await attivo.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
    assert.deepEqual(colori, tema === 'light' ? ['rgb(90, 67, 192)', 'rgb(236, 230, 255)'] : ['rgb(228, 220, 255)', 'rgb(58, 47, 106)']);
    // Stesse voci e stessa misura dei tasti (44 px).
    assert.equal(await page.locator('.poliedron-mobile-dock__item').count(), 4);
    for (const b of await page.locator('.poliedron-mobile-dock__item').all()) { const r = await b.boundingBox(); assert.ok(r.width >= 44 && r.height >= 44); }
    await page.screenshot({ path: `${out}/pixel7-${tema}.png` });
    // Scheda paziente aperta: niente dock né poliedro sopra.
    await page.evaluate(() => document.body.classList.add('pol-scheda-aperta'));
    assert.equal(await dock.evaluate((el) => getComputedStyle(el).visibility), 'hidden');
    const orb = page.locator('.poliedron-orb');
    if (await orb.count()) assert.equal(await orb.first().evaluate((el) => getComputedStyle(el).visibility), 'hidden');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  await browser.close();
  console.log('dock-pastello PASS');
} finally { server.kill(); }
