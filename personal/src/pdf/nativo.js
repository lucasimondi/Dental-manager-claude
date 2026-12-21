// PDF-APP / ANDROID-DOCUMENTI-1 (PO 2026-12-07): ponte con l'APK «Poliedra PDF» (android/pdf).
// L'APK inietta l'oggetto `PoliedraPdf` solo nella pagina di https://personal.poliedrasoft.it (frame principale).
// Pagina → APK: { tipo: 'pronto' } · { tipo: 'condividi', files, titolo } · { tipo: 'salva', file }
//   · PDF-PRO fase 1: { tipo: 'capacita' } · { tipo: 'scansiona' }
//   · PDF-PRO fase 2: { tipo: 'ocr', id, pagine: [{ mime, dati }] } · { tipo: 'codice', id }.
// APK → pagina: { tipo: 'file', files: [{ nome, mime, dati(base64) }] } · { tipo: 'errore', testo }
//   · { tipo: 'capacita', elenco: ['scanner_google', 'ocr_google', 'codice_google'] } · { tipo: 'scansione', files | annullata | errore }
//   · { tipo: 'ocr', id, pagine: [{ larghezza, altezza, testo, blocchi: [{ testo, box, righe: [{ testo, box, parole: [{ testo, box }] }] }] }] | errore }
//   · { tipo: 'codice', id, valore, formato | annullata | errore }. box = [x0, y0, x1, y1] in pixel dell'immagine inviata.
// Un APK vecchio non risponde a 'capacita': dopo l'attesa si usa la fotocamera della pagina (Fotocamera.jsx).
// Nella WebView non esistono navigator.share né i download: dentro l'APK li fa l'app nativa.
export const MAX_BYTES = 40 * 1024 * 1024; // = MAX_PDF_BYTES
export const MAX_FILES = 20;
export const MAX_PAGINE_SCAN = 30; // = pageLimit dello scanner Google
const MIME = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/;

export const ponte = (win = globalThis) => (win?.PoliedraPdf && typeof win.PoliedraPdf.postMessage === 'function' ? win.PoliedraPdf : null);

const daBase64 = (s) => {
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const nomePulito = (n) => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 120) || 'Documento';

const analizza = (dati) => { try { const m = typeof dati === 'string' ? JSON.parse(dati) : null; return m && typeof m === 'object' ? m : null; } catch { return null; } };
function inFile(elenco, { max = MAX_FILES, mime = MIME } = {}) {
  const files = []; let totale = 0;
  for (const f of elenco.slice(0, max)) {
    if (!f || !mime.test(f.mime || '') || typeof f.dati !== 'string' || !f.dati) continue;
    let bytes; try { bytes = daBase64(f.dati); } catch { continue; }
    totale += bytes.length;
    if (totale > MAX_BYTES) return { errore: 'Il totale supera 40 MB.' };
    files.push(new File([bytes], nomePulito(f.nome), { type: f.mime }));
  }
  return { files };
}

/** Messaggio dall'APK → { files: File[] } | { errore } | null (messaggi sconosciuti o malformati ignorati). */
export function leggiMessaggio(dati) {
  const m = analizza(dati);
  if (!m) return null;
  if (m.tipo === 'errore') return { errore: String(m.testo || 'File non leggibile.').slice(0, 200) };
  if (m.tipo !== 'file' || !Array.isArray(m.files)) return null;
  const r = inFile(m.files);
  return r.errore || r.files.length ? r : { errore: 'Si possono aprire solo PDF e foto.' };
}

/**
 * Risposta dello scanner Google → { files } (JPEG già ritagliati: `giaRitagliata`, niente prospettiva) ·
 * { annullata: true } · { errore: 'non_disponibile' | … } · null se il messaggio non è una scansione.
 */
export function leggiScansione(dati) {
  const m = analizza(dati);
  if (!m || m.tipo !== 'scansione') return null;
  if (m.annullata === true) return { annullata: true };
  if (m.errore) return { errore: String(m.errore).replace(/[^a-z_]/g, '').slice(0, 40) || 'errore' };
  if (!Array.isArray(m.files)) return { errore: 'errore' };
  const r = inFile(m.files, { max: MAX_PAGINE_SCAN, mime: /^image\/jpeg$/ });
  if (r.errore) return { errore: 'troppo_grande' };
  if (!r.files.length) return { annullata: true };
  for (const f of r.files) Object.defineProperty(f, 'giaRitagliata', { value: true });
  return { files: r.files };
}

