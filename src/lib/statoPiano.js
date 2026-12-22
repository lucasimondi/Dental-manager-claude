import { useState } from 'react';
import { supabase } from './supabase.js';
import { preventiviEmessiPiano, segnaPreventivoAccettato, annullaPreventivoAccettato } from './preventivi.js';
import { preventivoDaAccettare } from './domain/flussoPiano.js';

export const STATI_PIANO = [
  ['attivo', 'In attesa', 'Proposto, da decidere'], ['accettato', 'Accettato', 'Da fare: il paziente ha accettato'],
  ['standby', 'Standby', 'Si chiude per ora, resta salvato'], ['rifiutato', 'Non accettato', 'Il paziente non lo fa, resta salvato'],
];
/** Accettato → resta scritto quale preventivo e quando. Di nuovo in attesa o non accettato → si toglie. */
export async function registraStato(client, piano, stato, { plans = [], preventivoId } = {}) {
  if (stato === 'accettato') {
    const id = preventivoId || preventivoDaAccettare(await preventiviEmessiPiano(client, piano.id), piano, plans)?.id;
    if (id) await segnaPreventivoAccettato(client, { id, pianoId: piano.id });
  } else if (stato !== 'standby') await annullaPreventivoAccettato(client, piano.id);
}
/** Un solo modo di cambiare lo stato di un piano, ovunque si tocchi. */
export function useStatoPiano({ client, setPlans, plans }) {
  const [errore, setErrore] = useState('');
  const cambia = (id, stato, opzioni = {}) => {
    const piano = (plans || []).find((p) => String(p.id) === String(id));
    if (!piano || !setPlans) return;
    setErrore('');
    if ((piano.stato || 'attivo') !== stato) setPlans((cur) => cur.map((p) => (String(p.id) === String(id) ? { ...p, stato } : p)));
    registraStato(client || supabase, piano, stato, { plans, ...opzioni }).catch(() => setErrore('Stato del piano cambiato, ma non sono riuscito a scrivere quale preventivo è stato accettato. Riprova da «Preventivi» con «Ha accettato».'));
  };
  return { cambia, errore };
}
