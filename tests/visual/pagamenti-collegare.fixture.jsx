// Real SchedaPaz «Pagamenti» tab; synthetic data only, no network.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import SchedaPaz from '../../src/components/SchedaPaz.jsx';
import '../../src/styles.css';
import '../../src/styles/designTokens.css';
import '../../src/components/PremiumVisualSystem.css';
const paz = { id: 7, nome: 'Paziente', cognome: 'Prova' };
const plans = [
  { id: 40, pazienteId: 7, titolo: 'Piano implantare', data: '2026-11-10', stato: 'accettato', voci: [{ prestazione: 'Impianto', prezzo: 2500 }] },
  { id: 41, pazienteId: 7, titolo: 'Igiene', data: '2026-12-01', stato: 'attivo', voci: [{ prestazione: 'Igiene', prezzo: 80 }] },
];
function Fixture() {
  const [payments, setPayments] = useState([
    { id: 5, pazienteId: 7, data: '2026-06-28', importo: 600, metodo: 'Contanti', stato: 'pagato', pianoId: null },
    { id: 16, pazienteId: 7, data: '2026-07-28', importo: 500, metodo: 'Carta', stato: 'pagato', pianoId: null },
    { id: 67, pazienteId: 7, data: '2026-12-08', importo: 1, metodo: 'Contanti', stato: 'pagato', pianoId: 40 },
  ]);
  window.__payments = payments;
  const linked = (id) => payments.filter((p) => p.pianoId === id && p.stato === 'pagato').reduce((s, p) => s + p.importo, 0);
  const saldo = (id, tot) => ({ piano_id: id, totale_piano: tot, totale_eseguito: 0, totale_pagato: linked(id), saldo_piano: tot - linked(id), eseguito_non_pagato: 0, acconto: 0 });
  return <SchedaPaz paz={paz} plans={plans} payments={payments} setPayments={setPayments} appointments={[]} si={{ vertical: 'fisioterapista' }} initTab="paga" onClose={() => {}} setPlans={() => {}} saldiPiani={{ 40: saldo(40, 2500), 41: saldo(41, 0) }} features={{}} />;
}
createRoot(document.getElementById('root')).render(<Fixture />);
