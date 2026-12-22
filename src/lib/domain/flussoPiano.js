// PREVENTIVO-TRE-TOCCHI (PO 2026-12-21): «il workflow preventivo e piano di cura deve essere rivisto
// perché troppo macchinoso». Un piano ha sempre UN prossimo passo, ricavato da quello che è già
// salvato (stato del piano, voci eseguite, preventivi archiviati): nessuno stato nuovo nel database.
import { confrontaPreventivo } from './preventivoValidita.js';
import { preventivoUguale } from './pianoDalDente.js';
import { isTreatmentPlanCompleted } from './treatmentPlanService.js';

const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const chiave = (v) => `${norm(v?.prestazione)}|${String(v?.dente ?? '').trim()}|${Math.round((Number(v?.prezzo) || 0) * 100)}`;
const pazienteDi = (p) => String(p?.pazienteId ?? p?.paziente_id ?? '');

export const PASSI = {
  vuoto: { nome: 'Senza prestazioni' },
  da_inviare: { nome: 'Da inviare', azione: 'Invia preventivo' },
  da_rifare: { nome: 'Da rifare', azione: 'Invia aggiornato' },
  in_attesa: { nome: 'In attesa', azione: 'Ha accettato' },
  da_iniziare: { nome: 'Da iniziare', azione: 'Prenota' },
  in_corso: { nome: 'In corso', azione: 'Prenota' },
  concluso: { nome: 'Concluso' },
  standby: { nome: 'Standby' },
  rifiutato: { nome: 'Non accettato' },
};

/** Un preventivo può riunire voci di più piani dello stesso paziente ma è collegato a uno solo:
 *  le voci che stanno, identiche, negli altri piani non lo rendono «non più valido». */
export function validitaPreventivo(snapshot, piano, plans = []) {
  if (!piano) return confrontaPreventivo(snapshot, piano);
  const conta = new Map();
  for (const v of piano.voci || []) conta.set(chiave(v), (conta.get(chiave(v)) || 0) + 1);
  const altrove = (plans || []).filter((p) => String(p.id) !== String(piano.id) && pazienteDi(p) === pazienteDi(piano)).flatMap((p) => p.voci || []);
  const prese = [];
  for (const voce of snapshot?.voci || []) {
    const k = chiave(voce), n = conta.get(k) || 0;
    if (n > 0) { conta.set(k, n - 1); continue; }
    const i = altrove.findIndex((v) => chiave(v) === k);
    if (i >= 0) prese.push(...altrove.splice(i, 1));
  }
  if (!prese.length) return confrontaPreventivo(snapshot, piano);
  // Documento di più piani: ha il suo sconto, quello del piano non c'entra.
  return confrontaPreventivo(snapshot, { ...piano, voci: [...(piano.voci || []), ...prese], sconto: snapshot?.sconto, scontoTipo: snapshot?.scontoTipo ?? snapshot?.sconto_tipo });
}

const piuRecente = (a, b) => String(b.created_at || b.data || '').localeCompare(String(a.created_at || a.data || ''));
const delPiano = (preventivi, piano) => (preventivi || []).filter((q) => !q.archiviato && String(q.piano_id) === String(piano?.id)).sort(piuRecente);

/** Il preventivo già pronto identico al piano com'è adesso: si rimanda quello, senza doppioni. */
export const preventivoIdentico = (preventivi, piano) => preventivoUguale(preventivi, piano);

/** { id, nome, azione, preventivo } — `preventivo` è l'ultimo preparato che conta per questo passo. */
export function passoPiano(piano, preventivi = [], plans = []) {
  const passo = (id, preventivo = null) => ({ id, ...PASSI[id], preventivo });
  const stato = String(piano?.stato || 'attivo').toLowerCase(), voci = piano?.voci || [];
  if (stato === 'rifiutato') return passo('rifiutato');
  if (['standby', 'annullato', 'archiviato'].includes(stato)) return passo('standby');
  if (!voci.length) return passo('vuoto');
  if (stato === 'concluso' || isTreatmentPlanCompleted(piano)) return passo('concluso');
  const emessi = delPiano(preventivi, piano);
  const valido = emessi.find((q) => validitaPreventivo(q.plan_snapshot, piano, plans).valido) || null;
  if (stato === 'accettato') return passo(voci.some((v) => v.eseguita) ? 'in_corso' : 'da_iniziare', emessi.find((q) => q.accettato_il) || valido);
  if (valido) return passo('in_attesa', valido);
  return emessi.length ? passo('da_rifare', emessi[0]) : passo('da_inviare');
}

/** Quale preventivo ha accettato il paziente: l'ultimo ancora valido, se c'è. */
export const preventivoDaAccettare = (preventivi, piano, plans = []) => delPiano(preventivi, piano).find((q) => validitaPreventivo(q.plan_snapshot, piano, plans).valido) || null;

export const accettaPiano = (plans, id) => (plans || []).map((p) => (String(p.id) === String(id) ? { ...p, stato: 'accettato' } : p));
