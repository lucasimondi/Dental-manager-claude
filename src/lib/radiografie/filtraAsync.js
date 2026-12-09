// RADIOGRAFIE: applica i filtri in un Web Worker; dove non c'è (o si rompe), nel thread principale.
import { applicaFiltri } from './filtri.js';

let worker = null; let rotto = false; let ultimo = 0;
const attese = new Map();

function prendiWorker() {
  if (rotto || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./filtriWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const a = attese.get(e.data.id); if (!a) return; attese.delete(e.data.id); a.ok(new Uint8ClampedArray(e.data.buf)); };
    worker.onerror = () => { rotto = true; worker = null; for (const a of attese.values()) a.no(new Error('worker')); attese.clear(); };
  } catch { rotto = true; worker = null; }
  return worker;
}

/**
 * Restituisce i pixel filtrati. Con il worker il buffer passato viene trasferito (non riusarlo):
 * usa sempre l'array restituito. Se il worker si rompe la promessa fallisce e il chiamante rifà il
 * calcolo, che da lì in poi avviene nel thread principale.
 */
export function filtraPixel(rgba, w, h, opz) {
  const wk = prendiWorker();
  if (!wk) { applicaFiltri(rgba, w, h, opz); return Promise.resolve(rgba); }
  return new Promise((ok, no) => {
    const id = ++ultimo; attese.set(id, { ok, no });
    wk.postMessage({ id, buf: rgba.buffer, w, h, opz }, [rgba.buffer]);
  });
}
