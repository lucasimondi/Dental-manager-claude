/* Firma configurata dello studio sui PDF (condiviso app/Edge). */
export const pdfImageFormat = (dataUrl = '') => /^data:image\/jpe?g/i.test(dataUrl) ? 'JPEG' : 'PNG';

export function applyConfiguredSignature(doc, dataUrl, x, y, width = 60, height = 36) {
  if (!dataUrl) return false;
  try {
    doc.addImage(dataUrl, pdfImageFormat(dataUrl), x, y, width, height, undefined, 'FAST');
    return true;
  } catch {
    return false;
  }
}
