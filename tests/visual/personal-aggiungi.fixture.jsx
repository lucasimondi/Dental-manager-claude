// Synthetic-only fixture (DOCUMENTI-NUOVO passo 3): «Aggiungi un documento» in two steps, «Nuovo» frame (Pastello).
// The network is answered by the test; the session below is fake and never leaves the browser except to the mocked routes.
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../personal/src/personal.css';
import '../../personal/src/pro.css';
import '../../personal/src/pastello.css';
import { applicaCornice, leggiCornice } from '../../personal/src/lib/cornice.js';
import { ARCHIVIO_STORAGE_KEY } from '../../personal/src/lib/archivioConfig.js';
import { PaginaAggiungiDocumento } from '../../personal/src/sezioni/documenti/AggiungiDocumento.jsx';
applicaCornice(document.documentElement, leggiCornice());
const tra = Math.floor(Date.now() / 1000) + 86400;
localStorage.setItem(ARCHIVIO_STORAGE_KEY, JSON.stringify({ access_token: 'token-finto', refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: tra, user: { id: 'u-prova', email: 'prova@example.invalid' } }));
window.aggTest = { sostituiti: [], messaggi: [] };
const ctx = {
  apri: () => {}, aggiorna: () => {}, mostra: (m) => window.aggTest.messaggi.push(m), versione: 0,
  impostazioni: { persone: ['Anna Prova', 'Bruno Prova'], categorie: [], sezioni: [] },
  fascicoli: [{ codice: 'utenze', nome: 'Utenze', n: 1200 }, { codice: 'casa', nome: 'Casa', n: 48 }, { codice: 'clinico_pazienti', nome: 'Clinico pazienti', n: 900 }],
};
const persona = new URLSearchParams(location.search).get('persona');
const sostituisci = (p) => window.aggTest.sostituiti.push({ ...p, ...(p.files ? { files: p.files.map((f) => f.name) } : {}), ...(p.file ? { file: p.file.name } : {}) });
createRoot(document.getElementById('root')).render(
  <div className="pp-app pp-barra-nuova"><main className="pp-contenuto">
    <PaginaAggiungiDocumento ctx={ctx} sostituisci={sostituisci} opzioni={persona ? { persona, fascicolo: 'identita', portafoglio: true } : {}} />
  </main></div>,
);
