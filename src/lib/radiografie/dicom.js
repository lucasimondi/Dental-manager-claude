// RADIOGRAFIE (PO 2026-12-08: «sezione panoramica, dove possa allegare foto panoramica o proprio
// DICOM, che si possa anche misurare con righello»). Lettura di un file DICOM nel browser:
// nessun invio a servizi esterni, il file resta nell'archivio protetto del paziente.
import dicomParser from 'dicom-parser';
import { Decoder as JpegLosslessDecoder } from 'jpeg-lossless-decoder-js';

const NON_COMPRESSI = new Set(['1.2.840.10008.1.2', '1.2.840.10008.1.2.1', '1.2.840.10008.1.2.2']);
const JPEG_BASE = new Set(['1.2.840.10008.1.2.4.50', '1.2.840.10008.1.2.4.51']);
const JPEG_LOSSLESS = new Set(['1.2.840.10008.1.2.4.57', '1.2.840.10008.1.2.4.70']);

export const NOMI_COMPRESSIONE = {
  '1.2.840.10008.1.2.4.80': 'JPEG-LS', '1.2.840.10008.1.2.4.81': 'JPEG-LS',
  '1.2.840.10008.1.2.4.90': 'JPEG 2000', '1.2.840.10008.1.2.4.91': 'JPEG 2000',
  '1.2.840.10008.1.2.5': 'RLE', '1.2.840.10008.1.2.1.99': 'Deflate',
};

export class DicomNonSupportato extends Error {}

/** Riconosce un file DICOM: estensione .dcm/.dicom, oppure la firma «DICM» al byte 128. */
export function sembraDicom(nome = '', bytes) {
  if (/\.(dcm|dicom)$/i.test(nome)) return true;
  if (bytes && bytes.length > 132) return bytes[128] === 0x44 && bytes[129] === 0x49 && bytes[130] === 0x43 && bytes[131] === 0x4d;
  return false;
}

const numeri = (ds, tag) => {
  const s = ds.string(tag);
  if (!s) return [];
  return s.split('\\').map((v) => parseFloat(v)).filter((v) => Number.isFinite(v));
};

/** Millimetri per pixel dal DICOM: Pixel Spacing, altrimenti Imager Pixel Spacing diviso l'ingrandimento stimato. */
export function spaziaturaMm(ds) {
  const ps = numeri(ds, 'x00280030');
  if (ps.length && ps[0] > 0) return { mmPerPx: ps[1] > 0 ? (ps[0] + ps[1]) / 2 : ps[0], fonte: 'Pixel Spacing' };
  const ips = numeri(ds, 'x00181164');
  if (ips.length && ips[0] > 0) {
    const base = ips[1] > 0 ? (ips[0] + ips[1]) / 2 : ips[0];
    const mag = numeri(ds, 'x00181114')[0];
    return mag > 0 ? { mmPerPx: base / mag, fonte: 'Imager Pixel Spacing / ingrandimento' } : { mmPerPx: base, fonte: 'Imager Pixel Spacing' };
  }
  return null;
}

// Primo fotogramma incapsulato. Alcuni apparecchi (es. Carestream) lasciano vuota la tabella degli
// offset: con un solo fotogramma si uniscono tutti i frammenti.
function frameIncapsulato(ds, el) {
  if (el.basicOffsetTable?.length) return dicomParser.readEncapsulatedImageFrame(ds, el, 0);
  const n = el.fragments?.length || 0;
  if (!n) throw new DicomNonSupportato('Il DICOM non contiene un\'immagine leggibile.');
  return dicomParser.readEncapsulatedPixelDataFromFragments(ds, el, 0, n);
}

function decodificaJpegBase(bytes) {
  const blob = new Blob([bytes], { type: 'image/jpeg' });
  return createImageBitmap(blob);
}

/**
 * Legge un DICOM e restituisce i dati per disegnarlo.
 * { larghezza, altezza, valori: Float32Array (scala di grigi, già con rescale), min, max,
 *   finestra: { centro, ampiezza }, monochrome1, mmPerPx, fonteMm, bitmap (solo JPEG base), info }
 */
