import { agendaVisible } from '../../shared/agenda/visibility.js';
// Isolated real components, synthetic data, all remote requests intercepted by the runner.
import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
const q = new URLSearchParams(location.search), mode = q.get('mode') || 'studio';
if (mode === 'personal') await import('../../personal/src/personal.css');
else { await import('../../src/styles.css'); await import('../../src/styles/designTokens.css'); await import('../../src/components/PremiumVisualSystem.css'); }
const { default: StudioDock } = await import('../../src/components/poliedron/PoliedronMobileDock.jsx');
const { IconaOggi, IconaDocumenti, IconaCalendario, IconaEuro, IconaPortafoglio, IconaChat, IconaPiu, IconaImpostazioni } = await import('../../personal/src/Icone.jsx');
const { default: Studio } = await import('../../src/components/Agenda.jsx');
const { GrigliaPoliedra } = await import('../../personal/src/sezioni/agenda/AgendaGriglia.jsx');
const { PaginaEvento } = await import('../../personal/src/sezioni/agenda/Evento.jsx');
const { PaginaAppuntamento } = await import('../../personal/src/sezioni/agenda/Appuntamento.jsx');
const { Pagina } = await import('../../personal/src/Pagina.jsx');
const { studioDb, impegniTra } = await import('../../personal/src/lib/studio.js');
studioDb.auth.getSession = async () => ({ data: { session: { user: { id: 'fixture-user', app_metadata: { studio_id: 'fixture-studio' } } } } });
// LA-MIA-VISTA: con ?linea=1 lo Studio ha un account, così la vista dell'agenda si salva (richiesta intercettata dal runner).
if (q.has('linea')) { const { supabase } = await import('../../src/lib/supabase.js'); supabase.auth.getSession = studioDb.auth.getSession; }
const { ETICHETTE_PREDEFINITE } = await import('../../personal/src/lib/agenda.js');
const baselinePath = '/src/components/__AgendaBaseline.jsx';
const Baseline = mode === 'baseline' ? (await import(/* @vite-ignore */ baselinePath)).default : null;
const date = '2026-10-16';
const patients = [{ id: 1, nome: 'Paziente', cognome: 'Esempio' }, { id: 2, nome: 'Persona', cognome: 'Prova' }];
const data = { appuntamenti: [
  { id: 10, pazienteId: 1, data: date, ora: '09:00', durata: 90, tipo: 'Visita', colore: '#185FA5', cognome: 'Esempio', paziente: 'Paziente Esempio' },
  { id: 11, pazienteId: 2, data: date, ora: '09:30', durata: 60, tipo: 'Visita', colore: '#0F6E56', cognome: 'Prova', paziente: 'Persona Prova' },
], impegni: [{ id: 20, titolo: 'Riunione', tipo: 'personale', colore: '#64748b', data_inizio: date, data_fine: date, ora_inizio: '11:30', ora_fine: '12:30', tutto_il_giorno: false }], scadenze: [] };
if (q.has('sharing')) data.appuntamenti.push({
  id: 18, pazienteId: 1, paziente_id: 1, data: '2026-10-18', ora: '09:00', durata: 60,
  tipo: 'Visita', colore: '#185FA5', cognome: 'Esempio', paziente: 'Paziente Esempio',
  visibileStudio: !(q.has('excluded') && mode === 'studio'), visibile_studio: !(q.has('excluded') && mode === 'studio'),
  visibilePersonal: !(q.has('excluded') && mode === 'personal'), visibile_personal: !(q.has('excluded') && mode === 'personal'),
});
// AGENDA-GRUPPO-ELENCO: con ?gruppo=1 il primo paziente ha un telefono (sintetico).
if (q.has('gruppo')) data.appuntamenti[0].telefono = '333 111 2222';
// LINEA-ESTETICA: Amira (operatore 7) sulla poltrona estetica (3) = linea sottile con filtri «Tutti».
if (q.has('linea')) data.appuntamenti.push(
  { id: 30, pazienteId: 2, data: date, ora: '10:00', durata: 60, tipo: 'Laser', colore: '#A98BF0', operatoreId: 7, poltronaId: 3 },
  { id: 31, pazienteId: 1, data: date, ora: '14:00', durata: 180, tipo: 'Filler', colore: '#A98BF0', operatoreId: 7, poltronaId: 3 },
  { id: 32, pazienteId: 1, data: date, ora: '15:00', durata: 60, tipo: 'Visita', colore: '#0F6E56', operatoreId: 7, poltronaId: 1 },
);
if (q.has('motion')) {
 data.impegni.push({ id: 21, titolo: 'Impegno personale tutto il giorno', tipo: 'famiglia', colore: '#059669', data_inizio: date, data_fine: date, tutto_il_giorno: true });
 data.impegni.push({ id: 22, titolo: 'Impegno sovrapposto', tipo: 'famiglia', colore: '#b45309', data_inizio: date, data_fine: date, ora_inizio: '09:00', ora_fine: '10:00', tutto_il_giorno: false });
 data.impegni.push({ id: 23, titolo: 'Impegno serale', tipo: 'personale', colore: '#64748b', data_inizio: date, data_fine: date, ora_inizio: '23:00', ora_fine: '23:45', tutto_il_giorno: false });
}
function Fixture() {
  const [view, setView] = useState(q.get('agendaView') || 'settimana'), [day, setDay] = useState(date), [opened, setOpened] = useState(null);
  const [mostraEsclusi, setMostraEsclusi] = useState(true);
  const [appointments, setAppointments] = useState(data.appuntamenti), [events, setEvents] = useState(data.impegni);
  useEffect(() => { if (q.has('reliability')) impegniTra(date,date).then(setEvents); }, []);
  window.__fixtureSetEvents = setEvents;
  window.__fixtureSetAppointments = setAppointments;
  const ctx = { apri: setOpened, esegui: async fn => { try { await fn(); } catch (e) { window.__saveError = e.message; } }, aggiorna: () => { if (q.has('reliability')) impegniTra(date,date).then(setEvents); }, mostra: text => { window.__message = text; }, impostazioni: { etichette: ETICHETTE_PREDEFINITE } };
  window.__state = { day, view, opened, appointments, events };
  const Component = Baseline || Studio;
  return <>
    {mode === 'personal' ? <div className="pp-app"><header className="pp-testata pp-testata-agenda"><span className="pp-testata-azioni"><button className="pp-icona-bottone" aria-label="Impostazioni"><IconaImpostazioni size={20} /></button></span></header><main className="pp-contenuto pp-contenuto-agenda"><GrigliaPoliedra hiddenCount={q.has('excluded') ? 1 : 0} mostraEsclusi={mostraEsclusi} setMostraEsclusi={q.has('excluded') ? setMostraEsclusi : undefined} view={view} setView={setView} giorno={day} setGiorno={setDay} dati={{ ...data, appuntamenti: appointments.filter(a => mostraEsclusi || agendaVisible(a, 'personal')), impegni: events, settings: q.has('configured') ? { oraInizio: 7, oraFine: 22, slotMin: 15, hiddenWeekdays: [0,6] } : {} }} ctx={ctx} etichette={ETICHETTE_PREDEFINITE} coloriTipi={{}} /></main>
      <nav className="pp-schede" aria-label="Sezioni">{[['oggi','Oggi',IconaOggi],['documenti','Documenti',IconaDocumenti],['agenda','Agenda',IconaCalendario],['conti','Conti',IconaEuro],['personali','Personali',IconaPortafoglio]].map(([id,label,Icon]) => <button key={id} className={`pp-scheda${id === 'agenda' ? ' attiva' : ''}`}><Icon size={22} /><span>{label}</span></button>)}<button className="pp-scheda pp-scheda-poliedron" aria-label="Apri Poliedron"><IconaChat size={23} /><span>Poliedron</span></button></nav>{!opened && <button className="pp-fab" aria-label="Aggiungi" onClick={() => setOpened({ tipo: 'evento', evento: {} })}><IconaPiu size={26} /></button>}</div>
    : <div className="app-shell--mobile" style={{ display: 'flex', flexDirection: 'column', background: '#F7F8FA' }}><div className="app-main"><div id="app-scroll" style={{ display: 'flex', flexDirection: 'column', padding: '0 6px', overflow: 'hidden' }}><Component onOpenSearch={() => { window.__search = (window.__search || 0) + 1; }} ricerca={q.has('ricerca') ? { chiediPoliedron: c => { window.__poliedron = c; }, apriNote: () => { window.__note = 1; }, apriPassword: x => { window.__password = x; }, nuovo: x => { window.__nuovo = x; }, scriviNota: () => { window.__nota = 1; }, nuovaPassword: () => { window.__password = 'nuova'; }, acquisisci: () => { window.__acquisisci = 1; } } : undefined} patients={patients} setPatients={() => {}} appointments={appointments} setAppointments={setAppointments} appTypes={[{ nome: 'Visita', colore: '#185FA5' }]} features={q.has('linea') ? { multi_operatore: true } : {}} impegni={events.map(e => ({ ...e, dataInizio: e.data_inizio, dataFine: e.data_fine, oraInizio: e.ora_inizio, oraFine: e.ora_fine, tuttoIlGiorno: e.tutto_il_giorno }))} setImpegni={setEvents} si={{ studio_id: 'fixture-studio', agenda_settings: q.has('configured') ? { oraInizio: 7, oraFine: 22, slotMin: 15, hiddenWeekdays: [0,6] } : q.has('linea') ? { lineeRisorse: [{ operatoreId: 7, poltronaId: 3 }] } : {} }} setStudioInfo={() => {}} /></div></div><StudioDock page="agenda" setPage={() => {}} open={false} onToggle={() => {}} panelId="fixture-panel" positionLocked /></div>}
    {opened && <Pagina titolo={opened.tipo === 'evento' ? 'Evento' : 'Appuntamento'} visibile onIndietro={() => setOpened(null)} senzaChiudi={opened.tipo === 'evento'}>{opened.tipo === 'evento' ? <PaginaEvento evento={opened.evento} cosa={opened.cosa} ctx={ctx} chiudi={() => setOpened(null)} /> : <PaginaAppuntamento a={{ ...opened.a, note: q.has('reliability') ? 'Nota di prova molto lunga. '.repeat(300) : '' }} ctx={ctx} chiudi={() => setOpened(null)} />}</Pagina>}
  </>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
