// PDF-PRO fase 3 (PO 2026-12-21: opzione B, pdf.js 6 + pdf-lib, niente PDFium) — OSCURAMENTO VERO.
// Un riquadro nero disegnato sopra non basta: il testo sotto resterebbe copiabile. Qui ogni pagina
// con riquadri viene ricostruita: immagine della pagina con i riquadri già neri, più il solo testo
// FUORI dai riquadri reso di nuovo ricercabile (invisibile, come l'OCR). La vecchia pagina, i campi
// del modulo che stavano su di essa e ogni oggetto non più raggiungibile vengono tolti dal file.
// Poi il file salvato viene riletto e verificato: se una parola coperta è ancora estraibile,
// l'oscuramento non viene consegnato. Tutto sul dispositivo: nessun dato esce dal telefono.
import { PDFDocument, PDFName, PDFRef, PDFDict, PDFArray, PDFRawStream, PDFString, PDFHexString } from 'pdf-lib';
import { aggiungiTestoOcr } from './operazioni.js';

const u8 = (b) => (b instanceof Uint8Array ? b : new Uint8Array(b));

// Prodotto di due matrici PDF [a b c d e f].
export const moltiplica = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

// Riquadro (in pixel del disegno, y verso il basso) di un tratto di testo da `s0` a `s1` lungo la riga.
function scatola(o, d, su, s0, s1) {
  const punti = [];
  for (const s of [s0, s1]) for (const k of [-0.25, 1]) punti.push([o[0] + d[0] * s + su[0] * k, o[1] + d[1] * s + su[1] * k]);
  const xs = punti.map((p) => p[0]), ys = punti.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

// Larghezza tipica di un carattere (in em, proporzioni di un carattere senza grazie): serve a
// stimare dove cade ogni parola dentro un elemento di testo, di cui pdf.js dà solo la lunghezza totale.
export function larghezzaCarattere(ch) {
  if (/\s/.test(ch)) return 0.28;
  if (/[iljI!|.,:;'`]/.test(ch)) return 0.24;
  if (/[ft()[\]{}r\-/]/.test(ch)) return 0.33;
  if (/[mwMW@]/.test(ch)) return 0.86;
  if (/[A-Z]/.test(ch)) return 0.68;
  if (/[0-9]/.test(ch)) return 0.56;
  if (/[a-z]/.test(ch)) return 0.53;
  return 0.6;
}
// Posizioni cumulative (0…1) dell'inizio di ogni carattere e della fine del testo.
export function progressivi(testo) {
  const w = [...testo].map(larghezzaCarattere), tot = w.reduce((a, b) => a + b, 0) || 1;
  const out = [0]; for (const x of w) out.push(out.at(-1) + x / tot);
  return out;
}

// Geometria di un elemento di testo di pdf.js nel disegno: origine, direzione, «su», lunghezza.
function riga(it, vt, scala) {
  if (!it?.str || !Array.isArray(it.transform)) return null;
  const t = moltiplica(vt, it.transform);
  const lx = Math.hypot(t[0], t[1]), alto = Math.hypot(t[2], t[3]) || lx;
  if (!(lx > 0 && alto > 0)) return null;
  const lu = Math.hypot(t[2], t[3]);
  const d = [t[0] / lx, t[1] / lx], su = lu > 0 ? [t[2] / lu * alto, t[3] / lu * alto] : [0, -alto];
  const lunghezza = it.width > 0 ? it.width * scala : it.str.length * alto * 0.5;
  return { o: [t[4], t[5]], d, su, lunghezza, pos: progressivi(it.str) };
}

// Parole (con riquadro in pixel) dagli elementi di getTextContent(); `vt` = viewport.transform.
export function paroleDaTesto(items, vt, scala) {
  const parole = [];
  for (const it of items || []) {
    const g = riga(it, vt, scala); if (!g) continue;
    for (const m of it.str.matchAll(/\S+/g)) {
      const s0 = g.lunghezza * g.pos[m.index], s1 = g.lunghezza * g.pos[m.index + m[0].length];
      parole.push({ testo: m[0], ...scatola(g.o, g.d, g.su, s0, s1) });
    }
  }
  return parole;
}

const normale = (s) => String(s || '').normalize('NFKC').toLocaleLowerCase('it');

// Riquadri (frazioni della pagina) di ogni occorrenza di `cerca`: per «Oscura tutti i risultati».
export function riquadriTrovati(items, viewport, cerca, margine = 2) {
  const q = normale(cerca).trim(); if (!q) return [];
  const W = viewport.width, H = viewport.height, out = [];
  for (const it of items || []) {
    const g = riga(it, viewport.transform, viewport.scale); if (!g) continue;
    const testo = normale(it.str);
    for (let i = testo.indexOf(q); i >= 0; i = testo.indexOf(q, i + q.length)) {
      const b = scatola(g.o, g.d, g.su, g.lunghezza * g.pos[i], g.lunghezza * g.pos[i + q.length]);
      const x0 = Math.max(0, b.x0 - margine), y0 = Math.max(0, b.y0 - margine), x1 = Math.min(W, b.x1 + margine), y1 = Math.min(H, b.y1 + margine);
      if (x1 > x0 && y1 > y0) out.push({ x: x0 / W, y: y0 / H, width: (x1 - x0) / W, height: (y1 - y0) / H });
    }
  }
  return out;
}

// Una parola è coperta se il riquadro ne prende almeno un pezzo vero (non solo il bordo stimato):
// più di 1 px e del 10% in larghezza, del 25% in altezza. Nel dubbio si toglie (meglio una parola in meno).
export function tocca(p, r) {
  const ox = Math.min(p.x1, r.x1) - Math.max(p.x0, r.x0), oy = Math.min(p.y1, r.y1) - Math.max(p.y0, r.y0);
  return ox > Math.max(1, 0.1 * (p.x1 - p.x0)) && oy > 0.25 * (p.y1 - p.y0);
}

// Riquadro sullo schermo (frazioni) → pixel del disegno.
export const inPixel = (b, W, H) => ({ x0: b.x * W, y0: b.y * H, x1: (b.x + b.width) * W, y1: (b.y + b.height) * H });

// Limiti di un riquadro di oscuramento (frazioni della pagina): piccolo quanto una parola, mai fuori pagina.
export function limitaRiquadro(r) {
  const width = Math.max(0.02, Math.min(1, r.width)), height = Math.max(0.01, Math.min(1, r.height));
  return { ...r, width, height, x: Math.max(0, Math.min(1 - width, r.x)), y: Math.max(0, Math.min(1 - height, r.y)) };
}

// Sostituisce ovunque (segnalibri, destinazioni, collegamenti) il riferimento alla vecchia pagina.
function sostituisciRiferimento(context, vecchio, nuovo) {
  const visita = (o) => {
    if (o instanceof PDFDict) for (const [k, v] of o.entries()) { if (v === vecchio) o.set(k, nuovo); else visita(v); }
    else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) { const v = o.get(i); if (v === vecchio) o.set(i, nuovo); else visita(v); }
    else if (o?.dict instanceof PDFDict) visita(o.dict);
  };
  for (const [, o] of context.enumerateIndirectObjects()) visita(o);
}

// Toglie dal file ogni oggetto che non si raggiunge più dal catalogo (la vecchia pagina e il suo contenuto).
export function togliNonRaggiungibili(pdf) {
  const ctx = pdf.context, visti = new Set();
  const visita = (o) => {
    if (o instanceof PDFRef) { if (visti.has(o.tag)) return; visti.add(o.tag); visita(ctx.lookup(o)); }
    else if (o instanceof PDFDict) for (const [, v] of o.entries()) visita(v);
    else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) visita(o.get(i));
    else if (o?.dict instanceof PDFDict) visita(o.dict);
  };
  for (const k of ['Root', 'Info', 'Encrypt']) if (ctx.trailerInfo[k]) visita(ctx.trailerInfo[k]);
  let tolti = 0;
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!visti.has(ref.tag)) { ctx.delete(ref); tolti += 1; }
  return tolti;
}

