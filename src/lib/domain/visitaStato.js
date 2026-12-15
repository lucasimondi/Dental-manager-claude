import { markTreatmentItemCompleted } from './treatmentPlanService.js';

// SCHEDA-VISITA-RITOCCHI (PO 2026-12-15): un tocco sulla cura del piano fa avanzare lo stato:
// da fare → in corso → fatta oggi → di nuovo da fare (per correggere un errore).
// «In corso» = voce.stato 'in_corso' (già riconosciuto da mapLegacyTreatmentStatus);
// «fatta» = markTreatmentItemCompleted (eseguita + data di oggi), la stessa regola di Piani.
export function prossimoStatoVoce(plan, index) {
  const voce = plan.voci?.[index];
  if (!voce) return plan;
  const { stato, ...resto } = voce;
  if (voce.eseguita) { const { dataEsec, ...daFare } = resto; return { ...plan, voci: plan.voci.map((v, j) => (j === index ? { ...daFare, eseguita: false } : v)) }; }
  if (String(stato || '').toLowerCase().replace(' ', '_') === 'in_corso') return markTreatmentItemCompleted({ ...plan, voci: plan.voci.map((v, j) => (j === index ? resto : v)) }, index).plan;
  return { ...plan, voci: plan.voci.map((v, j) => (j === index ? { ...v, stato: 'in_corso' } : v)) };
}
