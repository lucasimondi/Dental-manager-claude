// Synthetic-only fixture (PO 2026-11-30): a Google Doc opened full in a maximised window on the phone.
// The window stops above the dock (like .pf-desktop); the viewer must fit inside it and show the preview.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../personal/src/personal.css';
import '../../personal/src/barra.css';
import { archivioDb } from '../../personal/src/lib/supabasePersonal.js';
import { FinestraCtx } from '../../personal/src/lib/portale.js';
import { DocumentoIntero } from '../../personal/src/sezioni/documenti/DocumentoIntero.jsx';
archivioDb.auth.getSession = async () => ({ data: { session: { access_token: 't' } } }); // fake session, no network
const tipo = new URLSearchParams(location.search).get('tipo') || 'google';
const DOC = tipo === 'word'
  ? { id: 'd2', titolo: 'Lettera di prova', mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', nome_file_originale: 'lettera.docx', drive_file_id: 'f2-abcdefghij', drive_url: 'https://drive.google.com/x' }
  : { id: 'd1', titolo: 'Curriculum di prova – Università di prova', mime_type: 'application/vnd.google-apps.document', nome_file_originale: 'CV_prova', drive_file_id: 'f1-abcdefghij', drive_url: 'https://drive.google.com/x' };
window.pdfTest = { aperte: [], messaggi: [], chiusi: 0 };
const ctx = { apri: (x) => window.pdfTest.aperte.push(x), aggiorna: () => {}, mostra: (m) => window.pdfTest.messaggi.push(m) };
function App() {
  const [corpo, setCorpo] = useState(null);
  return <div className="pp-app">
    <div className="pf-desktop"><section className="pf-finestra pf-ingrandita pf-attiva" style={{ left: 0, top: 0, right: 0, bottom: 0 }}>
      <div className="pf-titolo"><span className="pf-nome">Documento</span><div className="pf-comandi"><button className="pf-comando">x</button></div></div>
      <div className="pf-corpo" ref={setCorpo}>{corpo && <FinestraCtx.Provider value={{ chiave: 'w1', corpo }}>
        <DocumentoIntero doc={DOC} ctx={ctx} onChiudi={() => { window.pdfTest.chiusi += 1; }} onInfo={() => {}} mostra={ctx.mostra} />
      </FinestraCtx.Provider>}</div>
    </section></div>
    <nav className="dock-finto" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, height: 'var(--pp-dock)', background: '#ddd', zIndex: 50 }} />
  </div>;
}
createRoot(document.getElementById('root')).render(<App />);
