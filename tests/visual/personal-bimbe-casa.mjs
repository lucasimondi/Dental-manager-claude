// BIMBE-COMPLETA, synthetic only (two invented girls, fixed clock Monday 14/12/2026). The app on its own as a family
// «adulto» account (the mamma) and as a «bimba» account: Oggi, Agenda (week), colour and symbol, Spese condivise
// (saldo, new expense 60/40, Pareggia), Documenti (expiry banner, masked number, front/back photo uploaded to the
// private `bimbe` bucket), Salute (in arrivo + new visit). A girl does not see Spese. Pixel 7 light/dark, 1280×800.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-bimbe-casa'; await mkdir(out, { recursive: true });
const A = '11111111-1111-4111-8111-111111111111', G = '22222222-2222-4222-8222-222222222222';
const BIMBE = [
  { id: A, ambito: 'bimbe', tipo: 'bimba', nome: 'Anna Prova', descrizione: '4ª B', colore: 'viola', ordine: 0, foto: null, persone: [], note: null,
    campi: [{ gruppo: 'salute', etichetta: 'Prossimo vaccino', valore: '2026-12-23', tipo: 'data', avviso: true }],
    registro: [{ id: 'r0000001', data: '2026-12-14', voce: 'Verifica', materia: 'Matematica', ora: '10:00' }, { id: 'r0000002', data: '2026-12-16', voce: 'Interrogazione', materia: 'Inglese', ora: '11:00' }] },
  { id: G, ambito: 'bimbe', tipo: 'bimba', nome: 'Giulia Prova', descrizione: '2ª A', colore: 'arancio', ordine: 1, foto: null, persone: [], note: null, campi: [],
    registro: [{ id: 'r0000004', data: '2026-12-14', voce: 'Sport', materia: 'Nuoto', ora: '16:30' }, { id: 'r0000005', data: '2026-12-18', voce: 'Pediatra', ora: '15:00' }, { id: 'r0000006', data: '2026-12-19', voce: 'Festa' }] },
];
const SPESE = [
  { id: 's1', data: '2026-12-12', descrizione: 'Scarpe da ginnastica', bimba: A, importo: 59.9, pagato_da: 'mamma', quota_luca: 50, tipo: 'spesa', creato_il: '2026-12-12' },
  { id: 's2', data: '2026-12-10', descrizione: 'Mensa di dicembre', bimba: null, importo: 120, pagato_da: 'luca', quota_luca: 50, tipo: 'spesa', creato_il: '2026-12-10' },
  { id: 's3', data: '2026-12-01', descrizione: 'Corso di nuoto', bimba: G, importo: 210, pagato_da: 'luca', quota_luca: 60, tipo: 'spesa', creato_il: '2026-12-01' },
];
const DOCS = [
  { id: 'd1', bimba: A, genere: 'documento', tipo: "Carta d'identità", titolo: null, numero: 'CA12345482', data: null, scadenza: '2027-03-12', luogo: null, note: null, file: [], creato_il: '2026-01-01' },
  { id: 'd2', bimba: G, genere: 'visita', tipo: 'Pediatra', titolo: 'Bilancio di salute 6 anni', numero: null, data: '2026-11-28', scadenza: null, luogo: 'Studio pediatra', note: null, file: [{ path: `${G}/a.pdf`, nome: 'bilancio.pdf', mime: 'application/pdf' }], creato_il: '2026-11-28' },
];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5189', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5189')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const apri = async (opz, ruolo) => {
    const context = await browser.newContext(opz); const page = await context.newPage(); const errors = []; const scritture = [];
    await page.clock.setFixedTime(new Date('2026-12-14T09:00:00'));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname.endsWith('supabase.co')) {
        const body = req.postData() && !/storage/.test(u.pathname) ? JSON.parse(req.postData()) : null;
        if (!['GET', 'HEAD'].includes(req.method())) scritture.push({ metodo: req.method(), p: u.pathname, q: u.search, body });
        if (u.pathname.includes('/storage/v1/object/sign/')) return route.fulfill({ json: { signedURL: '/object/sign/bimbe/x?token=t' } });
        if (u.pathname.includes('/storage/v1/object/bimbe/')) return route.fulfill({ json: { Key: u.pathname.split('/object/')[1] } });
        if (u.pathname.includes('/storage/v1/')) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
        if (u.pathname.endsWith('/rpc/famiglia_io')) return route.fulfill({ json: [{ ruolo, nome: ruolo === 'bimba' ? 'Anna' : 'Monica' }] });
        if (u.pathname.endsWith('/mie_cose') && req.method() === 'PATCH') return route.fulfill({ json: { id: 'x', modificato_il: new Date().toISOString() } });
        if (u.pathname.endsWith('/mie_cose')) return route.fulfill({ json: BIMBE });
        if (u.pathname.endsWith('/bimbe_spese') && req.method() === 'POST') return route.fulfill({ json: { id: `n${scritture.length}`, creato_il: '2026-12-14T09:00', ...body } });
        if (u.pathname.endsWith('/bimbe_spese')) return route.fulfill({ json: ruolo === 'bimba' ? [] : SPESE });
        if (u.pathname.endsWith('/bimbe_documenti') && req.method() === 'POST') return route.fulfill({ json: { id: `n${scritture.length}`, creato_il: '2026-12-14T09:00', ...body } });
        if (u.pathname.endsWith('/bimbe_documenti')) return route.fulfill({ json: DOCS });
        return route.fulfill({ json: [] });
      }
      return route.abort();
    });
    await page.addInitScript(() => sessionStorage.clear());
    await page.goto('http://127.0.0.1:5189/tests/visual/personal-app-cose.html?ambito=bimbe&sola=1&famiglia=1');
    return { context, page, errors, scritture };
  };
  const nienteLaterale = async (page, nome) => { const largo = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(largo <= 0, `${nome}: niente scorrimento laterale (${largo})`); };

  for (const [nome, opz] of [['phone-light', { ...devices['Pixel 7'], colorScheme: 'light' }], ['phone-dark', { ...devices['Pixel 7'], colorScheme: 'dark' }], ['desktop', { viewport: { width: 1280, height: 800 } }]]) {
    const { context, page, errors, scritture } = await apri(opz, 'adulto');
    // Oggi (tavola 6)
    await page.getByRole('heading', { name: 'Ciao Monica!' }).waitFor({ timeout: 20000 });
    const oggi = page.locator('.pp-bc-oggi .pp-bc-card').first();
    assert.equal(await oggi.locator('.pp-bc-riga').count(), 2, `${nome}: due impegni oggi`);
    assert.match(await oggi.locator('.pp-bc-riga').first().innerText(), /10:00[\s\S]*Verifica · Matematica[\s\S]*Anna/);
    assert.match(await page.locator('.pp-bc-riquadro.spese').innerText(), /Devi 114,05.* a Luca/, `${nome}: saldo della mamma`);
    assert.match(await page.locator('.pp-bc-riquadro.documenti').innerText(), /1 in scadenza/);
    assert.match(await page.locator('.pp-bc-riquadro.salute').innerText(), /Pediatra Giulia tra 4 giorni/);
    await nienteLaterale(page, nome);
    await page.screenshot({ path: `${out}/${nome}-1-oggi.png`, fullPage: true });

    // Stile (tavola 8): Anna sceglie Mare e la stella; Arancio è di Giulia
    await page.locator('.pp-bc-famiglia button', { hasText: 'Anna' }).click();
    await page.getByRole('heading', { name: 'Il tuo stile, Anna' }).waitFor();
    assert.ok(await page.getByRole('radio', { name: /Arancio/ }).isDisabled(), `${nome}: arancio già di Giulia`);
    await page.getByRole('radio', { name: /Mare/ }).click(); await page.getByRole('radio', { name: /Stella/ }).click();
    await page.screenshot({ path: `${out}/${nome}-2-stile.png`, fullPage: true });
    await page.getByRole('button', { name: 'Fatto!' }).click(); await page.waitForTimeout(400);
    let w = scritture.findLast((x) => x.p.endsWith('/mie_cose'));
    assert.ok(w && w.q.includes(A) && w.body.colore === 'mare' && w.body.campi.some((c) => c.tipo === 'simbolo' && c.valore === 'stella'), `${nome}: stile salvato nella scheda di Anna`);

    // Agenda (tavola 7)
    await page.locator('.pp-bc-parti').getByRole('button', { name: 'Agenda' }).click();
    await page.locator('.pp-bc-settimana').waitFor();
    assert.equal(await page.locator('.pp-bc-blocco').count(), 4, `${nome}: 4 impegni con l'ora questa settimana`);
    assert.equal(await page.locator('.pp-bc-pillola').count(), 1, `${nome}: la festa senza ora va in «tutto il giorno»`);
    await nienteLaterale(page, nome);
    await page.screenshot({ path: `${out}/${nome}-3-agenda.png`, fullPage: true });
    await page.locator('.pp-bc-blocco').first().click();
    await page.locator('.pp-bc-foglio .pp-bs-dettaglio').waitFor();
    await page.locator('.pp-bc-foglio').getByRole('button', { name: 'Chiudi' }).click();

    // Spese (tavola 9)
    await page.locator('.pp-bc-parti').getByRole('button', { name: 'Spese' }).click();
    await page.locator('.pp-bc-saldo').waitFor();
    assert.match(await page.locator('.pp-bc-saldo').innerText(), /114,05[\s\S]*la mamma deve a Luca/, `${nome}: saldo di dicembre`);
    assert.equal(await page.locator('.pp-bc-spesa').count(), 3);
    await page.screenshot({ path: `${out}/${nome}-4-spese.png`, fullPage: true });
    await page.getByRole('button', { name: '+ Spesa' }).click();
    const m = page.locator('.pp-bc-modulo');
    await m.getByLabel("Cos'è").fill('Libri e quaderni'); await m.getByLabel('Importo').fill('43,20');
    await m.getByRole('button', { name: /Giulia/ }).click(); await m.getByRole('button', { name: '60 / 40' }).click();
    const bassi = await m.locator('button').evaluateAll((bs) => bs.filter((b) => b.getBoundingClientRect().height < 36).map((b) => b.textContent));
    assert.deepEqual(bassi, [], `${nome}: tasti della spesa abbastanza alti`);
    await m.getByRole('button', { name: 'Salva' }).click(); await page.waitForTimeout(300);
    w = scritture.findLast((x) => x.p.endsWith('/bimbe_spese'));
    assert.deepEqual([w.metodo, w.body.descrizione, w.body.importo, w.body.pagato_da, w.body.quota_luca, w.body.bimba], ['POST', 'Libri e quaderni', 43.2, 'mamma', 60, G], `${nome}: spesa salvata, pagata dalla mamma`);
    assert.equal(await page.locator('.pp-bc-spesa').count(), 4);
    await page.getByRole('button', { name: 'Pareggia' }).click();
    await page.locator('.pp-bc-saldo').getByRole('button', { name: 'Pareggia' }).last().click(); await page.waitForTimeout(300);
    w = scritture.findLast((x) => x.p.endsWith('/bimbe_spese'));
    assert.equal(w.body.tipo, 'pareggio'); assert.equal(w.body.pagato_da, 'mamma');
    assert.match(await page.locator('.pp-bc-saldo').innerText(), /Siete pari/, `${nome}: dopo il pareggio siete pari`);

    // Documenti (tavola 11)
    await page.locator('.pp-bc-parti').getByRole('button', { name: 'Documenti' }).click();
    await page.locator('.pp-bc-avviso').waitFor();
    assert.match(await page.locator('.pp-bc-avviso').innerText(), /Carta d'identità di Anna scade tra 3 mesi/);
    assert.match(await page.locator('.pp-bc-doc').innerText(), /CA •••• 482/);
    await page.locator('.pp-bc-doc').getByRole('button', { name: 'Mostra' }).click();
    assert.match(await page.locator('.pp-bc-doc').innerText(), /CA12345482/);
    await page.getByRole('button', { name: '+ Documento' }).click();
    const d = page.locator('.pp-bc-modulo');
    await d.getByRole('button', { name: /Giulia/ }).click(); await d.getByRole('button', { name: 'Passaporto' }).click();
    await d.getByLabel('Numero del documento').fill('YB9876931'); await d.getByLabel('Scade il').fill('2029-07-04');
    await d.locator('input[type=file]').first().setInputFiles({ name: 'fronte.png', mimeType: 'image/png', buffer: PNG });
    await d.locator('.pp-bc-file').first().waitFor();
    const up = scritture.find((x) => x.p.includes('/storage/v1/object/bimbe/'));
    assert.ok(up && up.p.includes(`/bimbe/${G}/`), `${nome}: foto caricata nella cartella di Giulia`);
    await page.screenshot({ path: `${out}/${nome}-5-documento.png`, fullPage: true });
    await d.getByRole('button', { name: 'Salva' }).click(); await page.waitForTimeout(400);
    w = scritture.findLast((x) => x.p.endsWith('/bimbe_documenti'));
    assert.ok(w.body.tipo === 'Passaporto' && w.body.scadenza === '2029-07-04' && w.body.file[0].lato === 'fronte' && w.body.file[0].path.startsWith(`${G}/`), `${nome}: passaporto salvato`);
    w = scritture.findLast((x) => x.p.endsWith('/mie_cose'));
    assert.ok(w.q.includes(G) && w.body.campi.some((c) => c.etichetta === 'Passaporto: scadenza' && c.valore === '2029-07-04'), `${nome}: scadenza copiata nella scheda di Giulia`);
    await page.screenshot({ path: `${out}/${nome}-6-documenti.png`, fullPage: true });

    // Salute (tavola 10)
    await page.locator('.pp-bc-parti').getByRole('button', { name: 'Salute' }).click();
    await page.locator('.pp-bc-arrivo').first().waitFor();
    assert.match(await page.locator('.pp-bc-arrivo').first().innerText(), /Pediatra · Giulia/);
    assert.match(await page.locator('.pp-bc-salute').innerText(), /Bilancio di salute 6 anni/);
    await page.getByRole('button', { name: '+ Visita o referto' }).click();
    const v = page.locator('.pp-bc-modulo');
    await v.getByRole('button', { name: /Anna/ }).click(); await v.getByRole('button', { name: 'Vaccino' }).click();
    await v.getByLabel('Cosa').fill('Richiamo'); await v.getByLabel('Giorno della visita').fill('2026-12-10');
    await v.getByRole('button', { name: 'Salva' }).click(); await page.waitForTimeout(300);
    w = scritture.findLast((x) => x.p.endsWith('/bimbe_documenti'));
    assert.ok(w.body.genere === 'visita' && w.body.bimba === A && w.body.data === '2026-12-10', `${nome}: visita salvata`);
    await nienteLaterale(page, nome);
    await page.screenshot({ path: `${out}/${nome}-7-salute.png`, fullPage: true });
    assert.ok(!scritture.some((x) => x.metodo === 'DELETE'), `${nome}: nessuna cancellazione`);
    assert.deepEqual(errors, [], `${nome}: nessun errore`);
    await context.close();
  }

  // Una bimba: niente spese.
  const { context, page, errors } = await apri({ ...devices['Pixel 7'] }, 'bimba');
  await page.getByRole('heading', { name: 'Ciao Anna!' }).waitFor({ timeout: 20000 });
  assert.equal(await page.locator('.pp-bc-parti').getByRole('button', { name: 'Spese' }).count(), 0, 'bimba: niente Spese');
  assert.equal(await page.locator('.pp-bc-riquadro.spese').count(), 0);
  await page.screenshot({ path: `${out}/bimba-oggi.png`, fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
  console.log('personal-bimbe-casa: PASS');
} finally { await browser?.close(); server.kill(); }
