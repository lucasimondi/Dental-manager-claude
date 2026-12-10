// Synthetic-only fixture (CORNICE-PERSONAL): phone Home (Oggi), Vita and the new bar with the gem sheet.
// Same shell classes as App.jsx (pp-app pp-barra-nuova); the network is answered by the test.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../personal/src/personal.css';
import '../../personal/src/pro.css';
import '../../personal/src/personale.css';
import '../../personal/src/pastello.css';
import { applicaCornice, leggiCornice, useCornice } from '../../personal/src/lib/cornice.js';
import { CorniceTelefono } from '../../personal/src/BarraTelefono.jsx';
import { VistaPersonale } from '../../personal/src/sezioni/altro/Personale.jsx';
import { VistaVita } from '../../personal/src/sezioni/vita/Vita.jsx';
applicaCornice(document.documentElement, leggiCornice());
window.corniceTest = { vai: [], aperti: [], aggiungi: [], chat: null, tutte: 0 };
function App() {
  const [vista, setVista] = useState(new URLSearchParams(location.search).get('vista') || 'altro');
  const { barraNuova } = useCornice();
  const vai = (v, s) => { window.corniceTest.vai.push([v, s || null]); if (v === 'altro' || v === 'vita') setVista(v); };
  const ctx = {
    esegui: async (fn) => fn(), aggiorna: () => {}, mostra: () => {}, versione: 0, sotto: null, fascicoli: [], impostazioni: {},
    vai, apri: (p) => window.corniceTest.aperti.push(p.tipo), apriAggiungi: () => {}, pagato: () => {},
  };
  return (
    <div className={`pp-app pp-vista-${vista}${barraNuova ? ' pp-barra-nuova' : ''}`}>
      <main className="pp-contenuto">{vista === 'vita' ? <VistaVita ctx={ctx} /> : <VistaPersonale ctx={ctx} />}</main>
      {barraNuova && <CorniceTelefono vista={vista} conteggi={{ urgenti: 2 }} vai={vai}
        aggiungi={(id) => window.corniceTest.aggiungi.push(id)} onTutte={() => { window.corniceTest.tutte += 1; }}
        setChat={(f) => { window.corniceTest.chat = f({ messaggi: [] }); }} />}
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
