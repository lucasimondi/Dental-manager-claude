// AGENDA-GRUPPO-ELENCO: dati sintetici (nessun dato reale) per l'elenco del blocco raggruppato.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Agenda from '../../src/components/Agenda.jsx';
import '../../src/styles.css';
import '../../src/styles/designTokens.css';
import '../../src/components/PremiumVisualSystem.css';
const patients = [
  { id: 1, nome: 'Giulia', cognome: 'Neri', telefono: '333 111 2222' },
  { id: 2, nome: 'Andrea', cognome: 'Galli', telefono: '+39 333 444 5555' },
  { id: 3, nome: 'Sara', cognome: 'Conti', telefono: '' },
  { id: 4, nome: 'Marco', cognome: 'Longo', telefono: '3337778888' },
  { id: 5, nome: 'Paolo', cognome: 'Moro', telefono: '3339990000' },
];
const settings = { oraInizio: 8, oraFine: 20, slotMin: 30, durataDefault: 30, hiddenWeekdays: [] };
function Fixture() {
  const [appointments, setAppointments] = useState([
    { id: 11, pazienteId: 1, data: '2026-12-16', ora: '10:00', durata: 45, tipo: 'Igiene', stato: 'confermato' },
    { id: 12, pazienteId: 2, data: '2026-12-16', ora: '10:00', durata: 60, tipo: 'Conservativa', stato: 'confermato' },
    { id: 13, pazienteId: 3, data: '2026-12-16', ora: '10:30', durata: 60, tipo: 'Prima visita', stato: 'confermato' },
    { id: 14, pazienteId: 4, data: '2026-12-16', ora: '11:00', durata: 60, tipo: 'Controllo', stato: 'confermato' },
    { id: 15, pazienteId: 5, data: '2026-12-17', ora: '11:00', durata: 60, tipo: 'Controllo', stato: 'confermato' },
  ]);
  window.__appointments = appointments;
  return <div className="app-shell--mobile" style={{ display: 'flex', height: '100dvh', flexDirection: 'column' }}><main style={{ display: 'flex', flex: 1, minHeight: 0, padding: 6 }}><Agenda patients={patients} setPatients={() => {}} appointments={appointments} setAppointments={setAppointments} impegni={[]} appTypes={[{ id: 1, nome: 'Igiene', colore: '#2563eb' }, { id: 2, nome: 'Conservativa', colore: '#16a34a' }, { id: 3, nome: 'Prima visita', colore: '#db2777' }, { id: 4, nome: 'Controllo', colore: '#7c3aed' }]} si={{ vertical: 'dentistico', agenda_settings: settings }} features={{ whatsapp: true }} onPatientAction={() => {}} onOpenPatient={() => {}} /></main></div>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
