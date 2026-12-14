import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import PoliedronEdgeDock from './PoliedronEdgeDock';
import PoliedronMobileDock, { mobileDockItems } from './PoliedronMobileDock';
import { useNavTelefono } from '../../lib/navTelefono.js';
import PoliedronBell from './PoliedronBell';
import PoliedronPanel from './PoliedronPanel';
import PoliedronChatPage from './PoliedronChatPage';
import usePoliedronConversation from './usePoliedronConversation';
import { NAVIGATION_INDEX } from '../../lib/poliedron/navigationIndex';
import { buildIntelligencePermissions, filterNavigationIndex, isActionAllowed } from '../../lib/poliedron/permissionEngine';
import { ACTION_REGISTRY } from '../../lib/poliedron/actionRegistry';
import { buildContext } from '../../lib/poliedron/contextEngine';
import { runModelTask } from '../../lib/poliedron/modelGateway.js';
import { decisioneConferma } from '../../lib/poliedron/confirmationReply.js';
import { processQuery, documentRequestFromModel } from '../../lib/poliedron/poliedraCore';
import { tabelleDopoRipristino } from '../../lib/poliedron/attivita.js';
import { runActionPlan } from '../../lib/poliedron/planner/actionExecutor';
import {
  createChatRequestId,
  normalizeModelHistory,
} from '../../lib/poliedron/conversationRepository.js';
import { describeChatError, resolveChatSurfaceState } from '../../lib/poliedron/chatErrorState.js';
import { attachmentMetadata, attachmentPayload, prepareAttachment } from '../../lib/poliedron/chatAttachment.js';
import { saveAttachmentToPatient } from '../../lib/poliedron/attachmentToPatient.js';
import { DB } from '../../lib/supabase.js';
import { buildRicettaPdf, archiviaDocumento } from '../../lib/documenti/pdfLayout.js';
import { buildPreventivoPdf } from '../../lib/documenti/preventivoPdf.js';
import { condividiPdf, copiaNumero } from '../../lib/condivisionePdf';
import { imparaDaRicetta } from '../../lib/poliedron/memoryRepository.js';
import { useTeamState } from './PoliedronTeam';
import { buildAlerts, alertsToDeliver, alertMarker, ACTION_LABEL } from '../../lib/poliedron/team/alerts.js';
import { ACTIVITY_KIND } from '../../lib/domain/dataHealthActivities.js';
import { useListini } from '../../lib/listini.js';
import { deliverAlerts, closeSolvedAlerts, answerAlert, appendMessage as appendTeamMessage, unreadIn } from '../../lib/poliedron/team/threads.js';

const summarizeStructuredResult = (result) => {
  if (result?.answer) return result.answer;
  // POL-AI-011: the save card itself asks for the patient and the confirmation.
  if (result?.attachmentSave) {
    const [only] = result.attachmentSave.candidates || [];
    return result.attachmentSave.candidates?.length === 1
      ? `Confermi di salvare il file nella scheda di ${[only.nome, only.cognome].filter(Boolean).join(' ')}?`
      : 'Scegli il paziente e conferma per salvare il file nella sua scheda.';
  }
  if (result?.directNavigation) return null;
  if (result?.actionPlan) {
    const steps = result.actionPlan.steps?.length || 0;
    const stepNames = (result.actionPlan.steps || [])
      .map((step) => step.type)
      .filter(Boolean)
      .slice(0, 5);
    return [
      `Ho preparato un piano d'azione${steps ? ` con ${steps} passaggi` : ''}.`,
      stepNames.length ? `Passaggi: ${stepNames.join(', ')}.` : '',
      'Per sicurezza, l’esecuzione richiede sempre una nuova conferma esplicita nella sessione attiva.',
    ].filter(Boolean).join(' ');
  }
  if (result?.intelligence) {
    const groups = result.intelligence.groups || result.intelligence.results || [];
    const count = Array.isArray(groups)
      ? groups.reduce((total, group) => total + (group.items?.length || 0), 0)
      : 0;
    return `Ho completato l’analisi sui dati autorevoli disponibili${count ? ` e trovato ${count} elementi` : ''}.`;
  }
  if (result?.confirmationRequired) {
    const actions = (result.suggestedActions || []).map((action) => action.label).filter(Boolean).slice(0, 3);
    return actions.length
      ? `Ho preparato la richiesta: ${actions.join(', ')}. L’azione richiede una nuova conferma esplicita nella sessione attiva.`
      : 'Ho preparato la richiesta. L’azione richiede una nuova conferma esplicita nella sessione attiva.';
  }
  const labels = (result?.searchResults || [])
    .flatMap((group) => group.items || [])
    .map((item) => item.label)
    .filter(Boolean)
    .slice(0, 5);
  if (labels.length) return `Ho trovato: ${labels.join(', ')}.`;
  return 'Ho elaborato la richiesta con le funzioni attualmente disponibili a Polyedron.';
};

/* POL-AI-001 §33 / POL-AI-002A §16-17 — mounted exactly once by App.jsx,
   survives every page change. This is the only file that talks to the
   other poliedron/* modules; PoliedronOrb (mobile) / PoliedronEdgeDock
   (desktop) / Panel/*.jsx below it are pure UI. Both triggers open this
   SAME component's state/panel — never two AI systems (§16 same
   identity, one Poliedra AI Core). */
