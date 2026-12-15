import TastoCall from '../../../../shared/agenda/TastoCall.jsx';
import { linkCallImpegno } from '../../../../shared/agenda/linkCall.js';
import { useAspetto } from '../../Aspetto.jsx';
import DayEvents from '../../../../shared/agenda/DayEvents.jsx';
import { useTimeline } from '../../../../shared/agenda/useTimeline.js';
import { keepOccupiedWeekends } from '../../../../shared/agenda/visibility.js';
import { leggiDomenicaNascosta, salvaDomenicaNascosta, applicaDomenica } from '../../../../shared/agenda/domenica.js';
import { layoutAgendaDay, layoutAppointments, raggruppaSovrapposti, oraFineAppuntamento, ordinaPerOrario, riepilogoGruppo } from '../../../../shared/agenda/geometry.js';
import { linkTelefono, linkWhatsApp } from '../../../../shared/agenda/contatti.js';
import { euro } from '../../lib/coreArchivio.js';
import RicercaAgenda from '../../../../shared/ricerca/RicercaAgenda.jsx';
import CreaSheet, { CreaButton } from '../../../../shared/crea/CreaSheet.jsx';
import { sectionDestination } from '../../../../shared/agenda/navigation.js';
// POL-VITA-010: Personal adapter; original presentation is owned by shared/agenda.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DayStrip, ViewPicker, TimeGrid, MonthCalendar, AppointmentBlock, AppointmentGroupBlock, AppointmentGroupSheet, etichettaBreve, EventBlock, useSlotHeight, AgendaSearchBar, MonthDetailCard, MonthDateLabel, MonthToolbar, CalendarEmptyState } from '../../../../shared/agenda/AgendaPresentation.jsx';
import { getVisibleWeekDays } from '../../../../shared/agenda/visibleDays.js';
import { daIso, piuGiorni, oggi, coloreEvento, nomeEtichetta, elementiDelGiorno, giorniSettimana } from '../../lib/agenda.js';
export { ViewPicker };

const GIORNI_NASCOSTI_PERSONAL = [];
const PALETTE_WIN95 = { bg:'#c0c0c0', sur:'#ffffff', pri:'#000080', priL:'#dfdfdf', priD:'#000080', acc:'#008080', suc:'#008000', sucL:'#ffffff', war:'#808000', dan:'#800000', danL:'#ffffff', pur:'#800080', purL:'#ffffff', txt:'#000000', txm:'#404040', txl:'#808080', brd:'#808080' };

