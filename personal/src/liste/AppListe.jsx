// SPESA-REGALI (PO 2026-11-28, mockup C «Blocco e cartelle» approvato): «Spesa e regali». Due cartelle come in
// Esplora file: «Spesa» è un foglietto giallo con le cose da spuntare man mano; «Regali» ha una cartella per persona
// (Giulia, Martina…, si aggiungono; «Io» = la mia lista desideri) con le idee, il prezzo e lo stato Idea / Preso.
// Si salva subito; «Togli» archivia, non cancella. Si apre dentro Personal e come app a sé (/poliedron/liste/).
// Fase 2 (PO 2026-11-29): «Da foto» e «Fotocamera» leggono i regali da screenshot o foto (script dell'archivio,
// Claude o Gemini di riserva) e Luca sceglie a chi darli; quelli senza persona restano nella cartella «Da smistare».
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { archivioDb } from '../lib/supabasePersonal.js';
import {
  archiviaPersona, caricaListe, daSmistare, leggiRegaliDaFoto, MAX_FOTO, eliminaRegalo, totali, importo, quanti, STATI, statoDi, cambioStato, abbina, patchDaLetta, filtraEtichetta, totaliPerEtichetta, etichetteDisponibili, alternaEtichetta, etichetta as nomeEtichetta, SENZA_ETICHETTA, coloreNuovo, COLORE_IO, creaPersona, creaVoce, euro, iniziale, nomeCartella, ordinaPersone, ordinaSpesa, prezzo,
  riepilogoPersona, salvaPersona, salvaVoce, statoVoce, testoConta, testoSpesa, togliSpuntati, togliVoce,
} from '../lib/liste.js';
import { Conferma, Vuoto, tokenSessione } from '../ui.jsx';
import { URL_CARICAMENTO } from '../lib/archivio.js';
import { preparaFile } from '../lib/file.js';
import { IconaColore } from '../IconeColore.jsx';
import './liste.css';

const SMISTARE = '__smistare';
const oggi = () => new Date().toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const Spunta = () => <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path d="m3 7.5 2.6 2.6L11 4.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
// SPESA-REGALI fase 3: miniatura JPEG (lato lungo 320 px) da un'immagine intera o da un riquadro in millesimi.
async function miniatura(src, box = null) {
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Foto non leggibile')); i.src = src; });
  const sx = box ? (box.x / 1000) * img.naturalWidth : 0, sy = box ? (box.y / 1000) * img.naturalHeight : 0;
  const sw = box ? Math.min(img.naturalWidth - sx, (box.w / 1000) * img.naturalWidth) : img.naturalWidth;
  const sh = box ? Math.min(img.naturalHeight - sy, (box.h / 1000) * img.naturalHeight) : img.naturalHeight;
  if (sw < 8 || sh < 8) return null;
  const k = Math.min(1, 320 / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.78);
}
const fileComeUrl = (f) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ko(new Error('Foto non leggibile')); r.readAsDataURL(f); });
const Miniatura = ({ v, size = 36 }) => (v.foto
  ? <img className="pp-li-mini" src={v.foto} alt="" width={size} height={size} />
  : <span className="pp-li-mini pp-li-mini-vuota" style={{ width: size, height: size }}><IconaColore id="regali" size={Math.round(size * 0.62)} /></span>);
const prezzoTesto = (v) => (v.prezzo === null || v.prezzo === undefined ? '—' : euro(importo(v)));
const Cestino = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>;
const Cartella = ({ size = 52 }) => <IconaColore id="esplora" size={size} className="pp-li-cartella-icona" />;

export function AppListe({ ctx }) {
  const [dati, setDati] = useState(null);
  const [tab, setTab] = useState('spesa');
  const [sel, setSel] = useState(null);
  useEffect(() => { let vivo = true; ctx.esegui(async () => { const d = await caricaListe(archivioDb); if (vivo) setDati(d); }); return () => { vivo = false; }; }, [ctx.esegui, ctx.versione]); // eslint-disable-line react-hooks/exhaustive-deps

  const persone = useMemo(() => ordinaPersone(dati?.persone || []), [dati]);
  const nSmistare = dati ? daSmistare(dati.voci).length : 0;
  const smistare = sel === SMISTARE && nSmistare > 0;
  const persona = smistare ? null : persone.find((p) => p.id === sel) || persone.find((p) => !p.io) || persone[0] || null;
  const metti = useCallback((fn) => setDati((d) => ({ ...d, ...fn(d) })), []);

  const voce = {
    // Aggiornamento subito a schermo, poi il database; se non va, torna com'era.
    cambia: (v, patch) => {
      const prima = v;
      metti((d) => ({ voci: d.voci.map((x) => (x.id === v.id ? { ...x, ...patch } : x)) }));
      ctx.esegui(async () => {
        try { const nuovo = await salvaVoce(archivioDb, v.id, patch); metti((d) => ({ voci: d.voci.map((x) => (x.id === v.id ? nuovo : x)) })); }
        catch (e) { metti((d) => ({ voci: d.voci.map((x) => (x.id === v.id ? prima : x)) })); throw e; }
      });
    },
    nuova: (v) => ctx.esegui(async () => { const nuovo = await creaVoce(archivioDb, v); metti((d) => ({ voci: [...d.voci, nuovo] })); }),
    togli: (v) => ctx.esegui(async () => { await togliVoce(archivioDb, v.id); metti((d) => ({ voci: d.voci.filter((x) => x.id !== v.id) })); ctx.mostra?.(`«${v.testo}» tolto`); }),
  };

  if (!dati) return <Vuoto>Carico…</Vuoto>;
  const spesa = dati.voci.filter((v) => v.lista === 'spesa');
  const daPrendere = spesa.filter((v) => !v.preso).length;

  return (
    <div className="pp-li">
      <nav className="pp-li-percorso" aria-label="Percorso">
        <IconaColore id="esplora" size={22} />
        <span>Spesa e regali</span><span aria-hidden="true">›</span>
        <strong>{tab === 'spesa' ? 'Spesa' : 'Regali'}</strong>
        {tab === 'regali' && (persona || smistare) && <><span aria-hidden="true">›</span><strong>{smistare ? 'Da smistare' : nomeCartella(persona)}</strong></>}
      </nav>
      <div className="pp-li-schede" role="tablist" aria-label="Spesa e regali">
        <button type="button" role="tab" aria-selected={tab === 'spesa'} onClick={() => setTab('spesa')}>
          <IconaColore id="listaSpesa" size={32} />
          <span><strong>Spesa</strong><span>{daPrendere ? `${daPrendere} da prendere` : 'Niente da prendere'}</span></span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'regali'} onClick={() => setTab('regali')}>
          <IconaColore id="regali" size={32} />
          <span><strong>Regali</strong><span>{nSmistare ? `${nSmistare} da smistare` : persone.length ? `${persone.length} ${persone.length === 1 ? 'persona' : 'persone'}` : 'Aggiungi le persone'}</span></span>
        </button>
      </div>
      {tab === 'spesa'
        ? <Spesa voci={spesa} voce={voce} ctx={ctx} metti={metti} />
        : <Regali persone={persone} persona={persona} smistare={smistare} voci={dati.voci.filter((v) => v.lista === 'regali')} voce={voce} ctx={ctx} metti={metti} scegli={setSel} />}
    </div>
  );
}

