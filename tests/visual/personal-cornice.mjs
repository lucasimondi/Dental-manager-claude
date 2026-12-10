// CORNICE-PERSONAL: synthetic data only. Pixel 7 light/dark: Pastello Home with the Agenda entry, bar
// Oggi · Documenti · gem · Vita · Studio (≥44 px, active state, badge), gem sheet (ask → chat, quick add, close),
// Vita with the next scadenza, no side scroll. «Classico» (localStorage) brings back the old look: no bar, no
// pp-pastello class. Desktop 1280×800: no phone bar.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-cornice'; await mkdir(out, { recursive: true });
const tra = (g) => new Date(Date.now() + g * 86400000).toISOString().slice(0, 10);
const COSE = [{ id: 'c1', ambito: 'auto', nome: 'Auto di prova', campi: [{ etichetta: 'Bollo', tipo: 'data', valore: tra(1), avviso: 30 }] },
  { id: 'c2', ambito: 'casa', nome: 'Casa di prova', campi: [{ etichetta: 'IMU saldo', tipo: 'data', valore: tra(20), avviso: 30 }] }];
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5197', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5197')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const nuova = async (opz) => {
    const context = await browser.newContext(opz); const page = await context.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname.endsWith('supabase.co')) return route.fulfill({ json: u.pathname.endsWith('/mie_cose') ? COSE : [], headers: { 'content-range': '0-0/0' } });
      return route.abort();
    });
    return { context, page, errors };
  };
  for (const [nome, schema] of [['light', 'light'], ['dark', 'dark']]) {
    const { context, page, errors } = await nuova({ ...devices['Pixel 7'], colorScheme: schema });
    await page.goto('http://127.0.0.1:5197/tests/visual/personal-cornice.html');
    await page.getByRole('navigation', { name: 'Navigazione principale' }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains('pp-pastello')), 'classe pastello');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pp-blu').trim()), schema === 'light' ? '#5a43c0' : '#b6a6ff');
    const nav = page.getByRole('navigation', { name: 'Navigazione principale' });
    for (const n of ['Oggi, 2 urgenti', 'Documenti', 'Poliedron: chiedi o aggiungi', 'Vita', 'Studio']) {
      const b = nav.getByRole('button', { name: n });
      const box = await b.boundingBox();
      assert.ok(box && box.height >= 44 && box.width >= 44, `${nome}: ${n} ≥44px`);
    }
    assert.equal(await nav.getByRole('button', { name: 'Oggi, 2 urgenti' }).getAttribute('aria-current'), 'page');
    await page.getByRole('button', { name: /Agenda/ }).first().waitFor();
    await page.getByRole('button', { name: /Agenda/ }).first().click();
    assert.deepEqual(await page.evaluate(() => window.corniceTest.vai.at(-1)), ['agenda', null]);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: niente scorrimento di lato`);
    await page.screenshot({ path: `${out}/${nome}-oggi.png` });

    await nav.getByRole('button', { name: 'Poliedron: chiedi o aggiungi' }).click();
    const foglio = page.getByRole('dialog', { name: 'Poliedron' });
    await foglio.waitFor();
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
    await page.screenshot({ path: `${out}/${nome}-gemma.png` });
    await foglio.getByRole('button', { name: 'Scansiona' }).click();
    assert.deepEqual(await page.evaluate(() => window.corniceTest.aggiungi), ['documento']);
    assert.equal(await foglio.count(), 0, 'il foglio si chiude');
    await nav.getByRole('button', { name: 'Poliedron: chiedi o aggiungi' }).click();
    await page.getByLabel('Chiedi a Poliedron').fill('ricordami il bollo');
    await page.getByRole('button', { name: 'Invia a Poliedron' }).click();
    assert.equal(await page.evaluate(() => window.corniceTest.chat.invia), 'ricordami il bollo');
    assert.equal(await page.evaluate(() => window.corniceTest.vai.at(-1)[0]), 'poliedron');
    await nav.getByRole('button', { name: 'Poliedron: chiedi o aggiungi' }).click();
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog', { name: 'Poliedron' }).count(), 0, 'Esc chiude');

    await nav.getByRole('button', { name: 'Vita' }).click();
    await page.getByRole('heading', { name: 'Vita' }).waitFor();
    assert.equal(await nav.getByRole('button', { name: 'Vita' }).getAttribute('aria-current'), 'page');
    await page.locator('.ppv-tessera', { hasText: 'Auto' }).getByText(/Bollo · domani/).waitFor();
    await page.locator('.ppv-tessera', { hasText: 'Casa' }).getByText(/IMU saldo/).waitFor();
    for (const n of ['Casa', 'Auto', 'Salute', 'Bimbe', 'Soldi', 'Spesa e regali']) assert.ok(await page.locator('.ppv-tessera', { hasText: n }).isVisible(), `${nome}: ${n}`);
    for (const n of ['Rubrica', 'Banche', 'Identità', 'Note', 'Password', 'Pratiche e Legal', 'I miei dati', 'Tutte le app']) assert.equal(await page.locator('.ppv-riga', { hasText: n }).count(), 1, `${nome}: ${n}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: Vita senza scorrimento di lato`);
    await page.screenshot({ path: `${out}/${nome}-vita.png`, fullPage: true });
    await page.locator('.ppv-tessera', { hasText: 'Bimbe' }).click();
    assert.equal(await page.evaluate(() => window.corniceTest.aperti.at(-1)), 'bimbe');
    await page.locator('.ppv-riga', { hasText: 'Identità' }).click();
    assert.deepEqual(await page.evaluate(() => window.corniceTest.vai.at(-1)), ['documenti', 'personali']);
    assert.deepEqual(errors, [], `${nome}: errori`);
    await context.close();
  }
  { // Classico: niente barra nuova e niente Pastello.
    const { context, page, errors } = await nuova({ ...devices['Pixel 7'] });
    await page.addInitScript(() => localStorage.setItem('poliedra_personal_cornice', 'classico'));
    await page.goto('http://127.0.0.1:5197/tests/visual/personal-cornice.html');
    await page.getByRole('searchbox', { name: 'Cerca in Personal' }).waitFor();
    assert.equal(await page.getByRole('navigation', { name: 'Navigazione principale' }).count(), 0, 'classico: nessuna barra nuova');
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('pp-pastello')), false);
    assert.equal(await page.locator('.ppt-agenda').count(), 0, 'classico: Home di prima');
    await page.screenshot({ path: `${out}/classico.png` });
    assert.deepEqual(errors, []); await context.close();
  }
  { // Computer: niente barra del telefono.
    const { context, page, errors } = await nuova({ viewport: { width: 1280, height: 800 } });
    await page.goto('http://127.0.0.1:5197/tests/visual/personal-cornice.html?vista=vita');
    await page.getByRole('heading', { name: 'Vita' }).waitFor();
    assert.equal(await page.getByRole('navigation', { name: 'Navigazione principale' }).count(), 0, 'computer: nessuna barra del telefono');
    await page.screenshot({ path: `${out}/computer-vita.png` });
    assert.deepEqual(errors, []); await context.close();
  }
  console.log('personal-cornice PASS (Pixel 7 chiaro e scuro, classico, computer)');
} finally {
  await browser?.close();
  server.kill();
}
