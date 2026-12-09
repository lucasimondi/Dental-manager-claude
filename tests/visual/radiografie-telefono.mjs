// RADIOGRAFIE TELEFONO (PO 2026-12-09): synthetic data only. Visore panoramiche sul telefono in verticale
// (barra a gruppi, fogli dal basso, mappa con zoom) e girato in orizzontale (tutto schermo, comandi ai bordi).
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'tests/visual/results-radiografie-telefono'; await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5188', '--strictPort'], { stdio: 'ignore' });
let browser;
const tela = (page) => page.locator('.rxv-tela > canvas').first();
const trascina = async (page, da, a) => {
  const box = await tela(page).boundingBox();
  await page.mouse.move(box.x + da[0] * box.width, box.y + da[1] * box.height); await page.mouse.down();
  await page.mouse.move(box.x + a[0] * box.width, box.y + a[1] * box.height, { steps: 8 }); await page.mouse.up();
};
const tocca = async (page, x, y) => { const box = await tela(page).boundingBox(); await page.mouse.click(box.x + x * box.width, box.y + y * box.height); };
const piccoli = (page) => page.locator('.rxv button').evaluateAll((b) => b.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 44).map((x) => x.getAttribute('aria-label') || x.textContent));
const fuoriSchermo = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch('http://127.0.0.1:5188')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  browser = await chromium.launch({ ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 });
  const page = await context.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? (/millimetri/.test(d.message()) ? '30' : 'Controllo') : undefined));
  await page.route('**/*', (route) => (new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
  await page.goto('http://127.0.0.1:5188/tests/visual/radiografie.html');
  await page.getByRole('button', { name: 'Apri OPT_marzo' }).click();
  await page.locator('.rxv--verticale .rxv-cal').waitFor();

  // --- VERTICALE ---
  assert.match(await page.locator('.rxv-cal').innerText(), /Non calibrata/);
  const gruppi = page.getByRole('navigation', { name: 'Gruppi di strumenti' });
  assert.deepEqual((await gruppi.getByRole('button').allInnerTexts()).map((t) => t.trim()), ['Sposta', 'Misura', 'Protesi', 'Segna', 'Immagine']);
  assert.equal(await page.locator('.rxv-strumenti').count(), 0, 'niente fila di 9 tasti');
  await page.getByRole('button', { name: 'Tutto schermo' }).waitFor();
  await page.screenshot({ path: `${out}/verticale-sposta.png` });
  await gruppi.getByRole('button', { name: 'Misura' }).click();
  const sotto = page.getByRole('group', { name: 'Strumenti Misura' });
  assert.deepEqual((await sotto.getByRole('button').allInnerTexts()).map((t) => t.trim()), ['Righello', 'Angolo', 'Calibra']);
  await sotto.getByRole('button', { name: 'Calibra' }).click();
  await trascina(page, [0.2, 0.45], [0.6, 0.45]);
  await page.locator('.rxv-cal.ok').waitFor();
  await gruppi.getByRole('button', { name: 'Protesi' }).click();
  await page.getByLabel('Misure della prossima sagoma').getByRole('combobox').nth(0).selectOption('4.1');
  await page.getByLabel('Misure della prossima sagoma').getByRole('combobox').nth(1).selectOption('11.5');
  await page.screenshot({ path: `${out}/verticale-protesi.png` });
  await trascina(page, [0.5, 0.4], [0.5, 0.6]);
  const sel = page.locator('.rxv-t-sel');
  await sel.waitFor();
  await sel.getByPlaceholder('es. 36').fill('36');
  assert.match(await sel.innerText(), /Impianto · dente 36/);
  await page.waitForTimeout(300); await page.screenshot({ path: `${out}/verticale-selezione.png` });
  await sel.getByRole('button', { name: 'Duplica' }).click();
  await sel.getByRole('button', { name: 'Fatto' }).click();
  await page.getByRole('button', { name: 'Misure (3)' }).click();
  const foglio = page.getByRole('region', { name: 'Elenco misure e disegni' });
  assert.match(await foglio.innerText(), /Impianto Ø 4,1 × 11,5 mm · dente 36/);
  await page.waitForTimeout(300); await page.screenshot({ path: `${out}/verticale-misure.png` });
  await foglio.getByRole('button', { name: /^Elimina Impianto/ }).first().click();
  await page.getByRole('button', { name: 'Misure (2)' }).waitFor();
  await foglio.getByRole('button', { name: 'Fatto' }).click();
  await gruppi.getByRole('button', { name: 'Immagine' }).click();
  const imm = page.getByRole('region', { name: 'Regolazioni immagine' });
  await imm.getByLabel('Luminosità').waitFor();
  // Nitidezza e Dettaglio (in un Web Worker): l'immagine cambia davvero; a 0/0 torna l'originale
  const quieta = () => imm.getByText(/cambiano solo la visualizzazione/).waitFor();
  await quieta();
  const conFiltri = await tela(page).screenshot();
  await imm.getByLabel(/^Nitidezza/).fill('0'); await imm.getByLabel(/^Dettaglio/).fill('0');
  await page.waitForTimeout(200); await quieta();
  const senza = await tela(page).screenshot();
  assert.notDeepEqual(conFiltri, senza, 'i filtri cambiano l\'immagine');
  await imm.getByLabel(/^Nitidezza/).fill('80'); await page.waitForTimeout(200); await quieta();
  assert.notDeepEqual(await tela(page).screenshot(), senza);
  await page.waitForTimeout(300); await page.screenshot({ path: `${out}/verticale-immagine.png` });
  assert.deepEqual(await piccoli(page), [], 'tasti sotto 44px (foglio immagine)');
  await imm.getByRole('button', { name: 'Fatto' }).click();
  // zoom → mappa e «Adatta»
  const b = await tela(page).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120);
  await page.locator('.rxv-t-mappa').waitFor();
  await page.screenshot({ path: `${out}/verticale-zoom.png` });
  await page.getByRole('button', { name: 'Adatta', exact: true }).click();
  await page.locator('.rxv-t-mappa').waitFor({ state: 'detached' });
  assert.deepEqual(await piccoli(page), [], 'tasti sotto 44px (verticale)');
  assert.equal(await fuoriSchermo(page), false, 'scorrimento orizzontale in verticale');

  // --- GIRATO: ORIZZONTALE ---
  await page.setViewportSize({ width: 915, height: 412 });
  await page.locator('.rxv--orizzontale').waitFor();
  assert.equal(await page.locator('.rxv-t-testa').count(), 0, 'niente intestazione: tutto schermo');
  const tStrum = page.getByRole('button', { name: /^Apri strumenti/ });
  await tStrum.waitFor(); await page.getByRole('button', { name: 'Apri regolazioni immagine' }).waitFor();
  await page.getByRole('button', { name: 'Misure (2)' }).waitFor();
  const canvasBox = await tela(page).boundingBox();
  assert.ok(canvasBox.width >= 900 && canvasBox.height >= 400, `immagine a tutto schermo: ${canvasBox.width}×${canvasBox.height}`);
  await page.screenshot({ path: `${out}/orizzontale.png` });
  await tStrum.click();
  const cassetto = page.getByRole('region', { name: 'Strumenti' });
  assert.equal(await cassetto.getByRole('button').count(), 10); // 9 strumenti + Chiudi
  await page.waitForTimeout(300); await page.screenshot({ path: `${out}/orizzontale-strumenti.png` });
  await cassetto.getByRole('button', { name: 'Righello' }).click();
  await cassetto.waitFor({ state: 'detached' });
  assert.match(await tStrum.getAttribute('aria-label'), /Righello/);
  await trascina(page, [0.3, 0.7], [0.55, 0.7]);
  await page.locator('.rxv-t-sel').getByRole('button', { name: 'Fatto' }).click();
  await page.getByRole('button', { name: 'Misure (3)' }).waitFor();
  await page.getByRole('button', { name: 'Apri regolazioni immagine' }).click();
  await page.getByRole('region', { name: 'Regolazioni immagine' }).getByLabel('Contrasto', { exact: true }).waitFor();
  await page.waitForTimeout(300); await page.screenshot({ path: `${out}/orizzontale-immagine.png` });
  await tocca(page, 0.3, 0.5); // tocco fuori: chiude
  await page.getByRole('region', { name: 'Regolazioni immagine' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Misure (3)' }).click();
  const giu = page.getByRole('region', { name: 'Elenco misure e disegni' });
  await giu.getByRole('button', { name: /^Impianto Ø 4,1/ }).click();
  const s2 = page.locator('.rxv-t-sel'); await s2.waitFor();
  const sb = await s2.boundingBox();
  assert.ok(sb.x >= 0 && sb.y >= 0 && sb.x + sb.width <= 915 && sb.y + sb.height <= 412, `scheda dentro lo schermo: ${JSON.stringify(sb)}`);
  await page.screenshot({ path: `${out}/orizzontale-selezione.png` });
  await s2.getByRole('button', { name: 'Fatto' }).click();
  // un tocco sull'immagine vuota nasconde i comandi, un altro li rimostra
  await tocca(page, 0.05, 0.95);
  await page.getByText('Tocca per i comandi').waitFor();
  assert.equal(await tStrum.count(), 0);
  await page.screenshot({ path: `${out}/orizzontale-solo-immagine.png` });
  await tocca(page, 0.05, 0.95);
  await tStrum.waitFor();
  assert.deepEqual(await piccoli(page), [], 'tasti sotto 44px (orizzontale)');
  assert.equal(await fuoriSchermo(page), false, 'scorrimento orizzontale girato');

  // --- di nuovo in verticale: stesse misure; salva ---
  await page.setViewportSize({ width: 412, height: 915 });
  await page.locator('.rxv--verticale').waitFor();
  await page.getByRole('button', { name: 'Misure (3)' }).waitFor();
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await page.getByRole('button', { name: 'Salvato ✓' }).waitFor();
  const json = await page.evaluate(async () => { const k = [...window.rxTest.archivio.keys()].find((x) => x.endsWith('OPT_marzo.png.json')); return k && JSON.parse(await window.rxTest.archivio.get(k).text()); });
  assert.equal(json.figure.length, 3); assert.equal(json.fonteCalibrazione, 'manuale');
  await page.getByRole('button', { name: 'Chiudi' }).click();
  await page.locator('.rxv').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => [...document.body.classList].filter((c) => c.startsWith('pol-rx')).length), 0, 'classi del body tolte');
  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS telefono verticale + orizzontale');
} finally { await browser?.close(); server.kill(); }
