// BANCHE, synthetic only: cards to swipe on top and accounts by bank, IBAN copied from the list, search, account card
// (IBAN in groups, «Per bonifico», BIC saved on blur), Cassaforte created with a password (only salt + check sent),
// codes saved encrypted (never in clear on the wire), locked again (button and app hidden), wrong password refused,
// card codes (number → last 4 digits, PIN covered until «Mostra», «Copia dati per pagare online»), new card.
// Pixel 7 light/dark and desktop 1280×800.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-banche'; await mkdir(out, { recursive: true });
const fineMese = (giorni) => { const d = new Date(Date.now() + giorni * 86400000); return new Date(Date.UTC(d.getFullYear(), d.getMonth() + 1, 0)).toISOString().slice(0, 10); };
const IBAN = 'IT60X0542811101000000123456';
const VOCI = () => [
  { id: 'c1', tipo: 'conto', banca: 'Banca di prova', nome: 'Conto personale', intestatario: 'Persona Esempio', iban: IBAN, bic: null, filiale: 'Filiale 1', cassaforte: null },
  { id: 'c4', tipo: 'conto', banca: 'Banca online di prova', nome: 'Conto online', iban: 'IT41R0760101600000012345678', esterno_uid: 'uid-1', collegamento_id: 'col1', saldo: 1234.56, saldo_valuta: 'EUR', saldo_tipo: 'ITAV', saldo_al: new Date().toISOString(), cassaforte: null },
  { id: 'c2', tipo: 'conto', banca: 'Altra banca', nome: 'Conto studio', intestatario: 'Persona Esempio', iban: 'IT02L0301503200000003456789', cassaforte: null },
  { id: 'c3', tipo: 'conto', banca: 'Banca di prova', nome: 'Aziendale', societa: true, intestatario: 'Società Esempio Srl', iban: 'IT87C0306909606100000098765', cassaforte: null },
  { id: 'k1', tipo: 'carta', banca: 'Altra banca', nome: 'Carta di credito', tipo_carta: 'credito', circuito: 'Mastercard', ultime4: '0000', scadenza: fineMese(20), intestatario: 'Persona Esempio', conto_id: 'c2', blocco: '000 000 001', cassaforte: null },
  { id: 'k2', tipo: 'carta', banca: 'Banca di prova', nome: 'Bancomat', tipo_carta: 'debito', ultime4: '2207', scadenza: fineMese(900), conto_id: 'c1', cassaforte: null },
];
const PASSWORD = 'password di prova sintetica';
const MOVIMENTI = [
  { id: 'm1', voce_id: 'c4', data: new Date().toISOString().slice(0, 10), importo: -42.1, valuta: 'EUR', descrizione: 'Bolletta di prova', controparte: 'Fornitore di prova' },
  { id: 'm2', voce_id: 'c4', data: new Date().toISOString().slice(0, 10), importo: 1000, valuta: 'EUR', descrizione: 'Bonifico di prova', controparte: 'Cliente di prova' },
];
const STATO = () => ({ ok: true, enable: true, sumup: true, collegamenti: [{ id: 'col1', fornitore: 'enable_banking', banca: 'Banca online di prova', paese: 'IT', tipo_cliente: 'personal', stato: 'attivo', valido_fino: new Date(Date.now() + 9.5 * 86400000).toISOString(), ultimo_aggiornamento: new Date().toISOString() }] });
const FUNZIONE = { stato: STATO, banche: () => ({ ok: true, banche: [{ nome: 'Banca online di prova', paese: 'IT' }, { nome: 'Revolut', paese: 'IT' }] }), collega: () => ({ ok: true, url: 'https://banca.esempio/consenso' }),
  aggiorna: () => ({ ok: true, esiti: [{ banca: 'Banca online di prova', movimenti: 2 }] }), sumup: () => ({ ok: true, esiti: [{ banca: 'SumUp', movimenti: 3 }] }), scollega: () => ({ ok: true }) };

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5189', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5189')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  { const p = await (await browser.newContext()).newPage(); await p.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.fulfill({ json: [] })));
    await p.goto('http://127.0.0.1:5189/tests/visual/personal-banche.html'); await p.waitForTimeout(5000); await p.context().close(); }
  for (const [nome, opz] of [['phone-light', { ...devices['Pixel 7'], colorScheme: 'light' }], ['phone-dark', { ...devices['Pixel 7'], colorScheme: 'dark' }], ['desktop', { viewport: { width: 1280, height: 800 } }]]) {
    const context = await browser.newContext({ ...opz, permissions: ['clipboard-read', 'clipboard-write'] }); const page = await context.newPage(); const errors = []; const scritture = [];
    const voci = VOCI();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname.endsWith('supabase.co')) {
        const body = req.postData() ? JSON.parse(req.postData()) : null;
        const t = u.pathname.split('/').pop();
        if (!['GET', 'HEAD'].includes(req.method())) scritture.push({ metodo: req.method(), tabella: t, q: u.search, body, testo: req.postData() || '' });
        if (t === 'impostazioni_app') return req.method() === 'POST' ? route.fulfill({ status: 201, json: [] }) : req.method() === 'PATCH' ? route.fulfill({ json: { aggiornato_il: new Date().toISOString() } }) : route.fulfill({ json: null });
        if (t === 'promemoria_azioni') return route.fulfill({ status: 201, json: body || [] });
        if (t === 'banche-collega') return route.fulfill({ json: FUNZIONE[body?.azione]?.() || { ok: false, errore: 'azione' }, headers: { 'access-control-allow-origin': '*' } });
        if (t === 'banche_movimenti') return route.fulfill({ json: MOVIMENTI });
        if (t === 'banche') {
          if (req.method() === 'PATCH') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); const v = voci.find((x) => x.id === id); Object.assign(v, body); return route.fulfill({ json: { ...v } }); }
          if (req.method() === 'POST') { const n = { id: `n${scritture.length}`, cassaforte: null, ...body }; voci.push(n); return route.fulfill({ status: 201, json: n }); }
          return route.fulfill({ json: voci });
        }
        return route.fulfill({ json: [] });
      }
      return route.abort();
    });
    const appunti = () => page.evaluate(() => navigator.clipboard.readText());
    const scheda = page.locator('.pp-bk-scheda');
    await page.goto('http://127.0.0.1:5189/tests/visual/personal-banche.html');
    await page.getByRole('heading', { name: 'Banche', exact: true }).waitFor();
    await page.locator('.pp-bk-mazzo .pp-bk-carta').first().waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: la pagina non scorre di lato`);
    assert.equal(await page.locator('.pp-bk-mazzo .pp-bk-carta').count(), 2, `${nome}: due carte in alto`);
    assert.match(await page.locator('.pp-bk-avviso').first().innerText(), /Carta di credito[\s\S]*scade tra/, `${nome}: avviso della carta che scade`);
    assert.deepEqual((await page.locator('.pp-bk-gruppo h4').allInnerTexts()).map((t) => t.split('\n').pop()), ['Altra banca', 'Banca di prova', 'Banca online di prova', 'Società Esempio Srl'], `${nome}: conti per banca, società in fondo`);
    await page.screenshot({ path: `${out}/${nome}-elenco.png`, fullPage: true });
    await page.waitForTimeout(300);
    const df = scritture.find((w) => w.tabella === 'promemoria_azioni');
    assert.ok(df && df.metodo === 'POST' && /on_conflict=origine/.test(df.q), `${nome}: carta in scadenza scritta in Da fare senza doppioni`);
    assert.deepEqual(df.body.map((r) => r.origine), [`banche:k1:${fineMese(20)}`]);
    // Copia IBAN dall'elenco (senza spazi)
    await page.getByRole('button', { name: 'Copia IBAN Conto personale' }).click();
    assert.equal(await appunti(), IBAN, `${nome}: IBAN copiato senza spazi`);
    // ricerca
    await page.getByLabel('Cerca nelle banche').fill('2207');
    assert.equal(await page.locator('.pp-bk-mazzo .pp-bk-carta').count(), 1, `${nome}: cerca per ultime cifre`);
    assert.equal(await page.locator('.pp-bk-gruppo').count(), 0);
    await page.getByLabel('Cerca nelle banche').fill('');
    // scheda del conto
    await page.getByRole('button', { name: /^Conto personale/ }).click();
    assert.deepEqual(await scheda.locator('.pp-bk-iban span').allInnerTexts(), ['IT60', 'X054', '2811', '1010', '0000', '0123', '456']);
    assert.ok(await scheda.getByText('05428', { exact: true }).isVisible(), `${nome}: ABI letto dall'IBAN`);
    await scheda.getByRole('button', { name: 'Per bonifico' }).click();
    assert.equal(await appunti(), 'Intestatario: Persona Esempio\nIBAN: IT60 X054 2811 1010 0000 0123 456\nBanca: Banca di prova, Filiale 1');
    await scheda.getByRole('button', { name: 'Modifica' }).click();
    await scheda.getByLabel('BIC / SWIFT').fill('bcit itmm'); await scheda.getByLabel('Filiale').click(); await page.waitForTimeout(400);
    assert.equal(scritture.findLast((w) => w.tabella === 'banche' && w.metodo === 'PATCH')?.body?.bic, 'BCITITMM', `${nome}: BIC salvato uscendo dal campo`);
    await scheda.getByRole('button', { name: 'Fatto' }).click();
    // Cassaforte: nuova
    await scheda.getByLabel('Nuova password della Cassaforte').fill(PASSWORD);
    await scheda.getByLabel('Ripeti la password').fill(PASSWORD);
    assert.ok(await scheda.getByRole('button', { name: 'Crea la Cassaforte' }).isDisabled(), `${nome}: serve la spunta «ho capito»`);
    await scheda.getByLabel(/se la dimentico/).check();
    await page.screenshot({ path: `${out}/${nome}-crea-cassaforte.png`, fullPage: true });
    await scheda.getByRole('button', { name: 'Crea la Cassaforte' }).click();
    await scheda.getByRole('button', { name: 'Aggiungi i codici' }).waitFor({ timeout: 15000 });
    const creata = scritture.find((w) => w.tabella === 'impostazioni_app' && w.metodo === 'POST');
    assert.equal(creata.body.chiave, 'personal:banche-cassaforte');
    assert.deepEqual(Object.keys(creata.body.valore).sort(), ['chiave', 'impronte', 'sale', 'v']);
    assert.ok(!creata.testo.includes(PASSWORD), `${nome}: la password non parte mai`);
    await scheda.getByRole('button', { name: 'Aggiungi i codici' }).click();
    await scheda.getByLabel('Codice cliente', { exact: true }).fill('CLIENTE-PROVA-77');
    await scheda.getByLabel('PIN di accesso', { exact: true }).fill('13579');
    await scheda.getByRole('button', { name: 'Salva codici' }).click();
    await scheda.getByText('CLIENTE-PROVA-77').waitFor();
    let p = scritture.findLast((w) => w.tabella === 'banche' && w.metodo === 'PATCH');
    assert.deepEqual(Object.keys(p.body.cassaforte).sort(), ['cipher', 'iv', 'v'], `${nome}: solo il blocco cifrato`);
    assert.ok(!scritture.some((w) => /CLIENTE-PROVA-77|13579/.test(w.testo)), `${nome}: nessun codice in chiaro verso il database`);
    assert.equal(await scheda.locator('.pp-bk-codice', { hasText: 'PIN di accesso' }).locator('strong').innerText(), '•••••', `${nome}: PIN coperto`);
    await scheda.getByRole('button', { name: 'Copia PIN di accesso' }).click();
    assert.equal(await appunti(), '13579', `${nome}: PIN copiato senza mostrarlo`);
    assert.match(await scheda.locator('.pp-bk-timer').innerText(), /^[01]:\d\d$/);
    await page.screenshot({ path: `${out}/${nome}-cassaforte-conto.png`, fullPage: true });
    // si richiude: tasto Chiudi, poi password sbagliata e giusta
    await scheda.getByRole('button', { name: 'Chiudi' }).click();
    assert.equal(await scheda.getByText('CLIENTE-PROVA-77').count(), 0, `${nome}: codici spariti alla chiusura`);
    await scheda.getByLabel('Password della Cassaforte').fill('password sbagliata!!');
    await scheda.getByRole('button', { name: 'Apri', exact: true }).click();
    await scheda.getByText('Password della Cassaforte non corretta.').waitFor({ timeout: 15000 });
    await scheda.getByLabel('Password della Cassaforte').fill(PASSWORD);
    await scheda.getByRole('button', { name: 'Apri', exact: true }).click();
    await scheda.getByText('CLIENTE-PROVA-77').waitFor({ timeout: 15000 });
    // cambio password: un solo salvataggio della Cassaforte, i codici restano
    await scheda.getByRole('button', { name: 'Impostazioni' }).click();
    await scheda.getByLabel('Nuova password', { exact: true }).fill('nuova password di prova');
    await scheda.getByLabel('Ripeti la nuova password').fill('nuova password di prova');
    await page.screenshot({ path: `${out}/${nome}-impostazioni.png`, fullPage: true });
    await scheda.getByRole('button', { name: 'Cambia password' }).click();
    await page.waitForFunction(() => window.bkTest.toast.includes('Password della Cassaforte cambiata'), null, { timeout: 15000 });
    const cambio = scritture.findLast((w) => w.tabella === 'impostazioni_app' && w.metodo === 'PATCH');
    assert.ok(cambio && !/nuova password di prova/.test(cambio.testo), `${nome}: la nuova password non parte`);
    assert.notEqual(cambio.body.valore.sale, creata.body.valore.sale);
    await scheda.getByRole('button', { name: 'Chiudi' }).click();
    await scheda.getByLabel('Password della Cassaforte').fill(PASSWORD);
    await scheda.getByRole('button', { name: 'Apri', exact: true }).click();
    await scheda.getByText('Password della Cassaforte non corretta.').waitFor({ timeout: 15000 });
    await scheda.getByLabel('Password della Cassaforte').fill('nuova password di prova');
    await scheda.getByRole('button', { name: 'Apri', exact: true }).click();
    await scheda.getByText('CLIENTE-PROVA-77').waitFor({ timeout: 15000 });
    // carta: dal conto alla carta collegata, codici con numero intero
    await scheda.getByRole('button', { name: 'Banche', exact: false }).first().click();
    await page.locator('.pp-bk-mazzo').getByRole('button', { name: /Carta di credito/ }).click();
    assert.ok(await scheda.getByText(/La carta scade tra/).isVisible(), `${nome}: avviso nella scheda`);
    assert.equal(await scheda.getByRole('link', { name: 'Chiama' }).first().getAttribute('href'), 'tel:000000001');
    await scheda.getByRole('button', { name: 'Aggiungi i codici' }).click();
    await scheda.getByLabel('Numero carta', { exact: true }).fill('5412 7534 0091 4821');
    await scheda.getByLabel('CVV', { exact: true }).fill('317');
    await scheda.getByLabel('PIN', { exact: true }).fill('4092');
    await scheda.getByRole('button', { name: 'Salva codici' }).click();
    await scheda.getByRole('button', { name: 'Copia dati per pagare online' }).waitFor();
    p = scritture.findLast((w) => w.tabella === 'banche' && w.metodo === 'PATCH');
    assert.equal(p.body.ultime4, '4821', `${nome}: ultime 4 cifre aggiornate`);
    assert.ok(!/5412|4092|"317"/.test(p.testo), `${nome}: numero, CVV e PIN solo cifrati`);
    assert.equal(await scheda.locator('.pp-bk-carta-num').innerText(), '5412 7534 0091 4821');
    await scheda.getByRole('button', { name: 'Copia dati per pagare online' }).click();
    assert.match(await appunti(), /^Numero: 5412 7534 0091 4821\nScadenza: \d\d\/\d\d\nTitolare: PERSONA ESEMPIO$/);
    await scheda.getByRole('button', { name: 'Mostra PIN' }).click();
    assert.equal(await scheda.locator('.pp-bk-codice', { hasText: /^PIN/ }).locator('strong').innerText(), '4092');
    await page.screenshot({ path: `${out}/${nome}-carta-aperta.png`, fullPage: true });
    // l'app va in background: la Cassaforte si chiude e il numero torna coperto
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await scheda.getByLabel('Password della Cassaforte').waitFor();
    assert.equal(await scheda.locator('.pp-bk-carta-num').innerText(), '•••• •••• •••• 4821', `${nome}: numero coperto dopo la chiusura`);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });
    // nuova carta
    await scheda.getByRole('button', { name: /Banche/ }).first().click();
    await page.getByRole('button', { name: '+ Carta' }).click();
    await page.getByLabel('Banca', { exact: true }).fill('Banca di prova'); await page.getByLabel('Nome della carta').fill('Prepagata');
    await page.locator('.pp-bk-chips').getByRole('button', { name: 'Prepagata' }).click();
    await page.getByLabel('Scadenza (MM/AA)').fill('03/29'); await page.getByLabel('Ultime 4 cifre').fill('9130');
    await page.screenshot({ path: `${out}/${nome}-nuova-carta.png`, fullPage: true });
    await page.getByRole('button', { name: 'Salva carta' }).click();
    await scheda.waitFor();
    const nuova = scritture.find((w) => w.tabella === 'banche' && w.metodo === 'POST');
    assert.deepEqual([nuova.body.tipo, nuova.body.tipo_carta, nuova.body.scadenza, nuova.body.ultime4], ['carta', 'prepagata', '2029-03-31', '9130']);
    // passo 2: saldo e movimenti del conto collegato, Collegamenti (aggiorna, SumUp, scollega, collega)
    await scheda.getByRole('button', { name: /Banche/ }).first().click();
    assert.match(await page.locator('.pp-bk-riga', { hasText: 'Conto online' }).locator('.pp-bk-saldo-riga').innerText(), /1\.?234,56/);
    await page.getByRole('button', { name: /^Conto online/ }).click();
    assert.match(await scheda.locator('.pp-bk-saldo strong').innerText(), /1\.?234,56/);
    await scheda.getByText('Fornitore di prova').waitFor();
    assert.match(await scheda.locator('.pp-bk-mov', { hasText: 'Fornitore di prova' }).locator('.pp-bk-importo').innerText(), /-42,10/);
    assert.match(await scheda.locator('.pp-bk-mov', { hasText: 'Cliente di prova' }).locator('.pp-bk-importo').innerText(), /\+1\.?000,00/);
    await page.screenshot({ path: `${out}/${nome}-movimenti.png`, fullPage: true });
    await scheda.getByRole('button', { name: /Banche/ }).first().click();
    await page.getByRole('button', { name: /^Collegamenti/ }).click();
    await page.getByText('Collegata · rinnovo tra 9 giorni').waitFor();
    assert.ok(await page.getByRole('button', { name: 'Rinnova' }).isVisible(), `${nome}: rinnovo proposto a meno di 14 giorni`);
    await page.getByRole('button', { name: 'Aggiorna ora' }).click();
    await page.waitForFunction(() => window.bkTest.toast.includes('Saldi e movimenti aggiornati'));
    await page.getByRole('button', { name: 'Collega SumUp' }).click();
    await page.waitForFunction(() => window.bkTest.toast.includes('SumUp collegato: 3 incassi letti'));
    await page.getByRole('button', { name: 'Scollega' }).first().click();
    await page.locator('.pp-conferma').getByRole('button', { name: 'Scollega' }).click();
    await page.waitForFunction(() => window.bkTest.toast.some((t) => t.startsWith('Scollegata')));
    assert.deepEqual(scritture.filter((w) => w.tabella === 'banche-collega').map((w) => w.body.azione).filter((a) => a !== 'stato'), ['aggiorna', 'sumup', 'scollega']);
    assert.equal(scritture.find((w) => w.body?.azione === 'scollega').body.id, 'col1');
    await page.getByRole('button', { name: 'Conto personale' }).click();
    await page.getByLabel('Cerca la banca').fill('revo');
    assert.deepEqual(await page.locator('.pp-bk-scegli .pp-bk-riga-testo strong').allInnerTexts(), ['Revolut']);
    await page.screenshot({ path: `${out}/${nome}-collegamenti.png`, fullPage: true });
    assert.ok(!errors.length, `${nome}: errori ${errors.join(' | ')}`);
    const banca = page.waitForRequest((r) => r.url().startsWith('https://banca.esempio/'));
    await page.locator('.pp-bk-scegli').getByRole('button', { name: /Revolut/ }).click();
    await banca;
    const collega = scritture.find((w) => w.body?.azione === 'collega').body;
    assert.deepEqual(collega, { azione: 'collega', banca: 'Revolut', paese: 'IT', tipo: 'personal', ritorno: 'http://127.0.0.1:5189/poliedron/banche/' }, `${nome}: si apre la banca con ritorno su Banche`);
    await context.close();
    console.log(`${nome}: ok`);
  }
} finally { await browser?.close(); server.kill(); }