// Campi del modulo sulla pagina oscurata: il loro valore resterebbe nel file anche senza la pagina.
function togliCampiDellaPagina(pdf, pagina) {
  let form; try { form = pdf.getForm(); } catch { return 0; }
  const annots = pagina.node.Annots(), sulla = new Set();
  if (annots) for (let i = 0; i < annots.size(); i++) sulla.add(pdf.context.lookup(annots.get(i)));
  let tolti = 0;
  for (const campo of form.getFields()) {
    const widgets = campo.acroField.getWidgets();
    const qui = widgets.map((w, i) => (sulla.has(w.dict) || w.P() === pagina.ref ? i : -1)).filter((i) => i >= 0);
    if (!qui.length) continue;
    try {
      if (qui.length === widgets.length) form.acroForm.removeField(campo.acroField);
      else for (const i of qui.reverse()) campo.acroField.removeWidget(i);
      tolti += 1;
    } catch { /* campo malformato: la pagina viene comunque ricostruita e il resto ripulito */ }
  }
  return tolti;
}

const pulisci = (t) => normale(t).replace(/[^\p{L}\p{N}@.,:;/\-+€$%]/gu, '');

// Flusso Flate decompresso con le API del browser (anche Node 18+): nessuna libreria in più.
async function inflate(dati) {
  const flusso = new Blob([dati]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(flusso).arrayBuffer());
}

