// DOCUMENTI-NUOVO + IDENTITA-NUOVA: synthetic data only. Pixel 7 light/dark: Documenti Home (header with count
// without clinical, + adds a document, 4 tabs, Chiedi search with the Home blocks: Da fare, Identità strip with
// status, Accesso rapido, Ultimi arrivati without clinical, links), Sfoglia = classic view; Identità page:
// person tabs, summary line, status badges, select 2 → send bar (WhatsApp/Mail/Scarica), add for a person.
// Only reads (no writes). Plus: Classico keeps the old Documenti.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-documenti'; await mkdir(out, { recursive: true });
const PORTA = 5199;
// Same «today» as the app (Europe/Rome), so the test does not depend on the time of day.
const oggi = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
const tra = (g) => new Date(Date.parse(`${oggi}T12:00:00Z`) + g * 86400000).toISOString().slice(0, 10);
const id = (i, titolo, persona, categoria, scadenza) => ({ id: i, titolo, persona, categoria, fascicolo: 'identita', tag: ['portafoglio'], drive_file_id: `f${i}`, drive_url: 'https://example.invalid/f', dati_estratti: scadenza ? { scadenza_documento: scadenza } : {}, creato_il: '2026-01-01T10:00:00Z' });
const IDENT = [
  id('i1', "Carta d'identità Anna", 'Anna Prova', 'carta_identita', tra(1800)),
  id('i2', 'Patente B Anna', 'Anna Prova', 'patente', tra(40)),
  id('i3', 'Passaporto Anna', 'Anna Prova', 'passaporto', tra(-280)),
  id('i4', 'Codice fiscale Bruno', 'Bruno Prova', 'codice_fiscale', tra(1000)),
];
const RECENTI = [
  { id: 'c1', titolo: 'Referto paziente di prova', fascicolo: 'clinico_pazienti', creato_il: '2026-12-09T10:00:00Z' },
  { id: 'r1', titolo: 'Bolletta luce di prova', ente: 'Fornitore Prova', importo: 168.4, fascicolo: 'utenze', data_documento: '2026-11-18', creato_il: '2026-12-08T10:00:00Z' },
  { id: 'r2', titolo: 'Polizza auto di prova', ente: 'Assicurazione Prova', importo: 612, fascicolo: 'auto', data_documento: '2026-11-15', creato_il: '2026-12-07T10:00:00Z' },
  { id: 'r3', titolo: 'Pubblicità di prova', fascicolo: 'pubblicita', creato_il: '2026-12-06T10:00:00Z' },
  { id: 'r4', titolo: 'Pagella di prova', ente: 'Scuola Prova', fascicolo: 'scuola', data_documento: '2026-11-12', creato_il: '2026-12-05T10:00:00Z' },
];
const SCAD = [{ id: 's1', data: tra(3), descrizione: 'Revisione auto di prova', importo: null, documento_id: 'r2', completata: false, storica: false }];
const CARTELLE = [{ id: 'k1', nome: 'Mutuo di prova', padre_id: null, n_documenti: 23, posizione: 1 }];
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(PORTA), '--strictPort'], { stdio: 'ignore' });
let browser; const scritture = [];
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORTA}`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const nuova = async (opz, classico = false) => {
    const context = await browser.newContext(opz); const page = await context.newPage(); const errors = [];
    if (classico) await page.addInitScript(() => localStorage.setItem('poliedra_personal_cornice', 'classico'));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname.endsWith('supabase.co')) {
        const m = route.request().method();
        if (!['GET', 'HEAD'].includes(m) && !u.pathname.startsWith('/auth/') && !u.pathname.includes('/rpc/')) scritture.push(`${m} ${u.pathname}`);
        let json = [];
        if (u.pathname.endsWith('/documenti')) json = (u.searchParams.get('or') || '').includes('identita') ? IDENT : RECENTI;
        else if (u.pathname.endsWith('/scadenze')) json = SCAD;
        else if (u.pathname.endsWith('/v_cartelle_mie')) json = CARTELLE;
        return route.fulfill({ json, headers: { 'content-range': '0-0/0' } });
      }
      return route.abort();
    });
    return { context, page, errors };
  };
  const tastiGrandi = async (page, sel, nome) => {
    for (const b of await page.locator(`${sel}:visible`).all()) { const box = await b.boundingBox(); assert.ok(box.height >= 44 && box.width >= 44, `${nome}: «${(await b.innerText()).trim() || await b.getAttribute('aria-label')}» ≥44px (${Math.round(box.width)}×${Math.round(box.height)})`); }
  };
  for (const schema of ['light', 'dark']) {
    const { context, page, errors } = await nuova({ ...devices['Pixel 7'], colorScheme: schema });
    await page.goto(`http://127.0.0.1:${PORTA}/tests/visual/personal-documenti.html`);
    await page.getByRole('heading', { name: 'Documenti', level: 1 }).waitFor();
    assert.equal(await page.locator('.ppd-testa div > span').innerText(), '1.248 documenti', 'conteggio senza clinici');
    assert.deepEqual(await page.getByRole('tab').allInnerTexts(), ['Home', 'Le mie cose', 'Tempo', 'Sfoglia']);
    assert.equal(await page.getByRole('tab', { name: 'Home' }).getAttribute('aria-selected'), 'true');
    assert.equal(await page.getByText('Cosa ti serve?').count(), 0);
    assert.equal(await page.getByLabel("Chiedi all'archivio").getAttribute('placeholder'), 'Chiedi o cerca: «bollette luce 2025»');
    await page.getByText('Revisione auto di prova').waitFor();
    // Identità in cima: scaduti e in scadenza prima, con il bollino.
    const id = page.locator('section', { has: page.getByRole('heading', { name: 'Identità' }) });
    await id.locator('.ppd-tessera-id').first().waitFor();
    assert.deepEqual(await id.locator('.ppd-bollino').allInnerTexts(), ['Scaduto', 'Scade tra 40 g', 'Valido', 'Valido']);
    assert.match(await id.locator('.ppd-tessera-id').first().innerText(), /ANNA[\s\S]*Passaporto/i);
    await page.getByRole('heading', { name: 'Accesso rapido' }).waitFor();
    await page.getByText('Mutuo di prova').waitFor();
    const ultimi = page.locator('section', { has: page.getByRole('heading', { name: 'Ultimi arrivati' }) });
    await ultimi.getByText('Bolletta luce di prova').waitFor();
    assert.equal(await ultimi.locator('.ppd-riga').count(), 3);
    assert.equal(await page.getByText('Referto paziente di prova').count(), 0, 'niente documenti clinici');
    assert.equal(await page.getByText('Pubblicità di prova').count(), 0, 'niente poco utili');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${schema}: niente scorrimento di lato`);
    await tastiGrandi(page, '.ppd-home button, .ppd-schede button, .ppd-piu', schema);
    await page.screenshot({ path: `${out}/${schema}-home.png`, fullPage: true });
    // Tocchi: + aggiunge un documento, Identità apre la pagina, accesso rapido, Ultimi arrivati «Tutti» → Sfoglia recenti.
    await page.getByRole('button', { name: 'Aggiungi un documento' }).click();
    assert.deepEqual(await page.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'aggiungi-documento' });
    await id.getByRole('button', { name: 'Tutti · Invia' }).click();
    assert.deepEqual(await page.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'identita' });
    await page.getByRole('button', { name: /Firmati/ }).click();
    assert.deepEqual(await page.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'firmati' });
    await ultimi.getByRole('button', { name: 'Tutti' }).click();
    assert.equal(await page.getByRole('tab', { name: 'Sfoglia' }).getAttribute('aria-selected'), 'true');
    await page.getByLabel("Cerca nell'archivio").waitFor();
    await page.screenshot({ path: `${out}/${schema}-sfoglia.png` });
    // La scheda scelta resta.
    await page.reload(); await page.getByRole('tab', { name: 'Sfoglia', selected: true }).waitFor();
    await page.getByRole('tab', { name: 'Home' }).click();
    assert.deepEqual(errors, [], `${schema}: errori`);
    await context.close();

    // Pagina Identità.
    const p2 = await nuova({ ...devices['Pixel 7'], colorScheme: schema });
    const pg = p2.page;
    await pg.goto(`http://127.0.0.1:${PORTA}/tests/visual/personal-documenti.html?pagina=identita`);
    await pg.locator('.ppi-tessera').first().waitFor();
    assert.deepEqual(await pg.getByRole('tab').allInnerTexts(), ['Tutti', 'Anna', 'Bruno']);
    const rinnovare = pg.getByRole('status', { name: /Passaporto di Anna scaduto · Patente di Anna scade tra 40 giorni/ });
    assert.deepEqual(await rinnovare.locator('.ppi-stato').allInnerTexts(), ['Scaduto', 'Scade tra 40 g']);
    assert.equal(await pg.locator('.ppi-tessera:not(.ppi-nuova)').count(), 4);
    assert.deepEqual(await pg.locator('.ppi-tessera .ppi-stato').allInnerTexts(), ['Scaduto', 'Scade tra 40 g', 'Valido', 'Valido']);
    assert.deepEqual(await pg.locator('.ppi-tessera:not(.ppi-nuova) .ppi-nome').allInnerTexts(), ['Passaporto', 'Patente', "Carta d'identità", 'Codice fiscale']);
    // Tessera = proporzioni di una carta (ID-1) e colore del tipo.
    const box = await pg.locator('.ppi-tessera.t-passaporto').boundingBox();
    assert.ok(Math.abs(box.width / box.height - 1.586) < 0.08, `proporzioni tessera ${box.width}×${box.height}`);
    await pg.locator('.ppi-tessera.t-patente').waitFor(); await pg.locator('.ppi-tessera.t-ci').waitFor(); await pg.locator('.ppi-tessera.t-cf').waitFor();
    await tastiGrandi(pg, '.ppd-identita button', `${schema} identità`);
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${schema}: Identità senza scorrimento di lato`);
    await pg.screenshot({ path: `${out}/${schema}-identita.png`, fullPage: true });
    // Un tocco apre il documento; «Seleziona e invia» trasforma le tessere in caselle.
    await pg.getByRole('button', { name: 'Passaporto di Anna, scaduto' }).click();
    assert.deepEqual(await pg.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'documento', id: 'i3' });
    await pg.getByRole('button', { name: 'Seleziona e invia' }).click();
    await pg.getByRole('checkbox', { name: /Seleziona Carta d'identità di Anna/ }).click();
    await pg.getByRole('checkbox', { name: /Seleziona Codice fiscale di Bruno/ }).click();
    assert.equal(await pg.getByRole('checkbox', { checked: true }).count(), 2);
    const invio = pg.getByRole('region', { name: 'Invia documenti insieme' });
    await invio.getByText('2 selezionati').waitFor();
    for (const n of [/WhatsApp|Preparo/, 'Mail', 'Scarica']) assert.ok(await invio.getByRole('button', { name: n }).isVisible());
    await tastiGrandi(pg, '.ppd-identita button', `${schema} identità selezione`);
    await pg.screenshot({ path: `${out}/${schema}-identita-selezione.png`, fullPage: true });
    await invio.getByRole('button', { name: 'Annulla' }).click();
    assert.equal(await invio.count(), 0);
    assert.equal(await pg.getByRole('checkbox').count(), 0, 'Annulla esce dalla selezione');
    await pg.getByRole('tab', { name: 'Bruno' }).click();
    assert.equal(await pg.locator('.ppi-tessera:not(.ppi-nuova)').count(), 1);
    assert.equal(await pg.getByRole('status').count(), 0, 'Bruno: niente da rinnovare');
    await pg.getByRole('button', { name: 'Aggiungi documento di Bruno' }).click();
    assert.deepEqual(await pg.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'aggiungi-documento', opzioni: { persona: 'Bruno Prova', fascicolo: 'identita', portafoglio: true } });
    if (schema === 'light') await pg.screenshot({ path: `${out}/light-identita-bruno.png` });
    assert.deepEqual(p2.errors, [], `${schema}: errori Identità`);
    await p2.context.close();
  }
  { // Classico: Documenti di prima.
    const { context, page, errors } = await nuova({ ...devices['Pixel 7'] }, true);
    await page.goto(`http://127.0.0.1:${PORTA}/tests/visual/personal-documenti.html`);
    await page.getByText('Cosa ti serve?').waitFor();
    assert.equal(await page.locator('.ppd').count(), 0);
    assert.deepEqual(errors, []); await context.close();
  }
  assert.deepEqual(scritture, [], 'solo letture');
  console.log('personal-documenti PASS (Pixel 7 chiaro e scuro, Identità, classico)');
} finally {
  await browser?.close();
  server.kill();
}
