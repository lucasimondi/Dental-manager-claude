// Synthetic-only fixture (DOCUMENTI-NUOVO + IDENTITA-NUOVA): Documenti Home and the Identità page with the
// «Nuovo» frame (Pastello). The network is answered by the test.
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../personal/src/personal.css';
import '../../personal/src/pro.css';
import '../../personal/src/pastello.css';
import { applicaCornice, leggiCornice } from '../../personal/src/lib/cornice.js';
import { IMPOSTAZIONI_PREDEFINITE } from '../../personal/src/lib/impostazioni.js';
import { VistaDocumenti } from '../../personal/src/sezioni/documenti/Documenti.jsx';
import { PaginaIdentita } from '../../personal/src/sezioni/documenti/Identita.jsx';
applicaCornice(document.documentElement, leggiCornice());
window.docTest = { aperti: [], aggiunti: [], messaggi: [] };
const ctx = {
  esegui: async (fn) => fn(), apri: (p) => window.docTest.aperti.push(p), aggiungi: (id) => window.docTest.aggiunti.push(id),
  aggiorna: () => {}, mostra: (m) => window.docTest.messaggi.push(m), versione: 0, sotto: null,
  impostazioni: { persone: ['Anna Prova', 'Bruno Prova'], categorie: IMPOSTAZIONI_PREDEFINITE.categorie, sezioni: [] },
  fascicoli: [{ codice: 'utenze', n: 1200 }, { codice: 'casa', n: 48 }, { codice: 'clinico_pazienti', n: 900 }],
};
const pagina = new URLSearchParams(location.search).get('pagina');
createRoot(document.getElementById('root')).render(
  <div className="pp-app pp-barra-nuova"><main className="pp-contenuto">
    {pagina === 'identita' ? <PaginaIdentita ctx={ctx} /> : <VistaDocumenti ctx={ctx} />}
  </main></div>,
);
