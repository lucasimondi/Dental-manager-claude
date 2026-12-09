// RADIOGRAFIE (PO 2026-12-08): visualizzatore a schermo intero della panoramica (foto o DICOM)
// con zoom, luminosità/contrasto, righello calibrato, angolo, sagome in scala di impianti,
// corone e perni radicolari, disegno a mano e note. Misure e disegni restano in un file JSON
// accanto alla radiografia, nell'archivio protetto del paziente: nessuna tabella nuova.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { applicaFinestra, DicomNonSupportato, leggiDicom } from '../lib/radiografie/dicom.js';
import { BUCKET_RX, eDicom, percorsoDisegni, percorsoRx } from '../lib/radiografie/archivio.js';
import { disegnaFigura } from '../lib/radiografie/disegno.js';
import { FILTRI_PREDEFINITI } from '../lib/radiografie/filtri.js';
import { filtraPixel } from '../lib/radiografie/filtraAsync.js';
import {
  COLORI, MISURE_CORONA, MISURE_IMPIANTO, MISURE_PERNO, PREDEFINITI, calibra, conLunghezza, descrivi, dist,
  figuraSotto, fmtNum, lunghezzaFiguraMm, maniglie, normalizzaAnnotazioni, trasla,
} from '../lib/radiografie/geometria.js';
import './RadiografiaViewer.css';

