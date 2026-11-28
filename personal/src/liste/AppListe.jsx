// SPESA-REGALI (PO 2026-11-28, mockup C «Blocco e cartelle» approvato): «Spesa e regali». Due cartelle come in
// Esplora file: «Spesa» è un foglietto giallo con le cose da spuntare man mano; «Regali» ha una cartella per persona
// (Giulia, Martina…, si aggiungono; «Io» = la mia lista desideri) con le idee, il prezzo e lo stato Idea / Preso.
// Si salva subito; «Togli» archivia, non cancella. Si apre dentro Personal e come app a sé (/poliedron/liste/).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { archivioDb } from '../lib/supabasePersonal.js';
import {
  archiviaPersona, caricaListe, coloreNuovo, COLORE_IO, creaPersona, creaVoce, euro, iniziale, nomeCartella, ordinaPersone, ordinaSpesa, prezzo,
  riepilogoPersona, salvaPersona, salvaVoce, statoVoce, testoConta, testoSpesa, togliSpuntati, togliVoce,
} from '../lib/liste.js';
import { Conferma, Vuoto } from '../ui.jsx';
import { IconaColore } from '../IconeColore.jsx';
import './liste.css';

const oggi = () => new Date().toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
const Spunta = () => <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path d="m3 7.5 2.6 2.6L11 4.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Cartella = ({ size = 52 }) => <IconaColore id="esplora" size={size} className="pp-li-cartella-icona" />;

export function AppListe({ ctx }) {
  const [dati, setDati] = useState(null);
  const [tab, setTab] = useState('spesa');
  const [sel, setSel] = useState(null);
  useEffect(() => { let vivo = true; ctx.esegui(async () => { const d = await caricaListe(archivioDb); if (vivo) setDati(d); }); return () => { vivo = false; }; }, [ctx.esegui, ctx.versione]); // eslint-disable-line react-hooks/exhaustive-deps

  const persone = useMemo(() => ordinaPersone(dati?.persone || []), [dati]);
  const persona = persone.find((p) => p.id === sel) || persone.find((p) => !p.io) || persone[0] || null;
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
        {tab === 'regali' && persona && <><span aria-hidden="true">›</span><strong>{nomeCartella(persona)}</strong></>}
      </nav>
      <div className="pp-li-schede" role="tablist" aria-label="Spesa e regali">
        <button type="button" role="tab" aria-selected={tab === 'spesa'} onClick={() => setTab('spesa')}>
          <IconaColore id="listaSpesa" size={32} />
          <span><strong>Spesa</strong><span>{daPrendere ? `${daPrendere} da prendere` : 'Niente da prendere'}</span></span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'regali'} onClick={() => setTab('regali')}>
          <IconaColore id="regali" size={32} />
          <span><strong>Regali</strong><span>{persone.length ? `${persone.length} ${persone.length === 1 ? 'persona' : 'persone'}` : 'Aggiungi le persone'}</span></span>
        </button>
      </div>
      {tab === 'spesa'
        ? <Spesa voci={spesa} voce={voce} ctx={ctx} metti={metti} />
        : <Regali persone={persone} persona={persona} voci={dati.voci.filter((v) => v.lista === 'regali')} voce={voce} ctx={ctx} metti={metti} scegli={setSel} />}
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
function RigaModifica({ v, voce, regalo = false }) {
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
      <button type="button" className="pp-li-togli" onClick={() => voce.togli(v)} aria-label={`Togli ${v.testo}`}>Togli</button>
    </div>
  );
}

