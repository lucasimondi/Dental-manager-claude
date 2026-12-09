// RADIOGRAFIE: filtri di lettura della panoramica, sui pixel già finestrati (solo visualizzazione:
// il file originale non cambia). PO 2026-12-09: «la panoramica se nitida al punto giusto dà molte
// più informazioni». Come i software dei radiografici:
//  1. «Dettaglio» = contrasto locale adattivo (CLAHE): esalta smalto/dentina, canali, trabecole e
//     corticale anche dove la panoramica è scura o slavata, senza bruciare le zone chiare;
//  2. «Nitidezza» = maschera di contrasto su tre scale (bordi fini, strutture medie, forme), con
//     soglia antirumore sulla scala più fine e limite agli aloni.
// Funzioni pure, senza DOM, testabili. Lavorano sulla luminanza: i grigi restano grigi.

// Sfocatura a scatola separabile (media mobile) su un piano di valori, in posto. Raggio in pixel.
// Anche la passata verticale scorre per righe (somme per colonna): molto più veloce su immagini grandi.
function sfocaScatola(piano, w, h, r, tmp, col) {
  const d = 2 * r + 1; const inv = 1 / d;
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let x = -r; x <= r; x++) s += piano[o + (x < 0 ? 0 : x >= w ? w - 1 : x)];
    for (let x = 0; x < w; x++) {
      tmp[o + x] = s * inv;
      const xa = x + r + 1; const xb = x - r;
      s += piano[o + (xa >= w ? w - 1 : xa)] - piano[o + (xb < 0 ? 0 : xb)];
    }
  }
  col.fill(0);
  for (let k = -r; k <= r; k++) { const o = (k < 0 ? 0 : k >= h ? h - 1 : k) * w; for (let x = 0; x < w; x++) col[x] += tmp[o + x]; }
  for (let y = 0; y < h; y++) {
    const o = y * w; const ya = y + r + 1; const yb = y - r;
    const oa = (ya >= h ? h - 1 : ya) * w; const ob = (yb < 0 ? 0 : yb) * w;
    for (let x = 0; x < w; x++) { piano[o + x] = col[x] * inv; col[x] += tmp[oa + x] - tmp[ob + x]; }
  }
}
// Due passate di scatola ≈ gaussiana.
const sfoca = (piano, w, h, r, tmp, col) => { sfocaScatola(piano, w, h, r, tmp, col); sfocaScatola(piano, w, h, r, tmp, col); };

const luminanza = (rgba, n) => { const l = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) l[i] = (rgba[j] + rgba[j + 1] + rgba[j + 2]) / 3; return l; };
const sommaAiCanali = (rgba, delta, n) => { for (let i = 0, j = 0; i < n; i++, j += 4) { const d = delta[i]; rgba[j] += d; rgba[j + 1] += d; rgba[j + 2] += d; } };

/** Raggio della scala fine (circa 1/1000 del lato lungo, tra 1 e 4 px). */
export const raggioNitidezza = (w, h) => Math.max(1, Math.min(4, Math.round(Math.max(w, h) / 1000)));

/** Raggi delle tre scale della nitidezza: fine (bordi), media (radici, canali), ampia (forme). */
export function scaleNitidezza(w, h, fine = raggioNitidezza(w, h)) {
  const lato = Math.max(w, h);
  const media = Math.max(fine + 1, Math.min(12, Math.round(lato / 450)));
  const ampia = Math.max(media + 2, Math.min(40, Math.round(lato / 140)));
  return [fine, media, ampia];
}

/**
 * Nitidezza su tre scale, in posto su pixel RGBA. forza 0–100 (0 = nessun effetto).
 * raggio = raggio della scala fine (le altre ne derivano). Soglia antirumore sulla scala fine
 * (le variazioni di pochi livelli, cioè la grana, non vengono amplificate) e aloni limitati.
 */