/* ---------- Spesa: il foglietto giallo ---------- */
function Spesa({ voci, voce, ctx, metti }) {
  const [nuovo, setNuovo] = useState('');
  const [modifica, setModifica] = useState(false);
  const lista = ordinaSpesa(voci);
  const spuntati = voci.filter((v) => v.preso);
  const aggiungi = () => { const t = nuovo.trim(); if (!t) return; setNuovo(''); voce.nuova({ lista: 'spesa', testo: t }); };
  const togliTutti = () => ctx.esegui(async () => {
    const ids = spuntati.map((v) => v.id);
    await togliSpuntati(archivioDb, ids);
    metti((d) => ({ voci: d.voci.filter((x) => !ids.includes(x.id)) }));
    ctx.mostra?.(ids.length === 1 ? 'Tolta 1 cosa presa' : `Tolte ${ids.length} cose prese`);
  });
  const condividi = async () => {
    const testo = testoSpesa(voci);
    if (!testo) { ctx.mostra?.('Niente da prendere'); return; }
    try {
      if (navigator.share) await navigator.share({ title: 'Lista della spesa', text: testo });
      else { await navigator.clipboard.writeText(testo); ctx.mostra?.('Lista copiata'); }
    } catch (e) { if (e?.name !== 'AbortError') ctx.mostra?.('Condivisione non riuscita'); }
  };
  return (
    <section className="pp-li-spesa" aria-label="Lista della spesa">
      <div className="pp-li-foglio">
        <div className="pp-li-foglio-testa"><span>Lista della spesa</span><span>{oggi()}</span></div>
        <ul className="pp-li-righe">
          {lista.map((v) => (
            <li key={v.id}>
              {modifica
                ? <RigaModifica v={v} voce={voce} />
                : <button type="button" className="pp-li-riga" aria-pressed={v.preso} onClick={() => voce.cambia(v, { preso: !v.preso })}>
                    <span className="pp-li-casella">{v.preso && <Spunta />}</span>
                    <span className="pp-li-testo">{v.testo}</span>
                    {v.quantita && <span className="pp-li-qt">{v.quantita}</span>}
                  </button>}
            </li>
          ))}
        </ul>
        <form className="pp-li-nuova" onSubmit={(e) => { e.preventDefault(); aggiungi(); }}>
          <span className="pp-li-casella pp-li-casella-vuota" aria-hidden="true" />
          <label className="pp-sr" htmlFor="pp-li-nuova">Aggiungi alla spesa</label>
          <input id="pp-li-nuova" value={nuovo} onChange={(e) => setNuovo(e.target.value)} placeholder="Scrivi e premi Invio…" enterKeyHint="done" autoComplete="off" maxLength={200} />
          <button type="submit" className="pp-li-piu" aria-label="Aggiungi">+</button>
        </form>
      </div>
      {!lista.length && <p className="pp-li-nota">La lista è vuota: scrivi qui sopra le cose che servono e spuntale quando le metti nel carrello.</p>}
      <div className="pp-li-azioni">
        <button type="button" className="pp-bottone pp-bottone-chiaro" disabled={!spuntati.length} onClick={togliTutti}>Togli spuntati ({spuntati.length})</button>
        <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={condividi}>Condividi</button>
        <button type="button" className="pp-bottone pp-bottone-chiaro" aria-pressed={modifica} onClick={() => setModifica(!modifica)} disabled={!lista.length && !modifica}>{modifica ? 'Fine' : 'Modifica'}</button>
      </div>
    </section>
  );
}

