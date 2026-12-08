/* NAV-TELEFONO (PO 2026-12-08: "dammi opzione di passare da b a d, così io provo nel tempo e ti dico;
   Poliedron non deve mai sparire… deve esserci la gemma senza contorno").
   Due modi di navigare sul telefono, scelti in Impostazioni › Aspetto e salvati su questo dispositivo:
   - 'barra' (B): barra fissa in fondo con Agenda · Documenti/Pazienti · gemma · Studio · Personale.
   - 'gemma' (D): niente barra, solo la gemma in basso a destra; toccandola il pannello di Poliedron
     mostra anche tutte le sezioni. */
import { useEffect, useState } from 'react';

export const NAV_TELEFONO_KEY = 'poliedra_nav_telefono';
export const NAV_TELEFONO_EVENTO = 'poliedra-nav-telefono';
export const NAV_TELEFONO_MODI = Object.freeze(['barra', 'gemma']);

export const normalizzaNavTelefono = (valore) => (valore === 'gemma' ? 'gemma' : 'barra');

export function leggiNavTelefono() {
  try { return normalizzaNavTelefono(window.localStorage.getItem(NAV_TELEFONO_KEY)); } catch { return 'barra'; }
}

export function scriviNavTelefono(valore) {
  const modo = normalizzaNavTelefono(valore);
  try { window.localStorage.setItem(NAV_TELEFONO_KEY, modo); } catch { /* preferenza facoltativa */ }
  try { window.dispatchEvent(new CustomEvent(NAV_TELEFONO_EVENTO, { detail: modo })); } catch { /* ambiente senza window */ }
  return modo;
}

export function useNavTelefono() {
  const [modo, setModo] = useState(() => (typeof window === 'undefined' ? 'barra' : leggiNavTelefono()));
  useEffect(() => {
    const aggiorna = () => setModo(leggiNavTelefono());
    window.addEventListener(NAV_TELEFONO_EVENTO, aggiorna);
    window.addEventListener('storage', aggiorna);
    return () => {
      window.removeEventListener(NAV_TELEFONO_EVENTO, aggiorna);
      window.removeEventListener('storage', aggiorna);
    };
  }, []);
  return modo;
}
