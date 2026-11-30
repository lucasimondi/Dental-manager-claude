// CALL-LINK (PO 2026-11-30): un impegno con un link nelle note (Meet, Zoom, Teams, colloquio…)
// mostra un tasto per entrare nella call. Niente colonne nuove: il link resta nelle note.
const URL_RE = /https?:\/\/[^\s<>"')\]]+/i;

export function linkCall(...testi) {
  for (const t of testi) {
    const m = String(t || '').match(URL_RE);
    if (m) return m[0].replace(/[.,;:!?]+$/, '');
  }
  return null;
}

export const linkCallImpegno = (imp) => (imp ? linkCall(imp.note, imp.titolo) : null);
