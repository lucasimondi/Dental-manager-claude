// LA-MIA-VISTA (PO 2026-12-13): ognuno guarda l'agenda a modo suo. Stessa agenda dello studio
// (appuntamenti, impegni, orari, etichette condivisi), ma per account:
//  - lineaSottile: gli appuntamenti beauty (regole dello studio, es. Amira · poltrona estetica) come linea
//    lilla sottile nell'agenda generale; spenta = blocchi normali;
//  - beautyNascosto: il tasto «Beauty» li toglie dall'agenda generale (linee o blocchi);
//  - operatoriRapidi: quali operatori compaiono tra le viste rapide (null = tutti);
//  - apertura: 'ultimi' riapre con gli ultimi filtri usati, 'tutti' parte sempre da tutto lo studio;
//  - ultimiFiltri: { operatore, poltrona } ('tutti' o id).
// Salvato in public.agenda_viste_utente (una riga per account, RLS: solo la propria). Uguale su telefono
// e computer. Se la tabella non risponde, l'agenda funziona con i valori di partenza.

const CHIAVE_BEAUTY_LOCALE = 'poliedra_agenda_beauty_nascosto'; // scelta per dispositivo di prima (#405)
export const EVENTO_VISTA = 'poliedra:vista-agenda';

const idFiltro = (v) => (v === null || v === undefined || v === '' || v === 'tutti' ? 'tutti' : String(v));

function beautyLocale(storage) {
  try { return storage?.getItem(CHIAVE_BEAUTY_LOCALE) === '1'; } catch { return false; }
}

export function normalizzaVista(raw, { storage = globalThis.localStorage } = {}) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rapidi = Array.isArray(r.operatoriRapidi) ? [...new Set(r.operatoriRapidi.map(String).filter(Boolean))].slice(0, 50) : null;
  return {
    lineaSottile: r.lineaSottile === true,
    beautyNascosto: typeof r.beautyNascosto === 'boolean' ? r.beautyNascosto : beautyLocale(storage),
    operatoriRapidi: rapidi,
    apertura: r.apertura === 'tutti' ? 'tutti' : 'ultimi',
    ultimiFiltri: { operatore: idFiltro(r.ultimiFiltri?.operatore), poltrona: idFiltro(r.ultimiFiltri?.poltrona) },
  };
}

// Filtri con cui si apre l'agenda.
export const filtriIniziali = (vista) => (vista?.apertura === 'tutti' ? { operatore: 'tutti', poltrona: 'tutti' } : { ...normalizzaVista(vista).ultimiFiltri });

// Operatori mostrati come viste rapide: quelli scelti (null = tutti), più quello filtrato ora.
export function operatoriVisibili(operatori, vista, filtroOperatore = 'tutti') {
  const scelti = vista?.operatoriRapidi;
  if (!Array.isArray(scelti)) return operatori;
  return operatori.filter((o) => scelti.includes(String(o.id)) || String(o.id) === String(filtroOperatore));
}

let cache = null;

export async function leggiVista(db) {
  try {
    const { data, error } = await db.from('agenda_viste_utente').select('vista').maybeSingle();
    if (error) return cache || normalizzaVista(null);
    cache = normalizzaVista(data?.vista);
    return cache;
  } catch { return cache || normalizzaVista(null); }
}

// Salva la vista intera (normalizzata) e avvisa le altre parti aperte dell'app.
export async function salvaVista(db, vista) {
  const pulita = normalizzaVista(vista);
  cache = pulita;
  try { globalThis.dispatchEvent?.(new CustomEvent(EVENTO_VISTA, { detail: pulita })); } catch { /* ambiente senza eventi */ }
  try {
    const { data: { session } = {} } = await db.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return false;
    const { error } = await db.from('agenda_viste_utente').upsert({ user_id: userId, vista: pulita, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    return !error;
  } catch { return false; }
}
