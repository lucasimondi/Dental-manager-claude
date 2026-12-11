// DOCUMENTI-NUOVO passo 3 — «Aggiungi un documento» in due passi (1 · Da dove, 2 · Controlla e salva).
// Solo funzioni pure e la lettura delle pagine di un PDF sul telefono: nessuna scrittura qui.

// Nomi che il telefono dà da solo (IMG_1234, scan_0001, 20261210_101112, documento 10-12-2026…): meglio un campo vuoto.
const NOME_AUTOMATICO = /^(img|image|dsc|dcim|pxl|photo|foto|scan|scansione|screenshot|whatsapp image|documento|document|file|cam|camscanner)?[\s_-]*[\d\s_.:-]*$/i;

export function titoloProposto(nome = '') {
  const base = String(nome).replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_]+/g, ' ').replace(/\s+-\s+|\s{2,}/g, ' ').trim();
  if (!base || NOME_AUTOMATICO.test(base)) return '';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function pesoLeggibile(byte = 0) {
  return byte < 1048576 ? `${Math.max(1, Math.round(byte / 1024))} KB` : `${(byte / 1048576).toFixed(1).replace('.', ',')} MB`;
}

export const tipoAnteprima = (file) => (file?.type?.startsWith('image/') ? 'immagine' : /pdf$/i.test(file?.type || '') || /\.pdf$/i.test(file?.name || '') ? 'pdf' : 'file');

export function rigaFile(file, pagine = null) {
  if (!file) return '';
  const parti = [pagine ? `${pagine} ${pagine === 1 ? 'pagina' : 'pagine'}` : null, pesoLeggibile(file.size)].filter(Boolean);
  return parti.join(' · ');
}

// Data valida AAAA-MM-GG (vuota = nessuna scadenza).
export const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;

// Pagine di un PDF, lette sul telefono (il file non esce). null se non si riesce.
export async function contaPagine(file) {
  if (tipoAnteprima(file) === 'immagine') return 1;
  if (tipoAnteprima(file) !== 'pdf') return null;
  try {
    const { PDFDocument } = await import('pdf-lib');
    const pdf = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
    return pdf.getPageCount();
  } catch { return null; }
}
