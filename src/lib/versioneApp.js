// AGGIORNAMENTO-AVVISO (PO 2026-12-08 «continuo a vedere il vecchio, devi fare come prima che quando c'è
// un aggiornamento mandi la notifica da cliccare»). L'avviso dipendeva solo dal service worker, che a volte
// tarda (scarica tutta l'app prima di attivarsi) o non scatta per una scheda rimasta aperta. Qui un controllo
// indipendente: si chiede al sito quale «main-<hash>.js» pubblica adesso e lo si confronta con quello che
// questa pagina ha caricato. Diversi = c'è una versione nuova.

const MAIN = /\/assets\/main-[\w-]+\.js/;

/** Il file principale caricato da questa pagina, es. «/assets/main-CqcLvSBQ.js»; null in sviluppo. */
export function versioneCaricata(doc = typeof document !== 'undefined' ? document : null) {
  const script = doc?.querySelector?.('script[type="module"][src*="/assets/main-"]');
  return script ? (script.getAttribute('src').match(MAIN)?.[0] || null) : null;
}

/** Il file principale che il sito pubblica adesso; null se non si sa (offline, errore). */
export async function versioneOnline(fetchFn = fetch, base = '/') {
  try {
    // «?v=» evita sia la cache del browser sia quella del service worker (che risponde solo a «/» esatto).
    const risposta = await fetchFn(`${base}?v=${Date.now()}`, { cache: 'no-store', credentials: 'same-origin' });
    if (!risposta.ok) return null;
    return (await risposta.text()).match(MAIN)?.[0] || null;
  } catch {
    return null;
  }
}

/** true se il sito pubblica una versione diversa da quella aperta. Mai true se una delle due non si sa. */
export async function ceVersioneNuova({ caricata = versioneCaricata(), fetchFn = fetch, base = '/' } = {}) {
  if (!caricata) return false;
  const online = await versioneOnline(fetchFn, base);
  return Boolean(online) && online !== caricata;
}

/**
 * Carica sicuramente la versione nuova: toglie il service worker vecchio (che servirebbe ancora la pagina
 * vecchia dalla sua cache) e ricarica dalla rete. All'avvio l'app registra di nuovo il service worker,
 * che scarica la versione nuova per il fuori linea.
 */
export async function caricaVersioneNuova({ win = typeof window !== 'undefined' ? window : null } = {}) {
  try {
    // Solo quello dello Studio (scope «/»): Personal ha il suo in /personal/ con le notifiche push, che restano.
    const radice = `${win.location.origin}/`;
    const registrazione = await win.navigator?.serviceWorker?.getRegistration?.('/');
    if (registrazione && registrazione.scope === radice) await registrazione.unregister().catch(() => false);
  } catch { /* nessun service worker: basta ricaricare */ }
  win?.location?.reload();
}
