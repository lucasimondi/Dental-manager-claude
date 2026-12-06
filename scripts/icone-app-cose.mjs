// APP-AUTO-CASA-SALUTE (e RUBRICA): icone PNG e manifest delle app a sé Auto, Casa, Salute, Rubrica (Home del telefono).
// Uso: node scripts/icone-app-cose.mjs  → public/{auto,casa,salute,rubrica}-{180,192,512,maskable-512}.png e i manifest.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { SFONDI } from './icone-app-cose-dati.mjs';
import { DISEGNI_COLORE } from '../personal/src/lib/iconeColore.js';

const APP = {
  auto: { nome: 'Poliedron Auto', breve: 'Auto', descrizione: 'Auto e motori: foto, assicurazione, bollo, revisione, tagliandi' },
  casa: { nome: 'Poliedron Casa', breve: 'Casa', descrizione: 'Casa: utenze, catasto, assicurazione, manutenzioni e contatti' },
  salute: { nome: 'Poliedron Salute', breve: 'Salute', descrizione: 'Salute: medico, tessera sanitaria, allergie, controlli, visite ed esami' },
  liste: { nome: 'Poliedron Spesa e regali', breve: 'Spesa e regali', descrizione: 'Spesa e regali: la lista della spesa da spuntare e le idee regalo per persona' },
  rubrica: { nome: 'Poliedron Rubrica', breve: 'Rubrica', descrizione: 'Rubrica: professionisti da chiamare, note e promemoria (gomme, stufa, caldaia)' },
  banche: { nome: 'Poliedron Banche', breve: 'Banche', descrizione: 'Banche: conti, IBAN e carte da copiare, con la Cassaforte dei codici' },
  bimbe: { nome: 'Poliedron Bimbe', breve: 'Bimbe', descrizione: 'Bimbe: scuola, pediatra, vaccini, taglie e attività di ogni bimba' },
};
// BIMBE (PO 2026-12-05, proposta «C · Arcobaleno»): gemma a facce colorate e stellina, a tutta icona su bianco.
// Stellina dentro il cerchio centrale dell'80% (icone tonde di Android).
const FACCE = ['50,20 76,35 50,36', '50,20 50,36 24,35', '76,35 62,57 50,36', '76,35 76,65 62,57', '76,65 50,80 62,57', '50,80 38,57 62,57', '50,80 24,65 38,57', '24,65 24,35 38,57', '24,35 50,36 38,57', '50,36 62,57 38,57'];
const COLORI = ['#FFB84D', '#FFD66B', '#FF8A5B', '#FF6B8B', '#C86BFA', '#8B7CFF', '#5B9BFF', '#43C6E0', '#5FDDB0', '#FFF4D6'];
const ARCOBALENO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512"><rect width="100" height="100" fill="#FFFFFF"/>'
  + `<g stroke="#FFFFFF" stroke-width="0.9" stroke-linejoin="round">${FACCE.map((p, i) => `<polygon points="${p}" fill="${COLORI[i]}"/>`).join('')}</g>`
  + '<path d="M70 17.5Q71.2 22.8 76.5 24 71.2 25.2 70 30.5 68.8 25.2 63.5 24 68.8 22.8 70 17.5Z" fill="#FFB84D"/></svg>';
const PROPRIE = { bimbe: ARCOBALENO };
// ICONE-START (PO 2026-11-26): l'icona a colori di Personal (stile Esplora file) su fondo bianco.
const svg = (id, maskable) => {
  if (PROPRIE[id]) return PROPRIE[id];
  const k = maskable ? 0.6 : 0.74, o = (48 - 48 * k) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="512" height="512">`
    + `<rect width="48" height="48" ${maskable ? '' : 'rx="10.8"'} fill="#FFFFFF"/><g transform="translate(${o} ${o}) scale(${k})">${DISEGNI_COLORE[id]}</g></svg>`;
};
const manifest = (id, base) => ({
  name: APP[id].nome, short_name: APP[id].breve, description: APP[id].descrizione,
  id: `${base}${id}/`, start_url: `${base}${id}/`, scope: `${base}${id}/`, display: 'standalone', orientation: 'portrait',
  background_color: '#f2f4f7', theme_color: SFONDI[id][1],
  icons: [{ src: `/${id}-192.png`, sizes: '192x192', type: 'image/png' }, { src: `/${id}-512.png`, sizes: '512x512', type: 'image/png' }, { src: `/${id}-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
});

const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
const page = await browser.newPage({ deviceScaleFactor: 1 });
// node scripts/icone-app-cose.mjs banche → solo le app indicate.
const SCELTE = process.argv.slice(2).filter((id) => APP[id]);
for (const id of SCELTE.length ? SCELTE : Object.keys(APP)) {
  for (const [nome, lato, maskable] of [['180', 180, false], ['192', 192, false], ['512', 512, false], ['maskable-512', 512, true]]) {
    await page.setViewportSize({ width: lato, height: lato });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg(id, maskable).replace('width="512" height="512"', `width="${lato}" height="${lato}"`)}</body></html>`);
    await page.locator('svg').screenshot({ path: `public/${id}-${nome}.png`, omitBackground: true });
  }
  await writeFile(`public/${id}.webmanifest`, `${JSON.stringify(manifest(id, '/poliedron/'), null, 2)}\n`);
  await writeFile(`public/${id}-dominio.webmanifest`, `${JSON.stringify(manifest(id, '/'), null, 2)}\n`);
}
await browser.close();
console.log('icone e manifest scritti in public/');
