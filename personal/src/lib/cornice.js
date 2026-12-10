/* CORNICE-PERSONAL (PO 2026-12-10, mockup «Tutta l'app Personal — più snella», risposta "Si vai").
   Nuovo aspetto di Personal: colori Pastello (stile A) ovunque e, sul telefono, la barra in basso
   Oggi · Documenti · Poliedron · Vita · Studio con la gemma al centro (al posto della barra stile
   Windows, del + e di Acquisisci). Scelta per dispositivo in Impostazioni › Aspetto: 'nuovo' (predefinito)
   o 'classico' (tutto come prima). */
import { useEffect, useState } from 'react';

export const CORNICE_KEY = 'poliedra_personal_cornice';
export const CORNICE_EVENTO = 'poliedra-personal-cornice';
export const CLASSE_PASTELLO = 'pp-pastello';
export const normalizzaCornice = (v) => (v === 'classico' ? 'classico' : 'nuovo');

export function leggiCornice() {
  try { return normalizzaCornice(window.localStorage.getItem(CORNICE_KEY)); } catch { return 'nuovo'; }
}

export function applicaCornice(radice, modo) {
  radice?.classList?.toggle(CLASSE_PASTELLO, normalizzaCornice(modo) === 'nuovo');
}

export function scriviCornice(valore) {
  const modo = normalizzaCornice(valore);
  try { window.localStorage.setItem(CORNICE_KEY, modo); } catch { /* preferenza facoltativa */ }
  try { applicaCornice(document.documentElement, modo); } catch { /* senza documento */ }
  try { window.dispatchEvent(new CustomEvent(CORNICE_EVENTO, { detail: modo })); } catch { /* senza window */ }
  return modo;
}

// Telefono = schermo stretto (stessa soglia delle altre viste del telefono di Poliedra).
export const QUERY_TELEFONO = '(max-width: 719px)';
const telefonoOra = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(QUERY_TELEFONO).matches);

export function useCornice() {
  const [modo, setModo] = useState(() => (typeof window === 'undefined' ? 'nuovo' : leggiCornice()));
  const [telefono, setTelefono] = useState(telefonoOra);
  useEffect(() => {
    const aggiorna = () => setModo(leggiCornice());
    const mq = window.matchMedia?.(QUERY_TELEFONO);
    const schermo = () => setTelefono(telefonoOra());
    window.addEventListener(CORNICE_EVENTO, aggiorna);
    window.addEventListener('storage', aggiorna);
    mq?.addEventListener?.('change', schermo);
    return () => {
      window.removeEventListener(CORNICE_EVENTO, aggiorna);
      window.removeEventListener('storage', aggiorna);
      mq?.removeEventListener?.('change', schermo);
    };
  }, []);
  return { modo, telefono, barraNuova: modo === 'nuovo' && telefono };
}

// Barra del telefono: [id, nome, destinazione]. 'poliedron' è la gemma al centro.
export const VOCI_BARRA_TELEFONO = [
  { id: 'oggi', nome: 'Oggi', vai: 'altro' },
  { id: 'documenti', nome: 'Documenti', vai: 'documenti' },
  { id: 'poliedron', nome: 'Poliedron', gemma: true },
  { id: 'vita', nome: 'Vita', vai: 'vita' },
  { id: 'studio', nome: 'Studio', href: 'studio' },
];

// Quale voce è accesa per la vista attuale. Le sezioni che stanno dentro Vita accendono Vita;
// la chat di Poliedron accende la gemma; tutto il resto (Agenda, Da fare, Oggi…) accende Oggi.
const DENTRO_VITA = new Set(['vita', 'conti', 'banche', 'note', 'password', 'legal', 'concordato', 'diario', 'didattica', 'dati', 'foto', 'personali', 'riordino', 'auto', 'casa', 'salute', 'bimbe', 'rubrica', 'liste']);
export function voceTelefonoAttiva(vista) {
  if (vista === 'documenti') return 'documenti';
  if (vista === 'poliedron') return 'poliedron';
  if (DENTRO_VITA.has(vista)) return 'vita';
  return 'oggi';
}
