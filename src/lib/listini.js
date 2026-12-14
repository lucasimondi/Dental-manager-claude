// LISTINI-CONVENZIONI (PO 2026-12-13): listini convenzionati (es. «Argonauti») associati al paziente.
// Tabella `listini`: { id, nome, prezzi: { "<pricelist.id>": prezzo }, vociExtra: [{ nome, cat, prezzo }] }.
// Paziente con `listinoId` → le voci del listino base hanno il prezzo del suo listino quando c'è,
// altrimenti il prezzo base; le voci extra esistono solo per i pazienti di quel listino.
// Nessuna formula finanziaria: cambia solo il prezzo proposto quando si sceglie una voce.
import { useMemo, useSyncExternalStore } from 'react';
import { pricelistPerPaziente, listinoDelPaziente } from '../../supabase/functions/_shared/listiniCore.js';

export { pricelistPerPaziente, listinoDelPaziente, normalizzaListino } from '../../supabase/functions/_shared/listiniCore.js';

let correnti = [];
const ascoltatori = new Set();

export function setListiniCorrenti(lista) {
  correnti = Array.isArray(lista) ? lista : [];
  ascoltatori.forEach((fn) => fn());
}

export function getListiniCorrenti() { return correnti; }

function iscrivi(fn) { ascoltatori.add(fn); return () => ascoltatori.delete(fn); }

export function useListini() {
  return useSyncExternalStore(iscrivi, getListiniCorrenti, getListiniCorrenti);
}

export function usePricelistPaziente(pricelist, patient) {
  const listini = useListini();
  const listinoId = patient?.listinoId ?? null;
  return useMemo(() => pricelistPerPaziente(pricelist, { listinoId }, listini), [pricelist, listinoId, listini]);
}

export function nomeListinoPaziente(patient, listini = getListiniCorrenti()) {
  return listinoDelPaziente(patient, listini)?.nome || '';
}

