// AGENDA-GRUPPO-ELENCO (PO 2026-12-15): in Settimana su telefono un tocco sul blocco raggruppato apre
// l'elenco di tutti gli appuntamenti (anche quelli nel «+N»), con telefono, Chiama e WhatsApp;
// un tocco sul nome apre quell'appuntamento.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = 'tests/visual/results-agenda-gruppo'; await mkdir(out, { recursive: true });
const port = 5181;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${port}`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: scheme, timezoneId: 'Europe/Rome' });
    const page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.clock.install({ time: new Date('2026-12-16T07:00:00Z') });
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }));
    await page.addInitScript(t => { try { localStorage.setItem('theme', t); } catch {} const set = () => { document.documentElement.dataset.theme = t; }; if (document.documentElement) set(); else document.addEventListener('DOMContentLoaded', set); }, scheme);
    await page.goto(`http://127.0.0.1:${port}/tests/visual/agenda-gruppo.html?agenda=1&agendaDate=2026-12-16&agendaView=settimana`);
    const blocco = page.locator('[data-appointment-group*="13"]');
    await blocco.waitFor();
    assert.equal(await blocco.getAttribute('role'), 'button');
    await blocco.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: `${out}/${scheme}-settimana.png` });
    await blocco.tap();
    const sheet = page.locator('.agenda-group-sheet'); await sheet.waitFor();
    await sheet.getByText('Mercoledì 16 dicembre', { exact: true }).waitFor();
    await sheet.getByText('4 appuntamenti · 10:00–12:00', { exact: true }).waitFor();
    assert.deepEqual(await sheet.locator('[data-group-row]').evaluateAll(r => r.map(x => x.dataset.groupRow)), ['11', '12', '13', '14']);
    await sheet.getByText('333 111 2222', { exact: true }).waitFor();
    await sheet.getByText('Nessun telefono', { exact: true }).waitFor();
    assert.equal(await sheet.getByRole('link', { name: 'Chiama Giulia Neri' }).getAttribute('href'), 'tel:3331112222');
    assert.equal(await sheet.getByRole('link', { name: 'Chiama Andrea Galli' }).getAttribute('href'), 'tel:+393334445555');
    assert.equal(await sheet.getByRole('button', { name: 'Chiama Sara Conti: telefono non disponibile' }).isDisabled(), true);
    assert.equal(await sheet.getByRole('button', { name: 'WhatsApp a Sara Conti' }).isDisabled(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    // L'elenco sta sopra a tutto (anche intestazione e tasti flottanti): il centro di ogni riga è dell'elenco.
    assert.equal(await sheet.evaluate(el => el.parentElement.parentElement === document.body), true);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${scheme}-elenco.png` });
    // WhatsApp: chiude l'elenco e apre il messaggio già pronto dell'agenda.
    await sheet.getByRole('button', { name: 'WhatsApp a Marco Longo' }).tap();
    await page.getByText('Invia WhatsApp', { exact: true }).waitFor();
    assert.equal(await page.locator('.agenda-group-sheet').count(), 0);
    await page.goto(page.url()); await blocco.waitFor(); await blocco.evaluate(el => el.scrollIntoView({ block: 'center' }));
    // Tocco sul nome: si apre quell'appuntamento (anche il quarto, che nel blocco era nel «+N»).
    await blocco.tap(); await sheet.waitFor();
    await sheet.getByRole('button', { name: 'Apri appuntamento 11:00 Marco Longo' }).tap();
    await page.locator('.agenda-appointment-menu-sheet').waitFor();
    assert.equal(await page.locator('.agenda-group-sheet').count(), 0);
    await page.locator('.agenda-appointment-menu-sheet').getByText(/Longo/).first().waitFor();
    await page.screenshot({ path: `${out}/${scheme}-appuntamento.png` });
    // Chiudi senza scegliere nulla.
    await page.keyboard.press('Escape');
    // Aggiungi appuntamento: il blocco copre gli spazi, dall'elenco si apre il nuovo appuntamento a quel giorno e ora.
    await page.goto(page.url()); await blocco.waitFor(); await blocco.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await blocco.tap(); await sheet.waitFor();
    await sheet.getByRole('button', { name: /Aggiungi appuntamento/ }).tap();
    await page.getByText('Nuovo appuntamento', { exact: true }).first().waitFor();
    assert.equal(await page.locator('.agenda-group-sheet').count(), 0);
    await page.screenshot({ path: `${out}/${scheme}-aggiungi.png` });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${scheme}: elenco gruppo, telefono, Chiama, WhatsApp e apertura appuntamento OK`);
  }
  // Personal: stessa griglia condivisa, collegata dall'adattatore di Personal.
  {
    const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Europe/Rome' });
    const page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.clock.install({ time: new Date('2026-10-16T07:00:00Z') });
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }));
    await page.goto(`http://127.0.0.1:${port}/tests/visual/agenda.html?mode=personal&gruppo=1&agenda=1&agendaDate=2026-10-16&agendaView=settimana`);
    const blocco = page.locator('[data-appointment-group]').first(); await blocco.waitFor();
    assert.equal(await blocco.getAttribute('role'), 'button');
    await blocco.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await blocco.tap();
    const sheet = page.locator('.agenda-group-sheet'); await sheet.waitFor();
    await sheet.getByText('2 appuntamenti · 09:00–10:30', { exact: true }).waitFor();
    assert.equal(await sheet.getByRole('link', { name: 'Chiama Paziente Esempio' }).getAttribute('href'), 'tel:3331112222');
    assert.equal(await sheet.getByRole('link', { name: 'WhatsApp a Paziente Esempio' }).getAttribute('href'), 'https://wa.me/393331112222');
    assert.equal(await sheet.getByRole('button', { name: 'WhatsApp a Persona Prova' }).isDisabled(), true);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/personal-elenco.png` });
    await sheet.getByRole('button', { name: 'Apri appuntamento 09:30 Persona Prova' }).tap();
    assert.deepEqual(await page.evaluate(() => ({ tipo: window.__state.opened?.tipo, id: window.__state.opened?.a?.id })), { tipo: 'appuntamento', id: 11 });
    await page.goto(page.url());
    await page.locator('[data-appointment-group]').first().waitFor();
    await page.locator('[data-appointment-group]').first().evaluate(el => el.scrollIntoView({ block: 'center' }));
    await page.locator('[data-appointment-group]').first().tap(); await sheet.waitFor();
    await sheet.getByRole('button', { name: /Aggiungi appuntamento/ }).tap();
    assert.deepEqual(await page.evaluate(() => { const o = window.__state.opened; return { tipo: o?.tipo, cosa: o?.cosa, data: o?.evento?.data_inizio, ora: o?.evento?.ora_inizio }; }), { tipo: 'evento', cosa: 'appuntamento', data: '2026-10-16', ora: '09:00' });
    await page.getByRole('button', { name: 'Appuntamento paziente', exact: true }).and(page.locator('.attivo')).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/personal-aggiungi.png` });
    assert.deepEqual(errors, []);
    await context.close();
    console.log('personal: elenco gruppo, Chiama/WhatsApp, apertura e Aggiungi appuntamento OK');
  }
  await browser.close();
} finally { server.kill(); }
