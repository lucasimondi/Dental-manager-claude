// PDF-APP / ANDROID-DOCUMENTI-1 (PO 2026-12-07): ponte con l'APK «Poliedra PDF» (android/pdf).
// L'APK inietta l'oggetto `PoliedraPdf` solo nella pagina di https://personal.poliedrasoft.it (frame principale).
// Pagina → APK: { tipo: 'pronto' } · { tipo: 'condividi', files, titolo } · { tipo: 'salva', file }.
// APK → pagina: { tipo: 'file', files: [{ nome, mime, dati(base64) }] } · { tipo: 'errore', testo }.
// Nella WebView non esistono navigator.share né i download: dentro l'APK li fa l'app nativa.
// POLIEDRA-PDF-PRO fase 1 — Pagina → APK: { tipo: 'capacita' } · { tipo: 'scansiona' } · { tipo: 'tema', scuro }.
// APK → pagina: { tipo: 'capacita', lista: ['scanner_google', …] } ·
// { tipo: 'scansione', files } (pagine JPEG già ritagliate da Google) | { annullata: true } | { errore: 'non_disponibile' }.
// Lo scanner di Google gira sul telefono: nessuna pagina esce dal telefono.
export const MAX_BYTES = 40 * 1024 * 1024; // = MAX_PDF_BYTES
export const MAX_FILES = 20;
export const MAX_PAGINE_SCAN = 30;
const MIME = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/;

export const ponte = (win = globalThis) => (win?.PoliedraPdf && typeof win.PoliedraPdf.postMessage === 'function' ? win.PoliedraPdf : null);

const daBase64 = (s) => {
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const nomePulito = (n) => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 120) || 'Documento';

const analizza = (dati) => { try { const m = typeof dati === 'string' ? JSON.parse(dati) : null; return m && typeof m === 'object' ? m : null; } catch { return null; } };
function comeFiles(lista, massimo) {
  const files = []; let totale = 0;
  for (const f of lista.slice(0, massimo)) {
    if (!f || !MIME.test(f.mime || '') || typeof f.dati !== 'string' || !f.dati) continue;
    let bytes; try { bytes = daBase64(f.dati); } catch { continue; }
    totale += bytes.length;
    if (totale > MAX_BYTES) return { errore: 'Il totale supera 40 MB.' };
    files.push(new File([bytes], nomePulito(f.nome), { type: f.mime }));
  }
  return files.length ? { files } : { errore: 'Si possono aprire solo PDF e foto.' };
}

/** Messaggio dall'APK → { files: File[] } | { errore } | null (messaggi sconosciuti o malformati ignorati). */
export function leggiMessaggio(dati) {
  const m = analizza(dati);
  if (!m) return null;
  if (m.tipo === 'errore') return { errore: String(m.testo || 'File non leggibile.').slice(0, 200) };
  if (m.tipo !== 'file' || !Array.isArray(m.files)) return null;
  return comeFiles(m.files, MAX_FILES);
}

/** Esito dello scanner di Google → { files } (segnati come già ritagliati) | { annullata: true } | { errore } | null. */
export function leggiScansione(dati) {
  const m = analizza(dati);
  if (!m || m.tipo !== 'scansione') return null;
  if (m.annullata === true) return { annullata: true };
  if (m.errore) return { errore: m.errore === 'non_disponibile' ? 'non_disponibile' : String(m.errore).slice(0, 200) };
  if (!Array.isArray(m.files)) return null;
  const r = comeFiles(m.files.filter((f) => /^image\/jpeg$/.test(f?.mime || '')), MAX_PAGINE_SCAN);
  // Google ha già trovato il foglio, raddrizzato e tolto le ombre: lo scanner non rifà la prospettiva.
  r.files?.forEach((f) => { f.giaRitagliata = true; });
  return r;
}

/* ---------- un solo ascoltatore per ponte: file, capacità, scansioni ---------- */
const stati = new WeakMap();
function statoPonte(p) {
  let s = stati.get(p);
  if (s) return s;
  s = { capacita: null, chiesta: false, attese: [], scansione: null, gestori: new Set() };
  stati.set(p, s);
  p.onmessage = (e) => {
    const dati = e?.data, m = analizza(dati);
    if (m?.tipo === 'capacita') {
      s.capacita = Array.isArray(m.lista) ? m.lista.filter((x) => typeof x === 'string') : [];
      s.attese.splice(0).forEach((fine) => fine(s.capacita));
    } else if (m?.tipo === 'scansione') {
      const fine = s.scansione; s.scansione = null;
      fine?.(leggiScansione(dati) || { errore: 'Scansione non leggibile.' });
    } else {
      const r = leggiMessaggio(dati);
      if (r) s.gestori.forEach((g) => (r.files ? g.onFiles(r.files) : g.onErrore?.(r.errore)));
    }
  };
  return s;
}

/** Cosa sa fare l'APK (['scanner_google', 'fotocamera', …]); [] fuori dall'APK o se non risponde in tempo. */
export function capacita(win = globalThis, attesaMs = 1500) {
  const p = ponte(win);
  if (!p) return Promise.resolve([]);
  const s = statoPonte(p);
  if (s.capacita) return Promise.resolve(s.capacita);
  return new Promise((fine) => {
    const t = setTimeout(() => { s.attese = s.attese.filter((x) => x !== chiudi); fine([]); }, attesaMs);
    const chiudi = (l) => { clearTimeout(t); fine(l); };
    s.attese.push(chiudi);
    if (!s.chiesta) { s.chiesta = true; p.postMessage(JSON.stringify({ tipo: 'capacita' })); }
  });
}

/** Apre lo scanner documenti di Google dell'APK. → { files } | { annullata: true } | { errore } */
export function scansionaNativo(win = globalThis) {
  const p = ponte(win);
  if (!p) return Promise.resolve({ errore: 'non_disponibile' });
  const s = statoPonte(p);
  return new Promise((fine) => {
    s.scansione?.({ annullata: true });
    s.scansione = fine;
    p.postMessage(JSON.stringify({ tipo: 'scansiona' }));
  });
}

/**
 * Scanner di Google se l'APK lo offre. true = gestito (pagine arrivate a onFiles, oppure annullato o errore
 * mostrato); false = non c'è: chi chiama usa la sua fotocamera (Fotocamera.jsx) come prima.
 */
export async function scansionaConGoogle({ onFiles, onErrore }, win = globalThis) {
  if (!ponte(win)) return false;
  if (!(await capacita(win)).includes('scanner_google')) return false;
  const r = await scansionaNativo(win);
  if (r.files) { onFiles(r.files); return true; }
  if (r.annullata) return true;
  if (r.errore === 'non_disponibile') return false;
  onErrore?.(r.errore);
  return true;
}

/**
 * All'avvio, solo dentro l'APK: classe pp-apk sul body e niente viewport-fit=cover (la barra dell'ora la
 * lascia già fuori l'app nativa: env(safe-area-inset-top) non si somma una seconda volta); il tema chiaro o
 * scuro della pagina va all'app, che colora sotto le barre; si chiede subito cosa sa fare l'APK.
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
  void capacita(win);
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
  const p = ponte(win);
  if (!p) return () => {};
  const gestore = { onFiles, onErrore };
  statoPonte(p).gestori.add(gestore);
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
  return () => { statoPonte(p).gestori.delete(gestore); delete win.__poliedraSalva; };
}
