// RADIOGRAFIE: percorsi nell'archivio protetto `patient-files` (stesse regole di accesso dello
// studio: la prima cartella è sempre l'id del paziente). Nessuna tabella nuova.
//   <paziente>/rx/<data>_LABEL_<nome>            radiografia (foto o DICOM)
//   <paziente>/rx/meta/<file>.json               misure e disegni
//   <paziente>/rx/meta/<file>.jpg                anteprima dei DICOM
export const BUCKET_RX = 'patient-files';
export const cartellaRx = (pid) => `${pid}/rx`;
export const cartellaMeta = (pid) => `${pid}/rx/meta`;
export const percorsoRx = (pid, nome) => `${cartellaRx(pid)}/${nome}`;
export const percorsoDisegni = (pid, nome) => `${cartellaMeta(pid)}/${nome}.json`;
export const percorsoAnteprima = (pid, nome) => `${cartellaMeta(pid)}/${nome}.jpg`;

export const nomeSicuro = (nome) => String(nome || 'radiografia').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120);

/** Nome con cui salvare il file; i DICOM senza estensione prendono .dcm per riconoscerli dopo. */
export function nomeArchivio(nome, { dicom = false, adesso = Date.now() } = {}) {
  let n = nomeSicuro(nome);
  if (dicom && !/\.(dcm|dicom)$/i.test(n)) n += '.dcm';
  return `${adesso}_LABEL_${n}`;
}

export const eDicom = (nome) => /\.(dcm|dicom)$/i.test(nome || '');
export const eImmagine = (nome) => /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif)$/i.test(nome || '');

/** Etichetta leggibile e data di caricamento dal nome in archivio. */
export function datiDaNome(nome) {
  const [ts, resto] = String(nome).split('_LABEL_');
  const etichetta = (resto || nome).replace(/\.[^.]+$/, '');
  const n = Number(ts);
  const data = Number.isFinite(n) && n > 1e12 ? new Date(n) : null;
  return { etichetta, data, dicom: eDicom(nome) };
}
