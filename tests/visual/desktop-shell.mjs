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
  patients: ['Prova Uno', 'Esempio Due', 'Test Tre', 'Demo Quattro'].map((n, i) => ({ id: i + 1, nome: n.split(' ')[0], cognome: n.split(' ')[1] })),
  appointments: [['09:00', 1, 'confermato'], ['23:30', 2, 'confermato'], ['23:50', 3, 'da confermare']].map(([ora, p, stato], i) => ({ id: `a${i}`, data: giorno(0), ora, paziente_id: p, tipo: 'Visita', stato, durata: 30 })),
  richiami: [{ id: 'r1', paziente_id: 1, stato: 'da_fare', data_scadenza: giorno(-2) }],
};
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
      if (req.method() !== 'GET' && req.method() !== 'HEAD') return route.fulfill({ json: [] });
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

    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${w}x${h} ${tema}`);
  }
} finally { await browser?.close(); server.kill(); }
