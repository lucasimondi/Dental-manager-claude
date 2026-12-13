// TASTIERA-FINESTRE (PO 2026-12-13): con la tastiera aperta la finestra resta nell'area visibile,
// il contenuto scorre fino all'ultimo tasto e il campo in cui si scrive torna in vista.
// La tastiera è simulata riducendo window.visualViewport (come fa il telefono), non l'intera pagina.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5177', '--strictPort'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch('http://127.0.0.1:5177')).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
const out = 'tests/visual/results-tastiera'; await mkdir(out, { recursive: true });
const finto = () => {
  const t = new EventTarget();
  t.height = innerHeight; t.width = innerWidth; t.offsetTop = 0; t.offsetLeft = 0; t.scale = 1;
  Object.defineProperty(window, 'visualViewport', { value: t, configurable: true });
  window.__tastiera = (h) => { t.height = innerHeight - h; t.dispatchEvent(new Event('resize')); };
};
const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
try {
  for (const variant of ['standard', 'sheet', 'fullscreen']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(finto);
    await page.goto(`http://127.0.0.1:5177/tests/visual/tastiera.html?variant=${variant}`);
    await page.locator('.pol-modal-sheet').waitFor();
    const campo = page.locator('[data-campo="Campo 9"]');
    await campo.focus();
    await page.evaluate(() => window.__tastiera(340));
    await page.waitForTimeout(400);
    const visibile = 844 - 340;
    const sheet = await page.locator('.pol-modal-sheet').boundingBox();
    assert.ok(sheet.y >= -0.5 && sheet.y + sheet.height <= visibile + 0.5, `${variant}: window inside the visible area (${Math.round(sheet.y)}–${Math.round(sheet.y + sheet.height)} of ${visibile})`);
    const header = await page.locator('.pol-modal-header').boundingBox();
    assert.ok(header.y >= -0.5, `${variant}: title and close button visible`);
    const c = await campo.boundingBox();
    assert.ok(c.y >= header.y + header.height - 1 && c.y + c.height <= visibile + 0.5, `${variant}: focused field visible above the keyboard`);
    await page.screenshot({ path: `${out}/${variant}-tastiera.png` });
    await page.locator('.pol-modal-content').evaluate(el => { el.scrollTop = el.scrollHeight; });
    const ultimo = await page.locator('[data-ultimo]').boundingBox();
    assert.ok(ultimo.y + ultimo.height <= visibile + 0.5, `${variant}: last button reachable by scrolling`);
    await page.evaluate(() => window.__tastiera(0));
    await page.waitForTimeout(200);
    const dopo = await page.locator('.pol-modal-sheet').boundingBox();
    assert.ok(dopo.y + dopo.height <= 844.5, `${variant}: back to normal after the keyboard closes`);
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log('tastiera PASS');
} finally { await browser.close(); server.kill(); }
