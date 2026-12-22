import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { elencoPreventiviEmessi, EVENTO_PREVENTIVI } from './preventivi.js';

/** Preventivi non archiviati del paziente (o dello studio), aggiornati quando se ne prepara uno.
 *  `emessi` è null finché non si sa: chi lo usa non deve dire «da inviare» senza averlo letto. */
export function usePreventiviEmessi({ client, patientId, attivo = true } = {}) {
  const db = client || supabase;
  const [emessi, setEmessi] = useState(null), [errore, setErrore] = useState(false), [giro, setGiro] = useState(0);
  const ricarica = useCallback(() => setGiro((n) => n + 1), []);
  useEffect(() => {
    window.addEventListener(EVENTO_PREVENTIVI, ricarica);
    return () => window.removeEventListener(EVENTO_PREVENTIVI, ricarica);
  }, [ricarica]);
  useEffect(() => { setEmessi(null); }, [db, patientId]);
  useEffect(() => {
    if (!attivo) return undefined;
    let vivo = true;
    elencoPreventiviEmessi(db, { patientId })
      .then((righe) => { if (vivo) { setEmessi(righe); setErrore(false); } })
      .catch(() => { if (vivo) setErrore(true); });
    return () => { vivo = false; };
  }, [db, patientId, attivo, giro]);
  return { emessi, errore, ricarica };
}
