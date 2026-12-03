import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import PatientDentalOverview from '../../src/components/PatientDentalOverview.jsx';
import '../../src/styles/designTokens.css';
// PIANI-STANDBY + FATTURA-RIMBORSO-DA-PRESTAZIONI — dati sintetici, nessun database.
const iniziali = [
  { id: 'pA', pazienteId: 'p1', titolo: 'Piano A', stato: 'attivo', sconto: 0, scontoTipo: 'pct', voci: [
    { prestazione: 'Scheletrato inferiore', prezzo: 700, eseguita: false },
    { prestazione: 'Estrazione semplice', dente: '23', prezzo: 50, eseguita: false },
    { prestazione: 'Devitalizzazione un canale', dente: '13', prezzo: 95, eseguita: false },
  ] },
  { id: 'pB', pazienteId: 'p1', titolo: 'Preventivo', stato: 'accettato', sconto: 0, scontoTipo: 'pct', voci: [
    { prestazione: 'Estrazione', dente: '44', prezzo: 50, eseguita: false },
    { prestazione: 'Ricostruzione con perno', dente: '13', prezzo: 104, eseguita: false },
    { prestazione: 'Devitalizzazione', dente: '23', prezzo: 90, eseguita: true, dataEsec: '2026-12-03' },
  ] },
];
function Fixture() {
  const [plans, setPlans] = useState(iniziali);
  window.__plans = plans;
  return <PatientDentalOverview patientId="p1" plans={plans} payments={[]} setPlans={setPlans}
    onAddTreatment={(o) => { window.__add = o; }} onCreateQuote={(o) => { window.__quote = o; }} onCreateFiscal={(o) => { window.__fiscale = o; }} />;
}
createRoot(document.getElementById('root')).render(<Fixture />);
