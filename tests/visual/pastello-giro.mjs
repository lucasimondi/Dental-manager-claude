// PASTELLO-TUTTO (PO 2026-12-08: «coordinare tutte le pagine e sezioni»): giro di tutte le sezioni dell'app vera
// con un Supabase finto (dati sintetici, scritture bloccate), su telefono e computer, chiaro e scuro.
// Controlla che ogni pagina usi la palette Pastello e non dia errori. Screenshot in tests/visual/results-pastello-giro.
// Run: CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium node tests/visual/pastello-giro.mjs
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
const out = 'tests/visual/results-pastello-giro'; await mkdir(out, { recursive: true });
const PORT = 5187; const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 86400;
const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'prova@example.test', app_metadata: { studio_id: 'studio-prova' }, user_metadata: { nome: 'Prova' } };
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ ...user, sub: user.id, exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };
const giorno = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const DATI = {
  patients: ['Prova Uno', 'Esempio Due', 'Test Tre', 'Demo Quattro', 'Finto Cinque'].map((n, i) => ({ id: i + 1, nome: n.split(' ')[0], cognome: n.split(' ')[1], telefono: '3330000000' })),
  appointments: [['09:00', 1, 'confermato'], ['10:30', 2, 'confermato'], ['12:00', 3, 'da confermare']].map(([ora, p, stato], i) => ({ id: `a${i}`, data: giorno(0), ora, paziente_id: p, tipo: 'Visita', stato, durata: 30 })),
  piani: [{ id: 1, paziente_id: 1, titolo: 'Piano di prova', stato: 'accettato', totale: 1200, created_at: giorno(-10) }],
  payments: [{ id: 1, paziente_id: 1, importo: 300, data: giorno(-3), metodo: 'carta', stato: 'pagato', piano_id: 1 }],
  richiami: [{ id: 'r1', paziente_id: 1, stato: 'da_fare', data_scadenza: giorno(-2) }],
  studios: [{ attivo: true, piano: 'premium', feature_overrides: null }],
  studio_users: [{ ruolo: 'admin', stato: 'attivo' }],
  get_my_studio_capabilities_v1: ['home.owner', 'finance.management.read', 'clinical.general'],
  get_financial_snapshot_v1: [{ prodotto: 1000, incassato: 900, costi_fissi_operativi: 300, costi_variabili: 100, margine_contribuzione: 800, ebitda_operativo_gestionale: 400, break_even: 500, costo_orario_struttura: 40, ore_produttive_disponibili: 100 }],
};
const SEZ = (process.env.SEZ || 'home,studio,perte,paz,piani,preventivi,paga,listino,agenda,note,password,richiami,attivita,spese,controllo,poliedron,archivio,wa,chat,agenteai,set').split(',');
const CTX = (process.env.CTX || 'tel,pc').split(',');
const TEMI = (process.env.TEMI || 'light,dark').split(',');
let browser;
try {
  for (let i = 0; i < 150; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const c of CTX) for (const tema of TEMI) {
    const context = await browser.newContext(c === 'tel' ? { ...devices['Pixel 7'], deviceScaleFactor: 1, locale: 'it-IT' } : { viewport: { width: 1440, height: 900 }, locale: 'it-IT' });
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await context.addInitScript(([s, t, nav, ag]) => { localStorage.setItem('sb-idklxdqebfceplrualgh-auth-token', JSON.stringify(s)); localStorage.setItem('dm_color_mode', t); if (nav) localStorage.setItem('poliedra_nav_telefono', nav); if (ag) localStorage.setItem('poliedra_agenda_colori', ag); }, [session, tema, process.env.NAV || '', process.env.AGENDA_COLORI || '']);
    await page.routeWebSocket(/supabase\.co/, () => {});
    await page.route('**/*', (route) => {
      const req = route.request(); const u = new URL(req.url());
      if (u.hostname === '127.0.0.1') return route.continue();
      if (!u.hostname.endsWith('supabase.co')) return route.fulfill({ status: 204, body: '' });
      if (u.pathname.startsWith('/auth/v1/user')) return route.fulfill({ json: user });
      if (u.pathname.startsWith('/auth/v1/')) return route.fulfill({ json: session });
      if (req.method() !== 'GET' && req.method() !== 'HEAD' && !u.pathname.startsWith('/rest/v1/rpc/')) return route.fulfill({ json: [] });
      const righe = DATI[u.pathname.split('/').pop()] || [];
      return route.fulfill({ json: (req.headers().accept || '').includes('vnd.pgrst.object') ? (righe[0] || null) : righe });
    });
    if (process.env.SCHEDA) {
      await page.goto(`${BASE}/?sezione=paz`); await page.waitForTimeout(1500);
      await page.getByText('Prova Uno').first().click(); await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/${c}-${tema}-scheda.png` });
      for (const t of ['Anamnesi','Piani','Preventivi','Pagamenti','Impianti','Panoramiche','Foto','Documenti']) {
        try { const b = page.getByRole('button', { name: new RegExp('^'+t) }).first(); await b.click({ timeout: 2000 }); await page.waitForTimeout(900); await page.screenshot({ path: `${out}/${c}-${tema}-scheda-${t}.png` }); } catch (e) { console.log('no', t); }
      }
    } else for (const s of SEZ) {
      await page.goto(`${BASE}/?sezione=${s}`); const shell = await page.locator('.app-shell').first().waitFor({ timeout: 10000 }).then(() => true, () => false); await page.waitForTimeout(1200);
      // «perte» apre l'area personale (con il suo accesso): lì non c'è la shell dello Studio.
      const pri = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pol-brand-pri').trim());
      if (shell) assert.equal(pri, tema === 'dark' ? '#8471ec' : '#6d55d8', `${c} ${tema} ${s}: token non pastello`);
      await page.screenshot({ path: `${out}/${c}-${tema}-${s}.png` });
    }
    assert.deepEqual(errors, [], `${c} ${tema}: errori in pagina`);
    console.log(`PASS ${c} ${tema}`);
    await context.close();
  }
  console.log('pastello-giro PASS');
} finally { await browser?.close(); server.kill(); }