export function applicaNitidezza(rgba, w, h, forza, raggio = raggioNitidezza(w, h)) {
  if (!(forza > 0) || w < 3 || h < 3) return rgba;
  const n = w * h; const f = Math.min(100, forza) / 100;
  const [r1, r2, r3] = scaleNitidezza(w, h, raggio);
  const guadagni = [3.2 * f, 1.6 * f, 0.6 * f];
  const soglia = 2.5; const s2 = soglia * soglia;
  const prec = luminanza(rgba, n); const corr = new Float32Array(n); const tmp = new Float32Array(n);
  const delta = new Float32Array(n); const col = new Float64Array(w);
  corr.set(prec);
  [r1, r2, r3].forEach((r, k) => {
    sfoca(corr, w, h, r, tmp, col);
    const g = guadagni[k];
    for (let i = 0; i < n; i++) {
      let d = prec[i] - corr[i];
      if (k === 0) d *= (d * d) / (d * d + s2); // soglia morbida antirumore
      delta[i] += g * d;
      prec[i] = corr[i];
    }
  });
  const lim = 70; // aloni al massimo ±70 livelli
  for (let i = 0; i < n; i++) delta[i] = delta[i] > lim ? lim : delta[i] < -lim ? -lim : delta[i];
  sommaAiCanali(rgba, delta, n);
  return rgba;
}

/**
 * Contrasto locale adattivo (CLAHE) sulla luminanza, in posto su pixel RGBA. forza 0–100.
 * L'immagine è divisa in riquadri (circa 8 sul lato lungo); ogni riquadro ha il suo istogramma
 * equalizzato con un tetto (niente rumore esploso nelle zone uniformi) e i riquadri si fondono
 * senza scalini (interpolazione bilineare). forza regola tetto e quanto dell'effetto si applica.
 */
export function applicaContrastoLocale(rgba, w, h, forza) {
  if (!(forza > 0) || w < 8 || h < 8) return rgba;
  const n = w * h; const f = Math.min(100, forza) / 100;
  const nx = Math.max(2, Math.round(8 * w / Math.max(w, h))); const ny = Math.max(2, Math.round(8 * h / Math.max(w, h)));
  const tw = w / nx; const th = h / ny;
  const luma = luminanza(rgba, n);
  const lut = new Float32Array(nx * ny * 256);
  const hist = new Float64Array(256);
  const tetto = 2 + 6 * f; // tetto dell'istogramma, in multipli della media
  for (let ty = 0; ty < ny; ty++) for (let tx = 0; tx < nx; tx++) {
    hist.fill(0);
    const x0 = Math.floor(tx * tw); const x1 = Math.floor((tx + 1) * tw); const y0 = Math.floor(ty * th); const y1 = Math.floor((ty + 1) * th);
    for (let y = y0; y < y1; y++) { const o = y * w; for (let x = x0; x < x1; x++) { const v = luma[o + x]; hist[v < 0 ? 0 : v > 255 ? 255 : v | 0] += 1; } }
    const tot = (x1 - x0) * (y1 - y0); const limite = Math.max(1, (tetto * tot) / 256);
    let eccesso = 0;
    for (let v = 0; v < 256; v++) if (hist[v] > limite) { eccesso += hist[v] - limite; hist[v] = limite; }
    const aggiunta = eccesso / 256;
    let cdf = 0; const base = (ty * nx + tx) * 256;
    for (let v = 0; v < 256; v++) { cdf += hist[v] + aggiunta; lut[base + v] = (cdf / tot) * 255; }
  }
  const delta = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const gy = Math.min(ny - 1, Math.max(0, (y + 0.5) / th - 0.5)); const ya = Math.floor(gy); const yb = Math.min(ny - 1, ya + 1); const fy = gy - ya;
    for (let x = 0; x < w; x++) {
      const gx = Math.min(nx - 1, Math.max(0, (x + 0.5) / tw - 0.5)); const xa = Math.floor(gx); const xb = Math.min(nx - 1, xa + 1); const fx = gx - xa;
      const i = y * w + x; const l = luma[i]; const v = l < 0 ? 0 : l > 255 ? 255 : l | 0;
      const a = lut[(ya * nx + xa) * 256 + v]; const b = lut[(ya * nx + xb) * 256 + v];
      const c = lut[(yb * nx + xa) * 256 + v]; const d = lut[(yb * nx + xb) * 256 + v];
      const eq = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
      delta[i] = (eq - l) * (0.4 + 0.6 * f);
    }
  }
  sommaAiCanali(rgba, delta, n);
  return rgba;
}

/** Valori di partenza del visore e delle anteprime DICOM. */
export const FILTRI_PREDEFINITI = { nitidezza: 50, dettaglio: 35 };

/** Prima il contrasto locale, poi la nitidezza (così i bordi si accentuano sul contrasto già corretto). */
export function applicaFiltri(rgba, w, h, { nitidezza = 0, dettaglio = 0 } = {}) {
  if (dettaglio > 0) applicaContrastoLocale(rgba, w, h, dettaglio);
  if (nitidezza > 0) applicaNitidezza(rgba, w, h, nitidezza);
  return rgba;
}