/* ---------- canale unico: un solo onmessage, smistato per tipo ---------- */
const canali = new WeakMap();
function canale(win) {
  const p = ponte(win);
  if (!p) return null;
  let c = canali.get(p);
  if (!c) {
    c = { p, file: new Set(), capacita: null, risposteCapacita: [], scansione: null, attese: new Map(), prossimo: 0 };
    p.onmessage = (e) => {
      const m = analizza(e?.data);
      if (m?.tipo === 'capacita') {
        const elenco = Array.isArray(m.elenco) ? m.elenco.filter((x) => typeof x === 'string' && /^[a-z_]{1,40}$/.test(x)) : [];
        c.risposteCapacita.splice(0).forEach((ok) => ok(elenco));
      } else if (m?.tipo === 'scansione') {
        const fine = c.scansione; c.scansione = null; fine?.(leggiScansione(e.data));
      } else if ((m?.tipo === 'ocr' || m?.tipo === 'codice') && c.attese.has(m.id)) {
        const fine = c.attese.get(m.id); c.attese.delete(m.id); fine(m);
      } else {
        const r = leggiMessaggio(e?.data);
        if (r) c.file.forEach((g) => g(r));
      }
    };
    canali.set(p, c);
  }
  return c;
}

/** Capacità dell'APK (es. 'scanner_google'). Fuori dall'APK o con un APK vecchio che non risponde: []. */
export function capacitaApk(win = globalThis, attesaMs = 1500) {
  const c = canale(win);
  if (!c) return Promise.resolve([]);
  if (!c.capacita) {
    c.capacita = new Promise((ok) => {
      const t = setTimeout(() => ok([]), attesaMs);
      c.risposteCapacita.push((elenco) => { clearTimeout(t); ok(elenco); });
      c.p.postMessage(JSON.stringify({ tipo: 'capacita' }));
    });
  }
  return c.capacita;
}

/** Apre lo scanner di documenti Google dell'APK. Senza la capacità: null (la pagina usa la sua fotocamera). */
export async function scansionaNativo(win = globalThis) {
  const c = canale(win);
  if (!c || !(await capacitaApk(win)).includes('scanner_google')) return null;
  if (c.scansione) return { errore: 'occupato' };
  return new Promise((ok) => {
    c.scansione = ok;
    c.p.postMessage(JSON.stringify({ tipo: 'scansiona' }));
  });
}

/* ---------- PDF-PRO fase 2: OCR e codici di Google (ML Kit sul telefono) ---------- */
const richiesta = (c, tipo, dati = {}) => new Promise((ok) => {
  c.prossimo += 1; const id = c.prossimo;
  c.attese.set(id, ok);
  c.p.postMessage(JSON.stringify({ tipo, id, ...dati }));
});
const numero = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const box = (b) => (Array.isArray(b) && b.length === 4 ? b.map(numero) : null);
const testoBreve = (t, max = 4000) => String(t ?? '').slice(0, max);

/** Risposta OCR dell'APK → pagine pulite (solo testo e numeri) o { errore }. */
export function leggiOcr(m) {
  if (!m || m.tipo !== 'ocr') return { errore: 'errore' };
  if (m.errore) return { errore: String(m.errore).replace(/[^a-z_]/g, '').slice(0, 40) || 'errore' };
  if (!Array.isArray(m.pagine)) return { errore: 'errore' };
  return { pagine: m.pagine.slice(0, 30).map((p) => ({
    larghezza: numero(p?.larghezza), altezza: numero(p?.altezza), testo: testoBreve(p?.testo, 100000),
    blocchi: (Array.isArray(p?.blocchi) ? p.blocchi : []).map((b) => ({
      testo: testoBreve(b?.testo), box: box(b?.box),
      righe: (Array.isArray(b?.righe) ? b.righe : []).map((r) => ({
        testo: testoBreve(r?.testo), box: box(r?.box),
        parole: (Array.isArray(r?.parole) ? r.parole : []).map((w) => ({ testo: testoBreve(w?.testo, 200), box: box(w?.box) })),
      })),
    })),
  })) };
}

/** OCR di Google su immagini JPEG/PNG (base64). Senza la capacità 'ocr_google': null (si usa Tesseract). */
export async function ocrNativo(pagine, win = globalThis) {
  const c = canale(win);
  if (!c || !(await capacitaApk(win)).includes('ocr_google')) return null;
  return leggiOcr(await richiesta(c, 'ocr', { pagine: pagine.slice(0, 30).map((dati) => ({ mime: 'image/jpeg', dati })) }));
}

