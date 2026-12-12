/* PO 2026-12-12 «Devo avere la possibilità di modificare i pagamenti … deve
   esserci tastino per cancellare pagamenti»: edit / delete of a registered
   patient payment from the patient card. Pure helpers: the card passes the
   result to the synced setPayments (App.jsx makeSyncSetter), which writes
   the changed row with DB.update and the missing row with DB.remove. */

export const METODI_PAGAMENTO = ['Contanti', 'Carta', 'Bonifico', 'POS', 'Assegno'];
export const STATI_PAGAMENTO = [['pagato', 'Pagato'], ['acconto', 'Acconto'], ['sospeso', 'Sospeso']];

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

export function bozzaDaPagamento(p) {
  return {
    importo: p?.importo == null ? '' : String(p.importo),
    data: p?.data || '',
    metodo: p?.metodo || 'Contanti',
    stato: p?.stato || 'pagato',
    nota: p?.nota || '',
    pianoId: p?.pianoId == null || p.pianoId === '' ? '' : String(p.pianoId),
  };
}

/** Returns { ok: true, patch } or { ok: false, errore }. */
export function validaModificaPagamento(bozza) {
  const importo = Number(String(bozza?.importo ?? '').replace(',', '.'));
  if (!Number.isFinite(importo) || importo <= 0) return { ok: false, errore: 'Scrivi un importo maggiore di zero.' };
  const data = String(bozza?.data || '');
  if (!DATA_RE.test(data) || Number.isNaN(Date.parse(`${data}T00:00:00Z`))) return { ok: false, errore: 'Scegli una data valida.' };
  const stato = STATI_PAGAMENTO.some(([v]) => v === bozza?.stato) ? bozza.stato : 'pagato';
  const metodo = String(bozza?.metodo || '').trim() || 'Contanti';
  const pianoId = bozza?.pianoId === '' || bozza?.pianoId == null ? null : Number(bozza.pianoId);
  return {
    ok: true,
    patch: { importo: Math.round(importo * 100) / 100, data, metodo, stato, nota: String(bozza?.nota || '').trim(), pianoId: Number.isFinite(pianoId) ? pianoId : null },
  };
}

export const applicaModificaPagamento = (rows, id, patch) =>
  (rows || []).map((row) => (String(row.id) === String(id) ? { ...row, ...patch } : row));

export const rimuoviPagamento = (rows, id) => (rows || []).filter((row) => String(row.id) !== String(id));