// Una riga in «Modifica»: testo, quantità (o prezzo per i regali) e Togli. Salva quando si esce dal campo.
function RigaModifica({ v, voce, regalo = false, persone = null }) {
  const [testo, setTesto] = useState(v.testo);
  const [extra, setExtra] = useState(regalo ? (v.prezzo ?? '') : (v.quantita || ''));
  const salvaTesto = () => { const t = testo.trim(); if (!t) { setTesto(v.testo); return; } if (t !== v.testo) voce.cambia(v, { testo: t }); };
  const salvaExtra = () => {
    if (regalo) { const p = prezzo(extra); if (p !== (v.prezzo ?? null)) voce.cambia(v, { prezzo: p }); setExtra(p ?? ''); }
    else if (extra.trim() !== (v.quantita || '')) voce.cambia(v, { quantita: extra });
  };
  return (
    <div className="pp-li-riga pp-li-riga-modifica">
      <label className="pp-sr" htmlFor={`pp-li-t-${v.id}`}>Cosa</label>
      <input id={`pp-li-t-${v.id}`} value={testo} onChange={(e) => setTesto(e.target.value)} onBlur={salvaTesto} maxLength={200} />
      <label className="pp-sr" htmlFor={`pp-li-x-${v.id}`}>{regalo ? 'Prezzo' : 'Quantità'}</label>
      <input id={`pp-li-x-${v.id}`} className="pp-li-extra" value={extra} onChange={(e) => setExtra(e.target.value)} onBlur={salvaExtra} placeholder={regalo ? '€' : 'q.tà'} inputMode={regalo ? 'decimal' : 'text'} maxLength={40} />
      {persone && <SceltaPersona id={`pp-li-p-${v.id}`} persone={persone} valore={v.persona_id} onCambia={(id) => voce.cambia(v, { persona_id: id })} etichetta={`Sposta ${v.testo} a`} />}
      <button type="button" className="pp-li-togli" onClick={() => voce.togli(v)} aria-label={`Togli ${v.testo}`}>Togli</button>
    </div>
  );
}

// Menu «a chi»: le persone e «Da smistare» (nessuna persona).
function SceltaPersona({ id, persone, valore, onCambia, etichetta, vuota = 'Da smistare' }) {
  return (
    <>
      <label className="pp-sr" htmlFor={id}>{etichetta}</label>
      <select id={id} className="pp-li-a-chi" value={valore || ''} onChange={(e) => onCambia(e.target.value || null)}>
        <option value="">{vuota}</option>
        {persone.map((p) => <option key={p.id} value={p.id}>{p.io ? 'Io (desideri)' : p.nome}</option>)}
      </select>
    </>
  );
}

