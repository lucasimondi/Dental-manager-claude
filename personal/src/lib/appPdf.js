// PDF-APP (PO 2026-11-25: «Scan deve essere Scan e gestore deve essere gestore»; 2026-12-07: «Il gestore PDF
// lo dobbiamo separare da Scan, ma in realtà poi possono essere richiamati dalle rispettive app in app»).
// «Poliedron PDF» è la stessa app Personal aperta su /poliedron/pdf/ (o /pdf/ sul dominio personale): manifest,
// nome e icona propri, si installa sulla Home e riceve i PDF da «Condividi» (Android) e «Apri con» (computer,
// e nell'APK «Poliedra PDF»). Stesso accesso di Personal (sessione condivisa sullo stesso indirizzo).
export const PDF_MANIFEST = '/pdf.webmanifest';
export const PDF_TITOLO = 'Poliedron PDF';

export function ePdfApp(path = globalThis.location?.pathname || '') {
  return /^\/(poliedron\/)?pdf(\/|$)/.test(path);
}

// Indirizzo dell'app PDF visto da Personal o da Scan (stesso dominio, stessa base).
export function indirizzoPdf(location = globalThis.location) {
  return location?.hostname === 'personal.poliedrasoft.it' ? '/pdf/' : '/poliedron/pdf/';
}

// ?strumento=firma|compila|pagine|comprimi|unisci (scorciatoie del manifest) apre subito lo strumento. Letto una volta.
const STRUMENTI = new Set(['apri', 'firma', 'compila', 'modifica', 'pagine', 'comprimi', 'unisci', 'scanner']);
export function strumentoPdfDaIndirizzo(win = globalThis) {
  const url = new URL(win.location.href), s = url.searchParams.get('strumento');
  if (!s) return null;
  url.searchParams.delete('strumento'); win.history.replaceState(null, '', url);
  return STRUMENTI.has(s) ? s : null;
}

// Nome, icona e manifest dell'app PDF sulla pagina (Android legge il manifest, iOS titolo e icona).
export function identitaPdf(doc = globalThis.document, location = globalThis.location) {
  const manifest = location?.hostname === 'personal.poliedrasoft.it' ? '/pdf-dominio.webmanifest' : PDF_MANIFEST;
  const imposta = (sel, attr, valore) => { const el = doc.querySelector(sel); if (el) el.setAttribute(attr, valore); };
  imposta('link[rel="manifest"]', 'href', manifest);
  imposta('link[rel="apple-touch-icon"]', 'href', '/pdf-180.png');
  imposta('link[rel="icon"]', 'href', '/pdf-192.png');
  imposta('meta[name="apple-mobile-web-app-title"]', 'content', 'PDF');
  doc.title = PDF_TITOLO;
}

// Dalla Home dell'app PDF allo strumento: le pagine sono quelle di Personal (gestore PDF) e di Scan (scanner),
// aperte dentro l'app («in app»), senza cambiare indirizzo.
export function apriStrumentoPdf(id, { apri, vai }) {
  if (id === 'apri') apri({ tipo: 'pdf' });
  else if (id === 'firma' || id === 'compila' || id === 'modifica' || id === 'comprimi' || id === 'pagine') apri({ tipo: 'pdfStrumento', strumento: id });
  else if (id === 'unisci') apri({ tipo: 'scanner' }); // foto e PDF in un PDF solo (stessa pagina di Scan)
  else if (id === 'scanner') apri({ tipo: 'scanner', fotocamera: true }); // Scan richiamato dentro l'app PDF
  else if (id === 'testo') apri({ tipo: 'testo' });
  else if (id === 'archivio') vai('documenti');
  else if (id === 'personali') vai('personali');
}
