// BIMBE-CASA + BIMBE-SCUOLA, synthetic only (two invented girls, fixed clock Monday 14/12/2026 09:00). The Bimbe app
// on its own (Home icon): Oggi (greeting, girls, «Oggi a scuola», the day, summaries), Agenda (week, new commitment by
// lesson hour with the subject from the timetable, «Com'è andata?»), Spese (balance 47,45 €, new expense, Pareggia),
// Salute (new visit), Documenti (banner, show number, new document), colour and symbol, the card timetable;
// a family account picks «Chi sei?» once and a girl sees no Spese. Pixel 7 light/dark and 1280×800.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-bimbe-casa'; await mkdir(out, { recursive: true });
const orario = (righe) => ({ gruppo: 'orario', etichetta: 'Orario settimanale', tipo: 'orario', avviso: false, valore: JSON.stringify({ giorni: 5, entrata: '08:15', uscita: '13:15', note: '', ore: righe }) });
const S = (x) => ({ id: x.id, data: x.data, voce: 'Spesa', note: x.cosa, importo: x.importo, pagato: x.pagato, quota: x.quota || '50' });
const dati = () => [
  { id: 'b1', ambito: 'bimbe', tipo: 'bimba', nome: 'Anna Prova', descrizione: '4ª B', colore: 'viola', ordine: 0, foto: null, persone: [], note: null,
    campi: [{ gruppo: 'bimba', etichetta: "Carta d'identità: scadenza", valore: '2027-03-12', tipo: 'data', avviso: true }, { gruppo: 'bimba', etichetta: "Carta d'identità: numero", valore: 'CA0000482', tipo: 'testo' },
      { gruppo: 'bimba', etichetta: 'Passaporto: scadenza', valore: '2029-07-04', tipo: 'data', avviso: true }, { gruppo: 'salute', etichetta: 'Prossimo vaccino', valore: '2026-12-23', tipo: 'data', avviso: true },
      orario([['Italiano', 'Matematica', 'Inglese', 'Italiano', 'Scienze', ''], ['Matematica', 'Italiano', 'Matematica', 'Storia', 'Italiano', ''], ['Inglese', 'Scienze', 'Inglese', 'Matematica', 'Matematica', ''], ['Storia', 'Musica', 'Italiano', 'Tecnologia', 'Inglese', ''], ['Arte', 'Ed. fisica', 'Geografia', 'Religione', 'Arte', '']])],
    registro: [{ id: 'r0000001', data: '2026-12-14', voce: 'Verifica', materia: 'Matematica', note: 'frazioni', lezione: '2' }, { id: 'r0000002', data: '2026-12-11', voce: 'Verifica', materia: 'Scienze' },
      S({ id: 's0000001', data: '2026-12-12', cosa: 'Scarpe da ginnastica', importo: '59,90', pagato: 'mamma' }), S({ id: 's0000002', data: '2026-11-28', cosa: 'Pediatra privato', importo: '90,00', pagato: 'mamma' }),
      { id: 'v0000001', data: '2026-11-28', voce: 'Pediatra', luogo: 'Studio pediatrico', note: 'bilancio di salute' }] },
  { id: 'b2', ambito: 'bimbe', tipo: 'bimba', nome: 'Giulia Prova', descrizione: '2ª A', colore: 'arancio', ordine: 1, foto: null, persone: [], note: null, campi: [],
    registro: [{ id: 'r0000004', data: '2026-12-14', voce: 'Sport', materia: 'Nuoto', ora: '16:30', accompagna: 'mamma' }, { id: 'r0000005', data: '2026-12-19', voce: 'Sport', materia: 'Gara di nuoto', ora: '10:00' },
      S({ id: 's0000003', data: '2026-12-05', cosa: 'Libri e quaderni', importo: '43,20', pagato: 'mamma' }), S({ id: 's0000004', data: '2026-12-01', cosa: 'Corso di nuoto', importo: '210,00', pagato: 'luca', quota: '60' })] },
  { id: 'f1', ambito: 'bimbe', tipo: 'famiglia', nome: 'Famiglia', descrizione: null, colore: 'blu', ordine: 2, foto: null, persone: [], note: null, campi: [],
    registro: [S({ id: 's0000005', data: '2026-12-10', cosa: 'Mensa di dicembre', importo: '120,00', pagato: 'luca' }), { id: 'm0000001', data: '2026-12-14', ora: '18:15', voce: 'Impegno', note: 'Colloqui con le maestre', chi: 'famiglia' }] },
];
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5189', '--strictPort'], { stdio: 'ignore' });
let browser;
const ultima = (w, id) => w.findLast((x) => x.metodo === 'PATCH' && x.q.includes(id));
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5189')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [nome, opz] of [['phone-light', { ...devices['Pixel 7'], colorScheme: 'light' }], ['phone-dark', { ...devices['Pixel 7'], colorScheme: 'dark' }], ['desktop', { viewport: { width: 1280, height: 800 } }]]) {
    const context = await browser.newContext(opz); const page = await context.newPage(); const errors = []; const w = [];
    await page.clock.setFixedTime(new Date('2026-12-14T09:00:00'));
    page.on('pageerror', (e) => errors.push(e.message));
    const BIMBE = dati();
    await page.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname.endsWith('supabase.co')) {
        const body = req.postData() ? JSON.parse(req.postData()) : null;
        if (!['GET', 'HEAD'].includes(req.method())) w.push({ metodo: req.method(), q: u.search, body });
        if (u.pathname.endsWith('/mie_cose') && req.method() === 'PATCH') return route.fulfill({ json: { id: 'x', modificato_il: new Date().toISOString() } });
        if (u.pathname.endsWith('/mie_cose')) return route.fulfill({ json: u.searchParams.get('ambito') === 'eq.bimbe' ? BIMBE : [] });
        if (u.pathname.endsWith('/rpc/chi_sono')) return route.fulfill({ json: 'proprietario' });
        return route.fulfill({ json: [] });
      }
      return route.abort();
    });
    const shot = async (n) => { await page.waitForTimeout(350); await page.mouse.move(0, 0); return page.screenshot({ path: `${out}/${nome}-${n}.png` }); };
    await page.goto('http://127.0.0.1:5189/tests/visual/personal-app-cose.html?ambito=bimbe&sola=1');
    await page.getByRole('heading', { name: 'Ciao Luca!' }).waitFor({ timeout: 20000 });
    const nav = page.getByRole('navigation', { name: 'Sezioni di Bimbe' });
    assert.equal(await nav.getByRole('button').count(), 5, `${nome}: cinque sezioni`);
    assert.ok(await page.locator('.bf-scuola').getByText('Matematica · verifica').isVisible(), `${nome}: verifica segnata in Oggi a scuola`);
    assert.equal(await page.locator('.bf-riga-giorno').count() >= 3, true, `${nome}: la giornata (verifica, nuoto, colloqui)`);
    assert.match(await page.locator('.bf-riga-giorno', { hasText: 'Nuoto' }).innerText(), /la porta la mamma/, `${nome}: chi la porta`);
    assert.match(await page.locator('.bf-riassunto', { hasText: 'Spese condivise' }).innerText(), /47,45/, `${nome}: saldo nel riepilogo`);
    const largo = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(largo <= 0, `${nome}: niente scorrimento laterale (${largo})`);
    const piccoli = await page.locator('.bf-app button:visible').evaluateAll((bs) => bs.filter((b) => { const r = b.getBoundingClientRect(); return r.height < 40 && !b.closest('.pp-md-striscia'); }).map((b) => b.textContent.trim()));
    assert.deepEqual(piccoli, [], `${nome}: tocchi alti almeno 40 px`);
    await shot('1-oggi');

    // Agenda: nuova interrogazione alla 3ª ora di mercoledì → Inglese
    await nav.getByRole('button', { name: 'Agenda' }).click();
    await page.locator('.bf-settimana').waitFor();
    assert.ok(await page.locator('.bf-esiti').getByText("Com'è andata?").isVisible(), `${nome}: verifica passata da chiudere`);
    // Griglia con le ore: la verifica di Anna (2ª ora = 09:15) e il nuoto (16:30) lunedì, i colloqui (18:15) per tutti.
    const blocchi = page.locator('.bf-cal-col').first().locator('.bf-blocco');
    assert.equal(await blocchi.count(), 3, `${nome}: tre blocchi lunedì`);
    const [b915, b1630] = await Promise.all([blocchi.filter({ hasText: '09:15' }).boundingBox(), blocchi.filter({ hasText: '16:30' }).boundingBox()]);
    assert.ok(b1630.y - b915.y > 6 * 44 && b1630.y - b915.y < 8 * 52, `${nome}: blocchi messi all'ora giusta`);
    assert.ok(await page.locator('.bf-cal-col').nth(5).locator('.bf-blocco', { hasText: '10:00' }).isVisible(), `${nome}: gara di sabato alle 10`);
    assert.ok(b915.height >= 44, `${nome}: blocco alto almeno 44 px`);
    await shot('2-agenda');
    await blocchi.filter({ hasText: '16:30' }).click();
    await page.locator('.bf-giorno-carta .pp-bs-dettaglio, .bf-giorno-carta [role="group"]').first().waitFor();
    await page.getByRole('button', { name: 'Mese', exact: true }).click();
    await page.locator('.bf-mese-griglia').waitFor();
    assert.match(await page.locator('.bf-mese-griglia button.oggi').innerText(), /14[\s\S]*Verif\. Matematica[\s\S]*Nuoto/, `${nome}: mese con gli impegni`);
    await shot('2b-agenda-mese');
    await page.getByRole('button', { name: 'Giorno', exact: true }).click();
    assert.equal(await page.locator('.bf-cal.uno .bf-blocco').count(), 3, `${nome}: vista giorno`);
    await page.getByRole('button', { name: 'Settimana', exact: true }).click();
    await page.locator('.bf-settimana button').nth(2).click();
    await page.getByRole('button', { name: '+ Impegno' }).click();
    const f = page.getByRole('dialog', { name: 'Nuovo impegno' });
    await f.getByRole('button', { name: /Anna/ }).click();
    await f.getByRole('button', { name: 'Interrogazione', exact: true }).click();
    await f.getByRole('group', { name: 'Ora di lezione' }).getByRole('button', { name: /^3ª/ }).click();
    assert.equal(await f.getByLabel('Materia').inputValue(), 'Inglese', `${nome}: materia dall'orario`);
    await shot('3-nuovo-impegno');
    await f.getByRole('button', { name: 'Salva per Anna' }).click(); await page.waitForTimeout(400);
    let p = ultima(w, 'b1'); const r = p.body.registro.at(-1);
    assert.ok(r.voce === 'Interrogazione' && r.materia === 'Inglese' && r.lezione === '3' && r.data === '2026-12-16', `${nome}: impegno salvato`);
    assert.equal(await page.getByRole('dialog').count(), 0, `${nome}: il foglio si chiude`);

    // Spese: saldo, nuova spesa, pareggia
    await nav.getByRole('button', { name: 'Spese' }).click();
    const saldo = page.locator('.bf-saldo');
    assert.match(await saldo.innerText(), /47,45[\s\S]*la mamma deve a Luca/, `${nome}: saldo`);
    await shot('4-spese');
    await page.locator('.bf-fab').click();
    const fs = page.getByRole('dialog', { name: 'Nuova spesa' });
    await fs.getByLabel('Importo in euro').fill('30');
    await fs.getByLabel('Cosa').fill('Gita al museo');
    await fs.getByRole('group', { name: 'Per chi' }).getByRole('button', { name: /Giulia/ }).click();
    await shot('5-nuova-spesa');
    await fs.getByRole('button', { name: 'Salva spesa' }).click(); await page.waitForTimeout(400);
    p = ultima(w, 'b2'); const sp = p.body.registro.at(-1);
    assert.ok(sp.pagato === 'luca' && sp.importo === '30,00' && sp.quota === '50' && sp.note === 'Gita al museo', `${nome}: spesa salvata`);
    assert.match(await saldo.innerText(), /62,45/, `${nome}: saldo aggiornato`);
    await saldo.getByRole('button', { name: 'Pareggia' }).click();
    await saldo.getByRole('button', { name: 'Sì, pari' }).click(); await page.waitForTimeout(400);
    p = ultima(w, 'f1'); const par = p.body.registro.at(-1);
    assert.ok(par.voce === 'Pareggio' && par.importo === '62,45' && par.pagato === 'mamma', `${nome}: pareggio salvato`);
    assert.match(await saldo.innerText(), /Siete pari/, `${nome}: pari`);

    // Salute: nuova visita
    await nav.getByRole('button', { name: 'Salute' }).click();
    assert.ok(await page.locator('.bf-arrivo', { hasText: 'vaccino' }).count() >= 1, `${nome}: vaccino in arrivo`);
    await page.locator('.bf-fab').click();
    const fv = page.getByRole('dialog', { name: 'Nuova visita' });
    await fv.getByRole('button', { name: 'Dentista', exact: true }).click();
    await fv.getByLabel('Giorno').fill('2027-01-12');
    await fv.getByLabel('Dove o con chi').fill('Studio dentistico');
    await fv.getByRole('button', { name: 'Salva visita' }).click(); await page.waitForTimeout(400);
    p = ultima(w, 'b1');
    assert.ok(p.body.registro.at(-1).voce === 'Dentista' && p.body.registro.at(-1).luogo === 'Studio dentistico', `${nome}: visita salvata`);
    await shot('6-salute');

    // Documenti: avviso, mostra numero, nuovo documento
    await nav.getByRole('button', { name: 'Documenti' }).click();
    assert.match(await page.locator('.bf-avviso').innerText(), /Carta d'identità di Anna scade tra 3 mesi/, `${nome}: avviso carta d'identità`);
    const carta = page.locator('.bf-doc', { hasText: "Carta d'identità" });
    assert.match(await carta.innerText(), /•••• 482/);
    await carta.getByRole('button', { name: 'Mostra' }).click();
    assert.match(await carta.innerText(), /CA0000482/, `${nome}: numero mostrato`);
    await shot('7-documenti');
    await page.locator('.bf-fab').click();
    const fd = page.getByRole('dialog', { name: 'Nuovo documento' });
    await fd.getByRole('button', { name: /Giulia/ }).click();
    await fd.getByRole('button', { name: 'Tessera sanitaria' }).click();
    await fd.getByLabel('Scadenza').fill('2031-06-30');
    await fd.getByRole('button', { name: 'Salva documento' }).click(); await page.waitForTimeout(400);
    p = ultima(w, 'b2');
    assert.ok(p.body.campi.some((c) => c.etichetta === 'Tessera sanitaria: scadenza' && c.valore === '2031-06-30' && c.avviso), `${nome}: documento salvato`);

    // Colore e simbolo
    await nav.getByRole('button', { name: 'Oggi' }).click();
    await page.getByRole('button', { name: 'Colori' }).click();
    const fc = page.getByRole('dialog', { name: 'Colore e simbolo' });
    assert.ok(await fc.getByRole('radio', { name: 'Arancio, già di Giulia' }).isDisabled(), `${nome}: colore della sorella non disponibile`);
    await fc.getByRole('radio', { name: 'Mare' }).click();
    await fc.getByRole('radio', { name: 'Stella' }).click(); await page.waitForTimeout(400);
    p = ultima(w, 'b1');
    assert.ok(w.some((x) => x.q.includes('b1') && x.body?.colore === 'mare') && p.body.campi.some((c) => c.tipo === 'simbolo' && c.valore === 'stella'), `${nome}: colore e simbolo salvati`);
    await shot('8-stile');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(), 0, `${nome}: Esc chiude`);

    // Schede: orario nella scheda di Anna
    await page.locator('.bf-avatar', { hasText: 'Anna' }).click();
    const griglia = page.locator('[data-scheda="b1"] .pp-bs-orario');
    await griglia.waitFor();
    assert.equal(await griglia.locator('span[role="cell"].oggi').count(), 5, `${nome}: orario con la colonna di oggi`);
    await page.getByRole('button', { name: 'Oggi' }).first().click();

    // Dentro Personal (cornice vera: testata, contenuto, barra del telefono e stili della barra applicazioni).
    await page.goto('http://127.0.0.1:5189/tests/visual/personal-app-cose.html?ambito=bimbe&cornice=1');
    await page.getByRole('heading', { name: 'Ciao Luca!' }).waitFor({ timeout: 20000 });
    await page.evaluate(() => sessionStorage.clear());
    const navP = page.getByRole('navigation', { name: 'Sezioni di Bimbe' });
    const geo = await page.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect();
      const n = r('.bf-tab'), app = r('.bf-app'), fab = r('.bf-fab'), barra = r('.pt-barra, .pp-barra-telefono, nav.pt');
      return { largo: document.documentElement.scrollWidth - innerWidth, n: n && { l: n.left, r: n.right, t: n.top, b: n.bottom }, app: app.width, vw: innerWidth, fab: fab && fab.bottom, barra: barra && barra.top };
    });
    assert.ok(geo.largo <= 0, `${nome} in Personal: la pagina non scorre di lato (${geo.largo})`);
    assert.ok(geo.n.l >= 0 && geo.n.r <= geo.vw, `${nome} in Personal: barra delle sezioni tutta dentro lo schermo`);
    assert.ok(geo.app > Math.min(geo.vw - 60, 560), `${nome} in Personal: l'app usa la larghezza (${geo.app}/${geo.vw})`);
    if (geo.barra) assert.ok(geo.fab <= geo.barra, `${nome} in Personal: il + sta sopra la barra di Personal`);
    for (const b of await navP.getByRole('button').all()) assert.ok((await b.boundingBox()).height >= 44, `${nome} in Personal: sezioni ≥44 px`);
    await shot('9-in-personal-oggi');
    await navP.getByRole('button', { name: 'Agenda' }).click();
    await page.locator('.bf-settimana').waitFor();
    assert.ok(await navP.isVisible(), `${nome} in Personal: barra visibile in Agenda`);
    await shot('10-in-personal-agenda');
    await page.mouse.wheel(0, 900); await page.waitForTimeout(250);
    const top = await navP.evaluate((n) => n.getBoundingClientRect().top);
    const testata = await page.evaluate(() => document.querySelector('.pp-testata')?.getBoundingClientRect().bottom ?? 0);
    assert.ok(top >= Math.min(testata, 0) - 1, `${nome} in Personal: la barra non finisce sotto la testata`);
    assert.deepEqual(errors, [], `${nome}: nessun errore`);
    assert.ok(!w.some((x) => x.metodo === 'DELETE'), `${nome}: mai cancellazioni`);
    await context.close();
  }

  // Account famiglia: «Chi sei?» una volta; una bimba non vede le spese.
  const context = await browser.newContext({ ...devices['Pixel 7'] }); const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2026-12-14T09:00:00'));
  await page.route('**/*', (route) => { const u = new URL(route.request().url()); if (u.hostname === '127.0.0.1') return route.continue();
    if (u.pathname.endsWith('/mie_cose') && route.request().method() === 'GET') return route.fulfill({ json: dati() });
    return u.hostname.endsWith('supabase.co') ? route.fulfill({ json: [] }) : route.abort(); });
  await page.goto('http://127.0.0.1:5189/tests/visual/personal-app-cose.html?ambito=bimbe&sola=1&famiglia=1');
  await page.getByRole('heading', { name: 'Chi sei?' }).waitFor({ timeout: 20000 });
  await page.screenshot({ path: `${out}/famiglia-1-chi-sei.png` });
  await page.locator('.bf-chi-scelte button', { hasText: 'Anna' }).click();
  await page.getByRole('heading', { name: 'Ciao Anna!' }).waitFor();
  const nav = page.getByRole('navigation', { name: 'Sezioni di Bimbe' });
  assert.equal(await nav.getByRole('button', { name: 'Spese' }).count(), 0, 'una bimba non vede le spese');
  assert.equal(await page.locator('.bf-riassunto', { hasText: 'Spese condivise' }).count(), 0);
  await page.screenshot({ path: `${out}/famiglia-2-anna.png` });
  await page.reload(); await page.getByRole('heading', { name: 'Ciao Anna!' }).waitFor();
  await page.getByRole('button', { name: 'Non sei Anna?' }).click();
  await page.locator('.bf-chi-scelte button', { hasText: 'Mamma' }).click();
  await page.getByRole('heading', { name: 'Ciao Mamma!' }).waitFor();
  assert.match(await page.locator('.bf-riassunto', { hasText: 'Spese condivise' }).innerText(), /Devi a Luca/);
  await page.screenshot({ path: `${out}/famiglia-3-mamma.png` });
  await context.close();
  console.log('personal-bimbe-casa: PASS');
} finally { await browser?.close(); server.kill(); }