/* ---------- Regali: una cartella per persona ---------- */
function Regali({ persone, persona, smistare, voci, voce, ctx, metti, scegli }) {
  const [nuovaPersona, setNuovaPersona] = useState(null); // null = chiuso, '' = aperto
  const [idea, setIdea] = useState('');
  const [modifica, setModifica] = useState(false);
  const [archivia, setArchivia] = useState(false);
  const haIo = persone.some((p) => p.io);
  const [lette, setLette] = useState(null); // null = niente; { leggo: n } mentre legge; [] righe da scegliere
  // Etichette (Natale, Compleanno, Altro…): il filtro scelto vale per cartelle, righe e totali.
  const [filtro, setFiltro] = useState(null);
  const tutti = voci;
  voci = filtraEtichetta(tutti, filtro); // eslint-disable-line no-param-reassign
  const etichetteNuove = filtro && filtro !== SENZA_ETICHETTA ? [filtro] : [];
  const sm = daSmistare(voci);
  const fotoLette = useRef([]); // le immagini lette, per ritagliare le miniature
  const [aperta, setAperta] = useState(null); // id del regalo con la scheda aperta
  const [annulla, setAnnulla] = useState(null); // { v, timer } dell'ultimo regalo eliminato
  const inAttesa = useRef(null);

  // Eliminare: sparisce subito, «Annulla» per 6 secondi, poi la riga si cancella davvero.
  // Correzione 2026-11-29 (PO: "C'è uno sfarfallio da quando ho cercato di eliminare un prodotto"): la pulizia
  // dipendeva da `ctx`, che cambia a ogni giro; a ogni nuovo disegno ricancellava la stessa riga (senza azzerare
  // l'attesa) → cancellazioni ed errori in loop. Ora ctx sta in un ref e la pulizia gira solo all'uscita.
  const ctxRef = useRef(ctx); ctxRef.current = ctx;
  const cancellaOra = useCallback((v) => ctxRef.current.esegui(async () => { await eliminaRegalo(archivioDb, v.id); }), []);
  useEffect(() => () => { const x = inAttesa.current; inAttesa.current = null; if (x) { clearTimeout(x.timer); cancellaOra(x.v); } }, [cancellaOra]);
  const elimina = (v) => {
    const prima = inAttesa.current;
    if (prima) { clearTimeout(prima.timer); cancellaOra(prima.v); }
    metti((d) => ({ voci: d.voci.filter((x) => x.id !== v.id) }));
    const timer = setTimeout(() => { inAttesa.current = null; setAnnulla(null); cancellaOra(v); }, 6000);
    inAttesa.current = { v, timer }; setAnnulla({ v }); setAperta(null);
  };
  const ripristina = () => {
    const x = inAttesa.current; if (!x) return;
    clearTimeout(x.timer); inAttesa.current = null; setAnnulla(null);
    metti((d) => ({ voci: [...d.voci, x.v] }));
  };
  const regaloAperto = aperta ? tutti.find((v) => v.id === aperta) : null;

  // «Da foto» / «Fotocamera»: le foto vanno allo script, tornano gli articoli e Luca sceglie a chi darli.
  const leggiFoto = async (files) => {
    const scelte = [...(files || [])].filter((f) => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name)).slice(0, MAX_FOTO);
    if (!scelte.length) return;
    if (files.length > MAX_FOTO) ctx.mostra?.(`Leggo le prime ${MAX_FOTO} foto`);
    setLette({ leggo: scelte.length });
    try {
      const immagini = await Promise.all(scelte.map((f) => preparaFile(f)));
      fotoLette.current = immagini.map((f) => `data:${f.mime};base64,${f.dati}`);
      const righe = await leggiRegaliDaFoto({ token: await tokenSessione(), url: URL_CARICAMENTO, immagini });
      if (!righe.length) { ctx.mostra?.('Nessun articolo trovato nelle foto'); setLette(null); return; }
      // Un articolo già presente (stesso nome) si aggiorna invece di duplicarlo; gli altri si scelgono a chi (o Da smistare).
      setLette(abbina(righe, tutti).map((x, i) => ({ ...x, chiave: i, persona_id: null })));
    } catch (e) { ctx.mostra?.(e.message || 'Lettura non riuscita'); setLette(null); }
  };
  const salvaLette = () => ctx.esegui(async () => {
    const da = lette.filter((x) => x.scelta);
    const nuove = [], cambiate = [];
    for (const x of da) {
      let foto = null;
      const src = x.immagine !== null && x.immagine !== undefined ? fotoLette.current[x.immagine] : null;
      if (src && x.riquadro) foto = await miniatura(src, x.riquadro).catch(() => null);
      const esistente = x.aggiorna ? tutti.find((v) => v.id === x.aggiorna) : null;
      if (esistente) {
        const patch = patchDaLetta(esistente, x, foto);
        if (Object.keys(patch).length) cambiate.push(await salvaVoce(archivioDb, esistente.id, patch));
      } else {
        nuove.push(await creaVoce(archivioDb, { lista: 'regali', persona_id: x.persona_id, testo: x.testo, titolo: x.titolo, prezzo: x.prezzo, quantita: x.quantita, negozio: x.negozio, foto, etichette: etichetteNuove }));
      }
    }
    fotoLette.current = [];
    metti((d) => ({ voci: [...d.voci.map((v) => cambiate.find((c) => c.id === v.id) || v), ...nuove] }));
    const senza = nuove.filter((x) => !x.persona_id).length;
    ctx.mostra?.([nuove.length && `${nuove.length} ${nuove.length === 1 ? 'idea aggiunta' : 'idee aggiunte'}`, cambiate.length && `${cambiate.length} ${cambiate.length === 1 ? 'aggiornata' : 'aggiornate'} (foto e titolo)`, senza && `${senza} da smistare`].filter(Boolean).join(', ') || 'Niente da cambiare');
    setLette(null);
    if (senza) scegli(SMISTARE);
  });

  const crea = (nome, io = false) => ctx.esegui(async () => {
    const p = await creaPersona(archivioDb, { nome, io, colore: io ? COLORE_IO : coloreNuovo(persone), ordine: persone.filter((x) => !x.io).length });
    metti((d) => ({ persone: [...d.persone, p] }));
    scegli(p.id); setNuovaPersona(null);
  });
  const aggiungiIdea = () => { const t = idea.trim(); if (!t || !persona) return; setIdea(''); voce.nuova({ lista: 'regali', persona_id: persona.id, testo: t, etichette: etichetteNuove }); };
  const rinomina = (nome) => { const n = nome.trim(); if (!n || n === persona.nome) return; ctx.esegui(async () => { const p = await salvaPersona(archivioDb, persona.id, { nome: n }); metti((d) => ({ persone: d.persone.map((x) => (x.id === p.id ? p : x)) })); }); };
  const archiviaOra = () => ctx.esegui(async () => {
    await archiviaPersona(archivioDb, persona.id);
    metti((d) => ({ persone: d.persone.filter((x) => x.id !== persona.id) }));
    ctx.mostra?.(`${nomeCartella(persona)} archiviata`); setArchivia(false); setModifica(false); scegli(null);
  });

  const mie = persona ? voci.filter((v) => v.persona_id === persona.id) : [];
  const righe = [...mie.filter((v) => !v.preso), ...mie.filter((v) => v.preso)];

  return (
    <section className="pp-li-regali" aria-label="Regali">
      <div className="pp-li-foto">
        <label className="pp-bottone pp-bottone-chiaro pp-li-foto-bottone">
          <input type="file" accept="image/*" multiple className="pp-sr" onChange={(e) => { leggiFoto(e.target.files); e.target.value = ''; }} />
          Da foto
        </label>
        <label className="pp-bottone pp-bottone-chiaro pp-li-foto-bottone">
          <input type="file" accept="image/*" capture="environment" className="pp-sr" onChange={(e) => { leggiFoto(e.target.files); e.target.value = ''; }} />
          Fotocamera
        </label>
        <span className="pp-li-nota">Screenshot del carrello o foto: leggo i regali e scegli a chi darli</span>
      </div>
      <FiltroEtichette voci={tutti.filter((v) => !persone.some((p) => p.io && p.id === v.persona_id))} filtro={filtro} onFiltro={setFiltro} />
      {lette?.leggo && <p className="pp-li-leggo" role="status">Leggo {lette.leggo === 1 ? 'la foto' : `${lette.leggo} foto`}…</p>}
      {Array.isArray(lette) && <Lette righe={lette} setRighe={setLette} persone={persone} onSalva={salvaLette} onAnnulla={() => setLette(null)} />}
      <div className="pp-li-cartelle">
        {sm.length > 0 && (
          <button type="button" className="pp-li-cartella" aria-pressed={smistare} onClick={() => { scegli(SMISTARE); setModifica(false); setArchivia(false); }}>
            <span className="pp-li-cartella-disegno"><Cartella /><span className="pp-li-iniziale pp-li-iniziale-smistare">{sm.length}</span></span>
            <strong>Da smistare</strong>
            <span>scegli a chi</span>
          </button>
        )}
        {persone.map((p) => {
          const rp = riepilogoPersona(p, voci);
          return (
            <button key={p.id} type="button" className="pp-li-cartella" aria-pressed={!smistare && persona?.id === p.id} onClick={() => { scegli(p.id); setModifica(false); setArchivia(false); }}>
              <span className="pp-li-cartella-disegno"><Cartella /><span className="pp-li-iniziale" style={{ background: p.colore }}>{iniziale(p.nome)}</span></span>
              <strong>{p.io ? 'Io' : p.nome}</strong>
              <span>{testoConta(p, rp)}</span>
            </button>
          );
        })}
        <button type="button" className="pp-li-cartella pp-li-cartella-nuova" onClick={() => setNuovaPersona(nuovaPersona === null ? '' : null)} aria-expanded={nuovaPersona !== null}>
          <span className="pp-li-piu-grande" aria-hidden="true">+</span>
          <strong>Nuova persona</strong>
        </button>
      </div>
      {nuovaPersona !== null && (
        <form className="pp-li-riga-form" onSubmit={(e) => { e.preventDefault(); if (nuovaPersona.trim()) crea(nuovaPersona.trim()); }}>
          <label className="pp-sr" htmlFor="pp-li-persona">Nome della persona</label>
          <input id="pp-li-persona" value={nuovaPersona} onChange={(e) => setNuovaPersona(e.target.value)} placeholder="Nome (es. Papà)" autoFocus maxLength={80} autoComplete="off" />
          <button type="submit" className="pp-bottone" disabled={!nuovaPersona.trim()}>Crea</button>
          {!haIo && <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => crea('Io', true)}>La mia lista</button>}
        </form>
      )}

      {smistare && !sm.length && <p className="pp-li-nota">Nessun regalo da smistare con l'etichetta «{filtro === SENZA_ETICHETTA ? 'Senza etichetta' : filtro}».</p>}
      {smistare
        ? <Smistare voci={sm} persone={persone} voce={voce} ctx={ctx} metti={metti} onApri={(v) => setAperta(v.id)} onElimina={elimina} />
        : !persona
        ? <p className="pp-li-nota">Crea una cartella per ogni persona (Giulia, Martina…) e una per te con «La mia lista»: dentro scrivi le idee regalo e le spunti quando le hai prese.</p>
        : <>
          <div className="pp-li-tabella">
            <div className="pp-li-intestazione" aria-hidden="true"><span /><span>Regalo</span><span>Prezzo</span><span /></div>
            {righe.map((v) => <RigaRegalo key={v.id} v={v} persona={persona} onSpunta={() => voce.cambia(v, cambioStato(v, v.preso ? 'idea' : 'ordinato'))} onApri={() => setAperta(v.id)} onElimina={() => elimina(v)} />)}
            <Totale voci={mie} io={persona.io} />
            <form className="pp-li-riga-form pp-li-nuova-idea" onSubmit={(e) => { e.preventDefault(); aggiungiIdea(); }}>
              <label className="pp-sr" htmlFor="pp-li-idea">Nuova idea regalo</label>
              <input id="pp-li-idea" value={idea} onChange={(e) => setIdea(e.target.value)} placeholder={persona.io ? 'Cosa vorrei…' : `Idea per ${persona.nome}…`} enterKeyHint="done" autoComplete="off" maxLength={200} />
              <button type="submit" className="pp-li-piu pp-li-piu-rosso" aria-label="Aggiungi idea">+</button>
            </form>
          </div>
          <div className="pp-li-azioni">
            <button type="button" className="pp-bottone pp-bottone-chiaro" aria-pressed={modifica} onClick={() => { setModifica(!modifica); setArchivia(false); }}>{modifica ? 'Fine' : 'Modifica cartella'}</button>
          </div>
          {modifica && (
            <div className="pp-li-persona-modifica">
              {!persona.io && <>
                <label htmlFor="pp-li-nome">Nome della cartella</label>
                <input id="pp-li-nome" defaultValue={persona.nome} key={persona.id} onBlur={(e) => rinomina(e.target.value)} maxLength={80} />
              </>}
              {archivia
                ? <Conferma testo={`Archiviare la cartella ${nomeCartella(persona)}? Non compare più qui; le idee restano nel database.`} etichetta="Archivia" onSi={archiviaOra} onNo={() => setArchivia(false)} />
                : <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => setArchivia(true)}>Archivia cartella</button>}
            </div>
          )}
          <p className="pp-li-nota">Tocca un regalo per la sua scheda (foto, titolo completo, ordinato o arrivato, prezzo, link). La casella lo segna ordinato; il cestino lo elimina.</p>
        </>}
      {voci.length > 0 && <TotaleRegali voci={voci} persone={persone} filtro={filtro} />}
      {annulla && (
        <div className="pp-li-annulla" role="status">
          <span>Eliminato «{annulla.v.testo}»</span>
          <button type="button" onClick={ripristina}>Annulla</button>
        </div>
      )}
      {regaloAperto && <Scheda v={regaloAperto} persone={persone} voce={voce} etichette={etichetteDisponibili(tutti)} onElimina={() => elimina(regaloAperto)} onChiudi={() => setAperta(null)} ctx={ctx} />}
    </section>
  );
}