export default function Poliedron({
  phoneApp = false,
  isMobile, page, setPage, patients, plans, payments, pricelist, appointments, richiami, impegni, goSchedaPaz, onCreatePatient, farmaciPreferiti, studioInfo,
  features, isStudioAdmin, vertical, studioId, userId, currentPatient, positionLocked = false, personale = true,
  quickActionCtx, supabaseClient, onArchivioFilterHint, openPrescription, openNew, openNewPlan, openNewPayment, openBooking,
  externalCommandRequest, onExternalCommandHandled, chatHost, onDataChanged,
  searchRequest, onSearchRequestHandled,
  /* POL-CHAT-001 merge: PR #51 declared an `unreadCount = 0` PROP here
     because §7 explicitly shipped the bell without a notification engine.
     PR #53 supplies the real producer — the conversation hook below returns
     an authoritative `unreadCount` from the persisted conversation —
     so the placeholder prop is deliberately gone: keeping it would shadow
     the real value and re-freeze the badge at 0. */
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  // POL-AI-005B: outcome of the last runActionPlan() call — null while
  // idle/previewing, then { outcome, completedSteps, failedStep,
  // recoveryActions } once the user has confirmed and execution finished.
  const [panelActionRunResult, setPanelActionRunResult] = useState(null);
  const [panelActionRunning, setPanelActionRunning] = useState(false);
  const [chatActionRunResult, setChatActionRunResult] = useState(null);
  const [chatActionRunning, setChatActionRunning] = useState(false);
  const [externalContext, setExternalContext] = useState(null);
  const [chatStructuredState, setChatStructuredState] = useState(null);
  // A prescription Poliedron prepared as a PDF in chat, waiting for the clinician.
  const [chatPreparedDocument, setChatPreparedDocument] = useState(null);
  const [preparedDocumentBusy, setPreparedDocumentBusy] = useState(false);
  const chatStructuredStateRef = useRef(null);
  chatStructuredStateRef.current = chatStructuredState;
  const modelConfirmationRef = useRef(null);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const inputRef = useRef(null);
  const panelId = useId();
  const requestSeq = useRef(0);
  const previewTimerRef = useRef(null);
  const persistedRequestRef = useRef(false);
  const actionExecutionRef = useRef(false);
  const pendingPanelRequestRef = useRef(null);
  const pendingChatRequestRef = useRef(null);
  // POL-AI-008: file allegato ai messaggi della Chat. Resta solo in memoria
  // (mai salvato): per riprovare un invio fallito lo si ritrova qui per
  // request_id; dopo un ricaricamento della pagina va riallegato.
  const [chatAttachment, setChatAttachment] = useState(null);
  const [chatAttachmentPreparing, setChatAttachmentPreparing] = useState(false);
  const [chatAttachmentSaving, setChatAttachmentSaving] = useState(false);
  const attachmentsByRequestRef = useRef(new Map());
  const pageRef = useRef(page);
  const openRef = useRef(open);
  const conversationMessagesRef = useRef([]);
  const {
    conversation: primaryConversation,
    messages: conversationMessages,
    hasOlder: conversationHasOlder,
    loading: conversationLoading,
    loadingOlder: conversationLoadingOlder,
    unreadCount: conversationUnreadCount,
    error: conversationError,
    errorState: conversationErrorState,
    loadOlder: loadOlderMessages,
    appendMessage,
    setDeliveryStatus,
    markVisibleMessagesRead,
    retryInitialization,
  } = usePoliedronConversation({
    client: supabaseClient,
    studioId,
    userId,
  });

  const permissionCtx = useMemo(() => ({ features, isStudioAdmin }), [features, isStudioAdmin]);

  const navigationIndex = useMemo(() => filterNavigationIndex(NAVIGATION_INDEX, permissionCtx), [permissionCtx]);
  const actions = useMemo(
    () => ACTION_REGISTRY.filter((a) => isActionAllowed(a, { ...permissionCtx, quickActionCtx })),
    [permissionCtx, quickActionCtx]
  );
  const intelligencePermissions = useMemo(
    () => buildIntelligencePermissions(quickActionCtx?.permissions),
    [quickActionCtx?.permissions]
  );

  const context = useMemo(
    () => buildContext({
      page,
      vertical,
      studioId,
      currentPatient: externalContext?.patient || currentPatient,
      currentAppointment: externalContext?.appointment || null,
      isStudioAdmin,
      features,
    }),
    [page, vertical, studioId, currentPatient, externalContext, isStudioAdmin, features]
  );

  const processPermissions = useMemo(() => ({
    managementControl: permissionCtx.features?.controllo_gestione === true && !!isStudioAdmin,
    intelligence: intelligencePermissions,
    homePermissions: quickActionCtx?.permissions || {},
  }), [permissionCtx, intelligencePermissions, isStudioAdmin, quickActionCtx]);

  const listiniPoliedron = useListini(); // LISTINI-CONVENZIONI
  const processSources = useMemo(() => ({
    patients,
    plans,
    payments,
    pricelist,
    listini: listiniPoliedron,
    appointments,
    recalls: richiami,
    activities: impegni,
    navigationIndex,
    actions,
    farmaciPreferiti,
  }), [patients, plans, payments, pricelist, listiniPoliedron, appointments, richiami, impegni, navigationIndex, actions, farmaciPreferiti]);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    conversationMessagesRef.current = conversationMessages;
  }, [conversationMessages]);

  // §25 — Cmd/Ctrl+K opens Poliedron from anywhere, desktop only per spec
  // (mobile stays touch-first). Registered at document level so it works
  // regardless of which page/element currently has focus.
  useEffect(() => {
    if (isMobile) return undefined;
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isMobile]);

  const close = useCallback(() => {
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    requestSeq.current += 1;
    setOpen(false);
    setQuery('');
    setState(null);
    setPanelActionRunResult(null);
    setExternalContext(null);
  }, []);

  const processRequest = useCallback(async (q, { allowModel = false, conversationHistory = [], attachment = null } = {}) => {
    const result = await processQuery({
      query: q,
      context,
      permissions: processPermissions,
      sources: processSources,
      conversationHistory,
      supabaseClient,
      allowModel,
      attachment: attachmentPayload(attachment),
    });
    // POL-AI-010: Poliedron executes clear, conflict-free writes directly;
    // refresh exactly what changed so agenda and patient views stay current.
    if (result?.dataChanged?.length) {
      // The written rows are applied at once; the reconciling reload runs in the
      // background so the answer is never held back by it.
      Promise.resolve(onDataChanged?.(result.dataChanged, result.dataRecords)).catch((error) => {
        console.warn('Poliedron: aggiornamento dei dati non riuscito', error);
      });
    }
    return result;
  }, [context, processPermissions, processSources, supabaseClient, onDataChanged]);

  const executePersistedQuery = useCallback(async (
    q,
    { retryMessage = null, requestId: retainedRequestId = null, readAssistant = false, attachment = null } = {}
  ) => {
    const requestId = retryMessage?.request_id || retainedRequestId || createChatRequestId();
    let userMessage = retryMessage;
    if (retryMessage) {
      userMessage = await setDeliveryStatus(retryMessage.id, 'pending');
    } else {
      userMessage = await appendMessage({
        requestId,
        role: 'user',
        content: q,
        deliveryStatus: 'pending',
        ...(attachment ? { metadata: { allegato: attachmentMetadata(attachment) } } : {}),
      });
    }

    try {
      const result = await processRequest(q, {
        allowModel: true,
        conversationHistory: normalizeModelHistory(conversationMessagesRef.current, {
          excludeRequestId: requestId,
        }),
        attachment,
      });
      if (result.modelError) throw new Error(result.modelError);

      let assistantText = summarizeStructuredResult(result);
      if (!assistantText && result.directNavigation) {
        const destination = navigationIndex.find((item) => item.id === result.directNavigation.navId);
        assistantText = destination ? `Apro ${destination.label}.` : 'Apro la sezione richiesta.';
      }
      if (assistantText) {
        await appendMessage({
          requestId,
          role: 'assistant',
          content: assistantText,
          deliveryStatus: 'sent',
          readAt: (typeof readAssistant === 'function' ? readAssistant() : readAssistant)
            ? new Date().toISOString()
            : null,
          metadata: { intent: result.intent || null },
        });
      }
      await setDeliveryStatus(userMessage.id, 'sent');
      return result;
    } catch (nextError) {
      await setDeliveryStatus(userMessage.id, 'failed');
      throw nextError;
    }
  }, [appendMessage, navigationIndex, processRequest, setDeliveryStatus]);

  const runPersistedRequest = useCallback(async (q, options = {}) => {
    if (!primaryConversation?.id) throw new Error('CHAT_CONVERSATION_NOT_READY');
    if (persistedRequestRef.current) throw new Error('CHAT_REQUEST_IN_PROGRESS');
    persistedRequestRef.current = true;
    setChatSending(true);
    try {
      return await executePersistedQuery(q, options);
    } finally {
      persistedRequestRef.current = false;
      setChatSending(false);
    }
  }, [executePersistedQuery, primaryConversation?.id]);

  /* POL-AI-009: a prescription prepared by Poliedron in chat opens the real
     Ricetta form already filled in; the clinician reviews it and generates
     the PDF. Only for a patient of this studio's (RLS-scoped) list and only
     when the Ricetta action is allowed for this user. */
  const openPreparedDocument = useCallback((documentRequest) => {
    // A quote that cannot be shown in chat: open the patient's plans instead.
    if (documentRequest?.type === 'preventivo') {
      const patient = (patients || []).find((p) => String(p.id) === String(documentRequest.patientId));
      if (!patient || !goSchedaPaz) return false;
      goSchedaPaz(patient, 'piani');
      return true;
    }
    if (!documentRequest || documentRequest.type !== 'ricetta') return false;
    const patient = (patients || []).find((p) => String(p.id) === String(documentRequest.patientId));
    const allowed = actions.some((action) => action.id === 'prescription.create');
    if (!patient || !allowed || !openPrescription) {
      setChatError(!patient
        ? 'Non trovo il paziente della ricetta tra quelli dello studio.'
        : 'Non posso aprire il modulo Ricetta con i permessi attuali.');
      return false;
    }
    openPrescription({ patient, farmaci: documentRequest.farmaci });
    return true;
  }, [actions, goSchedaPaz, openPrescription, patients]);

  const preparedStorageKey = studioId && userId ? `poliedron_ricetta_preparata_${studioId}_${userId}` : null;
  const preparedRestoredRef = useRef(false);

  /* In chat a prescription becomes a real PDF at once (same generator and
     layout as the Ricetta form). Nothing is archived or sent until the
     clinician confirms, downloads or shares it; "Modifica" opens the usual form. */
  const prepareDocumentInChat = useCallback((documentRequest) => {
    // PO: "quando chiedo preventivo … darmi il preventivo in chat". The plan is
    // already saved on the patient's record; the PDF is built here, never stored.
    if (documentRequest?.type === 'preventivo') {
      const patient = (patients || []).find((p) => String(p.id) === String(documentRequest.patientId));
      if (!patient || !studioInfo) return openPreparedDocument(documentRequest);
      try {
        const data = new Date().toISOString().slice(0, 10);
        const pdf = buildPreventivoPdf({ pl: documentRequest.piano, paz: patient, si: studioInfo });
        preparedRestoredRef.current = true;
        setChatPreparedDocument({ id: `${Date.now()}`, kind: 'preventivo', quoteClient: supabaseClient, quoteStudio: studioInfo, request: documentRequest, patient, piano: documentRequest.piano, pdf, data, status: 'ready', notice: '', savedAt: Date.now() });
        return true;
      } catch {
        return openPreparedDocument(documentRequest);
      }
    }
    if (!documentRequest || documentRequest.type !== 'ricetta') return false;
    const patient = (patients || []).find((p) => String(p.id) === String(documentRequest.patientId));
    const allowed = actions.some((action) => action.id === 'prescription.create');
    if (!patient || !allowed || !studioInfo) return openPreparedDocument(documentRequest);
    try {
      const data = new Date().toISOString().slice(0, 10);
      const pdf = buildRicettaPdf({ si: studioInfo, paziente: patient, farmaci: documentRequest.farmaci, data });
      preparedRestoredRef.current = true;
      setChatPreparedDocument({ id: `${Date.now()}`, request: documentRequest, patient, farmaci: documentRequest.farmaci, pdf, data, status: 'ready', notice: '', savedAt: Date.now() });
      return true;
    } catch {
      return openPreparedDocument(documentRequest);
    }
  }, [actions, openPreparedDocument, patients, studioInfo, supabaseClient]);

  // Once per prescription: a download, a send and a save never archive twice.
  const archivePreparedDocument = useCallback(async (prepared) => {
    if (prepared.kind === 'preventivo') return null; // il piano è già nei preventivi e nella scheda del paziente
    if (prepared.archiveDone) return prepared.archived;
    const saved = await archiviaDocumento(supabaseClient, {
      si: studioInfo, studioId, paziente: prepared.patient, tipoDoc: prepared.pdf.tipoDoc, titolo: prepared.pdf.titolo, data: prepared.data, dataUrl: prepared.pdf.dataUrl,
    });
    // Poliedron learns the posology the clinician actually confirmed.
    void imparaDaRicetta(supabaseClient, { studioId, userId, farmaci: prepared.farmaci });
    setChatPreparedDocument((current) => current?.id === prepared.id ? { ...current, archiveDone: true, archived: saved } : current);
    return saved;
  }, [studioId, studioInfo, supabaseClient, userId]);

  /* "Condividi" or "Scarica" from the PDF viewer: the clinician took the
     prescription out of the app, so it goes into the patient's archive too. */
  const exportPreparedDocument = useCallback(async () => {
    const prepared = chatPreparedDocument;
    if (!prepared || prepared.archiveDone) return;
    const saved = await archivePreparedDocument(prepared);
    if (saved) setChatPreparedDocument((current) => current?.id === prepared.id ? { ...current, notice: 'Salvata nell\u2019archivio della scheda del paziente.' } : current);
  }, [archivePreparedDocument, chatPreparedDocument]);

  /* The prepared prescription survives a reload of the app (iOS reloads an
     installed app after a download, a share or a long time in background):
     kept on this device only, for 12 hours, like the Documenti form drafts.
     The PDF is rebuilt from the same data, never stored. */
  useEffect(() => {
    if (!preparedStorageKey || preparedRestoredRef.current || !studioInfo || !(patients || []).length) return;
    preparedRestoredRef.current = true;
    try {
      const raw = window.localStorage.getItem(preparedStorageKey);
      const stored = raw ? JSON.parse(raw) : null;
      if (!stored || Date.now() - stored.savedAt > 12 * 60 * 60 * 1000) { window.localStorage.removeItem(preparedStorageKey); return; }
      const patient = patients.find((p) => String(p.id) === String(stored.patientId));
      if (!patient) return;
      const pdf = stored.kind === 'preventivo'
        ? buildPreventivoPdf({ pl: stored.piano, paz: patient, si: studioInfo, data: stored.data })
        : buildRicettaPdf({ si: studioInfo, paziente: patient, farmaci: stored.farmaci, data: stored.data });
      setChatPreparedDocument((current) => current || { ...stored, patient, pdf, ...(stored.kind === 'preventivo' ? { quoteClient: supabaseClient, quoteStudio: studioInfo } : {}) });
    } catch { /* storage unavailable or old data: nothing to restore */ }
  }, [patients, preparedStorageKey, studioInfo, supabaseClient]);
  useEffect(() => {
    if (!preparedStorageKey || !preparedRestoredRef.current) return;
    try {
      if (!chatPreparedDocument) { window.localStorage.removeItem(preparedStorageKey); return; }
      const { id, kind, request, farmaci, piano, data, status, notice, archiveDone, archived, patient, savedAt } = chatPreparedDocument;
      window.localStorage.setItem(preparedStorageKey, JSON.stringify({ id, kind: kind || 'ricetta', request, patientId: patient.id, farmaci, piano, data, status, notice, archiveDone: Boolean(archiveDone), archived: archived || null, savedAt: savedAt || Date.now() }));
    } catch { /* storage full or blocked: the card still works until a reload */ }
  }, [chatPreparedDocument, preparedStorageKey]);

  const sendPreparedDocument = useCallback(async () => {
    const prepared = chatPreparedDocument;
    if (!prepared || preparedDocumentBusy) return;
    setPreparedDocumentBusy(true);
    const name = `${prepared.patient.nome} ${prepared.patient.cognome}`;
    try {
      // The share sheet must open straight from the tap: archive afterwards.
      // Copia e condivisione partono insieme: aspettare la copia prima di
      // navigator.share fa perdere il tocco e il telefono non apre il menu.
      const copia = prepared.patient.telefono ? copiaNumero(prepared.patient.telefono) : Promise.resolve(false);
      const shared = await condividiPdf(prepared.pdf.dataUrl, prepared.pdf.filename);
      const copied = await copia;
      const saved = await archivePreparedDocument(prepared);
      const where = prepared.kind === 'preventivo' ? ' È salvato nei Preventivi e nella scheda del paziente.' : saved ? ' È salvata nell\u2019archivio della scheda.' : '';
      const notice = shared
        ? `Ho aperto l\u2019invio: scegli WhatsApp e ${copied ? `incolla il numero di ${prepared.patient.nome} (già copiato)` : `il contatto di ${name}`}.${where}`
        : `Su questo dispositivo non posso aprire l\u2019invio: usa “Apri il PDF” e scaricalo.${where}`;
      setChatPreparedDocument((current) => current?.id === prepared.id ? { ...current, status: 'sent', notice } : current);
      const documento = prepared.kind === 'preventivo' ? 'Preventivo' : 'Ricetta';
      try { await appendMessage({ requestId: createChatRequestId(), role: 'assistant', content: `${documento} per ${name} confermat${prepared.kind === 'preventivo' ? 'o' : 'a'}${shared ? ' e pront' + (prepared.kind === 'preventivo' ? 'o' : 'a') + ' da inviare' : ''}.${where}`, deliveryStatus: 'sent', readAt: new Date().toISOString() }); } catch { /* the card already says it */ }
    } finally {
      setPreparedDocumentBusy(false);
    }
  }, [appendMessage, archivePreparedDocument, chatPreparedDocument, preparedDocumentBusy]);

  const savePreparedDocument = useCallback(async () => {
    const prepared = chatPreparedDocument;
    if (!prepared || preparedDocumentBusy) return;
    setPreparedDocumentBusy(true);
    try {
      const saved = await archivePreparedDocument(prepared);
      const notice = saved ? 'Salvata nell\u2019archivio della scheda del paziente.' : 'Lo studio non archivia le ricette (Impostazioni → Documenti): scarica il PDF da “Apri il PDF”.';
      setChatPreparedDocument((current) => current?.id === prepared.id ? { ...current, status: 'saved', notice } : current);
    } finally {
      setPreparedDocumentBusy(false);
    }
  }, [archivePreparedDocument, chatPreparedDocument, preparedDocumentBusy]);

  const editPreparedDocument = useCallback(() => {
    const prepared = chatPreparedDocument;
    if (!prepared) return;
    setChatPreparedDocument(null);
    openPreparedDocument(prepared.request);
  }, [chatPreparedDocument, openPreparedDocument]);

  const applyQuickResult = useCallback((result) => {
    if (result.documentRequest && openPreparedDocument(result.documentRequest)) {
      setLoading(false);
      close();
      return;
    }
    if (result.directNavigation) {
      const { navId, filtroTipo } = result.directNavigation;
      if (navId === 'archivio') onArchivioFilterHint?.(filtroTipo || 'tutti');
      setPage(navId);
      setLoading(false);
      close();
      return;
    }
    setPanelActionRunResult(null);
    setState(result);
    setHighlightedIndex(0);
    setLoading(false);
  }, [close, onArchivioFilterHint, openPreparedDocument, setPage]);

  const runQuery = useCallback((q, { allowModel = false, persist = false } = {}) => {
    if (actionExecutionRef.current) return;
    const seq = ++requestSeq.current;
    setLoading(true);
    let retainedRequest = null;
    if (persist) {
      retainedRequest = pendingPanelRequestRef.current?.content === q
        ? pendingPanelRequestRef.current
        : { content: q, requestId: createChatRequestId() };
      pendingPanelRequestRef.current = retainedRequest;
    }
    const request = persist
      ? runPersistedRequest(q, {
          requestId: retainedRequest.requestId,
          readAssistant: () => requestSeq.current === seq && openRef.current,
        }).catch((persistError) => {
          /* POL-CHAT-001 §FASE 11 — the quick panel must answer even when the
             persistent Chat backend is unavailable. `persist` is already
             false when we know persistence is down, so this only covers the
             race where the conversation disappears between the check and the
             call: persistence is best-effort, answering is not optional. */
          if (persistError?.message !== 'CHAT_CONVERSATION_NOT_READY') throw persistError;
          pendingPanelRequestRef.current = null;
          return processRequest(q, { allowModel: true });
        })
      : processRequest(q, { allowModel });
    request.then((result) => {
      if (persist && pendingPanelRequestRef.current?.requestId === retainedRequest.requestId) {
        pendingPanelRequestRef.current = null;
      }
      if (seq !== requestSeq.current) return; // stale response from an earlier keystroke — dropped
      applyQuickResult(result);
    }).catch(() => {
      if (seq !== requestSeq.current) return;
      setState({ answer: 'Non riesco a completare la richiesta in questo momento. Riprova.' });
      setLoading(false);
    });
  }, [applyQuickResult, processRequest, runPersistedRequest]);

  const runChatMessage = useCallback(async (text, retryMessage = null) => {
    if (persistedRequestRef.current || actionExecutionRef.current || !primaryConversation?.id) {
      /* POL-CHAT-001 §FASE 10 — precedence. A real initialization failure is
         reported as what it is (missing schema / denied permission / no
         network); "si sta ancora caricando" is said ONLY when the
         conversation is genuinely still initializing with no error. */
      const described = conversationErrorState;
      setChatError(
        actionExecutionRef.current
          ? 'Attendi il completamento del piano d’azione in corso.'
          : primaryConversation?.id
          ? 'Attendi il completamento della richiesta in corso.'
          : described
          ? described.message
          : conversationLoading
          ? 'La conversazione si sta ancora caricando. Riprova tra poco.'
          : 'La Chat non è disponibile in questo momento. Riprova.'
      );
      return false;
    }
    const attachment = retryMessage
      ? attachmentsByRequestRef.current.get(retryMessage.request_id) || null
      : chatAttachment;
    if (retryMessage?.metadata?.allegato && !attachment) {
      setChatError(`Il file "${retryMessage.metadata.allegato.nome || 'allegato'}" non è più disponibile: allegalo di nuovo e reinvia il messaggio.`);
      return false;
    }
    setChatError('');
    // POL-AI-010: a typed "sì" / "no" decides the pending confirmation, like the buttons.
    const pendingConfirmation = !retryMessage ? chatStructuredStateRef.current?.modelConfirmation : null;
    const decisione = pendingConfirmation ? decisioneConferma(text) : null;
    if (decisione) {
      try {
        await appendMessage({ requestId: createChatRequestId(), role: 'user', content: text, deliveryStatus: 'sent' });
      } catch { /* the decision itself must not depend on chat history */ }
      await modelConfirmationRef.current?.(pendingConfirmation, decisione === 'annulla', true);
      return true;
    }
    setChatStructuredState(null);
    setChatActionRunResult(null);
    const retainedRequest = retryMessage
      ? { content: text, requestId: retryMessage.request_id }
      // POL-AI-008: con un file allegato mai riusare la richiesta in sospeso —
      // il messaggio già salvato mostrerebbe il nome del file precedente.
      : !attachment && pendingChatRequestRef.current?.content === text
        ? pendingChatRequestRef.current
        : { content: text, requestId: createChatRequestId() };
    pendingChatRequestRef.current = retainedRequest;
    if (attachment) {
      attachmentsByRequestRef.current.set(retainedRequest.requestId, attachment);
      // POL-AI-009: il file resta "in uso" e accompagna anche i messaggi
      // successivi, finché l'utente non lo toglie (Poliedron se lo ricorda).
      if (!retryMessage) setChatAttachment((current) => (current === attachment ? { ...attachment, inUse: true } : current));
    }
    try {
      const result = await runPersistedRequest(text, {
        retryMessage,
        requestId: retainedRequest.requestId,
        readAssistant: () => pageRef.current === 'chat',
        attachment,
      });
      attachmentsByRequestRef.current.delete(retainedRequest.requestId);
      if (pendingChatRequestRef.current?.requestId === retainedRequest.requestId) {
        pendingChatRequestRef.current = null;
      }
      if (result.documentRequest) {
        prepareDocumentInChat(result.documentRequest);
      } else if (result.directNavigation) {
        const { navId, filtroTipo } = result.directNavigation;
        if (navId === 'archivio') onArchivioFilterHint?.(filtroTipo || 'tutti');
        setPage(navId);
      } else if (!result.answer || result.modelConfirmation) {
        setChatStructuredState(result);
      }
      return true;
    } catch (sendError) {
      // FASE 10: classify the send failure too, instead of blaming the network
      // for what may be a permission or schema problem.
      const described = describeChatError(sendError);
      setChatError(described?.message || 'Non riesco a completare la richiesta. Riprova.');
      return false;
    }
  }, [appendMessage, chatAttachment, conversationErrorState, conversationLoading, onArchivioFilterHint, prepareDocumentInChat, primaryConversation?.id, runPersistedRequest, setPage]);

  // POL-AI-011: the attached file goes into the patient's "Foto" section
  // (private patient-files storage, studio RLS) only after the confirmation.
  const requestSaveAttachment = useCallback(() => {
    setChatError('');
    setChatStructuredState({ attachmentSave: { candidates: [] } });
  }, []);
  const saveChatAttachment = useCallback(async (patient) => {
    if (!patient || chatAttachmentSaving) return;
    const attachment = chatAttachment;
    setChatAttachmentSaving(true);
    let text;
    try {
      await saveAttachmentToPatient(supabaseClient, patient.id, attachment);
      text = `Ho salvato "${attachment.name}" nella scheda di ${[patient.nome, patient.cognome].filter(Boolean).join(' ')} (sezione Foto).`;
    } catch (saveError) {
      setChatAttachmentSaving(false);
      setChatError(saveError?.message || 'Salvataggio non riuscito. Riprova.');
      return;
    }
    setChatAttachmentSaving(false);
    setChatStructuredState({ answer: text });
    if (primaryConversation?.id) {
      try {
        await appendMessage({ requestId: createChatRequestId(), role: 'assistant', content: text, deliveryStatus: 'sent', readAt: new Date().toISOString() });
        setChatStructuredState(null);
      } catch { /* the save happened: the status line above stays visible */ }
    }
  }, [appendMessage, chatAttachment, chatAttachmentSaving, primaryConversation?.id, supabaseClient]);

  const attachChatFile = useCallback(async (file) => {
    if (!file) return;
    setChatError('');
    setChatAttachmentPreparing(true);
    try {
      setChatAttachment(await prepareAttachment(file));
    } catch (attachError) {
      setChatAttachment(null);
      setChatError(attachError?.message || 'Non riesco ad allegare questo file.');
    } finally {
      setChatAttachmentPreparing(false);
    }
  }, []);

  const consumedConfirmations = useRef(new Set());
  const confirmationIdentity = useRef('');
  confirmationIdentity.current = `${studioId}:${userId}`;
  useEffect(() => {
    setState(null); setChatStructuredState(null);
    consumedConfirmations.current.clear();
  }, [studioId, userId]);
  const handleModelConfirmation = useCallback(async (pending, cancelled, isChat) => {
    if (actionExecutionRef.current || consumedConfirmations.current.has(pending.token)) return;
    consumedConfirmations.current.add(pending.token);
    actionExecutionRef.current = true;
    setChatActionRunning(true);
    const show = isChat ? setChatStructuredState : setState;
    const identity = confirmationIdentity.current;
    show(null);
    let text;
    try {
      const response = await runModelTask({ supabaseClient, confirm: { token: pending.token, cancelled } });
      if (identity !== confirmationIdentity.current) return;
      text = response.error ? 'Esito non disponibile. Controlla i dati nell’app prima di riprovare.' : response.text;
      // POL-AI-010: refresh exactly what the confirmed action changed (agenda,
      // patients, recalls, commitments); unknown outcome → refresh them all.
      const changed = response.raw?.changed || (response.error ? ['appointments', 'patients', 'richiami', 'impegni_personali', 'payments', 'plans', 'implants'] : []);
      if (!cancelled && changed.length) {
        Promise.resolve(onDataChanged?.(changed, response.raw?.records)).catch((error) => {
          console.warn('Poliedron: aggiornamento dei dati non riuscito', error);
        });
      }
      if (identity !== confirmationIdentity.current) return;
      // A confirmed new plan comes back with its preventivo, ready to send.
      if (!cancelled && !response.error) prepareDocumentInChat(documentRequestFromModel(response));
      // Outcome is authoritative even if saving chat history subsequently fails.
      show({ answer: text });
      if (primaryConversation?.id) {
        try { await appendMessage({ requestId: createChatRequestId(), role: 'assistant', content: text, deliveryStatus: 'sent', readAt: new Date().toISOString() }); }
        catch { show({ answer: text + '\nEsito non salvato nella cronologia.' }); }
      }
    } finally {
      actionExecutionRef.current = false;
      setChatActionRunning(false);
    }
  }, [supabaseClient, onDataChanged, primaryConversation?.id, appendMessage, prepareDocumentInChat]);
  modelConfirmationRef.current = handleModelConfirmation;

  // POL-AI-010: "Attività di Poliedron" — read-only log of the executed actions.
  const loadPoliedronActivity = useCallback(async () => {
    if (!supabaseClient || !studioId) return [];
    const { data, error } = await supabaseClient.from('poliedron_attivita')
      .select('id, azione, riepilogo, tabella, record_id, ripristino_di, created_at')
      .eq('studio_id', studioId).order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    return data || [];
  }, [supabaseClient, studioId]);
  // POL-AI-011: share of answers closed by the Core without the model (last 30 days).
  const loadPoliedronStats = useCallback(async () => {
    if (!supabaseClient || !studioId) return null;
    const { data, error } = await supabaseClient.rpc('poliedron_statistiche_v1', { p_studio: studioId, p_giorni: 30 });
    if (error) throw error;
    return data;
  }, [supabaseClient, studioId]);
  const restorePoliedronActivity = useCallback(async (row) => {
    const { data: tabella, error } = await supabaseClient.rpc('poliedron_ripristina_v1', { p_attivita: row.id, p_studio: studioId });
    if (error) throw new Error(error.message);
    Promise.resolve(onDataChanged?.(tabelleDopoRipristino(tabella))).catch((e) => console.warn('Poliedron: aggiornamento dei dati non riuscito', e));
  }, [supabaseClient, studioId, onDataChanged]);

  // POL-AI-TEAM-002: the Poliedron team (Clinic Manager and specialists),
  // read-only consultation through the same authenticated gateway.
  const askTeam = useCallback(async ({ team, input, history }) => {
    const result = await runModelTask({ taskType: 'ASK', input, history, team, context, supabaseClient });
    return { text: result.text, error: result.error, pareri: result.raw?.team?.pareri || [] };
  }, [context, supabaseClient]);
  const teamIdentity = useMemo(() => ({ studioId, userId }), [studioId, userId]);

  // POL-AI-TEAM-003 — the team's chats and the proactive alerts each
  // assistant sends (Agenda: appointment outcomes; Clinico: stalled or
  // never-started plans; Finanza: plans awaiting acceptance; Documenti:
  // missing anamnesi). Deterministic, no model calls. An alert is resolved
  // by a done Attività row with the same marker, so the studio app and
  // every device agree; until then the assistant reminds once a day.
  const team = useTeamState(studioId, userId);
  const setTeamState = team.setState;
  const [alertTodos, setAlertTodos] = useState(null);
  const studioDay = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
  const newMessageId = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  useEffect(() => {
    if (!supabaseClient || !studioId) return undefined;
    let active = true;
    const load = async () => {
      const { data, error } = await supabaseClient.from('todos').select('id, paziente_id, testo, fatto, data, categoria');
      if (active && !error) setAlertTodos(data || []);
    };
    load();
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(load, 15 * 60 * 1000);
    return () => { active = false; document.removeEventListener('visibilitychange', onVisible); clearInterval(timer); };
  }, [supabaseClient, studioId]);
  useEffect(() => {
    if (!alertTodos || !patients?.length) return;
    const alerts = buildAlerts({ patients, plans, appointments, todos: alertTodos, today: studioDay() });
    setTeamState((current) => {
      const closed = closeSolvedAlerts(current, alerts.map((a) => a.id));
      return deliverAlerts(closed, alertsToDeliver(alerts, closed.alertsSent), new Date().toISOString(), newMessageId);
    });
  }, [alertTodos, patients, plans, appointments, setTeamState]);

  const handleAlertAction = useCallback(async (alert, action, note = '') => {
    const patient = (patients || []).find((p) => String(p.id) === String(alert.patientId));
    if (action === 'scheda') {
      if (patient) goSchedaPaz?.(patient, alert.kind === ACTIVITY_KIND.ANAMNESI_MANCANTE ? 'clinical' : alert.kind === ACTIVITY_KIND.YESTERDAY_APPOINTMENT_NOT_MARKED ? 'info' : 'piani');
      return;
    }
    const day = studioDay();
    const dateIt = (iso) => (iso ? new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', day: '2-digit', month: '2-digit' }).format(new Date(`${iso}T12:00:00Z`)) : '');
    const appDate = dateIt(alert.appointment?.data);
    const addNote = async (testo) => {
      const { data: row, error } = await supabaseClient.from('patients').select('annotazioni').eq('id', alert.patientId).single();
      if (error) throw error;
      const annotazioni = [...(Array.isArray(row?.annotazioni) ? row.annotazioni : []), { testo, data: new Date().toISOString() }];
      const { error: updateError } = await supabaseClient.from('patients').update({ annotazioni }).eq('id', alert.patientId);
      if (updateError) throw updateError;
    };
    const addRecall = (motivo) => DB.insert('dm_ri', { pazienteId: alert.patientId, categoria: 'generico', motivo, dataScadenza: day, origine: 'bot', stato: 'da_fare' });
    let reply = '';
    const label = action === 'nota' ? `Nota: ${note}` : ACTION_LABEL[action] || action;
    try {
      if (action === 'venuto') {
        await addNote(`Presente all'appuntamento del ${appDate}${note ? ` — ${note}` : ''}.`);
        reply = `Segnato: ${alert.patientName} è venuto/a il ${appDate}. Ricordati di segnare nel piano le prestazioni eseguite (Apri scheda → Piani).`;
      } else if (action === 'assente') {
        await addNote(`Non si è presentato/a all'appuntamento del ${appDate}.`);
        await addRecall(`Non si è presentato/a all'appuntamento del ${appDate}: da rifissare`);
        reply = `Segnato come assente il ${appDate} e creato un richiamo "da rifissare" in Richiami.`;
      } else if (action === 'nota') {
        if (!note.trim()) return;
        await addNote(note.trim());
        reply = 'Nota aggiunta nella scheda del paziente.';
      } else if (action === 'richiamo') {
        await addRecall(`Ricontattare per riprendere il piano di cura`);
        reply = `Richiamo creato per ${alert.patientName}: lo trovi in Richiami.`;
      } else if (action === 'gestito') {
        reply = 'Ok, lo segno come gestito.';
      }
      // Resolve: the same marker an Attività row carries, marked done.
      const open = (alertTodos || []).find((t) => !t.fatto && String(t.paziente_id) === String(alert.patientId) && String(t.testo || '').includes(alertMarker(alert.kind)));
      if (open) {
        await supabaseClient.from('todos').update({ fatto: true }).eq('id', open.id);
        setAlertTodos((list) => (list || []).map((t) => (t.id === open.id ? { ...t, fatto: true } : t)));
      } else {
        const row = { id: Date.now(), testo: `${alert.patientName}: ${alertMarker(alert.kind)} — gestito da Poliedron (${ACTION_LABEL[action] || action})`, fatto: true, data: day, paziente_id: alert.patientId, categoria: alert.kind };
        const { error } = await supabaseClient.from('todos').insert([row]);
        if (!error) setAlertTodos((list) => [...(list || []), row]);
      }
      Promise.resolve(onDataChanged?.(['patients', 'richiami', 'todos'])).catch(() => {});
    } catch (error) {
      reply = `Non sono riuscito a registrarlo: ${error?.message || 'riprova'}.`;
      setTeamState((current) => appendTeamMessage(current, `assistant:${alert.owner || 'agenda'}`, { id: newMessageId(), role: 'assistant', content: reply, at: new Date().toISOString() }));
      return;
    }
    const key = `assistant:${alert.owner || 'agenda'}`;
    setTeamState((current) => {
      let next = answerAlert(current, alert.id, label);
      next = appendTeamMessage(next, key, { id: newMessageId(), role: 'user', content: label, at: new Date().toISOString() });
      return appendTeamMessage(next, key, { id: newMessageId(), role: 'assistant', content: reply, at: new Date().toISOString(), links: action === 'venuto' ? [{ label: 'Apri scheda', patientId: alert.patientId, tab: 'piani' }] : undefined });
    });
  }, [patients, goSchedaPaz, supabaseClient, alertTodos, onDataChanged, setTeamState]);

  const teamUnread = useMemo(() => Object.values(team.state.threads).reduce((sum, thread) => sum + unreadIn(thread), 0), [team.state.threads]);
  // Unread chats also on the app icon, where the system supports it.
  // The bell (and the app icon) count Poliedron's chat plus the team chats.
  const unreadCount = (conversationUnreadCount || 0) + teamUnread;
  useEffect(() => {
    const total = unreadCount;
    try {
      if (total > 0) navigator.setAppBadge?.(total)?.catch?.(() => {});
      else navigator.clearAppBadge?.()?.catch?.(() => {});
    } catch { /* not supported */ }
  }, [unreadCount]);

  /** POL-AI-005B §CONFIRM: called only from an explicit user click on the
   *  Level-2 preview's Confirm button — never automatically. Re-loads
   *  `patients` fresh is the caller's job in principle, but since this
   *  component already holds live, subscription-synced `patients`/`plans`/
   *  `payments` (see App.jsx's postgres_changes channel), the current
   *  props ARE the freshest available snapshot at click time — passed
   *  straight through, satisfying runActionPlan's "must not be a stale
   *  preview snapshot" contract without a redundant extra fetch. */
  const executeActionPlan = useCallback(async (plan, setRunning, setResult) => {
    if (actionExecutionRef.current) return;
    actionExecutionRef.current = true;
    setRunning(true);
    try {
      const result = await runActionPlan(plan, { db: DB, patients, homePermissions: quickActionCtx?.permissions || {}, studioId });
      setResult(result);
    } finally {
      actionExecutionRef.current = false;
      setRunning(false);
    }
  }, [patients, quickActionCtx, studioId]);

  const handleConfirmPanelActionPlan = useCallback(
    (plan) => executeActionPlan(plan, setPanelActionRunning, setPanelActionRunResult),
    [executeActionPlan]
  );

  const handleConfirmChatActionPlan = useCallback(
    (plan) => executeActionPlan(plan, setChatActionRunning, setChatActionRunResult),
    [executeActionPlan]
  );

  useEffect(() => {
    if (!open) return;
    previewTimerRef.current = setTimeout(() => runQuery(query), query ? 150 : 0); // §7 live search, light debounce only while typing
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, [query, open, runQuery]);

  const handleQueryChange = useCallback((value) => {
    if (actionExecutionRef.current) return;
    requestSeq.current += 1;
    setQuery(value);
    setLoading(false);
    setState(null);
    setPanelActionRunResult(null);
    setHighlightedIndex(0);
  }, []);

  useEffect(() => {
    const command = externalCommandRequest?.command?.trim();
    if (!externalCommandRequest?.id || !command || !externalCommandRequest.patient?.id) return;
    setExternalContext({
      patient: externalCommandRequest.patient,
      appointment: externalCommandRequest.appointment || null,
    });
    setQuery(command);
    setState(null);
    setPanelActionRunResult(null);
    setHighlightedIndex(0);
    setOpen(true);
    onExternalCommandHandled?.(externalCommandRequest.id);
  }, [externalCommandRequest?.id, onExternalCommandHandled]);

  // HOME-AGENDA-CENTRIC: la barra di ricerca nell'header della Home apre
  // questo stesso pannello (come Cmd/Ctrl+K), con la ricerca vuota e il
  // campo già attivo. Nessun contesto paziente: è una ricerca libera.
  useEffect(() => {
    if (!searchRequest?.id) return;
    setExternalContext(null);
    setQuery('');
    setState(null);
    setPanelActionRunResult(null);
    setHighlightedIndex(0);
    setOpen(true);
    onSearchRequestHandled?.(searchRequest.id);
  }, [searchRequest?.id, onSearchRequestHandled]);

  const navCtx = useMemo(() => ({
    setPage, goSchedaPaz,
    onNavigate: setPage, onNavigateNew: (p) => openNew?.(p),
    onGoAgenda: () => setPage('agenda'), onGoRichiami: () => setPage('richiami'),
    openBooking: (payload) => openBooking?.(payload), openTodoModal: () => {},
    openPrescription,
    openNewPlan: (patientId) => openNewPlan?.(patientId),
    openNewPayment: (payload) => openNewPayment?.(payload),
  }), [setPage, goSchedaPaz, openPrescription, openNew, openBooking, openNewPlan, openNewPayment]);

  const handleSelectResult = useCallback((item) => {
    if (item.kind === 'patient' || item.kind === 'intelligence-patient') { goSchedaPaz?.(item.data?.patient || item.data); close(); return; }
    if (item.kind === 'section') {
      const destination = item.data?.page || item.id;
      if (destination === 'archivio') onArchivioFilterHint?.(item.data?.filtroTipo || 'tutti');
      setPage(destination);
      close();
      return;
    }
    if (item.kind === 'action') {
      // POLIEDRON-RICETTA (PO 2026-11-11): il tasto Ricetta apre subito il modulo completo
      // (paziente da cercare in testa), non più «crea ricetta» con pazienti a caso.
      item.data.navigate(navCtx, item.data.entity);
      close();
    }
  }, [goSchedaPaz, setPage, onArchivioFilterHint, navCtx, close]);

  const handleConfirmAction = useCallback((action, selectedPatient) => {
    const patient = selectedPatient === null ? null : (selectedPatient || state?.entities?.patientCandidates?.[0]);
    action.navigate(navCtx, patient, {
      drug: state?.entities?.drugText || '',
      date: state?.entities?.appointmentDate || null,
      time: state?.entities?.appointmentTime || null,
      amount: state?.entities?.amount ?? null,
    });
    close();
  }, [navCtx, state, close]);

  const handleConfirmChatAction = useCallback((action, selectedPatient) => {
    const patient = selectedPatient === null ? null : (selectedPatient || chatStructuredState?.entities?.patientCandidates?.[0]);
    action.navigate(navCtx, patient, {
      drug: chatStructuredState?.entities?.drugText || '',
      date: chatStructuredState?.entities?.appointmentDate || null,
      time: chatStructuredState?.entities?.appointmentTime || null,
      amount: chatStructuredState?.entities?.amount ?? null,
    });
    setChatStructuredState(null);
  }, [navCtx, chatStructuredState]);

  const handleChatSelectResult = useCallback((item) => {
    if (item.kind === 'patient' || item.kind === 'intelligence-patient') {
      goSchedaPaz?.(item.data?.patient || item.data);
      setChatStructuredState(null);
      return;
    }
    if (item.kind === 'section') {
      const destination = item.data?.page || item.id;
      if (destination === 'archivio') onArchivioFilterHint?.(item.data?.filtroTipo || 'tutti');
      setPage(destination);
      setChatStructuredState(null);
      return;
    }
    if (item.kind === 'action') {
      item.data.navigate(navCtx, item.data.entity);
      setChatStructuredState(null);
    }
  }, [goSchedaPaz, navCtx, onArchivioFilterHint, setPage]);

  const handleModifyAction = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  const onToggle = useCallback(() => setOpen((v) => !v), []);

  /* POL-CHAT-001 §FASE 11 — persistence is BEST-EFFORT for the quick panel.
     The panel's ability to answer must not be coupled to the existence of
     `poliedron_conversations` / `poliedron_messages`: when the conversation is
     absent or failed to initialize, the same request runs through the same
     `processRequest` (same agent, same context engine, same permissions) and
     is simply not written to the persistent thread. */
  const chatPersistenceAvailable = Boolean(primaryConversation?.id) && !conversationError;
  const submitQuery = useCallback(() => {
    if (!query.trim()) return;
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    runQuery(query, { allowModel: true, persist: chatPersistenceAvailable });
  }, [chatPersistenceAvailable, query, runQuery]);

  /* POL-CHAT-001 §FASE 10 — the single precedence rule for the Chat surface
     (initialization error > generic send error > loading > empty > ready),
     computed in one place instead of being re-derived by each JSX branch. */
  const chatSurface = useMemo(() => resolveChatSurfaceState({
    loading: conversationLoading,
    conversationError,
    chatError,
    messageCount: conversationMessages.length,
  }), [chatError, conversationError, conversationLoading, conversationMessages.length]);

  /* NAV-TELEFONO (PO 2026-12-08): «barra» o «solo gemma», scelto in Impostazioni › Aspetto. In «gemma» il
     pannello mostra tutte le sezioni (nessuna barra le offre); in «barra» resta com'era (POLIEDRON-RIORDINO). */
  const navTelefono = useNavTelefono();
  const modoTelefono = isMobile ? navTelefono : null;
  useEffect(() => {
    if (!modoTelefono) return undefined;
    const classe = `pol-nav-${modoTelefono}`;
    document.body.classList.add(classe);
    return () => document.body.classList.remove(classe);
  }, [modoTelefono]);
  const archivioAttivo = Boolean(features?.archivio_documenti);
  const sezioniGemma = useMemo(() => {
    if (modoTelefono !== 'gemma') return null;
    const principali = mobileDockItems({ archivio: archivioAttivo, personale }).filter((item) => item.id !== '__poliedron__')
      .map((item) => ({ id: item.id, label: item.label, icon: item.icon }));
    const gia = new Set(principali.map((item) => item.id));
    const altre = navigationIndex.filter((item) => !gia.has(item.id)).map((item) => ({ id: item.id, label: item.label, icon: item.icon }));
    return { principali, altre };
  }, [modoTelefono, archivioAttivo, personale, navigationIndex]);
  const apriSezione = useCallback((id) => {
    if (id === 'archivio') onArchivioFilterHint?.('tutti');
    setPage(id);
    close();
  }, [onArchivioFilterHint, setPage, close]);

  return (
    <>
      {/* POL-AI-002A §17 — same identity, different interaction: mobile
          gets the large freely-positionable Orb, desktop gets the
          discreet edge-anchored dock. Both call the exact same onToggle,
          opening the exact same panel/state below. */}
      {!(page === 'chat' && (phoneApp || isMobile)) && (isMobile
        ? <PoliedronMobileDock page={page} setPage={setPage} open={open} onToggle={onToggle} panelId={panelId} positionLocked={positionLocked} archivio={archivioAttivo} personale={personale} modo={modoTelefono || 'barra'} />
        : <PoliedronEdgeDock open={open} onToggle={onToggle} panelId={panelId} positionLocked={positionLocked} />)}
      {/* POL-CHAT-001 merge — FASE 3: PR #51's bell was a placeholder that
          reopened the quick panel and carried a badge with no producer; PR
          #53's bell was a real Chat entry point but re-declared its own
          markup and position. Merged: the approved PoliedronBell component
          and its approved mobile/desktop positioning are kept (mobile
          clears the floating dock's top edge, desktop sits top-right away
          from the Edge Dock), and it now carries the REAL unread count and
          opens the REAL persistent Chat. Still one Poliedron: the Chat page
          is this same instance portalled into `chatHost`, not a second
          agent. Hidden while already on Chat, where the header owns the
          surface and everything is read by definition. */}
      {/* ACQUISISCI-UNICO (PO 2026-11-10: "Togli l'icona della campanella perché copre il più di
          acquisizione"): sul telefono la campanella non c'è più; la Chat resta raggiungibile dal centro
          del dock. Su computer resta in alto a destra. */}
      {page !== 'chat' && !isMobile && (
        <PoliedronBell
          variant={isMobile ? 'mobile' : 'desktop'}
          unreadCount={unreadCount}
          onOpenChat={() => setPage('chat')}
        />
      )}
      {/* POL-CHAT-001 §FASE 4/11 — the quick panel receives NO chat-history
          props: no message list, no persistent thread, no availability banner.
          `submitDisabled` is tied only to a persisted request of this same
          panel being in flight, NEVER to the Chat backend being missing. */}
      {open && (
        <PoliedronPanel
          sezioni={sezioniGemma}
          onApriSezione={apriSezione}
          onModelConfirmation={(p, cancel) => handleModelConfirmation(p, cancel, false)}
          panelId={panelId}
          isMobile={isMobile}
          query={query}
          onQueryChange={handleQueryChange}
          state={state}
          loading={loading}
          highlightedIndex={highlightedIndex}
          onHighlightChange={setHighlightedIndex}
          onSelectResult={handleSelectResult}
          onConfirmAction={handleConfirmAction}
          onModifyAction={handleModifyAction}
          onConfirmActionPlan={handleConfirmPanelActionPlan}
          actionRunning={panelActionRunning}
          actionRunResult={panelActionRunResult}
          onSubmit={submitQuery}
          submitDisabled={chatSending}
          interactionDisabled={panelActionRunning || chatActionRunning}
          onClose={close}
          inputRef={inputRef}
        />
      )}
      {chatHost && ReactDOM.createPortal(
        <PoliedronChatPage
          phoneApp={phoneApp}
          messages={conversationMessages}
          loading={conversationLoading}
          loadingOlder={conversationLoadingOlder}
          hasOlder={conversationHasOlder}
          sending={chatSending || panelActionRunning || chatActionRunning}
          error={chatSurface.message}
          errorKind={chatSurface.kind}
          surfaceStatus={chatSurface.status}
          onModelConfirmation={(p, cancel) => handleModelConfirmation(p, cancel, true)}
          structuredState={chatStructuredState}
          preparedDocument={chatPreparedDocument}
          preparedDocumentBusy={preparedDocumentBusy}
          onSendPreparedDocument={sendPreparedDocument}
          onSavePreparedDocument={savePreparedDocument}
          onEditPreparedDocument={editPreparedDocument}
          onDiscardPreparedDocument={() => setChatPreparedDocument(null)}
          onOpenPreparedPatient={() => { if (chatPreparedDocument?.patient) goSchedaPaz?.(chatPreparedDocument.patient, 'piani'); }}
          onExportPreparedDocument={exportPreparedDocument}
          onSend={(text) => runChatMessage(text)}
          onRetry={(message) => runChatMessage(message.content, message)}
          attachment={chatAttachment}
          attachmentPreparing={chatAttachmentPreparing}
          onAttachFile={attachChatFile}
          onRemoveAttachment={() => setChatAttachment(null)}
          onRequestSaveAttachment={requestSaveAttachment}
          onSaveAttachment={saveChatAttachment}
          onCancelSaveAttachment={() => setChatStructuredState(null)}
          attachmentSaving={chatAttachmentSaving}
          memoryClient={supabaseClient}
          onRetryInitialization={conversationError ? retryInitialization : null}
          onLoadOlder={loadOlderMessages}
          onVisible={markVisibleMessagesRead}
          onSelectResult={handleChatSelectResult}
          onConfirmAction={handleConfirmChatAction}
          onModifyAction={() => setChatStructuredState(null)}
          onConfirmActionPlan={handleConfirmChatActionPlan}
          actionRunning={chatActionRunning}
          actionRunResult={chatActionRunResult}
          navItems={navigationIndex.filter((item) => item.id !== 'chat')}
          onNavigate={setPage}
          loadActivity={loadPoliedronActivity}
          loadActivityStats={loadPoliedronStats}
          restoreActivity={restorePoliedronActivity}
          askTeam={askTeam}
          teamIdentity={teamIdentity}
          patients={patients}
          onOpenPatient={goSchedaPaz ? (patient) => goSchedaPaz(patient, 'info') : undefined}
          onCreatePatient={onCreatePatient}
          team={team}
          poliedronUnread={conversationUnreadCount || 0}
          onAlertAction={handleAlertAction}
          onOpenPatientTab={goSchedaPaz ? (patient, tab) => goSchedaPaz(patient, tab) : undefined}
        />,
        chatHost
      )}
    </>
  );
}
