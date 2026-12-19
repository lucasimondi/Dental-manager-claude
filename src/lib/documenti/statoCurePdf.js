/* STATO-CURE-PDF (PO 2026-12-15): due PDF da stampare o scaricare.
   1. buildStatoCurePdf: per il paziente. Gentile e chiaro: cure eseguite e da
      eseguire, quanto ha versato, quanto resta. Si può consegnare o mandare.
   2. buildSituazioneIncassiPdf: per uso interno (Isa). Tabella di tutti i
      piani aperti, con lo spazio per annotare l'esito della chiamata.
   Nessuna nuova formula: gli importi arrivano da get_saldi_aperti_studio
   (righe RPC) attraverso rigaDaPrendere / riepilogoDaPrendere. Qui le cifre
   sono solo impaginate. Colori: coordinato Pastello di Poliedra. */
import { jsPDF } from 'jspdf';
import { applyConfiguredSignature } from '../pdfSignature.js';
import { nomeFilePaziente, nomeFileDaNome } from './pdfLayout.js';
import { euroIt, totaliPreventivo } from './preventivoPdf.js';
import { rigaDaPrendere, riepilogoDaPrendere } from '../domain/daPrendere.js';

// Pastello (src/styles/pastelloTutto.css)
const INK = [30, 27, 46];
const TESTO2 = [91, 86, 112];
const TENUE = [133, 127, 156];
const PRI = [109, 85, 216];
const PRI_SCURO = [75, 54, 176];
const LILLA = [139, 124, 240];
const ROSA = [176, 69, 127];
const ROSA_CHIARO = [215, 127, 180];
const TINTA = [236, 230, 255];
const FONDO = [246, 242, 253];
const FONDO_ALT = [251, 248, 255];
const LINEA = [222, 216, 242];
const OK = [22, 163, 74];
const OK_FONDO = [234, 243, 222];
const ROSSO = [121, 31, 31];
const ROSSO_FONDO = [252, 235, 235];
const BIANCO = [255, 255, 255];

const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const isoOggi = () => new Date().toISOString().slice(0, 10);
const dataLunga = (iso) => { const [a, m, g] = String(iso || isoOggi()).slice(0, 10).split('-').map(Number); return `${g} ${MESI[(m || 1) - 1]} ${a}`; };
const dataBreve = (iso) => { if (!iso) return ''; const [a, m, g] = String(iso).slice(0, 10).split('-'); return `${g}/${m}/${a}`; };
const euro = (v) => euroIt(n(v)).replace(',00', '');
const nomeCompleto = (p) => [p?.nome, p?.cognome].filter(Boolean).join(' ').trim();
const pianoIdDi = (p) => p?.pianoId ?? p?.piano_id;
const pazienteIdDi = (p) => p?.pazienteId ?? p?.paziente_id;

function strumenti(doc, W) {
  const t = (s, x, y, o) => doc.text(String(s ?? ''), x, y, o);
  const col = (c) => doc.setTextColor(...c);
  const font = (stile, size) => { doc.setFont('helvetica', stile); doc.setFontSize(size); };
  const rett = (x, y, w, h, c, r = 0) => { doc.setFillColor(...c); if (r) doc.roundedRect(x, y, w, h, r, r, 'F'); else doc.rect(x, y, w, h, 'F'); };
  // Filo sfumato lilla → rosa (il gradiente di marca, usato una volta sola).
  const filo = (x, y, w, h = 1.2) => {
    const passi = 40;
    for (let i = 0; i < passi; i++) {
      const k = i / (passi - 1);
      doc.setFillColor(...LILLA.map((c, j) => Math.round(c + (ROSA_CHIARO[j] - c) * k)));
      doc.rect(x + (w / passi) * i, y, w / passi + 0.2, h, 'F');
    }
  };
  // Barra pagato / da saldare / da fare, proporzionale al totale del piano.
  const barra = (x, y, w, h, parti, totale) => {
    rett(x, y, w, h, TINTA, h / 2);
    let cx = x;
    parti.forEach(([valore, colore]) => {
      if (!(valore > 0) || !(totale > 0)) return;
      const lw = Math.max(1.5, (Math.min(valore, totale) / totale) * w);
      doc.setFillColor(...colore);
      doc.rect(cx, y, Math.min(lw, x + w - cx), h, 'F');
      cx += lw;
    });
  };
  return { t, col, font, rett, filo, barra, W };
}

