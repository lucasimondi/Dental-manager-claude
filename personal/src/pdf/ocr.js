// SCAN-PDF-MANAGER (PO 2026-11-11: «OCR locale») — riconoscimento del testo sul telefono con
// Tesseract (italiano). Motore e lingua sono serviti dal nostro sito (/ocr/, scaricati una volta e
// tenuti dal browser): il documento non lascia mai il dispositivo e nessun modello esterno lo legge.
import { apriDocumento, disegnaPagina, liberaCanvas } from './raster.js';
import { aggiungiTestoOcr } from './operazioni.js';
import { testoDaBlocchi, paroleDaGoogle, testoDaGoogle } from './testo.js';
import { ocrNativo, comeBase64 } from './nativo.js';
// PDF-PRO fase 2 (PO 2026-12-21): dentro l'APK «Poliedra PDF» con Google Play Services l'OCR è quello di
// Google (ML Kit, modulo che gira sul telefono: il documento non esce). Altrimenti, o se ML Kit non riesce,
// Tesseract come prima. Il testo invisibile va nel PDF sempre con aggiungiTestoOcr.

export const MAX_PAGINE_OCR = 30;
let motore = null;

function avviaMotore(avvisa) {
  if (!motore) {
    motore = (async () => {
      const { createWorker } = await import('tesseract.js');
      return createWorker('ita', 1, {
        workerPath: '/ocr/worker.min.js', corePath: '/ocr/', langPath: '/ocr', workerBlobURL: false,
        logger: (m) => { if (/loading|initializ/i.test(m.status || '')) avvisa?.('Preparo il riconoscimento del testo (la prima volta scarica circa 5 MB)…'); },
      });
    })().catch((e) => { motore = null; throw new Error(`OCR non disponibile: ${e?.message || e}`); });
  }
  return motore;
}

// Una pagina ha già testo vero (PDF nato digitale): niente OCR.
const haTesto = async (page) => (await page.getTextContent()).items.reduce((n, t) => n + (t.str || '').trim().length, 0) > 20;

export function paroleDaBlocchi(blocks, fiduciaMin = 35) {
  const out = [];
  for (const b of blocks || []) for (const par of b.paragraphs || []) for (const l of par.lines || []) for (const w of l.words || []) {
    const testo = (w.text || '').trim();
    if (testo && (w.confidence ?? 100) >= fiduciaMin) out.push({ testo, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 });
  }
  return out;
}

async function inBase64(img) {
  if (typeof img === 'string') {
    if (/^data:image\/[a-z+.-]+;base64,/.test(img)) return img.slice(img.indexOf(',') + 1);
    return comeBase64(await (await fetch(img)).blob());
  }
  if (img && typeof img.arrayBuffer === 'function') return comeBase64(img);
  const blob = await new Promise((ok, no) => img.toBlob((b) => (b ? ok(b) : no(new Error('Immagine non leggibile'))), 'image/jpeg', 0.92));
  return comeBase64(blob);
}

/** Legge un'immagine (canvas, Blob o data URL): ML Kit se c'è, altrimenti Tesseract. → { parole, testo, motore } */
export async function leggiImmagine(img, { onAvanzamento, soloGoogle = false } = {}) {
  const g = await ocrNativo([await inBase64(img)]).catch(() => null);
  if (g?.pagine?.[0]) return { parole: paroleDaGoogle(g.pagine[0]), testo: testoDaGoogle(g.pagine[0]), motore: 'google' };
  if (soloGoogle) return null;
  const worker = await avviaMotore(onAvanzamento);
  const { data } = await worker.recognize(img, {}, { blocks: true, text: false });
  return { parole: paroleDaBlocchi(data.blocks), testo: testoDaBlocchi(data.blocks), motore: 'tesseract' };
}

// Restituisce { bytes, parole, pagine } — bytes uguali all'originale se non c'era nulla da leggere.
export async function rendiRicercabile(bytes, { onAvanzamento } = {}) {
  const sorgente = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const doc = await apriDocumento(sorgente);
  const tutte = doc.numPages, totale = Math.min(tutte, MAX_PAGINE_OCR);
  const risultati = [];
  try {
    for (let n = 1; n <= totale; n += 1) {
      const page = await doc.getPage(n);
      if (await haTesto(page)) continue;
      onAvanzamento?.(`Leggo il testo… pagina ${n} di ${totale}`);
      const { canvas, viewport } = await disegnaPagina(doc, n, { latoMax: 2200 });
      try {
        const { parole } = await leggiImmagine(canvas, { onAvanzamento });
        risultati.push({ page: n, transform: viewport.transform, parole });
      } finally { liberaCanvas(canvas); }
    }
  } finally { await doc.loadingTask.destroy(); }
  const pagine = risultati.filter((r) => r.parole.length);
  if (!pagine.length) return { bytes: sorgente, parole: 0, pagine: 0, oltre: tutte > totale };
  const out = await aggiungiTestoOcr(sorgente, pagine);
  return { bytes: out.bytes, parole: out.parole, pagine: pagine.length, oltre: tutte > totale };
}

export async function fileRicercabile(file, opzioni) {
  const r = await rendiRicercabile(new Uint8Array(await file.arrayBuffer()), opzioni);
  return r.parole ? new File([r.bytes], file.name, { type: 'application/pdf' }) : file;
}

// SCAN-HUB — «Estrai testo»: il testo di foto o PDF, da copiare o condividere. Stesso motore locale.
// immagini: data URL, canvas o Blob (già raddrizzate). Restituisce il testo, pagina per pagina.
export async function testoDaImmagini(immagini, { onAvanzamento } = {}) {
  const parti = [];
  for (let i = 0; i < immagini.length; i += 1) {
    onAvanzamento?.(immagini.length > 1 ? `Leggo il testo… pagina ${i + 1} di ${immagini.length}` : 'Leggo il testo…');
    parti.push((await leggiImmagine(immagini[i], { onAvanzamento })).testo);
  }
  return parti;
}

// PDF: le pagine con testo vero lo danno subito, le altre (scansioni) passano dall'OCR.
export async function testoDaPdf(file, { onAvanzamento } = {}) {
  const doc = await apriDocumento(new Uint8Array(await file.arrayBuffer()));
  const totale = Math.min(doc.numPages, MAX_PAGINE_OCR);
  const parti = [];
  try {
    for (let n = 1; n <= totale; n += 1) {
      const page = await doc.getPage(n);
      if (await haTesto(page)) {
        const c = await page.getTextContent();
        parti.push(c.items.map((t) => `${t.str}${t.hasEOL ? '\n' : ''}`).join('').replace(/[ \t]+\n/g, '\n').trim());
        continue;
      }
      onAvanzamento?.(`Leggo il testo… pagina ${n} di ${totale}`);
      const { canvas } = await disegnaPagina(doc, n, { latoMax: 2200 });
      try { parti.push((await leggiImmagine(canvas, { onAvanzamento })).testo); } finally { liberaCanvas(canvas); }
    }
  } finally { await doc.loadingTask.destroy(); }
  return { parti, oltre: doc.numPages > totale };
}
