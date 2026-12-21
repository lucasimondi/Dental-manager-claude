// PDF-PRO fase 3 (PO 2026-12-21) — COMPRESSIONE CHE TIENE IL TESTO: si ricomprimono solo le
// immagini dentro il PDF (foto, scansioni), più piccole e in JPEG; testo, caratteri, campi del
// modulo, firme e collegamenti restano come sono. La vecchia rasterizzazione di tutta la pagina
// resta come livello «Massima» (comprimi.js). Tutto sul dispositivo.
import { PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFArray, PDFDict, PDFBool } from 'pdf-lib';

export const LIVELLI_IMMAGINI = {
  bilanciata: { latoMax: 2000, qualita: 0.72 },
  forte: { latoMax: 1400, qualita: 0.55 },
};

const u8 = (b) => (b instanceof Uint8Array ? b : new Uint8Array(b));
const nome = (o) => (o instanceof PDFName ? o.asString().slice(1) : null);

async function inflate(dati) {
  const flusso = new Blob([dati]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(flusso).arrayBuffer());
}

// Toglie il predittore PNG (Predictor ≥ 10) da righe di `larghezza` pixel a `componenti` byte.
export function senzaPredittore(dati, larghezza, altezza, componenti) {
  const riga = larghezza * componenti, out = new Uint8Array(riga * altezza);
  if (dati.length < (riga + 1) * altezza) throw new Error('Dati immagine incompleti.');
  for (let y = 0; y < altezza; y++) {
    const tipo = dati[y * (riga + 1)], src = y * (riga + 1) + 1, dst = y * riga;
    for (let x = 0; x < riga; x++) {
      const a = x >= componenti ? out[dst + x - componenti] : 0, b = y ? out[dst - riga + x] : 0, c = y && x >= componenti ? out[dst - riga + x - componenti] : 0;
      let v = dati[src + x];
      if (tipo === 1) v += a;
      else if (tipo === 2) v += b;
      else if (tipo === 3) v += (a + b) >> 1;
      else if (tipo === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else if (tipo !== 0) throw new Error('Predittore PNG non valido.');
      out[dst + x] = v & 255;
    }
  }
  return out;
}

// Numero di componenti di colore che sappiamo trattare (grigio o RGB); null = immagine da lasciare.
function componenti(pdf, cs) {
  const v = cs instanceof PDFArray || cs instanceof PDFName ? cs : pdf.context.lookup(cs);
  const n = nome(v);
  if (n === 'DeviceRGB' || n === 'CalRGB') return 3;
  if (n === 'DeviceGray' || n === 'CalGray') return 1;
  if (v instanceof PDFArray && nome(v.get(0)) === 'ICCBased') {
    const icc = pdf.context.lookup(v.get(1));
    const k = icc?.dict?.get(PDFName.of('N'));
    const num = k instanceof PDFNumber ? k.asNumber() : null;
    return num === 1 || num === 3 ? num : null;
  }
  return null;
}

// Descrive un'immagine del PDF come sorgente da ricodificare, oppure null se va lasciata com'è.
export async function sorgenteImmagine(pdf, stream) {
  const d = stream.dict, get = (k) => pdf.context.lookup(d.get(PDFName.of(k)));
  if (nome(get('Subtype')) !== 'Image') return null;
  if (get('ImageMask') === PDFBool.True || get('Decode') || get('Mask') instanceof PDFArray) return null;
  const larghezza = get('Width')?.asNumber?.(), altezza = get('Height')?.asNumber?.();
  if (!(larghezza > 0 && altezza > 0)) return null;
  const filtro = get('Filter'), filtri = filtro instanceof PDFArray ? filtro.asArray().map(nome) : [nome(filtro)];
  const comp = componenti(pdf, d.get(PDFName.of('ColorSpace')));
  if (!comp) return null; // CMYK, colori indicizzati, Lab…: meglio non toccarli.
  if (filtri.length === 1 && filtri[0] === 'DCTDecode') return { tipo: 'jpeg', mime: 'image/jpeg', bytes: stream.contents, larghezza, altezza, componenti: comp };
  if (filtri.length === 1 && filtri[0] === 'FlateDecode' && get('BitsPerComponent')?.asNumber?.() === 8) {
    const parm = get('DecodeParms'), pred = parm instanceof PDFDict ? pdf.context.lookup(parm.get(PDFName.of('Predictor')))?.asNumber?.() || 1 : 1;
    if (pred !== 1 && pred < 10) return null;
    let dati = await inflate(stream.contents);
    if (pred >= 10) dati = senzaPredittore(dati, larghezza, altezza, comp);
    if (dati.length < larghezza * altezza * comp) return null;
    return { tipo: 'pixel', dati, larghezza, altezza, componenti: comp };
  }
  return null;
}

// Ricodifica nel browser: immagine → canvas ridotto → JPEG.
export async function ricodificaBrowser(src, { latoMax, qualita }) {
  let bitmap;
  if (src.tipo === 'jpeg') bitmap = await createImageBitmap(new Blob([src.bytes], { type: 'image/jpeg' }));
  else {
    const rgba = new Uint8ClampedArray(src.larghezza * src.altezza * 4);
    for (let i = 0, j = 0; i < src.larghezza * src.altezza; i++, j += src.componenti) {
      const r = src.dati[j], g = src.componenti === 3 ? src.dati[j + 1] : r, b = src.componenti === 3 ? src.dati[j + 2] : r;
      rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = 255;
    }
    bitmap = await createImageBitmap(new ImageData(rgba, src.larghezza, src.altezza));
  }
  const k = Math.min(1, latoMax / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k)); canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', qualita));
  const out = { jpeg: new Uint8Array(await blob.arrayBuffer()), larghezza: canvas.width, altezza: canvas.height };
  canvas.width = canvas.height = 0;
  return out;
}

