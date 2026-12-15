import TastoAcquisisci from '../../shared/acquisisci/TastoAcquisisci.jsx';
import { useIngressoPdf } from './pdf/useIngressoPdf.js';
import { startAndroidAgendaWidget } from './lib/androidAgendaWidget.js';
import { studioDb, sessioneStudio, studioDellaSessione, appuntamentoPerId, impegnoPerId } from './lib/studio.js';
import { useImpostazioniComuni } from './lib/etichetteComuni.js';
import { avviaAzioneWidget } from './lib/widgetAzioni.js';
// PERSONAL-ESPLORA-WIN11 fase 3: barra delle applicazioni e Start stile Windows 11 (al posto del dock).
import { BarraApplicazioni, useConteggiBarra, useApriCon } from './Barra.jsx';
import { Desktop, useFinestre } from './Desktop.jsx'; // PERSONAL-FINESTRE: le pagine sono finestre stile Windows
import { readAgendaLocation, readSectionLocation } from '../../shared/agenda/navigation.js';
// POL-VITA-003/006 — Poliedron Personal: app per telefono dell'archivio personale.
// Dock: Oggi · Agenda · Documenti · Assistente · Altro. Ogni dettaglio si apre come pagina sopra la
// sezione, con "Indietro" in alto, il tasto di chiusura in basso a portata di pollice e il dock
// sempre visibile; chiudendo si torna dov'eri. Il + apre tutte le aggiunte.
// POL-VITA-017 — qui c'è solo la cornice; le sezioni sono in sezioni/ (vedi sezioni/index.js).
import { useCallback, useEffect, useRef, useState } from 'react';
import { archivioDb } from './lib/supabasePersonal.js';
import { conteggiFascicoli } from './lib/archivio.js';
import { segnaPagato, annullaPagato } from './lib/automatismi.js';
import { impostaToken } from './lib/miniature.js';
import { ricordaFile } from './lib/recenti.js';
import { CHAT_VUOTA } from './lib/chat.js';
import { IMPOSTAZIONI_PREDEFINITE, salvaImpostazioni } from './lib/impostazioni.js';
import { saluto, VISTA_KEY, leggiVista, tokenSessione } from './ui.jsx';
import { differito } from './Differito.jsx';
const FoglioAggiungi = differito(() => import('./Aggiungi.jsx'), 'FoglioAggiungi');
const Scan = differito(() => import('./scan/Scan.jsx'), 'Scan'); // SCAN-HOME: l'app «Scan» della Home
import { eScan } from './lib/scan.js';
const AppPdf = differito(() => import('./pdf/AppPdf.jsx'), 'AppPdf'); // PDF-APP: «Poliedron PDF», il gestore PDF a sé
import { ePdfApp } from './lib/appPdf.js';
import { appCosaDaIndirizzo } from './lib/appCose.js';
const AppSola = differito(() => import('./cose/AppSola.jsx'), 'AppSola'); // APP-AUTO-CASA-SALUTE: app a sé
import { INGRESSI, PAGINE_AGGIUNGI, LIVELLI_AGGIUNGI, voceDaIndirizzo } from './lib/ingressi.js';
import { Accesso, NuovaPassword, SenzaAccesso, useRuolo } from './Accesso.jsx';
import { sezione, pagina, titoloPagina } from './sezioni/index.js';
import { IconaPiu, IconaImpostazioni } from './Icone.jsx';
import IconaGiorno from '../../shared/altro/IconaGiorno.jsx';
import { CorniceTelefono, useCornice } from './BarraTelefono.jsx'; // CORNICE-PERSONAL (PO 2026-12-10): barra del telefono con la gemma

impostaToken(tokenSessione);

// APP-UNICA: «?sezione=conti» (da Altro di Studio) apre direttamente quella sezione.
const vistaIniziale = () => { if (readAgendaLocation().requested) return 'agenda'; if (sezione(readSectionLocation())) return readSectionLocation(); const v = leggiVista() === 'pagamenti' ? 'conti' : leggiVista(); return sezione(v) && v !== 'oggi' ? v : 'agenda'; }; // DOCK-PER-TE passo 2: si parte dall'agenda

