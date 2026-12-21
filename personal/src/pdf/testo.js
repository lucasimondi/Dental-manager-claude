// SCAN-HUB — «Estrai testo»: parte pura (testabile senza browser) del riconoscimento locale.
// righe ordinate dai blocchi di Tesseract (un paragrafo = righe consecutive, poi riga vuota).
export function testoDaBlocchi(blocks, fiduciaMin = 30) {
  const paragrafi = [];
  for (const b of blocks || []) for (const par of b.paragraphs || []) {
    const righe = (par.lines || []).map((l) => (l.words || []).filter((w) => (w.confidence ?? 100) >= fiduciaMin).map((w) => (w.text || '').trim()).filter(Boolean).join(' ')).filter(Boolean);
    if (righe.length) paragrafi.push(righe.join('\n'));
  }
  return paragrafi.join('\n\n');
}


// PDF-PRO fase 2 — ML Kit: parole con riquadro [x0, y0, x1, y1] in pixel dell'immagine inviata (= pixel del canvas).
export function paroleDaGoogle(pagina) {
  const out = [];
  for (const b of pagina?.blocchi || []) for (const r of b.righe || []) for (const w of r.parole || []) {
    const testo = (w.testo || '').trim();
    if (testo && w.box) { const [x0, y0, x1, y1] = w.box; if (x1 > x0 && y1 > y0) out.push({ testo, x0, y0, x1, y1 }); }
  }
  return out;
}
export const testoDaGoogle = (pagina) => (pagina?.blocchi || [])
  .map((b) => (b.righe || []).map((r) => (r.testo || '').trim()).filter(Boolean).join('\n')).filter(Boolean).join('\n\n');

