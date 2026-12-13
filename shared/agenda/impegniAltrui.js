// IMPEGNI-ALTRUI (PO 2026-12-13): «io ho l'account per cui posso vedere tutto dettagliato su agenda, gli
// altri account vedono solo impegno ma vedono così non aggiungono cose in quegli orari, quindi io non devo
// segnare se visibili o no, invece gli impegni giornalieri tipo bimbe si vedono; etichette Cavallermaggiore
// e Neive … admin studio possa vedere quelle lì con scritto Neive e Cavallermaggiore».
// Regola per chi guarda l'agenda e NON è l'autore dell'impegno:
//  - etichetta di collaborazione (Neive, Cavallermaggiore) → titolo = nome della collaborazione;
//  - impegno di tutto il giorno → titolo visibile;
//  - ogni altro impegno con orario → «Occupato», grigio, senza etichetta;
//  in tutti i casi niente note, sempre mostrato nello Studio (la spunta «visibile nello Studio» non serve
//  più a nasconderlo agli altri) e in sola lettura (_altrui: non si apre, non si sposta, non si cancella).
// L'autore vede i suoi impegni come prima. Funzioni pure.
import { etichettaImpegno, eCollaborazione } from './etichette.js';

export const COLORE_OCCUPATO = '#94a3b8';

export function vistaImpegno(imp, userId, etichette = []) {
  if (!imp || !imp.autoreId || !userId || String(imp.autoreId) === String(userId)) return imp;
  const base = { ...imp, _altrui: true, note: '', visibileStudio: true };
  const et = etichettaImpegno(imp, etichette);
  if (eCollaborazione(et)) return { ...base, titolo: et.nome };
  if (imp.tuttoIlGiorno === true) return base;
  return { ...base, titolo: 'Occupato', etichetta: null, tipo: 'altro', colore: COLORE_OCCUPATO };
}

export const impegniVisti = (impegni, userId, etichette) => (impegni || []).map((i) => vistaImpegno(i, userId, etichette));
