/* POL-AI-005B — canonical treatment-plan domain service.
   Every reducer here reproduces `src/components/Piani.jsx`'s exact
   existing business rules (byte-identical effect, not a reinterpretation)
   so a Poliedron-initiated write and a human clicking the real form
   always converge on the same state. This is the "minimum reusable
   service" the Product Owner asked for — `Piani.jsx` itself is NOT
   modified in this task (no unrelated refactor of a shipped component),
   but nothing here diverges from what it already does, and it is written
   so `Piani.jsx` could be pointed at these same functions later without
   behavior change.

   I/O functions take an explicit `db` parameter (shaped like `DB` from
   ../supabase.js: {getAll, insert, update, getById}) instead of importing
   the singleton — the same client-as-parameter convention already used by
   homeLayoutPersistence.js, so tests can inject a fake without touching
   the real Supabase client. */

import { uid, today, fmt } from '../utils.js';
import { normalizza } from '../ricercaPazienti.js';
import { conPrezzo } from './preventivoValidita.js';
import {
  sameProcedureAndTooth, findExistingTreatmentItem, PRICE_UNRESOLVED,
  pickTargetPlanForNewItem, TARGET_PLAN_STATUS,
  findIncompleteToothCandidates, findAlreadyAtToothCandidates, findConflictingToothCandidates,
} from '../poliedron/planner/actionPlanner.js';

export {
  findExistingTreatmentItem, sameProcedureAndTooth,
  pickTargetPlanForNewItem, TARGET_PLAN_STATUS,
  findIncompleteToothCandidates, findAlreadyAtToothCandidates, findConflictingToothCandidates,
};

const TREATMENT_PLAN_KEY = 'dm_pl';

/** Mirrors Piani.jsx's addVoce single-item payload exactly. Stores the
 *  RESOLVED canonical pricelist name when one was resolved (matching what
 *  `selPr` stores when a human picks from the pricelist dropdown), falling
 *  back to the raw typed text only when unresolved — this MUST stay in
 *  sync with actionPlanner.js's own `procedureNormalizedText` derivation
 *  (also canonical-name-first), or two equally-valid phrasings of the
 *  same procedure would never recognize each other as the same treatment.
 *  `price` may be the planner's PRICE_UNRESOLVED sentinel — Piani.jsx's
 *  own form already defaults an unfilled/invalid price to 0
 *  (`Number(nv.prezzo) || 0`); this reproduces that exact existing
 *  convention, not a new one. The Action Plan preview is what must never
 *  silently show PRICE_UNRESOLVED as "0" to the user — that is enforced
 *  upstream in actionPlanner.js's warnings, not here. */
export const buildTreatmentItem = ({ procedureRef, tooth, price }) => ({
  prestazione: procedureRef?.canonicalName || procedureRef?.text,
  dente: tooth?.state === 'known' ? tooth.value : '',
  prezzo: price === PRICE_UNRESOLVED ? 0 : (Number(price) || 0),
  eseguita: false,
  incassata: false,
});

/** Mirrors Piani.jsx's save() for a brand-new plan exactly (same default
 *  field shape, same uid()/today() helpers). */
export const buildNewPlan = ({ pazienteId, titolo, voci }) => ({
  id: uid(),
  pazienteId: Number(pazienteId),
  titolo,
  data: today(),
  voci,
  stato: 'attivo',
  sconto: 0,
  scontoTipo: 'pct',
  scadenzaPagamento: '',
  ortodonzia: null,
});

/** Idempotent "mark completed" — unlike Piani.jsx's toggleEseguita (which
 *  always flips the boolean, on real user request), this only ever moves
 *  an item from not-completed to completed, exactly reproducing that
 *  function's "turning on" branch (dataEsec stamped, incassata preserved).
 *  Calling it again on an already-completed item is a genuine no-op, not a
 *  second toggle — this is what makes repeating the same Poliedron command
 *  safe.
 *
 *  POL-FIN-007: no longer auto-promotes plan.stato to 'concluso' here.
 *  stato is now the accettato/rifiutato/attivo decision alone (it gates
 *  whether the plan counts toward "Da incassare" — get_saldo_piano/
 *  get_saldi_aperti_studio), and "concluso"/"terminato" is a purely
 *  computed display label (every voce eseguita) so completing the last
 *  prestazione of an already-accettato plan can never silently discard
 *  that acceptance. */
export const markTreatmentItemCompleted = (plan, voceIndex) => {
  const voce = plan.voci?.[voceIndex];
  if (!voce) return { plan, changed: false };
  if (voce.eseguita === true) return { plan, changed: false };
  const nuoveVoci = plan.voci.map((v, j) => (j === voceIndex ? { ...v, eseguita: true, dataEsec: today() } : v));
  return { plan: { ...plan, voci: nuoveVoci }, changed: true };
};

/* PRESTAZIONI-ELIMINA (PO 2026-11-11: "Le prestazioni devono aver il tasto per cancellarle").
   The exact rule PianoDrillDown already applied when removing a voce, moved here so the
   patient's «Denti e cure» list uses the same one: totals as in Piani (sconto % or €), paid
   amount = payments of the plan with stato «pagato». Removing never deletes a payment; when
   the new total is below what was already paid the surplus stays as a free deposit on the plan. */
