// SCHEDA-TELEFONO: scheda paziente classica vera, dati sintetici, nessuna rete.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles.css';
import '../../src/styles/designTokens.css';
import '../../src/components/PremiumVisualSystem.css';
import '../../src/components/PatientRecordClean.css';
import '../../src/components/SchedaTelefono.css';
import SchedaPaz from '../../src/components/SchedaPaz.jsx';
import { today } from '../../src/lib/utils';
const q = new URLSearchParams(location.search);
const tra = (g) => { const d = new Date(`${today()}T12:00`); d.setDate(d.getDate() + g); return d.toISOString().slice(0, 10); };
const paz = { id: 7, nome: 'Anna', cognome: 'Esempio', telefono: '3330000000', cf: 'XXXXXX00X00X000X', anamnesiCompilataIl: q.get('anamnesi') === 'mancante' ? null : '2026-11-01', anamnesiAllarme: q.get('anamnesi') === 'allarme' };
const plans = [{ id: 40, pazienteId: 7, titolo: 'Piano implantare', data: '2026-11-10', stato: 'accettato', voci: [{ prestazione: 'Impianto', prezzo: 2500, denti: ['46'] }] }];
window.schedaTest = { eventi: [] };
function Fixture() {
  const [payments, setPayments] = useState([{ id: 5, pazienteId: 7, data: '2026-11-28', importo: 600, metodo: 'Carta', stato: 'pagato', pianoId: 40 }]);
  const appointments = [{ id: 'a1', pazienteId: 7, data: tra(2), ora: '10:30', stato: 'confermato' }, { id: 'a0', pazienteId: 7, data: tra(-20), ora: '09:00', stato: 'confermato' }];
  return <SchedaPaz paz={paz} plans={plans} payments={payments} setPayments={setPayments} appointments={appointments} si={{ vertical: q.get('vertical') || 'dentistico' }}
    onClose={() => window.schedaTest.eventi.push('chiudi')} setPlans={() => {}} onNuovoPiano={() => window.schedaTest.eventi.push('nuovo-piano')}
    onNuovoAppuntamento={(id) => window.schedaTest.eventi.push(`appuntamento-${id}`)} onAddTreatment={() => window.schedaTest.eventi.push('prestazione')} onCreateQuote={() => window.schedaTest.eventi.push('preventivo')}
    saldiPiani={{ 40: { piano_id: 40, totale_piano: 2500, totale_eseguito: 0, totale_pagato: 600, saldo_piano: 1900, eseguito_non_pagato: 0, acconto: 0 } }}
    features={{ whatsapp: q.get('wa') !== 'no' }} isStudioAdmin={q.get('admin') === '1'} />;
}
createRoot(document.getElementById('root')).render(<Fixture />);
