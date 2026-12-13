// ACCESSO-PERSONALE (PO 2026-12-13: "Utente Isa Bergese può vedere solo studio non personal … mettimi
// nella condizione di poterlo fare"). L'admin sceglie, per ogni utente dello studio, se nello Studio
// compaiono i passaggi verso Personale (tasto del dock, «Vai a Personal», scadenze/bimbe in agenda,
// «Personale» in Crea, Impostazioni › Personale, archiviazione in Personale).
// Salvato in studio_info.dock_settings.personaleNascosto = [user_id, ...]: elenco di chi NON lo vede,
// così per tutti gli altri non cambia nulla. È solo interfaccia: i dati di Personal stanno in un altro
// progetto (archivio-documenti) e la RLS li dà già solo al proprietario.

const elenco = (si) => (Array.isArray(si?.dock_settings?.personaleNascosto) ? si.dock_settings.personaleNascosto.map(String) : []);

export const personaleVisibile = (si, userId) => !userId || !elenco(si).includes(String(userId));

export function conPersonaleNascosto(si, userId, nascosto) {
  const id = String(userId);
  const altri = elenco(si).filter((x) => x !== id);
  return { ...(si?.dock_settings || {}), personaleNascosto: nascosto ? [...altri, id] : altri };
}
