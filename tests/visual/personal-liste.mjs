// SPESA-REGALI, synthetic only: Spesa = yellow note with ticks (tick → struck through and saved, new line with Enter,
// «Togli spuntati» archives, never deletes); Regali = one folder per person (Giulia, Martina, Io), tick an idea →
// «Preso», new idea, new person folder, Modifica (price); the app opened on its own shows «Apri Personal».
// Pixel 7 light/dark and desktop 1280×800.
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-personal-liste'; await mkdir(out, { recursive: true });
const t0 = Date.parse('2026-11-28T08:00:00Z');
const quando = (i) => new Date(t0 + i * 60000).toISOString();
const iniziali = () => ({
  persone: [
    { id: 'pg', nome: 'Giulia', colore: '#E0507F', io: false, ordine: 0 },
    { id: 'pm', nome: 'Martina', colore: '#8764B8', io: false, ordine: 1 },
    { id: 'pi', nome: 'Io', colore: '#0F6CBD', io: true, ordine: 2 },
  ],
  voci: [
    { id: 's1', lista: 'spesa', persona_id: null, testo: 'Mele', quantita: '1 kg', preso: false, creato_il: quando(1) },
    { id: 's2', lista: 'spesa', persona_id: null, testo: 'Insalata', preso: true, creato_il: quando(2) },
    { id: 's3', lista: 'spesa', persona_id: null, testo: 'Latte', quantita: '2 l', preso: false, creato_il: quando(3) },
    { id: 's4', lista: 'spesa', persona_id: null, testo: 'Pane', preso: false, creato_il: quando(4) },
    { id: 'r1', lista: 'regali', persona_id: 'pg', testo: 'Sciarpa di lana', prezzo: '35.00', preso: false, creato_il: quando(5), etichette: ['Natale'] },
    { id: 'r2', lista: 'regali', persona_id: 'pg', testo: 'Profumo', prezzo: '60.00', preso: true, creato_il: quando(6), etichette: ['Natale'] },
    { id: 'r3', lista: 'regali', persona_id: 'pm', testo: 'Cuffie wireless', prezzo: '80.00', preso: false, creato_il: quando(7), etichette: ['Compleanno'] },
    { id: 'r4', lista: 'regali', persona_id: 'pi', testo: 'Zaino da viaggio', prezzo: null, preso: false, creato_il: quando(8) },
  ],
});

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5189', '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5189')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  { const p = await (await browser.newContext()).newPage(); await p.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.fulfill({ json: [] })));
    await p.goto('http://127.0.0.1:5189/tests/visual/personal-liste.html'); await p.waitForTimeout(5000); await p.context().close(); }
  for (const [nome, opz] of [['phone-light', { ...devices['Pixel 7'], colorScheme: 'light' }], ['phone-dark', { ...devices['Pixel 7'], colorScheme: 'dark' }], ['desktop', { viewport: { width: 1280, height: 800 } }]]) {
    const context = await browser.newContext({ ...opz, permissions: ['clipboard-read', 'clipboard-write'] }); const page = await context.newPage(); const errors = []; const scritture = [];
    const db = iniziali(); let n = 0;
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (u.hostname === 'script.google.com') {
        const b = JSON.parse(req.postData() || '{}'); scritture.push({ metodo: 'SCRIPT', azione: b.azione, n: b.immagini?.length });
        return route.fulfill({ json: { ok: true, voci: [
          { nome: 'Kindle 16 GB', titolo: 'Amazon Kindle da 16 GB (ultimo modello) - Ora più sottile, leggero e veloce', prezzo: 124.99, quantita: 1, negozio: 'Amazon', spuntato: true, immagine: 0, riquadro: { x: 0, y: 0, w: 500, h: 500 } },
          { nome: 'Lampada logo Stranger Things', prezzo: 22.89, quantita: 1, negozio: 'Amazon', spuntato: true },
          { nome: 'Echo Show 5', prezzo: 64.99, quantita: 2, negozio: 'Amazon', spuntato: false },
          { nome: 'Sciarpa di lana', titolo: 'Sciarpa di lana merino grigia', prezzo: 35, quantita: 1, negozio: 'Amazon', spuntato: true, immagine: 0, riquadro: { x: 500, y: 500, w: 500, h: 500 } },
        ] } });
      }
      if (!u.hostname.endsWith('supabase.co')) return route.fulfill({ json: [] });
      const t = u.pathname.split('/').pop(), m = req.method();
      const body = req.postData() ? JSON.parse(req.postData()) : null;
      if (!['GET', 'HEAD'].includes(m)) scritture.push({ metodo: m, tabella: t, q: decodeURIComponent(u.search), body });
      const righe = t === 'liste_voci' ? db.voci : db.persone;
      const singolo = (req.headers().accept || '').includes('vnd.pgrst.object');
      if (m === 'DELETE') {
        const id = (u.searchParams.get('id') || '').replace('eq.', '');
        if (t !== 'liste_voci' || u.searchParams.get('lista') !== 'eq.regali') return route.fulfill({ status: 500, json: { message: 'delete non ammesso' } });
        const i = righe.findIndex((x) => x.id === id); if (i >= 0) righe.splice(i, 1);
        return route.fulfill({ json: { id } });
      }
      if (m === 'POST') { const r = { id: `n${++n}`, preso: false, creato_il: new Date().toISOString(), quantita: null, prezzo: null, ...body }; righe.push(r); return route.fulfill({ status: 201, json: singolo ? r : [r] }); }
      if (m === 'PATCH') {
        const id = u.searchParams.get('id') || '';
        const ids = id.startsWith('eq.') ? [id.slice(3)] : id.startsWith('in.') ? id.slice(4, -1).split(',').map((x) => x.replace(/"/g, '')) : [];
        const toccate = righe.filter((r) => ids.includes(r.id)); toccate.forEach((r) => Object.assign(r, body, body.prezzo !== undefined && body.prezzo !== null ? { prezzo: String(body.prezzo) } : {}));
        if (body.archiviato_il) for (const r of toccate) righe.splice(righe.indexOf(r), 1);
        return route.fulfill({ json: singolo ? toccate[0] : toccate });
      }
      return route.fulfill({ json: righe });
    });
    await page.goto('http://127.0.0.1:5189/tests/visual/personal-liste.html');
    const foglio = page.locator('.pp-li-foglio');
    await foglio.waitFor();
    assert.match(await page.locator('.pp-li-schede').textContent(), /3 da prendere/);
    // ordine: da prendere prima, nel carrello in fondo
    assert.deepEqual(await page.locator('.pp-li-righe .pp-li-testo').allTextContents(), ['Mele', 'Latte', 'Pane', 'Insalata']);
    await page.screenshot({ path: `${out}/${nome}-spesa.png`, fullPage: true });
    // spunta Latte → barrato e salvato
    await page.getByRole('button', { name: /Latte/ }).click();
    await page.waitForTimeout(150);
    assert.equal(await page.getByRole('button', { name: /Latte/ }).getAttribute('aria-pressed'), 'true');
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.tabella === 'liste_voci' && s.q.includes('eq.s3') && s.body.preso === true));
    // nuova riga con Invio
    await page.getByLabel('Aggiungi alla spesa').fill('Uova');
    await page.getByLabel('Aggiungi alla spesa').press('Enter');
    await page.getByRole('button', { name: /Uova/ }).waitFor();
    assert.ok(scritture.some((s) => s.metodo === 'POST' && s.body.lista === 'spesa' && s.body.testo === 'Uova'));
    // Togli spuntati: archivia Insalata e Latte
    await page.getByRole('button', { name: 'Togli spuntati (2)' }).click();
    await page.waitForTimeout(200);
    assert.deepEqual(await page.locator('.pp-li-righe .pp-li-testo').allTextContents(), ['Mele', 'Pane', 'Uova']);
    const togli = scritture.find((s) => s.metodo === 'PATCH' && s.body.archiviato_il && s.q.includes('in.'));
    assert.ok(togli && togli.q.includes('s2') && togli.q.includes('s3') && togli.q.includes('lista=eq.spesa'));
    // Modifica: quantità
    await page.getByRole('button', { name: 'Modifica' }).click();
    await page.getByLabel('Quantità').nth(1).fill('2');
    await page.getByLabel('Quantità').nth(1).blur();
    await page.waitForTimeout(150);
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.q.includes('eq.s4') && s.body.quantita === '2'));
    await page.getByRole('button', { name: 'Fine' }).click();

    // Regali
    await page.getByRole('tab', { name: /Regali/ }).click();
    await page.locator('.pp-li-cartelle').waitFor();
    assert.deepEqual(await page.locator('.pp-li-cartella strong').allTextContents(), ['Giulia', 'Martina', 'Io', 'Nuova persona']);
    assert.match(await page.locator('.pp-li-percorso').textContent(), /Regali›Giulia/);
    assert.match(await page.locator('.pp-li-totale').textContent(), /Totale.*95/);
    assert.match(await page.locator('.pp-li-totale').textContent(), /Ordinati 1 di 2/);
    await page.screenshot({ path: `${out}/${nome}-regali.png`, fullPage: true });
    // casella = ordinato
    await page.getByRole('button', { name: 'Sciarpa di lana: segna ordinato' }).click();
    await page.waitForTimeout(150);
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.q.includes('eq.r1') && s.body.stato === 'ordinato' && s.body.preso === true && s.body.ordinato_il));
    assert.match(await page.locator('.pp-li-totale').textContent(), /Ordinati 2 di 2/);
    await page.getByLabel('Nuova idea regalo').fill('Agenda 2027');
    await page.getByLabel('Nuova idea regalo').press('Enter');
    await page.getByRole('button', { name: 'Scheda di Agenda 2027' }).waitFor();
    assert.ok(scritture.some((s) => s.metodo === 'POST' && s.body.lista === 'regali' && s.body.persona_id === 'pg' && s.body.testo === 'Agenda 2027'));
    // scheda: prezzo, quantità, titolo, stato arrivato, link
    await page.getByRole('button', { name: 'Scheda di Agenda 2027' }).click();
    const scheda = page.getByRole('dialog', { name: 'Scheda di Agenda 2027' });
    await scheda.waitFor();
    await scheda.getByLabel('Prezzo (€)').fill('20,50'); await scheda.getByLabel('Prezzo (€)').blur();
    await scheda.getByLabel('Quantità').fill('2'); await scheda.getByLabel('Quantità').blur();
    await scheda.getByLabel('Titolo completo').fill('Agenda 2027 giornaliera A5 copertina rigida'); await scheda.getByLabel('Titolo completo').blur();
    await scheda.getByLabel('Link').fill('amazon.it/dp/esempio'); await scheda.getByLabel('Link').blur();
    await scheda.getByRole('button', { name: 'Arrivato' }).click();
    await page.waitForTimeout(200);
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.body.prezzo === 20.5));
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.body.quantita === '2'));
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.body.titolo === 'Agenda 2027 giornaliera A5 copertina rigida'));
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.body.link === 'https://amazon.it/dp/esempio'));
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.body.stato === 'arrivato' && s.body.arrivato_il));
    assert.match(await scheda.textContent(), /Totale: 41/);
    await page.screenshot({ path: `${out}/${nome}-scheda.png` });
    await scheda.getByRole('button', { name: 'Fatto' }).click();
    assert.match(await page.locator('.pp-li-totale').textContent(), /136/); // 35 + 60 + 2 × 20,50
    // elimina con Annulla, poi elimina davvero
    await page.getByRole('button', { name: 'Elimina Agenda 2027' }).click();
    assert.equal(await page.getByRole('button', { name: 'Scheda di Agenda 2027' }).count(), 0);
    await page.locator('.pp-li-annulla').getByRole('button', { name: 'Annulla' }).click();
    await page.getByRole('button', { name: 'Scheda di Agenda 2027' }).waitFor();
    await page.getByRole('button', { name: 'Elimina Agenda 2027' }).click();
    await page.waitForTimeout(6600);
    await page.waitForTimeout(1500); // nessuna cancellazione ripetuta (sfarfallio del 2026-11-29)
    assert.equal(scritture.filter((s) => s.metodo === 'DELETE').length, 1);
    assert.ok(scritture.some((s) => s.metodo === 'DELETE' && s.q.includes('lista=eq.regali')));
    assert.equal(await page.locator('.pp-li-annulla').count(), 0);
    assert.match(await page.locator('.pp-li-totale-tutti').textContent(), /Tutti i regali/);
    // Io: lista desideri
    await page.locator('.pp-li-cartella', { hasText: 'desideri' }).click();
    assert.match(await page.getByRole('button', { name: 'Scheda di Zaino da viaggio' }).textContent(), /Vorrei/);
    assert.equal(await page.getByLabel('Nuova idea regalo').getAttribute('placeholder'), 'Cosa vorrei…');
    // nuova persona
    await page.getByRole('button', { name: /Nuova persona/ }).click();
    await page.getByLabel('Nome della persona').fill('Mamma');
    await page.getByRole('button', { name: 'Crea' }).click();
    await page.waitForTimeout(150);
    assert.deepEqual(await page.locator('.pp-li-cartella strong').allTextContents(), ['Giulia', 'Martina', 'Mamma', 'Io', 'Nuova persona']);
    assert.match(await page.locator('.pp-li-percorso').textContent(), /Mamma/);
    assert.ok(scritture.some((s) => s.metodo === 'POST' && s.tabella === 'regali_persone' && s.body.nome === 'Mamma' && s.body.io === false));
    await page.screenshot({ path: `${out}/${nome}-regali-nuova.png`, fullPage: true });

    // Fase 2: Da foto → articoli letti → a chi darli → Da smistare
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 300, height: 300 } });
    await page.locator('.pp-li-foto input[multiple]').setInputFiles([{ name: 'carrello.png', mimeType: 'image/png', buffer: png }]);
    await page.locator('.pp-li-lette').waitFor();
    assert.ok(scritture.some((s) => s.metodo === 'SCRIPT' && s.azione === 'regali_da_foto' && s.n === 1));
    assert.match(await page.locator('.pp-li-lette-testa').textContent(), /Trovati 4 articoli/);
    // la Sciarpa c'è già (cartella di Giulia): si aggiorna, non si duplica
    assert.match(await page.locator('.pp-li-lette-aggiorna').textContent(), /Già presente: aggiorna «Sciarpa di lana»/);
    assert.equal(await page.getByRole('button', { name: 'Salva (2 nuove, 1 aggiornate)' }).count(), 1); // Echo non spuntato nel carrello
    await page.getByLabel('A chi dare Lampada logo Stranger Things').selectOption({ label: 'Martina' });
    await page.screenshot({ path: `${out}/${nome}-lette.png`, fullPage: true });
    await page.getByRole('button', { name: 'Salva (2 nuove, 1 aggiornate)' }).click();
    await page.locator('.pp-li-smista-chi').first().waitFor();
    assert.ok(scritture.some((s) => s.metodo === 'POST' && s.body.testo === 'Lampada logo Stranger Things' && s.body.persona_id === 'pm' && s.body.negozio === 'Amazon'));
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.q.includes('eq.r1') && /^data:image\/jpeg/.test(s.body.foto || '') && s.body.titolo === 'Sciarpa di lana merino grigia' && !('persona_id' in s.body)));
    assert.ok(!scritture.some((s) => s.metodo === 'POST' && s.body.testo === 'Sciarpa di lana'));
    assert.ok(scritture.some((s) => s.metodo === 'POST' && s.body.testo === 'Kindle 16 GB' && s.body.persona_id === null && s.body.prezzo === 124.99 && /^data:image\/jpeg;base64,/.test(s.body.foto || '') && /Ora più sottile/.test(s.body.titolo)));
    assert.match(await page.locator('.pp-li-percorso').textContent(), /Da smistare/);
    assert.deepEqual(await page.locator('.pp-li-idea:has(.pp-li-smista-chi) .pp-li-idea-titolo').allTextContents(), ['Kindle 16 GB']);
    assert.equal(await page.locator('.pp-li-idea:has(.pp-li-smista-chi) img.pp-li-mini').count(), 1);
    assert.match(await page.locator('.pp-li-totale').textContent(), /Totale da smistare.*124,99/);
    await page.screenshot({ path: `${out}/${nome}-smistare.png`, fullPage: true });
    await page.getByLabel('A chi dare Kindle 16 GB').selectOption({ label: 'Giulia' });
    await page.waitForTimeout(200);
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && s.body.persona_id === 'pg'));
    assert.equal(await page.locator('.pp-li-smista-chi').count(), 0);
    assert.deepEqual(await page.locator('.pp-li-cartella strong').allTextContents(), ['Giulia', 'Martina', 'Mamma', 'Io', 'Nuova persona']);

    // Etichette: filtro con i totali, etichetta nella scheda
    const filtro = page.getByRole('group', { name: 'Filtra per etichetta' });
    assert.match(await filtro.getByRole('button', { name: /Natale/ }).textContent(), /95/);
    await page.locator('.pp-li-cartella', { hasText: 'Giulia' }).click();
    await filtro.getByRole('button', { name: /Natale/ }).click();
    assert.equal(await page.locator('.pp-li-idea-titolo').count(), 2); // Sciarpa e Profumo, non il Kindle
    assert.match(await page.locator('.pp-li-totale').textContent(), /95/);
    assert.match(await page.locator('.pp-li-totale-tutti').textContent(), /Regali · Natale/);
    await page.screenshot({ path: `${out}/${nome}-etichette.png`, fullPage: true });
    await filtro.getByRole('button', { name: /^Tutti/ }).click();
    await page.getByRole('button', { name: 'Scheda di Kindle 16 GB' }).click();
    await page.getByRole('group', { name: 'Etichette' }).getByRole('button', { name: 'Compleanno' }).click();
    await page.waitForTimeout(150);
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && JSON.stringify(s.body.etichette) === '["Compleanno"]'));
    await page.getByLabel('Nuova etichetta').fill('festa della mamma'); await page.getByLabel('Nuova etichetta').press('Enter');
    await page.waitForTimeout(150);
    assert.ok(scritture.some((s) => s.metodo === 'PATCH' && JSON.stringify(s.body.etichette) === '["Compleanno","Festa della mamma"]'));
    await page.getByRole('dialog').getByRole('button', { name: 'Fatto' }).click();
    assert.match(await filtro.getByRole('button', { name: /Compleanno/ }).textContent(), /204,99/); // Cuffie 80 + Kindle 124,99
    // nuova idea con il filtro attivo prende l'etichetta
    await filtro.getByRole('button', { name: /Natale/ }).click();
    await page.getByLabel('Nuova idea regalo').fill('Guanti'); await page.getByLabel('Nuova idea regalo').press('Enter');
    await page.waitForTimeout(150);
    assert.ok(scritture.some((s) => s.metodo === 'POST' && s.body.testo === 'Guanti' && JSON.stringify(s.body.etichette) === '["Natale"]'));

    assert.equal(scritture.filter((s) => s.metodo === 'DELETE').length, 1, 'solo il regalo eliminato');
    const largo = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(largo <= 1, `scroll orizzontale ${largo}px`);
    assert.deepEqual(errors, []);
    await context.close();
  }
  // app a sé
  { const context = await browser.newContext({ ...devices['Pixel 7'] }); const page = await context.newPage();
    await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname === '127.0.0.1') return r.continue(); return r.fulfill({ json: [] }); });
    await page.goto('http://127.0.0.1:5189/tests/visual/personal-liste.html?sola=1');
    await page.getByText('Apri Personal').waitFor();
    assert.match(await page.locator('.pp-ac-sola-barra').textContent(), /Spesa e regali/);
    await page.locator('.pp-li-foglio').waitFor();
    await page.screenshot({ path: `${out}/sola.png` });
    await context.close(); }
  console.log('personal-liste PASS');
} finally {
  await browser?.close();
  server.kill();
}
