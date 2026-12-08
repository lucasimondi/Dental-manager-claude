// RADIOGRAFIE: misure e sagome (impianti, corone, perni radicolari) in coordinate dell'immagine.
// Funzioni pure: niente DOM, testate in tests/radiografieGeometria.test.mjs.

export const STRUMENTI = ['sposta', 'righello', 'angolo', 'calibra', 'impianto', 'corona', 'perno', 'matita', 'testo'];

export const MISURE_IMPIANTO = {
  diametri: [3.0, 3.3, 3.5, 3.75, 4.0, 4.1, 4.3, 4.5, 4.8, 5.0, 5.5, 6.0],
  lunghezze: [6, 7, 8, 8.5, 9, 10, 11, 11.5, 12, 13, 14, 15, 16],
};
export const MISURE_PERNO = { diametri: [1.0, 1.2, 1.4, 1.5, 1.6, 1.8, 2.0], lunghezze: [8, 10, 12, 14, 16, 18, 20] };
export const MISURE_CORONA = { larghezze: [5, 6, 7, 8, 9, 10, 11, 12], altezze: [6, 7, 8, 9, 10, 11] };

// Misure di partenza di ogni sagoma: larghezza (diametro) e lunghezza in mm.
export const PREDEFINITI = {
  impianto: { larghezzaMm: 4.1, lunghezzaMm: 10 },
  corona: { larghezzaMm: 9, lunghezzaMm: 8 },
  perno: { larghezzaMm: 1.4, lunghezzaMm: 14 },
};

export const COLORI = { righello: '#facc15', angolo: '#fb923c', calibra: '#22d3ee', impianto: '#38bdf8', corona: '#fbbf24', perno: '#e879f9', matita: '#4ade80', testo: '#f8fafc' };

export const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

/** Lunghezza in mm se calibrata, altrimenti null. */
export const inMm = (px, mmPerPx) => (mmPerPx > 0 ? px * mmPerPx : null);

export function fmtMm(mm) {
  if (mm == null || !Number.isFinite(mm)) return '';
  return `${mm.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mm`;
}

/** Etichetta di una misura: mm se calibrata, altrimenti pixel. */
export const etichettaLunghezza = (px, mmPerPx) => (mmPerPx > 0 ? fmtMm(px * mmPerPx) : `${Math.round(px)} px`);

/** Calibrazione: una linea di `px` pixel corrisponde a `mm` millimetri. */
export function calibra(px, mm) {
  const v = Number(String(mm).replace(',', '.'));
  if (!(px > 0) || !(v > 0)) return null;
  return v / px;
}

/** Angolo in gradi (0–180) al vertice b tra i bracci b→a e b→c. */
export function angoloGradi(a, b, c) {
  const v1 = Math.atan2(a.y - b.y, a.x - b.x);
  const v2 = Math.atan2(c.y - b.y, c.x - b.x);
  let d = Math.abs(v1 - v2) * 180 / Math.PI;
  if (d > 180) d = 360 - d;
  return d;
}

/** Larghezza in pixel di una sagoma: dal diametro in mm se calibrata, altrimenti in proporzione alla lunghezza disegnata. */
export function larghezzaPx(f, mmPerPx) {
  if (mmPerPx > 0) return f.larghezzaMm / mmPerPx;
  const len = dist(f.a, f.b);
  return len * (f.larghezzaMm / (f.lunghezzaNominaleMm || f.lunghezzaMm || 10));
}

/** Lunghezza reale della sagoma in mm (calibrata) o la nominale scelta. */
export const lunghezzaFiguraMm = (f, mmPerPx) => (mmPerPx > 0 ? dist(f.a, f.b) * mmPerPx : (f.lunghezzaNominaleMm || f.lunghezzaMm || null));

/** Porta il punto b a `mm` di distanza da a, lungo la stessa direzione (per impostare la lunghezza scelta). */
export function conLunghezza(a, b, mm, mmPerPx) {
  if (!(mmPerPx > 0) || !(mm > 0)) return b;
  const len = dist(a, b) || 1;
  const k = (mm / mmPerPx) / len;
  const ux = len > 0.001 ? (b.x - a.x) : 0; const uy = len > 0.001 ? (b.y - a.y) : 1;
  return { x: a.x + ux * k, y: a.y + uy * k };
}

// Sistema locale della sagoma: origine in a, asse u verso b, asse v perpendicolare.
function sistema(a, b) {
  const len = dist(a, b) || 1;
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const v = { x: -u.y, y: u.x };
  const p = (t, s) => ({ x: a.x + u.x * t + v.x * s, y: a.y + u.y * t + v.y * s }); // t lungo l'asse (px), s di lato (px)
  return { len, u, v, p };
}

