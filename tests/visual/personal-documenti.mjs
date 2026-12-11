// DOCUMENTI-NUOVO + IDENTITA-NUOVA: synthetic data only. Pixel 7 light/dark: Documenti Home (header with count
// without clinical, + adds a document, 4 tabs, Chiedi search with the Home blocks: Da fare, Identità strip with
// status, Accesso rapido, Ultimi arrivati without clinical, links), Sfoglia = classic view; Identità page:
// person tabs, summary line, status badges, select 2 → send bar (WhatsApp/Mail/Scarica), add for a person.
// IDENTITA-TESSERE: each card shows the whole (synthetic) document image; copies of the same document are one
// card with «2 copie»; an old expired copy asks nothing; «Modifica» → − archives to Documenti vecchi (PATCH tag,
// Annulla puts it back); a tap opens the «scheda»: whole document, validity, copyable data, PIN/PUK unlocked
// with the codes password (encrypted row made here, synthetic codes), other copies, «Togli da Identità».
// Plus: Classico keeps the old Documenti.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { cifraCodici } from '../../personal/src/lib/codiciDocumento.js';
const out = 'tests/visual/results-personal-documenti'; await mkdir(out, { recursive: true });
const PORTA = 5199;
// Same «today» as the app (Europe/Rome), so the test does not depend on the time of day.
const oggi = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
const tra = (g) => new Date(Date.parse(`${oggi}T12:00:00Z`) + g * 86400000).toISOString().slice(0, 10);
const id = (i, titolo, persona, categoria, scadenza, altro = {}) => ({ id: i, titolo, persona, categoria, fascicolo: 'identita', tag: ['portafoglio'], drive_file_id: `f${i}`, drive_url: 'https://example.invalid/f', mime_type: 'image/png', nome_file_originale: `${i}.png`, dati_estratti: scadenza ? { scadenza_documento: scadenza } : {}, creato_il: '2026-01-01T10:00:00Z', ...altro });
const IDENT = [
  id('i1', "Carta d'identità Anna", 'Anna Prova', 'carta_identita', tra(1800), { creato_il: '2026-03-01T10:00:00Z', dati_estratti: { scadenza_documento: tra(1800), 'numero documento': 'XX0000000', codice_fiscale: 'PRVNNA90A41L219X', data_di_nascita: '1990-01-01', luogo_di_nascita: 'Comune di prova', pin: 'mai-qui' } }),
  id('i1b', "Carta d'identità Anna (vecchia)", 'Anna Prova', 'carta_identita', tra(-400), { creato_il: '2020-03-01T10:00:00Z' }),
  id('i2', 'Patente B Anna', 'Anna Prova', 'patente', tra(40)),
  id('i3', 'Passaporto Anna', 'Anna Prova', 'passaporto', tra(-280)),
  id('i4', 'Codice fiscale Bruno', 'Bruno Prova', 'codice_fiscale', tra(1000)),
];
const PASSWORD = 'password-di-prova-12';
const CODICI = { chiave: 'personal:codici-documento:i1', valore: await cifraCodici('i1', { pin: '11223344', puk: '55667788' }, PASSWORD), aggiornato_il: '2026-01-01T10:00:00Z' };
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
let browser; const scritture = []; const IMMAGINI = {};
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORTA}`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  // Documenti finti (nessun dato vero): una tessera disegnata qui per ogni documento.
  {
    const ctx0 = await browser.newContext({ viewport: { width: 428, height: 270 } }); const p0 = await ctx0.newPage();
    const colori = { i1: ['#d8e6f5', '#3b6ea8'], i1b: ['#e3e3e3', '#777'], i2: ['#f6dfe6', '#b0457f'], i3: ['#d9d3ef', '#5a3fa8'], i4: ['#dcefe2', '#2f7d4f'] };
    for (const d of IDENT) {
      const [fondo, inchiostro] = colori[d.id];
      await p0.setContent(`<body style="margin:0"><div style="width:428px;height:270px;box-sizing:border-box;border-radius:18px;background:linear-gradient(135deg,${fondo},#fff);font:600 13px system-ui;color:${inchiostro};padding:18px;position:relative">
        <div style="font-size:11px;letter-spacing:.12em">FAC-SIMILE · DATI DI PROVA</div><div style="font-size:19px;margin-top:6px">${d.titolo.toUpperCase()}</div>
        <div style="position:absolute;left:18px;top:86px;width:104px;height:130px;border-radius:10px;background:${inchiostro}22;display:grid;place-items:center;font-size:44px">☺</div>
        ${['COGNOME  PROVA', 'NOME  ' + d.persona.split(' ')[0].toUpperCase(), 'NATO IL  01.01.1990', 'SCADENZA  ' + (d.dati_estratti.scadenza_documento || '—')].map((t, k) => `<div style="position:absolute;left:140px;top:${92 + k * 30}px">${t}</div>`).join('')}
        <div style="position:absolute;right:18px;bottom:14px;font:500 11px monospace">${d.id.toUpperCase()}&lt;&lt;PROVA&lt;&lt;&lt;</div></div></body>`);
      IMMAGINI[d.drive_file_id] = (await p0.screenshot({ clip: { x: 0, y: 0, width: 428, height: 270 }, omitBackground: true })).toString('base64');
    }
    await ctx0.close();
  }
  const nuova = async (opz, classico = false) => {
    const context = await browser.newContext(opz); const page = await context.newPage(); const errors = [];
    if (classico) await page.addInitScript(() => localStorage.setItem('poliedra_personal_cornice', 'classico'));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname === '127.0.0.1') return route.continue();
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      if (u.hostname === 'script.google.com') {
        const b = JSON.parse(req.postData() || '{}');
        const json = b.azione === 'miniature'
          ? { ok: true, miniature: Object.fromEntries(b.ids.filter((x) => IMMAGINI[x]).map((x) => [x, `data:image/png;base64,${IMMAGINI[x]}`])) }
          : { ok: true, nome: `${b.drive_file_id}.png`, mime: 'image/png', dati: IMMAGINI[b.drive_file_id] };
        return route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
      }
      if (u.hostname.endsWith('supabase.co')) {
        const m = req.method();
        if (!['GET', 'HEAD'].includes(m) && !u.pathname.startsWith('/auth/') && !u.pathname.includes('/rpc/')) scritture.push(`${m} ${u.pathname}${decodeURIComponent(u.search)} ${req.postData() || ''}`);
        let json = [];
        const unico = /pgrst\.object/.test(req.headers().accept || '');
        if (u.pathname.endsWith('/documenti') && m === 'GET' && (u.searchParams.get('id') || '').startsWith('eq.')) {
          const d = IDENT.find((x) => `eq.${x.id}` === u.searchParams.get('id'));
          return route.fulfill({ json: unico ? { ...d, scadenze: [], pratica: null } : [d], headers: { 'access-control-allow-origin': '*' } });
        }
        if (u.pathname.endsWith('/impostazioni_app')) json = u.searchParams.get('chiave') === `eq.${CODICI.chiave}` ? [CODICI] : [];
        else if (u.pathname.endsWith('/documenti')) json = (u.searchParams.get('or') || '').includes('identita') ? IDENT : RECENTI;
        else if (u.pathname.endsWith('/scadenze')) json = SCAD;
        else if (u.pathname.endsWith('/v_cartelle_mie')) json = CARTELLE;
        return route.fulfill({ json, headers: { 'content-range': '0-0/0', 'access-control-allow-origin': '*' } });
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
    await id.getByRole('button', { name: 'Tutti', exact: true }).click();
    assert.deepEqual(await page.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'identita' });
    await id.locator('.ppd-tessera-id').first().click();
    assert.deepEqual(await page.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'scheda-documento', id: 'i3' });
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

    // Pagina Identità: tessere con il documento vero (qui finto), ordinate per persona e tipo.
    const p2 = await nuova({ ...devices['Pixel 7'], colorScheme: schema });
    const pg = p2.page;
    await pg.goto(`http://127.0.0.1:${PORTA}/tests/visual/personal-documenti.html?pagina=identita`);
    await pg.locator('.ppi-tessera').first().waitFor();
    assert.deepEqual(await pg.getByRole('tab').allInnerTexts(), ['Tutti', 'Anna', 'Bruno']);
    assert.equal(await pg.locator('.ppi-testa .ppd-sotto').innerText(), '4 documenti delle persone di casa', 'le copie non contano due volte');
    const rinnovare = pg.getByRole('status', { name: 'Passaporto di Anna scaduto · Patente di Anna scade tra 40 giorni' });
    assert.deepEqual(await rinnovare.locator('.ppi-stato').allInnerTexts(), ['Scaduto', 'Scade tra 40 g'], 'la carta vecchia già rinnovata non chiede nulla');
    assert.equal(await pg.locator('.ppi-tessera').count(), 4);
    assert.deepEqual(await pg.locator('.ppi-tessera .ppi-nome').allInnerTexts(), ["Carta d'identità", 'Patente', 'Passaporto', 'Codice fiscale']);
    assert.deepEqual(await pg.locator('.ppi-tessera .ppi-stato').allInnerTexts(), ['Valido', 'Scade tra 40 g', 'Scaduto', 'Valido']);
    assert.deepEqual(await pg.locator('.ppi-copie').allInnerTexts(), ['2 copie']);
    // Il documento intero: immagine vera, mai tagliata, nelle proporzioni di una carta (ID-1).
    await pg.locator('.ppi-tessera img').nth(3).waitFor();
    assert.equal(await pg.locator('.ppi-tessera img').count(), 4);
    assert.equal(await pg.locator('.ppi-tessera img').first().evaluate((i) => getComputedStyle(i).objectFit), 'contain');
    const foto = await pg.locator('.ppi-tessera.t-passaporto .ppi-foto').boundingBox();
    assert.ok(Math.abs(foto.width / foto.height - 1.586) < 0.08, `proporzioni ${foto.width}×${foto.height}`);
    await tastiGrandi(pg, '.ppd-identita button', `${schema} identità`);
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${schema}: Identità senza scorrimento di lato`);
    await pg.screenshot({ path: `${out}/${schema}-identita.png`, fullPage: true });
    // Un tocco apre la scheda del documento.
    await pg.getByRole('button', { name: 'Passaporto di Anna, scaduto' }).click();
    assert.deepEqual(await pg.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'scheda-documento', id: 'i3' });
    await rinnovare.getByRole('button', { name: /Patente di Anna/ }).click();
    assert.deepEqual(await pg.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'scheda-documento', id: 'i2' });
    // Invia: le tessere diventano caselle.
    await pg.getByRole('button', { name: 'Invia', exact: true }).click();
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
    // Modifica: «−» toglie da Identità (Documenti vecchi), Annulla la rimette.
    await pg.getByRole('button', { name: 'Modifica', exact: true }).click();
    await pg.getByText('Non si cancella: lo ritrovi in Documenti vecchi.').waitFor();
    assert.equal(await pg.locator('.ppi-togli').count(), 4);
    await tastiGrandi(pg, '.ppd-identita button:not([disabled])', `${schema} identità modifica`);
    await pg.screenshot({ path: `${out}/${schema}-identita-modifica.png`, fullPage: true });
    await pg.getByRole('button', { name: 'Togli Patente di Anna da Identità' }).click();
    await pg.waitForFunction(() => window.docTest.messaggi.at(-1) === 'Patente di Anna tolto da Identità');
    assert.equal(await pg.locator('.ppi-tessera').count(), 3);
    assert.equal(await pg.evaluate(async () => window.docTest.azione.etichetta), 'Annulla');
    assert.equal(await pg.evaluate(async () => window.docTest.azione.fai()), 'Rimesso in Identità');
    assert.equal(await pg.locator('.ppi-tessera').count(), 4);
    await pg.getByRole('button', { name: 'Fine' }).click();
    assert.equal(await pg.locator('.ppi-togli').count(), 0);
    await pg.getByRole('tab', { name: 'Bruno' }).click();
    assert.equal(await pg.locator('.ppi-tessera').count(), 1);
    assert.equal(await pg.getByRole('status').count(), 0, 'Bruno: niente da rinnovare');
    await pg.getByRole('button', { name: 'Aggiungi documento di Bruno' }).click();
    assert.deepEqual(await pg.evaluate(() => window.docTest.aperti.at(-1)), { tipo: 'aggiungi-documento', opzioni: { persona: 'Bruno Prova', fascicolo: 'identita', portafoglio: true } });
    if (schema === 'light') await pg.screenshot({ path: `${out}/light-identita-bruno.png` });
    assert.deepEqual(p2.errors, [], `${schema}: errori Identità`);
    await p2.context.close();

    // Scheda del documento: intero, validità, dati da copiare, PIN e PUK, copie, togli.
    const p3 = await nuova({ ...devices['Pixel 7'], colorScheme: schema, permissions: ['clipboard-read', 'clipboard-write'] });
    const sc = p3.page;
    await sc.goto(`http://127.0.0.1:${PORTA}/tests/visual/personal-documenti.html?pagina=scheda&id=i1`);
    await sc.locator('.ppt-documento img').waitFor();
    assert.match(await sc.locator('.ppt-documento figcaption').innerText(), /Carta d'identità[\s\S]*Anna[\s\S]*Valido/);
    const dati = sc.locator('section', { has: sc.getByRole('heading', { name: 'Dati' }) });
    assert.deepEqual(await dati.locator('.ppt-etichetta').allInnerTexts(), ['Intestatario', 'Numero documento', 'Codice fiscale', 'Data di nascita', 'Luogo di nascita', 'Scadenza']);
    assert.equal(await dati.getByText('mai-qui').count(), 0, 'il PIN letto dal documento non finisce fra i dati');
    await dati.getByRole('button', { name: 'Copia Numero documento' }).click();
    await sc.waitForFunction(() => window.docTest.messaggi.at(-1) === 'Copiato: Numero documento');
    assert.equal(await sc.evaluate(() => navigator.clipboard.readText()), 'XX0000000');
    await dati.getByRole('button', { name: 'Copia tutto' }).click();
    assert.match(await sc.evaluate(() => navigator.clipboard.readText()), /^Intestatario: Anna Prova\nNumero documento: XX0000000\n[\s\S]*Data di nascita: 01\/01\/1990/);
    const copie = sc.locator('section', { has: sc.getByRole('heading', { name: 'Altre copie (1)' }) });
    await copie.getByText('Scaduto', { exact: true }).waitFor();
    await tastiGrandi(sc, '.ppt button', `${schema} scheda`);
    assert.ok(await sc.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${schema}: scheda senza scorrimento di lato`);
    await sc.screenshot({ path: `${out}/${schema}-scheda.png`, fullPage: true });
    // PIN e PUK: bloccati finché non si scrive la password dei codici; nascosti finché non si chiede.
    const codici = sc.locator('section', { has: sc.getByRole('heading', { name: 'PIN e PUK' }) });
    const sblocca = codici.getByRole('button', { name: 'Sblocca' });
    assert.ok(await sblocca.isDisabled(), 'serve la password');
    await codici.getByLabel('Password dei codici').fill('password-sbagliata');
    await sblocca.click();
    await codici.getByText(/Password non corretta/).waitFor({ timeout: 15000 });
    await codici.getByLabel('Password dei codici').fill(PASSWORD);
    await sblocca.click();
    await codici.getByRole('button', { name: 'Copia PIN' }).waitFor({ timeout: 15000 });
    assert.deepEqual(await codici.locator('.ppt-valore').allInnerTexts(), ['••••••••', '••••••••']);
    await codici.getByRole('button', { name: 'Copia PUK' }).click();
    assert.equal(await sc.evaluate(() => navigator.clipboard.readText()), '55667788');
    await codici.getByRole('button', { name: /Mostra/ }).click();
    assert.deepEqual(await codici.locator('.ppt-valore').allInnerTexts(), ['11223344', '55667788']);
    await codici.screenshot({ path: `${out}/${schema}-scheda-codici.png` });
    await codici.getByRole('button', { name: 'Blocca' }).click();
    assert.equal(await codici.getByText('11223344').count(), 0, 'Blocca nasconde e dimentica i codici');
    // Un'altra copia si apre al posto di questa; «Togli da Identità» la manda fra i Documenti vecchi.
    await copie.getByRole('button', { name: /Carta d'identità Anna \(vecchia\)/ }).first().click();
    assert.deepEqual(await sc.evaluate(() => window.docTest.sostituite.at(-1)), { tipo: 'scheda-documento', id: 'i1b' });
    await sc.getByRole('button', { name: 'Togli da Identità' }).click();
    await sc.waitForFunction(() => window.docTest.chiusa === 1);
    assert.equal(await sc.evaluate(() => window.docTest.azione.etichetta), 'Annulla');
    assert.deepEqual(p3.errors, [], `${schema}: errori scheda`);
    await p3.context.close();
  }
  { // Classico: Documenti di prima.
    const { context, page, errors } = await nuova({ ...devices['Pixel 7'] }, true);
    await page.goto(`http://127.0.0.1:${PORTA}/tests/visual/personal-documenti.html`);
    await page.getByText('Cosa ti serve?').waitFor();
    assert.equal(await page.locator('.ppd').count(), 0);
    assert.deepEqual(errors, []); await context.close();
  }
  // Uniche scritture: togliere e rimettere (tag), mai una cancellazione.
  assert.ok(scritture.length > 0 && scritture.every((w) => /^PATCH \/rest\/v1\/documenti\?id=eq\.i\d+b? \{"tag":\[/.test(w)), `scritture: ${scritture.join(' | ')}`);
  assert.ok(scritture.some((w) => w.includes('documento-personale-storico')) && scritture.some((w) => w.includes('"portafoglio"')));
  console.log('personal-documenti PASS (Pixel 7 chiaro e scuro, Identità, scheda documento, classico)');
} finally {
  await browser?.close();
  server.kill();
}
