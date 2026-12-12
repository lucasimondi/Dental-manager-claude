import Preventivi from './Preventivi.jsx';
import React, { Suspense, lazy, useRef, useState } from 'react';
import { Btn, Crd, Bdg, Ic, Modal, Fld, Inp, Sel } from './ui';
import { METODI_PAGAMENTO, STATI_PAGAMENTO, bozzaDaPagamento, validaModificaPagamento, applicaModificaPagamento, rimuoviPagamento } from '../lib/domain/paymentEdit.js';
import { C, fmt, fmtD, today } from '../lib/utils';
import { documentoAperto, segnaDocumentoAperto } from '../lib/posizioneNavigazione.js';
import { aggregateSaldi, totalePagatoPaziente } from '../lib/domain/incassiMath.js';
import { waAbilitato, waUrl } from './ui/WaAction.jsx';
import PianoDrillDown from './PianoDrillDown.jsx';
import PdfView from './PdfView.jsx';
import PatientEntryActions from './PatientEntryActions.jsx';
import PatientDentalOverview from './PatientDentalOverview.jsx';
import IncassoModal from './IncassoModal.jsx';
import PazienteFormModal from './PazienteFormModal.jsx';

// POL-UI-021: Product Owner — la scheda paziente su mobile deve scorrere
// come una landing page, con alcune sezioni "sempre a comparsa" (chiuse
// di default, un tocco le apre) invece di essere sempre a vista. Un solo
// piccolo componente riusato per Anagrafica/Piani/Pagamenti/Foto invece
// di quattro blocchi Sì/No duplicati — stessa freccia rotante già usata
// altrove in questo file (PianoDrillDown.jsx) per lo stesso concetto.
function SezioneComparsa({ titolo, badge, aperta, onToggle, children }) {
  return (
    <Crd className="patient-record-section" style={{ marginBottom: 10 }}>
      <button type="button" aria-expanded={aperta} onClick={onToggle} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{titolo}{badge != null ? ` (${badge})` : ''}</span>
        <span aria-hidden="true" style={{ color: C.txm, fontSize: 11, display: 'inline-block', transform: aperta ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}>▶</span>
      </button>
      {aperta && <div style={{ marginTop: 10 }}>{children}</div>}
    </Crd>
  );
}

// PREVENTIVO-DA-PRESTAZIONI (PO 2026-11-12: "dammi le sezioni raggiungibili facilmente", "prendi spunto"
// dalla Home di Scan): sul telefono le sezioni sono una griglia di finestre in cima alla scheda,
// ognuna col suo colore, al posto del menu a tendina in fondo. Sul computer resta la barra laterale.
const TAB_COLORS = { info: '#6d55d8', clinical: '#d9483b', piani: '#0f8b8d', preventivi: '#7c3aed', impl: '#475569', rx: '#0e7490', fisio: '#c2680c', paga: '#15803d', foto: '#c0398a', app: '#c2680c', doc: '#4f46e5', privacy: '#64748b' };

const DocMedico = lazy(() => import('./DocMedico.jsx'));
const DocFiscale = lazy(() => import('./DocFiscale.jsx'));
const PatientPhotos = lazy(() => import('./PatientPhotos.jsx'));
const PatientImplants = lazy(() => import('./PatientImplants.jsx'));
const PatientRadiographs = lazy(() => import('./PatientRadiographs.jsx'));
const PhysioCartella = lazy(() => import('./PhysioCartella.jsx'));
const PatientClinicalHistory = lazy(() => import('./PatientClinicalHistory.jsx'));
const PatientPrivacy = lazy(() => import('./PatientPrivacy.jsx'));
const PatientQuickActions = lazy(() => import('./PatientQuickActions.jsx'));
const PatientWorkspaceDocuments = lazy(() => import('./PatientWorkspaceDocuments.jsx'));
const PatientWorkspaceConsentFlow = lazy(() => import('./PatientWorkspaceDocuments.jsx').then((module) => ({ default: module.PatientWorkspaceConsentFlow })));

export default function SchedaPaz({ paz, plans, payments, appointments, si, onClose, onNuovoPiano, setPlans, initTab, documentClient, initialDocumentRequest, onDocumentRequestHandled = () => {}, initialAction, onAddTreatment, onCreateQuote, implants = [], setImplants, setPatients, setPayments, richiami = [], setRichiami, onNuovoAppuntamento, onPatientChange, studioMembership, currentUserId, isStudioAdmin, saldiPiani = {}, pricelist = [], features }) {
  const [tab, setTab] = useState(initTab || 'info');
  const contentRef = useRef(null);
  // Dalla griglia: apre la sezione e la porta in vista (la scheda sul telefono scorre come una pagina).
  const apriSezione = (id) => { setTab(id); requestAnimationFrame(() => contentRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })); };
  // Il documento aperto (ricetta, documento medico, fattura, consenso) si riapre da solo se l'app
  // viene ricaricata da zero tornando da un'altra app (iPhone); il testo lo tiene la sua bozza.
  const [documentFlow, setDocumentFlowStato] = useState(() => {
    if (initialDocumentRequest?.type === 'ricetta') return 'ricetta';
    if (initialDocumentRequest?.type === 'medico') return 'medico';
    const aperto = documentoAperto('scheda', paz?.id)?.flusso;
    return ['ricetta', 'medico', 'fiscale', 'consenso'].includes(aperto) ? aperto : null;
  });
  // Salvato nel punto in cui si apre o si chiude (questo file non usa effetti post-mount).
  const setDocumentFlow = (flusso) => { setDocumentFlowStato(flusso); if (paz?.id != null) segnaDocumentoAperto('scheda', paz.id, flusso); };
  // FATTURA-RIMBORSO-DA-PRESTAZIONI (PO 2026-12-03): da «Denti e cure» le prestazioni spuntate aprono
  // Fattura / rimborso già compilato; chiudendo si torna a Denti e cure.
  const [fiscaleIniziale, setFiscaleIniziale] = useState(null);
  const apriFiscaleDaPrestazioni = (iniziale) => { setFiscaleIniziale(iniziale); setDocumentFlow('fiscale'); };
  // POL-UI-020: Product Owner — la croce in header segnala lo stato
  // dell'anamnesi: bianca se mai compilata, verde se compilata senza
  // condizioni a rischio riferite, rossa lampeggiante se ci sono
  // allarmi (allergie/controindicazioni). "Compare popup rosso con
  // allarmi" — mostrato automaticamente all'apertura della scheda se in
  // allarme, non solo al click sulla croce.
  const anamnesiState = !paz.anamnesiCompilataIl ? 'mancante' : (paz.anamnesiAllarme ? 'allarme' : 'ok');
  // Questo file è vincolato da una guardia di regressione (dall'incidente
  // POL-UI-PATIENT-FREEZE-PROD, vedi tests/patientRecordRecovery.test.mjs)
  // che vieta certi side-effect di mount qui dentro. App.jsx monta questo
  // componente con `key={paziente.id}`, quindi cambiare paziente smonta e
  // rimonta da zero — un inizializzatore lazy di useState, valutato una
  // sola volta al mount, basta per "apri il popup se in allarme quando la
  // scheda si apre", senza bisogno di un effetto post-mount.
  const [anamnesiPopup, setAnamnesiPopup] = useState(() => anamnesiState === 'allarme');
  const [incassoOpen, setIncassoOpen] = useState(initialAction === 'payment');
  // POL-UI-042: "Modifica" used to call an external onEdit(paz) that
  // App.jsx wired to nothing but closing this very overlay
  // (onEdit={() => setSchedaDashPaz(null)}) — clicking it just dropped
  // the operator back wherever they came from (Agenda, if that's where
  // they'd opened the patient from), reading as "mi porta in agenda".
  // Self-contained instead, same reusable form Pazienti.jsx's own
  // Nuovo/Modifica paziente already uses — setPatients/onPatientChange
  // are already real props here, no new plumbing through App.jsx needed.
  const [editOpen, setEditOpen] = useState(false);
  // PO: "metti un tastino preventivo": apre il preventivo del piano (scelto
  // se sono più di uno); senza piani apre la creazione del piano.
  const [preventivo, setPreventivo] = useState(null); // null | 'scegli' | piano
  const [documentsReloadToken, setDocumentsReloadToken] = useState(0);
  // POL-UI-021: Anagrafica/Piani/Pagamenti/Foto nel tab Info partono
  // chiuse ("cliccabile non sempre a vista" / "sempre a comparsa") — un
  // solo oggetto invece di 4 useState separati.
  const [infoOpen, setInfoOpen] = useState({ anagrafica: false, piani: false, pagamenti: false, foto: false });
  const toggleInfoOpen = (key) => setInfoOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  // PO 2026-12-08: scelta del piano per i pagamenti non ancora collegati.
  const [collegaScelta, setCollegaScelta] = useState({});
  // PO 2026-12-12: modifica / elimina di un pagamento registrato.
  const [modPag, setModPag] = useState(null); // { id, bozza, errore }

  // Recovery boundary: legacy rows can contain null/non-array JSON fields.
  // Normalize before render so a single malformed historical row cannot take
  // down the whole patient record.
  const patPlans = (Array.isArray(plans) ? plans : [])
    .filter((pl) => pl?.pazienteId === paz.id)
    .map((pl) => ({ ...pl, voci: Array.isArray(pl.voci) ? pl.voci : [] }));
  const patPay = [...(Array.isArray(payments) ? payments : []).filter((p) => p?.pazienteId === paz.id)].reverse();
  const patApp = [...(Array.isArray(appointments) ? appointments : []).filter((a) => a?.pazienteId === paz.id)]
    .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));

  // POL-FIN-002: "Da incassare" is the canonical saldo_piano (totale_piano -
  // totale_pagato) computed server-side by get_saldo_piano — never
  // recomputed here. The parent (App.jsx) fetches it and hands it down as
  // the saldiPiani prop; this component takes no data-fetching hook and no
  // direct backend-client import of its own — see
  // tests/patientRecordRecovery.test.mjs, a regression guard from the
  // POL-UI-PATIENT-FREEZE-PROD incident.
  const patPlanIds = patPlans.map((pl) => pl.id);
  const saldiCaricati = patPlanIds.length === 0 || patPlanIds.every((id) => saldiPiani[id]);
  const aggSaldi = aggregateSaldi(patPlanIds.map((id) => saldiPiani[id]).filter(Boolean));
  const totDaPagare = aggSaldi.saldo_piano;
  // POL-FIN-008: "Pagato" (header stat + Situazione finanziaria) means
  // "money this patient has actually given us", regardless of whether
  // each payment has been linked to a plan yet — see totalePagatoPaziente.
  // aggSaldi.totale_pagato stays reserved for the "Da pagare"/% saldato
  // math below, which is intentionally plan-scoped (get_saldo_piano).
  const totalePagatoReale = totalePagatoPaziente(patPay);
  const pctPagato = aggSaldi.totale_piano > 0 ? Math.min(100, Math.round((totalePagatoReale / aggSaldi.totale_piano) * 100)) : 0;
  // PO 2026-12-08 «non aggiorna il da pagare»: a payment not linked to any
  // plan (piano_id NULL) is in «Pagato» but NOT subtracted from «Da pagare»
  // (get_saldo_piano is plan-scoped). With a single plan App.jsx links it
  // automatically; otherwise it is listed here to be linked with one tap.
  const pianiCollegabili = patPlans.filter((pl) => pl.stato !== 'rifiutato');
  const pagamentiNonCollegati = patPay.filter((p) => (p.pianoId == null || p.pianoId === '') && String(p.stato || '').toLowerCase() === 'pagato');
  const collegaPagamento = (paymentId, pianoId) => {
    if (!setPayments || !pianoId) return;
    setPayments((rows) => rows.map((row) => (String(row.id) === String(paymentId) ? { ...row, pianoId: Number(pianoId) } : row)));
  };
  const apriModificaPagamento = (p) => setModPag({ id: p.id, bozza: bozzaDaPagamento(p), errore: '' });
  const salvaModificaPagamento = () => {
    if (!modPag || !setPayments) return;
    const esito = validaModificaPagamento(modPag.bozza);
    if (!esito.ok) { setModPag((m) => ({ ...m, errore: esito.errore })); return; }
    setPayments((rows) => applicaModificaPagamento(rows, modPag.id, esito.patch));
    setModPag(null);
  };
  const eliminaPagamento = (p) => {
    if (!setPayments) return;
    if (!window.confirm(`Eliminare il pagamento di ${fmt(p.importo)} del ${fmtD(p.data)}? Non si può annullare.`)) return;
    setPayments((rows) => rimuoviPagamento(rows, p.id));
    if (modPag && String(modPag.id) === String(p.id)) setModPag(null);
  };
  const MP = (f) => setModPag((m) => ({ ...m, bozza: { ...m.bozza, ...f }, errore: '' }));

  const isDentistico = !si?.vertical || si.vertical === 'dentistico';
  const isFisio = si?.vertical === 'fisioterapista' || si?.vertical === 'massofisioterapista';
  const capabilities = new Set(studioMembership?.stato === 'attivo' ? (studioMembership?.capabilities || []) : []);
  const physioFullAccess = capabilities.has('clinical.physiotherapist');
  const physioOperationalAccess = capabilities.has('clinical.personal_trainer') || capabilities.has('clinical.massage_therapist');
  const canAccessPhysio = isFisio && (physioFullAccess || physioOperationalAccess);
  const canManagePhysioTeam = physioFullAccess || isStudioAdmin === true;
  // POL-FIN-007f: Product Owner, twice now, on the section tabs — first
  // "troppo ingombrante", then (after an icon-only compaction round) still
  // "ancora non mi piace... un modo più funzionale e pro". A tab strip
  // (wrapped grid or icon-only) was never going to read as "pro" no matter
  // how compact — the pattern this app already uses for the same problem
  // (many sections, limited width) is ControlloGestione.jsx's persistent
  // icon+label sidebar on desktop / dropdown selector on mobile
  // (`.management-nav`/`.management-nav-mobile`). Mirrored here verbatim as
  // `.patient-record-nav`/`.patient-record-nav-mobile` for visual
  // consistency with the rest of the app, not a bespoke one-off look.
  // Real icons (the same Ic set every other module already uses) replace
  // the emoji now that full labels are always shown, sidebar or dropdown.
  const TABS = [{ id: 'info', icon: 'user', label: 'Info' }, { id: 'clinical', icon: 'pulse', label: 'Anamnesi' }, { id: 'piani', icon: 'tooth', label: 'Piani' }, { id: 'preventivi', icon: 'file', label: 'Preventivi' }, ...(isDentistico ? [{ id: 'impl', icon: 'tag', label: 'Impianti' }, { id: 'rx', icon: 'eye', label: 'Panoramiche' }] : []), ...(canAccessPhysio ? [{ id: 'fisio', icon: 'zap', label: 'Fisioterapia' }] : []), { id: 'paga', icon: 'pay', label: 'Pagamenti' }, { id: 'foto', icon: 'folder', label: 'Foto' }, { id: 'app', icon: 'cal', label: 'Agenda' }, { id: 'doc', icon: 'file', label: 'Documenti' }, ...(isStudioAdmin ? [{ id: 'privacy', icon: 'lock', label: 'Privacy' }] : [])];

  // POL-UI-021: Product Owner — "le sezioni in pagina info devono essere
  // le stesse delle pagine corrispondenti". Piani/Pagamenti estratti in
  // funzioni così il tab dedicato e la sezione "a comparsa" nel tab Info
  // renderizzano esattamente lo stesso markup — mai due implementazioni.
  const apriPreventivo = () => {
    if (!patPlans.length) { onNuovoPiano(paz.id); return; }
    setPreventivo(patPlans.length === 1 ? patPlans[0] : 'scegli');
  };

  const renderPianiSection = () => (
    <div>
      <div style={{ marginBottom: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn ch="+ Nuovo piano" v="pri" sz="sm" onClick={() => onNuovoPiano(paz.id)} />
        <Btn ch="Preventivo" ic="file" v="sec" sz="sm" onClick={apriPreventivo} />
      </div>
      <PianoDrillDown
        initialAddTreatment={initialAction === 'treatment'}
        plans={patPlans}
        patients={[paz]}
        setPlans={setPlans}
        payments={payments}
        setPayments={setPayments}
        pricelist={pricelist}
        si={si}
        features={features}
      />
    </div>
  );

  const renderPagamentiSection = () => (
    <div>
      <div style={{ marginBottom: 10 }}>
        <Btn ch="+ Registra pagamento" v="pri" sz="sm" onClick={() => setIncassoOpen(true)} />
      </div>
      <Crd style={{ marginBottom: 12, background: C.priD, border: 'none' }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Situazione finanziaria</div>
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)' }}>Da incassare</div>
          <div style={{ fontSize: 26, fontWeight: 900, color: saldiCaricati ? (aggSaldi.saldo_piano > 0 ? '#FCA5A5' : '#86efac') : 'rgba(255,255,255,0.4)' }}>
            {saldiCaricati ? fmt(aggSaldi.saldo_piano) : '…'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          <div style={{ flex: 1, background: 'rgba(255,255,255,0.08)', borderRadius: 8, padding: '8px 10px' }}>
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)' }}>Eseguito non pagato</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#FCD34D' }}>{saldiCaricati ? fmt(aggSaldi.eseguito_non_pagato) : '…'}</div>
          </div>
          <div style={{ flex: 1, background: 'rgba(255,255,255,0.08)', borderRadius: 8, padding: '8px 10px' }}>
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)' }}>Acconto</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#86efac' }}>{saldiCaricati ? fmt(aggSaldi.acconto) : '…'}</div>
          </div>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.15)', borderRadius: 6, height: 8, overflow: 'hidden', marginBottom: 4 }}>
          <div style={{ height: '100%', width: `${pctPagato}%`, background: pctPagato >= 100 ? '#86efac' : '#60a5fa', borderRadius: 6, transition: 'width 0.3s' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'rgba(255,255,255,0.5)' }}>
          <span>Eseguito {saldiCaricati ? fmt(aggSaldi.totale_eseguito) : '…'} · Pagato {saldiCaricati ? fmt(totalePagatoReale) : '…'}</span>
          <span>{pctPagato}% saldato</span>
        </div>
      </Crd>
      {pagamentiNonCollegati.length > 0 && pianiCollegabili.length > 0 && (
        <Crd className="pagamenti-da-collegare" style={{ marginBottom: 12, background: '#FEF3E2', border: `1px solid ${C.war}55` }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#92400E' }}>Pagamenti da collegare a un piano · {fmt(pagamentiNonCollegati.reduce((sum, p) => sum + Number(p.importo || 0), 0))}</div>
          <div style={{ fontSize: 12, color: '#92400E', margin: '4px 0 8px' }}>Sono già nel «Pagato» ma non vengono tolti dal «Da pagare» finché non scegli il piano.</div>
          {pagamentiNonCollegati.map((p) => {
            const scelta = collegaScelta[p.id] ?? (pianiCollegabili.length === 1 ? String(pianiCollegabili[0].id) : '');
            return (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '6px 0', borderTop: `1px solid ${C.war}30` }}>
                <span style={{ fontSize: 13, fontWeight: 800, minWidth: 80 }}>{fmt(p.importo)}</span>
                <span style={{ fontSize: 12, color: C.txm, minWidth: 80 }}>{fmtD(p.data)}</span>
                <select aria-label={`Piano per il pagamento di ${fmt(p.importo)} del ${fmtD(p.data)}`} value={scelta} onChange={(e) => setCollegaScelta((prev) => ({ ...prev, [p.id]: e.target.value }))} style={{ flex: 1, minWidth: 140, minHeight: 36, fontSize: 13 }}>
                  <option value="">Scegli il piano…</option>
                  {pianiCollegabili.map((pl) => <option key={pl.id} value={String(pl.id)}>{pl.titolo || 'Piano'}{pl.data ? ` · ${fmtD(pl.data)}` : ''}{pl.stato ? ` · ${pl.stato}` : ''}</option>)}
                </select>
                <Btn ch="Collega" v="pri" sz="sm" dis={!scelta || !setPayments} onClick={() => collegaPagamento(p.id, scelta)} />
              </div>
            );
          })}
        </Crd>
      )}
      {patPlans.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: C.txm, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 7 }}>Dettaglio per piano</div>
          {patPlans.map((pl) => {
            const s = saldiPiani[pl.id];
            return (
              <Crd key={pl.id} style={{ marginBottom: 8, borderLeft: `3px solid ${C.pri}` }}>
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>{pl.titolo}</div>
                {!s ? (
                  <div style={{ fontSize: 11, color: C.txl }}>Caricamento saldo…</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {[['Totale piano', Number(s.totale_piano), C.pri], ['Da incassare', Number(s.saldo_piano), Number(s.saldo_piano) > 0 ? C.dan : C.suc]].map(([l, v, co]) => (
                      <div key={l} style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 11, color: C.txm }}>{l}</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: co }}>{fmt(v)}</span>
                      </div>
                    ))}
                    {Number(s.eseguito_non_pagato) > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 11, color: C.txm }}>Eseguito non pagato</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: C.war }}>{fmt(Number(s.eseguito_non_pagato))}</span>
                      </div>
                    )}
                    {Number(s.acconto) > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 11, color: C.suc }}>Acconto</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: C.suc }}>{fmt(Number(s.acconto))}</span>
                      </div>
                    )}
                  </div>
                )}
              </Crd>
            );
          })}
        </div>
      )}
      <div style={{ fontSize: 11, fontWeight: 800, color: C.txm, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 7 }}>Pagamenti registrati</div>
      {patPay.length === 0 && <div style={{ textAlign: 'center', color: C.txl, padding: '20px 0' }}>Nessun pagamento registrato</div>}
      {patPay.map((p) => (
        <Crd key={p.id} style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ background: C.sucL, borderRadius: 9, padding: 8, flexShrink: 0 }}><Ic n="eur" s={16} c={C.suc} /></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: C.suc }}>{fmt(p.importo)}</div>
              <div style={{ fontSize: 11, color: C.txm, marginTop: 2 }}>{fmtD(p.data)}{p.nota ? ' · ' + p.nota : ''}</div>
              <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}><Bdg ch={p.metodo} co={C.pri} /><Bdg ch={p.stato} co={p.stato === 'pagato' ? C.suc : C.war} />{(p.pianoId == null || p.pianoId === '') && <Bdg ch="Non collegato a un piano" co={C.war} />}</div>
            </div>
            {setPayments && (
              <div className="pagamento-azioni" style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button type="button" aria-label={`Modifica il pagamento di ${fmt(p.importo)} del ${fmtD(p.data)}`} title="Modifica" onClick={() => apriModificaPagamento(p)} style={{ minWidth: 40, minHeight: 40, borderRadius: 10, border: `1px solid ${C.brd}`, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Ic n="edit" s={16} c={C.pri} /></button>
                <button type="button" aria-label={`Elimina il pagamento di ${fmt(p.importo)} del ${fmtD(p.data)}`} title="Elimina" onClick={() => eliminaPagamento(p)} style={{ minWidth: 40, minHeight: 40, borderRadius: 10, border: `1px solid ${C.dan}55`, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Ic n="del" s={16} c={C.dan} /></button>
              </div>
            )}
          </div>
        </Crd>
      ))}
      {totDaPagare > 0 && (
        <Crd style={{ background: '#FEF3E2', border: `1px solid ${C.war}40`, marginTop: 4 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#92400E' }}>⏳ Saldo residuo</span>
            <span style={{ fontSize: 17, fontWeight: 900, color: C.dan }}>{fmt(totDaPagare)}</span>
          </div>
        </Crd>
      )}
    </div>
  );

  // POL-UI-021: "poi ci sarà prossimo appuntamento (se non c'è nessun
  // appuntamento segnalerà nessun appuntamento)" — non a comparsa, solo
  // il prossimo appuntamento futuro (patApp è ordinato per il tab Agenda,
  // dal più recente; qui serve invece il primo futuro).
  const kpiVoci = [{ l: 'Piani', v: patPlans.length, goTo: 'piani' }, { l: 'Pagato', v: saldiCaricati ? fmt(totalePagatoReale) : '…', goTo: 'paga' }, { l: 'Da pagare', v: saldiCaricati ? fmt(totDaPagare) : '…', goTo: 'paga' }, { l: 'Visite', v: patApp.length, goTo: 'app' }];
  const prossimoApp = patApp.filter((a) => a.data >= today()).sort((a, b) => a.data.localeCompare(b.data) || a.ora.localeCompare(b.ora))[0];

  return (
    <div className="patient-record-clean patient-record-legacy" data-dental-home={isDentistico && tab === 'info' ? 'true' : undefined} style={{ position: 'fixed', inset: 0, zIndex: 500, display: 'flex', flexDirection: 'column' }}>
      <header className="patient-clean-header">
        <div className="patient-clean-toolbar">
          <button type="button" className="patient-clean-back" onClick={onClose} aria-label="Torna indietro"><Ic n="back" s={19} c="currentColor" /></button>
          <span className="patient-clean-eyebrow">Scheda paziente</span>
          {/* PO 2026-11-13: "le ricette devono essere più facili da raggiungere, intendo il farle":
              un tocco dalla testata, sempre visibile, invece di passare da Documenti. */}
          <button type="button" className="patient-clean-rx" onClick={() => setDocumentFlow('ricetta')} aria-label="Nuova ricetta"><Ic n="pill" s={16} c="currentColor" /><span>Ricetta</span></button>
          <button type="button" onClick={() => setAnamnesiPopup(true)}
            title={anamnesiState === 'mancante' ? 'Anamnesi mancante' : anamnesiState === 'allarme' ? 'Allarme anamnesi' : 'Nessun allarme anamnesi'}
            aria-label={anamnesiState === 'mancante' ? 'Anamnesi mancante' : anamnesiState === 'allarme' ? 'Allarme anamnesi' : 'Nessun allarme anamnesi'}
            className={anamnesiState === 'allarme' ? 'anamnesi-cross anamnesi-cross--allarme' : 'anamnesi-cross'}
            style={{ background: anamnesiState === 'mancante' ? '#fff' : anamnesiState === 'allarme' ? C.dan : C.suc, border: anamnesiState === 'mancante' ? `1.5px solid ${C.brd}` : 'none' }}>
            <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8v6h6v8h-6v6H8v-6H2V8h6z" fill={anamnesiState === 'mancante' ? C.dan : '#fff'} /></svg>
          </button>
          <button type="button" className="patient-clean-edit" onClick={() => setEditOpen(true)} aria-label="Modifica paziente"><Ic n="edit" s={16} c="currentColor" /><span>Modifica</span></button>
        </div>
        <div className="patient-clean-profile">
          <div className="patient-clean-avatar" aria-hidden="true">{[paz.nome, paz.cognome].filter(Boolean).map(value => value.trim().charAt(0)).join('').toUpperCase()}</div>
          <div className="patient-clean-identity"><h1>{paz.nome} {paz.cognome}</h1>{paz.cf && <small>CF · {paz.cf}</small>}{paz.telefono && <small className="patient-clean-tel">Tel. {paz.telefono}</small>}</div>
        </div>
      </header>
      {paz.telefono && <div className="patient-clean-contacts"><a href={`tel:+39${paz.telefono.replace(/\D/g, '')}`} aria-label="Chiama"><Ic n="ph" s={14} c="currentColor" />{paz.telefono}</a>{waAbilitato(features) && <a href={waUrl(paz.telefono)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><Ic n="wa" s={15} c="currentColor" />WhatsApp</a>}</div>}

      {/* SCHEDA-TELEFONO (PO 2026-12-08, grafica pastello): sul telefono Chiama, WhatsApp, Ricetta e Anamnesi
          in una fila di pulsanti grandi e il riepilogo (prossimo appuntamento, Piani/Pagato/Da pagare/Visite)
          in cima. Stesse azioni dei pulsanti di sempre; sul computer questi blocchi sono nascosti. */}
      <div className="patient-mobile-azioni" role="group" aria-label="Azioni paziente">
        {paz.telefono && <a href={`tel:+39${paz.telefono.replace(/\D/g, '')}`} className="pm-chiama"><Ic n="ph" s={19} c="currentColor" /><span>Chiama</span></a>}
        {paz.telefono && waAbilitato(features) && <a href={waUrl(paz.telefono)} target="_blank" rel="noopener noreferrer" className="pm-wa"><Ic n="wa" s={19} c="currentColor" /><span>WhatsApp</span></a>}
        <button type="button" className="pm-ricetta" aria-label="Nuova ricetta" onClick={() => setDocumentFlow('ricetta')}><Ic n="pill" s={19} c="currentColor" /><span>Ricetta</span></button>
        <button type="button" className={`pm-anamnesi pm-anamnesi--${anamnesiState}`} onClick={() => setAnamnesiPopup(true)}>
          <svg width={19} height={19} viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8v6h6v8h-6v6H8v-6H2V8h6z" fill="currentColor" /></svg>
          <span>Anamnesi <small>{anamnesiState === 'mancante' ? 'da fare' : anamnesiState === 'allarme' ? 'allarme' : 'ok'}</small></span>
        </button>
      </div>
      <section className="patient-mobile-riepilogo" aria-label="Riepilogo paziente">
        <div className="pm-prossimo">
          <span><small>Prossimo appuntamento</small><strong>{prossimoApp ? `${fmtD(prossimoApp.data)}${prossimoApp.ora ? ` · ${prossimoApp.ora}` : ''}` : 'Nessun appuntamento'}</strong></span>
          {onNuovoAppuntamento && <button type="button" aria-label="Fissa prossimo nell’agenda" onClick={() => onNuovoAppuntamento(paz.id)}>Fissa prossimo</button>}
        </div>
        <div className="pm-kpi">
          {kpiVoci.map((k) => <button key={k.l} type="button" onClick={() => setTab(k.goTo)}><strong>{k.v}</strong><span>{k.l}</span></button>)}
        </div>
      </section>

      <nav className="patient-record-windows" aria-label="Sezioni scheda paziente">
        {TABS.flatMap((t) => [
          <button type="button" key={t.id} className={tab === t.id ? 'is-active' : ''} aria-current={tab === t.id ? 'page' : undefined} style={{ '--tab-color': TAB_COLORS[t.id] || C.pri }} onClick={() => apriSezione(t.id)}>
            <span aria-hidden="true"><Ic n={t.icon} s={20} c="currentColor" /></span>{t.id === 'info' ? 'Scheda' : t.label}
          </button>,
          ...(t.id === 'info' ? [<button type="button" key="ricetta" className="is-action" style={{ '--tab-color': '#d23f6b' }} onClick={() => setDocumentFlow('ricetta')}><span aria-hidden="true"><Ic n="pill" s={20} c="currentColor" /></span>Ricetta</button>] : []),
        ])}
      </nav>

      {isDentistico && tab === 'info' ? <PatientDentalOverview patientId={paz.id} plans={patPlans} payments={payments} onAddTreatment={onAddTreatment} onCreateQuote={onCreateQuote} onCreateFiscal={apriFiscaleDaPrestazioni} setPlans={setPlans} onOpenQuotes={() => apriSezione('preventivi')} /> : <PatientEntryActions onTreatment={onAddTreatment} onQuote={onCreateQuote} />}

      {onNuovoAppuntamento && <button type="button" className="patient-clean-appointment" onClick={() => onNuovoAppuntamento(paz.id)}>Fissa prossimo nell’agenda</button>}

      {/* POL-UI-021: Product Owner — "le parti da pagare pagato devono
          essere cliccabili e portare alla sezione giusta" — estese a
          tutte e 4 le celle per coerenza (stessa apparenza, stesso
          comportamento), non solo le due esplicitamente citate. */}
      <div className="patient-record-kpis" aria-label="Riepilogo paziente">
        {kpiVoci.map((s) => (
          <button key={s.l} type="button" onClick={() => setTab(s.goTo)}><strong>{s.v}</strong><span>{s.l}</span></button>
        ))}
      </div>

      <div className="patient-record-body">
        <aside className="patient-record-nav" aria-label="Sezioni scheda paziente">
          {TABS.map((t) => (
            <button type="button" key={t.id} className={tab === t.id ? 'is-active' : ''} onClick={() => setTab(t.id)}>
              <Ic n={t.icon} s={15} c={tab === t.id ? C.pri : C.txm} /><span>{t.label}</span>
            </button>
          ))}
        </aside>

      <div className="patient-record-content" ref={contentRef}>
        {/* POL-UI-021: Product Owner — "la scheda paziente nel mobile deve
            essere scrollabile come una landing page" con sezioni in
            quest'ordine: anagrafica (cliccabile, non a vista) → azioni
            rapide → riassunto anamnesi → Piani (a comparsa) → Pagamenti
            (a comparsa) → prossimo appuntamento → Foto (a comparsa).
            .patient-record-content è già overflow-y:auto — impilare tutto
            in un solo tab la rende scrollabile come una pagina, senza
            altro CSS. Il menu a tendina/sidebar resta invariato — questa
            è la sola sostanza del tab Info, non un sostituto della
            navigazione a sezioni. */}
        {tab === 'info' && (
          <div>
            <SezioneComparsa titolo="Anagrafica" aperta={infoOpen.anagrafica} onToggle={() => toggleInfoOpen('anagrafica')}>
              {[['Nascita', fmtD(paz.dataNascita)], ['C.F.', paz.cf || '—'], ['Indirizzo', paz.indirizzo || '—'], ['Email', paz.email || '—']].map(([l, v]) => (
                <div key={l} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: `1px solid ${C.brd}`, gap: 10 }}>
                  <span style={{ fontSize: 11, color: C.txm, fontWeight: 600, flexShrink: 0 }}>{l}</span>
                  <span style={{ fontSize: 12, color: C.txt, textAlign: 'right', wordBreak: 'break-word' }}>{v}</span>
                </div>
              ))}
            </SezioneComparsa>

            <Suspense fallback={<div role="status" style={{ padding: 12, color: C.txm }}>Caricamento azioni…</div>}><PatientQuickActions patient={paz} plans={patPlans} setPatients={setPatients} setPayments={setPayments} richiami={richiami} setRichiami={setRichiami} onNewAppointment={onNuovoAppuntamento} onNewPlan={onNuovoPiano} onPatientChange={onPatientChange} studioId={si?.studio_id} /></Suspense>

            {/* Product Owner: "ci sarà una finestra anamnesi in cui si
                denoti un riassunto" — mancante: invito a compilare; ok:
                scritta verde "nessuna problematica da evidenziare"; in
                allarme: scritta rossa con cosa (patologia/farmaci/ecc). */}
            <Crd className="patient-record-section patient-clinical-summary" style={{ marginTop: 10, marginBottom: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Anamnesi</div>
              {anamnesiState === 'mancante' && (
                <div>
                  <div style={{ fontSize: 13, color: C.txt, marginBottom: 10 }}>Nessuna anamnesi compilata per questo paziente.</div>
                  <Btn ch="Compila anamnesi" sz="sm" onClick={() => setTab('clinical')} full />
                </div>
              )}
              {anamnesiState === 'ok' && (
                <div style={{ fontSize: 13, fontWeight: 700, color: C.suc }}>✓ Nessuna problematica da evidenziare</div>
              )}
              {anamnesiState === 'allarme' && (
                <div>
                  {(paz.anamnesiAllarmeDettagli || []).map((d, i) => (
                    <div key={i} style={{ fontSize: 13, fontWeight: 700, color: C.dan, marginBottom: 4 }}>⚠️ {d.titolo}{d.nota ? ` — ${d.nota}` : ''}</div>
                  ))}
                </div>
              )}
            </Crd>

            <SezioneComparsa titolo="Piani" badge={patPlans.length} aperta={infoOpen.piani} onToggle={() => toggleInfoOpen('piani')}>
              {renderPianiSection()}
            </SezioneComparsa>

            <SezioneComparsa titolo="Pagamenti" aperta={infoOpen.pagamenti} onToggle={() => toggleInfoOpen('pagamenti')}>
              {renderPagamentiSection()}
            </SezioneComparsa>

            <Crd className="patient-record-section" style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: C.pri, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Prossimo appuntamento</div>
              {prossimoApp ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ background: C.priL, borderRadius: 8, padding: '5px 7px', textAlign: 'center', minWidth: 40, flexShrink: 0 }}>
                    <div style={{ fontSize: 10, color: C.pri, fontWeight: 700 }}>{prossimoApp.data.slice(8)}/{prossimoApp.data.slice(5, 7)}</div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: C.priD }}>{prossimoApp.ora}</div>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{prossimoApp.tipo}</div>
                    <div style={{ fontSize: 11, color: C.txm }}>{prossimoApp.durata}min{prossimoApp.note ? ' · ' + prossimoApp.note : ''}</div>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: C.txl, textAlign: 'center', padding: '8px 0' }}>Nessun appuntamento</div>
              )}
            </Crd>

            <SezioneComparsa titolo="Foto" aperta={infoOpen.foto} onToggle={() => toggleInfoOpen('foto')}>
              <Suspense fallback={<div role="status" style={{ padding: 20, textAlign: 'center', color: C.txm }}>Caricamento modulo foto…</div>}><PatientPhotos patientId={paz.id} client={documentClient} /></Suspense>
            </SezioneComparsa>

            {paz.note && (
              <Crd style={{ background: '#FFFBEB', border: '1px solid #FCD34D' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#92400E', textTransform: 'uppercase', marginBottom: 5 }}>⚠️ Note cliniche</div>
                <div style={{ fontSize: 13, color: '#78350F', lineHeight: 1.6 }}>{paz.note}</div>
              </Crd>
            )}
          </div>
        )}

        {tab === 'preventivi' && <Preventivi patient={paz} plans={plans} setPlans={setPlans} si={si} />}
        {tab === 'piani' && renderPianiSection()}

        {tab === 'paga' && renderPagamentiSection()}

        {tab === 'app' && (
          <div>
            {patApp.length === 0 && <div style={{ textAlign: 'center', color: C.txl, padding: 40 }}>Nessun appuntamento</div>}
            {patApp.map((a) => (
              <Crd key={a.id} style={{ marginBottom: 8, borderLeft: `3px solid ${a.data >= today() ? C.pri : C.brd}` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ background: a.data >= today() ? C.priL : C.bg, borderRadius: 8, padding: '5px 7px', textAlign: 'center', minWidth: 40, flexShrink: 0 }}>
                    <div style={{ fontSize: 10, color: a.data >= today() ? C.pri : C.txl, fontWeight: 700 }}>{a.data.slice(8)}/{a.data.slice(5, 7)}</div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: a.data >= today() ? C.priD : C.txm }}>{a.ora}</div>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{a.tipo}</div>
                    <div style={{ fontSize: 11, color: C.txm }}>{a.durata}min{a.note ? ' · ' + a.note : ''}</div>
                  </div>
                  <Bdg ch={a.stato} co={a.stato === 'confermato' ? C.suc : a.stato === 'annullato' ? C.dan : C.war} />
                </div>
              </Crd>
            ))}
          </div>
        )}

        {tab === 'doc' && (
          <div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <Btn ch="Nuova ricetta" v="pri" sz="sm" onClick={() => setDocumentFlow('ricetta')} />
              <Btn ch="Documento medico" v="sec" sz="sm" onClick={() => setDocumentFlow('medico')} />
              <Btn ch="Fattura / rimborso" v="sec" sz="sm" onClick={() => { setFiscaleIniziale(null); setDocumentFlow('fiscale'); }} />
              <Btn ch="Nuovo consenso" v="sec" sz="sm" onClick={() => setDocumentFlow('consenso')} />
            </div>
            <Suspense fallback={<div role="status" style={{ padding: 20, textAlign: 'center', color: C.txm }}>Caricamento documenti…</div>}>
              <PatientWorkspaceDocuments patientId={paz.id} client={documentClient} reloadToken={documentsReloadToken} />
            </Suspense>
          </div>
        )}
        {tab === 'foto' && <Suspense fallback={<div role="status" style={{ padding: 20, textAlign: 'center', color: C.txm }}>Caricamento modulo foto…</div>}><PatientPhotos patientId={paz.id} client={documentClient} /></Suspense>}
        {tab === 'rx' && isDentistico && <Suspense fallback={<div role="status" style={{ padding: 20, textAlign: 'center', color: C.txm }}>Caricamento radiografie…</div>}><PatientRadiographs patientId={paz.id} client={documentClient} /></Suspense>}
        {tab === 'impl' && isDentistico && <Suspense fallback={<div role="status" style={{ padding: 20, textAlign: 'center', color: C.txm }}>Caricamento impianti…</div>}><PatientImplants patientId={paz.id} implants={implants} setImplants={setImplants} /></Suspense>}
        {tab === 'fisio' && canAccessPhysio && <Suspense fallback={<div role="status" style={{ padding: 20, textAlign: 'center', color: C.txm }}>Caricamento cartella fisioterapica…</div>}><PhysioCartella paziente_id={paz.id} studio_id={si?.studio_id} paziente={paz} studio={si} accessMode={physioFullAccess ? 'full' : 'operational'} currentUserId={currentUserId} canManageTeam={canManagePhysioTeam} /></Suspense>}
        {tab === 'clinical' && <Suspense fallback={<div role="status" style={{ padding: 20, textAlign: 'center', color: C.txm }}>Caricamento anamnesi…</div>}><PatientClinicalHistory patient={paz} setPatients={setPatients} onPatientChange={onPatientChange} studio={si} /></Suspense>}
        {tab === 'privacy' && isStudioAdmin && <Suspense fallback={<div role="status" style={{ padding: 20, textAlign: 'center', color: C.txm }}>Caricamento strumenti privacy…</div>}><PatientPrivacy patient={paz} setPatients={setPatients} client={documentClient} onPatientDeleted={onClose} /></Suspense>}
      </div>
      </div>

      {incassoOpen && (
        <IncassoModal
          prefill={{ pazienteId: String(paz.id) }}
          patients={[paz]}
          plans={patPlans}
          setPayments={setPayments}
          onClose={() => setIncassoOpen(false)}
        />
      )}

      {editOpen && (
        <PazienteFormModal
          patient={paz}
          si={si}
          onSave={(updated) => {
            setPatients?.((current) => current.map((p) => (p.id === updated.id ? updated : p)));
            onPatientChange?.(updated);
            setEditOpen(false);
          }}
          onClose={() => setEditOpen(false)}
        />
      )}

      {anamnesiPopup && (
        <Modal title={anamnesiState === 'mancante' ? 'Anamnesi mancante' : anamnesiState === 'allarme' ? '⚠️ Allarme anamnesi' : 'Nessun allarme anamnesi'} onClose={() => setAnamnesiPopup(false)}>
          {anamnesiState === 'mancante' && (
            <div>
              <div style={{ fontSize: 13, color: C.txt, lineHeight: 1.6, marginBottom: 14 }}>Non risulta ancora nessuna anamnesi compilata per questo paziente.</div>
              <Btn ch="Compila anamnesi" onClick={() => { setAnamnesiPopup(false); setTab('clinical'); }} full />
            </div>
          )}
          {anamnesiState === 'ok' && (
            <div style={{ fontSize: 13, color: C.txt, lineHeight: 1.6 }}>
              Anamnesi compilata il {fmtD(paz.anamnesiCompilataIl.slice(0, 10))} — nessuna condizione a rischio riferita.
            </div>
          )}
          {anamnesiState === 'allarme' && (
            <div>
              <div style={{ fontSize: 13, color: C.dan, fontWeight: 700, marginBottom: 10 }}>Il paziente ha riferito le seguenti condizioni/allergie:</div>
              {(paz.anamnesiAllarmeDettagli || []).map((d, i) => (
                <div key={i} style={{ background: C.danL, borderRadius: 9, padding: '9px 12px', marginBottom: 7 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#7F1D1D' }}>{d.titolo}</div>
                  {d.nota && <div style={{ fontSize: 12, color: '#991B1B', marginTop: 2 }}>{d.nota}</div>}
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {(documentFlow === 'ricetta' || documentFlow === 'medico') && (
        <Suspense fallback={<div role="status" style={{ position: 'fixed', inset: 0, zIndex: 9999, background: C.bg, padding: 24 }}>Caricamento editor ricetta…</div>}>
          <DocMedico
            paz={paz}
            si={si}
            initialType={documentFlow === 'ricetta' ? 'ricetta' : undefined}
            initialPrefill={documentFlow === 'ricetta' ? initialDocumentRequest?.prefill : undefined}
            requestId={documentFlow === 'ricetta' ? initialDocumentRequest?.requestId : undefined}
            onInitialRequestHandled={onDocumentRequestHandled}
            onClose={() => { setDocumentFlow(null); onDocumentRequestHandled(initialDocumentRequest?.requestId); }}
            onDocumentSaved={() => { setDocumentsReloadToken((value) => value + 1); }}
          />
        </Suspense>
      )}
      {documentFlow === 'fiscale' && (
        <Suspense fallback={<div role="status" style={{ position: 'fixed', inset: 0, zIndex: 700, background: C.bg, padding: 24 }}>Caricamento documento fiscale…</div>}>
          <DocFiscale paz={paz} plans={plans} si={si} iniziale={fiscaleIniziale} onClose={() => { const daPrestazioni = !!fiscaleIniziale; setFiscaleIniziale(null); setDocumentsReloadToken((value) => value + 1); setDocumentFlow(null); setTab(daPrestazioni ? 'info' : 'doc'); }} />
        </Suspense>
      )}
      {documentFlow === 'consenso' && (
        <Suspense fallback={<div role="status" style={{ position: 'fixed', inset: 0, zIndex: 700, background: C.bg, padding: 24 }}>Caricamento modelli consenso…</div>}>
          <PatientWorkspaceConsentFlow patient={paz} client={documentClient} onClose={() => setDocumentFlow(null)} />
        </Suspense>
      )}

      {modPag && (
        <Modal title="Modifica pagamento" onClose={() => setModPag(null)}>
          <div className="modifica-pagamento">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Fld label="Importo €"><Inp aria-label="Importo" type="number" inputMode="decimal" value={modPag.bozza.importo} onChange={(e) => MP({ importo: e.target.value })} /></Fld>
              <Fld label="Data"><Inp aria-label="Data" type="date" value={modPag.bozza.data} onChange={(e) => MP({ data: e.target.value })} /></Fld>
              <Fld label="Metodo">
                <Sel aria-label="Metodo" value={modPag.bozza.metodo} onChange={(e) => MP({ metodo: e.target.value })}>
                  {[...new Set([...METODI_PAGAMENTO, modPag.bozza.metodo])].map((m) => <option key={m}>{m}</option>)}
                </Sel>
              </Fld>
              <Fld label="Stato">
                <Sel aria-label="Stato" value={modPag.bozza.stato} onChange={(e) => MP({ stato: e.target.value })}>
                  {STATI_PAGAMENTO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </Sel>
              </Fld>
            </div>
            <Fld label="Piano">
              <Sel aria-label="Piano" value={modPag.bozza.pianoId} onChange={(e) => MP({ pianoId: e.target.value })}>
                <option value="">Nessun piano</option>
                {patPlans.map((pl) => <option key={pl.id} value={String(pl.id)}>{pl.titolo || 'Piano'}{pl.data ? ` · ${fmtD(pl.data)}` : ''}</option>)}
              </Sel>
            </Fld>
            <Fld label="Nota"><Inp aria-label="Nota" value={modPag.bozza.nota} onChange={(e) => MP({ nota: e.target.value })} /></Fld>
            {modPag.errore && <div role="alert" style={{ color: C.dan, fontSize: 13, fontWeight: 700, marginBottom: 8 }}>{modPag.errore}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <Btn ch="Annulla" v="sec" onClick={() => setModPag(null)} full />
              <Btn ch="Salva" v="pri" onClick={salvaModificaPagamento} full />
            </div>
          </div>
        </Modal>
      )}
      {preventivo === 'scegli' && (
        <Modal title="Di quale piano vuoi il preventivo?" onClose={() => setPreventivo(null)}>
          {patPlans.map((pl) => (
            <button key={pl.id} type="button" onClick={() => setPreventivo(pl)} style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '12px 10px', marginBottom: 8, background: C.bg, border: `1px solid ${C.brd}`, borderRadius: 10, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
              <span style={{ minWidth: 0 }}><strong style={{ display: 'block', color: C.txt, fontSize: 13 }}>{pl.titolo}</strong><small style={{ color: C.txm }}>{fmtD(pl.data)} · {(pl.voci || []).length} prestazioni</small></span>
              <Ic n="file" s={16} c={C.pri} />
            </button>
          ))}
        </Modal>
      )}
      {preventivo && preventivo !== 'scegli' && (
        <PdfView pl={preventivo} paz={paz} si={si} features={features} onClose={() => setPreventivo(null)} />
      )}
    </div>
  );
}