/* ---------- Regali: una cartella per persona ---------- */
function Regali({ persone, persona, voci, voce, ctx, metti, scegli }) {
  const [nuovaPersona, setNuovaPersona] = useState(null); // null = chiuso, '' = aperto
  const [idea, setIdea] = useState('');
  const [modifica, setModifica] = useState(false);
  const [archivia, setArchivia] = useState(false);
  const haIo = persone.some((p) => p.io);

  const crea = (nome, io = false) => ctx.esegui(async () => {
    const p = await creaPersona(archivioDb, { nome, io, colore: io ? COLORE_IO : coloreNuovo(persone), ordine: persone.filter((x) => !x.io).length });
    metti((d) => ({ persone: [...d.persone, p] }));
    scegli(p.id); setNuovaPersona(null);
  });
  const aggiungiIdea = () => { const t = idea.trim(); if (!t || !persona) return; setIdea(''); voce.nuova({ lista: 'regali', persona_id: persona.id, testo: t }); };
  const rinomina = (nome) => { const n = nome.trim(); if (!n || n === persona.nome) return; ctx.esegui(async () => { const p = await salvaPersona(archivioDb, persona.id, { nome: n }); metti((d) => ({ persone: d.persone.map((x) => (x.id === p.id ? p : x)) })); }); };
  const archiviaOra = () => ctx.esegui(async () => {
    await archiviaPersona(archivioDb, persona.id);
    metti((d) => ({ persone: d.persone.filter((x) => x.id !== persona.id) }));
    ctx.mostra?.(`${nomeCartella(persona)} archiviata`); setArchivia(false); setModifica(false); scegli(null);
  });

  const mie = persona ? voci.filter((v) => v.persona_id === persona.id) : [];
  const righe = [...mie.filter((v) => !v.preso), ...mie.filter((v) => v.preso)];
  const r = persona ? riepilogoPersona(persona, voci) : null;

  return (
    <section className="pp-li-regali" aria-label="Regali">
      <div className="pp-li-cartelle">
        {persone.map((p) => {
          const rp = riepilogoPersona(p, voci);
          return (
            <button key={p.id} type="button" className="pp-li-cartella" aria-pressed={persona?.id === p.id} onClick={() => { scegli(p.id); setModifica(false); setArchivia(false); }}>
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

      {!persona
        ? <p className="pp-li-nota">Crea una cartella per ogni persona (Giulia, Martina…) e una per te con «La mia lista»: dentro scrivi le idee regalo e le spunti quando le hai prese.</p>
        : <>
          <div className="pp-li-tabella">
            <div className="pp-li-intestazione" aria-hidden="true"><span /><span>Nome</span><span>Prezzo</span><span>Stato</span></div>
            {righe.map((v) => (modifica
              ? <RigaModifica key={v.id} v={v} voce={voce} regalo />
              : <button key={v.id} type="button" className="pp-li-idea" aria-pressed={v.preso} onClick={() => voce.cambia(v, { preso: !v.preso })}>
                  <span className={`pp-li-casella pp-li-casella-regalo${v.preso ? ' si' : ''}`}>{v.preso && <Spunta />}</span>
                  <span className="pp-li-idea-nome"><IconaColore id="regali" size={22} /><span>{v.testo}</span></span>
                  <span className="pp-li-prezzo">{v.prezzo === null || v.prezzo === undefined ? '—' : euro(v.prezzo)}</span>
                  <span className={`pp-li-stato${v.preso ? ' preso' : ''}`}>{statoVoce(v, persona)}</span>
                </button>))}
            <form className="pp-li-riga-form pp-li-nuova-idea" onSubmit={(e) => { e.preventDefault(); aggiungiIdea(); }}>
              <label className="pp-sr" htmlFor="pp-li-idea">Nuova idea regalo</label>
              <input id="pp-li-idea" value={idea} onChange={(e) => setIdea(e.target.value)} placeholder={persona.io ? 'Cosa vorrei…' : `Idea per ${persona.nome}…`} enterKeyHint="done" autoComplete="off" maxLength={200} />
              <button type="submit" className="pp-li-piu pp-li-piu-rosso" aria-label="Aggiungi idea">+</button>
            </form>
          </div>
          <p className="pp-li-riepilogo">
            {persona.io ? `${r.n} ${r.n === 1 ? 'desiderio' : 'desideri'}${r.totale ? ` · ${euro(r.totale)}` : ''}` : `${r.presi} di ${r.n} presi · spesi ${euro(r.spesi)}${r.totale ? ` su ${euro(r.totale)} di idee` : ''}`}
          </p>
          <div className="pp-li-azioni">
            <button type="button" className="pp-bottone pp-bottone-chiaro" aria-pressed={modifica} onClick={() => { setModifica(!modifica); setArchivia(false); }}>{modifica ? 'Fine' : 'Modifica'}</button>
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
          <p className="pp-li-nota">Tocca una riga per passarla da «{persona.io ? 'Vorrei' : 'Idea'}» a «Preso». Prezzo e nome si cambiano con «Modifica».</p>
        </>}
    </section>
  );
}
