// RICERCA-AI (PO 2026-12-03, phone screenshots): "La barra di ricerca deve già essere quella di poliedron …
// se mi porta lì deve già essere scritta la cosa che cercavo … deve funzionare esattamente come ai, come quando
// cerco con gemini". Synthetic data only. Pixel 7 light/dark: typing shows «Chiedi a Poliedron AI «…»» above the
// local results; Invio asks Poliedron AI and the answer (with the cited document) appears under the bar, the
// Home stays; «Continua nella chat» opens the chat with the question and the answer already there. A question
// sent from the agenda bar (chat.invia) is sent at once and stays written in the chat. No writes.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-ricerca-ai'; await mkdir(out, { recursive: true });
const TROVATI = [{ id: '00000000-0000-4000-8000-0000000000d3', titolo: 'Libretto auto di prova', fascicolo: 'veicoli', mime_type: 'application/pdf', ente: 'Motorizzazione prova' }];
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5193', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5193')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [nome, opz] of [['phone-light', { ...devices['Pixel 7'], colorScheme: 'light' }], ['phone-dark', { ...devices['Pixel 7'], colorScheme: 'dark' }]]) {
    const context = await browser.newContext(opz); const page = await context.newPage(); const errors = []; const scritture = []; const domande = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await context.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
      if (u.hostname.endsWith('supabase.co')) {
        if (!['GET', 'HEAD'].includes(req.method()) && !u.pathname.includes('/rpc/')) scritture.push(u.pathname);
        if (u.pathname.endsWith('cerca_archivio_v2')) return json(TROVATI);
        return json([]);
      }
      if (u.hostname === 'script.google.com') {
        const b = JSON.parse(req.postData() || '{}');
        if (b.azione === 'chiedi') { domande.push(b.domanda); await new Promise((r) => setTimeout(r, 400)); return json({ ok: true, risposta: 'La revisione dell\'auto scade a marzo. Trovi i dati nel [[doc:00000000-0000-4000-8000-0000000000d3|Libretto auto di prova]].', proposte: [] }); }
        return json({ ok: false });
      }
      return route.abort();
    });
    await page.goto('http://127.0.0.1:5193/tests/visual/personal-ricerca-ai.html');
    const barra = page.getByRole('searchbox', { name: 'Cerca in Personal' });
    await barra.waitFor();
    assert.equal(await barra.getAttribute('placeholder'), 'Chiedi a Poliedron o cerca…');
    await barra.fill('quando scade la revisione auto');
    await page.getByRole('button', { name: /Chiedi a Poliedron AI.*quando scade la revisione auto/ }).waitFor();
    await page.locator('.ppt-riga', { hasText: 'Libretto auto di prova' }).waitFor();
    assert.deepEqual(domande, [], `${nome}: mentre scrivo nessuna domanda all'AI`);
    await barra.press('Enter');
    await page.getByText('Ci penso…').waitFor();
    await page.locator('.ppt-ai').getByText('La revisione dell\'auto scade a marzo.').waitFor();
    assert.deepEqual(domande, ['quando scade la revisione auto'], `${nome}: una domanda all'AI`);
    assert.equal(await barra.inputValue(), 'quando scade la revisione auto', `${nome}: la domanda resta nella barra`);
    assert.deepEqual((await page.evaluate(() => window.ricercaTest.vai)), [], `${nome}: resta nella Home`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: niente scorrimento di lato`);
    await page.screenshot({ path: `${out}/${nome}-risposta.png` });
    await page.locator('.ppt-ai').getByRole('button', { name: 'Libretto auto di prova' }).click();
    assert.deepEqual((await page.evaluate(() => window.ricercaTest.aperti)), [{ tipo: 'documento', id: '00000000-0000-4000-8000-0000000000d3' }]);

    await page.getByRole('button', { name: 'Continua nella chat ›' }).click();
    await page.getByRole('textbox', { name: 'Domanda a Poliedron' }).waitFor();
    await page.locator('.pp-messaggio-chat.utente', { hasText: 'quando scade la revisione auto' }).waitFor();
    await page.locator('.pp-messaggio-chat.assistente', { hasText: 'La revisione dell\'auto scade a marzo.' }).waitFor();
    assert.equal(domande.length, 1, `${nome}: la chat non richiede di nuovo`);
    await page.screenshot({ path: `${out}/${nome}-chat.png` });
    assert.deepEqual(scritture, [], `${nome}: solo letture`);
    assert.deepEqual(errors, []);

    // Domanda dalla barra dell'agenda (chat.invia): parte subito ed è scritta in chat.
    const p2 = await context.newPage();
    p2.on('pageerror', (e) => errors.push(e.message));
    await p2.goto('http://127.0.0.1:5193/tests/visual/personal-ricerca-ai.html?invia=revisione%20auto');
    await p2.locator('.pp-messaggio-chat.utente', { hasText: 'revisione auto' }).waitFor();
    await p2.locator('.pp-messaggio-chat.assistente', { hasText: 'La revisione dell\'auto scade a marzo.' }).waitFor();
    await p2.screenshot({ path: `${out}/${nome}-invia.png` });
    assert.equal(domande.filter((d) => d === 'revisione auto').length, 1, `${nome}: inviata una volta`);
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log('personal-ricerca-ai PASS (Pixel 7 chiaro e scuro)');
} finally { await browser?.close(); server.kill(); }