function intestazioneStudio(doc, k, si, M, titoloDestra) {
  const { t, col, font, filo, W } = k;
  let y = 17;
  font('bold', 15); col(PRI_SCURO); t(si.nome || 'Studio', M, y);
  font('normal', 8.5); col(TESTO2);
  const riga2 = [si.spec, si.iscr].filter(Boolean).join('  ·  ');
  if (riga2) { y += 5; t(riga2, M, y, { maxWidth: W - M * 2 - 60 }); }
  const contatti = [si.tel && `Tel. ${si.tel}`, si.email].filter(Boolean).join('  ·  ');
  if (contatti) { y += 4.4; t(contatti, M, y); }
  if (titoloDestra) { font('normal', 8.5); col(TENUE); t(titoloDestra, W - M, 17, { align: 'right' }); }
  y += 5;
  filo(M, y, W - M * 2, 0.9);
  return y + 10;
}

function piede(doc, k, si, M, H, etichetta) {
  const { t, col, font, W } = k;
  const testo = [si.addr1, si.addr2, si.tel && `Tel. ${si.tel}`, si.email].filter(Boolean).join('  ·  ');
  const pagine = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pagine; p++) {
    doc.setPage(p);
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.3); doc.line(M, H - 13, W - M, H - 13);
    font('normal', 7.2); col(TENUE);
    t(testo, M, H - 8.5, { maxWidth: W - M * 2 - 40 });
    t(`${etichetta}${pagine > 1 ? `  ·  pagina ${p} di ${pagine}` : ''}`, W - M, H - 8.5, { align: 'right' });
  }
}

/** I piani aperti del paziente con le loro righe RPC, nell'ordine dei piani. */
function pianiDelPaziente(pazienteId, rows, plans) {
  const planById = new Map((plans || []).map((p) => [String(p.id), p]));
  return (rows || [])
    .filter((r) => String(pazienteIdDi(r)) === String(pazienteId))
    .map((r) => ({ row: r, plan: planById.get(String(r.piano_id)), riga: rigaDaPrendere(r, planById.get(String(r.piano_id))) }))
    .sort((a, b) => String(a.row.data || '').localeCompare(String(b.row.data || '')));
}

/**
 * Stato delle cure per il paziente (da Incassi o dalla scheda paziente).
 * buildStatoCurePdf({ si, paziente, rows, plans, payments, data? }) -> { dataUrl, filename, titolo, tipoDoc }
 * rows: righe di get_saldi_aperti_studio (si usano solo quelle del paziente).
 */
