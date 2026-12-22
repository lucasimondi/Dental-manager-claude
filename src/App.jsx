import TastoAcquisisci from '../shared/acquisisci/TastoAcquisisci.jsx';
import { appointmentPatientAction } from './lib/appointmentQuickHub.js';
import PatientAgendaLayer from './components/PatientAgendaLayer.jsx';
import { persistPatientAgendaBooking } from './lib/patientAgendaBooking.js';
import { readAgendaLocation, readSectionLocation, readSectionNew, sectionDestination } from '../shared/agenda/navigation.js';
﻿import React, { useState, useEffect, useMemo, useRef, Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import { supabase, DB, arrivoDaRecuperoPassword } from './lib/supabase.js';
import { C, DEF_PRICE, DEF_TPL, DEF_STUDIO, DEF_TPL_GENERICO, getAppTypesDefault, getLogoSlug, NAV, NAV_BY_ID, PIANI_FEATURES_DEFAULT, computeFeatures, DEF_AGENDA_SETTINGS, today, uid, applyBrandColors, applyHeaderColor } from './lib/utils';
import { generaRichiamiBot } from './lib/richiamiBot';
import { salvaPosizione, leggiPosizione, pulisciPosizione, segnaDocumentoAperto, documentoAperto } from './lib/posizioneNavigazione';
import { fetchSaldiPiani } from './lib/domain/incassiService.js';
import { collegamentiAutomaticiPagamenti } from './lib/domain/incassiActions.js';
// POL-AI-001: MobileDock (the POL-UI-009/010 poliedro-button-opens-full-nav-
// menu) is superseded by Poliedron — the same floating polyhedron concept,
// evolved into the app's universal command interface (search/navigate/
// create/analyze), mounted on both mobile and desktop now instead of
// mobile-only.
//
// Product Owner requirement (POL-AI-001 review round 2): Poliedron must be
// the single AI entry point in the UI — no second floating AI button.
// AssistenteAI.jsx (the separate chat widget, previously mounted here
// alongside Poliedron) is no longer rendered anywhere in the app shell.
// Its file and internal logic (the tool-confirmation loop for
// crea_appuntamento/modifica_appuntamento/elimina_appuntamento/
// registra_pagamento/crea_paziente, all driving the same agente-assistente
// edge function Poliedron's modelGateway.js also calls) are kept, not
// deleted — a future round can port that tool-execution loop into
// Poliedron's ASK/ANALYZE path behind the Model Gateway. See
// docs/coordination/handoffs.md for the full convergence record.
import Poliedron from './components/poliedron';
import { isPoliedronAppPath } from './lib/poliedron/phoneApp.js';
import usePhoneViewport from './components/poliedron/usePhoneViewport.js';
import { buildHomePermissions } from './lib/homeDashboardModel';
import PremiumSidebar from './components/PremiumSidebar.jsx';
import './styles/designTokens.css';
import './components/PremiumVisualSystem.css';
import './components/poliedron/PoliedronPhone.css';
import './components/DesktopGrafica.css'; // DESKTOP-GRAFICA (PO 2026-12-08)
import './components/TelefonoPastello.css'; // TELEFONO-PASTELLO (PO 2026-12-08)
import './styles/pastelloTutto.css'; // PASTELLO-TUTTO (PO 2026-12-08)
import './styles/agendaPastello.css'; // AGENDA-PASTELLO (PO 2026-12-09): attivo solo se scelto in Impostazioni
import { useAgendaColori } from './lib/agendaColori.js';
import { useIsMobile } from './lib/useIsMobile';
import { useTheme } from './lib/useTheme';
import { ceVersioneNuova, caricaVersioneNuova } from './lib/versioneApp.js';
// POL-UI-004 Recovery: restored original Poliedra logo assets (verbatim,
// same files/mapping used before POL-UX-002 swapped them for a
// code-rendered wordmark). Root cause of that swap: the wordmark portion of
// these assets renders as a near-invisible hairline stroke against dark
// chrome — verified again here, still true. Restoring as directed; the
// icon mark itself is fully legible, only the "Poliedra" wordmark is faint.
import logoDentalWhite from './assets/logo-poliedra-dental-outline.png';
import logoSalusWhite from './assets/logo-poliedra-salus-outline.png';
import logoFisioWhite from './assets/logo-poliedra-fisio-outline.png';
import logoMindWhite from './assets/logo-poliedra-mind-outline.png';
import logoWellnessWhite from './assets/logo-poliedra-wellness-outline.png';
import logoFitWhite from './assets/logo-poliedra-fit-outline.png';
import logoMedicalWhite from './assets/logo-poliedra-medical-outline.png';
import logoDentalScuro from './assets/logo-poliedra-dental-transparent.png';
import logoSalusScuro from './assets/logo-poliedra-salus-transparent.png';
import logoFisioScuro from './assets/logo-poliedra-fisio-transparent.png';
import logoMindScuro from './assets/logo-poliedra-mind-transparent.png';
import { setListiniCorrenti } from './lib/listini.js';
import logoWellnessScuro from './assets/logo-poliedra-wellness-transparent.png';
import logoFitScuro from './assets/logo-poliedra-fit-transparent.png';
import logoMedicalScuro from './assets/logo-poliedra-medical-transparent.png';

const LOGO_WHITE_PER_SLUG = { dental: logoDentalWhite, salus: logoSalusWhite, fisio: logoFisioWhite, mind: logoMindWhite, wellness: logoWellnessWhite, fit: logoFitWhite, medical: logoMedicalWhite };
// DESKTOP-GRAFICA (PO 2026-12-08 «colori pastello»): la barra laterale chiara usa il logo con la scritta scura.
const LOGO_SCURO_PER_SLUG = { dental: logoDentalScuro, salus: logoSalusScuro, fisio: logoFisioScuro, mind: logoMindScuro, wellness: logoWellnessScuro, fit: logoFitScuro, medical: logoMedicalScuro };
import LoginScreen from './components/LoginScreen.jsx';
import NuovaPasswordScreen from './components/NuovaPasswordScreen.jsx';
import LoadingScreen from './components/LoadingScreen.jsx';

import QuickBookingModal from './components/QuickBookingModal.jsx';
import RouteErrorBoundary from './components/RouteErrorBoundary.jsx';
import RicettaConRicerca from './components/RicettaConRicerca.jsx';
import { lazyWithRetry } from './lib/lazyWithRetry.js';
import { resolveFarmaciPreferiti } from './lib/farmaciPreferiti.js';
import { personaleVisibile } from './lib/accessoPersonale.js';
const Dashboard = lazyWithRetry(() => import('./components/Dashboard.jsx'), 'Dashboard');
const NotePage = lazyWithRetry(() => import('../shared/note/NotePage.jsx'), 'NotePage');
const PasswordPage = lazyWithRetry(() => import('../shared/password/PasswordPage.jsx'), 'PasswordPage');
const AcquisisciDocumento = lazyWithRetry(() => import('./components/AcquisisciDocumento.jsx'), 'AcquisisciDocumento');
const StudioHome = lazyWithRetry(() => import('./components/StudioHome.jsx'), 'StudioHome'); // HOME-STUDIO (PO 2026-11-17)
// PERSONALE-SUBITO (PO 2026-11-17): «Personale» del dock porta subito alla Home personale di
// Personal (stessa app sul telefono: /poliedron/personal/). Dal dock resta la storia (Indietro torna
// allo Studio); da un link ?sezione=perte la pagina si sostituisce, così Indietro non rimbalza.
function VaiAPersonale() {
  useEffect(() => {
    const dest = sectionDestination('personal', 'altro');
    if (['perte', 'altro'].includes(readSectionLocation())) globalThis.location.replace(dest); else globalThis.location.assign(dest);
  }, []);
  return <p role="status" style={{ padding: 24, textAlign: 'center' }}>Apro Personale…</p>;
}
const ControlloGestione = lazyWithRetry(() => import('./components/ControlloGestione.jsx'), 'ControlloGestione');
const PoliedronHub = lazyWithRetry(() => import('./components/PoliedronHub.jsx'), 'PoliedronHub');
const FinancialWorkspace = lazyWithRetry(() => import('./components/FinancialWorkspace.jsx'), 'FinancialWorkspace');
const Preventivi = lazyWithRetry(() => import('./components/Preventivi.jsx'), 'Preventivi');
const Pazienti = lazyWithRetry(() => import('./components/Pazienti.jsx'), 'Pazienti');
const PatientWorkspaceBoundary = lazyWithRetry(() => import('./components/PatientWorkspaceBoundary.jsx'), 'PatientWorkspaceBoundary');
const AppointmentWorkspace = lazyWithRetry(() => import('./components/AppointmentWorkspace.jsx'), 'AppointmentWorkspace');
const Piani = lazyWithRetry(() => import('./components/Piani.jsx'), 'Piani');
const Spese = lazyWithRetry(() => import('./components/Spese.jsx'), 'Spese');
const ArchivioDocs = lazyWithRetry(() => import('./components/ArchivioDocs.jsx'), 'ArchivioDocs');
const Listino = lazyWithRetry(() => import('./components/Listino.jsx'), 'Listino');
const Agenda = lazyWithRetry(() => import('./components/Agenda.jsx'), 'Agenda');
const Richiami = lazyWithRetry(() => import('./components/Richiami.jsx'), 'Richiami');
const Attivita = lazyWithRetry(() => import('./components/Attivita.jsx'), 'Attivita');
const AgenteAISetup = lazyWithRetry(() => import('./components/AgenteAISetup.jsx'), 'AgenteAISetup');
const WhatsApp = lazyWithRetry(() => import('./components/WhatsApp.jsx'), 'WhatsApp');
const Impostazioni = lazyWithRetry(() => import('./components/Impostazioni.jsx'), 'Impostazioni');

export default function App() {
  const [phoneApp] = useState(() => isPoliedronAppPath(window.location.pathname));
  const { theme, toggleTheme } = useTheme();
  useAgendaColori(); // AGENDA-COLORI: classici o pastello, scelti in Impostazioni › Aspetto
  const isMobile = useIsMobile();
  const [session, setSession] = useState(undefined);
  const [recuperoPassword, setRecuperoPassword] = useState(arrivoDaRecuperoPassword);
  const [dataLoading, setDataLoading] = useState(true);
  // Poliedron app: a page asked for while studio data is still loading.
  const [pendingPage, setPendingPage] = useState(null);
  // APP-UNICA: «?sezione=paz» (da Altro di Personal) apre direttamente quella sezione.
  const [page, setPage] = useState(() => readAgendaLocation().requested ? 'agenda' : (NAV_BY_ID[readSectionLocation()] || ['studio', 'perte'].includes(readSectionLocation())) ? readSectionLocation() : 'agenda'); // APP-UNICA (PO 2026-11-08): anche l'app Poliedron apre sull'agenda (settimana)
  const [passwordQuery, setPasswordQuery] = useState(''); // ricerca agenda → registro password
  const [acquisisciAperto, setAcquisisciAperto] = useState(false); // DOCUMENTI-STUDIO
  const [noteScrivi, setNoteScrivi] = useState(0); // CREA → Nota: campo già pronto
  const [passwordNuova, setPasswordNuova] = useState(0); // CREA → Password: modulo già aperto
  const ultimi = useRef({});
  // Start downloading the landing calendar during authentication/data loading.
  // Leave failures to lazyWithRetry when the route actually renders.
  useEffect(() => {
    if (page === 'agenda') import('./components/Agenda.jsx').catch(() => {});
  }, [page]);
  // Warm the appointment chunk while viewing the agenda, before the first tap.
  useEffect(() => {
    if (page === 'agenda') import('./components/AppointmentWorkspace.jsx').catch(() => {});
  }, [page]);
  // The keyboard-aware viewport is for the chat only: every other page of the
  // Poliedron app (agenda, pazienti…) is laid out exactly like the studio app.
  // TASTIERA-FINESTRE (PO 2026-12-13): anche dentro Poliedra sul telefono la chat di Poliedron segue
  // l'area visibile, così la tastiera non copre più il campo per scrivere.
  const phoneViewportStyle = usePhoneViewport((phoneApp || isMobile) && page === 'chat');
  const [patients, setPatients] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [plans, setPlans] = useState([]);
  const [payments, setPayments] = useState([]);
  const [pricelist, setPricelist] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [studioInfo, setStudioInfo] = useState(DEF_STUDIO);
  // Studio favourite drugs (Impostazioni → Documenti): Poliedron's quick prescription fills the form with them.
  const farmaciPreferitiStudio = useMemo(() => resolveFarmaciPreferiti(studioInfo), [studioInfo]);
  const [appTypes, setAppTypes] = useState([]);
  const [userName, setUserName] = useState('');
  const [implants, setImplants] = useState([]);
  const [impegni, setImpegni] = useState([]);
  // POL-VITA-013: gli eventi che Personal segna "non visibile nello studio" restano solo in Personal.
  const impegniStudio = useMemo(() => impegni.filter((i) => i.visibileStudio !== false), [impegni]);
  const [richiami, setRichiami] = useState([]);
  const [initPatId, setInitPatId] = useState(null);
  // POL-UX-001 bugfix: Home quick actions "Nuovo paziente"/"Nuovo preventivo"/
  // "Pagamento" must open the real creation form on arrival, not just land on
  // the list page. Mirrors the existing initPatId pattern (set target page,
  // consumer opens its own real modal, then clears it) instead of a second
  // navigation mechanism.
  // «?sezione=paz&nuovo=1» (dal + di Personal): la sezione si apre con il modulo nuovo già aperto.
  const [autoOpenNew, setAutoOpenNew] = useState(() => (readSectionNew() && NAV_BY_ID[readSectionLocation()] ? readSectionLocation() : null)); // 'paz' | 'piani' | 'paga' | 'richiami' | 'spese' | null
  // POL-AI-007: optional { pazienteId, importo } pre-fill for the 'paga'
  // target, recognized by Poliedron chat ("registra un pagamento di 100
  // euro a Mario Rossi") — every other caller of goNuovoElemento('paga')
  // passes nothing, so Incassi still opens its form blank exactly as before.
  const [autoOpenNewPrefill, setAutoOpenNewPrefill] = useState(null);
  const [agendaInitPaz, setAgendaInitPaz] = useState(null);
  const [schedaDashPaz, setSchedaDashPaz] = useState(null);
  const [patientAgendaRequest, setPatientAgendaRequest] = useState(null);
  const [patientAgendaSaving, setPatientAgendaSaving] = useState(false);
  const patientAgendaLock = useRef(false);
  // POL-FIN-002: per-plan receivable balances for the currently-open patient
  // record, fetched here (App.jsx already does async data loading) and
  // handed to SchedaPaz as a plain prop — SchedaPaz itself must stay
  // synchronous/self-contained (tests/patientRecordRecovery.test.mjs).
  const [saldiPiani, setSaldiPiani] = useState({});
  const [quickHubRecallRequest, setQuickHubRecallRequest] = useState(null);
  const [quickHubActivityRequest, setQuickHubActivityRequest] = useState(null);
  // POL-UI-036 — Product Owner: "il tasto impostazioni deve essere il
  // tasto setup in cui ci sarà anche personalizzazione home, così è tutto
  // più lineare". "Personalizza Home" stays exactly where it already
  // lives (Dashboard.jsx owns all of its state/save logic, untouched —
  // that editor is large and already hardened through several rounds of
  // bugfixing, not worth duplicating) — Impostazioni gets a button that
  // navigates to Home and asks it to open the same editor, same pattern
  // already used for activityPatientRequest below.
  const [openHomeCustomizerRequest, setOpenHomeCustomizerRequest] = useState(null);
  const [quickHubPoliedronRequest, setQuickHubPoliedronRequest] = useState(null);
  // HOME-AGENDA-CENTRIC: la barra di ricerca della Home apre Poliedron.
  const [poliedronSearchRequest, setPoliedronSearchRequest] = useState(null);
  const [poliedronChatHost, setPoliedronChatHost] = useState(null);
  // POL-AI-002A §20 — set by Poliedron's direct "ric"/"fat"/"doc" commands
  // so ArchivioDocs opens already filtered instead of on its unfiltered
  // default view; App.jsx never reads it, only threads it through.
  const [archivioFiltroTipoHint, setArchivioFiltroTipoHint] = useState(null);
  const [poliedronBookingOpen, setPoliedronBookingOpen] = useState(false);
  const [syncError, setSyncError] = useState(null);
  // POL-UI-029: a PWA installed to the home screen is usually resumed from
  // background, never a real reload — Product Owner reports of "il fix non
  // si vede" after a deploy were real fixes that never actually reached
  // their device, because registerType:'autoUpdate' only takes over on the
  // NEXT full reload, and nothing here ever asked for one. See main() below
  // for the registration itself; this banner is the visible half.
  const [updateReady, setUpdateReady] = useState(null); // () => void, or null
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isStudioAdmin, setIsStudioAdmin] = useState(false);
  const [studioMembership, setStudioMembership] = useState(null);
  const [studioAttivo, setStudioAttivo] = useState(true);
  const [features, setFeatures] = useState(PIANI_FEATURES_DEFAULT.base);

  // POL-UI-029: registers the service worker ourselves (vite.config.js sets
  // injectRegister:false) instead of the previous bare auto-injected
  // `navigator.serviceWorker.register(...)` — which never listened for an
  // update at all. `onNeedReload` fires once the new service worker has
  // ALREADY taken over (safe to reload then, no install race); this banner
  // is the only thing that decides WHEN — never a silent auto-reload, which
  // could otherwise drop someone's in-progress form. registerType:'autoUpdate'
  // is meant to make each new service worker skipWaiting+claim clients as
  // soon as it installs — vite.config.js now sets those explicitly (POL-UI-035:
  // injectRegister:false silently opts back out of the plugin's own default
  // for them, which was the real reason updates were slow/sometimes never
  // arrived even after a reload or logout/login).
  const swRegistrationRef = useRef(null);
  // AGGIORNAMENTO-AVVISO (PO 2026-12-08): il click sull'avviso nato dal controllo di versione carica
  // sicuramente la versione nuova (toglie il service worker vecchio dello Studio e ricarica).
  const [aggiornando, setAggiornando] = useState(false);
  const aggiornaOra = () => { setAggiornando(true); caricaVersioneNuova(); };
  const checkForUpdate = () => {
    swRegistrationRef.current?.update().finally(() => window.location.reload());
  };
  useEffect(() => {
    let cancelled = false;
    import('virtual:pwa-register').then(({ registerSW }) => {
      if (cancelled) return;
      registerSW({
        onNeedReload: () => setUpdateReady(() => () => window.location.reload()),
        onRegisteredSW: (_url, registration) => { swRegistrationRef.current = registration || null; },
      });
    }).catch(() => {}); // no SW in this environment (e.g. local dev) — nothing to register
    return () => { cancelled = true; };
  }, []);

  // The browser looks for a new service worker only on a real navigation. An
  // installed PWA brought back from the background never navigates, so it
  // stayed on the old version until it was closed for good ("non mi
  // arrivano gli aggiornamenti"). Ask on every return to the app (at most
  // once a minute) and every 30 minutes; a new version then shows the banner.
  useEffect(() => {
    let lastCheck = Date.now();
    const check = () => {
      if (Date.now() - lastCheck < 60 * 1000) return;
      lastCheck = Date.now();
      controllaVersione();
      const registration = swRegistrationRef.current;
      if (!registration) return;
      registration.update().catch(() => {}); // offline: next time
    };
    // AGGIORNAMENTO-AVVISO: oltre al service worker, chiede al sito quale versione pubblica adesso
    // (una pagina HTML piccola, senza cache): se è diversa da quella aperta, compare subito l'avviso.
    let attivo = true;
    const controllaVersione = () => {
      ceVersioneNuova().then((nuova) => { if (attivo && nuova) setUpdateReady((attuale) => attuale || aggiornaOra); });
    };
    const primo = setTimeout(controllaVersione, 15 * 1000);
    const versioneTimer = setInterval(controllaVersione, 5 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const timer = setInterval(check, 30 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      clearInterval(timer);
      attivo = false; clearTimeout(primo); clearInterval(versioneTimer);
    };
  }, []);

  // Colori brand (piano Premium): riapplica pri/priL/priD/acc sopra la palette
  // di tema ogni volta che cambia il tema (altrimenti il toggle chiaro/scuro li
  // sovrascriverebbe), i colori salvati dallo studio, o se la feature si disattiva.
  // Il colore header (con opacità) va applicato DOPO, nello stesso effetto: se
  // non impostato ricade sul C.priD appena risolto da applyBrandColors sopra.
  useEffect(() => {
    applyBrandColors(theme, features?.custom_colors ? { pri: studioInfo?.custom_colore_primario, acc: studioInfo?.custom_colore_accento } : null);
    applyHeaderColor(features?.custom_colors ? { colore: studioInfo?.header_colore, opacita: studioInfo?.header_opacita } : null);
  }, [theme, features?.custom_colors, studioInfo?.custom_colore_primario, studioInfo?.custom_colore_accento, studioInfo?.header_colore, studioInfo?.header_opacita]);

  useEffect(() => {
    // Inizializza sessione — se non risponde entro 3s forza null (no session)
    let resolved = false;
    const timeout = setTimeout(() => {
      if (!resolved) { resolved = true; setSession(null); }
    }, 3000);

    supabase.auth.getSession().then(({ data }) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeout);
        const sess = data.session;
        setSession(sess ?? null);
        const m = sess?.user?.user_metadata;
        if (m?.nome) setUserName((m.nome + ' ' + (m.cognome || '')).trim());
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, sess) => {
      if (_event === 'PASSWORD_RECOVERY') setRecuperoPassword(true);
      resolved = true;
      clearTimeout(timeout);
      setSession(sess ?? null);
      const m = sess?.user?.user_metadata;
      if (m?.nome) setUserName((m.nome + ' ' + (m.cognome || '')).trim());
      else setUserName('');
    });
    return () => { listener.subscription.unsubscribe(); clearTimeout(timeout); };
  }, []);

  // Link di recupero scaduto o già usato: nessuna sessione, si torna al login normale.
  useEffect(() => { if (session === null && recuperoPassword) setRecuperoPassword(false); }, [session, recuperoPassword]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      setDataLoading(true);
      try {
        const [p, a, pl, py, pr, tp, at, im, ip, ri, si] = await Promise.all([
          DB.getAll('dm_p'),
          DB.getAll('dm_a'),
          DB.getAll('dm_pl'),
          DB.getAll('dm_py'),
          DB.getAll('dm_pr'),
          DB.getAll('dm_tp'),
          DB.getAll('dm_at'),
          DB.getAll('dm_im'),
          DB.getAll('dm_ip'),
          DB.getAll('dm_ri'),
          DB.getStudioInfo(),
        ]);
        if (cancelled) return;
        // LISTINI-CONVENZIONI: listini convenzionati (es. Argonauti); se la tabella non risponde
        // resta il solo listino base (nessun prezzo inventato).
        DB.getAll('dm_li').then((li) => { if (!cancelled) setListiniCorrenti(li || []); });
        setPatients(p || []);
        setAppointments(a || []);
        setPlans(pl || []);
        setPayments(py || []);
        setImplants(im || []);
        setImpegni(ip || []);
        setRichiami(ri || []);

        // Determina il vertical PRIMA di seedare, usando 'si' appena arrivato dalla stessa fetch
        // (non ancora salvato in state) — default 'dentistico' se lo studio non l'ha ancora impostato
        const isDentisticoNew = !si?.vertical || si.vertical === 'dentistico';

        if (!pr || pr.length === 0) {
          if (isDentisticoNew) {
            const seeded = await Promise.all(DEF_PRICE.map((item) => { const { id, ...rest } = item; return DB.insert('dm_pr', rest); }));
            setPricelist(seeded);
          } else {
            // Nessun listino dentale precompilato per verticali non dentistici: il professionista
            // costruisce il proprio listino da zero (i prezzi variano troppo tra specializzazioni).
            setPricelist([]);
          }
        } else setPricelist(pr);

        if (!tp || tp.length === 0) {
          const seeded = await Promise.all((isDentisticoNew ? DEF_TPL : DEF_TPL_GENERICO).map((item) => { const { id, ...rest } = item; return DB.insert('dm_tp', rest); }));
          setTemplates(seeded);
        } else setTemplates(tp);

        if (!at || at.length === 0) {
          const seeded = await Promise.all(getAppTypesDefault(si?.vertical).map((item) => { const { id, ...rest } = item; return DB.insert('dm_at', rest); }));
          setAppTypes(seeded);
        } else setAppTypes(at);

        setStudioInfo(si || DEF_STUDIO);
      } catch (err) {
        console.error('Errore caricamento dati cloud:', err);
      }
      if (!cancelled) setDataLoading(false);
    })();
    return () => { cancelled = true; };
  }, [session]);

  // Ripristino della posizione dopo un ricaricamento "a freddo" dell'app
  // (schermo spento a lungo, cambio app, memoria del telefono che scarica
  // la pagina in background): se prima di allora l'utente era su una
  // pagina o dentro la scheda di un paziente con un form in corso, lo
  // riportiamo esattamente lì. Il contenuto scritto nei form (testo,
  // farmaci, voci) è già salvato separatamente da useFormPersistente — qui
  // ricostruiamo solo il "dove eravamo", altrimenti quel testo non
  // verrebbe mai riletto perché il componente che lo conterrebbe non si
  // rimonterebbe mai da solo.
  useEffect(() => {
    if (dataLoading) return;
    const pos = leggiPosizione();
    if (!pos) return;
    // App Poliedron del telefono: si ripristina solo un documento rimasto aperto (es. ricetta
    // preparata in chat), non la navigazione dell'app dello studio.
    if (phoneApp && !documentoAperto('scheda', pos.schedaPazId)) return;
    // La pagina NON viene ripristinata: l'app deve sempre aprirsi su Agenda
    // (page resta 'agenda', il suo default), qualunque fosse l'ultima pagina
    // visitata prima della chiusura/ricarica. Il resto della posizione (scheda
    // paziente con form in corso) continua a essere ripristinato normalmente.
    if (pos.schedaPazId != null) {
      const paz = patients.find((p) => String(p.id) === String(pos.schedaPazId));
      if (paz) setSchedaDashPaz({ paz, tab: pos.schedaPazTab || 'paga' });
      else pulisciPosizione(['schedaPazId', 'schedaPazTab']); // paziente non più esistente: niente da ripristinare
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataLoading]);

  // POL-FIN-002: refresh the open patient's per-plan receivable balances
  // whenever the patient changes or plans/payments are edited underneath
  // them (new voce, payment registered, plan removed, etc.).
  useEffect(() => {
    let active = true;
    const pazienteId = schedaDashPaz?.paz?.id;
    if (pazienteId == null) { setSaldiPiani({}); return undefined; }
    const ids = plans.filter((pl) => pl?.pazienteId === pazienteId).map((pl) => pl.id);
    if (ids.length === 0) { setSaldiPiani({}); return undefined; }
    fetchSaldiPiani(ids).then((map) => { if (active) setSaldiPiani(map); });
    return () => { active = false; };
  }, [schedaDashPaz?.paz?.id, plans, payments]);

  // Salva la pagina corrente ad ogni cambio, per poterla ripristinare dopo
  // un ricaricamento a freddo. Evitiamo di scrivere durante il ripristino
  // stesso (dataLoading true) per non sovrascrivere la posizione appena letta.
  useEffect(() => {
    if (dataLoading || phoneApp) return;
    salvaPosizione({ page });
  }, [page, dataLoading]);

  // Poliedron app: open the page asked for during loading as soon as data is in.
  useEffect(() => {
    if (dataLoading || !pendingPage) return;
    setPage(pendingPage);
    setPendingPage(null);
  }, [dataLoading, pendingPage]);
  // ACCESSO-PERSONALE: solo il titolare di Personale (dock_settings.personaleTitolare) lo vede; gli altri non vi arrivano
  // nemmeno da un link ?sezione=perte: torna all'agenda.
  const personaleMostra = !dataLoading && personaleVisibile(studioInfo, session?.user?.id);
  useEffect(() => {
    if (!dataLoading && !personaleMostra && (page === 'perte' || page === 'altro')) setPage('agenda');
  }, [dataLoading, personaleMostra, page]);

  // Aggiornamento automatico: appointments/patients/payments possono essere scritti
  // anche fuori dal flusso normale dell'app (es. dall'assistente AI, o da un altro
  // dispositivo/utente dello stesso studio) — senza questo, restano visibili solo
  // dopo un ricaricamento manuale della pagina.
  useEffect(() => {
    if (!session) return;
    const channel = supabase
      .channel('dm-external-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, async () => {
        const a = await DB.getAll('dm_a');
        setAppointments(a || []);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'patients' }, async () => {
        const p = await DB.getAll('dm_p');
        setPatients(p || []);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, async () => {
        const py = await DB.getAll('dm_py');
        setPayments(py || []);
      })
      // POL-AI-005B: Poliedron's action executor writes treatment plans
      // directly via DB.insert/update ("outside the normal app flow",
      // exactly what this whole channel exists for per the comment above)
      // — without this, a Poliedron-confirmed clinical write would only
      // become visible in Piani.jsx/SchedaPaz after a manual reload.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plans' }, async () => {
        const pl = await DB.getAll('dm_pl');
        setPlans(pl || []);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'impegni_personali' }, async () => {
        const ip = await DB.getAll('dm_ip');
        setImpegni(ip || []);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'richiami' }, async () => {
        const ri = await DB.getAll('dm_ri');
        setRichiami(ri || []);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [session]);

  useEffect(() => {
    if (!session) { setIsSuperAdmin(false); setIsStudioAdmin(false); setStudioMembership(null); setStudioAttivo(true); setFeatures(PIANI_FEATURES_DEFAULT.base); return; }
    let cancelled = false;
    (async () => {
      const { data: admin } = await supabase.rpc('is_super_admin');
      if (!cancelled) setIsSuperAdmin(!!admin);

      const studioId = session?.user?.app_metadata?.studio_id;
      if (studioId) {
        const { data: st } = await supabase.from('studios').select('attivo, piano, feature_overrides').eq('id', studioId).maybeSingle();
        if (!cancelled) {
          setStudioAttivo(st ? st.attivo !== false : true);
          setFeatures(computeFeatures(st?.piano || 'base', st?.feature_overrides));
        }

        // Fail closed anche nell'interfaccia: i controlli admin sono mostrati
        // solo quando esiste una membership attiva e coerente con lo studio.
        // La barriera autorevole resta public.is_studio_admin() lato database.
        const { data: mio } = await supabase.from('studio_users').select('ruolo, stato').eq('user_id', session.user.id).eq('studio_id', studioId).maybeSingle();
        const { data: capabilities, error: capabilityError } = mio?.stato === 'attivo'
          ? await supabase.rpc('get_my_studio_capabilities_v1', { p_studio_id: studioId })
          : { data: [], error: null };
        if (!cancelled) {
          setStudioMembership(mio ? { ...mio, capabilities: !capabilityError && Array.isArray(capabilities) ? capabilities : [] } : null);
          setIsStudioAdmin(!!mio && mio.ruolo === 'admin' && mio.stato === 'attivo');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [session]);

  useEffect(() => {
    if (
      (page === 'wa' && !features.whatsapp) ||
      (page === 'spese' && !features.spese) ||
      (page === 'archivio' && !features.archivio_documenti) ||
      (page === 'controllo' && !features.controllo_gestione) ||
      (page === 'agenteai' && (!features.assistente_ai || features.assistente_ai === 'off' || !isStudioAdmin))
    ) setPage('home');
  }, [page, features, isStudioAdmin]);

  const makeSyncSetter = (key, setLocal, onError) => {
    return (updater) => {
      setLocal((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        const prevIds = new Set(prev.map((x) => x.id));
        const nextIds = new Set(next.map((x) => x.id));

        prev.forEach((item) => {
          if (!nextIds.has(item.id)) DB.remove(key, item.id).catch((e) => { console.error('remove', key, e); onError && onError(`Errore eliminazione: ${e.message || e}`); });
        });

        const nuovi = next.filter((item) => !prevIds.has(item.id));
        if (nuovi.length > 0) {
          (async () => {
            const errori = [];
            for (const item of nuovi) {
              try {
                const { id: tempId, ...rest } = item;
                const saved = await DB.insert(key, rest);
                setLocal((curr) => curr.map((x) => (x.id === tempId ? { ...x, ...saved } : x)));
              } catch (e) {
                console.error('insert', key, e);
                errori.push(e?.message || String(e));
                // Non è mai stato salvato sul cloud: toglierlo dallo stato locale invece di
                // lasciarlo lì come elemento "fantasma", che altrimenti sparirebbe in modo
                // imprevedibile al primo refresh realtime (es. dopo un'altra modifica andata
                // a buon fine) confondendo chi lo aveva appena inserito.
                setLocal((curr) => curr.filter((x) => x.id !== item.id));
              }
            }
            if (errori.length > 0 && onError) onError(`${errori.length} elemento/i non salvato/i sul cloud: ${errori[0]}`);
          })();
        }

        next.forEach((item) => {
          if (prevIds.has(item.id)) {
            const before = prev.find((x) => x.id === item.id);
            if (before && JSON.stringify(before) !== JSON.stringify(item)) {
              const { id, ...rest } = item;
              DB.update(key, id, rest).catch((e) => { console.error('update', key, e); onError && onError(`Errore salvataggio: ${e.message || e}`); });
            }
          }
        });

        return next;
      });
    };
  };

  const setPatientsSync = makeSyncSetter('dm_p', setPatients, setSyncError);
  const setAppointmentsSync = makeSyncSetter('dm_a', setAppointments, setSyncError);
  const setPlansSync = makeSyncSetter('dm_pl', setPlans, setSyncError);
  const setPaymentsSync = makeSyncSetter('dm_py', setPayments, setSyncError);
  const setPricelistSync = makeSyncSetter('dm_pr', setPricelist, setSyncError);
  const setTemplatesSync = makeSyncSetter('dm_tp', setTemplates, setSyncError);
  const setAppTypesSync = makeSyncSetter('dm_at', setAppTypes, setSyncError);
  const setImplantsSync = makeSyncSetter('dm_im', setImplants, setSyncError);
  const setImpegniSync = makeSyncSetter('dm_ip', setImpegni, setSyncError);
  const setRichiamiSync = makeSyncSetter('dm_ri', setRichiami, setSyncError);
  // SCHEDA-VISITA-SEMPLIFICATA (PO 2026-12-15): «Non si è presentato» = appuntamento segnato (resta in agenda) + richiamo.
  const segnaNonPresentato = (patient, appointment, giorni) => {
    const scadenza = new Date(`${today()}T12:00`); scadenza.setDate(scadenza.getDate() + Number(giorni || 7));
    setAppointmentsSync((prev) => prev.map((a) => (a.id === appointment.id ? { ...a, stato: 'non presentato' } : a)));
    setRichiamiSync((prev) => [...prev, { id: uid(), pazienteId: Number(patient.id), categoria: 'generico', motivo: `Non presentato all'appuntamento del ${appointment.data} ${String(appointment.ora || '').slice(0, 5)}`, dataScadenza: scadenza.toISOString().slice(0, 10), origine: 'manuale', stato: 'da_fare', chiaveBot: null }]);
  };

  // Scansione automatica del bot Richiami: ogni volta che pazienti, piani,
  // pagamenti o agenda cambiano (es. si segna un'igiene come eseguita, si
  // registra un pagamento sospeso), ricalcola le proposte e le applica —
  // così i richiami restano aggiornati indipendentemente dalla pagina in cui
  // si trova l'utente, senza bisogno di aprire apposta la sezione Richiami.
  // La guardia "nulla da cambiare" evita un loop: applicare un array vuoto
  // di modifiche produrrebbe comunque un nuovo riferimento di stato e
  // rieseguirebbe l'effetto all'infinito.
  useEffect(() => {
    if (dataLoading || !session) return;
    const { proposte, daRimuovere } = generaRichiamiBot({ patients, plans, payments, appointments, richiami });
    if (proposte.length === 0 && daRimuovere.length === 0) return;
    setRichiamiSync((prev) => [
      ...prev.filter((r) => !daRimuovere.includes(r.id)),
      ...proposte.map((p) => ({ ...p, id: uid() })),
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataLoading, session, patients, plans, payments, appointments, richiami]);

  // PO 2026-12-08 «quando inserisco preventivo accettato non aggiorna il da
  // pagare»: payments registered before the patient's (only) plan existed
  // were never linked to it, so «Da pagare» ignored them. Link them as soon
  // as the link is unambiguous (see collegamentiAutomaticiPagamenti); with
  // more than one plan the scheda paziente asks which one. Guard «nothing
  // to change» avoids a loop, as for the Richiami bot above.
  useEffect(() => {
    if (dataLoading || !session) return;
    const collegamenti = collegamentiAutomaticiPagamenti(payments, plans);
    if (collegamenti.length === 0) return;
    const perPagamento = new Map(collegamenti.map((c) => [String(c.paymentId), c.pianoId]));
    setPaymentsSync((prev) => prev.map((payment) => (perPagamento.has(String(payment.id)) && (payment.pianoId == null || payment.pianoId === '')
      ? { ...payment, pianoId: perPagamento.get(String(payment.id)) }
      : payment)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataLoading, session, plans, payments]);

  // POL-UI-046: un salvataggio fallito non deve più passare inosservato
  // (POL-UI-045: per mesi le impostazioni Documenti fallivano solo in
  // console mentre Impostazioni mostrava "Salvato ✓"). Restituisce una
  // Promise<boolean> con l'esito reale; in caso di errore mostra il banner
  // di sincronizzazione e riporta lo stato locale a prima della modifica
  // (solo se nel frattempo non è cambiato altro). Non rifiuta mai: i
  // chiamanti che ignorano il risultato non generano unhandled rejection.
  const setStudioInfoSync = (updaterOrVal) => new Promise((resolve) => {
    setStudioInfo((prev) => {
      const next = typeof updaterOrVal === 'function' ? updaterOrVal(prev) : updaterOrVal;
      DB.setStudioInfo(next).then(() => resolve(true), (e) => {
        console.error('Errore salvataggio studio info', e);
        setSyncError(`Impostazioni dello studio NON salvate: ${e?.message || e}`);
        setStudioInfo((curr) => (curr === next ? prev : curr));
        resolve(false);
      });
      return next;
    });
  });

  const savePatientEntry = async (patient, draft) => {
    const { persistPatientEntry } = await import('./lib/appointmentEntry.js');
    let savedPlan;
    const result = await persistPatientEntry({ db: DB, patient, draft, onApplied: (kind, row) => {
      if (kind !== 'plan') return;
      savedPlan = row;
      setPlans(current => current.some(p => String(p.id) === String(row.id))
        ? current.map(p => String(p.id) === String(row.id) ? row : p) : [...current, row]);
    } });
    return { ...result, savedPlan };
  };
  // PIANO-DAL-DENTE: salva subito sul piano riletto dal server e aggiorna lo stato locale con la riga vera.
  const salvaPianoCura = async (richiesta) => {
    const { salvaPiano } = await import('./lib/pianoPersistenza.js');
    return salvaPiano({ ...richiesta, db: DB, onApplied: (row) => setPlans((current) => current.some((p) => String(p.id) === String(row.id)) ? current.map((p) => String(p.id) === String(row.id) ? row : p) : [...current, row]) });
  };
  const goNuovoPiano = (id) => { setInitPatId(id); setPage('piani'); };
  const goNuovoElemento = (target) => { const page = target === 'piani' ? 'preventivi' : target; setAutoOpenNew(page); setPage(page); };
  // POL-AI-007: Poliedron chat's "payment.create" — same shape as
  // goNuovoPiano's initPatId pre-fill, just carrying { pazienteId, importo }
  // into Incassi's own openIncasso(prefill) instead of a single id.
  const goNuovoPagamento = ({ patientId, amount } = {}) => {
    setAutoOpenNewPrefill({
      ...(patientId != null ? { pazienteId: String(patientId) } : {}),
      ...(amount != null ? { importo: String(amount) } : {}),
    });
    setAutoOpenNew('paga');
    setPage('paga');
  };
  // `documentRequest` reuses the same mechanism SchedaPaz already exposes
  // for the Poliedron prescription workflow (initialDocumentRequest ->
  // documentFlow, see SchedaPaz.jsx) — passing { type: 'ricetta' } lands
  // directly on DocMedico's Ricetta tab instead of the generic Doc tab.
  const goSchedaPaz = (paz, tab = 'paga', documentRequest = null, initialAction = null) => {
    setPatientAgendaRequest(null);
    setSchedaDashPaz({ paz, tab, documentRequest, initialAction });
    salvaPosizione({ schedaPazId: paz.id, schedaPazTab: tab });
  };
  const requestId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const openAppointmentPatientAction = (patient, appointment, action) => {
    const target = appointmentPatientAction(patient, appointment, action);
    if (!target) return;
    const documentRequest = target.documentType ? { type: target.documentType, requestId: requestId() } : null;
    if (target.documentType) segnaDocumentoAperto('scheda', patient.id, target.documentType);
    goSchedaPaz(patient, target.tab, documentRequest, target.initialAction);
  };

  const openQuickHubRecall = (patient) => {
    setQuickHubRecallRequest({ id: requestId(), patient });
    setPage('richiami');
  };
  const openQuickHubActivity = (patient) => {
    setQuickHubActivityRequest({ id: requestId(), patient });
    setPage('home');
  };
  const openQuickHubPoliedron = ({ command, patient, appointment }) => {
    setQuickHubPoliedronRequest({ id: requestId(), command, patient, appointment });
  };
  // POL-AI-009: `farmaci` = ricetta completa preparata da Poliedron in chat.
  // POLIEDRON-RICETTA (PO 2026-11-11): senza paziente il tasto Ricetta apre subito la ricetta
  // completa con la ricerca del paziente in testa (RicettaConRicerca), non una lista a caso.
  const [ricettaLibera, setRicettaLibera] = useState(null);
  const openPrescription = ({ patient, drug = '', farmaci = null } = {}) => {
    const prefill = Array.isArray(farmaci) && farmaci.length ? { farmaco: '', farmaci } : { farmaco: drug };
    if (!patient) { setRicettaLibera({ prefill, requestId: requestId() }); return; }
    setPatientAgendaRequest(null);
    const documentRequest = { type: 'ricetta', prefill, requestId: `${Date.now()}-${patient.id}` };
    setSchedaDashPaz({ paz: patient, tab: 'doc', documentRequest });
    salvaPosizione({ schedaPazId: patient.id, schedaPazTab: 'doc' });
    segnaDocumentoAperto('scheda', patient.id, 'ricetta');
  };
  const goAgendaPaz = (pazId) => { setAgendaInitPaz(pazId); setPage('agenda'); };
  const compressPatientForAgenda = (pazienteId) => {
    if (!schedaDashPaz || String(schedaDashPaz.paz.id) !== String(pazienteId)) return;
    setAgendaInitPaz(null);
    setPatientAgendaRequest({ pazienteId });
    setPage('agenda');
  };
  const restorePatientFromAgenda = () => {
    if (!patientAgendaLock.current) setPatientAgendaRequest(null);
  };
  const bookPatientFromAgenda = async (appointment) => {
    if (patientAgendaLock.current) throw new Error('Salvataggio già in corso.');
    if (!session?.user?.app_metadata?.studio_id || !patientAgendaRequest || String(appointment.pazienteId) !== String(patientAgendaRequest.pazienteId)) throw new Error('Sessione paziente non valida. Riapri la scheda.');
    patientAgendaLock.current = true;
    setPatientAgendaSaving(true);
    try {
      const saved = await persistPatientAgendaBooking({ appointment, db: DB, agendaSettings: { ...DEF_AGENDA_SETTINGS, ...studioInfo.agenda_settings }, today: today() });
      setAppointments(prev => [...prev.filter(row => String(row.id) !== String(saved.id)), saved]);
      setPatientAgendaRequest(null);
      return saved;
    } finally {
      patientAgendaLock.current = false;
      setPatientAgendaSaving(false);
    }
  };


  // POL-UI-032: Product Owner — "Neanche uscendo e rientrando... si vedono
  // le modifiche". Root cause: this was a pure client-side state reset
  // (sign out + clear React state), never a real page navigation — so it
  // could never trigger the browser's own service-worker update check
  // (POL-UI-029), and logging back in just resumed the SAME already-loaded
  // JS. A real reload is what "esco e rientro" already reads as to a user,
  // so make it one: state clearing is now moot (a reload wipes it anyway)
  // but left in place in case the reload is ever slow on a bad connection.
  const handleLogout = async () => {
    // Chat copies kept on the device for instant opening go away with the session.
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith('poliedron-chat-cache:') || key.startsWith('poliedron-team:')) window.localStorage.removeItem(key);
      }
    } catch { /* storage blocked */ }
    // Scope local (PO 2026-12-13): close only this browser session. The default
    // (global) revoked every session of the user, OAuth connector sessions
    // included (Claude, ChatGPT). Disconnect an assistant from /connector/setup.
    await supabase.auth.signOut({ scope: 'local' });
    setPatients([]); setAppointments([]); setPlans([]); setPayments([]); setImpegni([]); setRichiami([]);
    setPricelist([]); setListiniCorrenti([]); setTemplates([]); setAppTypes([]); setStudioInfo(DEF_STUDIO); setImplants([]);
    setPage('home');
    window.location.reload();
  };

  // RICERCA-AGENDA (PO 2026-11-08): la barra dell'agenda cerca e agisce sul posto.
  const studioIdSessione = session?.user?.app_metadata?.studio_id;
  const archivioAttivo = !!features?.archivio_documenti;
  const ricercaAgenda = useMemo(() => ({
    db: supabase, studioId: studioIdSessione,
    apriNote: () => setPage('note'), apriNota: () => setPage('note'),
    apriPassword: (q) => { setPasswordQuery(q || ''); setPage('password'); },
    ...(archivioAttivo ? { apriDocumenti: () => setPage('archivio') } : {}),
    // DOCUMENTI-STUDIO (PO 2026-11-08): acquisire e cercare documenti anche in Studio.
    acquisisci: () => setAcquisisciAperto(true),
    cercaDocumenti: async (q) => {
      const { cercaDocumentiStudio, apriFileDocumento } = await import('./lib/documentiStudio.js');
      return (await cercaDocumentiStudio(supabase, q, 6)).map((d) => ({
        id: `${d.tabella}-${d.id}`, titolo: d.titolo, sottotitolo: [d.paziente_nome, d.data ? new Date(`${d.data}T12:00`).toLocaleDateString('it-IT') : ''].filter(Boolean).join(' · '),
        apri: () => {
          if (d.tabella === 'documenti_studio') { apriFileDocumento(supabase, d.file_path).catch(() => {}); return; }
          const paziente = ultimi.current.patients?.find((x) => x.id === d.paziente_id);
          if (archivioAttivo || !paziente) setPage('archivio'); else ultimi.current.goSchedaPaz?.(paziente, 'doc');
        },
      }));
    },
    chiediPoliedron: (command) => setQuickHubPoliedronRequest({ id: requestId(), command }),
    // CREA (PO 2026-11-08): dal + dell'agenda ogni voce apre subito il suo modulo.
    nuovo: (target) => ultimi.current.goNuovoElemento?.(target),
    scriviNota: () => { setNoteScrivi((n) => n + 1); setPage('note'); },
    nuovaPassword: () => { setPasswordQuery(''); setPasswordNuova((n) => n + 1); setPage('password'); },
  }), [studioIdSessione, archivioAttivo]);
  ultimi.current = { patients, goSchedaPaz: (p, tab) => goSchedaPaz(p, tab), goNuovoElemento };
  if (session === undefined) return <LoadingScreen />;
  if (recuperoPassword && session) return <NuovaPasswordScreen onFatto={() => setRecuperoPassword(false)} />;
  if (session === null) return <LoginScreen onLogin={() => {}} brand={phoneApp ? 'Poliedron' : 'Poliedra'} />;
  // The Poliedron app opens on the chat at once (WhatsApp style); studio data
  // keeps loading in the background and other pages open once it is ready.
  if (dataLoading && !phoneApp) return <LoadingScreen />;

  if (!studioAttivo && !isSuperAdmin) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.bg, padding: 24, textAlign: 'center' }}>
        <div>
          <div style={{ fontSize: 40, marginBottom: 12 }}>⏸️</div>
          <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>Account sospeso</div>
          <div style={{ fontSize: 13, color: C.txm, marginBottom: 20, maxWidth: 320 }}>Il tuo account è temporaneamente sospeso. Contatta l'assistenza per maggiori informazioni.</div>
          <button onClick={handleLogout} style={{ background: C.pri, border: 'none', borderRadius: 10, padding: '11px 22px', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Esci</button>
        </div>
      </div>
    );
  }

  const navVisibile = NAV.filter((n) =>
    (n.id !== 'wa' || features.whatsapp) &&
    (n.id !== 'spese' || features.spese) &&
    (n.id !== 'archivio' || features.archivio_documenti) &&
    (n.id !== 'controllo' || features.controllo_gestione) &&
    (n.id !== 'agenteai' || isStudioAdmin)
  );

  // POL-AI-001 §12: the exact capability-based permissions object Dashboard's
  // own quick actions already compute from — Poliedron's action registry
  // reuses it (via isQuickActionAllowed) instead of a second RBAC model.
  const homePermissions = buildHomePermissions({ membership: studioMembership, features, vertical: studioInfo?.vertical });

  const sidebarLogoSrc = features.custom_logo && studioInfo?.custom_logo_b64
    ? studioInfo.custom_logo_b64
    : LOGO_WHITE_PER_SLUG[getLogoSlug(studioInfo?.vertical)];
  const sidebarLogoChiaroSrc = features.custom_logo && studioInfo?.custom_logo_b64
    ? studioInfo.custom_logo_b64
    : LOGO_SCURO_PER_SLUG[getLogoSlug(studioInfo?.vertical)];
  const navigateFromPoliedron = (nextPage) => {
    if (phoneApp && dataLoading && nextPage !== 'chat') { setPendingPage(nextPage); return; }
    setSchedaDashPaz(null);
    pulisciPosizione(['schedaPazId', 'schedaPazTab']);
    setPage(nextPage);
  };

  return (
    <div className={`${isMobile ? 'app-shell app-shell--mobile' : 'app-shell app-shell--desktop'}${phoneApp ? ' poliedron-phone-app' : ''}`} style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', height: '100dvh', minHeight: '100dvh', background: C.bg, overflow: 'hidden', ...phoneViewportStyle }}>
      {!isMobile && !(phoneApp && page === 'chat') && (
        <PremiumSidebar
          nav={navVisibile}
          page={page}
          setPage={navigateFromPoliedron}
          logoSrc={sidebarLogoSrc}
          logoChiaroSrc={sidebarLogoChiaroSrc}
          studioName={studioInfo?.nome}
          userName={userName}
          onLogout={handleLogout}
        />
      )}
      {pendingPage && <div className="poliedron-pending-page" role="status">Apro {NAV.find((n) => n.id === pendingPage)?.l || 'la pagina'}…</div>}
      <div className="app-main" style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
      {/* POL-UI-005: mobile top header (logo/page name/Esci) removed — it cost
          too much vertical space for no real value on a small screen and kept
          this wrapper permanently dark (see PremiumVisualSystem.css). The app
          is now genuinely fullscreen on mobile: #app-scroll below carries
          safe-area-inset-top itself instead of a header absorbing it, and
          Esci moved into Impostazioni → Profilo (bottom of that screen).
          Desktop/tablet keep PremiumSidebar (branding + Esci) untouched. */}

      {syncError && (
        <div style={{ background: C.danL, borderBottom: `2px solid ${C.dan}`, padding: `${isMobile ? 'calc(9px + env(safe-area-inset-top, 0px))' : '9px'} 14px 9px`, display: 'flex', alignItems: 'flex-start', gap: 8, flexShrink: 0 }}>
          <span style={{ fontSize: 15, flexShrink: 0 }}>⚠️</span>
          <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: '#C53030', lineHeight: 1.4 }}>{syncError}</span>
          <button onClick={() => setSyncError(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, flexShrink: 0, color: '#C53030', fontWeight: 800, fontSize: 14 }}>✕</button>
        </div>
      )}

      {updateReady && (
        // AGGIORNAMENTO-AVVISO (PO 2026-12-08): avviso ben visibile, con un tasto vero «Aggiorna ora».
        <div role="status" aria-live="polite" style={{ background: C.priL, borderBottom: `2px solid ${C.pri}`, padding: `${isMobile ? 'calc(10px + env(safe-area-inset-top, 0px))' : '10px'} 14px 10px`, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <span aria-hidden="true" style={{ fontSize: 16, flexShrink: 0 }}>🔄</span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: C.txt, lineHeight: 1.35 }}>{aggiornando ? 'Aggiorno Poliedra…' : 'Nuova versione disponibile'}</span>
          <button onClick={updateReady} disabled={aggiornando} style={{ minHeight: 40, padding: '0 16px', borderRadius: 999, border: 'none', cursor: aggiornando ? 'default' : 'pointer', background: C.pri, color: '#fff', fontSize: 14, fontWeight: 750, flexShrink: 0 }}>{aggiornando ? 'Attendi…' : 'Aggiorna ora'}</button>
          {!aggiornando && <button onClick={() => setUpdateReady(null)} aria-label="Più tardi" title="Più tardi" style={{ width: 40, height: 40, background: 'none', border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0, color: C.pri, fontWeight: 800, fontSize: 16 }}>✕</button>}
        </div>
      )}

      {schedaDashPaz && createPortal((
        <RouteErrorBoundary>
        <Suspense fallback={<div role="status" style={{ padding: 24 }}>Caricamento scheda paziente…</div>}>
          <PatientAgendaLayer patient={schedaDashPaz.paz} minimized={!!patientAgendaRequest} saving={patientAgendaSaving} onRestore={restorePatientFromAgenda}>
          <PatientWorkspaceBoundary
            key={schedaDashPaz.paz.id}
            paz={schedaDashPaz.paz}
            onSavePatientEntry={savePatientEntry} onSalvaPiano={salvaPianoCura}
            initTab={schedaDashPaz.tab}
            plans={plans} setPlans={setPlansSync}
            payments={payments}
            saldiPiani={saldiPiani}
            appointments={appointments}
            implants={implants}
            setImplants={setImplantsSync}
            setPatients={setPatientsSync}
            onPatientChange={(updated) => setSchedaDashPaz((current) => current?.paz?.id === updated.id ? { ...current, paz: updated } : current)}
            setPayments={setPaymentsSync}
            setRichiami={setRichiamiSync}
            onNuovoAppuntamento={compressPatientForAgenda}
            richiami={richiami}
            pricelist={pricelist}
            si={studioInfo}
            features={features}
            studioMembership={studioMembership}
            currentUserId={session?.user?.id}
            isStudioAdmin={isStudioAdmin}
            documentClient={supabase}
            onClose={() => { setPatientAgendaRequest(null); setSchedaDashPaz(null); pulisciPosizione(['schedaPazId', 'schedaPazTab', 'documentoAperto']); }}
            onEdit={() => setSchedaDashPaz(null)}
            onNuovoPiano={(id) => { setSchedaDashPaz(null); goNuovoPiano(id); }}
            initialAction={schedaDashPaz.initialAction}
            initialDocumentRequest={schedaDashPaz.documentRequest}
            onDocumentRequestHandled={(requestId) => setSchedaDashPaz((current) =>
              current?.documentRequest?.requestId === requestId
                ? { ...current, documentRequest: null }
                : current
            )}
          />
          </PatientAgendaLayer>
        </Suspense>
        </RouteErrorBoundary>
      ), document.body)}

      <div id="app-scroll" style={{
        flex: '1 1 auto', minWidth: 0, minHeight: 0, width: '100%', maxWidth: '100%', boxSizing: 'border-box',
        overflowY: page === 'chat' || (isMobile && page === 'agenda') ? 'hidden' : 'auto',
        overflowX: 'hidden', overscrollBehavior: 'contain',
        // POL-UI-010 (structural): #app-scroll only ever had flex:1 from ITS
        // OWN parent — it never declared display:flex itself, so its child
        // was plain block content. Agenda's root relied on height:'100%' to
        // stretch to #app-scroll's box, and percentage heights inside a
        // flex-sized-but-not-flex-container ancestor are exactly the class
        // of thing iOS Safari is known to resolve unreliably (WebKit can
        // treat the flex item's height as indefinite for descendants'
        // percentage resolution, even though it renders with a real size) —
        // this is why the real-device iPhone test still showed a dead strip
        // after Agenda's own internal flex/ResizeObserver fixes: the chain
        // was already broken one level above Agenda entirely. Making
        // #app-scroll itself a column flex container for mobile Agenda lets
        // Agenda's root use flex:1/minHeight:0 (the same pattern already
        // relied on everywhere else in Agenda.jsx, verified reliable) instead
        // of a percentage height — no other page is affected.
        display: page === 'chat' || (isMobile && page === 'agenda') ? 'flex' : undefined,
        flexDirection: page === 'chat' || (isMobile && page === 'agenda') ? 'column' : undefined,
        // Longhand paddings only: mixing the `padding` shorthand with
        // paddingTop let React re-apply 13px on top when moving from Chat
        // (padding 0) to Agenda/Home (paddingTop 0 unchanged), shifting the
        // Agenda down in the Poliedron app.
        // POL-UI-015 §3: Dashboard follows the same fullscreen principle
        // Agenda already established — its own floating greeting bar owns
        // the top safe-area (see Dashboard.jsx's sticky header), so the
        // outer shell contributes zero top inset for Home too, instead of
        // the standard frame every other (non-fullscreen) page still keeps.
        // POL-CHAT-001 merge: Chat is a third fullscreen surface — it owns
        // its own header/composer insets, so the shell contributes nothing
        // on any breakpoint, while Home/Agenda keep exactly the POL-UI-015
        // behaviour that was approved in PR #51.
        paddingTop: isMobile ? ((page === 'agenda' || page === 'home') ? 0 : (page === 'chat' ? 0 : 'calc(13px + env(safe-area-inset-top, 0px))')) : (page === 'chat' ? 0 : 13),
        // Agenda owns an inner scroller and must extend beneath the floating
        // dock through the physical safe area. Home scrolls here (normal
        // document flow) but also owns its own dock-clearance spacer
        // beneath its last widget (see Dashboard.jsx), so it only needs the
        // bare physical safe area here, same as every other non-Agenda page.
        paddingBottom: isMobile
          ? (page === 'agenda' || page === 'chat' ? 0 : 'env(safe-area-inset-bottom, 0px)')
          : (page === 'chat' ? 0 : 28),
        scrollPaddingBottom: isMobile ? 'calc(94px + env(safe-area-inset-bottom, 0px))' : undefined,
        // POL-UI-004 Agenda mobile final: the Agenda grid should read as an
        // almost-fullscreen surface, not a page floating inside the app's
        // usual side gutter. Narrowed only for this page/breakpoint — every
        // other page keeps the standard mobile inset.
        // POL-UI-006: the standard mobile inset is a hair wider than
        // desktop's (15 vs 13) — a small, deliberate safety margin so
        // content never touches/exceeds the screen edge on real devices,
        // plus explicit overflow-x:hidden above as a hard backstop: no
        // page can ever force the whole app to scroll sideways again.
        // POL-UI-015 §3: Home gets the same zero left/right inset as
        // Agenda on mobile — Dashboard.jsx applies its own internal
        // horizontal padding to widget content, so the outer wrapper shows
        // no grey framing while cards still keep their own breathing room.
        // POL-CHAT-001 merge: Chat keeps its zero inset on every breakpoint.
        paddingLeft: isMobile ? ((page === 'agenda' || page === 'home') ? (page === 'agenda' ? 6 : 0) : (page === 'chat' ? 0 : 15)) : (page === 'chat' ? 0 : 13),
        paddingRight: isMobile ? ((page === 'agenda' || page === 'home') ? (page === 'agenda' ? 6 : 0) : (page === 'chat' ? 0 : 15)) : (page === 'chat' ? 0 : 13),
      }}>
        {page === 'home' && (
          <RouteErrorBoundary key={page}>
          <Suspense fallback={<LoadingScreen />}>
          <Dashboard patients={patients} setPatients={setPatientsSync} appointments={appointments} setAppointments={setAppointmentsSync} payments={payments} plans={plans} richiami={richiami} impegni={impegniStudio} implants={implants} onOpenPaz={goSchedaPaz} appTypes={appTypes} onGoAgenda={() => setPage('agenda')} onGoRichiami={() => setPage('richiami')} onNavigate={setPage} onNavigateNew={goNuovoElemento} templates={templates} userName={userName} si={studioInfo} features={features} studioId={session?.user?.app_metadata?.studio_id} currentUserId={session?.user?.id} isStudioAdmin={isStudioAdmin} studioMembership={studioMembership} activityPatientRequest={quickHubActivityRequest} onActivityPatientRequestHandled={(id) => setQuickHubActivityRequest((current) => current?.id === id ? null : current)} onLogout={handleLogout} openHomeCustomizerRequest={openHomeCustomizerRequest} onOpenHomeCustomizerRequestHandled={(id) => setOpenHomeCustomizerRequest((current) => current === id ? null : current)} />
          </Suspense>
          </RouteErrorBoundary>
        )}
        {page !== 'home' && (
          <RouteErrorBoundary key={page}>
          <Suspense fallback={<LoadingScreen />}>
            {page === 'paz' && (
              <Pazienti
                patients={patients} setPatients={setPatientsSync}
                onSavePatientEntry={savePatientEntry} onSalvaPiano={salvaPianoCura}
                plans={plans} setPlans={setPlansSync}
                payments={payments} setPayments={setPaymentsSync} appointments={appointments} si={studioInfo}
                richiami={richiami} setRichiami={setRichiamiSync}
                features={features}
                studioMembership={studioMembership}
                currentUserId={session?.user?.id}
                isStudioAdmin={isStudioAdmin}
                onNuovoPiano={goNuovoPiano}
                implants={implants} setImplants={setImplantsSync}
                setAppointments={setAppointmentsSync}
                onNuovoAppuntamento={goAgendaPaz}
                onOpenPatient={(patient) => goSchedaPaz(patient, 'info')}
                templates={templates}
                pricelist={pricelist}
                autoOpenNew={autoOpenNew === 'paz'} onAutoOpenNewHandled={() => setAutoOpenNew(null)}
              />
            )}
            {page === 'preventivi' && <Preventivi patients={patients} plans={plans} setPlans={setPlansSync} pricelist={pricelist} si={studioInfo} onSave={savePatientEntry} onSalvaPiano={salvaPianoCura} autoOpenNew={autoOpenNew === 'preventivi'} onAutoOpenNewHandled={()=>setAutoOpenNew(null)} />}
            {page === 'piani' && (
              <Piani
                patients={patients} plans={plans} setPlans={setPlansSync} payments={payments} setPayments={setPaymentsSync}
                pricelist={pricelist} templates={templates} si={studioInfo} features={features}
                initPatId={initPatId} onClearInitPat={() => setInitPatId(null)}
                onOpenPaz={goSchedaPaz} onSalvaPiano={salvaPianoCura} onNuovoAppuntamento={goAgendaPaz}
                autoOpenNew={autoOpenNew === 'piani'} onAutoOpenNewHandled={() => setAutoOpenNew(null)}
              />
            )}
            {(page === 'paga' || page === 'incassi') && <FinancialWorkspace studioId={session?.user?.app_metadata?.studio_id} si={studioInfo} patients={patients} plans={plans} payments={payments} pricelist={pricelist} setPlans={setPlansSync} setPayments={setPaymentsSync} onOpenPaz={goSchedaPaz} autoOpenNew={autoOpenNew === 'paga'} autoOpenNewPrefill={autoOpenNew === 'paga' ? autoOpenNewPrefill : null} onAutoOpenNewHandled={() => { setAutoOpenNew(null); setAutoOpenNewPrefill(null); }} />}
            {page === 'listino' && <Listino pricelist={pricelist} setPricelist={setPricelistSync} si={studioInfo} patients={patients} />}
            {page === 'agenda' && <Agenda plans={plans} pricelist={pricelist} onSaveBookingTreatment={async args=>{const {persistBookingTreatment}=await import('./lib/appointmentEntry.js');return persistBookingTreatment({db:DB,...args,onApplied:row=>setPlans(current=>current.some(p=>String(p.id)===String(row.id))?current.map(p=>String(p.id)===String(row.id)?row:p):[...current,row])});}} followUpRequest={patientAgendaRequest} onBookFollowUp={bookPatientFromAgenda} onCancelFollowUp={restorePatientFromAgenda} onPatientAction={openAppointmentPatientAction} renderAppointmentWorkspace={(patient, appointment, onClose, onBusyChange, registerClose) => <Suspense fallback={<p role="status">Caricamento appuntamento…</p>}><AppointmentWorkspace key={appointment.id} patient={patient} appointment={appointment} plans={plans} payments={payments} onSave={async (draft) => { const { persistAppointmentEntry } = await import('./lib/appointmentEntry.js'); return persistAppointmentEntry({ db: DB, patient, appointment, draft, onApplied: (kind, row) => { const setter = kind === 'plan' ? setPlans : setPayments; setter(current => current.some(item => String(item.id) === String(row.id)) ? current.map(item => String(item.id) === String(row.id) ? row : item) : [...current, row]); } }); }} pricelist={pricelist} templates={templates} si={studioInfo} features={features} onClose={onClose} onBusyChange={onBusyChange} registerClose={registerClose} setPlans={setPlansSync} db={supabase} studioId={session?.user?.app_metadata?.studio_id} onNoShow={({ giorni }) => segnaNonPresentato(patient, appointment, giorni)} /></Suspense>} patients={patients} setPatients={setPatientsSync} appointments={appointments} setAppointments={setAppointmentsSync} appTypes={appTypes} initPazienteId={agendaInitPaz} onClearInitPaz={() => setAgendaInitPaz(null)} templates={templates} userName={userName} features={features} impegni={impegni} setImpegni={setImpegniSync} si={studioInfo} setStudioInfo={setStudioInfoSync} onOpenPatient={(patient) => goSchedaPaz(patient, 'info')} onOpenRecall={openQuickHubRecall} onOpenActivity={openQuickHubActivity} onPoliedronCommand={openQuickHubPoliedron} onOpenSearch={() => setPoliedronSearchRequest({ id: requestId() })} ricerca={ricercaAgenda} personale={personaleMostra} />}
            {page === 'richiami' && <Richiami patients={patients} plans={plans} payments={payments} appointments={appointments} richiami={richiami} setRichiami={setRichiamiSync} templates={templates} features={features} onOpenPaz={goSchedaPaz} si={studioInfo} autoOpenNew={autoOpenNew === 'richiami'} onAutoOpenNewHandled={() => setAutoOpenNew(null)} initialPatientRequest={quickHubRecallRequest} onInitialPatientRequestHandled={(id) => setQuickHubRecallRequest((current) => current?.id === id ? null : current)} />}
            {page === 'attivita' && <Attivita patients={patients} onOpenPaz={goSchedaPaz} richiami={richiami} setRichiami={setRichiamiSync} plans={plans} payments={payments} appointments={appointments} templates={templates} features={features} si={studioInfo} />}
            {page === 'spese' && <Spese studioId={session?.user?.app_metadata?.studio_id} patients={patients} autoOpenNew={autoOpenNew === 'spese'} onAutoOpenNewHandled={() => setAutoOpenNew(null)} />}
            {page === 'controllo' && <ControlloGestione studioId={session?.user?.app_metadata?.studio_id} si={studioInfo} patients={patients} plans={plans} setPlans={setPlansSync} payments={payments} setPayments={setPaymentsSync} appointments={appointments} pricelist={pricelist} onOpenPaz={goSchedaPaz} isDentistico={!studioInfo?.vertical || studioInfo.vertical === 'dentistico'} />}
            {page === 'poliedron' && <PoliedronHub patients={patients} plans={plans} appointments={appointments} payments={payments} implants={implants} studioId={session?.user?.app_metadata?.studio_id} isStudioAdmin={isStudioAdmin} features={features} studioMembership={studioMembership} si={studioInfo} onOpenPaz={goSchedaPaz} onNavigate={setPage} />}
            {page === 'archivio' && <ArchivioDocs studioId={session?.user?.app_metadata?.studio_id} patients={patients} onApriDocFiscale={(p) => goSchedaPaz(p, 'doc')} onApriDocMedico={(p) => goSchedaPaz(p, 'doc')} onApriDocConsenso={(p) => goSchedaPaz(p, 'doc')} initialFiltroTipo={archivioFiltroTipoHint} />}
            {page === 'note' && <NotePage key={noteScrivi} scriviSubito={noteScrivi > 0} db={supabase} studioId={session?.user?.app_metadata?.studio_id} />}
            {acquisisciAperto && <Suspense fallback={null}><AcquisisciDocumento conDestinazione={personaleMostra} db={supabase} studioId={session?.user?.app_metadata?.studio_id} patients={patients} onClose={() => setAcquisisciAperto(false)} /></Suspense>}
            {!acquisisciAperto && page !== 'chat' && page !== 'studio' && <TastoAcquisisci className="studio-acquisisci" onClick={() => setAcquisisciAperto(true)} />}
            {/* HOME-STUDIO (PO 2026-11-17, mockup approvato): «Studio» apre la Home dello Studio, gemella di Personale. */}
            {page === 'studio' && <StudioHome
              nav={navVisibile} patients={patients} appointments={appointments} richiami={richiami} plans={plans} payments={payments}
              managementControl={homePermissions.managementControl} conSpese={Boolean(features.spese)}
              vai={setPage} apriPaziente={(p) => goSchedaPaz(p, 'info')} onImpostazioni={() => setPage('set')}
              azioni={{
                appuntamento: () => setPoliedronBookingOpen(true),
                paziente: () => goNuovoElemento('paz'),
                ricetta: () => openPrescription({}),
                preventivo: () => goNuovoElemento('preventivi'),
                incasso: () => goNuovoElemento('paga'),
                spesa: () => goNuovoElemento('spese'),
                acquisisci: () => setAcquisisciAperto(true),
              }}
            />}
            {/* PERSONALE-SUBITO (PO 2026-11-17): «Personale» apre subito la Home personale (Da fare, Conti,
                Documenti, Scan, Il tuo spazio, Recenti), non più il menu a riquadri. */}
            {(page === 'perte' || page === 'altro') && (personaleMostra ? <VaiAPersonale /> : <p role="status" style={{ padding: 24, textAlign: 'center' }}>{dataLoading ? 'Carico…' : 'Personale è disponibile solo per il suo titolare.'}</p>)}
            {page === 'password' && <PasswordPage key={passwordNuova} nuovaSubito={passwordNuova > 0} db={supabase} studioId={session?.user?.app_metadata?.studio_id} cercaIniziale={passwordQuery} />}
            {page === 'wa' && <WhatsApp patients={patients} appointments={appointments} templates={templates} setTemplates={setTemplatesSync} />}
            {page === 'agenteai' && <AgenteAISetup features={features} />}
            {page === 'set' && <Impostazioni studioInfo={studioInfo} setStudioInfo={setStudioInfoSync} appTypes={appTypes} setAppTypes={setAppTypesSync} currentUserId={session?.user?.id} onNomeChange={(n) => setUserName(n)} features={features} theme={theme} toggleTheme={toggleTheme} isStudioAdmin={isStudioAdmin} isSuperAdmin={isSuperAdmin} onLogout={handleLogout} onCheckUpdate={checkForUpdate} onOpenHomeCustomizer={() => { setPage('home'); setOpenHomeCustomizerRequest(Date.now()); }} studioMembership={studioMembership} />}
            {page === 'chat' && <div ref={setPoliedronChatHost} className="poliedron-chat-host" />}
          </Suspense>
          </RouteErrorBoundary>
        )}
      </div>

      {ricettaLibera && (
        <RicettaConRicerca
          patients={patients}
          setPatients={setPatientsSync}
          si={studioInfo}
          features={features}
          initialPrefill={ricettaLibera.prefill}
          requestId={ricettaLibera.requestId}
          onClose={() => setRicettaLibera(null)}
        />
      )}

      <Poliedron
        phoneApp={phoneApp}
        personale={personaleMostra}
        onDataChanged={async (changed, records) => {
          // POL-AI-010: show the rows Poliedron just wrote immediately (returned by
          // the server), then reload only the tables its action touched.
          const reload = { appointments: ['dm_a', setAppointments], patients: ['dm_p', setPatients], richiami: ['dm_ri', setRichiami], impegni_personali: ['dm_ip', setImpegni], payments: ['dm_py', setPayments], plans: ['dm_pl', setPlans], implants: ['dm_im', setImplants] };
          for (const [t, rows] of Object.entries(records || {})) {
            if (!reload[t] || !Array.isArray(rows)) continue;
            reload[t][1]((prev) => {
              const byId = new Map((prev || []).map((r) => [String(r.id), r]));
              for (const raw of rows) {
                const row = DB.fromRow(reload[t][0], raw);
                if (row?.id != null) byId.set(String(row.id), { ...byId.get(String(row.id)), ...row });
              }
              return [...byId.values()];
            });
          }
          await Promise.all(changed.filter((t) => reload[t]).map(async (t) => reload[t][1](await DB.getAll(reload[t][0], { throwOnError: true }))));
        }}
        isMobile={isMobile}
        page={page}
        setPage={navigateFromPoliedron}
        patients={patients}
        plans={plans}
        payments={payments}
        pricelist={pricelist}
        appointments={appointments}
        richiami={richiami}
        impegni={impegniStudio}
        goSchedaPaz={goSchedaPaz}
        farmaciPreferiti={farmaciPreferitiStudio}
        studioInfo={studioInfo}
        onCreatePatient={async (data) => {
          // New patient from Poliedron (rubrica or search): saved at once, then
          // added to the list without re-sending it through the sync setter.
          const saved = await DB.insert('dm_p', data);
          setPatients((current) => [...current, saved]);
          return saved;
        }}
        features={features}
        isStudioAdmin={isStudioAdmin}
        vertical={studioInfo?.vertical}
        studioId={session?.user?.app_metadata?.studio_id}
        userId={session?.user?.id}
        currentPatient={schedaDashPaz?.paz || null}
        positionLocked={Boolean(schedaDashPaz)}
        onArchivioFilterHint={setArchivioFiltroTipoHint}
        openPrescription={openPrescription}
        openNew={goNuovoElemento}
        openNewPlan={goNuovoPiano}
        openNewPayment={goNuovoPagamento}
        openBooking={(payload) => setPoliedronBookingOpen(payload || true)}
        quickActionCtx={{ permissions: homePermissions, features, vertical: studioInfo?.vertical }}
        supabaseClient={supabase}
        externalCommandRequest={quickHubPoliedronRequest}
        onExternalCommandHandled={(id) => setQuickHubPoliedronRequest((current) => current?.id === id ? null : current)}
        searchRequest={poliedronSearchRequest}
        onSearchRequestHandled={(id) => setPoliedronSearchRequest((current) => current?.id === id ? null : current)}
        chatHost={poliedronChatHost}
      />
      {poliedronBookingOpen && (
        <Suspense fallback={null}>
          <QuickBookingModal
            patients={patients}
            appTypes={appTypes}
            appointments={appointments}
            impegni={impegniStudio}
            si={studioInfo}
            features={features}
            setAppointments={setAppointmentsSync}
            initialPazienteId={typeof poliedronBookingOpen === 'object' && poliedronBookingOpen?.patientId != null ? poliedronBookingOpen.patientId : undefined}
            initialData={typeof poliedronBookingOpen === 'object' ? poliedronBookingOpen?.data : undefined}
            initialOra={typeof poliedronBookingOpen === 'object' ? poliedronBookingOpen?.ora : undefined}
            onClose={() => setPoliedronBookingOpen(false)}
          />
        </Suspense>
      )}
      </div>
    </div>
  );
}