/**
 * Sagoma di un impianto: a = piattaforma (collo), b = apice.
 * Restituisce { contorno: [punti], spire: [[p,q]...], piattaforma: [p,q] }.
 */
export function sagomaImpianto(a, b, w, passoPx) {
  const { len, p } = sistema(a, b);
  const r = w / 2;
  const rApice = r * 0.72;
  const tCono = len * 0.72; // da qui si restringe verso l'apice
  const contorno = [];
  contorno.push(p(0, -r));
  contorno.push(p(tCono, -r));
  contorno.push(p(len - rApice * 0.6, -rApice));
  const passiArco = 8;
  for (let i = 0; i <= passiArco; i++) {
    const ang = -Math.PI / 2 + (Math.PI * i) / passiArco;
    contorno.push(p(len - rApice * 0.6 + Math.cos(ang) * rApice * 0.6, Math.sin(ang) * rApice));
  }
  contorno.push(p(len - rApice * 0.6, rApice));
  contorno.push(p(tCono, r));
  contorno.push(p(0, r));
  const spire = [];
  const passo = Math.max(passoPx || len / 12, 2);
  for (let t = passo * 0.8; t < len - rApice; t += passo) {
    const rr = t <= tCono ? r : r - (r - rApice) * ((t - tCono) / Math.max(1, len - rApice * 0.6 - tCono));
    spire.push([p(t, -rr * 1.12), p(t + passo * 0.5, -rr * 0.82)]);
    spire.push([p(t, rr * 1.12), p(t + passo * 0.5, rr * 0.82)]);
  }
  return { contorno, spire, piattaforma: [p(0, -r * 1.05), p(0, r * 1.05)] };
}

/** Sagoma di una corona: a = margine (base), b = punta occlusale/incisale. */
export function sagomaCorona(a, b, w) {
  const { len, p } = sistema(a, b);
  const r = w / 2;
  const pts = [];
  pts.push(p(0, -r * 0.78));
  // fianco bombato
  for (let i = 1; i <= 6; i++) { const t = (len * 0.75 * i) / 6; const s = r * (0.78 + 0.22 * Math.sin((Math.PI * i) / 7)); pts.push(p(t, -s)); }
  // superficie occlusale con due cuspidi
  const tTop = len * 0.86;
  pts.push(p(len * 0.94, -r * 0.62));
  pts.push(p(len, -r * 0.3));
  pts.push(p(tTop, 0));
  pts.push(p(len, r * 0.3));
  pts.push(p(len * 0.94, r * 0.62));
  for (let i = 6; i >= 1; i--) { const t = (len * 0.75 * i) / 6; const s = r * (0.78 + 0.22 * Math.sin((Math.PI * i) / 7)); pts.push(p(t, s)); }
  pts.push(p(0, r * 0.78));
  return { contorno: pts, margine: [p(0, -r * 0.78), p(0, r * 0.78)] };
}

/** Sagoma di un perno radicolare: a = estremità coronale, b = punta apicale. Conico, punta arrotondata. */
export function sagomaPerno(a, b, w) {
  const { len, p } = sistema(a, b);
  const r = w / 2;
  const rp = r * 0.5;
  const contorno = [p(0, -r), p(len - rp, -rp)];
  for (let i = 0; i <= 6; i++) { const ang = -Math.PI / 2 + (Math.PI * i) / 6; contorno.push(p(len - rp + Math.cos(ang) * rp, Math.sin(ang) * rp)); }
  contorno.push(p(len - rp, rp), p(0, r));
  // moncone/testa sopra l'estremità coronale
  const testa = [p(0, -r * 1.6), p(-r * 2.2, -r * 1.3), p(-r * 2.6, 0), p(-r * 2.2, r * 1.3), p(0, r * 1.6)];
  return { contorno, testa };
}

/** Distanza di un punto da un segmento. */
export function distanzaSegmento(q, a, b) {
  const dx = b.x - a.x; const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (!l2) return dist(q, a);
  let t = ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return dist(q, { x: a.x + t * dx, y: a.y + t * dy });
}

/** Punti di presa (maniglie) di una figura. */
export function maniglie(f) {
  if (f.tipo === 'matita' || f.tipo === 'testo') return [];
  if (f.tipo === 'angolo') return [['a', f.a], ['b', f.b], ['c', f.c]].filter(([, v]) => v);
  return [['a', f.a], ['b', f.b]];
}

