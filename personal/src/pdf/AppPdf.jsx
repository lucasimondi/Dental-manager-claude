// PDF-APP (PO 2026-12-07: «Il gestore PDF lo dobbiamo separare da Scan, ma in realtà poi possono essere
// richiamati dalle rispettive app in app») — «Poliedron PDF», l'app a sé del gestore PDF (/pdf/).
// Come Scan (scan/Scan.jsx): niente dock né sezioni; la Home (PdfHome) e le pagine sopra. Riceve i PDF da
// «Condividi → PDF» (Android), «Apri con» (computer; APK «Poliedra PDF») e dalla scorciatoia ?strumento=.
// Lo scanner di Scan si apre qui dentro. Nessuna tabella nuova, nessun invio automatico: il file resta sul
// telefono finché Luca non lo condivide o lo archivia.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pagina } from '../Pagina.jsx';
import { useIndietroPagine } from '../lib/indietro.js';
import { archivioDb } from '../lib/supabasePersonal.js';
import { conteggiFascicoli } from '../lib/archivio.js';
import { CHAT_VUOTA } from '../lib/chat.js';
import { IMPOSTAZIONI_PREDEFINITE, leggiImpostazioni, salvaImpostazioni } from '../lib/impostazioni.js';
import { indirizzoPersonal } from '../lib/scan.js';
import { apriStrumentoPdf, strumentoPdfDaIndirizzo } from '../lib/appPdf.js';
import { useInstalla } from '../lib/useInstalla.js';
import { pagina, titoloPagina, eModulo } from '../sezioni/index.js';
import { ricordaFile } from '../lib/recenti.js';
import { PAGINE_SCAN } from '../scan/pagineScan.jsx';
import { useIngressoPdf } from './useIngressoPdf.js';
import { collegaApk } from './nativo.js';
import { PdfHome } from './PdfHome.jsx';
import './app-pdf.css';

const paginaPdf = (tipo) => PAGINE_SCAN[tipo] || pagina(tipo);
const titoloPdf = (p) => p.titolo || (PAGINE_SCAN[p.tipo] ? PAGINE_SCAN[p.tipo].titolo : titoloPagina(p));
// Un file aperto con uno strumento (firma, pagine…) va nella pagina dello strumento, altrimenti nel gestore.
export const paginaPerFile = (file, strumento) => (strumento ? { tipo: 'pdfStrumento', strumento, file } : { tipo: 'pdf', file });