export const planTotals = (voci, sconto, scontoTipo) => {
  const sub = (voci || []).reduce((s, v) => s + Number(v.prezzo), 0);
  const sc = Number(sconto) || 0;
  const scontato = scontoTipo === 'pct' ? sub * (sc / 100) : Math.min(sc, sub);
  return { sub, scontato, finale: Math.max(0, sub - scontato) };
};
export const paidOnPlan = (payments, planId) => (payments || [])
  .filter((payment) => String(payment.pianoId) === String(planId) && String(payment.stato || '').toLowerCase() === 'pagato')
  .reduce((sum, payment) => sum + Number(payment.importo || 0), 0);
export const removeTreatmentItem = (plan, voceIndex) => ({ ...plan, voci: (plan.voci || []).filter((_, i) => i !== voceIndex) });
/* PREVENTIVO-DA-PRESTAZIONI (PO 2026-11-12): the «Modifica» rule Piani already used for a voce
   (name trimmed, tooth trimmed, price as a number, 0 when empty), shared so «Denti e cure» and the
   quote built from selected prestazioni change a voce exactly the same way. Only the given fields
   change; every other field of the voce (eseguita, dataEsec, …) is kept. */
export const updateTreatmentItem = (plan, voceIndex, patch = {}) => {
  const voce = plan?.voci?.[voceIndex];
  if (!voce) return plan;
  let next = { ...voce };
  if (patch.prestazione !== undefined) next.prestazione = String(patch.prestazione).trim();
  if (patch.dente !== undefined) next.dente = String(patch.dente).trim();
  if (patch.prezzo !== undefined) next = conPrezzo(next, Number(patch.prezzo) || 0);
  return { ...plan, voci: plan.voci.map((v, j) => (j === voceIndex ? next : v)) };
};
export const treatmentItemRemovalMessage = (plan, voceIndex, totalePagato) => {
  const vociResidue = (plan.voci || []).filter((_, i) => i !== voceIndex);
  const { finale: nuovoTotale } = planTotals(vociResidue, plan.sconto || 0, plan.scontoTipo || 'pct');
  const eccedenza = Math.max(0, totalePagato - nuovoTotale);
  return eccedenza > 0
    ? `Il piano ha ${fmt(totalePagato)} di pagamenti collegati — rimuovendo questa prestazione il nuovo totale (${fmt(nuovoTotale)}) sarà inferiore a quanto già incassato: ${fmt(eccedenza)} diventerà un acconto libero sul piano. Il pagamento non verrà cancellato. Continuare?`
    : 'Rimuovere questa prestazione dal piano?';
};

/** Every voce marked eseguita — the "terminato"/"concluso" display state,
 *  always derived, never stored back into plan.stato (see
 *  markTreatmentItemCompleted above). */
export const isTreatmentPlanCompleted = (plan) => Array.isArray(plan?.voci) && plan.voci.length > 0 && plan.voci.every((v) => v.eseguita);

/** Later tooth completion (§ "Era il 46"): finds the exact previously-
 *  incomplete item (same patient/procedure, tooth still unknown) so it can
 *  be updated in place instead of a new item being created — the "later
 *  completion updates the existing item, never a duplicate" requirement. */
export const findIncompleteItemToComplete = (plans, patientId, procedureNormalizedText) => {
  for (const plan of plans || []) {
    if (String(plan.pazienteId) !== String(patientId)) continue;
    const index = (plan.voci || []).findIndex((v) => normalizza(v.prestazione) === procedureNormalizedText && !v.dente);
    if (index >= 0) return { plan, voceIndex: index };
  }
  return null;
};

export const setItemTooth = (plan, voceIndex, toothValue) => {
  const voce = plan.voci?.[voceIndex];
  if (!voce) return { plan, changed: false };
  if (voce.dente === toothValue) return { plan, changed: false };
  const nuoveVoci = plan.voci.map((v, j) => (j === voceIndex ? { ...v, dente: toothValue } : v));
  return { plan: { ...plan, voci: nuoveVoci }, changed: true };
};

// --- I/O (real writes go through here only) -------------------------------

/** Fresh, patient-scoped read — used both as the pre-write idempotency
 *  re-check (TOCTOU safety: never trust the preview's snapshot at write
 *  time) and as the post-write verification source. */
export async function loadPatientPlans(db, patientId) {
  const all = await db.getAll(TREATMENT_PLAN_KEY);
  return (all || []).filter((p) => String(p.pazienteId) === String(patientId));
}

export async function createPlan(db, planPayload) {
  return db.insert(TREATMENT_PLAN_KEY, planPayload);
}

export async function updatePlan(db, id, planPayload) {
  await db.update(TREATMENT_PLAN_KEY, id, planPayload);
  return db.getById(TREATMENT_PLAN_KEY, id);
}

export async function getPlanById(db, id) {
  return db.getById(TREATMENT_PLAN_KEY, id);
}
