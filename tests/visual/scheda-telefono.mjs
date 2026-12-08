// SCHEDA-TELEFONO (PO 2026-12-08): «graficamente ok ma deve avere tutte le cose che ci sono adesso a livello di funzioni».
// Controlla che sul telefono ci sia ogni funzione di prima (inventario docs/design/telefono-inventario.md) e che sul computer non cambi nulla.
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-scheda-telefono';
await mkdir(out, { recursive: true });
const PORT = 5193;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const SEZIONI_DENTALI = ['Scheda', 'Anamnesi', 'Piani', 'Preventivi', 'Impianti', 'Panoramiche', 'Pagamenti', 'Foto', 'Agenda', 'Documenti'];
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
  const apri = async (ctxOpts, query = '') => {
    const ctx = await browser.newContext(ctxOpts); const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.fulfill({ json: [] }));
    await page.goto(`http://127.0.0.1:${PORT}/tests/visual/scheda-telefono.html${query}`);
    await page.locator('.patient-record-legacy').waitFor();
    await page.waitForTimeout(600);
    return { ctx, page, errors };
  };
  for (const [nome, opts] of [['pixel7', devices['Pixel 7']], ['iphonese', devices['iPhone SE']]]) {
    const { ctx, page, errors } = await apri(opts, '?admin=1');
    const azioni = page.locator('.patient-mobile-azioni');
    // Testata e azioni: tutte quelle di prima.
    for (const n of ['Torna indietro', 'Modifica paziente']) assert.ok(await page.getByRole('button', { name: n }).isVisible(), n);
    assert.ok(await azioni.getByRole('link', { name: 'Chiama' }).isVisible());
    assert.equal(await azioni.getByRole('link', { name: 'Chiama' }).getAttribute('href'), 'tel:+393330000000');
    assert.match(await azioni.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'), /wa\.me\/393330000000|wa\.me/);
    assert.ok(await azioni.getByRole('button', { name: 'Ricetta' }).isVisible());
    assert.ok(await azioni.getByRole('button', { name: /Anamnesi ok/ }).isVisible());
    assert.ok(await page.getByText('Tel. 3330000000').isVisible());
    assert.ok(await page.getByText('CF · XXXXXX00X00X000X').isVisible());
    // Il nome ha tutta la riga tra «indietro» e «modifica» (oggi era stretto tra 3 pulsanti).
    const prof = await page.locator('.patient-clean-identity').boundingBox();
    const vw = await page.evaluate(() => window.innerWidth);
    assert.ok(prof.width >= vw - 150, `spazio per il nome ${prof.width}/${vw}`);
    const kpiTesto = await page.locator('.pm-kpi button').evaluateAll((bs) => bs.every((b) => b.scrollWidth <= b.clientWidth + 1));
    assert.ok(kpiTesto, 'cifre del riepilogo dentro i riquadri');
    // Riepilogo: prossimo appuntamento, Fissa prossimo, 4 numeri cliccabili.
    const riep = page.locator('.patient-mobile-riepilogo');
    assert.match(await riep.innerText(), /Prossimo appuntamento/);
    assert.match(await riep.innerText(), /10:30/);
    for (const k of ['Piani', 'Pagato', 'Da pagare', 'Visite']) assert.ok(await riep.getByRole('button', { name: new RegExp(k) }).isVisible(), k);
    // Sezioni: tutte (Privacy per amministratore).
    const griglia = page.locator('.patient-record-windows');
    for (const s of [...SEZIONI_DENTALI, 'Privacy']) assert.ok(await griglia.getByRole('button', { name: s, exact: true }).isVisible(), `sezione ${s}`);
    // Denti e cure presente; tasti ≥ 44 px.
    assert.ok(await page.getByRole('heading', { name: 'Denti e cure' }).isVisible());
    for (const b of await azioni.locator('a,button').all()) { const r = await b.boundingBox(); assert.ok(r.height >= 44 && r.width >= 44, 'tasto grande'); }
    // Nessun testo fuori schermo in orizzontale.
    assert.ok(await page.evaluate(() => document.querySelector('.patient-record-legacy').scrollWidth <= window.innerWidth + 1), 'niente scorrimento orizzontale');
    await page.screenshot({ path: `${out}/${nome}-scheda.png` });
    await page.locator('.patient-record-legacy').evaluate((el) => el.scrollTo(0, 99999));
    await page.screenshot({ path: `${out}/${nome}-scheda-fondo.png` });
    await page.locator('.patient-record-legacy').evaluate((el) => el.scrollTo(0, 0));
    // Azioni: Fissa prossimo, KPI → sezione, Anamnesi → finestra.
    await riep.getByRole('button', { name: 'Fissa prossimo' }).click();
    assert.deepEqual(await page.evaluate(() => window.schedaTest.eventi), ['appuntamento-7']);
    await riep.getByRole('button', { name: /Da pagare/ }).click();
    await page.waitForTimeout(300);
    assert.equal(await griglia.getByRole('button', { name: 'Pagamenti', exact: true }).getAttribute('aria-current'), 'page');
    await page.screenshot({ path: `${out}/${nome}-pagamenti.png` });
    await azioni.getByRole('button', { name: /Anamnesi/ }).click();
    await page.getByRole('dialog').waitFor();
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // Allarme anamnesi: la finestra si apre da sola (come prima); il pulsante è rosso «Anamnesi allarme».
  { const { ctx, page } = await apri(devices['Pixel 7'], '?anamnesi=allarme');
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    const b = page.locator('.patient-mobile-azioni').getByRole('button', { name: /Anamnesi allarme/ });
    assert.equal(await b.count(), 1);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/pixel7-allarme.png` });
    await ctx.close(); }
  // Anamnesi mancante e senza WhatsApp: tre pulsanti, etichetta giusta.
  { const { ctx, page } = await apri(devices['Pixel 7'], '?anamnesi=mancante&wa=no');
    const azioni = page.locator('.patient-mobile-azioni');
    assert.equal(await azioni.getByRole('link', { name: 'WhatsApp' }).count(), 0);
    assert.ok(await azioni.getByRole('button', { name: /Anamnesi da fare/ }).isVisible());
    await page.screenshot({ path: `${out}/pixel7-senza-wa.png` });
    await ctx.close(); }
  // Computer: i nuovi blocchi non si vedono, la scheda resta com'era.
  { const { ctx, page, errors } = await apri({ viewport: { width: 1280, height: 800 } });
    assert.equal(await page.locator('.patient-mobile-azioni').isVisible(), false);
    assert.equal(await page.locator('.patient-mobile-riepilogo').isVisible(), false);
    assert.ok(await page.locator('.patient-record-kpis').isVisible());
    assert.ok(await page.locator('.patient-clean-rx').isVisible());
    assert.ok(await page.locator('.patient-clean-contacts').isVisible());
    assert.equal(await page.getByText('Tel. 3330000000').isVisible(), false);
    await page.screenshot({ path: `${out}/desktop.png` });
    assert.deepEqual(errors, []);
    await ctx.close(); }
  await browser.close();
  console.log('scheda-telefono PASS');
} finally { server.kill(); }