/* ---------- Una riga regalo: casella, miniatura e nome (apre la scheda), prezzo, cestino ---------- */
function RigaRegalo({ v, persona, onSpunta, onApri, onElimina, aChi = null }) {
  const stato = statoDi(v);
  return (
    <div className={`pp-li-idea${v.preso ? ' preso' : ''}`}>
      {onSpunta
        ? <button type="button" className={`pp-li-casella pp-li-casella-regalo${v.preso ? ' si' : ''}`} aria-pressed={v.preso} aria-label={`${v.testo}: ${v.preso ? 'ordinato' : 'segna ordinato'}`} onClick={onSpunta}>{v.preso && <Spunta />}</button>
        : <span />}
      <button type="button" className="pp-li-idea-apri" onClick={onApri} aria-label={`Scheda di ${v.testo}`}>
        <Miniatura v={v} />
        <span className="pp-li-idea-testi">
          <span className="pp-li-idea-titolo">{v.testo}{quanti(v) > 1 ? ` ×${quanti(v)}` : ''}</span>
          <span className={`pp-li-idea-sotto s-${stato}`}>{[statoVoce(v, persona), ...(v.etichette || []), v.negozio].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      <span className="pp-li-prezzo">{prezzoTesto(v)}</span>
      {aChi}
      <button type="button" className="pp-li-cestino" onClick={onElimina} aria-label={`Elimina ${v.testo}`}><Cestino /></button>
    </div>
  );
}

/* ---------- Filtro per etichetta con il totale di ognuna ---------- */
function FiltroEtichette({ voci, filtro, onFiltro }) {
  const per = totaliPerEtichetta(voci);
  const tot = totali(voci);
  return (
    <div className="pp-li-filtro" role="group" aria-label="Filtra per etichetta">
      <button type="button" aria-pressed={!filtro} onClick={() => onFiltro(null)}><span>Tutti</span><small>{euro(tot.totale)}</small></button>
      {per.map((x) => (
        <button key={x.etichetta} type="button" aria-pressed={filtro === x.etichetta} onClick={() => onFiltro(filtro === x.etichetta ? null : x.etichetta)}>
          <span>{x.etichetta === SENZA_ETICHETTA ? 'Senza etichetta' : x.etichetta}</span><small>{x.n ? euro(x.totale) : '—'}</small>
        </button>
      ))}
    </div>
  );
}

/* ---------- Totali ---------- */
function Totale({ voci, io = false, etichetta = 'Totale' }) {
  const t = totali(voci);
  if (!t.n) return null;
  return (
    <div className="pp-li-totale">
      <span>{etichetta}{t.senzaPrezzo ? <small> ({t.senzaPrezzo} senza prezzo)</small> : null}</span>
      <strong>{euro(t.totale)}</strong>
      {!io && <span className="pp-li-totale-presi">Ordinati {t.presi} di {t.n}: {euro(t.spesi)} · da prendere {euro(Math.round((t.totale - t.spesi) * 100) / 100)}</span>}
    </div>
  );
}
function TotaleRegali({ voci, persone, filtro = null }) {
  const etichettaTitolo = !filtro ? 'Tutti i regali' : filtro === SENZA_ETICHETTA ? 'Regali senza etichetta' : `Regali · ${filtro}`;
  const io = new Set(persone.filter((p) => p.io).map((p) => p.id));
  const altri = voci.filter((v) => !io.has(v.persona_id));
  const t = totali(altri);
  if (!t.n) return null;
  return (
    <section className="pp-li-totale-tutti" aria-label="Totale di tutti i regali">
      <strong>{etichettaTitolo}</strong>
      <span>{t.n} regali · {euro(t.totale)}</span>
      <span>Ordinati {euro(t.spesi)} · da prendere {euro(Math.round((t.totale - t.spesi) * 100) / 100)}</span>
    </section>
  );
}

/* ---------- La scheda del regalo ---------- */
function Scheda({ v, persone, voce, etichette = [], onElimina, onChiudi, ctx }) {
  const [conferma, setConferma] = useState(false);
  const [nuovaEt, setNuovaEt] = useState('');
  const mie = v.etichette || [];
  const tutteEt = [...etichette, ...mie.filter((e) => !etichette.some((x) => x.toLowerCase() === e.toLowerCase()))];
  const aggiungiEt = () => { const e = nomeEtichetta(nuovaEt); if (!e) return; setNuovaEt(''); voce.cambia(v, { etichette: alternaEtichetta(mie.filter((x) => x.toLowerCase() !== e.toLowerCase()), e) }); };
  const stato = statoDi(v);
  const salvaSe = (campo, valore, prima) => { if (String(valore ?? '') !== String(prima ?? '')) voce.cambia(v, { [campo]: valore }); };
  const nuovaFoto = async (f) => { if (!f) return; try { const url = await fileComeUrl(f); const foto = await miniatura(url); if (foto) voce.cambia(v, { foto }); } catch (e) { ctx.mostra?.(e.message); } };
  useEffect(() => { const esc = (e) => { if (e.key === 'Escape') onChiudi(); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, [onChiudi]);
  return (
    <div className="pp-li-velo" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <section className="pp-li-scheda" role="dialog" aria-modal="true" aria-label={`Scheda di ${v.testo}`}>
        <div className="pp-li-scheda-testa">
          <strong>Scheda regalo</strong>
          <button type="button" className="pp-li-chiudi" onClick={onChiudi} aria-label="Chiudi">×</button>
        </div>
        <div className="pp-li-scheda-foto">
          {v.foto ? <img src={v.foto} alt={v.testo} /> : <span className="pp-li-mini-vuota"><IconaColore id="regali" size={56} /></span>}
          <div className="pp-li-scheda-foto-azioni">
            <label className="pp-bottone pp-bottone-chiaro pp-li-foto-bottone"><input type="file" accept="image/*" className="pp-sr" onChange={(e) => { nuovaFoto(e.target.files?.[0]); e.target.value = ''; }} />{v.foto ? 'Cambia foto' : 'Aggiungi foto'}</label>
            <label className="pp-bottone pp-bottone-chiaro pp-li-foto-bottone"><input type="file" accept="image/*" capture="environment" className="pp-sr" onChange={(e) => { nuovaFoto(e.target.files?.[0]); e.target.value = ''; }} />Fotocamera</label>
          </div>
        </div>
        <div className="pp-li-stati" role="group" aria-label="Stato">
          {STATI.map(([k, nome]) => <button key={k} type="button" aria-pressed={stato === k} className={`s-${k}`} onClick={() => voce.cambia(v, cambioStato(v, k))}>{nome}</button>)}
        </div>
        {(v.ordinato_il || v.arrivato_il) && <p className="pp-li-nota">{[v.ordinato_il && `Ordinato il ${dataIt(v.ordinato_il)}`, v.arrivato_il && `arrivato il ${dataIt(v.arrivato_il)}`].filter(Boolean).join(', ')}</p>}
        <div className="pp-li-etichette" role="group" aria-label="Etichette">
          {tutteEt.map((e) => <button key={e} type="button" aria-pressed={mie.some((x) => x.toLowerCase() === e.toLowerCase())} onClick={() => voce.cambia(v, { etichette: alternaEtichetta(mie, e) })}>{e}</button>)}
          <form className="pp-li-etichetta-nuova" onSubmit={(ev) => { ev.preventDefault(); aggiungiEt(); }}>
            <label className="pp-sr" htmlFor="pp-li-c-et">Nuova etichetta</label>
            <input id="pp-li-c-et" value={nuovaEt} onChange={(ev) => setNuovaEt(ev.target.value)} placeholder="+ etichetta" maxLength={30} />
          </form>
        </div>
        <div className="pp-li-campi">
          <label htmlFor="pp-li-c-testo">Nome</label>
          <input id="pp-li-c-testo" key={`t${v.id}`} defaultValue={v.testo} maxLength={200} onBlur={(e) => { const t = e.target.value.trim(); if (t) salvaSe('testo', t, v.testo); else e.target.value = v.testo; }} />
          <label htmlFor="pp-li-c-titolo">Titolo completo</label>
          <textarea id="pp-li-c-titolo" key={`ti${v.id}`} defaultValue={v.titolo || ''} rows={3} maxLength={600} placeholder="Il titolo intero del prodotto" onBlur={(e) => salvaSe('titolo', e.target.value.trim() || null, v.titolo)} />
          <label htmlFor="pp-li-c-chi">Per chi</label>
          <SceltaPersona id="pp-li-c-chi" persone={persone} valore={v.persona_id} onCambia={(id) => voce.cambia(v, { persona_id: id })} etichetta="Per chi" />
          <div className="pp-li-campi-due">
            <span><label htmlFor="pp-li-c-prezzo">Prezzo (€)</label>
              <input id="pp-li-c-prezzo" key={`p${v.id}`} inputMode="decimal" defaultValue={v.prezzo === null || v.prezzo === undefined ? '' : String(v.prezzo).replace('.', ',')} onBlur={(e) => { const p = prezzo(e.target.value); if (p !== (v.prezzo ?? null)) voce.cambia(v, { prezzo: p }); e.target.value = p === null ? '' : String(p).replace('.', ','); }} /></span>
            <span><label htmlFor="pp-li-c-q">Quantità</label>
              <input id="pp-li-c-q" key={`q${v.id}`} inputMode="numeric" defaultValue={v.quantita || ''} placeholder="1" maxLength={40} onBlur={(e) => salvaSe('quantita', e.target.value.trim() || null, v.quantita)} /></span>
          </div>
          {quanti(v) > 1 && v.prezzo !== null && v.prezzo !== undefined && <p className="pp-li-nota">Totale: {euro(importo(v))}</p>}
          <label htmlFor="pp-li-c-negozio">Negozio</label>
          <input id="pp-li-c-negozio" key={`n${v.id}`} defaultValue={v.negozio || ''} maxLength={80} placeholder="Amazon, negozio in centro…" onBlur={(e) => salvaSe('negozio', e.target.value.trim() || null, v.negozio)} />
          <label htmlFor="pp-li-c-link">Link</label>
          <span className="pp-li-link">
            <input id="pp-li-c-link" key={`l${v.id}`} type="url" defaultValue={v.link || ''} maxLength={2000} placeholder="https://…" onBlur={(e) => salvaSe('link', e.target.value.trim() || null, v.link)} />
            {v.link && <a className="pp-bottone pp-bottone-chiaro" href={v.link} target="_blank" rel="noopener noreferrer">Apri</a>}
          </span>
          <label htmlFor="pp-li-c-note">Note</label>
          <textarea id="pp-li-c-note" key={`no${v.id}`} defaultValue={v.note || ''} rows={2} maxLength={2000} placeholder="Taglia, colore, dove tenerlo nascosto…" onBlur={(e) => salvaSe('note', e.target.value.trim() || null, v.note)} />
        </div>
        <div className="pp-li-azioni">
          {conferma
            ? <Conferma testo={`Eliminare «${v.testo}»?`} etichetta="Elimina" onSi={onElimina} onNo={() => setConferma(false)} />
            : <button type="button" className="pp-bottone pp-bottone-chiaro pp-li-elimina" onClick={() => setConferma(true)}>Elimina regalo</button>}
          <button type="button" className="pp-bottone" onClick={onChiudi}>Fatto</button>
        </div>
      </section>
    </div>
  );
}
const dataIt = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

/* ---------- Da smistare: scegli a chi dare ogni idea ---------- */
function Smistare({ voci, persone, voce, ctx, metti, onApri, onElimina }) {
  const [tutti, setTutti] = useState('');
  const mettiTutti = () => {
    if (!tutti) return;
    const ids = voci.map((v) => v.id);
    ctx.esegui(async () => {
      for (const v of voci) await salvaVoce(archivioDb, v.id, { persona_id: tutti });
      metti((d) => ({ voci: d.voci.map((x) => (ids.includes(x.id) ? { ...x, persona_id: tutti } : x)) }));
      ctx.mostra?.(`${ids.length} ${ids.length === 1 ? 'idea spostata' : 'idee spostate'}`);
    });
  };
  return (
    <>
      <div className="pp-li-tabella">
        {voci.map((v) => (
          <RigaRegalo key={v.id} v={v} onApri={() => onApri(v)} onElimina={() => onElimina(v)}
            aChi={<span className="pp-li-smista-chi"><SceltaPersona id={`pp-li-s-${v.id}`} persone={persone} valore={null} onCambia={(id) => id && voce.cambia(v, { persona_id: id })} etichetta={`A chi dare ${v.testo}`} vuota="A chi…" /></span>} />
        ))}
        <Totale voci={voci} io etichetta="Totale da smistare" />
      </div>
      {persone.length > 0 && (
        <div className="pp-li-riga-form">
          <SceltaPersona id="pp-li-tutti" persone={persone} valore={tutti} onCambia={(id) => setTutti(id || '')} etichetta="Metti tutte a" vuota="Metti tutte a…" />
          <button type="button" className="pp-bottone" disabled={!tutti} onClick={mettiTutti}>Sposta tutte</button>
        </div>
      )}
      <p className="pp-li-nota">Scegli a chi dare ogni idea: passa nella sua cartella. Tocca il nome per la scheda; il cestino elimina.</p>
    </>
  );
}

/* ---------- Articoli letti dalle foto: quali tenere e a chi ---------- */
function Lette({ righe, setRighe, persone, onSalva, onAnnulla }) {
  const cambia = (k, patch) => setRighe(righe.map((x) => (x.chiave === k ? { ...x, ...patch } : x)));
  const scelte = righe.filter((x) => x.scelta).length;
  const aggiornate = righe.filter((x) => x.scelta && x.aggiorna).length;
  return (
    <section className="pp-li-lette" aria-label="Regali letti dalle foto">
      <div className="pp-li-lette-testa">
        <strong>Trovati {righe.length} articoli</strong>
        <SceltaPersona id="pp-li-lette-tutti" persone={persone} valore="" onCambia={(id) => setRighe(righe.map((x) => (x.scelta ? { ...x, persona_id: id } : x)))} etichetta="Metti tutti i selezionati a" vuota="Tutti a… (Da smistare)" />
      </div>
      <ul className="pp-li-lette-lista">
        {righe.map((x) => (
          <li key={x.chiave} className={x.scelta ? '' : 'spento'}>
            <label className="pp-li-lette-scelta">
              <input type="checkbox" checked={x.scelta} onChange={(e) => cambia(x.chiave, { scelta: e.target.checked })} />
              <span><strong>{x.testo}</strong><span>{[x.prezzo !== null ? euro(x.prezzo) : null, x.quantita ? `×${x.quantita}` : null, x.negozio].filter(Boolean).join(' · ')}</span></span>
            </label>
            {x.aggiornaId && (
              <label className="pp-li-lette-aggiorna">
                <input type="checkbox" checked={Boolean(x.aggiorna)} onChange={(e) => cambia(x.chiave, { aggiorna: e.target.checked ? x.aggiornaId : null })} />
                <span>Già presente: aggiorna «{x.aggiornaNome}»</span>
              </label>
            )}
            {!x.aggiorna && <SceltaPersona id={`pp-li-l-${x.chiave}`} persone={persone} valore={x.persona_id} onCambia={(id) => cambia(x.chiave, { persona_id: id })} etichetta={`A chi dare ${x.testo}`} />}
          </li>
        ))}
      </ul>
      <div className="pp-li-azioni">
        <button type="button" className="pp-bottone" disabled={!scelte} onClick={onSalva}>{aggiornate ? `Salva (${scelte - aggiornate} nuove, ${aggiornate} aggiornate)` : `Aggiungi ${scelte} ${scelte === 1 ? 'idea' : 'idee'}`}</button>
        <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={onAnnulla}>Annulla</button>
      </div>
    </section>
  );
}
