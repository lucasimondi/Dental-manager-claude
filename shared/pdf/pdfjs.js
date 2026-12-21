// PDF-PRO fase 3: l'unico punto da cui l'app (studio, Personal, Scan, Poliedra PDF) carica pdf.js.
// Una sola versione (pdfjs-dist 6, build «legacy» per i telefoni meno recenti), un solo worker.
// I file di supporto (decoder, font, CMap) arrivano dal nostro sito: vedi scripts/vitePdfjsAssets.mjs.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

// eslint-disable-next-line no-undef
export const BASE_PDFJS = typeof __BASE_PDFJS__ === 'string' ? __BASE_PDFJS__ : null;

// Opzioni comuni: niente eval, niente XFA, niente script del PDF; decoder e font locali.
export function opzioniPdf(data, extra = {}) {
  const base = BASE_PDFJS && typeof location !== 'undefined' ? new URL(BASE_PDFJS, location.origin).href : null;
  return {
    data,
    isEvalSupported: false,
    enableXfa: false,
    ...(base ? { wasmUrl: `${base}wasm/`, standardFontDataUrl: `${base}standard_fonts/`, cMapUrl: `${base}cmaps/`, cMapPacked: true } : {}),
    ...extra,
  };
}

export const apriPdf = (data, extra) => pdfjs.getDocument(opzioniPdf(data, extra));

export { pdfjs };
