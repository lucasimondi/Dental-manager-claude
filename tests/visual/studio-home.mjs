// HOME-STUDIO: synthetic data only. Studio Home on Pixel 7 and iPhone SE, light and dark.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-studio-home'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5183', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5183')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [nome, dev] of [['pixel7', devices['Pixel 7']], ['iphonese', devices['iPhone SE']]]) for (const tema of ['light', 'dark']) {
    const context = await browser.newContext({ ...dev, deviceScaleFactor: 1 }); const page = await context.newPage(); const errors = []; const scritture = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => { const u = new URL(route.request().url()); if (u.hostname === '127.0.0.1') return route.continue(); if (route.request().method() !== 'GET') scritture.push(u.pathname); return route.fulfill({ json: [] }); });
    await page.goto(`http://127.0.0.1:5183/tests/visual/studio-home.html?tema=${tema}`);
    await page.getByRole('heading', { name: 'Studio', exact: true }).waitFor();
    await page.screenshot({ path: `${out}/${nome}-${tema}.png`, fullPage: true });
    assert.match(await page.locator('.sh-oggi').innerText(), /4 appuntamenti[\s\S]*1 da confermare[\s\S]*23:20[\s\S]*Uno P\.[\s\S]*Prossimo[\s\S]*23:58[\s\S]*Due E\.[\s\S]*Da confermare/);
    const azioni = await page.locator('.sh-azione').allInnerTexts();
    assert.deepEqual(azioni.map((s) => s.trim()), ['Appuntamento', 'Paziente', 'Ricetta', 'Preventivo', 'Incasso', 'Acquisisci']);
    // HOME-STUDIO-TELEFONO: «Da seguire» viene prima del resto, tasti da almeno 44px, testo da almeno 12px.
    // DESKTOP-GRAFICA: oggi e coppia stanno in due colonne (display: contents sul telefono); conta l'ordine nel documento.
    const ordine = await page.locator('.sh').evaluate((sh) => { const o = sh.querySelector('.sh-oggi'); const c = sh.querySelector('.sh-coppia'); return Boolean(o.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); });
    assert.ok(ordine, 'Oggi prima di Pazienti/Incassi');
    const piccoli = await page.locator('.sh button').evaluateAll((b) => b.filter((x) => x.getBoundingClientRect().height < 44).map((x) => x.textContent || x.getAttribute('aria-label')));
    assert.deepEqual(piccoli, [], 'tasti sotto 44px');
    const minuscoli = await page.locator('.sh *').evaluateAll((els) => els.filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.textContent));
    assert.deepEqual(minuscoli, [], 'testo sotto 12px');
    assert.match(await page.locator('.sh-seguire').innerText(), /2 richiami scaduti[\s\S]*1 richiamo in scadenza oggi[\s\S]*1 appuntamento da confermare/);
    assert.equal(await page.locator('.sh-cifra').count(), 0, 'senza permesso nessuna cifra');
    const tessere = await page.locator('.sh-griglia .sh-tessera').allInnerTexts();
    assert.deepEqual(tessere.map((s) => s.trim()), ['Piani', 'Preventivi', 'Richiami', 'Attività', 'Spese', 'Controllo', 'Listino', 'WhatsApp']);
    const strabordano = await page.locator('.sh-azione').evaluateAll((b) => b.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent));
    assert.deepEqual(strabordano, [], 'testo delle azioni fuori dal tasto');
    const largo = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(largo <= 0, `scroll orizzontale ${largo}px`);
    await page.getByRole('button', { name: 'Ricetta', exact: true }).click();
    await page.getByRole('button', { name: 'Crea' }).click();
    await page.screenshot({ path: `${out}/${nome}-${tema}-crea.png` });
    await page.getByRole('dialog', { name: 'Crea' }).getByRole('button', { name: 'Documento' }).click();
    await page.getByLabel('Cerca pazienti e sezioni').fill('uno');
    await page.getByRole('button', { name: /Prova Uno/ }).click();
    await page.getByLabel('Cerca pazienti e sezioni').fill('listino');
    await page.getByRole('region', { name: 'Risultati' }).getByRole('button', { name: /Listino/ }).click();
    const stato = await page.evaluate(() => window.studioTest);
    assert.deepEqual(stato.azioni, ['ricetta', 'acquisisci']);
    assert.deepEqual(stato.vai, ['paziente-1', 'listino']);
    assert.deepEqual(scritture, []); assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${nome} ${tema}`);
  }
} finally { await browser?.close(); server.kill(); }