function Archivio({ email }) {
  // Il widget legge le etichette attuali (colori) al momento di ogni sincronizzazione.
  const etichetteWidget = useRef(IMPOSTAZIONI_PREDEFINITE.etichette);
  useEffect(() => startAndroidAgendaWidget({ db: studioDb, session: sessioneStudio, studioId: studioDellaSessione, etichette: () => etichetteWidget.current }), []);
  const [vista, setVistaStato] = useState(vistaIniziale);
  const [sotto, setSotto] = useState(null);
  const [errore, setErrore] = useState(null);
  const fs = useFinestre({ onErrore: setErrore });
  const { pagine, visibili, inPrimo, apri: apriFinestra, indietro, sostituisci } = fs;
  const [toast, setToast] = useState(null);
  const [occupato, setOccupato] = useState(0);
  const [versione, setVersione] = useState(0);
  const [versioneRecenti, setVersioneRecenti] = useState(0); // SCAN-APP: Recenti di Scan aperto in Personal
  const [fascicoli, setFascicoli] = useState([]);
  const [foglio, setFoglio] = useState(false);
  const { barraNuova } = useCornice();
  const [chat, setChat] = useState(CHAT_VUOTA);
  const [impostazioni, setImpostazioni] = useState(() => JSON.parse(JSON.stringify(IMPOSTAZIONI_PREDEFINITE)));
  etichetteWidget.current = impostazioni.etichette;
  const diarioVisitato = useRef(vista === 'diario');
  const ingressi = useRef({}); // DOCK-PER-TE passo 3: selettori del + (lib/ingressi.js)

  const esegui = useCallback(async (fn) => {
    setErrore(null); setOccupato((n) => n + 1);
    try { await fn(); } catch (e) { setErrore(e.message || String(e)); } finally { setOccupato((n) => n - 1); }
  }, []);
  const aggiorna = useCallback(() => setVersione((v) => v + 1), []);
  // Avviso in basso; con `azione` ({ etichetta, fai }) resta di più e ha il tasto (es. Annulla).
  const timerToast = useRef(null);
  const mostra = useCallback((t, azione = null) => {
    clearTimeout(timerToast.current);
    setToast({ testo: t, azione });
    timerToast.current = setTimeout(() => setToast(null), azione ? 7000 : 2600);
  }, []);
  useEffect(() => { conteggiFascicoli(archivioDb).then(setFascicoli).catch(() => {}); }, [versione]);
  const conteggi = useConteggiBarra(versione); // pallini della barra e di Start
  const salvaEtichette = useImpostazioniComuni(setImpostazioni, setErrore); // AGENDA-ETICHETTE: etichette comuni con lo studio

  const salvaImp = useCallback(async (nuove) => {
    setImpostazioni(nuove);
    try { setImpostazioni(await salvaImpostazioni(archivioDb, nuove)); } catch (e) { setErrore(`Impostazioni non salvate: ${e.message}`); }
  }, []);
  const vai = useCallback((v, sottoVista = null) => {
    if (v === 'diario') diarioVisitato.current = true;
    // PERSONAL-FINESTRE: andare a un'app della barra mostra quell'app; le finestre restano nella barra.
    fs.azioni.perVista(); setVistaStato(v); setSotto(sottoVista); setErrore(null);
    try { localStorage.setItem(VISTA_KEY, v); } catch { /* facoltativo */ }
    window.scrollTo(0, 0);
  }, []);
  const apri = useCallback((p) => { setFoglio(false); apriFinestra(p); }, [apriFinestra]);
  useIngressoPdf(apri, setErrore);
  // AGENDA-ETICHETTE: «Impostazioni di Personal» dalle Impostazioni dello Studio (?sezione=impostazioni).
  useEffect(() => { if (readSectionLocation() === 'impostazioni') apri({ tipo: 'impostazioni' }); }, [apri]);
  // Azioni dei widget Android (nuovo, apri riga, rimanda): solo editor, mai salvataggi automatici.
  const widgetOpened = useRef(false);
  useEffect(() => {
    if (widgetOpened.current) return undefined;
    widgetOpened.current = true;
    return avviaAzioneWidget({ apri, mostra, errore: setErrore, appuntamento: appuntamentoPerId, impegno: impegnoPerId, sessione: sessioneStudio });
  }, [apri, mostra]);

  // Tasto + e azioni rapide della Home. Foto e file: il selettore si apre subito (gesto dell'utente).
  const aggiungi = useCallback((id) => {
    setFoglio(false);
    if (INGRESSI[id]) { ingressi.current[id]?.click(); return; }
    if (LIVELLI_AGGIUNGI.includes(id)) { setFoglio(id); return; }
    if (id === 'nota' || id === 'password') { vai(id, id === 'nota' ? 'scrivi' : 'nuova'); return; }
    if (PAGINE_AGGIUNGI[id]) apri(PAGINE_AGGIUNGI[id]);
  }, [apri, vai]);
  useEffect(() => { const voce = voceDaIndirizzo(); if (voce) aggiungi(voce); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Dal documento: la chat di Poliedron riparte su quel documento (la conversazione resta).
  const apriChat = useCallback((documento = null) => {
    if (documento) setChat((c) => ({ ...c, documento }));
    vai('poliedron');
  }, [vai]);

  useApriCon(apri, apriChat); // PR #337: file trascinato da Esplora su un'icona della barra

  const ctx = {
    esegui, aggiorna, mostra, versione, impostazioni, salvaImp, salvaEtichette, fascicoli, apri, apriFinestra: apri, vai, aggiungi, sotto, apriChat, chat, setChat, indietro,
    // SCAN-APP: i file creati, condivisi o scaricati da Scan restano nei Recenti di questo telefono.
    ricorda: (files) => { ricordaFile(files).then(() => setVersioneRecenti((n) => n + 1)).catch(() => {}); },
    versioneRecenti,
    apriAggiungi: () => setFoglio(true), // PERSONALE-HOME: il + della Home personale apre lo stesso foglio del tasto +
    // Pagato da un elenco: spesa e prossimo fisso si creano da soli, Annulla li toglie (POL-VITA-021).
    pagato: (s) => esegui(async () => {
      const r = await segnaPagato(archivioDb, s);
      aggiorna();
      mostra(r.messaggio, { etichetta: 'Annulla', fai: async () => { const m = await annullaPagato(archivioDb, r.annulla); aggiorna(); return m; } });
    }),
  };


  const attuale = sezione(vista);
  const { Vista, AzioniTestata } = attuale;
  const VistaDiario = sezione('diario').Vista;
  const sopra = visibili.some((f) => f.stato === 'ingrandita');

  return (
    <div className={`pp-app pp-vista-${vista}${barraNuova ? ' pp-barra-nuova' : ''}`}>
      {Object.entries(INGRESSI).map(([id, c]) => <input key={id} ref={(el) => { ingressi.current[id] = el; }} type="file" accept={c.accept} capture={c.capture} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) apri(c.pagina(f)); }} />)}
      <header className={`pp-testata${attuale.classeTestata && !sopra ? ` ${attuale.classeTestata}` : ''}`}>
        {!attuale.senzaTitolo && <div className="pp-testata-titoli"><button className="pp-brand" onClick={() => vai('agenda')} aria-label="Poliedron Personal · Home"><span className="pp-brand-moderno"><IconaGiorno size={24} className="pp-icona-giorno" /></span><span>Poliedron <small>PERSONAL</small></span></button><h1>{vista === 'oggi' ? saluto() : attuale.nome}</h1></div>}
        {!sopra && !foglio && <span className="pp-testata-azioni">
          {AzioniTestata && <AzioniTestata ctx={ctx} />}
          <button className="pp-icona-bottone" onClick={() => apri({ tipo: 'impostazioni' })} aria-label="Impostazioni"><IconaImpostazioni size={20} /></button>
        </span>}
      </header>
      {occupato > 0 && <div className="pp-barra-caricamento" aria-hidden="true" />}
      {errore && !sopra && <p className="pp-messaggio pp-messaggio-errore" role="alert">{errore}</p>}
      <main className={`pp-contenuto${attuale.classeContenuto ? ` ${attuale.classeContenuto}` : ''}`}>
        <div hidden={vista !== 'diario'}>{diarioVisitato.current && <VistaDiario ctx={ctx} active={vista === 'diario'} />}</div>
        {vista !== 'diario' && <Vista key={`${vista}-${sotto || ''}`} ctx={ctx} />}
      </main>
      <Desktop finestre={fs} titolo={titoloPagina} errore={errore}
        render={(p, { chiudi, sostituisci: nellaStessa }) => pagina(p.tipo)?.render(p, { ctx: { ...ctx, indietro: chiudi }, chiudi, sostituisci: nellaStessa, email }) ?? null} />
      {/* PERSONAL-ESPLORA-WIN11 fase 3: barra stile Windows 11 (Start · Oggi · Agenda · Esplora file · Assistente ·
          Personale, a destra ora, data e notifiche). Stesse viste e stessi percorsi del dock di prima. */}
      <BarraApplicazioni vista={vista} pagine={visibili} finestre={pagine} inPrimo={inPrimo?.chiave} onFinestra={fs.azioni.icona} onChiudiFinestra={fs.azioni.chiudi} onDesktop={fs.azioni.desktop} conteggi={conteggi} email={email} vai={vai} apri={apri}
        onEsci={() => archivioDb.auth.signOut({ scope: 'local' })} />
      {barraNuova && <CorniceTelefono vista={vista} conteggi={conteggi} vai={vai} aggiungi={aggiungi} setChat={setChat} onTutte={() => setFoglio(true)} />}
      {!barraNuova && !sopra && !attuale.senzaPiu && <TastoAcquisisci className="pp-acquisisci" onClick={() => apri({ tipo: 'scansione', opzioni: { destinazione: true } })} />}
      {!barraNuova && !sopra && !attuale.senzaPiu && <button className="pp-fab" onClick={() => setFoglio(true)} aria-label="Aggiungi"><IconaPiu size={26} /></button>}
      {foglio && <FoglioAggiungi iniziale={typeof foglio === 'string' ? foglio : null} onScegli={aggiungi} onChiudi={() => setFoglio(false)} />}
      {toast && (
        <div className={`pp-toast${toast.azione ? ' pp-toast-azione' : ''}`} role="status">
          <span>{toast.testo}</span>
          {toast.azione && <button onClick={() => { const { fai } = toast.azione; setToast(null); esegui(async () => mostra(await fai())); }}>{toast.azione.etichetta}</button>}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [sessione, setSessione] = useState(undefined);
  const [recupero, setRecupero] = useState(false);
  useEffect(() => {
    archivioDb.auth.getSession().then(({ data: d }) => setSessione(d.session));
    const { data: sub } = archivioDb.auth.onAuthStateChange((evento, s) => {
      if (evento === 'PASSWORD_RECOVERY') setRecupero(true);
      setSessione(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  const [ruolo, riprova] = useRuolo(sessione?.user?.id); // BIMBE-FAMIGLIA: un account famiglia vede solo «Bimbe»
  if (sessione === undefined) return null;
  if (recupero && sessione) return <NuovaPassword onFatto={() => setRecupero(false)} />;
  if (!sessione) return <Accesso />;
  if (!ruolo) return null;
  if (ruolo === 'errore' || ruolo === 'nessuno') return <SenzaAccesso errore={ruolo === 'errore'} email={sessione.user?.email} onRiprova={riprova} />;
  if (ruolo === 'famiglia') return <AppSola id="bimbe" famiglia />;
  if (appCosaDaIndirizzo()) return <AppSola id={appCosaDaIndirizzo()} />;
  if (ePdfApp()) return <AppPdf email={sessione.user?.email} />;
  return eScan() ? <Scan email={sessione.user?.email} /> : <Archivio email={sessione.user?.email} />;
}
