// TELEFONO-PASTELLO: il vero dock del telefono su una pagina chiara; nessuna rete.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles.css';
import '../../src/styles/designTokens.css';
import '../../src/components/PremiumVisualSystem.css';
import '../../src/components/TelefonoPastello.css';
import PoliedronMobileDock from '../../src/components/poliedron/PoliedronMobileDock.jsx';
if (new URLSearchParams(location.search).get('tema') === 'dark') document.documentElement.dataset.theme = 'dark';
function Fixture() {
  const [page, setPage] = useState('studio');
  return <div style={{ minHeight: '100vh', background: 'var(--pol-bg, linear-gradient(180deg,#f3ecff,#fbf6f4))' }}>
    <PoliedronMobileDock page={page} setPage={setPage} open={false} onToggle={() => {}} panelId="p" positionLocked />
  </div>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
