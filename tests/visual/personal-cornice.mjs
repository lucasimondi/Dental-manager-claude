// CORNICE-PERSONAL + OGGI-PERSONAL: synthetic data only. Pixel 7 light/dark: Pastello Home with the Agenda entry, bar
// Oggi · Documenti · gem · Vita · Studio (≥44 px, active state, badge), gem sheet (ask → chat, quick add, close),
// Vita with the next scadenza, no side scroll. «Classico» (localStorage) brings back the old look: no bar, no
// pp-pastello class. Desktop 1280×800: no phone bar.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-cornice'; await mkdir(out, { recursive: true });
const tra = (g) => new Date(Date.now() + g * 86400000).toISOString().slice(0, 10);
const oggiIso = tra(0);
const hhmm = (min) => { const d = new Date(Date.now() + min * 60000); return d.getDate() === new Date().getDate() ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '23:58'; };
// OGGI-PERSONAL: impegni personali e voci Da fare sintetici; sessione dello studio finta (solo nel browser di prova).
const IMPEGNI = [
  { id: 1, titolo: 'Riunione di prova', data_inizio: oggiIso, data_fine: oggiIso, tutto_il_giorno: false, ora_inizio: hhmm(40), ora_fine: hhmm(100), etichetta: 'personale' },
  { id: 2, titolo: 'Gommista di prova', data_inizio: tra(1), data_fine: tra(1), tutto_il_giorno: false, ora_inizio: '09:00', ora_fine: '10:00' },
  { id: 3, titolo: 'Cena di prova', data_inizio: tra(1), data_fine: tra(1), tutto_il_giorno: false, ora_inizio: '20:00', ora_fine: '22:00' },
];
const DAFARE = [
  { id: 'p1', titolo: 'Pagare bollo di prova', priorita: 'media', scadenza: tra(1), importo: 212, stato: 'aperto' },
  { id: 'p2', titolo: 'Rispondere al condominio di prova', priorita: 'media', ente: 'Condominio di prova', stato: 'aperto' },
  { id: 'p3', titolo: 'Rinnovo di prova', priorita: 'bassa', scadenza: tra(20), stato: 'aperto' },
  { id: 'p4', titolo: 'Quarta voce di prova', priorita: 'bassa', stato: 'aperto' },
];
const SESSIONE = { access_token: 'prova.prova.prova', refresh_token: 'prova', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'utente-prova', app_metadata: { studio_id: 'studio-prova' } } };
const COSE = [{ id: 'c1', ambito: 'auto', nome: 'Auto di prova', campi: [{ etichetta: 'Bollo', tipo: 'data', valore: tra(1), avviso: 30 }] },
  { id: 'c2', ambito: 'casa', nome: 'Casa di prova', campi: [{ etichetta: 'IMU saldo', tipo: 'data', valore: tra(20), avviso: 30 }] }];
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5197', '--strictPort'], { stdio: 'ignore' });
let browser; const scritture = [];
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5197')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const nuova = async (opz) => {
    const { senzaStudio, ...opzContesto } = opz;
    const context = await browser.newContext(opzContesto); const page = await context.newPage(); const errors = [];
    if (!senzaStudio) await page.addInitScript((s) => localStorage.setItem('poliedron-personal-studio-auth', JSON.stringify(s)), SESSIONE);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname.endsWith('supabase.co')) {
        if (!['GET', 'HEAD'].includes(route.request().method()) && !u.pathname.startsWith('/auth/')) scritture.push(`${route.request().method()} ${u.pathname}`);
        const json = u.pathname.endsWith('/mie_cose') ? COSE : u.pathname.endsWith('/impegni_personali') ? (opz.senzaStudio ? [] : IMPEGNI) : u.pathname.endsWith('/promemoria_azioni') ? DAFARE : [];
        return route.fulfill({ json, headers: { 'content-range': '0-0/0' } });
      }
      return route.abort();
    });
    return { context, page, errors };
  };
  for (const [nome, schema] of [['light', 'light'], ['dark', 'dark']]) {
    const { context, page, errors } = await nuova({ ...devices['Pixel 7'], colorScheme: schema });
    await page.goto('http://127.0.0.1:5197/tests/visual/personal-cornice.html');
    await page.getByRole('navigation', { name: 'Navigazione principale' }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains('pp-pastello')), 'classe pastello');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pp-blu').trim()), schema === 'light' ? '#5a43c0' : '#b6a6ff');
    const nav = page.getByRole('navigation', { name: 'Navigazione principale' });
    for (const n of ['Oggi, 2 urgenti', 'Documenti', 'Poliedron: chiedi o aggiungi', 'Vita', 'Studio']) {
      const b = nav.getByRole('button', { name: n });
      const box = await b.boundingBox();
      assert.ok(box && box.height >= 44 && box.width >= 44, `${nome}: ${n} ≥44px`);
    }
    assert.equal(await nav.getByRole('button', { name: 'Oggi, 2 urgenti' }).getAttribute('aria-current'), 'page');
    // OGGI-PERSONAL: Adesso (prossimo impegno + 3 giorni), Da fare (prime 3 + Tutto), Le tue app (4).
    const adesso = page.locator('section', { has: page.getByRole('heading', { name: 'Adesso' }) });
    await adesso.getByText('Riunione di prova').waitFor();
    assert.match(await adesso.locator('.ppo-prossimo').innerText(), /tra (39|40|41) min/);
    assert.equal(await adesso.locator('.ppo-giorno').count(), 3);
    assert.match(await adesso.locator('.ppo-giorno').first().innerText(), /2 impegni/);
    await adesso.getByRole('button', { name: 'Agenda', exact: true }).click();
    assert.deepEqual(await page.evaluate(() => window.corniceTest.vai.at(-1)), ['agenda', null]);
    const daFare = page.locator('section', { has: page.getByRole('heading', { name: 'Da fare' }) });
    await daFare.getByText('Pagare bollo di prova').waitFor();
    assert.equal(await daFare.locator('.ppo-riga').count(), 3, `${nome}: prime 3 voci`);
    assert.match(await daFare.locator('.ppo-riga').first().innerText(), /Scade domani · 212,00/);
    await daFare.getByRole('button', { name: 'Tutto (4)' }).click();
    assert.deepEqual(await page.evaluate(() => window.corniceTest.vai.at(-1)), ['dafare', null]);
    const app = page.locator('section', { has: page.getByRole('heading', { name: 'Le tue app' }) });
    assert.deepEqual(await app.locator('.ppo-app button').allInnerTexts(), ['Conti', 'Scan', 'Identità', 'Rubrica']);
    assert.equal(await page.locator('.ppt-ora').count(), 0, `${nome}: niente orologio`);
    for (const b of await page.locator('.ppo button:visible').all()) { const box = await b.boundingBox(); assert.ok(box.height >= 44 && box.width >= 44, `${nome}: tasto ${await b.innerText()} ≥44px`); }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: niente scorrimento di lato`);
    await page.screenshot({ path: `${out}/${nome}-oggi.png` });
    // Cambia le app: Auto al posto di Scan, resta dopo un ricaricamento.
    await app.getByRole('button', { name: 'Cambia' }).click();
    await app.getByRole('button', { name: 'Scan', pressed: true }).click();
    await app.getByRole('button', { name: 'Auto', pressed: false }).click();
    assert.ok(await app.getByRole('button', { name: 'Casa' }).isDisabled(), `${nome}: massimo 4`);
    if (nome === 'light') await page.screenshot({ path: `${out}/${nome}-oggi-cambia.png`, fullPage: true });
    await app.getByRole('button', { name: 'Fatto' }).click();
    assert.deepEqual(await app.locator('.ppo-app button').allInnerTexts(), ['Conti', 'Identità', 'Rubrica', 'Auto']);
    await page.reload();
    await page.locator('.ppo-app').waitFor();
    assert.deepEqual(await page.locator('.ppo-app button').allInnerTexts(), ['Conti', 'Identità', 'Rubrica', 'Auto']);
    await page.locator('.ppo-app button', { hasText: 'Auto' }).click();
    assert.equal(await page.evaluate(() => window.corniceTest.aperti.at(-1)), 'auto');

    await nav.getByRole('button', { name: 'Poliedron: chiedi o aggiungi' }).click();
    const foglio = page.getByRole('dialog', { name: 'Poliedron' });
    await foglio.waitFor();
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
    await page.screenshot({ path: `${out}/${nome}-gemma.png` });
    await foglio.getByRole('button', { name: 'Documento' }).click();
    assert.deepEqual(await page.evaluate(() => window.corniceTest.aggiungi), ['documentoNuovo']);
    assert.equal(await foglio.count(), 0, 'il foglio si chiude');
    await nav.getByRole('button', { name: 'Poliedron: chiedi o aggiungi' }).click();
    await page.getByLabel('Chiedi a Poliedron').fill('ricordami il bollo');
    await page.getByRole('button', { name: 'Invia a Poliedron' }).click();
    assert.equal(await page.evaluate(() => window.corniceTest.chat.invia), 'ricordami il bollo');
    assert.equal(await page.evaluate(() => window.corniceTest.vai.at(-1)[0]), 'poliedron');
    await nav.getByRole('button', { name: 'Poliedron: chiedi o aggiungi' }).click();
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog', { name: 'Poliedron' }).count(), 0, 'Esc chiude');

    await nav.getByRole('button', { name: 'Vita' }).click();
    await page.getByRole('heading', { name: 'Vita' }).waitFor();
    assert.equal(await nav.getByRole('button', { name: 'Vita' }).getAttribute('aria-current'), 'page');
    await page.locator('.ppv-tessera', { hasText: 'Auto' }).getByText(/Bollo · domani/).waitFor();
    await page.locator('.ppv-tessera', { hasText: 'Casa' }).getByText(/IMU saldo/).waitFor();
    for (const n of ['Casa', 'Auto', 'Salute', 'Bimbe', 'Soldi', 'Spesa e regali']) assert.ok(await page.locator('.ppv-tessera', { hasText: n }).isVisible(), `${nome}: ${n}`);
    for (const n of ['Rubrica', 'Banche', 'Identità', 'Note', 'Password', 'Pratiche e Legal', 'I miei dati', 'Tutte le app']) assert.equal(await page.locator('.ppv-riga', { hasText: n }).count(), 1, `${nome}: ${n}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: Vita senza scorrimento di lato`);
    await page.screenshot({ path: `${out}/${nome}-vita.png`, fullPage: true });
    await page.locator('.ppv-tessera', { hasText: 'Bimbe' }).click();
    assert.equal(await page.evaluate(() => window.corniceTest.aperti.at(-1)), 'bimbe');
    await page.locator('.ppv-riga', { hasText: 'Identità' }).click();
    assert.equal(await page.evaluate(() => window.corniceTest.aperti.at(-1)), 'identita'); // IDENTITA-NUOVA: pagina nuova
    assert.deepEqual(errors, [], `${nome}: errori`);
    await context.close();
  }
  { // Classico: niente barra nuova e niente Pastello.
    const { context, page, errors } = await nuova({ ...devices['Pixel 7'] });
    await page.addInitScript(() => localStorage.setItem('poliedra_personal_cornice', 'classico'));
    await page.goto('http://127.0.0.1:5197/tests/visual/personal-cornice.html');
    await page.getByRole('searchbox', { name: 'Cerca in Personal' }).waitFor();
    assert.equal(await page.getByRole('navigation', { name: 'Navigazione principale' }).count(), 0, 'classico: nessuna barra nuova');
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('pp-pastello')), false);
    assert.equal(await page.locator('.ppo').count(), 0, 'classico: Home di prima');
    assert.equal(await page.locator('.ppt-ora').count(), 1, 'classico: orologio');
    await page.screenshot({ path: `${out}/classico.png` });
    assert.deepEqual(errors, []); await context.close();
  }
  { // Computer: niente barra del telefono.
    const { context, page, errors } = await nuova({ viewport: { width: 1280, height: 800 } });
    await page.goto('http://127.0.0.1:5197/tests/visual/personal-cornice.html?vista=vita');
    await page.getByRole('heading', { name: 'Vita' }).waitFor();
    assert.equal(await page.getByRole('navigation', { name: 'Navigazione principale' }).count(), 0, 'computer: nessuna barra del telefono');
    await page.screenshot({ path: `${out}/computer-vita.png` });
    assert.deepEqual(errors, []); await context.close();
  }
  { // Studio non collegato: Adesso invita ad aprire l'Agenda.
    const { context, page, errors } = await nuova({ ...devices['Pixel 7'], senzaStudio: true });
    await page.goto('http://127.0.0.1:5197/tests/visual/personal-cornice.html');
    await page.getByRole('button', { name: /Apri l’Agenda/ }).waitFor();
    await page.screenshot({ path: `${out}/senza-studio.png` });
    assert.deepEqual(errors, []); await context.close();
  }
  assert.deepEqual(scritture, [], 'solo letture');
  console.log('personal-cornice PASS (Pixel 7 chiaro e scuro, classico, computer)');
} finally {
  await browser?.close();
  server.kill();
}
