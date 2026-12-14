// DA-PRENDERE: the real DaPrendere section; synthetic data only, no network.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import DaPrendere from '../../src/components/DaPrendere.jsx';
import '../../src/styles.css';
import '../../src/styles/designTokens.css';
import '../../src/styles/pastelloTutto.css';
import '../../src/components/PremiumVisualSystem.css';
if (new URLSearchParams(location.search).get('tema') === 'scuro') document.documentElement.dataset.theme = 'dark';
const r = (id, pz, tot, ese, pag, giorni) => ({ piano_id: id, paziente_id: pz, titolo: ['Implantologia', 'Ortodonzia', 'Protesi', 'Conservativa', 'Igiene', 'Endodonzia'][id - 1], giorni_apertura: giorni, totale_piano: tot, totale_eseguito: ese, totale_pagato: pag, saldo_piano: tot - pag, eseguito_non_pagato: Math.max(0, ese - pag), acconto: Math.max(0, pag - ese) });
const rows = [r(1, 1, 4200, 2400, 1000, 42), r(2, 2, 3200, 1300, 500, 18), r(3, 3, 1800, 900, 1200, 25), r(4, 4, 650, 650, 200, 75), r(5, 5, 360, 360, 0, 9), r(6, 6, 900, 0, 0, 4)];
const voci = (f, t) => Array.from({ length: t }, (_, i) => ({ prestazione: 'x', prezzo: 1, eseguita: i < f }));
const plans = [[1, 3, 5], [2, 1, 3], [3, 2, 4], [4, 3, 3], [5, 2, 2], [6, 0, 2]].map(([id, f, t]) => ({ id, pazienteId: id, voci: voci(f, t) }));
const patients = ['Rossi Anna', 'Bianchi Marco', 'Verdi Giulia', 'Neri Paolo', 'Galli Sara', 'Conti Luca'].map((n, i) => ({ id: i + 1, cognome: n.split(' ')[0], nome: n.split(' ')[1] }));
function Fixture() {
  const [sortBy, setSortBy] = useState('saldo');
  return <DaPrendere rows={rows} plans={plans} patients={patients} sortBy={sortBy} onSort={setSortBy} onIncassa={(row) => { window.__incassa = row.piano_id; }} onOpenPatient={(row) => { window.__aperto = row.paziente_id; }} />;
}
createRoot(document.getElementById('root')).render(<div style={{ padding: 16 }}><Fixture /></div>);
