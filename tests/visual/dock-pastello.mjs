// TELEFONO-PASTELLO + NAV-TELEFONO (PO 2026-12-08): «barra» a tutta larghezza in fondo con scritte e gemma al centro,
// oppure «solo gemma» in basso a destra; la gemma pastello non sparisce mai (anche col visore panoramiche aperto).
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
  const apri = async (params) => {
    const ctx = await browser.newContext(devices['Pixel 7']); const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.fulfill({ json: [] }));
    await page.goto(`http://127.0.0.1:${PORT}/tests/visual/dock-pastello.html?${params}`);
    await page.locator('.poliedron-orb').waitFor();
    await page.waitForTimeout(150);
    return { ctx, page, errors };
  };
  const W = 412;
  for (const tema of ['light', 'dark']) {
    // B «barra»
    const { ctx, page, errors } = await apri(`modo=barra&tema=${tema}`);
    const dock = page.locator('.poliedron-mobile-dock');
    const r = await dock.boundingBox();
    assert.equal(Math.round(r.x), 0); assert.equal(Math.round(r.width), W);
    const vh = await page.evaluate(() => window.innerHeight);
    assert.ok(Math.abs(r.y + r.height - vh) <= 1, 'barra attaccata al fondo');
    const attivo = page.locator('.poliedron-mobile-dock__item.is-active');
    const colori = await attivo.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
    assert.deepEqual(colori, tema === 'light' ? ['rgb(90, 67, 192)', 'rgb(236, 230, 255)'] : ['rgb(228, 220, 255)', 'rgb(58, 47, 106)']);
    assert.equal(await page.locator('.poliedron-mobile-dock__label:visible').count(), 4);
    for (const b of await page.locator('.poliedron-mobile-dock__item').all()) { const bb = await b.boundingBox(); assert.ok(bb.width >= 44 && bb.height >= 44); }
    const g = await page.locator('.poliedron-orb').boundingBox();
    assert.ok(Math.abs(g.x + g.width / 2 - W / 2) <= 1, 'gemma al centro');
    assert.ok(g.y < r.y, 'la gemma sporge sopra la barra');
    await page.screenshot({ path: `${out}/barra-${tema}.png` });
    // Visore panoramiche: barra nascosta, gemma visibile sopra il visore.
    await page.evaluate(() => { document.body.classList.add('pol-rx-aperto'); const v = document.createElement('div'); v.className = 'rxv'; v.style.cssText = 'position:fixed;inset:0;z-index:10050;background:#05070b'; document.body.appendChild(v); });
    assert.equal(await dock.evaluate((el) => getComputedStyle(el).visibility), 'hidden');
    const orb = page.locator('.poliedron-orb');
    assert.equal(await orb.evaluate((el) => getComputedStyle(el).visibility), 'visible');
    assert.equal(await orb.evaluate((el) => { const b = el.getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('.poliedron-orb') === el; }), true);
    await page.screenshot({ path: `${out}/visore-${tema}.png` });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // D «gemma»: nessuna barra, gemma in basso a destra.
  {
    const { ctx, page, errors } = await apri('modo=gemma');
    assert.equal(await page.locator('.poliedron-mobile-dock').count(), 0);
    const g = await page.locator('.poliedron-orb').boundingBox();
    const vh = await page.evaluate(() => window.innerHeight);
    assert.ok(W - (g.x + g.width) <= 16 && vh - (g.y + g.height) <= 40, 'gemma in basso a destra');
    await page.screenshot({ path: `${out}/gemma.png` });
    await ctx.close();
    assert.deepEqual(errors, []);
  }
  // Pannello con tutte le sezioni (modo «gemma»).
  {
    const { ctx, page, errors } = await apri('modo=gemma&sezioni=1');
    const voci = page.locator('.pol-sezioni__voce');
    assert.ok(await voci.count() >= 10);
    for (const v of await voci.all()) { const bb = await v.boundingBox(); assert.ok(bb.width >= 44 && bb.height >= 44); }
    await page.getByRole('button', { name: 'Agenda' }).click();
    assert.equal(await page.evaluate(() => document.body.dataset.aperta), 'agenda');
    await page.screenshot({ path: `${out}/gemma-sezioni.png` });
    await ctx.close();
    assert.deepEqual(errors, []);
  }
  await browser.close();
  console.log('dock-pastello PASS');
} finally { server.kill(); }