// Tutto il testo leggibile «grezzo» nel file: stringhe e flussi compressi (non le immagini).
async function testoGrezzo(pdf) {
  const pezzi = [];
  const dec = new TextDecoder('latin1');
  for (const [, o] of pdf.context.enumerateIndirectObjects()) {
    if (o instanceof PDFRawStream) {
      if (o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')) continue;
      const filtro = o.dict.get(PDFName.of('Filter'));
      try { pezzi.push(dec.decode(filtro === PDFName.of('FlateDecode') ? await inflate(o.contents) : filtro ? new Uint8Array() : o.contents)); } catch { /* flusso non decodificabile */ }
    }
    const visita = (x) => {
      if (x instanceof PDFString || x instanceof PDFHexString) pezzi.push(x.decodeText());
      else if (x instanceof PDFDict) for (const [, v] of x.entries()) visita(v);
      else if (x instanceof PDFArray) for (let i = 0; i < x.size(); i++) visita(x.get(i));
    };
    visita(o instanceof PDFRawStream ? o.dict : o);
  }
  return normale(pezzi.join('\n'));
}

// Rilegge il PDF salvato e controlla che nessuna parola coperta sia ancora estraibile.
export async function verificaOscuramento(bytes, lavori, raster) {
  const problemi = [];
  const doc = await raster.apriDocumento(u8(bytes));
  const altrove = new Set();
  try {
    const oscurate = new Set(lavori.map((l) => l.n));
    for (let n = 1; n <= Math.min(doc.numPages, 300); n += 1) {
      const tc = await (await doc.getPage(n)).getTextContent();
      const parole = tc.items.flatMap((it) => (it.str || '').split(/\s+/)).map(pulisci).filter(Boolean);
      if (!oscurate.has(n)) { parole.forEach((p) => altrove.add(p)); continue; }
      const l = lavori.find((x) => x.n === n), tenute = new Set(l.tenute.map((p) => pulisci(p.testo)));
      for (const p of parole) if (!tenute.has(p)) problemi.push(`pagina ${n}: «${p}» ancora leggibile`);
    }
  } finally { await doc.loadingTask.destroy(); }
  // Seconda prova, sul file grezzo: nemmeno nei flussi o nei metadati devono restare le parole coperte.
  const grezzo = await testoGrezzo(await PDFDocument.load(u8(bytes), { updateMetadata: false }));
  for (const l of lavori) {
    const tenute = new Set(l.tenute.map((p) => pulisci(p.testo)));
    for (const p of l.tolte) {
      const t = pulisci(p.testo);
      if (t.length >= 4 && !tenute.has(t) && !altrove.has(t) && grezzo.includes(t)) problemi.push(`pagina ${l.n}: «${t}» ancora nel file`);
    }
  }
  return { ok: problemi.length === 0, problemi };
}

// `riquadri`: [{ page, x, y, width, height }] in frazioni della pagina come si vede (rotazione compresa).
// `raster`: { apriDocumento, disegnaPagina, inJpeg, liberaCanvas } (raster.js nel browser; nei test, Node).
export async function oscuraPdf(bytes, riquadri, { raster, dpi = 200, latoMax = 3200, qualita = 0.85, onAvanzamento } = {}) {
  if (!riquadri?.length) throw new Error('Nessun riquadro da oscurare.');
  const r = raster || await import('./raster.js');
  const sorgente = u8(bytes);
  const perPagina = new Map();
  for (const b of riquadri) perPagina.set(b.page, [...(perPagina.get(b.page) || []), b]);
  const lavori = [];
  const doc = await r.apriDocumento(sorgente);
  try {
    let i = 0;
    for (const [n, boxes] of [...perPagina].sort((a, b) => a[0] - b[0])) {
      onAvanzamento?.(`Oscuro… pagina ${n} (${++i} di ${perPagina.size})`);
      if (n < 1 || n > doc.numPages) throw new Error('Pagina da oscurare non valida.');
      const pagina = await doc.getPage(n), base = pagina.getViewport({ scale: 1 });
      const scala = Math.min(dpi / 72, latoMax / Math.max(base.width, base.height));
      const { canvas, viewport } = await r.disegnaPagina(doc, n, { scala });
      const W = canvas.width, H = canvas.height, px = boxes.map((b) => inPixel(b, W, H));
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#000';
      for (const b of px) ctx.fillRect(Math.floor(b.x0), Math.floor(b.y0), Math.ceil(b.x1 - b.x0) + 1, Math.ceil(b.y1 - b.y0) + 1);
      const parole = paroleDaTesto((await pagina.getTextContent()).items, viewport.transform, viewport.scale);
      const tolte = parole.filter((p) => px.some((b) => tocca(p, b))), tenute = parole.filter((p) => !px.some((b) => tocca(p, b)));
      lavori.push({ n, jpeg: await r.inJpeg(canvas, qualita), W, H, larghezza: base.width, altezza: base.height, tenute, tolte, riquadri: boxes.length });
      r.liberaCanvas(canvas);
    }
  } finally { await doc.loadingTask.destroy(); }

  onAvanzamento?.('Tolgo il contenuto coperto…');
  const pdf = await PDFDocument.load(sorgente, { updateMetadata: false });
  for (const l of lavori) {
    const i = l.n - 1, vecchia = pdf.getPage(i);
    togliCampiDellaPagina(pdf, vecchia);
    const img = await pdf.embedJpg(l.jpeg);
    const nuova = pdf.insertPage(i, [l.larghezza, l.altezza]);
    nuova.drawImage(img, { x: 0, y: 0, width: l.larghezza, height: l.altezza });
    pdf.removePage(i + 1);
    sostituisciRiferimento(pdf.context, vecchia.ref, nuova.ref);
  }
  // Struttura dei PDF accessibili e dati XFA possono ripetere il testo della pagina: si tolgono.
  pdf.catalog.delete(PDFName.of('StructTreeRoot')); pdf.catalog.delete(PDFName.of('MarkInfo'));
  try { pdf.getForm().deleteXFA(); } catch { /* nessun modulo */ }
  const ricostruito = await pdf.save({ useObjectStreams: false });

  onAvanzamento?.('Rendo ricercabile il testo rimasto…');
  const conTesto = await aggiungiTestoOcr(ricostruito, lavori.map((l) => ({ page: l.n, transform: [l.W / l.larghezza, 0, 0, -l.W / l.larghezza, 0, l.altezza * l.W / l.larghezza], parole: l.tenute })));
  const finale = await PDFDocument.load(conTesto.bytes, { updateMetadata: false });
  togliNonRaggiungibili(finale);
  const out = new Uint8Array(await finale.save());

  onAvanzamento?.('Verifico che il testo coperto non sia più estraibile…');
  const verifica = await verificaOscuramento(out, lavori, r);
  if (!verifica.ok) throw new Error(`Oscuramento non verificato, copia non creata (${verifica.problemi.slice(0, 2).join('; ')}).`);
  return {
    bytes: out,
    pagine: lavori.length,
    riquadri: lavori.reduce((n, l) => n + l.riquadri, 0),
    parole: lavori.reduce((n, l) => n + l.tolte.length, 0),
    verificato: true,
  };
}
