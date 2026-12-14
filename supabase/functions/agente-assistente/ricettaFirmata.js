// RICETTA-FIRMATA (PO 2026-12-14, verbatim: "Voglio che la ricetta venga già firmata").
// Dal connettore: riepilogo completo → Conferma del titolare → PDF con la firma
// configurata dello studio (stessa immagine e stesso layout del modulo Ricetta
// dell'app), salvato nei documenti del paziente. Supera, per il solo connettore e
// su decisione del PO, la regola POL-AI-009 «l'AI non finalizza».
// Regole: solo farmaci/posologie detti dall'utente; solo il titolare dello studio
// (capability studio.owner) prepara e conferma; firma mancante = nessuna ricetta;
// se la firma o i dati del paziente cambiano tra riepilogo e conferma, si ferma.
import { normalizzaRicetta, MAX_FARMACI_RICETTA } from './memoria.js';
import { claimProposal, studioToday } from './confirmation.js';
import { buildRicettaPdf } from '../_shared/documentiPdf.js';

export const RICETTA_FIRMATA_TOOL = Object.freeze({
  name: 'crea_ricetta_firmata',
  description: 'Ricetta medica in PDF già firmata con la firma del titolare configurata in Impostazioni, salvata nei documenti del paziente. Solo farmaci, dosaggi, posologie e durate detti esplicitamente dal medico: non completare né suggerire nulla. Cerca prima il paziente.',
  input_schema: {
    type: 'object',
    properties: {
      paziente_id: { type: 'integer' },
      farmaci: {
        type: 'array', minItems: 1, maxItems: MAX_FARMACI_RICETTA,
        items: {
          type: 'object',
          properties: { farmaco: { type: 'string' }, dosaggio: { type: 'string' }, posologia: { type: 'string' }, durata: { type: 'string' }, note: { type: 'string' } },
          required: ['farmaco', 'posologia'],
          additionalProperties: false,
        },
      },
      data: { type: 'string', description: 'YYYY-MM-DD, default oggi. Non futura.' },
    },
    required: ['paziente_id', 'farmaci'],
    additionalProperties: false,
  },
});

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const descriviData = (iso) => new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00Z`));

async function impronta(testo) {
  const bytes = new TextEncoder().encode(testo || '');
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function puoFirmare(client, studioId) {
  const { data, error } = await client.rpc('has_studio_capability_v1', { p_studio_id: studioId, p_capability: 'studio.owner' });
  return !error && data === true;
}

async function datiFirma(client, studioId, pazienteId) {
  const [paz, studio] = await Promise.all([
    client.from('patients').select('id, nome, cognome, data_nascita').eq('studio_id', studioId).eq('id', pazienteId).single(),
    client.from('studio_info').select('nome, spec, iscr, addr1, tel, email, piva, firma_b64').eq('studio_id', studioId).maybeSingle(),
  ]);
  if (paz.error || !paz.data) throw new Error('Paziente non disponibile nello studio.');
  if (studio.error) throw new Error('Dati dello studio non leggibili: nessuna ricetta preparata.');
  const si = studio.data || {};
  if (!si.firma_b64) throw new Error('Nessuna firma caricata: aggiungila in Impostazioni › Studio prima di firmare ricette.');
  return { paziente: paz.data, si };
}

/** Riepilogo deterministico: rifatto identico alla conferma (stesso confronto degli altri domini). */
export async function prepareRicettaFirmata(client, input, studioId) {
  if (!await puoFirmare(client, studioId)) throw new Error('La ricetta firmata può prepararla e confermarla solo il titolare dello studio.');
  if (Array.isArray(input?.farmaci) && input.farmaci.some((f) => !String(f?.posologia || '').trim())) throw new Error('Per ogni farmaco serve la posologia detta dal medico.');
  const { pazienteId, farmaci } = normalizzaRicetta(input);
  const data = input?.data ?? studioToday();
  if (!RE_DATA.test(data) || data > studioToday() || Number.isNaN(Date.parse(`${data}T12:00:00Z`))) throw new Error('Data della ricetta non valida (oggi o passata).');
  const { paziente, si } = await datiFirma(client, studioId, pazienteId);
  const firma = await impronta(si.firma_b64);
  const nato = paziente.data_nascita ? ` (nato/a il ${descriviData(paziente.data_nascita)})` : '';
  const righe = farmaci.map((f, i) => `${i + 1}. ${f.farmaco}${[f.dosaggio && `dosaggio ${f.dosaggio}`, f.posologia, f.durata, f.note && `note: ${f.note}`].filter(Boolean).map((t) => ` — ${t}`).join('')}`);
  const corpo = `Paziente: ${paziente.nome} ${paziente.cognome}${nato}\nData: ${descriviData(data)}\n${righe.join('\n')}`;
  return {
    paziente: { id: paziente.id, nome: paziente.nome, cognome: paziente.cognome, data_nascita: paziente.data_nascita },
    farmaci, data, firma,
    summary: `Ricetta medica FIRMATA\n${corpo}\nFirma: quella caricata in Impostazioni (${si.nome || 'studio'}). Il PDF firmato viene salvato nei documenti del paziente.`,
    done: `Ricetta firmata salvata nei documenti di ${paziente.nome} ${paziente.cognome}\n${corpo}`,
  };
}

export async function executeRicettaFirmata(client, proposal, { jsPDF }) {
  const r = proposal.ricetta;
  if (!jsPDF) throw new Error('Generatore PDF non disponibile.');
  if (!await puoFirmare(client, proposal.studioId)) throw new Error('Solo il titolare dello studio può firmare la ricetta.');
  const { paziente, si } = await datiFirma(client, proposal.studioId, r.paziente.id);
  if (await impronta(si.firma_b64) !== r.firma) throw new Error('La firma è cambiata dopo il riepilogo: prepara di nuovo la ricetta.');
  await claimProposal(client, proposal);
  const pdf = buildRicettaPdf({ jsPDF, si, paziente: { nome: paziente.nome, cognome: paziente.cognome, dataNascita: paziente.data_nascita }, farmaci: r.farmaci, data: r.data });
  const { data: saved, error } = await client.from('documenti_medici').insert([{
    studio_id: proposal.studioId,
    paziente_id: paziente.id,
    paziente_nome: `${paziente.nome} ${paziente.cognome}`,
    tipo: 'ricetta',
    titolo: 'Ricetta medica',
    data: r.data,
    pdf_base64: pdf.dataUrl,
  }]).select('id').single();
  if (error || !saved) return { text: 'Esito non confermato: controlla i documenti del paziente prima di ripetere.', changed: ['documenti_medici'], uncertain: true };
  return { text: `Fatto. ${r.done}`, changed: ['documenti_medici'], recordId: saved.id, filename: pdf.filename };
}
