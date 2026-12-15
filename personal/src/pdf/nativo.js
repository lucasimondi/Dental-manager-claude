// PDF-APP / ANDROID-DOCUMENTI-1 (PO 2026-12-07): ponte con l'APK «Poliedra PDF» (android/pdf).
// L'APK inietta l'oggetto `PoliedraPdf` solo nella pagina di https://personal.poliedrasoft.it (frame principale).
// Pagina → APK: { tipo: 'pronto' } · { tipo: 'condividi', files, titolo } · { tipo: 'salva', file }.
// APK → pagina: { tipo: 'file', files: [{ nome, mime, dati(base64) }] } · { tipo: 'errore', testo }.
// Nella WebView non esistono navigator.share né i download: dentro l'APK li fa l'app nativa.
export const MAX_BYTES = 40 * 1024 * 1024; // = MAX_PDF_BYTES
export const MAX_FILES = 20;
const MIME = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/;

export const ponte = (win = globalThis) => (win?.PoliedraPdf && typeof win.PoliedraPdf.postMessage === 'function' ? win.PoliedraPdf : null);

const daBase64 = (s) => {
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const nomePulito = (n) => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 120) || 'Documento';

/** Messaggio dall'APK → { files: File[] } | { errore } | null (messaggi sconosciuti o malformati ignorati). */
export function leggiMessaggio(dati) {
  let m; try { m = typeof dati === 'string' ? JSON.parse(dati) : null; } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  if (m.tipo === 'errore') return { errore: String(m.testo || 'File non leggibile.').slice(0, 200) };
  if (m.tipo !== 'file' || !Array.isArray(m.files)) return null;
  const files = []; let totale = 0;
  for (const f of m.files.slice(0, MAX_FILES)) {
    if (!f || !MIME.test(f.mime || '') || typeof f.dati !== 'string' || !f.dati) continue;
    let bytes; try { bytes = daBase64(f.dati); } catch { continue; }
    totale += bytes.length;
    if (totale > MAX_BYTES) return { errore: 'Il totale supera 40 MB.' };
    files.push(new File([bytes], nomePulito(f.nome), { type: f.mime }));
  }
  return files.length ? { files } : { errore: 'Si possono aprire solo PDF e foto.' };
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
  p.onmessage = (e) => {
    const r = leggiMessaggio(e?.data);
    if (r?.files) onFiles(r.files); else if (r?.errore) onErrore?.(r.errore);
  };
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
  return () => { p.onmessage = null; delete win.__poliedraSalva; };
}
