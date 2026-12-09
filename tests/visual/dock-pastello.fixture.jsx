// TELEFONO-PASTELLO + NAV-TELEFONO: il vero dock del telefono nei due modi («barra» e «gemma»), dati finti, nessuna rete.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles.css';
import '../../src/styles/designTokens.css';
import '../../src/components/PremiumVisualSystem.css';
import '../../src/components/TelefonoPastello.css';
import PoliedronMobileDock, { mobileDockItems } from '../../src/components/poliedron/PoliedronMobileDock.jsx';
import PoliedronSezioni from '../../src/components/poliedron/PoliedronSezioni.jsx';
import { NAVIGATION_INDEX } from '../../src/lib/poliedron/navigationIndex.js';
const q = new URLSearchParams(location.search);
if (q.get('tema') === 'dark') document.documentElement.dataset.theme = 'dark';
const modo = q.get('modo') === 'gemma' ? 'gemma' : 'barra';
document.body.classList.add(`pol-nav-${modo}`);
const righe = Array.from({ length: 14 }, (_, i) => `Paziente di prova ${i + 1}`);
const principali = mobileDockItems({ archivio: true }).filter((v) => v.id !== '__poliedron__');
const sezioni = { principali, altre: NAVIGATION_INDEX.filter((v) => !principali.some((p) => p.id === v.id)) };
function Fixture() {
  const [page, setPage] = useState(q.get('pagina') || 'studio');
  return <div style={{ minHeight: '100vh', padding: '16px 16px 110px', boxSizing: 'border-box', background: 'linear-gradient(180deg,#f3ecff,#fbf6f4)', fontFamily: 'system-ui' }}>
    <h1 style={{ margin: '0 0 12px', fontSize: 28 }}>Pazienti</h1>
    {righe.map((r) => <div key={r} style={{ padding: '14px 12px', marginBottom: 6, borderRadius: 12, background: '#fff' }}>{r}</div>)}
    {q.get('sezioni') && <div data-testid="pannello" style={{ position: 'fixed', inset: 0, zIndex: 1301, background: '#fff', padding: 14, overflow: 'auto' }}><PoliedronSezioni sezioni={sezioni} onApri={(id) => { document.body.dataset.aperta = id; }} /></div>}
    <PoliedronMobileDock page={page} setPage={setPage} open={false} onToggle={() => {}} panelId="p" positionLocked={false} archivio modo={modo} />
  </div>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
