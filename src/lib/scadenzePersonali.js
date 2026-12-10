// AGENDA-UNICA (PO 2026-11-08: "le scadenze dell'archivio personale compaiono nell'agenda").
// Sul telefono l'agenda di Studio è l'unica agenda: qui legge le scadenze personali (bollette,
// pagamenti, documenti in scadenza) dall'archivio personale, che è un progetto Supabase separato.
// - Nessun nuovo accesso: usa la sessione dell'archivio già salvata da Personal nello stesso indirizzo.
//   Senza sessione non legge nulla (l'archivio si collega una volta aprendo Personal).
// - Client proprio senza lettura dell'indirizzo (detectSessionInUrl: false), così i link di accesso
//   o di recupero password dello studio non vengono mai presi dall'archivio.
// - Sola lettura; nessun contenuto clinico (le scadenze escludono i documenti clinici dei pazienti).
let client = null;
// Esportato per ACQUISISCI-UNICO: lo stesso client (stessa sessione già salvata da Personal) serve ad archiviare nel personale.
export async function archivio() {
  if (client) return client;
  const [{ createClient }, cfg] = await Promise.all([import('@supabase/supabase-js'), import('../../personal/src/lib/archivioConfig.js')]);
  client = createClient(cfg.ARCHIVIO_URL, cfg.ARCHIVIO_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: cfg.ARCHIVIO_STORAGE_KEY, detectSessionInUrl: false },
  });
  return client;
}

/** { collegato, scadenze, bimbe } — scadenze: { id, data, descrizione, importo, completata }; bimbe (BIMBE-SCUOLA):
 *  { id, data, ora, titolo, colore } dagli impegni delle schede di Bimbe. Mai un errore verso l'agenda. */
export async function leggiScadenzePersonali() {
  try {
    const db = await archivio();
    const { data } = await db.auth.getSession();
    if (!data?.session) return { collegato: false, scadenze: [], bimbe: [] };
    const [{ scadenzeAgenda }, { caricaCose }, { impegniPerAgenda }] = await Promise.all([
      import('../../personal/src/lib/archivio.js'), import('../../personal/src/lib/mieCose.js'), import('../../personal/src/lib/bimbeScuola.js'),
    ]);
    const [righe, schede] = await Promise.all([scadenzeAgenda(db), caricaCose(db, 'bimbe').catch(() => [])]);
    return { collegato: true, scadenze: (righe || []).filter((s) => s?.data && !s.completata), bimbe: impegniPerAgenda(schede || []) };
  } catch {
    return { collegato: false, scadenze: [], bimbe: [] };
  }
}

/** BIMBE-SCUOLA: gli impegni delle bimbe di un giorno, come pillole flottanti col colore della bimba. */
export function impegniBimbeDelGiorno(impegni = [], giorno, apri) {
  return impegni.filter((x) => x.data === giorno).map((x) => ({ id: x.id, title: x.titolo, color: x.colore, onOpen: () => apri(x) }));
}

/** Le scadenze di un giorno, già nella forma degli impegni del giorno flottanti. */
export function scadenzeDelGiorno(scadenze, giorno, apri) {
  return scadenze.filter((s) => s.data === giorno).map((s) => ({
    id: `scadenza-${s.id}`,
    title: `€ ${s.descrizione || 'Scadenza'}`,
    color: '#b45309',
    onOpen: () => apri(s),
  }));
}