export function AppPdf({ email }) {
  const [pagine, setPagine] = useState([]);
  const [errore, setErrore] = useState(null);
  const [toast, setToast] = useState(null);
  const [occupato, setOccupato] = useState(0);
  const [versione, setVersione] = useState(0);
  const [recenti, setRecenti] = useState(0);
  const [fascicoli, setFascicoli] = useState([]);
  const [chat, setChat] = useState(CHAT_VUOTA);
  const [impostazioni, setImpostazioni] = useState(() => JSON.parse(JSON.stringify(IMPOSTAZIONI_PREDEFINITE)));
  const contatore = useRef(0);
  const timer = useRef(null);
  const { installata, puo, iphone, installa } = useInstalla();

  // Stessa grafica in vetro di Scan (scan-app), con il colore dell'app PDF (pdf-app) anche sui fogli aperti.
  useEffect(() => { document.body.classList.add('scan-app', 'pdf-app'); return () => document.body.classList.remove('scan-app', 'pdf-app'); }, []);
  useEffect(() => { conteggiFascicoli(archivioDb).then(setFascicoli).catch(() => {}); }, [versione]);
  useEffect(() => { leggiImpostazioni(archivioDb).then(setImpostazioni).catch(() => {}); }, []);
  const mostra = useCallback((t, azione = null) => {
    clearTimeout(timer.current); setToast({ testo: t, azione });
    timer.current = setTimeout(() => setToast(null), azione ? 7000 : 2600);
  }, []);
  const esegui = useCallback(async (fn) => {
    setErrore(null); setOccupato((n) => n + 1);
    try { await fn(); } catch (e) { setErrore(e.message || String(e)); } finally { setOccupato((n) => n - 1); }
  }, []);
  const aggiorna = useCallback(() => setVersione((v) => v + 1), []);
  const apri = useCallback((p) => { contatore.current += 1; setErrore(null); setPagine((st) => [...st, { ...p, chiave: contatore.current }]); }, []);
  const indietro = useCallback(() => { setErrore(null); setPagine((st) => st.slice(0, -1)); }, []);
  // SCAN-INDIETRO (PO 2026-12-15: «non riesco più a tornare indietro»): il tasto Indietro del telefono chiude la pagina
  // in cima e torna alla Home, invece di uscire dall'app. Finestre e gestore PDF sopra hanno il loro passo.
  const quante = useRef(0); quante.current = pagine.length;
  useIndietroPagine(pagine.length > 0, () => { const restano = quante.current - 1; indietro(); return restano > 0; });
  const sostituisci = useCallback((p) => { contatore.current += 1; setPagine((st) => [...st.slice(0, -1), { ...p, chiave: contatore.current }]); }, []);
  const vai = useCallback((sezione) => { window.location.href = indirizzoPersonal(sezione); }, []);
  // Condividi → PDF (Android): un PDF si apre nel gestore; più file vanno nello scanner per farne un PDF solo.
  const ricevi = useCallback((p) => {
    const files = p.files || [];
    if (files.length > 1 || files.some((f) => f.type && f.type !== 'application/pdf')) apri({ tipo: 'scanner', files });
    else apri(p);
  }, [apri]);
  useIngressoPdf(ricevi, setErrore);
  // APK «Poliedra PDF»: «Apri con» e «Condividi» di Android arrivano qui; condividi e salva passano all'app.
  useEffect(() => collegaApk({ onFiles: (files) => ricevi({ tipo: 'pdf', files }), onErrore: setErrore }), [ricevi]);
  useEffect(() => {
    const coda = window.launchQueue;
    let daFile = false;
    if (coda?.setConsumer) coda.setConsumer(async (p) => {
      if (!p?.files?.length) return;
      daFile = true;
      try { ricevi({ tipo: 'pdf', files: await Promise.all(p.files.map((h) => h.getFile())) }); } catch (e) { setErrore(e.message); }
    });
    const s = strumentoPdfDaIndirizzo();
    // Scorciatoie del manifest: lo strumento si apre col gestore vuoto («Apri PDF o foto») e parte appena c'è il file.
    if (s) setTimeout(() => { if (!daFile) apriStrumentoPdf(s, { apri, vai }); }, 0);
  }, [apri, ricevi, vai]);

  const salvaImp = useCallback(async (nuove) => {
    setImpostazioni(nuove);
    try { setImpostazioni(await salvaImpostazioni(archivioDb, nuove)); } catch (e) { setErrore(`Impostazioni non salvate: ${e.message}`); }
  }, []);
  const ctx = {
    esegui, aggiorna, mostra, versione, impostazioni, salvaImp, fascicoli, apri, indietro, vai, sotto: null, chat, setChat,
    aggiungi: () => { setPagine([]); },
    ricorda: (files) => { ricordaFile(files).then(() => setRecenti((n) => n + 1)).catch(() => {}); },
    apriChat: () => vai('poliedron'),
    pagato: () => vai('conti'),
  };
  const sopra = pagine.length > 0;
  const strumento = (id) => apriStrumentoPdf(id, { apri, vai });
  const apriFile = (file, id) => { ctx.ricorda([file]); apri(paginaPerFile(file, id)); };

  return (
    <div className="pp-app pp-scan pp-app-pdf">
      <header className="pp-testata">
        <div className="pp-testata-titoli">
          <a className="pp-brand" href={indirizzoPersonal()} aria-label="Apri Poliedron Personal"><span className="pp-brand-moderno"><img src="/pdf-192.png" alt="" width="24" height="24" /></span><span>Poliedron <small>PDF</small></span></a>
          <h1>Gestore PDF</h1>
        </div>
      </header>
      {occupato > 0 && <div className="pp-barra-caricamento" aria-hidden="true" />}
      {errore && !sopra && <p className="pp-messaggio pp-messaggio-errore" role="alert">{errore}</p>}
      <main className="pp-contenuto pp-scan-contenuto">
        <PdfHome ctx={ctx} coperta={sopra} versioneRecenti={recenti} onStrumento={strumento} onFile={apriFile} />
        {!installata && (puo || iphone) && (
          <div className="pp-scan-installa">
            {puo ? <button className="pp-bottone pp-bottone-chiaro pp-bottone-largo" onClick={installa}>Metti «PDF» sulla schermata Home</button>
              : <p className="pp-riga-meta">Per averla sulla Home: tocca Condividi ↑ e poi «Aggiungi alla schermata Home».</p>}
          </div>
        )}
      </main>
      {pagine.map((p, i) => (
        <Pagina key={p.chiave} titolo={titoloPdf(p)} visibile={i === pagine.length - 1} onIndietro={indietro} senzaChiudi={Boolean(PAGINE_SCAN[p.tipo]?.modulo) || eModulo(p.tipo)}>
          {i === pagine.length - 1 && errore && <p className="pp-messaggio pp-messaggio-errore" role="alert">{errore}</p>}
          {paginaPdf(p.tipo)?.render(p, { ctx, chiudi: indietro, sostituisci, email }) ?? null}
        </Pagina>
      ))}
      {toast && (
        <div className={`pp-toast${toast.azione ? ' pp-toast-azione' : ''}`} role="status">
          <span>{toast.testo}</span>
          {toast.azione && <button onClick={() => { const { fai } = toast.azione; setToast(null); esegui(async () => mostra(await fai())); }}>{toast.azione.etichetta}</button>}
        </div>
      )}
    </div>
  );
}
