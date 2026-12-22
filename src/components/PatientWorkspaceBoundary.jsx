import './PatientRecordClean.css';
import './SchedaTelefono.css';
import { dentalEntryTeeth } from '../lib/patientDentalOverview.js';
import React, { Suspense, lazy, useMemo, useState } from 'react';
import SchedaPaz from './SchedaPaz.jsx';
import { pianoPerDenti } from '../lib/domain/pianoDalDente.js';
import { updateTreatmentItem } from '../lib/domain/treatmentPlanService.js';
import { createPatientWorkspaceRealAdapter, isPatientWorkspaceV2Enabled } from '../lib/patientWorkspaceRealAdapter.js';

const PatientPlanEntry = lazy(() => import('./PatientPlanEntry.jsx'));

const PianiPaziente = lazy(() => import('./PianiPaziente.jsx'));
const PatientWorkspaceV2 = lazy(() => import('./PatientWorkspaceV2.jsx'));

export default function PatientWorkspaceBoundary(props) {
  const [entry, setEntry] = useState(null);
  const [piani, setPiani] = useState(null); // PIANO-DAL-DENTE: { vista, pianoId, denti, indici }
  const canSave = typeof props.onSavePatientEntry === 'function';
  // PREVENTIVO-DA-PRESTAZIONI: «Crea preventivo» in Denti e cure passa il piano e le voci spuntate;
  // il modulo si apre già compilato con quelle voci (documento dal piano, senza duplicarlo).
  // Con il salvataggio diretto dei piani si lavora nel piano di cura dal dente; il vecchio modulo resta
  // solo per un preventivo che riunisce voci di piani diversi.
  const dalDente = typeof props.onSalvaPiano === 'function';
  const denti = options => dentalEntryTeeth(options?.tooth).split(', ').filter(Boolean).map(Number);
  const aggiungi = options => {
    const scelti = denti(options), { piano, scegli } = options?.planId != null ? { piano: { id: options.planId } } : pianoPerDenti(props.plans, props.paz.id, scelti);
    // Più piani accettati e nessuno in attesa: si sceglie, mai in silenzio (contano in «Da incassare»).
    setPiani(scegli ? { vista:'elenco', scegli:true, denti:scelti } : { vista:'piano', pianoId:piano?.id ?? null, denti:scelti, aggiungi:true });
  };
  const preventivo = options => {
    const refs = Array.isArray(options?.sourceRefs) ? options.sourceRefs : null;
    if (refs && new Set(refs.map(r => String(r.planId))).size > 1) return false;
    const id = refs?.[0]?.planId ?? options?.sourcePlanId;
    setPiani(id == null ? { vista:'piano', pianoId:null, aggiungi:true } : { vista:'bozza', pianoId:id, indici:refs?.map(r => r.index) });
    return true;
  };
  const actions = dalDente ? { onAddTreatment: aggiungi, onTapTooth: tooth => aggiungi({ tooth }), onOpenPlans: id => setPiani(id == null ? { vista:'elenco' } : { vista:'piano', pianoId:id }), onCreateQuote: options => { if (!preventivo(options)) setEntry({mode:'quote',tooth:dentalEntryTeeth(options?.tooth),sourcePlanId:options.sourceRefs[0].planId,sourceRefs:options.sourceRefs}); } } : canSave ? { onAddTreatment: options => setEntry({mode:'treatment',tooth:dentalEntryTeeth(options?.tooth),targetPlanId:options?.planId ?? null}), onCreateQuote: options => setEntry({mode:'quote',tooth:dentalEntryTeeth(options?.tooth),sourcePlanId:options?.sourcePlanId ?? null,sourceRefs:Array.isArray(options?.sourceRefs) ? options.sourceRefs : null}) } : {};
  const sourcePlan = entry?.sourcePlanId != null ? (props.plans || []).find(p => String(p.id) === String(entry.sourcePlanId) && String(p.pazienteId) === String(props.paz.id)) : undefined;
  // Un prezzo cambiato nel preventivo cambia la voce del piano con la stessa regola di «Modifica»,
  // solo se la voce in quella posizione è ancora la stessa prestazione.
  const ownPlans = (props.plans || []).filter(p => String(p.pazienteId) === String(props.paz.id));
  // Voci spuntate anche da piani diversi (PO 2026-11-13): solo piani di questo paziente.
  const sourceRefs = sourcePlan && entry?.sourceRefs ? entry.sourceRefs.filter(r => ownPlans.some(p => String(p.id) === String(r.planId))) : null;
  const updateSourcePrices = changes => props.setPlans?.(cur => cur.map(p => { const mine = changes.filter(c => String(c.planId) === String(p.id)); return !mine.length ? p : mine.reduce((plan, c) => (plan.voci?.[c.index]?.prestazione || 'Prestazione') === c.prestazione ? updateTreatmentItem(plan, c.index, { prezzo: c.prezzo }) : plan, p); }));
  return <>
    <PatientRecordContent {...props} {...actions} />
    {piani && <Suspense fallback={<div role="status">Apertura piani di cura…</div>}><PianiPaziente patient={props.paz} plans={props.plans} setPlans={props.setPlans} payments={props.payments} pricelist={props.pricelist} si={props.si} documentClient={props.documentClient} onSalvaPiano={props.onSalvaPiano} inizio={piani} onClose={() => setPiani(null)} /></Suspense>}
    {entry && <Suspense fallback={<div role="status">Caricamento modulo…</div>}><PatientPlanEntry key={`${props.paz.id}:${entry.mode}:${entry.tooth}:${entry.targetPlanId ?? ''}:${entry.sourceRefs?.map(r => `${r.planId}.${r.index}`).join(',') || ''}`} patient={props.paz} mode={entry.mode} initialTooth={entry.tooth} targetPlanId={entry.targetPlanId} sourcePlan={sourcePlan} sourceRefs={sourceRefs} sourcePlans={ownPlans} onUpdateSourcePrices={updateSourcePrices} onUpdateSourcePlan={next => props.setPlans?.(cur => cur.map(p => String(p.id) === String(next.id) ? next : p))} plans={props.plans} pricelist={props.pricelist} si={props.si} features={props.features} documentClient={props.documentClient} onSave={draft => props.onSavePatientEntry(props.paz, draft)} onClose={() => setEntry(null)} /></Suspense>}
  </>;
}

