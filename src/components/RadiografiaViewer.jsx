// RADIOGRAFIE (PO 2026-12-08): visualizzatore a schermo intero della panoramica (foto o DICOM)
// con zoom, luminosità/contrasto, righello calibrato, angolo, sagome in scala di impianti,
// corone e perni radicolari, disegno a mano e note. Misure e disegni restano in un file JSON
// accanto alla radiografia, nell'archivio protetto del paziente: nessuna tabella nuova.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { applicaFinestra, DicomNonSupportato, leggiDicom } from '../lib/radiografie/dicom.js';
import { BUCKET_RX, eDicom, percorsoDisegni, percorsoRx } from '../lib/radiografie/archivio.js';
import { disegnaFigura } from '../lib/radiografie/disegno.js';
import { applicaNitidezza } from '../lib/radiografie/filtri.js';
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

/** Disegna la sorgente con le regolazioni su un canvas della dimensione dell'immagine. */
function renderBase(sorgente, reg, canvas) {
  const { larghezza: w, altezza: h } = sorgente;
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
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
  if (reg.nitidezza > 0) applicaNitidezza(img.data, w, h, reg.nitidezza);
  ctx.putImageData(img, 0, 0);
}

const REG0 = { luminosita: 0, contrasto: 0, nitidezza: 40, inverti: false };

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
  const [pannello, setPannello] = useState(null); // 'immagine' | 'elenco' | null
  const [modificato, setModificato] = useState(false);
  const [salvo, setSalvo] = useState('');
  const [misure, setMisure] = useState({ impianto: { ...PREDEFINITI.impianto }, corona: { ...PREDEFINITI.corona }, perno: { ...PREDEFINITI.perno } });
  const [info, setInfo] = useState(null);
  const [, ridisegna] = useState(0);
  const mmPerPx = doc.mmPerPx;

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
        renderBase(sorgente, REG0, baseRef.current);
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

  const adatta = useCallback(() => {
    const cont = contRef.current; const src = sorgenteRef.current;
    if (!cont || !src) return;
    const W = cont.clientWidth; const H = cont.clientHeight;
    const s = Math.min(W / src.larghezza, H / src.altezza) * 0.96;
    vista.current = { s, ox: (W - src.larghezza * s) / 2, oy: (H - src.altezza * s) / 2 };
    ridisegna((n) => n + 1);
  }, []);

  useEffect(() => { if (stato === 'pronto') adatta(); }, [stato, adatta]);

  // Regolazioni immagine (un frame alla volta).
  useEffect(() => {
    if (stato !== 'pronto') return undefined;
    const id = requestAnimationFrame(() => { renderBase(sorgenteRef.current, reg, baseRef.current); ridisegna((n) => n + 1); });
    return () => cancelAnimationFrame(id);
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
  }, [doc, selId, bozza, mmPerPx, stato]);

  useEffect(() => { disegna(); });
  useEffect(() => {
    const ro = new ResizeObserver(() => disegna());
    if (contRef.current) ro.observe(contRef.current);
    return () => ro.disconnect();
  }, [disegna]);

  // --- modifiche con annulla ---
  const cambia = useCallback((fn) => {
    setDoc((d) => { storia.current.push(d); if (storia.current.length > 60) storia.current.shift(); return fn(d); });
    setModificato(true);
  }, []);
  const annulla = () => { const prec = storia.current.pop(); if (prec) { setDoc(prec); setModificato(true); setSelId(null); } };
  const aggiorna = (id, patch) => cambia((d) => ({ ...d, figure: d.figure.map((f) => (f.id === id ? { ...f, ...(typeof patch === 'function' ? patch(f) : patch) } : f)) }));
  const elimina = (id) => { cambia((d) => ({ ...d, figure: d.figure.filter((f) => f.id !== id), ...(d.figure.find((f) => f.id === id)?.tipo === 'calibra' ? { mmPerPx: sorgenteRef.current?.mmPerPx || null, fonteCalibrazione: sorgenteRef.current?.mmPerPx ? `DICOM (${sorgenteRef.current.fonteMm})` : null } : {}) })); setSelId(null); };

  // --- puntatore ---
  const aImmagine = (e) => {
    const r = canvasRef.current.getBoundingClientRect(); const v = vista.current;
    return { x: (e.clientX - r.left - v.ox) / v.s, y: (e.clientY - r.top - v.oy) / v.s };
  };
  const zoomA = (fattore, cx, cy) => {
    const v = vista.current; const s = Math.max(0.02, Math.min(40, v.s * fattore)); const k = s / v.s;
    vista.current = { s, ox: cx - (cx - v.ox) * k, oy: cy - (cy - v.oy) * k };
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
      setSelId(null);
      gesto.current = { tipo: 'pan', da: { x: e.clientX, y: e.clientY }, v: { ...vista.current } };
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
    if (g.tipo === 'pan') { vista.current = { ...g.v, ox: g.v.ox + e.clientX - g.da.x, oy: g.v.oy + e.clientY - g.da.y }; ridisegna((n) => n + 1); return; }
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

  return createPortal(<div className="rxv" role="dialog" aria-modal="true" aria-label={`Radiografia ${file.etichetta || ''}`}>
    <header className="rxv-testa">
      <button type="button" className="rxv-btn" onClick={chiudi} aria-label="Chiudi">✕</button>
      <div className="rxv-nome">
        <strong>{file.etichetta || 'Radiografia'}</strong>
        <span className={mmPerPx ? 'rxv-cal ok' : 'rxv-cal'}>{mmPerPx ? `Calibrata · ${doc.fonteCalibrazione === 'manuale' ? 'manuale' : 'dal DICOM'}` : 'Non calibrata: misure in pixel'}</span>
      </div>
      <div className="rxv-azioni">
        <button type="button" className="rxv-btn" onClick={annulla} disabled={!storia.current.length} aria-label="Annulla ultima modifica">↶</button>
        <button type="button" className="rxv-btn" onClick={adatta} aria-label="Adatta allo schermo">⤢</button>
        <button type="button" className={pannello === 'immagine' ? 'rxv-btn on' : 'rxv-btn'} onClick={() => setPannello((p) => (p === 'immagine' ? null : 'immagine'))}>Immagine</button>
        <button type="button" className={pannello === 'elenco' ? 'rxv-btn on' : 'rxv-btn'} onClick={() => setPannello((p) => (p === 'elenco' ? null : 'elenco'))}>Misure ({doc.figure.length})</button>
        <button type="button" className="rxv-btn" onClick={scaricaPng} disabled={stato !== 'pronto'}>Scarica</button>
      </div>
      <button type="button" className="rxv-btn rxv-btn-pri" onClick={salva} disabled={stato !== 'pronto' || salvo === 'salvo'}>{salvo === 'salvo' ? 'Salvo…' : salvo === 'ok' ? 'Salvato ✓' : 'Salva'}</button>
    </header>
    {salvo === 'errore' && <div role="alert" className="rxv-avviso">Salvataggio non riuscito. Riprova.</div>}
    {!mmPerPx && stato === 'pronto' && <div className="rxv-avviso rxv-avviso-info">Per misure in millimetri usa <strong>Calibra</strong> su un oggetto di lunghezza nota.</div>}
    {mmPerPx && doc.fonteCalibrazione !== 'manuale' && stato === 'pronto' && <div className="rxv-avviso rxv-avviso-info">Calibrazione letta dal DICOM: nelle panoramiche l'ingrandimento varia da zona a zona, per misure precise usa <strong>Calibra</strong> vicino al punto da misurare.</div>}
    <div className="rxv-corpo">
      <div ref={contRef} className="rxv-tela" data-strumento={strumento}>
        <canvas ref={canvasRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} aria-label="Radiografia: usa gli strumenti per misurare e disegnare" />
        {stato === 'carico' && <div role="status" className="rxv-msg">Apro la radiografia…</div>}
        {stato === 'errore' && <div role="alert" className="rxv-msg rxv-err">{errore}</div>}
      </div>
      {pannello === 'immagine' && <aside className="rxv-lato" aria-label="Regolazioni immagine">
        <label className="rxv-slider">Luminosità<input type="range" min="-100" max="100" value={reg.luminosita} onChange={(e) => setReg((r) => ({ ...r, luminosita: Number(e.target.value) }))} /></label>
        <label className="rxv-slider">Contrasto<input type="range" min="-100" max="100" value={reg.contrasto} onChange={(e) => setReg((r) => ({ ...r, contrasto: Number(e.target.value) }))} /></label>
        <label className="rxv-slider">Nitidezza<input type="range" min="0" max="100" value={reg.nitidezza} onChange={(e) => setReg((r) => ({ ...r, nitidezza: Number(e.target.value) }))} /></label>
        <label className="rxv-check"><input type="checkbox" checked={reg.inverti} onChange={(e) => setReg((r) => ({ ...r, inverti: e.target.checked }))} /> Inverti (negativo)</label>
        <button type="button" className="rxv-btn" onClick={() => setReg(REG0)}>Ripristina</button>
        {info && <dl className="rxv-info">
          {info.modalita && <><dt>Modalità</dt><dd>{info.modalita}</dd></>}
          {info.data && <><dt>Data esame</dt><dd>{`${info.data.slice(6, 8)}/${info.data.slice(4, 6)}/${info.data.slice(0, 4)}`}</dd></>}
          {info.descrizione && <><dt>Descrizione</dt><dd>{info.descrizione}</dd></>}
          {info.produttore && <><dt>Apparecchio</dt><dd>{info.produttore}</dd></>}
        </dl>}
        {mmPerPx && <p className="rxv-nota">Scala: {fmtNum(1 / mmPerPx)} pixel per mm</p>}
      </aside>}
      {pannello === 'elenco' && <aside className="rxv-lato" aria-label="Elenco misure e disegni">
        {doc.figure.length === 0 && <p className="rxv-nota">Nessuna misura o disegno.</p>}
        <ul className="rxv-elenco">
          {doc.figure.map((f) => <li key={f.id}>
            <button type="button" className={f.id === selId ? 'on' : ''} onClick={() => { setSelId(f.id); setStrumento('sposta'); }}><i style={{ background: COLORI[f.tipo] }} />{descrivi(f, mmPerPx)}</button>
          </li>)}
        </ul>
      </aside>}
    </div>
    {opzioni}
    <nav className="rxv-strumenti" aria-label="Strumenti">
      {STRUMENTI_UI.map((s) => <button key={s.id} type="button" className={strumento === s.id ? 'on' : ''} aria-pressed={strumento === s.id} onClick={() => { setStrumento(s.id); setBozza(null); if (s.id !== 'sposta') setSelId(null); }} style={{ '--c': COLORI[s.id] || '#e2e8f0' }}>
        <Icona d={s.icona} /><span>{s.label}</span>
      </button>)}
    </nav>
  </div>, document.body);
}
