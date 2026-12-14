// PASSWORD-MIE, synthetic only: Cassaforte created, Google CSV read in the page (never uploaded), only encrypted blocks
// on the wire, «Mostra» and «Copia» on the card, edit puts the old version in the history, re-import skips equal ones.
// Pixel 7 light/dark and desktop 1280×800.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-password'; await mkdir(out, { recursive: true });
const PASSWORD = 'password di prova sintetica';
const CSV = 'name,url,username,password,note\naccounts.google.com,https://accounts.google.com/,persona@example.com,GooglePass-Prova-1,\nIntesa,https://www.intesasanpaolo.com/,UTENTE77,IntesaPass-Prova-2,"domanda: gatto"\n,https://www.netflix.com/it/,persona@example.com,NetflixPass-Prova-3,\n';
const csvFile = `${out}/prova.csv`; await writeFile(csvFile, CSV);

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5191', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5191')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  { const p = await (await browser.newContext()).newPage(); await p.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.fulfill({ json: [] })));
    await p.goto('http://127.0.0.1:5191/tests/visual/personal-password.html'); await p.waitForTimeout(5000); await p.context().close(); }
  for (const [nome, opz] of [['phone-light', { ...devices['Pixel 7'], colorScheme: 'light' }], ['phone-dark', { ...devices['Pixel 7'], colorScheme: 'dark' }], ['desktop', { viewport: { width: 1280, height: 800 } }]]) {
    const context = await browser.newContext({ ...opz, permissions: ['clipboard-read', 'clipboard-write'] }); const page = await context.newPage(); const errors = []; const scritture = [];
    const righe = []; let cassa = null;
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname.endsWith('supabase.co')) {
        const body = req.postData() ? JSON.parse(req.postData()) : null;
        const t = u.pathname.split('/').pop();
        if (!['GET', 'HEAD'].includes(req.method())) scritture.push({ metodo: req.method(), tabella: t, body, testo: req.postData() || '' });
        if (t === 'impostazioni_app') { if (req.method() === 'POST') { cassa = { ...body.valore, aggiornato_il: 'T1' }; return route.fulfill({ status: 201, json: [] }); } return route.fulfill({ json: cassa ? { valore: cassa, aggiornato_il: 'T1' } : null }); }
        if (t === 'password_mie') {
          const ora = new Date().toISOString();
          if (req.method() === 'POST') { const n = { sito: '', utente: '', storico: [], origine: 'manuale', creato_il: ora, modificato_il: ora, archiviato_il: null, ...body }; righe.push(n); return route.fulfill({ status: 201, json: n }); }
          if (req.method() === 'PATCH') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); const v = righe.find((x) => x.id === id); Object.assign(v, body); return route.fulfill({ json: { ...v } }); }
          return route.fulfill({ json: righe });
        }
        return route.fulfill({ json: [] });
      }
      return route.abort();
    });
    await page.goto('http://127.0.0.1:5191/tests/visual/personal-password.html');
    await page.getByRole('heading', { name: 'Password', exact: true }).waitFor();
    await page.getByText('Nessuna password ancora').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: la pagina non scorre di lato`);
    await page.screenshot({ path: `${out}/${nome}-vuota.png`, fullPage: true });
    // Cassaforte nuova
    await page.getByLabel('Nuova password della Cassaforte').fill(PASSWORD);
    await page.getByLabel('Ripeti la password').fill(PASSWORD);
    await page.getByLabel(/se la dimentico/).check();
    await page.getByRole('button', { name: 'Crea la Cassaforte' }).click();
    await page.getByRole('button', { name: 'Chiudi' }).waitFor({ timeout: 15000 });
    // Importa
    await page.getByRole('button', { name: 'Importa da Google' }).click();
    await page.locator('input[type=file]').setInputFiles(csvFile);
    await page.getByText(/Cifra e importa 3/).waitFor();
    await page.screenshot({ path: `${out}/${nome}-importa.png`, fullPage: true });
    await page.getByRole('button', { name: /Cifra e importa 3/ }).click();
    await page.getByText(/cancella il file CSV/).waitFor({ timeout: 15000 });
    assert.equal(righe.length, 3, `${nome}: tre password salvate`);
    assert.ok(righe.every((r) => r.origine === 'google' && Object.keys(r.segreto).sort().join() === 'cipher,iv,v'), `${nome}: solo blocchi cifrati`);
    assert.doesNotMatch(scritture.map((w) => w.testo).join('\n'), /Pass-Prova|gatto|password di prova/, `${nome}: mai in chiaro verso il database`);
    await page.getByRole('button', { name: 'Vai alle password' }).click();
    await page.locator('.pp-pw-voce').first().waitFor();
    assert.deepEqual(await page.locator('.pp-pw-voce strong').allInnerTexts(), ['accounts.google.com', 'Intesa', 'Netflix']);
    await page.screenshot({ path: `${out}/${nome}-elenco.png`, fullPage: true });
    // Scheda
    await page.getByRole('button', { name: /Intesa/ }).click();
    await page.getByText('domanda: gatto').waitFor();
    assert.doesNotMatch(await page.locator('.pp-pw-scheda').innerText(), /IntesaPass/, `${nome}: password nascosta`);
    await page.getByRole('button', { name: 'Mostra' }).click();
    await page.getByText('IntesaPass-Prova-2').waitFor();
    await page.locator('.pp-pw-dato').filter({ hasText: 'Password' }).getByRole('button', { name: 'Copia' }).click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'IntesaPass-Prova-2');
    await page.screenshot({ path: `${out}/${nome}-scheda.png`, fullPage: true });
    // Modifica → storico
    await page.getByRole('button', { name: 'Modifica' }).click();
    await page.getByRole('button', { name: 'Genera' }).click();
    await page.screenshot({ path: `${out}/${nome}-modifica.png`, fullPage: true });
    await page.getByRole('button', { name: 'Cifra e salva' }).click();
    await page.getByText('1 versione precedente').waitFor();
    assert.equal(righe.find((r) => r.nome === 'Intesa').storico.length, 1);
    // Re-import: Intesa ora è diversa, le altre uguali
    await page.getByRole('button', { name: '‹ Password' }).click();
    await page.getByRole('button', { name: /Importa da Google Password/ }).click();
    await page.locator('input[type=file]').setInputFiles(csvFile);
    await page.getByText(/Cifra e importa 1/).waitFor();
    assert.match(await page.locator('.pp-pw-riassunto').innerText(), /0\s*nuove[\s\S]*1\s*cambiate[\s\S]*2\s*già uguali/);
    // Chiudi la Cassaforte
    await page.getByRole('button', { name: '‹ Password' }).click();
    await page.getByRole('button', { name: 'Chiudi' }).click();
    await page.getByText('Cassaforte chiusa').waitFor();
    assert.deepEqual(errors, [], `${nome}: nessun errore`);
    await context.close();
    console.log(`${nome}: ok`);
  }
} finally { await browser?.close(); server.kill(); }
