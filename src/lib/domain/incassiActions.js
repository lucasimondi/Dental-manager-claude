import { uid, today } from '../utils.js';
import { buildNewPlan } from './treatmentPlanService.js';

const timestamp = (plan) => `${plan?.data || ''}:${plan?.created_at || ''}:${plan?.id || ''}`;

/** Returns { plans, planId }: the updated plans array plus the id of the
 *  plan the receivable landed on — the plan is already known/determined by
 *  this flow, so callers can attach it as payments.piano_id without
 *  guessing (POL-FIN-003). */
export function addReceivableToLatestPlan(plans, { pazienteId, descrizione, importo, eseguita = true }) {
  const item = {
    prestazione: descrizione.trim(), dente: '', prezzo: Number(importo),
    eseguita: Boolean(eseguita), incassata: false,
    ...(eseguita ? { dataEsec: today() } : {}),
  };
  const patientPlans = (plans || []).filter((plan) => String(plan.pazienteId) === String(pazienteId));
  if (!patientPlans.length) {
    const plan = buildNewPlan({ pazienteId, titolo: 'Prestazioni occasionali', voci: [item] });
    const newPlan = { ...plan, stato: eseguita ? 'concluso' : 'attivo' };
    return { plans: [...(plans || []), newPlan], planId: newPlan.id };
  }
  const target = [...patientPlans].sort((a, b) => timestamp(b).localeCompare(timestamp(a)))[0];
  const updatedPlans = (plans || []).map((plan) => {
    if (String(plan.id) !== String(target.id)) return plan;
    const voci = [...(plan.voci || []), item];
    return { ...plan, voci, stato: voci.every((voce) => voce.eseguita) ? 'concluso' : 'attivo' };
  });
  return { plans: updatedPlans, planId: target.id };
}

export function buildContextualPayment({ pazienteId, importo, descrizione, pianoId }) {
  return {
    id: uid(), pazienteId: Number(pazienteId), data: today(), importo: Number(importo),
    metodo: 'Contanti', nota: `Pagamento contestuale — ${descrizione.trim()}`, stato: 'pagato',
    ...(pianoId !== undefined && pianoId !== null ? { pianoId } : {}),
  };
}

// POL-FIN-003 — plan lifecycle states that mean "not currently active" for
// the purpose of choosing/auto-assigning a plan at payment-write time. Same
// convention already used by patientWorkspaceRealAdapter.js's
// ACTIVE_EXCLUSIONS / PatientWorkspaceV2.jsx's activePlans filter.
const INACTIVE_PLAN_STATES = new Set(['concluso', 'rifiutato', 'standby']);
export const isActivePlan = (plan) => !INACTIVE_PLAN_STATES.has(plan?.stato);

/** POL-FIN-003/004 — shared decision for a generic, no-prestazione-context
 *  payment: exactly one active plan -> auto-assign; more than one -> the
 *  caller must ask the user to choose (no silent inference); zero -> no
 *  plan to link. One rule, reused by every generic payment entry point
 *  (patient-record quick action, Pagamenti page, estratto conto import)
 *  instead of re-deriving it at each call site. */
export function planAssignmentForPatient(plans, pazienteId) {
  const activePlans = (plans || []).filter((plan) => String(plan.pazienteId) === String(pazienteId) && isActivePlan(plan));
  if (activePlans.length === 1) return { mode: 'auto', pianoId: activePlans[0].id };
  if (activePlans.length > 1) return { mode: 'choose', options: activePlans };
  return { mode: 'none' };
}

/** POL-FIN-003 §6 / POL-FIN-008 — payments left piano_id unset surfaced
 *  for manual assignment. Originally scoped to "patient has more than one
 *  plan" on the assumption that a single-plan patient's payment would
 *  always have been auto-assigned already (planAssignmentForPatient
 *  auto-assigns when exactly one active plan exists) — true for a payment
 *  made AFTER that plan existed, but not for one made *before* the
 *  patient had any plan at all: nothing existed yet to auto-assign it to,
 *  it stays piano_id-NULL forever, and once a first plan is later
 *  created the patient now has exactly one plan, which the old `> 1`
 *  check silently treated as "must already be assigned" — invisible to
 *  this list, never assignable from the UI (Product Owner: registered a
 *  payment, then created a plan afterwards, and the payments list had no
 *  way to link the two). Any unassigned payment for a patient who
 *  currently has at least one plan now qualifies — a patient with zero
 *  plans genuinely has nothing to assign to yet, so that exclusion stays.
 *  Purely derived from the same payments/plans arrays the app already
 *  loads per studio — no separate query, no formula duplicated
 *  server-side (the exclusion from get_saldo_piano/get_saldi_aperti_studio
 *  is a plain `piano_id IS NULL` filter, not recomputed here). */
export function unassignedPaymentsNeedingAssignment(payments, plans) {
  const planCountByPatient = new Map();
  (plans || []).forEach((plan) => {
    const key = String(plan.pazienteId);
    planCountByPatient.set(key, (planCountByPatient.get(key) || 0) + 1);
  });
  return (payments || []).filter((payment) => {
    if (payment.pianoId !== undefined && payment.pianoId !== null) return false;
    return (planCountByPatient.get(String(payment.pazienteId)) || 0) > 0;
  });
}

/** PO 2026-12-08 — «quando inserisco preventivo accettato non aggiorna il
 *  da pagare»: a payment registered BEFORE the patient had a plan stays
 *  piano_id-NULL, so get_saldo_piano never subtracts it and «Da pagare»
 *  shows the whole plan as still owed (real case: three payments made
 *  before the plan was created, only a later one was counted).
 *  Same rule as planAssignmentForPatient's 'auto' at write time and as the
 *  POL-FIN-003 backfill («unambiguous single-plan patients»), applied to
 *  payments already saved: the patient has exactly ONE plan in total and it
 *  is active (not concluso/rifiutato) → the link is unambiguous. With more
 *  than one plan nothing is guessed: the payment stays in «Pagamenti da
 *  collegare» for a manual choice. Only stato 'pagato' rows, matching what
 *  get_saldo_piano sums. Returns [{ paymentId, pianoId }]; no formula here. */
export function collegamentiAutomaticiPagamenti(payments, plans) {
  const plansByPatient = new Map();
  (plans || []).forEach((plan) => {
    if (!plan) return;
    const key = String(plan.pazienteId);
    plansByPatient.set(key, [...(plansByPatient.get(key) || []), plan]);
  });
  const result = [];
  (payments || []).forEach((payment) => {
    if (!payment || (payment.pianoId !== undefined && payment.pianoId !== null && payment.pianoId !== '')) return;
    if (String(payment.stato || '').toLowerCase() !== 'pagato') return;
    const patientPlans = plansByPatient.get(String(payment.pazienteId)) || [];
    if (patientPlans.length !== 1 || !isActivePlan(patientPlans[0])) return;
    // Rows still being inserted carry a temporary client id (no studio_id
    // yet, see DB.insert/fromDb): wait until both are saved, otherwise the
    // link would point at an id that does not exist on the cloud.
    if (!payment.studio_id || !patientPlans[0].studio_id) return;
    result.push({ paymentId: payment.id, pianoId: Number(patientPlans[0].id) });
  });
  return result;
}
