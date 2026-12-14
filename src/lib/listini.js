// LISTINI-CONVENZIONI (PO 2026-12-13): listini convenzionati (es. «Argonauti») associati al paziente.
// Tabella `listini`: { id, nome, prezzi: { "<pricelist.id>": prezzo }, vociExtra: [{ nome, cat, prezzo }] }.
// Paziente con `listinoId` → le voci del listino base hanno il prezzo del suo listino quando c'è,
// altrimenti il prezzo base; le voci extra esistono solo per i pazienti di quel listino.
// Nessuna formula finanziaria: cambia solo il prezzo proposto quando si sceglie una voce.
import { useMemo, useSyncExternalStore } from 'react';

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

const numero = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function listinoDelPaziente(patient, listini = []) {
  const id = patient?.listinoId;
  if (id === null || id === undefined || id === '') return null;
  return listini.find((l) => String(l.id) === String(id)) || null;
}

/** Listino base con i prezzi del listino del paziente (stesso ordine, stesse voci + voci extra). */
export function pricelistPerPaziente(pricelist = [], patient, listini = []) {
  const listino = listinoDelPaziente(patient, listini);
  if (!listino) return pricelist;
  const prezzi = listino.prezzi && typeof listino.prezzi === 'object' ? listino.prezzi : {};
  const nomi = new Set();
  const base = pricelist.map((item) => {
    nomi.add(String(item?.nome || '').trim().toLowerCase());
    const prezzo = numero(prezzi[String(item?.id)]);
    return prezzo === null ? item : { ...item, prezzo, prezzoBase: item.prezzo, listinoNome: listino.nome };
  });
  const extra = (Array.isArray(listino.vociExtra) ? listino.vociExtra : [])
    .filter((v) => typeof v?.nome === 'string' && v.nome.trim() && numero(v.prezzo) !== null
      && !nomi.has(v.nome.trim().toLowerCase()))
    .map((v, i) => ({ id: `listino-${listino.id}-${i}`, nome: v.nome.trim(), cat: v.cat || 'Altro', prezzo: numero(v.prezzo), listinoNome: listino.nome, soloListino: true }));
  return [...base, ...extra];
}

export function usePricelistPaziente(pricelist, patient) {
  const listini = useListini();
  const listinoId = patient?.listinoId ?? null;
  return useMemo(() => pricelistPerPaziente(pricelist, { listinoId }, listini), [pricelist, listinoId, listini]);
}

export function nomeListinoPaziente(patient, listini = getListiniCorrenti()) {
  return listinoDelPaziente(patient, listini)?.nome || '';
}

/** Normalizza un listino prima del salvataggio (prezzi numerici ≥ 0, voci extra pulite). */
export function normalizzaListino({ nome, prezzi = {}, vociExtra = [], note = null }) {
  const p = {};
  Object.entries(prezzi || {}).forEach(([k, v]) => { const n = numero(v); if (n !== null && /^\d+$/.test(String(k))) p[k] = n; });
  const x = (vociExtra || [])
    .map((v) => ({ nome: String(v?.nome || '').trim(), cat: String(v?.cat || '').trim() || 'Altro', prezzo: numero(v?.prezzo) }))
    .filter((v) => v.nome && v.prezzo !== null);
  return { nome: String(nome || '').trim().slice(0, 80), prezzi: p, vociExtra: x, note: note || null };
}
