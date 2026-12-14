/* Layout dei documenti medici in PDF: la logica vive in
   supabase/functions/_shared/documentiPdf.js (condivisa con l'Edge). */
import { jsPDF } from 'jspdf';
import { DEF_DOCUMENTI_SETTINGS } from '../utils.js';
import * as condiviso from '../../../supabase/functions/_shared/documentiPdf.js';

export const { studioIntestazione, createPdfLayout, nomeFilePaziente, nomeFileDaNome } = condiviso;

/** La ricetta medica in PDF: { dataUrl, filename, titolo, tipoDoc }. */
export const buildRicettaPdf = (params) => condiviso.buildRicettaPdf({ jsPDF, ...params });

/** Saves the PDF in the patient's archive when the studio keeps that document type. Returns the row or null. */
export async function archiviaDocumento(client, { si, studioId, paziente, tipoDoc, titolo, data, dataUrl }) {
  const settings = { ...DEF_DOCUMENTI_SETTINGS, ...(si?.documenti_settings || {}) };
  if (!client || !settings[tipoDoc] || !studioId) return null;
  const { data: saved, error } = await client.from('documenti_medici').insert([{
    studio_id: studioId,
    paziente_id: paziente.id,
    paziente_nome: `${paziente.nome} ${paziente.cognome}`,
    tipo: tipoDoc,
    titolo,
    data,
    pdf_base64: dataUrl,
  }]).select('id, tipo, titolo, data, paziente_id, created_at').single();
  return error ? null : saved;
}
