import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QuoteDeliveryActions from './QuoteDeliveryActions.jsx';
import { archivePreventivo, loadPreventivo, preventiviEmessiPiano, quoteRequestId } from '../lib/preventivi.js';
import { supabase } from '../lib/supabase.js';
import Ic from './ui/Ic.jsx';
import { lockPageScroll } from './ui/Modal.jsx';
import { preventivoIdentico } from '../lib/domain/flussoPiano.js';
import { totaliPreventivo, euroIt } from '../lib/documenti/preventivoPdf.js';
import './PreventivoRapido.css';

const PdfViewerModal = lazy(() => import('./ui/PdfViewerModal.jsx'));

/* PREVENTIVO-TRE-TOCCHI (PO 2026-12-21): il preventivo di un piano, uguale ovunque si apra (Denti e
   cure, Piani, appuntamento). Si vede cosa parte e quanto fa, si manda con un tocco e, quando il
   paziente risponde, si segna accettato qui. Se il piano non è cambiato si rimanda lo stesso
   documento invece di archiviarne un altro uguale. */
export default function PdfView({ pl, paz, si, onClose, onAccetta, onModifica, documentClient, preventivi, zIndex = 3000 }) {
  documentClient = documentClient || supabase;
  const { subtotale, sconto, scontato, totale } = totaliPreventivo(pl);
  const archiveId = useRef(quoteRequestId()), occupato = useRef(false), titolo = useRef(null), foglio = useRef(null);
  const chiudi = useRef(onClose); chiudi.current = onClose;
  const [pdf, setPdf] = useState(null), [errore, setErrore] = useState(''), [apre, setApre] = useState(false);

  const prepare = async () => {
    let emessi = preventivi;
    if (!emessi?.length) { try { emessi = await preventiviEmessiPiano(documentClient, pl.id); } catch { emessi = []; } }
    const uguale = preventivoIdentico(emessi, pl);
    if (uguale) return loadPreventivo(documentClient, uguale.id);
    return archivePreventivo(documentClient, { id: archiveId.current, piano: pl, paziente: paz, si });
  };
  const anteprima = async () => {
    if (apre) return;
    setErrore(''); setApre(true);
    try { setPdf(await prepare()); } catch (e) { setErrore(e?.message || 'PDF non disponibile. Riprova.'); } finally { setApre(false); }
  };
  useEffect(() => {
    const prima = document.activeElement, sblocca = lockPageScroll();
    titolo.current?.focus({ preventScroll: true });
    const tasti = (e) => {
      if (e.key === 'Escape' && !occupato.current && !document.querySelector('.preventivo-rapido-pdf')) chiudi.current?.();
      if (e.key !== 'Tab' || !foglio.current?.contains(document.activeElement)) return;
      const giro = [...foglio.current.querySelectorAll('button:not(:disabled)')];
      if (e.shiftKey && [giro[0], titolo.current].includes(document.activeElement)) { e.preventDefault(); giro.at(-1)?.focus(); }
      else if (!e.shiftKey && document.activeElement === giro.at(-1)) { e.preventDefault(); giro[0]?.focus(); }
    };
    document.addEventListener('keydown', tasti);
    return () => { document.removeEventListener('keydown', tasti); sblocca(); if (prima?.isConnected) prima.focus({ preventScroll: true }); };
  }, []);

  const nome = [paz?.nome, paz?.cognome].filter(Boolean).join(' '), voci = pl.voci || [], stato = pl.stato || 'attivo';
  return createPortal(<div className="preventivo-rapido" style={{ zIndex, paddingTop: 'max(24px, env(safe-area-inset-top))' }} onClick={(e) => { if (e.target === e.currentTarget && !occupato.current) onClose(); }}>
    <section ref={foglio} role="dialog" aria-modal="true" aria-labelledby="preventivo-rapido-titolo">
      <header>
        <div><h2 id="preventivo-rapido-titolo" ref={titolo} tabIndex={-1}>Preventivo{nome ? ` per ${nome}` : ''}</h2><p>{pl.titolo || 'Piano di cura'}</p></div>
        <button type="button" className="preventivo-rapido-chiudi" aria-label="Chiudi" onClick={() => { if (!occupato.current) onClose(); }}><Ic n="x" s={20} c="currentColor" /></button>
      </header>
      <ul>{voci.map((v, i) => <li key={i}><span className={v.dente ? 'is-dente' : ''}>{v.dente || 'Bocca'}</span><strong>{v.prestazione}</strong><b>{euroIt(v.prezzo)}</b></li>)}</ul>
      <footer>
        {scontato > 0 && <p className="preventivo-rapido-sconto"><span>Sconto{pl.scontoTipo === 'pct' ? ` ${sconto}%` : ''} su {euroIt(subtotale)}</span><span>− {euroIt(scontato)}</span></p>}
        <p className="preventivo-rapido-totale"><span>Totale</span><strong>{euroIt(totale)}</strong></p>
        <QuoteDeliveryActions disabled={!voci.length} prepare={prepare} onPreview={setPdf} onBusyChange={(b) => { occupato.current = b; }} />
        {errore && <p role="alert" className="preventivo-rapido-errore">{errore}</p>}
        <div className="preventivo-rapido-altro">
          <button type="button" disabled={apre || !voci.length} onClick={anteprima}>{apre ? 'Apertura…' : 'Vedi PDF'}</button>
          {onModifica && <button type="button" onClick={onModifica}>Cambia voci o prezzi</button>}
          {onAccetta && stato === 'attivo' && <button type="button" className="is-accetta" onClick={() => { onAccetta(); onClose(); }}>Ha accettato</button>}
        </div>
      </footer>
    </section>
    {pdf && <div className="preventivo-rapido-pdf"><Suspense fallback={null}>
      <PdfViewerModal titolo={pdf.titolo} dataUrl={pdf.dataUrl} filename={pdf.filename} zIndex={zIndex + 100} onClose={() => setPdf(null)} />
    </Suspense></div>}
  </div>, document.body);
}
