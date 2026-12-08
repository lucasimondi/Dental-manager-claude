// PO 2026-12-08: payments not linked to a plan are shown and can be linked.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-pagamenti-collegare';
await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5181', '--strictPort'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5181')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
  for (const viewport of [{ width: 412, height: 915 }, { width: 1280, height: 800 }]) {
    const page = await browser.newPage({ viewport }); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.fulfill({ json: [] }));
    await page.goto('http://127.0.0.1:5181/tests/visual/pagamenti-collegare.html');
    const box = page.locator('.pagamenti-da-collegare');
    await box.waitFor();
    assert.match(await box.innerText(), /Pagamenti da collegare a un piano/);
    assert.equal(await page.getByText('Non collegato a un piano').count(), 2);
    await page.screenshot({ path: `${out}/${viewport.width}-prima.png`, fullPage: true });
    const first = box.locator('select').first();
    await first.selectOption('40');
    await box.getByRole('button', { name: 'Collega' }).first().click();
    await page.waitForFunction(() => window.__payments.find((p) => p.id === 16)?.pianoId === 40 || window.__payments.find((p) => p.id === 5)?.pianoId === 40);
    assert.equal(await page.getByText('Non collegato a un piano').count(), 1);
    await page.screenshot({ path: `${out}/${viewport.width}-dopo.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await page.close();
  }
  await browser.close();
  console.log('pagamenti-collegare PASS');
} finally { server.kill(); }
