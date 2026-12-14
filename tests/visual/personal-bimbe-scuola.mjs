// BIMBE-SCUOLA, synthetic only (two invented girls, fixed clock Monday 14/12/2026): «Oggi a scuola» from the timetable,
// «Prossimi impegni», a new «Interrogazione» picked by lesson hour (subject proposed from the timetable) saved in the
// girl's card, «Com'è andata» on a past test, the weekly timetable edited and saved. Pixel 7 light/dark, 1280×800.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-bimbe-scuola'; await mkdir(out, { recursive: true });
const orario = (righe) => ({ gruppo: 'orario', etichetta: 'Orario settimanale', tipo: 'orario', avviso: false, valore: JSON.stringify({ giorni: 5, entrata: '08:15', uscita: '13:15', note: 'Mar e gio uscita 16:15 con mensa', ore: righe }) });
const BIMBE = [
  { id: 'b1', ambito: 'bimbe', tipo: 'bimba', nome: 'Anna Prova', descrizione: '4ª B', colore: 'viola', ordine: 0, foto: null, persone: [], note: null,
    campi: [{ gruppo: 'scuola', etichetta: 'Scuola', valore: 'Scuola Esempio', tipo: 'testo' }, orario([
      ['Italiano', 'Matematica', 'Inglese', 'Italiano', 'Scienze', ''], ['Matematica', 'Italiano', 'Matematica', 'Storia', 'Italiano', ''],
      ['Inglese', 'Scienze', 'Inglese', 'Matematica', 'Matematica', ''], ['Storia', 'Musica', 'Italiano', 'Tecnologia', 'Inglese', ''], ['Arte', 'Ed. fisica', 'Geografia', 'Religione', 'Arte', '']])],
    registro: [{ id: 'r0000001', data: '2026-12-14', voce: 'Verifica', materia: 'Matematica', note: 'frazioni', lezione: '2' },
      { id: 'r0000002', data: '2026-12-11', voce: 'Verifica', materia: 'Scienze' },
      { id: 'r0000003', data: '2026-12-17', voce: 'Compito', materia: 'Storia', note: 'ricerca da consegnare' }] },
  { id: 'b2', ambito: 'bimbe', tipo: 'bimba', nome: 'Giulia Prova', descrizione: '2ª A', colore: 'ambra', ordine: 1, foto: null, persone: [], note: null, campi: [],
    registro: [{ id: 'r0000004', data: '2026-12-14', voce: 'Sport', materia: 'Nuoto', ora: '16:30' }, { id: 'r0000005', data: '2026-12-19', voce: 'Sport', materia: 'Gara di nuoto', ora: '10:00' }] },
];
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5188', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5188')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [nome, opz] of [['phone-light', { ...devices['Pixel 7'], colorScheme: 'light' }], ['phone-dark', { ...devices['Pixel 7'], colorScheme: 'dark' }], ['desktop', { viewport: { width: 1280, height: 800 } }]]) {
    const context = await browser.newContext(opz); const page = await context.newPage(); const errors = []; const scritture = [];
    await page.clock.setFixedTime(new Date('2026-12-14T09:00:00'));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname.endsWith('supabase.co')) {
        const body = req.postData() ? JSON.parse(req.postData()) : null;
        if (!['GET', 'HEAD'].includes(req.method())) scritture.push({ metodo: req.method(), q: u.search, body });
        if (u.pathname.endsWith('/mie_cose') && req.method() === 'PATCH') return route.fulfill({ json: { id: 'x', modificato_il: new Date().toISOString() } });
        if (u.pathname.endsWith('/mie_cose')) return route.fulfill({ json: u.searchParams.get('ambito') === 'eq.bimbe' ? BIMBE : [] });
        return route.fulfill({ json: [] });
      }
      return route.abort();
    });
    await page.goto('http://127.0.0.1:5188/tests/visual/personal-app-cose.html?ambito=bimbe&sola=1');
    await page.getByRole('button', { name: 'Bimbe', exact: true }).click(); // BIMBE-COMPLETA: le schede stanno nella parte «Bimbe»
    await page.getByRole('heading', { name: 'Prossimi impegni' }).waitFor({ timeout: 20000 });
    const oggi = page.locator('.pp-bs-oggi');
    assert.ok(await oggi.getByText('Oggi a scuola').isVisible(), `${nome}: Oggi a scuola`);
    assert.equal(await oggi.locator('.pp-bs-lezioni span').count(), 5, `${nome}: 5 lezioni di Anna lunedì (Giulia senza orario)`);
    assert.match(await oggi.locator('.pp-bs-lezioni span.segnata').innerText(), /Matematica · verifica/, `${nome}: verifica segnata alla 2ª ora`);
    const righe = page.locator('.pp-bs-impegni > .pp-bs-riga');
    assert.match(await righe.first().innerText(), /VERIFICA[\s\S]*Matematica: frazioni[\s\S]*Oggi[\s\S]*2ª ora · 09:15/, `${nome}: prima riga = verifica di oggi`);
    assert.ok(await page.locator('.pp-bs-esiti').getByText("Com'è andata?").isVisible(), `${nome}: verifica passata senza esito`);
    const largo = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(largo <= 0, `${nome}: niente scorrimento laterale (${largo})`);
    await page.screenshot({ path: `${out}/${nome}-1-oggi.png` });

    // esito della verifica passata
    await page.locator('.pp-bs-esiti .pp-bs-riga').first().click();
    await page.locator('.pp-bs-dettaglio').getByRole('button', { name: 'Fatta' }).click();
    await page.waitForTimeout(500);
    let w = scritture.findLast((x) => x.metodo === 'PATCH');
    assert.ok(w && w.q.includes('b1') && w.body.registro.find((r) => r.id === 'r0000002').esito === 'Fatta', `${nome}: esito salvato`);
    await page.screenshot({ path: `${out}/${nome}-2-esito.png` });
    await page.locator('.pp-bs-dettaglio').getByRole('button', { name: 'Chiudi' }).click();

    // nuovo impegno: interrogazione di Anna mercoledì alla 3ª ora → Inglese dall'orario
    await page.getByRole('button', { name: '+ Impegno' }).click();
    const nuovo = page.locator('.pp-bs-nuovo');
    await nuovo.getByRole('button', { name: /Anna/ }).click();
    await nuovo.getByRole('button', { name: 'Interrogazione', exact: true }).click();
    await nuovo.getByLabel('Giorno').fill('2026-12-16');
    await nuovo.getByRole('group', { name: 'Ora di lezione' }).getByRole('button', { name: /^3ª/ }).click();
    assert.equal(await nuovo.getByLabel('Materia').inputValue(), 'Inglese', `${nome}: materia proposta dall'orario`);
    assert.match(await nuovo.locator('.pp-bs-consiglio').innerText(), /mercoledì 3ª ora c'è inglese/, `${nome}: suggerimento dall'orario`);
    await nuovo.getByLabel('Note').fill('verbi irregolari');
    const alti = await nuovo.locator('button').evaluateAll((bs) => bs.filter((b) => b.getBoundingClientRect().height < 40).map((b) => b.textContent));
    assert.deepEqual(alti, [], `${nome}: tasti del nuovo impegno alti almeno 40 px`);
    await page.screenshot({ path: `${out}/${nome}-3-nuovo.png` });
    await nuovo.getByRole('button', { name: 'Salva per Anna' }).click(); await page.waitForTimeout(500);
    w = scritture.findLast((x) => x.metodo === 'PATCH');
    const r = w.body.registro.at(-1);
    assert.ok(w.q.includes('b1') && r.voce === 'Interrogazione' && r.materia === 'Inglese' && r.lezione === '3' && r.data === '2026-12-16' && /^[a-z0-9]{8}$/.test(r.id), `${nome}: impegno salvato nella scheda di Anna`);
    assert.ok(await page.locator('.pp-bs-riga', { hasText: 'Inglese: verbi irregolari' }).isVisible(), `${nome}: nuovo impegno in lista`);

    // orario nella scheda: modifica e salva
    const griglia = page.locator('[data-scheda="b1"] .pp-bs-orario');
    await griglia.scrollIntoViewIfNeeded();
    assert.equal(await griglia.locator('span[role="cell"].oggi').count(), 5, `${nome}: colonna di oggi evidenziata`);
    await page.screenshot({ path: `${out}/${nome}-4-orario.png` });
    await griglia.getByRole('button', { name: 'Modifica orario' }).click();
    await griglia.getByLabel('Ven 5ª ora').fill('Musica');
    await griglia.getByRole('button', { name: 'Salva orario' }).click(); await page.waitForTimeout(500);
    w = scritture.findLast((x) => x.metodo === 'PATCH');
    const campo = w.body.campi.find((c) => c.tipo === 'orario');
    assert.equal(JSON.parse(campo.valore).ore[4][4], 'Musica', `${nome}: orario salvato`);
    // Giulia senza orario: invito a scriverlo
    assert.ok(await page.locator('[data-scheda="b2"]').getByRole('button', { name: "+ Scrivi l'orario della scuola" }).count() === 1, `${nome}: invito orario`);
    assert.deepEqual(errors, [], `${nome}: nessun errore`);
    assert.ok(!scritture.some((x) => x.metodo === 'DELETE'), `${nome}: mai cancellazioni`);
    await context.close();
  }
  console.log('personal-bimbe-scuola: PASS');
} finally { await browser?.close(); server.kill(); }
