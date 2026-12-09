// DESKTOP-GRAFICA (PO 2026-12-08): the real Studio app on a computer, with a mocked Supabase
// (synthetic data only, every write blocked). Checks that nothing fixed covers the page and
// that the Studio page uses the wide two-column layout.
// Run: CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium node tests/visual/desktop-shell.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-desktop-shell'; await mkdir(out, { recursive: true });
const PORT = 5186; const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 86400;
const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'prova@example.test', app_metadata: { studio_id: 'studio-prova' }, user_metadata: { nome: 'Prova' } };
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ ...user, sub: user.id, exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };
const giorno = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const DATI = {
  user_home_layouts: [],
  patients: ['Prova Uno', 'Esempio Due', 'Test Tre', 'Demo Quattro'].map((n, i) => ({ id: i + 1, nome: n.split(' ')[0], cognome: n.split(' ')[1] })),
  appointments: [['09:00', 1, 'confermato'], ['11:00', 4, 'confermato'], ['23:30', 2, 'confermato'], ['23:50', 3, 'da confermare']].map(([ora, p, stato], i) => ({ id: `a${i}`, data: giorno(0), ora, paziente_id: p, tipo: 'Visita', stato, durata: 30 })),
  richiami: [{ id: 'r1', paziente_id: 1, stato: 'da_fare', data_scadenza: giorno(-2) }],
  todos: [{ id: 1, testo: 'Confermare appuntamento', fatto: false, data: giorno(0), paziente_id: 3, categoria: 'GENERICO' }],
  // Post-it (note private, sintetiche): una lista, una con data e paziente, una fissata.
  note_personali: [
    { id: 'n1', testo: 'Ordinare\n- [x] Guanti M\n- Composito A2', area: 'studio', fissata: true, paziente_id: null, scadenza: null, created_at: giorno(0) + 'T08:00:00Z', updated_at: giorno(0) + 'T08:00:00Z' },
    { id: 'n2', testo: 'Richiamare il laboratorio', area: 'famiglia', fissata: false, paziente_id: 2, scadenza: giorno(0), created_at: giorno(-1) + 'T08:00:00Z', updated_at: giorno(-1) + 'T08:00:00Z' },
    { id: 'n3', testo: 'Idea: auguri di Natale ai pazienti', area: 'idee', fissata: false, paziente_id: null, scadenza: null, created_at: giorno(-2) + 'T08:00:00Z', updated_at: giorno(-2) + 'T08:00:00Z' },
  ],
  // Home of an owner: premium plan, admin membership, a synthetic canonical snapshot (numbers are made up).
  studios: [{ attivo: true, piano: 'premium', feature_overrides: null }],
  studio_users: [{ ruolo: 'admin', stato: 'attivo' }],
  get_my_studio_capabilities_v1: ['home.owner', 'finance.management.read', 'clinical.general'],
  get_financial_snapshot_v1: [{ prodotto: 1000, incassato: 900, costi_fissi_operativi: 300, costi_variabili: 100, margine_contribuzione: 800, ebitda_operativo_gestionale: 400, break_even: 500, costo_orario_struttura: 40, ore_produttive_disponibili: 100 }],
};
// WCAG relative-luminance contrast of two computed rgb() colours.
const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrasto = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const sovrappone = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
let browser;
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const [w, h] of [[1440, 900], [1024, 700]]) for (const tema of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, locale: 'it-IT' });
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await context.addInitScript(([s, t]) => { localStorage.setItem('sb-idklxdqebfceplrualgh-auth-token', JSON.stringify(s)); localStorage.setItem('dm_color_mode', t); }, [session, tema]);
    await page.routeWebSocket(/supabase\.co/, () => {}); // realtime: never connects
    await page.route('**/*', (route) => {
      const req = route.request(); const u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (!u.hostname.endsWith('supabase.co')) return route.fulfill({ status: 204, body: '' });
      if (u.pathname.startsWith('/auth/v1/user')) return route.fulfill({ json: user });
      if (u.pathname.startsWith('/auth/v1/')) return route.fulfill({ json: session });
      // Writes (the app seeds default listino/templates into an empty studio) are answered here and never leave the browser.
      if (req.method() !== 'GET' && req.method() !== 'HEAD' && !u.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ json: [] });
      const righe = DATI[u.pathname.split('/').pop()] || [];
      return route.fulfill({ json: (req.headers().accept || '').includes('vnd.pgrst.object') ? (righe[0] || null) : righe });
    });
    const vai = async (sezione) => { await page.goto(`${BASE}/?sezione=${sezione}`); await page.locator('.premium-sidebar').waitFor(); await page.waitForTimeout(600); };
    const box = (loc) => loc.first().boundingBox();

    // Campanella dentro la barra laterale, mai sopra la pagina.
    await vai('paz');
    await page.getByRole('button', { name: /Nuovo/ }).first().waitFor();
    const barra = await box(page.locator('.premium-sidebar'));
    const campanella = await box(page.locator('.poliedron-bell--desktop'));
    assert.ok(campanella && campanella.x + campanella.width <= barra.x + barra.width && campanella.height >= 44, `campanella fuori dalla barra ${JSON.stringify(campanella)}`);
    assert.ok(!sovrappone(campanella, await box(page.locator('.premium-sidebar__item'))), 'campanella sopra una voce');
    assert.ok(!sovrappone(campanella, await box(page.locator('.premium-sidebar__logo'))), 'campanella sopra il logo');
    // Impostazioni ed Esci sempre visibili, anche su schermi bassi.
    for (const nome of ['Impostazioni', 'Esci']) {
      const b = await box(page.locator('.premium-sidebar__footer').getByRole('button', { name: nome }));
      assert.ok(b && b.y + b.height <= h, `${nome} fuori schermo`);
    }
    await page.screenshot({ path: `${out}/pazienti-${w}-${tema}.png` });

    // Agenda: il «+» non sta più sopra la barra laterale.
    await vai('agenda');
    const piu = await box(page.getByRole('button', { name: 'Nuovo', exact: true }));
    assert.ok(piu && piu.x > barra.x + barra.width, `+ sopra la barra ${JSON.stringify(piu)}`);
    assert.ok(!sovrappone(piu, await box(page.locator('.studio-acquisisci'))), '+ sopra Acquisisci');
    await page.screenshot({ path: `${out}/agenda-${w}-${tema}.png` });

    // Studio: pagina larga, azioni tutte visibili, due colonne dai 1000px in su.
    await vai('studio');
    await page.getByRole('heading', { name: 'Studio', exact: true }).waitFor();
    const azioni = await page.locator('.sh-azione').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return r.right <= window.innerWidth && r.width > 0; }));
    assert.ok(azioni.length >= 5 && azioni.every(Boolean), 'azioni rapide tagliate');
    const oggi = await box(page.locator('.sh-oggi')); const coppia = await box(page.locator('.sh-coppia'));
    assert.ok(coppia.x > oggi.x + oggi.width - 1 && Math.abs(coppia.y - oggi.y) < 4, 'Studio non a due colonne');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'scroll orizzontale');
    await page.screenshot({ path: `${out}/studio-${w}-${tema}.png` });

    // Pastello: barra laterale chiara (lavanda) nel tema chiaro, prugna scura nel tema scuro; voce attiva leggibile.
    await vai('home');
    await page.locator('.postit').nth(1).waitFor();
    const sfondoBarra = await page.locator('.premium-sidebar').evaluate((el) => getComputedStyle(el).backgroundImage);
    assert.match(sfondoBarra, tema === 'dark' ? /rgb\(34, 27, 61\)/ : /rgb\(243, 236, 255\)/, `barra non pastello: ${sfondoBarra}`);
    const logoVisibile = await page.locator('.premium-sidebar__logo:visible').getAttribute('class');
    assert.match(logoVisibile, tema === 'dark' ? /--scuro/ : /--chiaro/);
    // HOME-STILE-A: owner = agenda come linea del tempo, attività, richiami, «Il mese», post-it; niente card dei singoli numeri.
    assert.equal(await page.locator('.canonical-financial-widget').count(), 0, 'card dei numeri ancora visibili');
    assert.ok(await page.locator('.home-giornata__blocco').count() >= 3, 'linea del tempo assente');
    assert.equal(await page.locator('.home-agenda-elenco').isVisible(), false, 'elenco agenda ancora visibile su computer');
    const mese = page.locator('.mese-widget');
    assert.match(await mese.innerText(), /€ 900[\s\S]*90% di € 1\.000 prodotto/);
    const valore = await mese.evaluate((el) => ({ testo: getComputedStyle(el.querySelector('.mese-widget__valore')).color, sfondo: getComputedStyle(el).backgroundColor }));
    assert.ok(contrasto(valore.testo, valore.sfondo) >= 4.5, `cifra del mese poco leggibile ${JSON.stringify(valore)}`);
    // Post-it: foglio nuovo + 3 note, la lista ha la casella, quella in scadenza è in alto (dopo il foglio nuovo).
    assert.equal(await page.locator('.postit').count(), 4);
    assert.match(await page.locator('.postit').nth(1).innerText(), /Richiamare il laboratorio[\s\S]*entro oggi/);
    assert.equal(await page.locator('.postit__casella input').count(), 2);
    const carta = await page.locator('.postit').nth(1).evaluate((el) => ({ testo: getComputedStyle(el).color, sfondo: getComputedStyle(el).backgroundColor }));
    assert.ok(contrasto(carta.testo, carta.sfondo) >= 4.5, 'post-it poco leggibile');
    const titoli = await page.locator('.home-workspace [style*="uppercase"]').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => getComputedStyle(e).textTransform));
    assert.ok(titoli.every((t) => t === 'none'), 'titoli ancora in maiuscolo');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'scroll orizzontale in Home');
    await page.screenshot({ path: `${out}/home-${w}-${tema}.png` });
    await page.locator('.postit-widget').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/home-postit-${w}-${tema}.png` });

    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${w}x${h} ${tema}`);
  }
} finally { await browser?.close(); server.kill(); }