export function GrigliaPoliedra({ view, setView, giorno, setGiorno, mese, setMese, dati, ctx, etichette, coloriTipi, mostraEsclusi = false, setMostraEsclusi, hiddenCount = 0, fonteRicerca = null }) {
  const retro = useAspetto() === 'win95';
  const palette = retro ? PALETTE_WIN95 : undefined;
  const [localMonth, setLocalMonth] = useState(giorno);
  const month = mese || localMonth, changeMonth = setMese || setLocalMonth;
  const weekly = view === 'settimana' || view === 'settimana_lavoro';
  const [weekendsHidden, setWeekendsHidden] = useState(false);
  const [domenicaNascosta, setDomenicaNascosta] = useState(() => leggiDomenicaNascosta() === true);
  const cambiaDomenica = () => setDomenicaNascosta(v => { salvaDomenicaNascosta(!v); return !v; });
  // La scelta rapida è solo locale alla schermata: non cambia l'orario/configurazione
  // condivisa dello studio. I giorni del weekend occupati restano visibili.
  const { slotMin = 30, zoom = 1 } = dati.settings || {};
  const hiddenWeekdays = keepOccupiedWeekends(daIso(giorniSettimana(giorno)[0]), view === 'settimana_lavoro' || weekendsHidden ? [0, 6] : applicaDomenica(GIORNI_NASCOSTI_PERSONAL, domenicaNascosta), dati.appuntamenti, dati.impegni);
  const oraInizio = 0, oraFine = 24;
  const days = weekly ? getVisibleWeekDays(daIso(giorniSettimana(giorno)[0]), hiddenWeekdays) : [daIso(giorno)];
  const slots = [];
  for (let h = oraInizio; h < oraFine; h++) for (let m = 0; m < 60; m += slotMin) slots.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`);
  const containerRef = useRef(null), overlayRef = useRef(null);
  // AGENDA-GRUPPO-ELENCO: { data, ids } del blocco raggruppato toccato in Settimana.
  const [gruppoAperto, setGruppoAperto] = useState(null);
  const [overlayHeight, setOverlayHeight] = useState(0);
  const [availH, setAvailH] = useState(() => Math.max(360, window.innerHeight - 126));
  const [now, setNow] = useState(new Date());
  // PO 2026-10-17: slot come prima ("troppo alti") e, per gli appuntamenti corti,
  // pinch-to-zoom con due dita: pinch 1 è l'altezza di sempre.
  const slotH = Math.round(Math.max(24, availH / slots.length * zoom));
  const navigate = n => setGiorno(piuGiorni(giorno, n * (weekly ? 7 : 1)));
  const { effectiveSlotH, swipe } = useTimeline({ containerRef, mobile: true, slots, slotH, day: giorno, view, nowMinutes: (now.getHours() * 60 + now.getMinutes()) / slotMin, onNavigate: navigate, enabled: view !== 'mese' });
  useEffect(() => {
    const resize = () => setAvailH(Math.max(360, window.innerHeight - 126));
    window.addEventListener('resize', resize); window.addEventListener('orientationchange', resize);
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => { clearInterval(timer); window.removeEventListener('resize', resize); window.removeEventListener('orientationchange', resize); };
  }, []);
  useLayoutEffect(() => {
    if (!overlayRef.current) return;
    const update = () => setOverlayHeight(Math.ceil(overlayRef.current.getBoundingClientRect().height));
    update(); const observer = new ResizeObserver(update); observer.observe(overlayRef.current);
    return () => observer.disconnect();
  }, [view]);
  const nowMin = now.getHours() * 60 + now.getMinutes() - oraInizio * 60;
  const nowTop = nowMin / slotMin * effectiveSlotH;
  const showNowLine = nowMin >= 0 && nowMin <= slots.length * slotMin;
  // HOME-AGENDA-CENTRIC: niente più "Vai a Studio" qui (Studio è nel dock); in cima la ricerca,
  // che apre l'assistente Poliedron, poi mese e giorni.
  // RICERCA-AGENDA (PO 2026-11-08): cerca e agisce qui; senza adattatore resta la barra che apre Poliedron.
  // CREA (PO 2026-11-08): il + accanto alla barra; ogni voce apre subito il suo modulo.
  const [creaAperto, setCreaAperto] = useState(false);
  const gruppiCrea = [
    { nome: 'In agenda', principale: true, voci: [
      { id: 'appuntamento', nome: 'Appuntamento', colore: '#2D6BC4', fai: () => ctx.apri({ tipo: 'evento', cosa: 'appuntamento', evento: { data_inizio: giorno } }) },
      { id: 'impegno', nome: 'Impegno', colore: '#E3772A', fai: () => ctx.apri({ tipo: 'evento', evento: { data_inizio: giorno } }) },
    ] },
    { nome: 'Personale', voci: [
      // DOCK-PER-TE passo 3: Documento, Spesa e Foto aprono le loro tre scelte.
      { id: 'documento', nome: 'Documento', colore: '#5D6979', fai: () => ctx.aggiungi('documento') },
      { id: 'spesa', nome: 'Spesa', colore: '#A8323E', fai: () => ctx.aggiungi('spesa') },
      { id: 'foto', nome: 'Foto', colore: '#C23D78', fai: () => ctx.aggiungi('foto') },
      { id: 'nota', nome: 'Nota', colore: '#C98A10', fai: () => ctx.vai('note', 'scrivi') },
      { id: 'password', nome: 'Password', colore: '#4E52C4', fai: () => ctx.vai('password', 'nuova') },
      { id: 'pagamento', nome: 'Da pagare', colore: '#9B3D96', fai: () => ctx.aggiungi('pagamento') },
      { id: 'paziente', nome: 'Paziente', colore: '#1F5F7A', fai: () => globalThis.location.assign(sectionDestination('studio', 'paz', globalThis.location, { nuovo: true })) },
    ] },
  ];
  const ricerca = fonteRicerca ? <RicercaAgenda fonte={fonteRicerca} extra={<CreaButton onClick={() => setCreaAperto(true)} />} /> : <AgendaSearchBar onOpen={() => ctx.vai('poliedron')} label="Cerca o chiedi a Poliedron…" extra={<CreaButton onClick={() => setCreaAperto(true)} />} />;
  const pick = <span className="personal-agenda-azioni"><ViewPicker palette={palette} hiddenCount={hiddenCount} showHidden={mostraEsclusi} onToggleHidden={setMostraEsclusi ? () => setMostraEsclusi(x => !x) : undefined} view={view} setView={setView} touchSafe weekendsHidden={weekendsHidden || view === 'settimana_lavoro'} onToggleWeekends={() => setWeekendsHidden(hidden => !hidden)} sundayHidden={domenicaNascosta} onToggleSunday={cambiaDomenica} /></span>;
  // DayStrip notifica anche al primo mount la settimana che sta mostrando.
  // In Personal ignoriamo quella prima notifica: altrimenti il 16 diventa lunedì 12.
  const skipWeekSync = useRef(true);
  const lastViewForWeekSync = useRef(view);
  if (lastViewForWeekSync.current !== view) {
    lastViewForWeekSync.current = view;
    if (view === 'settimana') skipWeekSync.current = true;
  }
  const sincronizzaSettimana = (weekStart) => {
    if (skipWeekSync.current) {
      skipWeekSync.current = false;
      return;
    }
    // Conserva il giorno della settimana selezionato: se sto guardando venerdì,
    // passare alla settimana successiva deve portarmi al venerdì successivo, non al lunedì.
    const offset = (daIso(giorno).getDay() + 6) % 7;
    setGiorno(piuGiorni(weekStart, offset));
  };
  // POL-VITA-009: la griglia segue il dito e cambia giorno o settimana (anche fuori dalla striscia).
  const monthNavigate = n => { const d = daIso(month); d.setMonth(d.getMonth() + n, 1); changeMonth(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`); };
  const openSlot = (ds, slot) => ctx.apri({ tipo: 'evento', evento: { data_inizio: ds, ora_inizio: slot, ora_fine: Number(slot.slice(0,2)) === 23 ? '23:59' : `${String(Number(slot.slice(0,2)) + 1).padStart(2,'0')}:${slot.slice(3)}` } });
  const renderDay = ds => {
    const el = elementiDelGiorno(ds, dati);
    const packed = layoutAgendaDay(dati.appuntamenti.filter(a => a.data === ds), el.aOrario.filter(x => x.tipo === 'evento').map(x => x.dato));
    // PO 2026-11-09 (variante B): in Settimana etichette brevi e appuntamenti sovrapposti in un solo blocco.
    const gruppi = weekly ? raggruppaSovrapposti(packed).gruppi : [];
    const inGruppo = new Set(gruppi.flatMap(g => g.items.map(x => x.a.id)));
    const nomeDi = a => String(a.paziente || '').replace(a.cognome || '', '').trim();
    const colore = a => a.colore || coloriTipi[a.tipo] || (retro ? '#000080' : '#185FA5');
    return <>
      {gruppi.map(g => {
        const top = (g.start - oraInizio * 60) / slotMin * effectiveSlotH;
        if (top < 0 || top >= slots.length * effectiveSlotH) return null;
        return <AppointmentGroupBlock key={'grp-' + g.items[0].a.id} top={top} height={Math.max((g.end - g.start) / slotMin * effectiveSlotH - 2, effectiveSlotH * .6)} items={g.items.map(({ a }) => ({ a, co: colore(a), label: a.cognome ? etichettaBreve(a.cognome, nomeDi(a)) : (a.paziente || a.tipo || '—') }))} onOpenGroup={() => setGruppoAperto({ data: ds, ids: g.items.map(x => x.a.id) })} />;
      })}
      {packed.filter(x => x.a.agendaEvent).map(item => {
        const x = { dato: item.a.agendaEvent, id: item.a.id, inizio: item.start, fine: item.end };
        const top = (x.inizio - oraInizio * 60) / slotMin * effectiveSlotH;
        const height = Math.max((x.fine - x.inizio) / slotMin * effectiveSlotH, effectiveSlotH * .5);
        if (top + height < 0 || top >= slots.length * effectiveSlotH) return null;
        return <EventBlock col={item.col} totalCols={item.totalCols} key={x.id} title={x.dato.titolo} startTime={(x.dato.ora_inizio || '').slice(0, 5)} description={x.dato.note || ''} callUrl={linkCallImpegno(x.dato)} aCapo={weekly} compatto={weekly} top={top} height={height} co={coloreEvento(x.dato, etichette)} onClick={() => ctx.apri({ tipo: 'evento', evento: x.dato })} />;
      })}
      {packed.filter(x => !x.a.agendaEvent && !inGruppo.has(x.a.id)).map(x => {
        const a = x.a, top = (x.start - oraInizio * 60) / slotMin * effectiveSlotH;
        if (top < 0 || top >= slots.length * effectiveSlotH) return null;
        return <AppointmentBlock key={a.id} a={a} label={weekly ? (a.cognome ? etichettaBreve(a.cognome, nomeDi(a)) : (a.paziente || a.tipo || '—')) : (a.cognome || a.paziente || '—')} aCapo={weekly} compatto={weekly} co={colore(a)} top={top} height={Math.max(Number(a.durata) / slotMin * effectiveSlotH - 2, effectiveSlotH * .6)} col={x.col} totalCols={x.totalCols} readOnly onOpen={e => { e.stopPropagation(); ctx.apri({ tipo: 'appuntamento', a }); }} />;
      })}
    </>;
  };
  const extras = elementiDelGiorno(giorno, dati);
  // La fascia degli eventi di tutto il giorno usa le stesse colonne della griglia oraria,
  // incluse le giornate nascoste: ogni impegno resta sopra il proprio giorno.
  const visibleExtras = days.map(d => {
    const day = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return { day, ...elementiDelGiorno(day, dati) };
  });
  // POL-VITA-008: eventi di tutto il giorno e scadenze flottano subito sotto la striscia dei giorni,
  // dentro i controlli flottanti: la griglia scorre sotto di loro e solo le pillole sono toccabili.
  const fasciaGiorno = <DayEvents gutter={34} days={visibleExtras.map(el => ({ date: el.day, items: [
    ...el.scadenze.map(s => ({ id: 's-' + s.id, title: '€ ' + s.descrizione, color: '#b45309', onOpen: () => ctx.apri({ tipo: 'pagamento', s }) })),
    ...(dati.bimbe || []).filter(x => x.data === el.day).map(x => ({ id: x.id, title: x.titolo, color: x.colore, onOpen: () => ctx.vai('bimbe') })), // BIMBE-SCUOLA
    ...el.tuttoIlGiorno.map(evento => ({ id: 'e-' + evento.id, title: evento.titolo, color: coloreEvento(evento, etichette), onOpen: () => ctx.apri({ tipo: 'evento', evento }) })),
  ] }))} />;
  // AGENDA-GRUPPO-ELENCO (PO 2026-12-15): elenco del blocco raggruppato, come in Studio.
  const elencoGruppo = (() => {
    if (!gruppoAperto) return null;
    const lista = gruppoAperto.ids.map(id => dati.appuntamenti.find(a => a.id === id)).filter(Boolean).sort(ordinaPerOrario);
    if (!lista.length) return null;
    const { titolo, sottotitolo } = riepilogoGruppo(gruppoAperto.data, lista);
    const chiudi = () => setGruppoAperto(null);
    const righe = lista.map(a => ({
      id: a.id, colore: a.colore || coloriTipi[a.tipo] || (retro ? '#000080' : '#185FA5'), ora: String(a.ora || '').slice(0, 5), fine: oraFineAppuntamento(a.ora, a.durata),
      nome: a.paziente || a.cognome || '—', dettagli: a.tipo || '', telefono: a.telefono ? String(a.telefono).trim() : '',
      telHref: linkTelefono(a.telefono), waHref: linkWhatsApp(a.telefono),
      onOpen: () => { chiudi(); ctx.apri({ tipo: 'appuntamento', a }); },
    }));
    const aggiungi = () => { chiudi(); ctx.apri({ tipo: 'evento', cosa: 'appuntamento', evento: { data_inizio: gruppoAperto.data, ora_inizio: String(lista[0].ora || '').slice(0, 5), cerca: '' } }); };
    return <AppointmentGroupSheet titolo={titolo} sottotitolo={sottotitolo} righe={righe} onClose={chiudi} onAggiungi={aggiungi} />;
  })();
  return <div className="agenda-mobile-page" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, position: 'relative', '--agenda-mobile-overlay-clearance': `${overlayHeight}px` }}>
    {elencoGruppo}
    {view === 'mese' ? <>
      <MonthToolbar date={daIso(month)} overlayRef={overlayRef} searchBar={ricerca}><button onClick={() => changeMonth(oggi())} style={{ background: '#E6F1FB', border: 'none', borderRadius: 14, padding: '5px 10px', color: '#185FA5', fontWeight: 700, fontSize: 10 }}>Oggi</button>{pick}</MonthToolbar>
      <div className="agenda-mobile-month-surface"><MonthCalendar palette={palette} date={daIso(month)} selDay={giorno} today={oggi()} onNavigate={monthNavigate} onSelect={ds => { setGiorno(ds); setView('giorno'); }} daySummary={ds => { const el = elementiDelGiorno(ds, dati); return { count: el.aOrario.filter(x => x.tipo === 'appuntamento').length, marks: [...el.scadenze.map(s => ({ id: `scadenza-${s.id}`, colore: '#b54708' })), ...(dati.bimbe || []).filter(x => x.data === ds).map(x => ({ id: x.id, colore: x.colore })), ...el.tuttoIlGiorno, ...el.aOrario.filter(x => x.tipo === 'evento').map(x => x.dato)].map(e => ({ id: e.id, colore: e.colore || coloreEvento(e, etichette) })) }; }} />
        {[...extras.tuttoIlGiorno, ...extras.aOrario.filter(x => x.tipo === 'evento').map(x => x.dato)].map(e => <MonthDetailCard palette={palette} key={e.id} co={coloreEvento(e, etichette)} title={e.titolo} badge={nomeEtichetta(e.tipo, etichette)} subtitle={e.tutto_il_giorno ? 'Tutto il giorno' : `${(e.ora_inizio || '').slice(0,5)} – ${(e.ora_fine || '').slice(0,5)}`} actions={linkCallImpegno(e) && <TastoCall url={linkCallImpegno(e)} compatto />} onClick={() => ctx.apri({ tipo: 'evento', evento: e })} />)}
        {(dati.bimbe || []).filter(x => x.data === giorno).map(x => <MonthDetailCard palette={palette} key={x.id} co={x.colore} title={x.titolo} subtitle={`Bimbe · ${x.bimba}`} onClick={() => ctx.vai('bimbe')} />)}
        {extras.scadenze.map(s => <MonthDetailCard palette={palette} key={'scadenza-' + s.id} co="#b45309" title={s.descrizione} subtitle={(s.completata ? 'Pagato' : 'Scadenza') + (s.importo != null ? ' · ' + euro(s.importo) : '')} onClick={() => ctx.apri({ tipo: 'pagamento', s })} />)}
        <MonthDateLabel palette={palette} day={giorno} />
        {extras.aOrario.filter(x => x.tipo === 'appuntamento').map(({ dato: a }) => <MonthDetailCard palette={palette} key={a.id} co={a.colore || coloriTipi[a.tipo] || (retro ? '#000080' : '#185FA5')} title={a.paziente || a.cognome || '—'} subtitle={a.tipo} time={a.ora} duration={a.durata} onClick={() => ctx.apri({ tipo: 'appuntamento', a })} />)}
        {!extras.aOrario.some(x => x.tipo === 'appuntamento') && <CalendarEmptyState palette={palette} />}
      </div>
    </> : <>
      <DayStrip palette={palette} selDay={giorno} setSelDay={ds => { setGiorno(ds); if (weekly) setView('giorno'); }} today={oggi()} compact oraColW={34} singleDay={false} hiddenWeekdays={hiddenWeekdays} highlightSelected={!weekly} onWeekChange={weekly ? sincronizzaSettimana : undefined} searchBar={ricerca} overlayRef={overlayRef} viewPicker={pick} floatingFooter={fasciaGiorno} shortMonth />
      <div className="agenda-mobile-grid-surface" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }} {...swipe}>
        <TimeGrid palette={palette} containerRef={containerRef} isMobile slots={slots} slotH={slotH} effectiveSlotH={effectiveSlotH} oraColW={34} days={days} today={oggi()} showNowLine={showNowLine} nowTop={nowTop} onSlot={openSlot} renderDay={renderDay} />
      </div>
    </>}
    <CreaSheet aperto={creaAperto} onClose={() => setCreaAperto(false)} gruppi={gruppiCrea} />
  </div>;
}
