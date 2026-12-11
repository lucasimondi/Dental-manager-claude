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
import { PaginaTessera } from '../../personal/src/sezioni/documenti/Tessera.jsx';
import { impostaToken } from '../../personal/src/lib/miniature.js';
import { archivioDb } from '../../personal/src/lib/supabasePersonal.js';
// Sessione finta: le miniature e i file arrivano dallo script, risposto dal test.
impostaToken(async () => 't');
archivioDb.auth.getSession = async () => ({ data: { session: { access_token: 't' } }, error: null });
applicaCornice(document.documentElement, leggiCornice());
window.docTest = { aperti: [], aggiunti: [], messaggi: [], chiusa: 0, sostituite: [] };
const ctx = {
  esegui: async (fn) => fn(), apri: (p) => window.docTest.aperti.push(p), aggiungi: (id) => window.docTest.aggiunti.push(id),
  aggiorna: () => {}, mostra: (m, azione) => { window.docTest.messaggi.push(m); window.docTest.azione = azione || null; }, versione: 0, sotto: null,
  impostazioni: { persone: ['Anna Prova', 'Bruno Prova'], categorie: IMPOSTAZIONI_PREDEFINITE.categorie, sezioni: [] },
  fascicoli: [{ codice: 'utenze', n: 1200 }, { codice: 'casa', n: 48 }, { codice: 'clinico_pazienti', n: 900 }],
};
const qs = new URLSearchParams(location.search);
const pagina = qs.get('pagina');
const vista = () => {
  if (pagina === 'identita') return <PaginaIdentita ctx={ctx} />;
  if (pagina === 'scheda') return <PaginaTessera id={qs.get('id')} ctx={ctx} chiudi={() => { window.docTest.chiusa += 1; }} sostituisci={(p) => window.docTest.sostituite.push(p)} />;
  return <VistaDocumenti ctx={ctx} />;
};
createRoot(document.getElementById('root')).render(
  <div className="pp-app pp-barra-nuova"><main className="pp-contenuto">
    {vista()}
  </main></div>,
);
