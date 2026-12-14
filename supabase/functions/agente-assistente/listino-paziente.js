// LISTINI-CONVENZIONI: listino prezzi per un paziente (convenzione, es. Argonauti) letto dal database.
// Senza paziente o senza listino associato = listino base. Se il listino del paziente non si legge
// torna un errore: mai un prezzo base al posto di quello convenzionato senza dirlo.
import { pricelistPerPaziente } from '../_shared/listiniCore.js';

export async function listinoPaziente(supabase, studioId, pazienteId, colonne = 'id, cat, cod, nome, prezzo') {
  const { data: righe, error } = await supabase.from('pricelist').select(colonne).eq('studio_id', studioId);
  if (error) return { error };
  const base = righe || [];
  if (pazienteId === null || pazienteId === undefined || pazienteId === '') return { righe: base, listino: null };
  const { data: paz, error: e1 } = await supabase.from('patients').select('listino_id').eq('id', pazienteId).eq('studio_id', studioId).maybeSingle();
  if (e1) return { error: e1 };
  if (!paz?.listino_id) return { righe: base, listino: null };
  const { data: l, error: e2 } = await supabase.from('listini').select('id, nome, prezzi, voci_extra').eq('id', paz.listino_id).eq('studio_id', studioId).maybeSingle();
  if (e2 || !l) return { error: e2 || new Error('Listino del paziente non leggibile') };
  return { righe: pricelistPerPaziente(base, { listino_id: l.id }, [l]), listino: l.nome };
}