function PatientRecordContent(props) {
  const { paz, plans, payments, appointments, pricelist, richiami, documents, canonicalFinancial, financialScope,
    features, studioMembership, currentUserId, isStudioAdmin, initTab, initialDocumentRequest } = props;
  const context = useMemo(() => createPatientWorkspaceRealAdapter({
    patient: paz, plans, payments, appointments, pricelist, recalls: richiami, documents,
    canonicalFinancial, financialScope, features, studioMembership, currentUserId, isStudioAdmin,
  }), [paz, plans, payments, appointments, pricelist, richiami, documents, canonicalFinancial, financialScope, features, studioMembership, currentUserId, isStudioAdmin]);

  // Explicit operational actions use the existing stable write/document forms.
  // Normal V2 navigation and its capabilities remain unchanged.
  if (['treatment', 'prescription', 'documents', 'payment'].includes(props.initialAction)) return <SchedaPaz key={`${paz?.id}:${props.initialAction}`} {...props} />;
  if (!isPatientWorkspaceV2Enabled(features)) return <SchedaPaz key={`${paz?.id || 'none'}:${initTab || 'info'}:${initialDocumentRequest?.requestId || 'default'}`} {...props} />;
  return <Suspense fallback={<div role="status" style={{ padding: 24 }}>Caricamento Scheda Paziente 2.0…</div>}>
    <PatientWorkspaceV2
      key={`${paz?.id || 'none'}:${initialDocumentRequest?.requestId || 'default'}`}
      context={context}
      patient={paz}
      plans={context.clinicalPlans}
      payments={context.payments}
      appointments={context.appointments}
      studioInfo={props.si}
      documentClient={props.documentClient}
      realMode
      capabilities={{
        UPDATE_TREATMENT_STATUS: { enabled: false, reason: 'Scrittura disabilitata: plans.voci non dispone di controllo versione concorrente.' },
        REGISTER_PAYMENT: { enabled: false, reason: 'Usare il flusso Pagamenti esistente.' },
        CREATE_PAYMENT_PLAN: { enabled: false, reason: 'Nessun backend autorevole per la rateizzazione.' },
      }}
      features={features}
      studioMembership={studioMembership}
      currentUserId={currentUserId}
      isStudioAdmin={isStudioAdmin}
      pricelist={pricelist}
      initialTab={initTab}
      initialDocumentRequest={initialDocumentRequest}
      onDocumentRequestHandled={props.onDocumentRequestHandled}
      onAddTreatment={props.onAddTreatment}
      onCreateQuote={props.onCreateQuote}
      onClose={props.onClose}
      onNuovoAppuntamento={props.onNuovoAppuntamento}
      onEdit={() => props.onEdit?.(paz)}
    />
  </Suspense>;
}