export function buildStatoCurePdf({ si = {}, paziente = {}, rows = [], plans = [], payments = [], data } = {}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 18, CW = W - M * 2, FONDO_PAG = H - 22;
  const k = strumenti(doc, W);
  const { t, col, font, rett, barra } = k;
  const isDentistico = !si?.vertical || si.vertical === 'dentistico';
  const piani = pianiDelPaziente(paziente.id, rows, plans);
  const nome = nomeCompleto(paziente) || 'Paziente';
  let y = intestazioneStudio(doc, k, si, M, `Aggiornato al ${dataLunga(data)}`);
  const spazio = (h) => { if (y + h > FONDO_PAG) { doc.addPage(); y = 22; return true; } return false; };

  font('bold', 21); col(INK); t('Il suo percorso di cura', M, y + 2); y += 12;
  font('normal', 11); col(INK); t(`Gentile ${nome},`, M, y); y += 6.5;
  font('normal', 10); col(TESTO2);
  const intro = doc.splitTextToSize('le riassumiamo a che punto sono le sue cure e la situazione dei pagamenti, così ha tutto chiaro in un unico foglio. Se qualcosa non le torna o ha domande, ci chiami pure: siamo a sua disposizione.', CW);
  intro.forEach((r) => { t(r, M, y); y += 5; });
  y += 5;

  // ── Riepilogo: tre cifre, quella da saldare in evidenza ──
  const tot = piani.reduce((s, p) => s + p.riga.totale, 0);
  const versato = piani.reduce((s, p) => s + p.riga.pagato, 0);
  const resta = piani.reduce((s, p) => s + Math.max(0, p.riga.saldo), 0);
  const ora = piani.reduce((s, p) => s + p.riga.daPrendere, 0);
  const hR = 30;
  rett(M, y, CW, hR, FONDO, 4);
  const c1 = M + 7, c2 = M + CW * 0.34, c3 = M + CW * 0.64;
  const cifra = (x, etichetta, valore, colore, sotto) => {
    font('normal', 8.5); col(TESTO2); t(etichetta, x, y + 9);
    font('bold', 17); col(colore); t(euro(valore), x, y + 18.5);
    if (sotto) { font('normal', 7.8); col(TENUE); t(sotto, x, y + 24.5, { maxWidth: CW * 0.3 }); }
  };
  cifra(c1, 'Valore delle cure', tot, INK, piani.length > 1 ? `${piani.length} piani di cura` : 'sconti già applicati');
  cifra(c2, 'Già versato', versato, PRI_SCURO, versato > 0 ? 'grazie' : null);
  rett(c3 - 4, y + 3, M + CW - c3 + 1, hR - 6, BIANCO, 3);
  cifra(c3, 'Resta da saldare', resta, resta > 0 ? ROSA : OK, ora > 0 ? `di cui ${euro(ora)} per le cure già eseguite` : resta > 0 ? 'alle prossime sedute' : 'tutto in regola');
  y += hR + 9;

  // ── Un blocco per ogni piano di cura ──
  piani.forEach(({ plan, riga }, ip) => {
    const voci = Array.isArray(plan?.voci) ? plan.voci : [];
    const fatte = voci.filter((v) => v?.eseguita);
    const daFare = voci.filter((v) => !v?.eseguita);
    spazio(42);
    font('bold', 13); col(INK);
    t(riga.titolo || plan?.titolo || 'Piano di cura', M, y, { maxWidth: CW - 45 });
    font('normal', 8.5); col(TENUE);
    if (voci.length) t(`${fatte.length} di ${voci.length} cure eseguite`, W - M, y, { align: 'right' });
    y += 4.5;
    barra(M, y, CW, 3.2, [[riga.pagato, PRI], [riga.daPrendere, ROSA_CHIARO]], riga.totale);
    y += 7.5;

    const lista = (titolo, elenco, eseguite) => {
      if (!elenco.length) return;
      spazio(14);
      font('bold', 9); col(eseguite ? OK : PRI_SCURO); t(titolo, M, y); y += 5;
      elenco.forEach((v) => {
        font('normal', 9.5);
        const testo = [v.prestazione, isDentistico && v.dente ? `dente ${v.dente}` : null].filter(Boolean).join(' · ');
        const righe = doc.splitTextToSize(testo, CW - 52);
        const h = Math.max(6.4, righe.length * 4.4 + 2);
        if (spazio(h + 2)) { font('bold', 9); col(TENUE); t(`${titolo} (continua)`, M, y); y += 5; }
        if (eseguite) { doc.setFillColor(...OK); doc.circle(M + 1.6, y - 1.2, 1.3, 'F'); }
        else { doc.setDrawColor(...LILLA); doc.setLineWidth(0.45); doc.circle(M + 1.6, y - 1.2, 1.25, 'S'); }
        font('normal', 9.5); col(INK);
        righe.forEach((r, i) => t(r, M + 6, y + i * 4.4));
        font('normal', 8.3); col(TENUE);
        if (eseguite && v.dataEsec) t(dataBreve(v.dataEsec), W - M - 30, y, { align: 'right' });
        font('normal', 9.5); col(eseguite ? INK : TESTO2);
        t(euro(v.prezzo), W - M, y, { align: 'right' });
        y += h;
      });
      y += 2;
    };
    lista('Già eseguite', fatte, true);
    lista('Da eseguire', daFare, false);

    // Totali del piano: sconto (se c'è), totale, versato, resta.
    const { scontato } = totaliPreventivo(plan || {});
    const righeTot = [
      scontato > 0 && ['Sconto a lei riservato', `- ${euro(scontato)}`, OK],
      ['Totale del piano', euro(riga.totale), INK, true],
      riga.pagato > 0 && ['Già versato', `- ${euro(riga.pagato)}`, PRI_SCURO],
      ['Resta da saldare', euro(Math.max(0, riga.saldo)), riga.saldo > 0 ? ROSA : OK, true],
    ].filter(Boolean);
    spazio(righeTot.length * 6 + 6);
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.3); doc.line(W - M - 78, y, W - M, y); y += 5.5;
    righeTot.forEach(([et, val, colore, forte]) => {
      font(forte ? 'bold' : 'normal', forte ? 10 : 9.3); col(forte ? INK : TESTO2); t(et, W - M - 78, y);
      col(colore); t(val, W - M, y, { align: 'right' });
      y += 6;
    });
    if (riga.acconto > 0) { font('normal', 8.3); col(TENUE); t(`Ha un acconto di ${euro(riga.acconto)} che verrà scalato dalle prossime cure.`, W - M, y, { align: 'right' }); y += 5.5; }
    y += ip < piani.length - 1 ? 7 : 4;
  });

  if (!piani.length) {
    rett(M, y, CW, 16, OK_FONDO, 4);
    font('bold', 10.5); col(OK); t('Non ci sono saldi aperti: è tutto in regola. Grazie!', M + 7, y + 10);
    y += 24;
  }

  // ── I versamenti ricevuti ──
  const idPiani = new Set(piani.map((p) => String(p.row.piano_id)));
  const versamenti = (payments || [])
    .filter((p) => String(pazienteIdDi(p)) === String(paziente.id) && idPiani.has(String(pianoIdDi(p))) && String(p.stato || 'pagato').toLowerCase() === 'pagato')
    .sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
  if (versamenti.length) {
    spazio(16 + versamenti.length * 5.6);
    font('bold', 11); col(INK); t('I suoi versamenti', M, y); y += 6;
    versamenti.forEach((p, i) => {
      spazio(6);
      if (i % 2 === 0) rett(M, y - 4, CW, 5.8, FONDO_ALT);
      font('normal', 9.2); col(TESTO2); t(dataBreve(p.data), M + 3, y);
      col(INK); t(p.metodo || 'Pagamento', M + 30, y);
      font('bold', 9.2); col(PRI_SCURO); t(euro(p.importo), W - M - 3, y, { align: 'right' });
      y += 5.8;
    });
    y += 6;
  }

  // ── Testo libero dello studio (Impostazioni › Testi PDF), poi saluto ──
  const testoFondo = doc.splitTextToSize(String(si?.documenti_settings?.testo_fondo_stato_cure || '').trim(), CW);
  if (testoFondo.length && testoFondo[0]) {
    spazio(testoFondo.length * 5 + 6);
    font('normal', 10); col(TESTO2);
    testoFondo.forEach((r) => { t(r, M, y); y += 5; });
    y += 5;
  }
  spazio(si.firma_b64 ? 26 : 14);
  font('normal', 10); col(TESTO2);
  t('Grazie per la fiducia. A presto,', M, y); y += 6;
  font('bold', 10.5); col(INK); t(si.nome || 'Lo studio', M, y);
  applyConfiguredSignature(doc, si.firma_b64, W - M - 55, y - 14, 55, 22);

  piede(doc, k, si, M, H, 'Stato delle cure');
  return {
    dataUrl: doc.output('datauristring'),
    filename: nomeFilePaziente(paziente).replace(/\.pdf$/, ' - stato delle cure.pdf'),
    titolo: `Stato delle cure · ${nome}`,
    tipoDoc: 'stato_cure',
  };
}