/** Trova la figura sotto il punto q (in pixel immagine). tolleranza in pixel immagine. */
export function figuraSotto(figure, q, tolleranza, mmPerPx) {
  for (let i = figure.length - 1; i >= 0; i--) {
    const f = figure[i];
    if (f.tipo === 'matita') {
      for (let j = 1; j < (f.punti || []).length; j++) if (distanzaSegmento(q, f.punti[j - 1], f.punti[j]) <= tolleranza) return f;
      continue;
    }
    if (f.tipo === 'testo') { if (dist(q, f.a) <= tolleranza * 2.5) return f; continue; }
    if (f.tipo === 'angolo') {
      if (distanzaSegmento(q, f.a, f.b) <= tolleranza || (f.c && distanzaSegmento(q, f.b, f.c) <= tolleranza)) return f;
      continue;
    }
    const extra = ['impianto', 'corona', 'perno'].includes(f.tipo) ? larghezzaPx(f, mmPerPx) / 2 : 0;
    if (distanzaSegmento(q, f.a, f.b) <= tolleranza + extra) return f;
  }
  return null;
}

/** Sposta una figura di (dx, dy). */
export function trasla(f, dx, dy) {
  const m = (p) => (p ? { x: p.x + dx, y: p.y + dy } : p);
  return { ...f, a: m(f.a), b: m(f.b), c: m(f.c), punti: f.punti ? f.punti.map(m) : f.punti };
}

/** Descrizione breve di una figura per il pannello e l'elenco. */
export function descrivi(f, mmPerPx) {
  if (f.tipo === 'righello' || f.tipo === 'calibra') return `${f.tipo === 'calibra' ? 'Calibrazione' : 'Misura'} ${etichettaLunghezza(dist(f.a, f.b), mmPerPx)}`;
  if (f.tipo === 'angolo') return f.c ? `Angolo ${angoloGradi(f.a, f.b, f.c).toFixed(1).replace('.', ',')}°` : 'Angolo';
  if (f.tipo === 'impianto') return `Impianto Ø ${fmtNum(f.larghezzaMm)} × ${fmtNum(lunghezzaFiguraMm(f, mmPerPx))} mm${f.dente ? ` · dente ${f.dente}` : ''}`;
  if (f.tipo === 'corona') return `Corona ${fmtNum(f.larghezzaMm)} × ${fmtNum(lunghezzaFiguraMm(f, mmPerPx))} mm${f.dente ? ` · dente ${f.dente}` : ''}`;
  if (f.tipo === 'perno') return `Perno Ø ${fmtNum(f.larghezzaMm)} × ${fmtNum(lunghezzaFiguraMm(f, mmPerPx))} mm${f.dente ? ` · dente ${f.dente}` : ''}`;
  if (f.tipo === 'testo') return `Nota «${f.testo || ''}»`;
  return 'Disegno a mano';
}

export const fmtNum = (v) => (v == null || !Number.isFinite(v) ? '—' : (Math.round(v * 10) / 10).toLocaleString('it-IT'));

/** Disegni salvati: controllo e pulizia del file JSON (versione 1). */
export function normalizzaAnnotazioni(json) {
  const vuoto = { versione: 1, mmPerPx: null, fonteCalibrazione: null, figure: [] };
  if (!json || typeof json !== 'object') return vuoto;
  const punto = (p) => (p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null);
  const figure = (Array.isArray(json.figure) ? json.figure : []).map((f) => {
    if (!f || !STRUMENTI.includes(f.tipo) || f.tipo === 'sposta') return null;
    const out = { id: String(f.id || Math.random().toString(36).slice(2)), tipo: f.tipo };
    if (f.tipo === 'matita') { out.punti = (f.punti || []).map(punto).filter(Boolean); return out.punti.length > 1 ? out : null; }
    out.a = punto(f.a); if (!out.a) return null;
    if (f.tipo === 'testo') { out.testo = String(f.testo || '').slice(0, 200); return out.testo ? out : null; }
    out.b = punto(f.b); if (!out.b) return null;
    if (f.tipo === 'angolo') { out.c = punto(f.c); if (!out.c) return null; }
    if (['impianto', 'corona', 'perno'].includes(f.tipo)) {
      out.larghezzaMm = Number(f.larghezzaMm) > 0 ? Number(f.larghezzaMm) : PREDEFINITI[f.tipo].larghezzaMm;
      out.lunghezzaNominaleMm = Number(f.lunghezzaNominaleMm) > 0 ? Number(f.lunghezzaNominaleMm) : PREDEFINITI[f.tipo].lunghezzaMm;
      if (f.dente) out.dente = String(f.dente).slice(0, 10);
    }
    return out;
  }).filter(Boolean);
  return { versione: 1, mmPerPx: Number(json.mmPerPx) > 0 ? Number(json.mmPerPx) : null, fonteCalibrazione: json.fonteCalibrazione ? String(json.fonteCalibrazione).slice(0, 80) : null, figure };
}
