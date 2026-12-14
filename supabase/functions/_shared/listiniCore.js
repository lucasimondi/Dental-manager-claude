// LISTINI-CONVENZIONI (PO 2026-12-13): logica pura condivisa tra app (src/lib/listini.js) e
// Poliedron (agente-assistente). Listino = { id, nome, prezzi: {"<pricelist.id>": prezzo}, vociExtra|voci_extra: [{nome, cat, prezzo}] }.
// Paziente con listinoId|listino_id: prezzo del suo listino quando c'è, altrimenti prezzo base;
// le voci extra esistono solo per i pazienti di quel listino. Nessuna formula finanziaria.
const numero = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function listinoDelPaziente(patient, listini = []) {
  const id = patient?.listinoId ?? patient?.listino_id;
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
  const vociExtra = listino.vociExtra ?? listino.voci_extra;
  const extra = (Array.isArray(vociExtra) ? vociExtra : [])
    .filter((v) => typeof v?.nome === 'string' && v.nome.trim() && numero(v.prezzo) !== null
      && !nomi.has(v.nome.trim().toLowerCase()))
    .map((v, i) => ({ id: `listino-${listino.id}-${i}`, nome: v.nome.trim(), cat: v.cat || 'Altro', prezzo: numero(v.prezzo), listinoNome: listino.nome, soloListino: true }));
  return [...base, ...extra];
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