/** Lettore di codici di Google (QR, DataMatrix…). null = non disponibile; { valore, formato } | { annullata } | { errore }. */
export async function codiceNativo(win = globalThis) {
  const c = canale(win);
  if (!c || !(await capacitaApk(win)).includes('codice_google')) return null;
  const m = await richiesta(c, 'codice');
  if (m.annullata === true) return { annullata: true };
  if (m.errore || typeof m.valore !== 'string') return { errore: String(m.errore || 'errore').replace(/[^a-z_]/g, '').slice(0, 40) };
  return { valore: m.valore.slice(0, 4000), formato: numero(m.formato) };
}

/** Testo per l'utente di un errore dello scanner Google (null = usare la fotocamera della pagina). */
const ERRORI_SCANSIONE = {
  non_disponibile: null,
  occupato: 'Lo scanner è già aperto.',
  troppo_grande: 'Le pagine scansionate superano 40 MB: scansionane meno alla volta.',
};
export const erroreScansione = (codice) => (Object.hasOwn(ERRORI_SCANSIONE, codice) ? ERRORI_SCANSIONE[codice] : 'Scansione non riuscita. Riprova.');

/**
 * Prova lo scanner Google dell'APK. true = gestito (pagine a `onFiles`, annullata, o errore mostrato);
 * false = niente scanner Google (fuori dall'APK, APK vecchio, senza Play Services): usare Fotocamera.jsx.
 */
export async function conScannerGoogle({ onFiles, mostra }, win = globalThis) {
  const r = await scansionaNativo(win);
  if (!r) return false;
  if (r.files) { onFiles(r.files); return true; }
  if (r.annullata) return true;
  const testo = erroreScansione(r.errore);
  if (testo === null) return false;
  mostra?.(testo);
  return true;
}

/**
 * PDF-PRO barra dell'ora (APK 0.1.5) — all'avvio, solo dentro l'APK: classe pp-apk sul body e niente
 * viewport-fit=cover (la barra dell'ora la lascia già fuori l'app nativa: env(safe-area-inset-top) non si somma
 * una seconda volta); il tema chiaro o scuro della pagina va all'app ({ tipo: 'tema', scuro }), che colora le barre.
 */
export function avviaApk(win = globalThis) {
  const p = ponte(win);
  if (!p) return false;
  const doc = win.document;
  doc?.body?.classList.add('pp-apk');
  const vista = doc?.querySelector?.('meta[name="viewport"]');
  if (vista) vista.setAttribute('content', vista.getAttribute('content').replace(/,\s*viewport-fit=cover/, ''));
  const scuro = win.matchMedia?.('(prefers-color-scheme: dark)');
  const tema = () => p.postMessage(JSON.stringify({ tipo: 'tema', scuro: Boolean(scuro?.matches) }));
  tema();
  scuro?.addEventListener?.('change', tema);
  return true;
}

export async function comeBase64(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}
const voce = async (f) => ({ nome: nomePulito(f.name), mime: f.type || 'application/pdf', dati: await comeBase64(f) });

/**
 * Dentro l'APK: i file condivisi o aperti arrivano a `onFiles`; navigator.share con file e i download passano
 * all'app nativa (foglio «Condividi» di Android, «Salva» dove sceglie l'utente). Fuori dall'APK non fa nulla.
 */
export function collegaApk({ onFiles, onErrore }, win = globalThis) {
  const c = canale(win);
  if (!c) return () => {};
  const { p } = c;
  const gestore = (r) => { if (r.files) onFiles(r.files); else if (r.errore) onErrore?.(r.errore); };
  c.file.add(gestore);
  const nav = win.navigator;
  try {
    Object.defineProperty(nav, 'canShare', { configurable: true, value: (d) => Boolean(d?.files?.length && d.files.every((f) => MIME.test(f.type || ''))) });
    Object.defineProperty(nav, 'share', { configurable: true, value: async (d) => {
      if (!d?.files?.length) throw Object.assign(new Error('Condivisione senza file non disponibile.'), { name: 'NotAllowedError' });
      p.postMessage(JSON.stringify({ tipo: 'condividi', titolo: String(d.title || '').slice(0, 120), files: await Promise.all(d.files.map(voce)) }));
    } });
  } catch { /* navigator non modificabile: resta «Scarica» */ }
  win.__poliedraSalva = async (file) => { p.postMessage(JSON.stringify({ tipo: 'salva', file: await voce(file) })); };
  p.postMessage(JSON.stringify({ tipo: 'pronto' }));
  return () => { c.file.delete(gestore); delete win.__poliedraSalva; };
}
