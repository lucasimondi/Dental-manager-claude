// RADIOGRAFIE: caricamento di una radiografia (foto o DICOM) nell'archivio protetto del paziente,
// con anteprima JPEG per i DICOM. Usato dalla scheda paziente e dall'importazione in blocco.
import { BUCKET_RX, eImmagine, nomeArchivio, percorsoAnteprima, percorsoRx } from './archivio.js';

export async function eFileDicom(file) {
  if (/\.(dcm|dicom)$/i.test(file.name) || file.type === 'application/dicom') return true;
  const testa = new Uint8Array(await file.slice(0, 132).arrayBuffer());
  return testa.length >= 132 && testa[128] === 0x44 && testa[129] === 0x49 && testa[130] === 0x43 && testa[131] === 0x4d;
}

export const eFileImmagine = (file) => /^image\//.test(file.type) || eImmagine(file.name);

// Anteprima JPEG di un DICOM (lato lungo 1280 px, con gli stessi filtri di partenza del visore), creata nel browser.
export async function anteprimaDicom(file) {
  const { leggiDicom, applicaFinestra } = await import('./dicom.js');
  const { applicaFiltri, FILTRI_PREDEFINITI } = await import('./filtri.js');
  const d = await leggiDicom(await file.arrayBuffer());
  const c = document.createElement('canvas'); c.width = d.larghezza; c.height = d.altezza;
  const ctx = c.getContext('2d');
  if (d.valori) { const img = ctx.createImageData(d.larghezza, d.altezza); applicaFinestra(d.valori, d.finestra, { monochrome1: d.monochrome1 }, img.data); applicaFiltri(img.data, d.larghezza, d.altezza, FILTRI_PREDEFINITI); ctx.putImageData(img, 0, 0); }
  else if (d.rgba) ctx.putImageData(new ImageData(d.rgba, d.larghezza, d.altezza), 0, 0);
  else { ctx.drawImage(d.bitmap, 0, 0); if (d.monochrome1) { ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); } }
  const s = Math.min(1, 1280 / Math.max(c.width, c.height));
  const t = document.createElement('canvas'); t.width = Math.round(c.width * s); t.height = Math.round(c.height * s);
  const tc = t.getContext('2d'); tc.imageSmoothingQuality = 'high';
  tc.drawImage(c, 0, 0, t.width, t.height);
  return new Promise((ok) => t.toBlob(ok, 'image/jpeg', 0.9));
}

const conTempo = (op, ms) => Promise.race([op, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

/**
 * Carica un file nella cartella radiografie del paziente.
 * Restituisce { nome, avviso } (avviso se l'anteprima del DICOM non è riuscita); lancia errore se il caricamento fallisce.
 */
export async function caricaRadiografia(client, patientId, file, { dicom, nomeVisibile } = {}) {
  const storage = client.storage.from(BUCKET_RX);
  const eDcm = dicom ?? await eFileDicom(file);
  const nome = nomeArchivio(nomeVisibile || file.name, { dicom: eDcm });
  const res = await conTempo(storage.upload(percorsoRx(patientId, nome), file, { upsert: false, contentType: eDcm ? 'application/dicom' : (file.type || 'image/jpeg') }), 180000);
  if (res.error) throw res.error;
  let avviso = '';
  if (eDcm) {
    try {
      const jpg = await anteprimaDicom(file);
      if (jpg) await conTempo(storage.upload(percorsoAnteprima(patientId, nome), jpg, { upsert: true, contentType: 'image/jpeg' }), 30000);
    } catch (e) {
      avviso = e?.message?.startsWith('Compressione') ? e.message : 'non riesco a leggerne l\'immagine.';
    }
  }
  return { nome, avviso };
}
