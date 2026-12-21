// PDF-PRO fase 3 — lo stesso contratto di personal/src/pdf/raster.js, ma in Node (pdf.js 6 +
// @napi-rs/canvas, dipendenza facoltativa di pdf.js): serve ai test di oscuramento e compressione.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas, loadImage, ImageData } from '@napi-rs/canvas';

export async function apriDocumento(bytes) {
  return pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, enableXfa: false, verbosity: 0 }).promise;
}
export async function disegnaPagina(doc, n, { latoMax = 2000, scala = null } = {}) {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const s = scala || Math.min(4, latoMax / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale: s });
  const canvas = createCanvas(Math.max(1, Math.floor(viewport.width)), Math.max(1, Math.floor(viewport.height)));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, canvas, viewport }).promise;
  return { page, canvas, viewport, base };
}
export const inJpeg = async (canvas, qualita) => new Uint8Array(await canvas.encode('jpeg', Math.round(qualita * 100)));
export const liberaCanvas = () => {};
// Per la compressione delle sole immagini (stesso contratto di ricodificaBrowser).
export async function ricodificaNode(src, { latoMax, qualita }) {
  let img;
  if (src.tipo === 'jpeg') img = await loadImage(Buffer.from(src.bytes));
  else {
    const rgba = new Uint8ClampedArray(src.larghezza * src.altezza * 4);
    for (let i = 0, j = 0; i < src.larghezza * src.altezza; i++, j += src.componenti) {
      const r = src.dati[j], g = src.componenti === 3 ? src.dati[j + 1] : r, b = src.componenti === 3 ? src.dati[j + 2] : r;
      rgba.set([r, g, b, 255], i * 4);
    }
    img = createCanvas(src.larghezza, src.altezza);
    img.getContext('2d').putImageData(new ImageData(rgba, src.larghezza, src.altezza), 0, 0);
  }
  const k = Math.min(1, latoMax / Math.max(img.width, img.height));
  const c = createCanvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { jpeg: new Uint8Array(await c.encode('jpeg', Math.round(qualita * 100))), larghezza: c.width, altezza: c.height };
}
