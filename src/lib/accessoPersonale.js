// ACCESSO-PERSONALE (PO 2026-12-13: "per il mio utente, solo io ho un link diretto a personal da
// poliedron, invece isa che è admin studio rimane"). Personal ha un solo titolare per studio:
// studio_info.dock_settings.personaleTitolare = user_id. Solo quell'account vede nello Studio i
// passaggi verso Personale (tasto del dock, «Vai a Personal», scadenze/bimbe in agenda, «Personale»
// in Crea, Impostazioni › Personale, archiviazione in Personale). Senza titolare (altri studi) non
// cambia nulla. È solo interfaccia: i dati di Personal stanno in un altro progetto (archivio-documenti)
// e la RLS li dà già solo al proprietario.

export const titolarePersonale = (si) => {
  const t = si?.dock_settings?.personaleTitolare;
  return t ? String(t) : null;
};

export const personaleVisibile = (si, userId) => {
  const t = titolarePersonale(si);
  return !t || (!!userId && String(userId) === t);
};
