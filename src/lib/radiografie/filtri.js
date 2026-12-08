// RADIOGRAFIE: filtro di nitidezza (maschera di contrasto, «unsharp mask») sui pixel già finestrati.
// Le panoramiche grezze (anche i DICOM) escono morbide: i software dei radiografici applicano un
// filtro simile prima di mostrarle. Funzioni pure, senza DOM, testabili.

// Sfocatura a scatola separabile (media mobile) su un piano di valori, in posto. Raggio in pixel.
function sfocaScatola(piano, w, h, r, tmp) {
  const d = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let x = -r; x <= r; x++) s += piano[o + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[o + x] = s / d;
      s += piano[o + Math.min(w - 1, x + r + 1)] - piano[o + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      piano[y * w + x] = s / d;
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
}

/** Raggio adatto alla dimensione dell'immagine (circa 1/1000 del lato lungo, tra 1 e 4 px). */
export const raggioNitidezza = (w, h) => Math.max(1, Math.min(4, Math.round(Math.max(w, h) / 1000)));

/**
 * Applica la maschera di contrasto a pixel RGBA, in posto. forza 0–100 (0 = nessun effetto).
 * Lavora sulla luminanza e somma lo stesso dettaglio ai tre canali, così i grigi restano grigi.
 */
export function applicaNitidezza(rgba, w, h, forza, raggio = raggioNitidezza(w, h)) {
  if (!(forza > 0) || w < 3 || h < 3) return rgba;
  const n = w * h; const k = (forza / 100) * 2.2;
  const luma = new Float32Array(n); const sfoc = new Float32Array(n); const tmp = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) { const l = (rgba[j] + rgba[j + 1] + rgba[j + 2]) / 3; luma[i] = l; sfoc[i] = l; }
  // Due passate di scatola ≈ sfocatura gaussiana.
  sfocaScatola(sfoc, w, h, raggio, tmp);
  sfocaScatola(sfoc, w, h, raggio, tmp);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const dettaglio = (luma[i] - sfoc[i]) * k;
    rgba[j] += dettaglio; rgba[j + 1] += dettaglio; rgba[j + 2] += dettaglio;
  }
  return rgba;
}
