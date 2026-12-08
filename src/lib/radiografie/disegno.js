// RADIOGRAFIE: disegno delle misure e delle sagome su un canvas 2D.
// v = { s, ox, oy } trasforma i punti dell'immagine in punti del canvas; k = scala di linee e testo.
import { COLORI, angoloGradi, dist, etichettaLunghezza, fmtNum, larghezzaPx, lunghezzaFiguraMm, maniglie, sagomaCorona, sagomaImpianto, sagomaPerno } from './geometria.js';

const aSchermo = (v) => (p) => ({ x: p.x * v.s + v.ox, y: p.y * v.s + v.oy });

function poligono(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

function etichetta(ctx, testo, x, y, colore, k) {
  if (!testo) return;
  ctx.font = `700 ${13 * k}px system-ui, -apple-system, Segoe UI, sans-serif`;
  const w = ctx.measureText(testo).width;
  const h = 18 * k;
  ctx.fillStyle = 'rgba(15,23,42,0.82)';
  const r = 5 * k;
  const bx = x - w / 2 - 6 * k; const by = y - h / 2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, w + 12 * k, h, r); else ctx.rect(bx, by, w + 12 * k, h);
  ctx.fill();
  ctx.fillStyle = colore;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(testo, x, y + 0.5 * k);
}

function linea(ctx, a, b, colore, k, tratteggio) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 4 * k;
  if (tratteggio) ctx.setLineDash([8 * k, 6 * k]);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = colore; ctx.lineWidth = 2 * k;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.restore();
}

function stanghetta(ctx, p, dir, colore, k) {
  const l = 7 * k;
  linea(ctx, { x: p.x - dir.y * l, y: p.y + dir.x * l }, { x: p.x + dir.y * l, y: p.y - dir.x * l }, colore, k);
}

function sagoma(ctx, pts, colore, k, riempi = 0.28) {
  ctx.save();
  poligono(ctx, pts);
  ctx.globalAlpha = riempi; ctx.fillStyle = colore; ctx.fill();
  ctx.globalAlpha = 1; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3.5 * k; ctx.stroke();
  ctx.strokeStyle = colore; ctx.lineWidth = 1.8 * k; ctx.stroke();
  ctx.restore();
}

export function disegnaFigura(ctx, f, v, { mmPerPx, k = 1, selezionata = false } = {}) {
  const S = aSchermo(v);
  const colore = COLORI[f.tipo] || '#fff';
  if (f.tipo === 'matita') {
    const pts = (f.punti || []).map(S);
    if (pts.length < 2) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [c, w] of [['rgba(0,0,0,0.5)', 4.5], [selezionata ? '#fff' : colore, 2.5]]) {
      ctx.strokeStyle = c; ctx.lineWidth = w * k; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (f.tipo === 'testo') {
    const p = S(f.a);
    etichetta(ctx, f.testo, p.x, p.y, selezionata ? '#facc15' : colore, k * 1.1);
    return;
  }
  const a = S(f.a); const b = S(f.b);
  const len = dist(a, b) || 1;
  const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const lenImg = dist(f.a, f.b);
  if (f.tipo === 'righello' || f.tipo === 'calibra') {
    linea(ctx, a, b, colore, k, f.tipo === 'calibra');
    stanghetta(ctx, a, dir, colore, k); stanghetta(ctx, b, dir, colore, k);
    const testo = f.tipo === 'calibra' ? `Calibrazione ${f.mmNoti ? `${fmtNum(f.mmNoti)} mm` : ''}`.trim() : etichettaLunghezza(lenImg, mmPerPx);
    const off = 16 * k;
    etichetta(ctx, testo, (a.x + b.x) / 2 - dir.y * off, (a.y + b.y) / 2 + dir.x * off, colore, k);
  } else if (f.tipo === 'angolo') {
    linea(ctx, a, b, colore, k);
    if (f.c) {
      const c = S(f.c);
      linea(ctx, b, c, colore, k);
      const g = angoloGradi(f.a, f.b, f.c);
      const a1 = Math.atan2(a.y - b.y, a.x - b.x); const a2 = Math.atan2(c.y - b.y, c.x - b.x);
      let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      ctx.save(); ctx.strokeStyle = colore; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.arc(b.x, b.y, 22 * k, a1, a1 + d, d < 0); ctx.stroke(); ctx.restore();
      const m = a1 + d / 2;
      etichetta(ctx, `${g.toFixed(1).replace('.', ',')}°`, b.x + Math.cos(m) * 42 * k, b.y + Math.sin(m) * 42 * k, colore, k);
    }
  } else {
    const w = larghezzaPx(f, mmPerPx) * v.s;
    let testo = '';
    if (f.tipo === 'impianto') {
      const passo = mmPerPx > 0 ? (0.8 / mmPerPx) * v.s : len / 12;
      const { contorno, spire, piattaforma } = sagomaImpianto(a, b, w, passo);
      sagoma(ctx, contorno, colore, k);
      ctx.save(); ctx.strokeStyle = colore; ctx.lineWidth = 1.2 * k; ctx.globalAlpha = 0.9;
      for (const [p, q] of spire) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
      ctx.restore();
      linea(ctx, piattaforma[0], piattaforma[1], colore, k);
      testo = `Ø ${fmtNum(f.larghezzaMm)} × ${fmtNum(lunghezzaFiguraMm(f, mmPerPx))}`;
    } else if (f.tipo === 'corona') {
      const { contorno } = sagomaCorona(a, b, w);
      sagoma(ctx, contorno, colore, k, 0.32);
      testo = `${fmtNum(f.larghezzaMm)} × ${fmtNum(lunghezzaFiguraMm(f, mmPerPx))}`;
    } else if (f.tipo === 'perno') {
      const { contorno, testa } = sagomaPerno(a, b, w);
      sagoma(ctx, testa, colore, k, 0.18);
      sagoma(ctx, contorno, colore, k, 0.45);
      testo = `Ø ${fmtNum(f.larghezzaMm)} × ${fmtNum(lunghezzaFiguraMm(f, mmPerPx))}`;
    }
    if (f.dente) testo = `${f.dente} · ${testo}`;
    const off = w / 2 + 18 * k;
    etichetta(ctx, testo, (a.x + b.x) / 2 - dir.y * off, (a.y + b.y) / 2 + dir.x * off, colore, k);
  }
  if (selezionata) {
    ctx.save();
    for (const [, p] of maniglie(f)) {
      const q = S(p);
      ctx.beginPath(); ctx.arc(q.x, q.y, 9 * k, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
      ctx.lineWidth = 2.5 * k; ctx.strokeStyle = colore; ctx.stroke();
    }
    ctx.restore();
  }
}