export async function leggiDicom(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  let ds;
  try { ds = dicomParser.parseDicom(bytes); } catch (e) {
    throw new DicomNonSupportato('Il file non sembra un DICOM leggibile.');
  }
  const ts = ds.string('x00020010') || '1.2.840.10008.1.2';
  const righe = ds.uint16('x00280010');
  const colonne = ds.uint16('x00280011');
  const bitAllocati = ds.uint16('x00280100') || 16;
  const conSegno = ds.uint16('x00280103') === 1;
  const campioni = ds.uint16('x00280002') || 1;
  const fotometria = (ds.string('x00280004') || 'MONOCHROME2').trim().toUpperCase();
  const pendenza = ds.floatString('x00281053') ?? 1;
  const intercetta = ds.floatString('x00281052') ?? 0;
  const el = ds.elements.x7fe00010;
  if (!el || !righe || !colonne) throw new DicomNonSupportato('Il DICOM non contiene un\'immagine.');
  const spaz = spaziaturaMm(ds);
  const info = {
    modalita: ds.string('x00080060') || '',
    data: ds.string('x00080020') || '',
    descrizione: ds.string('x0008103e') || ds.string('x00081030') || '',
    produttore: ds.string('x00080070') || '',
    trasferimento: ts,
  };
  const base = { larghezza: colonne, altezza: righe, mmPerPx: spaz?.mmPerPx || null, fonteMm: spaz?.fonte || null, info };

  if (JPEG_BASE.has(ts)) {
    const frame = el.encapsulatedPixelData ? frameIncapsulato(ds, el) : bytes.subarray(el.dataOffset, el.dataOffset + el.length);
    const bitmap = await decodificaJpegBase(frame);
    return { ...base, larghezza: bitmap.width, altezza: bitmap.height, bitmap, monochrome1: fotometria === 'MONOCHROME1' };
  }

  let grezzi; // TypedArray con i valori dei pixel del primo fotogramma
  const pixelPerFrame = righe * colonne * campioni;
  if (NON_COMPRESSI.has(ts)) {
    const off = el.dataOffset;
    if (bitAllocati === 8) grezzi = bytes.slice(off, off + pixelPerFrame);
    else if (bitAllocati === 16) {
      const buf = bytes.slice(off, off + pixelPerFrame * 2).buffer;
      if (ts === '1.2.840.10008.1.2.2') { const dv = new DataView(buf); for (let i = 0; i < pixelPerFrame; i++) dv.setUint16(i * 2, dv.getUint16(i * 2, false), true); }
      grezzi = conSegno ? new Int16Array(buf) : new Uint16Array(buf);
    } else if (bitAllocati === 32) {
      const buf = bytes.slice(off, off + pixelPerFrame * 4).buffer;
      grezzi = conSegno ? new Int32Array(buf) : new Uint32Array(buf);
    } else throw new DicomNonSupportato(`Profondità ${bitAllocati} bit non supportata.`);
  } else if (JPEG_LOSSLESS.has(ts)) {
    const frame = frameIncapsulato(ds, el);
    const out = new JpegLosslessDecoder().decompress(frame.buffer, frame.byteOffset, frame.length);
    grezzi = bitAllocati <= 8 ? new Uint8Array(out) : (conSegno ? new Int16Array(out) : new Uint16Array(out));
  } else {
    throw new DicomNonSupportato(`Compressione ${NOMI_COMPRESSIONE[ts] || ts} non ancora supportata: esporta la panoramica dal software della macchina come DICOM non compresso, JPEG o PNG.`);
  }

  if (campioni === 3) {
    // RGB a colori (raro in radiologia): lo trasformiamo in bitmap pronta.
    const rgba = new Uint8ClampedArray(righe * colonne * 4);
    const planare = ds.uint16('x00280006') === 1;
    const n = righe * colonne;
    for (let i = 0; i < n; i++) {
      rgba[i * 4] = planare ? grezzi[i] : grezzi[i * 3];
      rgba[i * 4 + 1] = planare ? grezzi[n + i] : grezzi[i * 3 + 1];
      rgba[i * 4 + 2] = planare ? grezzi[2 * n + i] : grezzi[i * 3 + 2];
      rgba[i * 4 + 3] = 255;
    }
    return { ...base, rgba };
  }

  const n = righe * colonne;
  const valori = new Float32Array(n);
  let min = Infinity; let max = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = grezzi[i] * pendenza + intercetta;
    valori[i] = v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const centri = numeri(ds, 'x00281050');
  const ampiezze = numeri(ds, 'x00281051');
  const finestra = centri.length && ampiezze.length && ampiezze[0] > 1
    ? { centro: centri[0], ampiezza: ampiezze[0] }
    : finestraAutomatica(valori, min, max);
  return { ...base, valori, min, max, finestra, monochrome1: fotometria === 'MONOCHROME1' };
}

/**
 * Finestra automatica dall'istogramma (quando il DICOM non la indica): dal 15° al 99,8° percentile,
 * così lo sfondo scuro e i pochi punti saturi non appiattiscono denti e osso.
 */
export function finestraAutomatica(valori, min, max) {
  if (!(max > min)) return { centro: min, ampiezza: 1 };
  const N = 4096; const isto = new Uint32Array(N); const k = (N - 1) / (max - min);
  for (let i = 0; i < valori.length; i++) isto[Math.round((valori[i] - min) * k)]++;
  const soglia = (q) => { let acc = 0; const t = valori.length * q; for (let j = 0; j < N; j++) { acc += isto[j]; if (acc >= t) return min + j / k; } return max; };
  const basso = soglia(0.15); const alto = soglia(0.998);
  if (!(alto - basso > (max - min) * 0.05)) return { centro: (min + max) / 2, ampiezza: Math.max(1, max - min) };
  return { centro: (basso + alto) / 2, ampiezza: alto - basso };
}

/** Valori → pixel RGBA con finestra (centro/ampiezza) e inversione. Funzione pura, testabile. */
export function applicaFinestra(valori, finestra, { inverti = false, monochrome1 = false } = {}, out) {
  const n = valori.length;
  const rgba = out || new Uint8ClampedArray(n * 4);
  const basso = finestra.centro - finestra.ampiezza / 2;
  const scala = 255 / Math.max(1e-6, finestra.ampiezza);
  const capovolgi = inverti !== monochrome1;
  for (let i = 0; i < n; i++) {
    let g = (valori[i] - basso) * scala;
    g = g < 0 ? 0 : g > 255 ? 255 : g;
    if (capovolgi) g = 255 - g;
    const j = i * 4;
    rgba[j] = g; rgba[j + 1] = g; rgba[j + 2] = g; rgba[j + 3] = 255;
  }
  return rgba;
}

/** Solo i dati anagrafici e dell'esame (senza decodificare l'immagine): per abbinare il file al paziente. */
export function leggiIntestazioneDicom(arrayBuffer) {
  let ds;
  try { ds = dicomParser.parseDicom(new Uint8Array(arrayBuffer), { untilTag: 'x7fe00010' }); } catch { return null; }
  const s = (t) => (ds.string(t) || '').trim();
  return { nome: s('x00100010'), id: s('x00100020'), nascita: s('x00100030'), dataEsame: s('x00080020'), modalita: s('x00080060'), descrizione: s('x0008103e') || s('x00081030') };
}
