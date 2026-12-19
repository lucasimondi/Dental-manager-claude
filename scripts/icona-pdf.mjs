// PDF-APP (2026-12-07): icona di «Poliedron PDF», sorella di quella di Scan (fondo scuro, foglio bianco):
// foglio con la fascia rossa «PDF» e una firma a biro. Uso: node scripts/icona-pdf.mjs → public/pdf-{180,192,512,maskable-512}.png
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

// k = scala del disegno: 1 per l'icona normale, 0.8 per la maskable (resta nel cerchio centrale dell'80%).
const svg = (k, tondo) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">
<defs>
  <linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2f3d"/><stop offset="1" stop-color="#141821"/></linearGradient>
  <linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e4e8f0"/></linearGradient>
  <linearGradient id="r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff5a4e"/><stop offset="1" stop-color="#d7261e"/></linearGradient>
  <filter id="o" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2.4" flood-color="#000" flood-opacity=".45"/></filter>
</defs>
<rect width="100" height="100" ${tondo ? '' : 'rx="0"'} fill="url(#f)"/>
<g transform="translate(50 50) scale(${k}) translate(-50 -50)">
  <g filter="url(#o)">
    <path d="M30 18h30l14 14v46a4 4 0 0 1-4 4H30a4 4 0 0 1-4-4V22a4 4 0 0 1 4-4z" fill="url(#c)"/>
    <path d="M60 18v10a4 4 0 0 0 4 4h10z" fill="#c9cfdb"/>
  </g>
  <rect x="20" y="38" width="38" height="15" rx="3.5" fill="url(#r)" filter="url(#o)"/>
  <text x="39" y="49.6" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="11" letter-spacing=".6" fill="#fff">PDF</text>
  <path d="M33 63h28M33 69h20" stroke="#c3cad8" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M34 77c3-5 5-8 6.5-8S40 77 42.5 77s3-5 5-5 1 4 3 4 2.5-2 4.5-2.5" fill="none" stroke="#e0a43a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
</g></svg>`;

const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {});
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [nome, k, lato] of [['pdf-512', 1, 512], ['pdf-192', 1, 192], ['pdf-180', 1, 180], ['pdf-maskable-512', 0.8, 512]]) {
  await page.setViewportSize({ width: lato, height: lato });
  await page.setContent(`<html><body style="margin:0">${svg(k, nome.includes('maskable')).replace('width="512" height="512"', `width="${lato}" height="${lato}"`)}</body></html>`);
  await writeFile(`public/${nome}.png`, await page.screenshot({ clip: { x: 0, y: 0, width: lato, height: lato } }));
}
await browser.close();
console.log('icone PDF scritte in public/');
