/* AGENDA-COLORI (PO 2026-12-09: «dammi la possibilità di scelta nella personalizzazione così li teniamo tutti e due»).
   Colori dell'Agenda scelti in Impostazioni › Aspetto e salvati su questo dispositivo:
   - 'classici': come prima (oggi nel cerchio rosso, linea dell'ora rossa, casa e dente colorati nel dock).
   - 'pastello': gli stessi elementi nei toni Poliedra (src/styles/agendaPastello.css).
   La scelta diventa la classe `pol-agenda-pastello` su <html>; cambia subito, senza ricaricare. */
import { useEffect, useState } from 'react';

export const AGENDA_COLORI_KEY = 'poliedra_agenda_colori';
export const AGENDA_COLORI_EVENTO = 'poliedra-agenda-colori';
export const AGENDA_COLORI_CLASSE = 'pol-agenda-pastello';

export const normalizzaAgendaColori = (valore) => (valore === 'pastello' ? 'pastello' : 'classici');

export function leggiAgendaColori() {
  try { return normalizzaAgendaColori(window.localStorage.getItem(AGENDA_COLORI_KEY)); } catch { return 'classici'; }
}

export function applicaAgendaColori(valore = leggiAgendaColori()) {
  try { document.documentElement.classList.toggle(AGENDA_COLORI_CLASSE, normalizzaAgendaColori(valore) === 'pastello'); } catch { /* ambiente senza document */ }
}

export function scriviAgendaColori(valore) {
  const modo = normalizzaAgendaColori(valore);
  try { window.localStorage.setItem(AGENDA_COLORI_KEY, modo); } catch { /* preferenza facoltativa */ }
  applicaAgendaColori(modo);
  try { window.dispatchEvent(new CustomEvent(AGENDA_COLORI_EVENTO, { detail: modo })); } catch { /* ambiente senza window */ }
  return modo;
}

export function useAgendaColori() {
  const [modo, setModo] = useState(() => (typeof window === 'undefined' ? 'classici' : leggiAgendaColori()));
  useEffect(() => {
    const aggiorna = () => { const m = leggiAgendaColori(); applicaAgendaColori(m); setModo(m); };
    aggiorna();
    window.addEventListener(AGENDA_COLORI_EVENTO, aggiorna);
    window.addEventListener('storage', aggiorna);
    return () => {
      window.removeEventListener(AGENDA_COLORI_EVENTO, aggiorna);
      window.removeEventListener('storage', aggiorna);
    };
  }, []);
  return modo;
}
