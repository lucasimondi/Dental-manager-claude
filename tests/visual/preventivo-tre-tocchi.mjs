// PREVENTIVO-TRE-TOCCHI (PO 2026-12-21) — Pixel 7, synthetic data, no network.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-preventivo-tre-tocchi', base = 'http://127.0.0.1:5187'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5187', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const errors = [];
  const apri = async (query) => { const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage(); page.setDefaultTimeout(15000); page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort())); await page.goto(`${base}/tests/visual/preventivo-tre-tocchi.html${query}`); return page; };

  // Pagina Piani: contatori, invio con un tocco, accettato, annulla.
  const p = await apri('');
  await p.getByRole('button', { name: 'Da inviare 1' }).waitFor();
  for (const nome of ['Da rifare 1', 'In attesa 1', 'Da iniziare 1', 'In corso 0']) assert.equal(await p.getByRole('button', { name: nome }).count(), 1, nome);
  await p.screenshot({ path: `${out}/1-piani.png` });
  await p.getByRole('button', { name: 'Invia preventivo' }).click();
  const foglio = p.getByRole('dialog', { name: 'Preventivo per Paola Sintetica' });
  assert.match(await foglio.innerText(), /Sconto 10%[\s\S]*Totale\s*€\s1\.746,00/);
  await p.screenshot({ path: `${out}/2-foglio.png` });
  await foglio.getByRole('button', { name: 'Invia PDF' }).click();
  await foglio.getByText(/condiviso/).waitFor();
  assert.equal(await p.evaluate(() => window.__condivisi.length), 1, 'one tap shares');
  assert.equal(await p.evaluate(() => window.__documenti.filter((d) => d.piano_id === 1).length), 1);
  await foglio.getByRole('button', { name: 'Chiudi' }).click();
  await p.getByRole('button', { name: 'In attesa 2' }).click();
  await p.screenshot({ path: `${out}/3-in-attesa.png` });
  // Rimanda: stesso documento; tocco scaduto → secondo tocco.
  await p.evaluate(() => { window.__condividi = 'scaduto'; });
  await p.getByRole('group', { name: /Impianto 36/ }).getByRole('button', { name: 'Rimanda' }).click();
  await foglio.getByRole('button', { name: 'Invia PDF' }).click();
  await foglio.getByRole('button', { name: 'Condividi PDF' }).click();
  await foglio.getByText(/File condiviso/).waitFor();
  assert.equal(await p.evaluate(() => window.__documenti.filter((d) => d.piano_id === 1).length), 1, 'no duplicate document');
  await foglio.getByRole('button', { name: 'Ha accettato' }).click();
  assert.equal(await p.evaluate(() => window.__plans[0].stato), 'accettato');
  await p.getByRole('button', { name: 'Annulla', exact: true }).click();
  assert.equal(await p.evaluate(() => window.__plans[0].stato), 'attivo');
  await p.getByRole('button', { name: /^Da iniziare/ }).click();
  await p.getByRole('button', { name: 'Prenota' }).click();
  assert.equal(await p.evaluate(() => window.__prenota), 8);
  // Mascherine in «Modifica piano».
  await p.getByRole('button', { name: 'Apri Protesi di Ugo Prova' }).click();
  await p.getByRole('button', { name: 'Modifica piano' }).nth(1).click();
  await p.getByLabel('Mascherine invisibili').check(); await p.getByPlaceholder('es. 20').fill('20');
  await p.getByRole('button', { name: 'Salva', exact: true }).click();
  await p.waitForFunction(() => window.__plans[3].ortodonzia?.mascherineTotali === '20');

  // Scheda paziente.
  const s = await apri('?vista=scheda');
  const passo = s.getByRole('group', { name: 'Prossimo passo: Impianto 36' });
  await passo.scrollIntoViewIfNeeded();
  await s.screenshot({ path: `${out}/4-scheda.png` });
  assert.match(await s.getByRole('group', { name: 'Prossimo passo: Ponte' }).innerText(), /Il piano è cambiato/);
  // «Cambia voci o prezzi»: bozza del piano; il ponte resta una voce sola.
  await s.getByRole('group', { name: 'Prossimo passo: Ponte' }).getByRole('button').click();
  await s.getByRole('button', { name: 'Cambia voci o prezzi' }).click();
  await s.getByText('1 di 1').waitFor();
  assert.match(await s.locator('.pdc-piede').innerText(), /1\.500,00/);
  await s.getByRole('button', { name: 'Indietro', exact: true }).click(); await s.getByRole('button', { name: 'Indietro', exact: true }).click(); await s.getByRole('button', { name: 'Chiudi', exact: true }).last().click();
  await passo.getByRole('button', { name: 'Invia preventivo' }).click();
  await s.getByRole('button', { name: 'Invia PDF' }).click();
  await s.getByText(/condiviso/).waitFor();
  await s.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();
  await passo.getByRole('button', { name: 'Ha accettato' }).click();
  assert.equal(await s.evaluate(() => window.__plans[0].stato), 'accettato');
  await passo.getByText(/Accettato il .* con il preventivo N°/).waitFor();
  await passo.getByRole('button', { name: 'Prenota' }).waitFor();

  const d = await apri('?tema=dark');
  await d.getByRole('button', { name: 'Invia preventivo' }).click(); await d.waitForTimeout(400);
  await d.screenshot({ path: `${out}/6-scuro.png` });
  assert.deepEqual(errors, []);
  console.log('preventivo-tre-tocchi: PASS');
} finally { await browser?.close(); server.kill(); }
