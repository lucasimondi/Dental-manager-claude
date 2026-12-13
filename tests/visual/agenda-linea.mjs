// LINEA-ESTETICA (PO 2026-12-13): nell'agenda generale gli appuntamenti di Amira sulla poltrona
// estetica sono una linea sottile del suo colore; filtrando tornano blocchi.
// LA-MIA-VISTA (PO 2026-12-13): linea sottile e tasto Beauty sono scelte dell'account (agenda_viste_utente):
// Luca (lineaSottile) vede le linee; un account senza la scelta (Isa) vede blocchi normali e ha anche lui Beauty.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5176', '--strictPort'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch('http://127.0.0.1:5176')).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
const out = 'tests/visual/results-linea'; await mkdir(out, { recursive: true });
const operatori = [{ id: 7, nome: 'Amira', colore: '#A98BF0', attivo: true }, { id: 1, nome: 'Dottore', colore: '#185FA5', attivo: true }];
const poltrone = [{ id: 1, nome: 'Poltrona 1', attivo: true }, { id: 3, nome: 'Poltrona estetica', attivo: true }];
const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
try {
  for (const [nome, viewport, mobile, view] of [['computer-settimana', { width: 1280, height: 800 }, false, 'settimana'], ['computer-giorno', { width: 1280, height: 800 }, false, 'giorno'], ['telefono-settimana', { width: 390, height: 844 }, true, 'settimana'], ['telefono-giorno', { width: 390, height: 844 }, true, 'giorno']]) {
    const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, timezoneId: 'Europe/Rome', locale: 'it-IT' });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.install({ time: new Date('2026-10-16T06:40:00Z') });
    let vistaSalvata = { lineaSottile: true };
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.hostname === '127.0.0.1') return r.continue();
      if (u.pathname.endsWith('/agenda_viste_utente')) {
        if (r.request().method() === 'POST') { vistaSalvata = JSON.parse(r.request().postData() || '{}').vista; return r.fulfill({ status: 201, json: [], headers: { 'access-control-allow-origin': '*' } }); }
        return r.fulfill({ json: vistaSalvata ? [{ vista: vistaSalvata }] : [], headers: { 'access-control-allow-origin': '*' } });
      }
      const json = u.pathname.endsWith('/operatori') ? operatori : u.pathname.endsWith('/poltrone') ? poltrone : [];
      return r.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
    });
    await page.goto(`http://127.0.0.1:5176/tests/visual/agenda.html?mode=studio&agenda=1&agendaDate=2026-10-16&agendaView=${view}&linea=1`);
    const linea = page.locator('.agenda-linea-risorsa[data-appointment-id="30"]');
    await linea.waitFor({ timeout: 10000 });
    await linea.scrollIntoViewIfNeeded();
    assert.equal(await page.locator('.agenda-linea-risorsa').count(), 2, `${nome}: two lines (Amira on the aesthetic chair only)`);
    assert.equal(await page.locator('div[data-appointment-id="30"], div[data-appointment-id="31"]').count(), 0, `${nome}: no blocks for line appointments`);
    assert.equal(await page.locator('div[data-appointment-id="32"]').count(), 1, `${nome}: Amira on another chair stays a block`);
    const barra = await linea.locator('span[aria-hidden="true"]').evaluate(el => ({ w: el.getBoundingClientRect().width, bg: getComputedStyle(el).backgroundColor }));
    const atteso = view === 'giorno' ? (mobile ? 3 : 4) : (mobile ? 2 : 3);
    assert.equal(Math.round(barra.w), atteso, `${nome}: line ${atteso}px`);
    assert.equal(barra.bg, 'rgb(169, 139, 240)', `${nome}: operator colour`);
    const box31 = await page.locator('.agenda-linea-risorsa[data-appointment-id="31"]').boundingBox();
    const box30 = await linea.boundingBox();
    assert.ok(box31.height > box30.height * 2.5, `${nome}: 3 h line is ~3x the 1 h line`);
    // Blocks do not cover the line.
    const bloccoMax = await page.locator('.agenda-day-inset div[data-appointment-id]').evaluateAll(els => Math.max(...els.map(e => e.getBoundingClientRect().right)));
    const lineaLeft = await linea.locator('span[aria-hidden="true"]').evaluate(el => el.getBoundingClientRect().left);
    assert.ok(bloccoMax <= lineaLeft + 0.5, `${nome}: blocks end before the line`);
    await page.screenshot({ path: `${out}/${nome}.png` });
    if (nome === 'computer-settimana') {
      // Tasto «Beauty»: nasconde le linee, resta nascosto dopo il ricaricamento, si riattiva a mano.
      const beauty = page.locator('.agenda-tasto-beauty');
      assert.equal(await beauty.getAttribute('aria-pressed'), 'true');
      await beauty.click();
      assert.equal(await page.locator('.agenda-linea-risorsa').count(), 0, 'Beauty off: no lines');
      assert.equal(await page.locator('div[data-appointment-id="30"]').count(), 0, 'Beauty off: no blocks either');
      await page.screenshot({ path: `${out}/${nome}-beauty-spento.png` });
      await page.reload();
      await page.locator('.agenda-tasto-beauty').waitFor();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.agenda-tasto-beauty').getAttribute('aria-pressed'), 'false', 'stays off after reload');
      assert.equal(await page.locator('.agenda-linea-risorsa').count(), 0);
      await page.locator('.agenda-tasto-beauty').click();
      await linea.waitFor();
      assert.equal(await page.locator('.agenda-linea-risorsa').count(), 2, 'Beauty on again');
      assert.equal(vistaSalvata.beautyNascosto, false, 'Beauty saved on the account');
      // Account senza linea sottile (Isa): gli appuntamenti beauty sono blocchi normali, e c'è il tasto Beauty.
      vistaSalvata = null;
      await page.reload();
      await page.locator('div[data-appointment-id="30"]').first().waitFor({ timeout: 10000 });
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.agenda-linea-risorsa').count(), 0, 'no lines without the personal choice');
      assert.ok(await page.locator('div[data-appointment-id="31"]').count() >= 1, 'beauty appointments are normal blocks');
      await page.screenshot({ path: `${out}/${nome}-isa.png` });
      await page.locator('.agenda-tasto-beauty').click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('div[data-appointment-id="30"], div[data-appointment-id="31"]').count(), 0, 'Beauty off hides the blocks too');
      assert.equal(await page.locator('div[data-appointment-id="32"]').count(), 1, 'Amira on another chair stays');
      await page.locator('.agenda-tasto-beauty').click();
      vistaSalvata = { lineaSottile: true };
      await page.reload();
      await linea.waitFor();
    }
    await linea.click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${nome}-tocco.png` });
    assert.deepEqual(errors, [], `${nome}: no page errors`);
    await context.close();
  }
  console.log('agenda-linea PASS');
} finally { await browser.close(); server.kill(); }