const STRUMENTI_UI = [
  { id: 'sposta', label: 'Sposta', icona: 'M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20' },
  { id: 'righello', label: 'Righello', icona: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2' },
  { id: 'angolo', label: 'Angolo', icona: 'M4 20h16M4 20L14 4M9 20a6 6 0 0 0-2-4.5' },
  { id: 'impianto', label: 'Impianto', icona: 'M8 3h8M9 3v4l-1 1h8l-1-1V3M8 9h8l-1 2H9zM9 12h6l-1 2h-4zM10 15h4l-.5 2h-3zM11 18h2l-1 3z' },
  { id: 'corona', label: 'Corona', icona: 'M5 20c0-4-1-7-1-10 0-3 2-6 4-6 1.5 0 2.5 1 4 1s2.5-1 4-1c2 0 4 3 4 6 0 3-1 6-1 10' },
  { id: 'perno', label: 'Perno', icona: 'M9 3h6v4H9zM10 7h4l-1 13-1 1-1-1z' },
  { id: 'matita', label: 'Matita', icona: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3' },
  { id: 'testo', label: 'Nota', icona: 'M4 6h16M12 6v14M8 20h8' },
  { id: 'calibra', label: 'Calibra', icona: 'M3 12h18M3 8v8M21 8v8M8 10v4M13 10v4' },
];

const Icona = ({ d, s = 20 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

const nuovoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function scaricaBlob(client, path) {
  const res = await client.storage.from(BUCKET_RX).download(path);
  if (res.error || !res.data) throw res.error || new Error('download');
  return res.data;
}

// Prepara la sorgente dell'immagine: valori DICOM (finestra regolabile) oppure pixel RGBA.
async function caricaSorgente(blob, nome) {
  if (eDicom(nome)) {
    const d = await leggiDicom(await blob.arrayBuffer());
    if (d.valori) return { tipo: 'dicom', ...d };
    if (d.rgba) return { tipo: 'rgba', larghezza: d.larghezza, altezza: d.altezza, rgba: d.rgba, mmPerPx: d.mmPerPx, fonteMm: d.fonteMm, info: d.info };
    const c = document.createElement('canvas'); c.width = d.larghezza; c.height = d.altezza;
    const x = c.getContext('2d'); x.drawImage(d.bitmap, 0, 0);
    const rgba = x.getImageData(0, 0, c.width, c.height).data;
    if (d.monochrome1) for (let i = 0; i < rgba.length; i += 4) { rgba[i] = 255 - rgba[i]; rgba[i + 1] = 255 - rgba[i + 1]; rgba[i + 2] = 255 - rgba[i + 2]; }
    return { tipo: 'rgba', larghezza: c.width, altezza: c.height, rgba, mmPerPx: d.mmPerPx, fonteMm: d.fonteMm, info: d.info };
  }
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
  return { tipo: 'rgba', larghezza: c.width, altezza: c.height, rgba: x.getImageData(0, 0, c.width, c.height).data, mmPerPx: null, fonteMm: null, info: null };
}

/** Pixel della sorgente con luminosità/contrasto/inverti (senza i filtri di nitidezza). */
function pixelRegolati(sorgente, reg) {
  const { larghezza: w, altezza: h } = sorgente;
  const img = new ImageData(w, h);
  if (sorgente.tipo === 'dicom') {
    const f = sorgente.finestra;
    const ampiezza = f.ampiezza * 2 ** (-reg.contrasto / 50);
    const centro = f.centro - (reg.luminosita / 100) * f.ampiezza * 0.5;
    applicaFinestra(sorgente.valori, { centro, ampiezza }, { inverti: reg.inverti, monochrome1: sorgente.monochrome1 }, img.data);
  } else {
    const cf = 2 ** (reg.contrasto / 50); const lum = reg.luminosita * 1.28;
    const lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) { let v = (i - 128) * cf + 128 + lum; if (reg.inverti) v = 255 - v; lut[i] = v; }
    const src = sorgente.rgba; const dst = img.data;
    for (let i = 0; i < src.length; i += 4) { dst[i] = lut[src[i]]; dst[i + 1] = lut[src[i + 1]]; dst[i + 2] = lut[src[i + 2]]; dst[i + 3] = 255; }
  }
  return img.data;
}

/** Mette i pixel sul canvas della dimensione dell'immagine. */
function mettiSulCanvas(rgba, sorgente, canvas) {
  const { larghezza: w, altezza: h } = sorgente;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  canvas.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
}

// Dettaglio = contrasto locale (CLAHE), Nitidezza = maschera di contrasto su tre scale (filtri.js).
const REG0 = { luminosita: 0, contrasto: 0, nitidezza: FILTRI_PREDEFINITI.nitidezza, dettaglio: FILTRI_PREDEFINITI.dettaglio, inverti: false };

// Telefono in verticale (≤719px di larghezza) o girato (orizzontale, ≤500px di altezza); altrimenti computer.
export const MQ_VERTICALE = '(max-width: 719px) and (orientation: portrait)';
export const MQ_ORIZZONTALE = '(orientation: landscape) and (max-height: 500px)';
export function layoutDa(match) {
  if (match(MQ_ORIZZONTALE)) return 'orizzontale';
  if (match(MQ_VERTICALE)) return 'verticale';
  return 'desktop';
}
function useLayoutVisore() {
  const leggi = () => (typeof window !== 'undefined' && window.matchMedia ? layoutDa((q) => window.matchMedia(q).matches) : 'desktop');
  const [l, setL] = useState(leggi);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const qs = [MQ_VERTICALE, MQ_ORIZZONTALE].map((q) => window.matchMedia(q));
    const h = () => setL(leggi());
    qs.forEach((q) => q.addEventListener?.('change', h));
    window.addEventListener('resize', h);
    return () => { qs.forEach((q) => q.removeEventListener?.('change', h)); window.removeEventListener('resize', h); };
  }, []);
  return l;
}

/** Tutto schermo del browser (dove esiste: Android, computer; non su iPhone in Safari). Mai un errore visibile. */
async function entraSchermoIntero(orizzontale) {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (orizzontale && screen.orientation?.lock) { await screen.orientation.lock('landscape'); return true; }
  } catch { /* non disponibile: resta il visore a tutta pagina */ }
  return false;
}
function esciSchermoIntero() {
  try { screen.orientation?.unlock?.(); } catch { /* niente */ }
  if (typeof document !== 'undefined' && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

// Gruppi della barra in basso sul telefono in verticale.
const GRUPPI = [
  { id: 'sposta', label: 'Sposta', strumenti: ['sposta'] },
  { id: 'misura', label: 'Misura', strumenti: ['righello', 'angolo', 'calibra'] },
  { id: 'protesi', label: 'Protesi', strumenti: ['impianto', 'corona', 'perno'] },
  { id: 'segna', label: 'Segna', strumenti: ['matita', 'testo'] },
];
export const gruppoDi = (strumento) => (GRUPPI.find((g) => g.strumenti.includes(strumento)) || GRUPPI[0]).id;
const ICONA_IMMAGINE = 'M4 7h10M18 7h2M4 17h4M12 17h8M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0';
const ICONA_SCHERMO = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
const ICONA_RIDUCI = 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5';
const iconaDi = (id) => (STRUMENTI_UI.find((s) => s.id === id) || STRUMENTI_UI[0]).icona;
const nomeDi = (id) => (STRUMENTI_UI.find((s) => s.id === id) || STRUMENTI_UI[0]).label;

export default function RadiografiaViewer({ patientId, file, client, onClose, onSalvato }) {
  const nome = file.name;
  const canvasRef = useRef(null);
  const contRef = useRef(null);
  const baseRef = useRef(null);
  const sorgenteRef = useRef(null);
  const vista = useRef({ s: 1, ox: 0, oy: 0 });
  const puntatori = useRef(new Map());
  const gesto = useRef(null);
  const [stato, setStato] = useState('carico');
  const [errore, setErrore] = useState('');
  const [strumento, setStrumento] = useState('sposta');
  const [doc, setDoc] = useState(normalizzaAnnotazioni(null));
  const storia = useRef([]);
  const [selId, setSelId] = useState(null);
  const [bozza, setBozza] = useState(null);
  // A tutto schermo sul telefono: niente dock, icona Poliedron o assistente sopra la panoramica.
  useEffect(() => {
    document.body.classList.add('pol-rx-aperto');
    return () => document.body.classList.remove('pol-rx-aperto');
  }, []);
  const [reg, setReg] = useState(REG0);
  const giroFiltri = useRef(0);
  const [filtrando, setFiltrando] = useState(false);
  const [pannello, setPannello] = useState(null); // 'immagine' | 'elenco' | null
  const [modificato, setModificato] = useState(false);
  const [salvo, setSalvo] = useState('');
  const [misure, setMisure] = useState({ impianto: { ...PREDEFINITI.impianto }, corona: { ...PREDEFINITI.corona }, perno: { ...PREDEFINITI.perno } });
  const [info, setInfo] = useState(null);
  const [, ridisegna] = useState(0);
  const mmPerPx = doc.mmPerPx;
  // TELEFONO (PO 2026-12-09): in verticale barra a gruppi in basso e fogli dal basso; girato in
  // orizzontale tutto schermo con comandi a scomparsa ai bordi. Il computer resta com'era.
  const layout = useLayoutVisore();
  const telefono = layout !== 'desktop';
  const [nascosti, setNascosti] = useState(false);
  const [menuAltro, setMenuAltro] = useState(false);
  const ultimoDelGruppo = useRef({ misura: 'righello', protesi: 'impianto', segna: 'matita' });
  const adattata = useRef(0); // scala di «Adatta»: per lo zoom mostrato e per riadattare quando si gira il telefono
  const dimensioni = useRef(null);
  const vistaAuto = useRef(true);
  const layoutRef = useRef(layout); layoutRef.current = layout;
  const miniRef = useRef(null);
  const [schermoIntero, setSchermoIntero] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  const tentatoSchermo = useRef(false);
  const [suggerimento, setSuggerimento] = useState(true);
  useEffect(() => { const t = setTimeout(() => setSuggerimento(false), 12000); return () => clearTimeout(t); }, []);
  const bloccoOrientamento = useRef(false);
  useEffect(() => {
    const classe = `pol-rx-${layout}`;
    document.body.classList.add(classe);
    return () => document.body.classList.remove(classe);
  }, [layout]);
  useEffect(() => {
    const h = () => setSchermoIntero(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);
  useEffect(() => {
    tentatoSchermo.current = false;
    setNascosti(false); setMenuAltro(false); setPannello(null);
    // Tornati in verticale: si esce dal tutto schermo entrato girando il telefono.
    if (layout !== 'orizzontale' && document.fullscreenElement && !bloccoOrientamento.current) document.exitFullscreen?.().catch(() => {});
  }, [layout]);
  useEffect(() => () => esciSchermoIntero(), []);

  // Carica immagine e disegni salvati.
  useEffect(() => {
    let attivo = true;
    (async () => {
      try {
        const blob = await scaricaBlob(client, percorsoRx(patientId, nome));
        const sorgente = await caricaSorgente(blob, nome);
        if (!attivo) return;
        sorgenteRef.current = sorgente;
        baseRef.current = document.createElement('canvas');
        mettiSulCanvas(pixelRegolati(sorgente, REG0), sorgente, baseRef.current);
        let salvati = normalizzaAnnotazioni(null);
        try { salvati = normalizzaAnnotazioni(JSON.parse(await (await scaricaBlob(client, percorsoDisegni(patientId, nome))).text())); } catch { /* nessun disegno salvato */ }
        if (!salvati.mmPerPx && sorgente.mmPerPx) salvati = { ...salvati, mmPerPx: sorgente.mmPerPx, fonteCalibrazione: `DICOM (${sorgente.fonteMm})` };
        if (!attivo) return;
        setInfo(sorgente.info);
        setDoc(salvati);
        setStato('pronto');
      } catch (e) {
        if (!attivo) return;
        setErrore(e instanceof DicomNonSupportato ? e.message : 'Impossibile aprire la radiografia. Riprova.');
        setStato('errore');
      }
    })();
    return () => { attivo = false; };
  }, [client, patientId, nome]);

  // «Adatta» mostra tutta la panoramica. La vista automatica (all'apertura e quando si gira il telefono,
  // finché non si sposta o ingrandisce a mano) in verticale la ingrandisce fino a riempire l'altezza utile
  // (al massimo 2×), centrata: una panoramica larga intera in verticale sarebbe una striscia sottile.
  const adatta = useCallback((automatica = false) => {
    const cont = contRef.current; const src = sorgenteRef.current;
    if (!cont || !src) return;
    const W = cont.clientWidth; const H = cont.clientHeight;
    const fit = Math.min(W / src.larghezza, H / src.altezza) * 0.96;
    const s = automatica === true && layoutRef.current === 'verticale' ? Math.max(fit, Math.min(fit * 2, (H * 0.8) / src.altezza)) : fit;
    vista.current = { s, ox: (W - src.larghezza * s) / 2, oy: (H - src.altezza * s) / 2 };
    adattata.current = fit;
    vistaAuto.current = automatica === true;
    ridisegna((n) => n + 1);
  }, []);

  useEffect(() => { if (stato === 'pronto') adatta(true); }, [stato, adatta]);

  // Regolazioni immagine (un frame alla volta).
  useEffect(() => {
    if (stato !== 'pronto') return undefined;
    // Filtri in secondo piano; mentre si trascina un cursore si calcola solo l'ultima posizione.
    const giro = ++giroFiltri.current; let tempo;
    const calcola = async () => {
      const src = sorgenteRef.current; if (!src) return;
      const opz = { nitidezza: reg.nitidezza, dettaglio: reg.dettaglio };
      let px;
      try { px = await filtraPixel(pixelRegolati(src, reg), src.larghezza, src.altezza, opz); }
      catch { px = await filtraPixel(pixelRegolati(src, reg), src.larghezza, src.altezza, opz).catch(() => pixelRegolati(src, reg)); }
      if (giro !== giroFiltri.current || !baseRef.current) return;
      mettiSulCanvas(px, src, baseRef.current); setFiltrando(false); ridisegna((n) => n + 1);
    };
    setFiltrando(true);
    tempo = setTimeout(calcola, giro === 1 ? 0 : 120);
    return () => clearTimeout(tempo);
  }, [reg, stato]);

  // Disegno del canvas.
  const disegna = useCallback(() => {
    const canvas = canvasRef.current; const cont = contRef.current;
    if (!canvas || !cont) return;
    const dpr = window.devicePixelRatio || 1;
    const W = cont.clientWidth; const H = cont.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.width = `${W}px`; canvas.style.height = `${H}px`; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05070b'; ctx.fillRect(0, 0, W, H);
    if (!baseRef.current || stato !== 'pronto') return;
    const v = vista.current;
    ctx.imageSmoothingEnabled = v.s < 2;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(baseRef.current, v.ox, v.oy, sorgenteRef.current.larghezza * v.s, sorgenteRef.current.altezza * v.s);
    for (const f of doc.figure) disegnaFigura(ctx, f, v, { mmPerPx, selezionata: f.id === selId });
    if (bozza) disegnaFigura(ctx, bozza, v, { mmPerPx });
    // Mappa (telefono, con zoom): tutta la panoramica e il riquadro della parte visibile.
    const mini = miniRef.current;
    if (mini) {
      const src = sorgenteRef.current; const mw = 112; const mh = Math.max(24, Math.round(mw * src.altezza / src.larghezza));
      if (mini.width !== mw * dpr || mini.height !== mh * dpr) { mini.width = mw * dpr; mini.height = mh * dpr; mini.style.width = `${mw}px`; mini.style.height = `${mh}px`; }
      const m = mini.getContext('2d'); m.setTransform(dpr, 0, 0, dpr, 0, 0);
      m.drawImage(baseRef.current, 0, 0, mw, mh);
      const k = mw / src.larghezza;
      const x0 = Math.max(0, -v.ox / v.s * k); const y0 = Math.max(0, -v.oy / v.s * k);
      const x1 = Math.min(mw, (W - v.ox) / v.s * k); const y1 = Math.min(mh, (H - v.oy) / v.s * k);
      m.fillStyle = 'rgba(185,168,255,0.18)'; m.strokeStyle = '#cfc3ff'; m.lineWidth = 1.5;
      m.fillRect(x0, y0, x1 - x0, y1 - y0); m.strokeRect(x0 + 0.75, y0 + 0.75, Math.max(2, x1 - x0 - 1.5), Math.max(2, y1 - y0 - 1.5));
    }
  }, [doc, selId, bozza, mmPerPx, stato]);

  useEffect(() => { disegna(); });
  useEffect(() => {
    const ro = new ResizeObserver(() => {
      // Telefono girato: stessa parte di panoramica al centro; se era «adattata», si riadatta.
      const cont = contRef.current; if (!cont) return;
      const W = cont.clientWidth; const H = cont.clientHeight; const prima = dimensioni.current;
      dimensioni.current = { W, H };
      if (prima && (prima.W !== W || prima.H !== H) && sorgenteRef.current && W > 0 && H > 0) {
        const v = vista.current;
        if (vistaAuto.current) { adatta(true); return; }
        if (adattata.current && Math.abs(v.s - adattata.current) / adattata.current < 0.02) { adatta(); return; }
        // Stesso punto al centro e stesso ingrandimento rispetto a «Adatta».
        const src = sorgenteRef.current; const cx = (prima.W / 2 - v.ox) / v.s; const cy = (prima.H / 2 - v.oy) / v.s;
        const fit = Math.min(W / src.larghezza, H / src.altezza) * 0.96; const s = fit * (v.s / (adattata.current || v.s));
        vista.current = { s, ox: W / 2 - cx * s, oy: H / 2 - cy * s };
        adattata.current = fit;
      }
      disegna();
    });
    if (contRef.current) ro.observe(contRef.current);
    return () => ro.disconnect();
  }, [disegna, adatta]);

  // --- modifiche con annulla ---
  const cambia = useCallback((fn) => {
    setDoc((d) => { storia.current.push(d); if (storia.current.length > 60) storia.current.shift(); return fn(d); });
    setModificato(true);
  }, []);
  const annulla = () => { const prec = storia.current.pop(); if (prec) { setDoc(prec); setModificato(true); setSelId(null); } };
  const aggiorna = (id, patch) => cambia((d) => ({ ...d, figure: d.figure.map((f) => (f.id === id ? { ...f, ...(typeof patch === 'function' ? patch(f) : patch) } : f)) }));
  const duplica = (id) => {
    const f = doc.figure.find((x) => x.id === id); if (!f) return;
    const d = 24 / vista.current.s; const copia = { ...trasla(f, d, d), id: nuovoId() };
    cambia((x) => ({ ...x, figure: [...x.figure, copia] })); setSelId(copia.id);
  };
  // Tocco sull'immagine vuota (senza trascinare): chiude il foglio aperto; girato, nasconde/mostra i comandi.
  const toccoVuoto = () => {
    if (!telefono) return;
    if (menuAltro) { setMenuAltro(false); return; }
    if (pannello) { setPannello(null); return; }
    if (layout === 'orizzontale') setNascosti((n) => !n);
  };
  const elimina = (id) => { cambia((d) => ({ ...d, figure: d.figure.filter((f) => f.id !== id), ...(d.figure.find((f) => f.id === id)?.tipo === 'calibra' ? { mmPerPx: sorgenteRef.current?.mmPerPx || null, fonteCalibrazione: sorgenteRef.current?.mmPerPx ? `DICOM (${sorgenteRef.current.fonteMm})` : null } : {}) })); setSelId(null); };

  // --- puntatore ---
  const aImmagine = (e) => {
    const r = canvasRef.current.getBoundingClientRect(); const v = vista.current;
    return { x: (e.clientX - r.left - v.ox) / v.s, y: (e.clientY - r.top - v.oy) / v.s };
  };
  const zoomA = (fattore, cx, cy) => {
    const v = vista.current; const s = Math.max(0.02, Math.min(40, v.s * fattore)); const k = s / v.s;
    vista.current = { s, ox: cx - (cx - v.ox) * k, oy: cy - (cy - v.oy) * k };
    vistaAuto.current = false;
    ridisegna((n) => n + 1);
  };

  const finalizzaSagoma = (b0) => {
    const tipo = b0.tipo;
    const m = misure[tipo];
    let { a, b } = b0;
    if (dist(a, b) * vista.current.s < 12) {
      // tocco senza trascinare: sagoma verticale (apice verso il basso)
      b = { x: a.x, y: a.y + 1 };
    }
    if (mmPerPx) b = conLunghezza(a, b, m.lunghezzaMm, mmPerPx);
    else if (dist(a, b) * vista.current.s < 12) b = { x: a.x, y: a.y + 80 / vista.current.s };
    const f = { id: nuovoId(), tipo, a, b, larghezzaMm: m.larghezzaMm, lunghezzaNominaleMm: m.lunghezzaMm };
    cambia((d) => ({ ...d, figure: [...d.figure, f] }));
    setSelId(f.id);
  };

  const onPointerDown = (e) => {
    if (stato !== 'pronto') return;
    // Telefono: con un foglio o un menù aperto, il tocco sull'immagine lo chiude e basta.
    if (telefono && (pannello || menuAltro)) { setPannello(null); setMenuAltro(false); return; }
    canvasRef.current.setPointerCapture?.(e.pointerId);
    puntatori.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (puntatori.current.size === 2) {
      const [p1, p2] = [...puntatori.current.values()];
      gesto.current = { tipo: 'pinch', d: Math.hypot(p2.x - p1.x, p2.y - p1.y), c: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 } };
      setBozza(null);
      return;
    }
    const p = aImmagine(e);
    const tol = 12 / vista.current.s;
    if (bozza?.tipo === 'angolo' && bozza.attesaC) { setBozza({ ...bozza, c: p, attesaC: false }); gesto.current = { tipo: 'angoloC' }; return; }
    if (strumento === 'sposta') {
      const sel = doc.figure.find((f) => f.id === selId);
      const presa = sel && maniglie(sel).find(([, q]) => dist(q, p) <= tol * 1.6);
      if (presa) { storia.current.push(doc); gesto.current = { tipo: 'maniglia', id: sel.id, chiave: presa[0] }; return; }
      const f = figuraSotto(doc.figure, p, tol, mmPerPx);
      if (f) { setSelId(f.id); storia.current.push(doc); gesto.current = { tipo: 'muovi', id: f.id, da: p }; return; }
      const avevaSel = !!selId;
      setSelId(null);
      gesto.current = { tipo: 'pan', da: { x: e.clientX, y: e.clientY }, v: { ...vista.current }, avevaSel };
      return;
    }
    if (strumento === 'matita') { setBozza({ id: nuovoId(), tipo: 'matita', punti: [p] }); gesto.current = { tipo: 'disegno' }; return; }
    if (strumento === 'testo') {
      const testo = window.prompt('Testo della nota');
      if (testo && testo.trim()) { const f = { id: nuovoId(), tipo: 'testo', a: p, testo: testo.trim().slice(0, 200) }; cambia((d) => ({ ...d, figure: [...d.figure, f] })); }
      return;
    }
    setBozza({ id: nuovoId(), tipo: strumento, a: p, b: p });
    gesto.current = { tipo: 'disegno' };
  };

  const onPointerMove = (e) => {
    if (!puntatori.current.has(e.pointerId)) {
      if (bozza?.tipo === 'angolo' && bozza.attesaC) setBozza({ ...bozza, c: aImmagine(e) });
      return;
    }
    puntatori.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesto.current; if (!g) return;
    if (g.tipo === 'pinch' && puntatori.current.size >= 2) {
      const [p1, p2] = [...puntatori.current.values()];
      const d = Math.hypot(p2.x - p1.x, p2.y - p1.y); const c = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const r = canvasRef.current.getBoundingClientRect();
      vista.current = { ...vista.current, ox: vista.current.ox + (c.x - g.c.x), oy: vista.current.oy + (c.y - g.c.y) };
      zoomA(d / (g.d || d), c.x - r.left, c.y - r.top);
      gesto.current = { ...g, d, c };
      return;
    }
    const p = aImmagine(e);
    if (g.tipo === 'pan') { vista.current = { ...g.v, ox: g.v.ox + e.clientX - g.da.x, oy: g.v.oy + e.clientY - g.da.y }; vistaAuto.current = false; ridisegna((n) => n + 1); return; }
    if (g.tipo === 'muovi') {
      const dx = p.x - g.da.x; const dy = p.y - g.da.y;
      setDoc((d) => ({ ...d, figure: d.figure.map((f) => (f.id === g.id ? trasla(f, dx, dy) : f)) }));
      gesto.current = { ...g, da: p }; setModificato(true); return;
    }
    if (g.tipo === 'maniglia') { setDoc((d) => ({ ...d, figure: d.figure.map((f) => (f.id === g.id ? { ...f, [g.chiave]: p } : f)) })); setModificato(true); return; }
    if (g.tipo === 'angoloC') { setBozza((b) => (b ? { ...b, c: p } : b)); return; }
    if (g.tipo === 'disegno' && bozza) {
      if (bozza.tipo === 'matita') setBozza({ ...bozza, punti: [...bozza.punti, p] });
      else setBozza({ ...bozza, b: p });
    }
  };

  const onPointerUp = (e) => {
    puntatori.current.delete(e.pointerId);
    const g = gesto.current;
    if (g?.tipo === 'pinch') { if (puntatori.current.size === 0) gesto.current = null; return; }
    gesto.current = null;
    if (g?.tipo === 'pan' && !g.avevaSel && Math.hypot(e.clientX - g.da.x, e.clientY - g.da.y) < 6) { toccoVuoto(); return; }
    if (!bozza) return;
    const corto = bozza.a && bozza.b && dist(bozza.a, bozza.b) * vista.current.s < 8;
    if (bozza.tipo === 'matita') { if (bozza.punti.length > 1) cambia((d) => ({ ...d, figure: [...d.figure, bozza] })); setBozza(null); return; }
    if (bozza.tipo === 'angolo') {
      if (g?.tipo === 'angoloC') { const f = { ...bozza }; delete f.attesaC; cambia((d) => ({ ...d, figure: [...d.figure, f] })); setSelId(f.id); setBozza(null); return; }
      if (corto) { setBozza(null); return; }
      setBozza({ ...bozza, c: bozza.b, attesaC: true });
      return;
    }
    if (['impianto', 'corona', 'perno'].includes(bozza.tipo)) { finalizzaSagoma(bozza); setBozza(null); return; }
    if (corto) { setBozza(null); return; }
    if (bozza.tipo === 'calibra') {
      const px = dist(bozza.a, bozza.b);
      const risposta = window.prompt('Quanti millimetri misura davvero questa linea? (es. lunghezza nota di un impianto o di un riferimento)', '10');
      const nuovo = calibra(px, risposta);
      if (nuovo) {
        const f = { ...bozza, mmNoti: Number(String(risposta).replace(',', '.')) };
        cambia((d) => ({ ...d, mmPerPx: nuovo, fonteCalibrazione: 'manuale', figure: [...d.figure.filter((x) => x.tipo !== 'calibra'), f] }));
      }
      setBozza(null); setStrumento('righello');
      return;
    }
    cambia((d) => ({ ...d, figure: [...d.figure, bozza] }));
    setSelId(bozza.id);
    setBozza(null);
  };

  const onWheel = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    zoomA(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
  };
  useEffect(() => {
    const c = canvasRef.current; if (!c) return undefined;
    const h = (e) => { e.preventDefault(); onWheel(e); };
    c.addEventListener('wheel', h, { passive: false });
    return () => c.removeEventListener('wheel', h);
  });

  // Tastiera: Canc elimina, Ctrl+Z annulla, Esc chiude la bozza.
  useEffect(() => {
    const h = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'SELECT') return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selId) { e.preventDefault(); elimina(selId); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); annulla(); }
      if (e.key === 'Escape') { if (bozza) setBozza(null); else setSelId(null); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const salva = async () => {
    setSalvo('salvo');
    try {
      const corpo = new Blob([JSON.stringify({ ...doc, aggiornato: new Date().toISOString() })], { type: 'application/json' });
      const res = await client.storage.from(BUCKET_RX).upload(percorsoDisegni(patientId, nome), corpo, { upsert: true, contentType: 'application/json' });
      if (res.error) throw res.error;
      setModificato(false); setSalvo('ok'); onSalvato?.();
      setTimeout(() => setSalvo(''), 2200);
    } catch { setSalvo('errore'); }
  };

  const chiudi = () => {
    if (modificato && !window.confirm('Ci sono misure o disegni non salvati. Chiudere senza salvare?')) return;
    esciSchermoIntero();
    onClose();
  };

  // Immagine con i disegni, alla risoluzione originale (lato lungo al massimo 4000 px).
  const scaricaPng = () => {
    const src = sorgenteRef.current; if (!src) return;
    const s = Math.min(1, 4000 / Math.max(src.larghezza, src.altezza));
    const c = document.createElement('canvas'); c.width = Math.round(src.larghezza * s); c.height = Math.round(src.altezza * s);
    const ctx = c.getContext('2d');
    ctx.drawImage(baseRef.current, 0, 0, c.width, c.height);
    const k = Math.max(1, c.width / 1400);
    for (const f of doc.figure) disegnaFigura(ctx, f, { s, ox: 0, oy: 0 }, { mmPerPx, k });
    c.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `${(file.etichetta || 'radiografia').replace(/[^a-zA-Z0-9._-]/g, '_')}-misure.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
  };

  const sel = doc.figure.find((f) => f.id === selId) || null;
  const misureTipo = (tipo) => (tipo === 'impianto' ? { l: MISURE_IMPIANTO.diametri, L: MISURE_IMPIANTO.lunghezze, nl: 'Ø', nL: 'Lungh.' } : tipo === 'perno' ? { l: MISURE_PERNO.diametri, L: MISURE_PERNO.lunghezze, nl: 'Ø', nL: 'Lungh.' } : { l: MISURE_CORONA.larghezze, L: MISURE_CORONA.altezze, nl: 'Larg.', nL: 'Alt.' });

  // Imposta misure: per lo strumento attivo (prossime sagome) o per la sagoma selezionata.
  const selettoriMisure = (tipo, valori, onLarg, onLung) => {
    const m = misureTipo(tipo);
    const opzioni = (lista, v) => { const tutte = lista.includes(v) || v == null ? lista : [...lista, v].sort((x, y) => x - y); return tutte.map((n) => <option key={n} value={n}>{fmtNum(n)} mm</option>); };
    const lung = valori.lunghezza != null ? Math.round(valori.lunghezza * 10) / 10 : null;
    return <>
      <label className="rxv-campo"><span>{m.nl}</span><select value={valori.larghezza} onChange={(e) => onLarg(Number(e.target.value))}>{opzioni(m.l, valori.larghezza)}</select></label>
      <label className="rxv-campo"><span>{m.nL}</span><select value={lung ?? ''} onChange={(e) => onLung(Number(e.target.value))} disabled={!onLung}>{lung == null && <option value="">—</option>}{opzioni(m.L, lung)}</select></label>
    </>;
  };

  let opzioni = null;
  if (sel && ['impianto', 'corona', 'perno'].includes(sel.tipo)) {
    opzioni = <div className="rxv-opzioni" aria-label="Misure della sagoma selezionata">
      <strong className="rxv-tit" style={{ color: COLORI[sel.tipo] }}>{sel.tipo === 'impianto' ? 'Impianto' : sel.tipo === 'corona' ? 'Corona' : 'Perno'}</strong>
      {selettoriMisure(sel.tipo, { larghezza: sel.larghezzaMm, lunghezza: lunghezzaFiguraMm(sel, mmPerPx) },
        (v) => aggiorna(sel.id, { larghezzaMm: v }),
        (v) => aggiorna(sel.id, (f) => (mmPerPx ? { b: conLunghezza(f.a, f.b, v, mmPerPx), lunghezzaNominaleMm: v } : { lunghezzaNominaleMm: v })))}
      <label className="rxv-campo"><span>Dente</span><input inputMode="numeric" maxLength={4} value={sel.dente || ''} onChange={(e) => aggiorna(sel.id, { dente: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) })} placeholder="es. 36" /></label>
      <button type="button" className="rxv-btn rxv-btn-dan" onClick={() => elimina(sel.id)}>Elimina</button>
    </div>;
  } else if (sel) {
    opzioni = <div className="rxv-opzioni"><strong className="rxv-tit" style={{ color: COLORI[sel.tipo] }}>{descrivi(sel, mmPerPx)}</strong><button type="button" className="rxv-btn rxv-btn-dan" onClick={() => elimina(sel.id)}>Elimina</button></div>;
  } else if (['impianto', 'corona', 'perno'].includes(strumento)) {
    const m = misure[strumento];
    opzioni = <div className="rxv-opzioni" aria-label="Misure della prossima sagoma">
      <span className="rxv-aiuto">{strumento === 'impianto' ? 'Trascina dalla piattaforma verso l\'apice' : strumento === 'corona' ? 'Trascina dal margine verso la superficie occlusale' : 'Trascina dall\'ingresso del canale verso l\'apice'}</span>
      {selettoriMisure(strumento, { larghezza: m.larghezzaMm, lunghezza: m.lunghezzaMm },
        (v) => setMisure((x) => ({ ...x, [strumento]: { ...x[strumento], larghezzaMm: v } })),
        (v) => setMisure((x) => ({ ...x, [strumento]: { ...x[strumento], lunghezzaMm: v } })))}
    </div>;
  } else if (strumento === 'righello') opzioni = <div className="rxv-opzioni"><span className="rxv-aiuto">Trascina tra due punti per misurare.</span></div>;
  else if (strumento === 'angolo') opzioni = <div className="rxv-opzioni"><span className="rxv-aiuto">{bozza?.attesaC ? 'Ora tocca il punto del secondo braccio.' : 'Trascina il primo braccio fino al vertice, poi tocca il secondo punto.'}</span></div>;
  else if (strumento === 'calibra') opzioni = <div className="rxv-opzioni"><span className="rxv-aiuto">Trascina su un oggetto di misura nota (es. un impianto già in bocca), poi scrivi i millimetri.</span></div>;
  else if (strumento === 'matita') opzioni = <div className="rxv-opzioni"><span className="rxv-aiuto">Disegna a mano libera.</span></div>;
  else if (strumento === 'testo') opzioni = <div className="rxv-opzioni"><span className="rxv-aiuto">Tocca dove mettere la nota.</span></div>;

  const sagoma = (t) => ['impianto', 'corona', 'perno'].includes(t);
  const testoCal = mmPerPx ? `Calibrata · ${doc.fonteCalibrazione === 'manuale' ? 'manuale' : 'dal DICOM'}` : 'Non calibrata: misure in pixel';
  const testoSalva = salvo === 'salvo' ? 'Salvo…' : salvo === 'ok' ? 'Salvato ✓' : 'Salva';
  const etichetta = file.etichetta || 'Radiografia';
  const zoomRel = adattata.current ? vista.current.s / adattata.current : 1;
  const conZoom = stato === 'pronto' && zoomRel > 1.05;
  const misureBtn = `Misure (${doc.figure.length})`;
  const apriChiudi = (p) => { setMenuAltro(false); setPannello((x) => (x === p ? null : p)); };

  const regolazioni = <>
    <label className="rxv-slider">Luminosità<input type="range" min="-100" max="100" value={reg.luminosita} onChange={(e) => setReg((r) => ({ ...r, luminosita: Number(e.target.value) }))} /></label>
    <label className="rxv-slider">Contrasto<input type="range" min="-100" max="100" value={reg.contrasto} onChange={(e) => setReg((r) => ({ ...r, contrasto: Number(e.target.value) }))} /></label>
    <label className="rxv-slider"><span className="rxv-slider-testa">Nitidezza<b>{reg.nitidezza}</b></span><input type="range" min="0" max="100" value={reg.nitidezza} onChange={(e) => setReg((r) => ({ ...r, nitidezza: Number(e.target.value) }))} /></label>
    <label className="rxv-slider"><span className="rxv-slider-testa">Dettaglio (contrasto locale)<b>{reg.dettaglio}</b></span><input type="range" min="0" max="100" value={reg.dettaglio} onChange={(e) => setReg((r) => ({ ...r, dettaglio: Number(e.target.value) }))} /></label>
    <p className="rxv-nota" aria-live="polite">{filtrando ? 'Elaboro l\'immagine…' : 'Nitidezza e Dettaglio cambiano solo la visualizzazione: il file originale resta com\'è.'}</p>
    <label className="rxv-check"><input type="checkbox" checked={reg.inverti} onChange={(e) => setReg((r) => ({ ...r, inverti: e.target.checked }))} /> Inverti (negativo)</label>
    <button type="button" className="rxv-btn" onClick={() => setReg(REG0)}>Ripristina</button>
    {info && <dl className="rxv-info">
      {info.modalita && <><dt>Modalità</dt><dd>{info.modalita}</dd></>}
      {info.data && <><dt>Data esame</dt><dd>{`${info.data.slice(6, 8)}/${info.data.slice(4, 6)}/${info.data.slice(0, 4)}`}</dd></>}
      {info.descrizione && <><dt>Descrizione</dt><dd>{info.descrizione}</dd></>}
      {info.produttore && <><dt>Apparecchio</dt><dd>{info.produttore}</dd></>}
    </dl>}
    {mmPerPx && <p className="rxv-nota">Scala: {fmtNum(1 / mmPerPx)} pixel per mm</p>}
    {telefono && mmPerPx && doc.fonteCalibrazione !== 'manuale' && <p className="rxv-nota">Calibrazione letta dal DICOM: l'ingrandimento della panoramica varia da zona a zona, per misure precise usa Calibra vicino al punto da misurare.</p>}
  </>;

  const elencoDesktop = <>
    {doc.figure.length === 0 && <p className="rxv-nota">Nessuna misura o disegno.</p>}
    <ul className="rxv-elenco">
      {doc.figure.map((f) => <li key={f.id}>
        <button type="button" className={f.id === selId ? 'on' : ''} onClick={() => { setSelId(f.id); setStrumento('sposta'); if (telefono) setPannello(null); }}><i style={{ background: COLORI[f.tipo] }} />{descrivi(f, mmPerPx)}</button>
        {telefono && <button type="button" className="rxv-t-elimina" aria-label={`Elimina ${descrivi(f, mmPerPx)}`} onClick={() => elimina(f.id)}><Icona d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" s={18} /></button>}
      </li>)}
    </ul>
  </>;

  const fatto = (onClick, testo = 'Fatto') => <button type="button" className="rxv-t-fatto" onClick={onClick}>{testo}</button>;

  // Telefono: scheda della figura selezionata (in basso in verticale, accanto alla figura se girato).
  let posSel;
  if (sel && layout === 'orizzontale' && contRef.current) {
    const v = vista.current; const pts = [sel.a, sel.b, sel.c, ...(sel.punti || [])].filter(Boolean);
    const xs = pts.map((p) => v.ox + p.x * v.s); const ys = pts.map((p) => v.oy + p.y * v.s);
    const W = contRef.current.clientWidth; const H = contRef.current.clientHeight; const L = 230;
    const destra = Math.max(...xs) + 24;
    const left = destra + L <= W - 56 ? destra : Math.max(56, Math.min(...xs) - 24 - L);
    const top = Math.min(Math.max(64, (Math.min(...ys) + Math.max(...ys)) / 2 - 110), Math.max(64, H - 250));
    posSel = { left, top };
  }
  const schedaSel = sel && <section className="rxv-t-sel" style={posSel} aria-label="Modifica la figura selezionata">
    <div className="rxv-t-riga">
      <strong style={{ color: COLORI[sel.tipo] }}>{sagoma(sel.tipo) ? `${nomeDi(sel.tipo)}${sel.dente ? ` · dente ${sel.dente}` : ''}` : descrivi(sel, mmPerPx)}</strong>
      {fatto(() => setSelId(null))}
    </div>
    {sagoma(sel.tipo) && <div className="rxv-t-campi" aria-label="Misure della sagoma selezionata">
      {selettoriMisure(sel.tipo, { larghezza: sel.larghezzaMm, lunghezza: lunghezzaFiguraMm(sel, mmPerPx) },
        (v) => aggiorna(sel.id, { larghezzaMm: v }),
        (v) => aggiorna(sel.id, (f) => (mmPerPx ? { b: conLunghezza(f.a, f.b, v, mmPerPx), lunghezzaNominaleMm: v } : { lunghezzaNominaleMm: v })))}
      <label className="rxv-campo"><span>Dente</span><input inputMode="numeric" maxLength={4} value={sel.dente || ''} onChange={(e) => aggiorna(sel.id, { dente: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) })} placeholder="es. 36" /></label>
    </div>}
    <div className="rxv-t-azioni">
      <button type="button" className="rxv-btn" onClick={() => duplica(sel.id)}>Duplica</button>
      <button type="button" className="rxv-btn rxv-btn-dan" onClick={() => elimina(sel.id)}>Elimina</button>
    </div>
    <p className="rxv-nota">Trascina la figura per spostarla, i pallini per cambiarne la direzione.</p>
  </section>;

  const menu = menuAltro && <div className="rxv-t-menu" role="menu">
    <button type="button" role="menuitem" onClick={() => { setMenuAltro(false); scaricaPng(); }} disabled={stato !== 'pronto'}>Scarica PNG con le misure</button>
    <button type="button" role="menuitem" onClick={() => { setMenuAltro(false); adatta(); }}>Adatta allo schermo</button>
  </div>;
  const tastoAltro = <button type="button" className="rxv-t-tondo" aria-label="Altro" aria-haspopup="menu" aria-expanded={menuAltro} onClick={() => setMenuAltro((m) => !m)}><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></svg></button>;
  const tastoAnnulla = <button type="button" className="rxv-t-tondo" onClick={annulla} disabled={!storia.current.length} aria-label="Annulla ultima modifica"><Icona d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></button>;
  const tastoSalva = <button type="button" className="rxv-t-salva" onClick={salva} disabled={stato !== 'pronto' || salvo === 'salvo'}>{testoSalva}</button>;
  const nomeCal = <div className="rxv-nome"><strong>{etichetta}</strong><span className={mmPerPx ? 'rxv-cal ok' : 'rxv-cal'}>{testoCal}</span></div>;

  const tuttoSchermo = async () => {
    setSuggerimento(false);
    bloccoOrientamento.current = await entraSchermoIntero(true);
  };

  // --- intestazione (stesso posto nell'albero per i tre layout) ---
  let testa = null;
  if (layout === 'desktop') {
    testa = <header className="rxv-testa">
      <button type="button" className="rxv-btn" onClick={chiudi} aria-label="Chiudi">✕</button>
      <div className="rxv-nome">
        <strong>{etichetta}</strong>
        <span className={mmPerPx ? 'rxv-cal ok' : 'rxv-cal'}>{testoCal}</span>
      </div>
      <div className="rxv-azioni">
        <button type="button" className="rxv-btn" onClick={annulla} disabled={!storia.current.length} aria-label="Annulla ultima modifica">↶</button>
        <button type="button" className="rxv-btn" onClick={adatta} aria-label="Adatta allo schermo">⤢</button>
        <button type="button" className={pannello === 'immagine' ? 'rxv-btn on' : 'rxv-btn'} onClick={() => setPannello((p) => (p === 'immagine' ? null : 'immagine'))}>Immagine</button>
        <button type="button" className={pannello === 'elenco' ? 'rxv-btn on' : 'rxv-btn'} onClick={() => setPannello((p) => (p === 'elenco' ? null : 'elenco'))}>{misureBtn}</button>
        <button type="button" className="rxv-btn" onClick={scaricaPng} disabled={stato !== 'pronto'}>Scarica</button>
      </div>
      <button type="button" className="rxv-btn rxv-btn-pri" onClick={salva} disabled={stato !== 'pronto' || salvo === 'salvo'}>{testoSalva}</button>
    </header>;
  } else if (layout === 'verticale') {
    testa = <header className="rxv-t-testa">
      <button type="button" className="rxv-t-tondo" onClick={chiudi} aria-label="Chiudi"><Icona d="M15 5l-7 7 7 7" /></button>
      {nomeCal}
      {tastoAnnulla}
      {tastoSalva}
      {tastoAltro}
      {menu}
    </header>;
  }

  // --- sopra l'immagine (telefono) ---
  let sopra = null;
  if (layout === 'verticale' && stato === 'pronto') {
    sopra = <>
      <button type="button" className="rxv-t-pill rxv-t-alto-sx" onClick={() => apriChiudi('elenco')} aria-expanded={pannello === 'elenco'}><Icona d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" s={16} />{misureBtn}</button>
      {conZoom && <div className="rxv-t-alto-dx">
        <canvas ref={miniRef} className="rxv-t-mappa" aria-label="Mappa: parte visibile della panoramica" />
        <div className="rxv-t-zoom"><span>{fmtNum(zoomRel)}×</span><button type="button" className="rxv-t-pill" onClick={adatta}>Adatta</button></div>
      </div>}
      {!pannello && !sel && <div className="rxv-t-basso-sx">
        <button type="button" className="rxv-t-tondo rxv-t-vetro" onClick={tuttoSchermo} aria-label="Tutto schermo"><Icona d={ICONA_SCHERMO} /></button>
        {suggerimento && <span className="rxv-t-invito">Gira il telefono: tutto schermo</span>}
      </div>}
    </>;
  } else if (layout === 'orizzontale' && stato === 'pronto') {
    sopra = nascosti ? <span className="rxv-t-invito rxv-t-nascosti">Tocca per i comandi</span> : <>
      <div className="rxv-t-alto-sx">
        <button type="button" className="rxv-t-tondo rxv-t-vetro" onClick={chiudi} aria-label="Chiudi">✕</button>
        <div className="rxv-t-vetro rxv-t-titolo">{nomeCal}</div>
      </div>
      <div className="rxv-t-alto-dx rxv-t-riga-dx">
        {tastoAnnulla}
        {schermoIntero && <button type="button" className="rxv-t-tondo" onClick={() => { bloccoOrientamento.current = false; esciSchermoIntero(); }} aria-label="Esci dal tutto schermo"><Icona d={ICONA_RIDUCI} /></button>}
        {tastoAltro}
        {tastoSalva}
        {menu}
      </div>
      {!sel && opzioni && pannello !== 'strumenti' && <div className="rxv-t-float">{opzioni}</div>}
      {pannello !== 'strumenti' && <button type="button" className="rxv-t-linguetta rxv-t-sx" onClick={() => apriChiudi('strumenti')} aria-label={`Apri strumenti (attivo: ${nomeDi(strumento)})`}>
        <span className="rxv-t-attivo"><Icona d={iconaDi(strumento)} /></span><span className="rxv-t-vert">Strumenti</span>
      </button>}
      {pannello !== 'immagine' && <button type="button" className="rxv-t-linguetta rxv-t-dx" onClick={() => apriChiudi('immagine')} aria-label="Apri regolazioni immagine">
        <Icona d={ICONA_IMMAGINE} /><span className="rxv-t-vert">Immagine</span>
      </button>}
      {pannello !== 'elenco' && !sel && <button type="button" className="rxv-t-pill rxv-t-basso-c" onClick={() => apriChiudi('elenco')}>{misureBtn}</button>}
      {pannello === 'strumenti' && <section className="rxv-t-cassetto rxv-t-cassetto-sx" aria-label="Strumenti">
        <div className="rxv-t-riga"><strong>Strumenti</strong>{fatto(() => setPannello(null), 'Chiudi')}</div>
        <div className="rxv-t-griglia">
          {STRUMENTI_UI.map((s) => <button key={s.id} type="button" className={strumento === s.id ? 'on' : ''} aria-pressed={strumento === s.id} onClick={() => { setStrumento(s.id); setBozza(null); if (s.id !== 'sposta') setSelId(null); setPannello(null); }}>
            <Icona d={s.icona} s={22} /><span>{s.label}</span>
          </button>)}
        </div>
      </section>}
      {pannello === 'immagine' && <section className="rxv-t-cassetto rxv-t-cassetto-dx" aria-label="Regolazioni immagine">
        <div className="rxv-t-riga"><strong>Immagine</strong>{fatto(() => setPannello(null))}</div>
        {regolazioni}
      </section>}
      {pannello === 'elenco' && <section className="rxv-t-cassetto rxv-t-cassetto-giu" aria-label="Elenco misure e disegni">
        <div className="rxv-t-riga"><strong>Misure e disegni · {doc.figure.length}</strong>{fatto(() => setPannello(null))}</div>
        {elencoDesktop}
      </section>}
      {schedaSel}
    </>;
  }

  // --- in basso ---
  let basso;
  if (layout === 'desktop') {
    basso = <>{opzioni}
      <nav className="rxv-strumenti" aria-label="Strumenti">
        {STRUMENTI_UI.map((s) => <button key={s.id} type="button" className={strumento === s.id ? 'on' : ''} aria-pressed={strumento === s.id} onClick={() => { setStrumento(s.id); setBozza(null); if (s.id !== 'sposta') setSelId(null); }} style={{ '--c': COLORI[s.id] || '#e2e8f0' }}>
          <Icona d={s.icona} /><span>{s.label}</span>
        </button>)}
      </nav></>;
  } else if (layout === 'verticale') {
    const g = gruppoDi(strumento); const gruppo = GRUPPI.find((x) => x.id === g);
    let contenuto;
    if (sel) contenuto = schedaSel;
    else if (pannello === 'immagine') contenuto = <section className="rxv-t-foglio" aria-label="Regolazioni immagine"><div className="rxv-t-riga"><strong>Immagine</strong>{fatto(() => setPannello(null))}</div>{regolazioni}</section>;
    else if (pannello === 'elenco') contenuto = <section className="rxv-t-foglio" aria-label="Elenco misure e disegni"><div className="rxv-t-riga"><strong>Misure e disegni · {doc.figure.length}</strong>{fatto(() => setPannello(null))}</div>{elencoDesktop}</section>;
    else {
      contenuto = <>
        {gruppo.strumenti.length > 1 && <div className="rxv-t-sotto" role="group" aria-label={`Strumenti ${gruppo.label}`}>
          {gruppo.strumenti.map((id) => <button key={id} type="button" className={strumento === id ? 'on' : ''} aria-pressed={strumento === id} onClick={() => { ultimoDelGruppo.current[g] = id; setStrumento(id); setBozza(null); setSelId(null); }}>
            <Icona d={iconaDi(id)} s={18} />{nomeDi(id)}
          </button>)}
        </div>}
        {opzioni}
        {strumento === 'sposta' && <div className="rxv-opzioni"><span className="rxv-aiuto">Un dito sposta, due dita ingrandiscono. Tocca un disegno per modificarlo.</span></div>}
      </>;
    }
    basso = <div className="rxv-t-dock">
      {contenuto}
      {!sel && !pannello && <nav className="rxv-t-gruppi" aria-label="Gruppi di strumenti">
        {GRUPPI.map((x) => <button key={x.id} type="button" className={x.id === g ? 'on' : ''} aria-pressed={x.id === g} onClick={() => { const id = x.id === 'sposta' ? 'sposta' : ultimoDelGruppo.current[x.id]; setStrumento(id); setBozza(null); if (id !== 'sposta') setSelId(null); }}>
          <span><Icona d={iconaDi(x.strumenti[0] === 'sposta' ? 'sposta' : ultimoDelGruppo.current[x.id])} /></span>{x.label}
        </button>)}
        <button type="button" onClick={() => apriChiudi('immagine')}><span><Icona d={ICONA_IMMAGINE} /></span>Immagine</button>
      </nav>}
    </div>;
  } else basso = null;

  return createPortal(<div className={`rxv rxv--${layout}`} role="dialog" aria-modal="true" aria-label={`Radiografia ${file.etichetta || ''}`}
    onPointerDownCapture={() => { if (layout === 'orizzontale' && !tentatoSchermo.current && !document.fullscreenElement) { tentatoSchermo.current = true; entraSchermoIntero(false); } }}>
    {testa}
    {salvo === 'errore' && <div role="alert" className="rxv-avviso">Salvataggio non riuscito. Riprova.</div>}
    {!telefono && !mmPerPx && stato === 'pronto' && <div className="rxv-avviso rxv-avviso-info">Per misure in millimetri usa <strong>Calibra</strong> su un oggetto di lunghezza nota.</div>}
    {!telefono && mmPerPx && doc.fonteCalibrazione !== 'manuale' && stato === 'pronto' && <div className="rxv-avviso rxv-avviso-info">Calibrazione letta dal DICOM: nelle panoramiche l'ingrandimento varia da zona a zona, per misure precise usa <strong>Calibra</strong> vicino al punto da misurare.</div>}
    <div className="rxv-corpo">
      <div ref={contRef} className="rxv-tela" data-strumento={strumento}>
        <canvas ref={canvasRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} aria-label="Radiografia: usa gli strumenti per misurare e disegnare" />
        {stato === 'carico' && <div role="status" className="rxv-msg">Apro la radiografia…</div>}
        {stato === 'errore' && <div role="alert" className="rxv-msg rxv-err">{errore}</div>}
        {sopra}
      </div>
      {layout === 'desktop' && pannello === 'immagine' && <aside className="rxv-lato" aria-label="Regolazioni immagine">{regolazioni}</aside>}
      {layout === 'desktop' && pannello === 'elenco' && <aside className="rxv-lato" aria-label="Elenco misure e disegni">{elencoDesktop}</aside>}
    </div>
    {basso}
  </div>, document.body);
}