/**
 * Situazione incassi per uso interno: tutti i piani aperti in una tabella.
 * buildSituazioneIncassiPdf({ si, rows, plans, patients, data? }) -> { dataUrl, filename, titolo }
 */
export function buildSituazioneIncassiPdf({ si = {}, rows = [], plans = [], patients = [], data } = {}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const W = 297, H = 210, M = 12, CW = W - M * 2, FONDO_PAG = H - 18;
  const k = strumenti(doc, W);
  const { t, col, font, rett, barra } = k;
  const dati = riepilogoDaPrendere(rows, plans, { filtroPreventivi: 'tutti' });
  const planById = new Map((plans || []).map((p) => [String(p.id), p]));
  const pazById = new Map((patients || []).map((p) => [String(p.id), p]));
  const righe = (rows || [])
    .map((r) => rigaDaPrendere(r, planById.get(String(r.piano_id))))
    .sort((a, b) => b.daPrendere - a.daPrendere || b.saldo - a.saldo);
  const saldoTot = righe.reduce((s, r) => s + Math.max(0, r.saldo), 0);

  let y = intestazioneStudio(doc, k, si, M, `Uso interno  ·  ${dataLunga(data)}`);
  font('bold', 18); col(INK); t('Situazione incassi', M, y + 1);
  font('normal', 9); col(TESTO2); t(`${righe.length} piani aperti  ·  ${dati.totali.pazientiDaPrendere} pazienti con lavoro eseguito da saldare`, M, y + 7);
  y += 13;

  // ── Quattro cifre ──
  const kpi = [
    ['Da prendere ora', dati.totali.daPrendere, 'lavoro eseguito e non pagato', ROSSO, ROSSO_FONDO],
    ['Da incassare in tutto', saldoTot, 'saldo di tutti i piani aperti', INK, FONDO],
    ['Cure ancora da fare', dati.totali.daFare, 'preventivato, non eseguito né pagato', PRI_SCURO, FONDO],
    ['Acconti ricevuti', dati.totali.acconti, 'pagato oltre l’eseguito', OK, FONDO],
  ];
  const gap = 5, kw = (CW - gap * 3) / 4, kh = 22;
  kpi.forEach(([et, val, sotto, colore, fondo], i) => {
    const x = M + i * (kw + gap);
    rett(x, y, kw, kh, fondo, 3.5);
    font('normal', 8.3); col(TESTO2); t(et, x + 5, y + 7);
    font('bold', 16); col(colore); t(euro(val), x + 5, y + 15.3);
    font('normal', 7.3); col(TENUE); t(sotto, x + 5, y + 19.6, { maxWidth: kw - 8 });
  });
  y += kh + 8;

  // ── Tabella ──
  const colonne = [
    ['Paziente', 46, 'l'], ['Telefono', 27, 'l'], ['Piano', 49, 'l'], ['Cure', 13, 'c'],
    ['Totale', 21, 'r'], ['Pagato', 21, 'r'], ['Da prendere ora', 26, 'r'], ['Da fare', 20, 'r'], ['Giorni', 15, 'r'], ['Esito chiamata', 0, 'l'],
  ];
  const fisse = colonne.reduce((s, c) => s + c[1], 0);
  colonne[colonne.length - 1][1] = CW - fisse;
  const xs = []; colonne.reduce((x, c) => { xs.push(x); return x + c[1]; }, M);
  const cella = (i, testo, yy, opts = {}) => {
    const [, w, al] = colonne[i];
    const x = al === 'r' ? xs[i] + w - 2.5 : al === 'c' ? xs[i] + w / 2 : xs[i] + 2.5;
    t(testo, x, yy, { align: al === 'r' ? 'right' : al === 'c' ? 'center' : 'left', maxWidth: w - 4, ...opts });
  };
  const testata = () => {
    rett(M, y, CW, 8, PRI, 2);
    font('bold', 7.8); col(BIANCO);
    colonne.forEach((c, i) => cella(i, c[0], y + 5.3));
    y += 8;
  };
  testata();
  righe.forEach((r, i) => {
    const paz = pazById.get(String(r.pazienteId));
    const nome = paz ? `${paz.cognome || ''} ${paz.nome || ''}`.trim() : `Paziente #${r.pazienteId}`;
    font('normal', 8.6);
    const titolo = doc.splitTextToSize(String(r.titolo || ''), colonne[2][1] - 5).slice(0, 2);
    const h = Math.max(11, 6 + titolo.length * 3.8);
    if (y + h > FONDO_PAG - 12) { doc.addPage(); y = 16; testata(); }
    if (i % 2 === 1) rett(M, y, CW, h, FONDO_ALT);
    if (r.daPrendere > 0) rett(M, y, 1.1, h, ROSA);
    const b = y + 5.2;
    font('bold', 8.8); col(INK); cella(0, nome, b);
    font('normal', 8.3); col(TESTO2); cella(1, paz?.telefono || '—', b);
    font('normal', 8.6); col(INK); titolo.forEach((riga, j) => t(riga, xs[2] + 2.5, b + j * 3.8));
    font('normal', 8.3); col(TESTO2); cella(3, r.cure ? `${r.cure.fatte}/${r.cure.totali}` : '—', b);
    col(INK); cella(4, euro(r.totale), b);
    col(TESTO2); cella(5, euro(r.pagato), b);
    if (r.daPrendere > 0) { font('bold', 9.2); col(ROSSO); cella(6, euro(r.daPrendere), b); }
    else { font('normal', 8.3); col(TENUE); cella(6, '—', b); }
    font('normal', 8.3); col(r.daFare > 0 ? PRI_SCURO : TENUE); cella(7, r.daFare > 0 ? euro(r.daFare) : '—', b);
    col(r.attesa ? ROSA : TESTO2); cella(8, String(r.giorni), b);
    // barra sottile sotto il piano: pagato / da prendere / da fare
    barra(xs[2] + 2.5, y + h - 3, colonne[2][1] - 6, 1.4, [[r.pagato, PRI], [r.daPrendere, ROSA_CHIARO]], r.totale);
    // riga per scrivere a mano
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.25);
    doc.line(xs[9] + 2.5, y + h - 2.5, M + CW - 2.5, y + h - 2.5);
    y += h;
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.2); doc.line(M, y, M + CW, y);
  });

  // Totali
  if (y + 12 > FONDO_PAG) { doc.addPage(); y = 16; }
  rett(M, y + 1.5, CW, 9, TINTA, 2);
  const b = y + 7.3;
  font('bold', 8.8); col(INK); cella(0, 'Totale', b);
  font('normal', 8.3); col(TESTO2); cella(2, `${righe.length} piani`, b);
  font('bold', 8.6); col(INK); cella(4, euro(righe.reduce((s, r) => s + r.totale, 0)), b);
  cella(5, euro(righe.reduce((s, r) => s + r.pagato, 0)), b);
  col(ROSSO); cella(6, euro(dati.totali.daPrendere), b);
  col(PRI_SCURO); cella(7, euro(dati.totali.daFare), b);
  y += 16;

  if (y + 8 < FONDO_PAG) {
    font('normal', 7.6); col(TENUE);
    t('Da prendere ora = cure già eseguite e non ancora pagate. Da fare = cure preventivate non ancora eseguite e non pagate. Giorni = da quanto è aperto il piano (in rosa oltre 30). Importi da Poliedra, sconti già ripartiti.', M, y, { maxWidth: CW });
  }

  const notaInterna = String(si?.documenti_settings?.testo_fondo_situazione_incassi || '').trim();
  if (notaInterna) {
    font('normal', 9.5);
    const righeNota = doc.splitTextToSize(notaInterna, CW);
    y += 8;
    if (y + righeNota.length * 4.6 > FONDO_PAG) { doc.addPage(); y = 18; }
    col(INK); righeNota.forEach((r) => { t(r, M, y); y += 4.6; });
  }

  piede(doc, k, si, M, H, 'Situazione incassi  ·  uso interno');
  return {
    dataUrl: doc.output('datauristring'),
    filename: nomeFileDaNome(`Situazione incassi ${dataBreve(data || isoOggi()).replace(/\//g, '-')}`),
    titolo: 'Situazione incassi',
  };
}