const PICCOLA = 160 * 160; // icone e loghi: non vale la pena

export async function comprimiImmagini(bytes, { livello = 'bilanciata', ricodifica = ricodificaBrowser, onAvanzamento } = {}) {
  const opzioni = LIVELLI_IMMAGINI[livello] || LIVELLI_IMMAGINI.bilanciata;
  const sorgente = u8(bytes);
  const pdf = await PDFDocument.load(sorgente, { updateMetadata: false });
  const immagini = [...pdf.context.enumerateIndirectObjects()].filter(([, o]) => o instanceof PDFRawStream && nome(pdf.context.lookup(o.dict.get(PDFName.of('Subtype')))) === 'Image');
  let ricompresse = 0, i = 0;
  for (const [ref, stream] of immagini) {
    onAvanzamento?.(`Comprimo le immagini… ${++i} di ${immagini.length}`);
    let src;
    try { src = await sorgenteImmagine(pdf, stream); } catch { src = null; }
    if (!src || src.larghezza * src.altezza < PICCOLA) continue;
    const giaPiccola = Math.max(src.larghezza, src.altezza) <= opzioni.latoMax;
    let nuova;
    try { nuova = await ricodifica(src, opzioni); } catch { continue; }
    // Si tiene solo se pesa davvero meno (un JPEG già leggero e piccolo resta com'è).
    if (!nuova?.jpeg?.length || nuova.jpeg.length >= stream.contents.length * (giaPiccola ? 0.8 : 0.95)) continue;
    const dict = stream.dict.clone(pdf.context);
    dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
    dict.set(PDFName.of('Width'), PDFNumber.of(nuova.larghezza));
    dict.set(PDFName.of('Height'), PDFNumber.of(nuova.altezza));
    dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
    dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
    dict.delete(PDFName.of('DecodeParms')); dict.delete(PDFName.of('Length'));
    pdf.context.assign(ref, PDFRawStream.of(dict, nuova.jpeg));
    ricompresse += 1;
  }
  const out = ricompresse ? new Uint8Array(await pdf.save()) : sorgente;
  const ridotto = out.length < sorgente.length * 0.9;
  return { bytes: ridotto ? out : sorgente, prima: sorgente.length, dopo: out.length, ridotto, immagini: ricompresse, totaleImmagini: immagini.length };
}
