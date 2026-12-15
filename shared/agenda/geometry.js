// Original Studio interval packing, kept stable for both adapters.
export const layoutAppointments = (dayApps) => {
  const items = dayApps.map((a) => {
    const [ah, am] = a.ora.split(':').map(Number);
    const start = (ah || 0) * 60 + (am || 0);
    const end = start + Math.max(Number(a.durata) || 0, 1);
    return { a, start, end, col: 0, totalCols: 1 };
  });
  let cluster = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    if (cluster.length === 0) return;
    const colEnds = []; // fine dell'ultimo appuntamento assegnato a ciascuna colonna
    cluster.forEach((item) => {
      let idx = colEnds.findIndex((e) => e <= item.start);
      if (idx === -1) { idx = colEnds.length; colEnds.push(item.end); }
      else colEnds[idx] = item.end;
      item.col = idx;
    });
    cluster.forEach((item) => { item.totalCols = colEnds.length; });
    cluster = [];
  };
  items.forEach((item) => {
    if (item.start >= clusterEnd) { flush(); clusterEnd = item.end; }
    else clusterEnd = Math.max(clusterEnd, item.end);
    cluster.push(item);
  });
  flush();
  return items;
};

export function layoutAgendaDay(appointments, events) {
  const minutes = time => { const [h, m] = String(time || '00:00').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const items = [...appointments, ...events.map(event => {
    const ora = event.oraInizio ?? event.ora_inizio;
    const end = event.oraFine ?? event.ora_fine ?? ora;
    return { id: 'event-' + event.id, ora, durata: Math.max(15, minutes(end) - minutes(ora)), agendaEvent: event };
  })].sort((a,b) => minutes(a.ora) - minutes(b.ora) || Number(b.durata) - Number(a.durata));
  return layoutAppointments(items);
}

// PO 2026-11-09 (Settimana su telefono, variante B): appuntamenti che si sovrappongono
// diventano un unico blocco con una riga per ciascuno, invece di colonnine illeggibili.
// Si raggruppano solo gruppi fatti di soli appuntamenti; con un impegno in mezzo restano affiancati.
export function raggruppaSovrapposti(packed) {
  const singoli = [], gruppi = [];
  let cluster = [], fine = -Infinity;
  const chiudi = () => {
    if (cluster.length > 1 && cluster.every(x => !x.a.agendaEvent)) {
      gruppi.push({ start: Math.min(...cluster.map(x => x.start)), end: Math.max(...cluster.map(x => x.end)), items: [...cluster].sort((x, y) => x.start - y.start) });
    } else singoli.push(...cluster);
    cluster = [];
  };
  [...packed].sort((x, y) => x.start - y.start).forEach(item => {
    if (item.start >= fine) { chiudi(); fine = item.end; } else fine = Math.max(fine, item.end);
    cluster.push(item);
  });
  chiudi();
  return { singoli, gruppi };
}

// AGENDA-GRUPPO-ELENCO (PO 2026-12-15): ora di fine "HH:MM" di un appuntamento (ora + durata in minuti).
export function oraFineAppuntamento(ora, durata) {
  if (!/^\d{1,2}:\d{2}/.test(String(ora || ''))) return '';
  const [h, m] = String(ora).split(':').map(Number);
  const fine = (h * 60 + (Number.isFinite(m) ? m : 0) + Math.max(Number(durata) || 0, 0)) % (24 * 60);
  return `${String(Math.floor(fine / 60)).padStart(2, '0')}:${String(fine % 60).padStart(2, '0')}`;
}

// Ordine dell'elenco: per ora di inizio, poi per ora di fine.
export function ordinaPerOrario(x, y) {
  return String(x.ora || '').slice(0, 5).localeCompare(String(y.ora || '').slice(0, 5)) || oraFineAppuntamento(x.ora, x.durata).localeCompare(oraFineAppuntamento(y.ora, y.durata));
}

// Titolo e sottotitolo dell'elenco che si apre toccando un blocco di appuntamenti raggruppati.
export function riepilogoGruppo(giornoISO, appuntamenti) {
  const lista = [...(appuntamenti || [])].sort(ordinaPerOrario);
  const d = new Date(`${giornoISO}T12:00`);
  const giorno = Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const titolo = giorno ? giorno.charAt(0).toUpperCase() + giorno.slice(1) : '';
  if (!lista.length) return { titolo, sottotitolo: '' };
  const inizio = String(lista[0].ora || '').slice(0, 5);
  const fine = lista.map(a => oraFineAppuntamento(a.ora, a.durata)).sort().at(-1);
  const n = lista.length;
  return { titolo, sottotitolo: `${n} ${n === 1 ? 'appuntamento' : 'appuntamenti'} · ${inizio}–${fine}` };
}
