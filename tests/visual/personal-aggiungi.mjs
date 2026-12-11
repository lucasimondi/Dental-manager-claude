// DOCUMENTI-NUOVO passo 3 — «Aggiungi un documento» in two steps, synthetic data only, Pixel 7 light/dark.
// Step 1 «Da dove»: Scansiona (opens the scanner, which comes back here), File, Da Drive. Step 2 «Controlla e salva»:
// preview with pages, proposed title, folder (no clinical folder), person, expiry + reminder → Archivia: one upload
// (mocked script), check in the archive, expiry date + Scadenze row. «Archivia e aggiungi un altro» goes back to step 1.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
const out = 'tests/visual/results-personal-aggiungi'; await mkdir(out, { recursive: true });
const PORTA = 5203;
const pdf = await PDFDocument.create(); pdf.addPage(); pdf.addPage();
const PDF2 = Buffer.from(await pdf.save());
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(PORTA), '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORTA}`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const nuova = async (opz) => {
    const context = await browser.newContext(opz); const page = await context.newPage(); const errors = []; const rete = { caricati: [], scritture: [] };
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      if (u.hostname === 'script.google.com') { const b = JSON.parse(req.postData()); rete.caricati.push({ ...b, dati: b.dati ? 'sì' : 'no' }); return json({ ok: true, id: 'n1', titolo: 'Contratto luce 2026' }); }
      if (u.hostname.endsWith('supabase.co')) {
        if (u.pathname.includes('/auth/')) return json({});
        const uno = (req.headers().accept || '').includes('pgrst.object');
        if (req.method() !== 'GET' && req.method() !== 'HEAD') { rete.scritture.push({ m: req.method(), path: u.pathname.replace(/.*\//, ''), body: req.postDataJSON() }); return json(uno ? { id: 'x' } : []); }
        if (u.pathname.endsWith('/documenti')) return json(uno ? { id: 'n1', dati_estratti: { ente: 'Prova' } } : [{ id: 'n1', dati_estratti: { ente: 'Prova' } }]);
        return json(uno ? null : []);
      }
      return route.abort();
    });
    return { context, page, errors, rete };
  };
  // Pulsanti ≥44px; campi alti ≥44px; gli interruttori stanno in una riga da ≥44px.
  const tastiGrandi = async (page, nome) => {
    for (const b of await page.locator('.ppa button:visible, .ppa select:visible, .ppa input:not([type=checkbox]):visible, .ppa-interruttore:visible').all()) {
      const box = await b.boundingBox(); const tag = await b.evaluate((e) => e.tagName);
      assert.ok(box.height >= 44 && (tag !== 'BUTTON' || box.width >= 44), `${nome}: ${tag} «${(await b.innerText().catch(() => '')).trim().slice(0, 30) || await b.getAttribute('aria-label')}» ≥44px (${Math.round(box.width)}×${Math.round(box.height)})`);
    }
  };
  const senzaLato = async (page, nome) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: niente scorrimento di lato`);
  for (const schema of ['light', 'dark']) {
    const { context, page, errors, rete } = await nuova({ ...devices['Pixel 7'], colorScheme: schema });
    await page.goto(`http://127.0.0.1:${PORTA}/tests/visual/personal-aggiungi.html`);
    // Passo 1.
    await page.getByText('Passo 1 di 2').waitFor();
    await page.getByRole('heading', { name: /Da dove/ }).waitFor();
    for (const n of [/Scansiona/, /File/, /Da Drive/]) assert.ok(await page.getByRole('button', { name: n }).isVisible());
    await tastiGrandi(page, `${schema} passo 1`); await senzaLato(page, `${schema} passo 1`);
    await page.screenshot({ path: `${out}/${schema}-passo1.png` });
    await page.getByRole('button', { name: /Scansiona/ }).click();
    assert.deepEqual(await page.evaluate(() => window.aggTest.sostituiti.at(-1)), { tipo: 'scansione', opzioni: { ritorno: 'aggiungi-documento', fotocamera: true } });
    // File dal telefono → passo 2.
    await page.locator('input[type=file]').first().setInputFiles({ name: 'Contratto_luce_2026.pdf', mimeType: 'application/pdf', buffer: PDF2 });
    await page.getByText('Passo 2 di 2').waitFor();
    await page.getByText('Proposto da Poliedron').waitFor();
    await page.getByText('Contratto_luce_2026.pdf').waitFor();
    await page.getByText(/^2 pagine · /).waitFor();
    assert.equal(await page.getByLabel('Titolo', { exact: true }).inputValue(), 'Contratto luce 2026');
    await page.getByText('La sceglie Poliedron leggendolo').waitFor();
    await page.locator('.ppa-valore').getByRole('button', { name: 'Cambia' }).click();
    const cartelle = await page.getByLabel('Cartella', { exact: true }).locator('option').allInnerTexts();
    assert.deepEqual(cartelle, ['In automatico (la sceglie Poliedron)', 'Utenze', 'Casa'], 'niente cartella clinica');
    await page.getByLabel('Cartella', { exact: true }).selectOption('casa');
    await page.getByLabel('Persona', { exact: true }).selectOption('Anna Prova');
    assert.equal(await page.getByText('Ricordamelo nelle Scadenze').count(), 0, 'senza data niente promemoria');
    await page.getByLabel('Scadenza', { exact: true }).fill('2027-03-31');
    await page.getByRole('switch', { name: /Ricordamelo nelle Scadenze/ }).waitFor();
    assert.ok(await page.getByRole('switch', { name: /Ricordamelo/ }).isChecked());
    await tastiGrandi(page, `${schema} passo 2`); await senzaLato(page, `${schema} passo 2`);
    await page.screenshot({ path: `${out}/${schema}-passo2.png`, fullPage: true });
    // Ritaglia o aggiungi pagina → lo scanner con il file.
    await page.getByRole('button', { name: /Ritaglia o aggiungi pagina/ }).click();
    const s = await page.evaluate(() => window.aggTest.sostituiti.at(-1));
    assert.equal(s.tipo, 'scansione'); assert.deepEqual(s.files, ['Contratto_luce_2026.pdf']); assert.equal(s.opzioni.ritorno, 'aggiungi-documento');
    // Archivia.
    await page.getByRole('button', { name: 'Archivia', exact: true }).click();
    await page.waitForFunction(() => window.aggTest.sostituiti.at(-1)?.tipo === 'documento');
    assert.deepEqual(await page.evaluate(() => window.aggTest.sostituiti.at(-1)), { tipo: 'documento', id: 'n1' });
    assert.equal(rete.caricati.length, 1, 'un solo caricamento');
    const c = rete.caricati[0];
    assert.equal(c.token, 'token-finto'); assert.equal(c.descrizione, 'Contratto luce 2026'); assert.equal(c.titolo, undefined, 'titolo proposto: lo rifinisce la lettura');
    assert.equal(c.fascicolo, 'casa'); assert.equal(c.persona, 'Anna Prova'); assert.equal(c.nonAnalizzare, false); assert.equal(c.nome, 'Contratto_luce_2026.pdf');
    assert.deepEqual(rete.scritture.map((w) => `${w.m} ${w.path}`), ['PATCH documenti', 'POST scadenze']);
    assert.deepEqual(rete.scritture[0].body, { dati_estratti: { ente: 'Prova', scadenza_documento: '2027-03-31' } });
    assert.equal(rete.scritture[1].body.categoria, 'rinnovo_documento'); assert.equal(rete.scritture[1].body.data, '2027-03-31');
    assert.deepEqual(await page.evaluate(() => window.aggTest.messaggi), ['Archiviato: Contratto luce 2026']);
    assert.deepEqual(errors, [], `${schema}: errori`);
    await context.close();
  }
  { // Da Identità (persona già scelta), foto, titolo scritto, «Archivia e aggiungi un altro» senza scadenza.
    const { context, page, errors, rete } = await nuova({ ...devices['Pixel 7'] });
    await page.goto(`http://127.0.0.1:${PORTA}/tests/visual/personal-aggiungi.html?persona=Bruno%20Prova`);
    await page.locator('input[type=file]').nth(1).setInputFiles({ name: 'IMG_2041.png', mimeType: 'image/png', buffer: PNG });
    await page.getByText('Passo 2 di 2').waitFor();
    assert.equal(await page.locator('.ppa-anteprima img').count(), 1, 'anteprima della foto');
    await page.getByText(/^1 pagina · /).waitFor();
    assert.equal(await page.getByLabel('Titolo', { exact: true }).inputValue(), '', 'nome del telefono: niente titolo proposto');
    assert.equal(await page.getByLabel('Persona', { exact: true }).inputValue(), 'Bruno Prova');
    await page.getByLabel('Titolo', { exact: true }).fill('Codice fiscale Bruno');
    await page.getByRole('switch', { name: /Fai leggere a Poliedron/ }).uncheck();
    await page.getByRole('button', { name: 'Archivia e aggiungi un altro' }).click();
    await page.getByText('Passo 1 di 2').waitFor();
    assert.equal(rete.caricati.length, 1);
    const c = rete.caricati[0];
    assert.equal(c.titolo, 'Codice fiscale Bruno'); assert.equal(c.fascicolo, 'identita'); assert.equal(c.portafoglio, true); assert.equal(c.nonAnalizzare, true); assert.equal(c.persona, 'Bruno Prova');
    assert.deepEqual(rete.scritture, [], 'senza scadenza nessun’altra scrittura');
    assert.deepEqual(errors, []); await context.close();
  }
  console.log('personal-aggiungi PASS (Pixel 7 chiaro e scuro, passo 1 e 2, archivia, aggiungi un altro)');
} finally {
  await browser?.close();
  server.kill();
}
