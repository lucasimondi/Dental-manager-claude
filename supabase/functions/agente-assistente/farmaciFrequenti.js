// FARMACI-FREQUENTI-CONNETTORE (PO 2026-12-17, verbatim: "Inserisci strumenti che possano
// inserire farmaci e posologia nei ricorrenti").
// Dal connettore: leggere i Farmaci frequenti dello studio (Impostazioni › Documenti,
// studio_info.farmaci_preferiti, la stessa lista usata dal modulo Ricetta e da
// prepara_ricetta_firmata) e aggiungere/modificare una voce con riepilogo → Conferma in chat.
// Regole: solo dati detti dal medico, nulla completato dal modello; solo il titolare dello
// studio (capability studio.owner, come per la ricetta firmata); la lista viene riletta alla
// conferma e, se è cambiata dopo il riepilogo, la scrittura si ferma. Nessuna rimozione dal
// connettore: si toglie una voce da Impostazioni.
import { claimProposal } from './confirmation.js';
import { resolveFarmaciPreferiti, normalizzaListaFarmaciPreferiti, normalizzaFarmacoPreferito, MAX_FARMACI_PREFERITI } from '../_shared/farmaciPreferiti.js';
import { puoFirmare } from './ricettaFirmata.js';

export const CAMPI_FARMACO = ['farmaco', 'dosaggio', 'posologia', 'durata', 'note'];

export const LEGGI_FARMACI_FREQUENTI_TOOL = Object.freeze({
  name: 'farmaci_frequenti',
  description: 'Farmaci frequenti dello studio (Impostazioni › Documenti) con dosaggio, posologia, durata e note: la stessa lista da cui la ricetta firmata prende le posologie non dette.',
  input_schema: { type: 'object', properties: {}, additionalProperties: false },
});

export const SALVA_FARMACO_FREQUENTE_TOOL = Object.freeze({
  name: 'salva_farmaco_frequente',
  description: 'Aggiunge un farmaco ai Farmaci frequenti dello studio, o modifica quello con lo stesso nome. Passa solo ciò che dice il medico: per un farmaco nuovo serve la posologia; nella modifica i campi non detti restano come sono. Non completare né suggerire nulla di tuo. Solo il titolare dello studio.',
  input_schema: {
    type: 'object',
    properties: {
      farmaco: { type: 'string', description: 'Nome come apparirà in ricetta, es. "Diflucan (fluconazolo) 150 mg".' },
      dosaggio: { type: 'string' },
      posologia: { type: 'string' },
      durata: { type: 'string' },
      note: { type: 'string' },
      sostituisci: { type: 'string', description: 'Facoltativo: nome attuale della voce da modificare, se il nome cambia.' },
    },
    required: ['farmaco'],
    additionalProperties: false,
  },
});

const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9à-ù]+/g, ' ').trim();
const riga = (f) => `${f.farmaco}${[f.dosaggio && `dosaggio ${f.dosaggio}`, f.posologia, f.durata, f.note && `note: ${f.note}`].filter(Boolean).map((t) => ` — ${t}`).join('')}`;

async function impronta(valore) {
  const bytes = new TextEncoder().encode(JSON.stringify(valore ?? null));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function leggiLista(client, studioId) {
  const [si, st] = await Promise.all([
    client.from('studio_info').select('farmaci_preferiti').eq('studio_id', studioId).maybeSingle(),
    client.from('studios').select('vertical').eq('id', studioId).maybeSingle(),
  ]);
  if (si.error) throw new Error('Farmaci frequenti non leggibili.');
  const salvata = si.data?.farmaci_preferiti ?? null;
  return { salvata, lista: resolveFarmaciPreferiti({ farmaci_preferiti: salvata, vertical: st.data?.vertical }) };
}

export async function leggiFarmaciFrequenti(client, studioId) {
  const { salvata, lista } = await leggiLista(client, studioId);
  return { origine: Array.isArray(salvata) ? 'studio' : 'lista iniziale di Poliedra', farmaci: lista.map(({ id: _id, ...f }) => f) };
}

/** Riepilogo deterministico: rifatto identico alla conferma (stesso confronto degli altri domini). */
export async function prepareFarmacoFrequente(client, input, studioId) {
  if (!await puoFirmare(client, studioId)) throw new Error('I Farmaci frequenti dal connettore li modifica solo il titolare dello studio.');
  const dettato = normalizzaFarmacoPreferito(input, 'fp_nuovo');
  if (!dettato) throw new Error('Indica il nome del farmaco.');
  for (const k of CAMPI_FARMACO) if (input[k] != null && typeof input[k] !== 'string') throw new Error('Campi del farmaco non validi.');
  const { salvata, lista } = await leggiLista(client, studioId);
  const cerca = norm(typeof input.sostituisci === 'string' && input.sostituisci.trim() ? input.sostituisci : dettato.farmaco);
  const trovati = lista.filter((f) => norm(f.farmaco) === cerca);
  if (trovati.length > 1) throw new Error(`"${dettato.farmaco}" compare più volte nei Farmaci frequenti: sistemalo in Impostazioni.`);
  const esistente = trovati[0] || null;
  if (!esistente && input.sostituisci) throw new Error(`"${input.sostituisci}" non è tra i Farmaci frequenti dello studio.`);
  if (esistente && norm(dettato.farmaco) !== cerca && lista.some((f) => norm(f.farmaco) === norm(dettato.farmaco))) throw new Error(`"${dettato.farmaco}" è già tra i Farmaci frequenti.`);
  let voce;
  if (esistente) {
    voce = { ...esistente, farmaco: dettato.farmaco };
    for (const k of CAMPI_FARMACO.slice(1)) if (typeof input[k] === 'string') voce[k] = dettato[k];
  } else {
    if (!dettato.posologia) throw new Error(`Per aggiungere "${dettato.farmaco}" dimmi la posologia.`);
    if (lista.length >= MAX_FARMACI_PREFERITI) throw new Error(`I Farmaci frequenti sono già ${MAX_FARMACI_PREFERITI}: togline uno in Impostazioni.`);
    voce = { ...dettato, id: `fp_${norm(dettato.farmaco).replace(/ /g, '_').slice(0, 50)}_${lista.length}` };
  }
  if (esistente && CAMPI_FARMACO.every((k) => (esistente[k] || '') === (voce[k] || ''))) throw new Error(`"${voce.farmaco}" è già salvato così: nessuna modifica.`);
  const nuova = normalizzaListaFarmaciPreferiti(esistente ? lista.map((f) => (f.id === esistente.id ? voce : f)) : [...lista, voce]);
  const iniziale = !Array.isArray(salvata) ? '\nLo studio usava la lista iniziale di Poliedra: verrà salvata come lista dello studio, con questa voce in più.' : '';
  const summary = esistente
    ? `Farmaci frequenti — MODIFICA\nPrima: ${riga(esistente)}\nDopo: ${riga(voce)}${iniziale}`
    : `Farmaci frequenti — NUOVO\n${riga(voce)}${iniziale}`;
  return { lista: nuova, prima: await impronta(salvata), summary, done: `${esistente ? 'Modificato' : 'Aggiunto'} nei Farmaci frequenti: ${riga(voce)}` };
}

export async function executeFarmacoFrequente(client, proposal) {
  const f = proposal.farmaci;
  if (!await puoFirmare(client, proposal.studioId)) throw new Error('Solo il titolare dello studio può modificare i Farmaci frequenti.');
  const { salvata } = await leggiLista(client, proposal.studioId);
  if (await impronta(salvata) !== f.prima) throw new Error('I Farmaci frequenti sono cambiati dopo il riepilogo: prepara di nuovo la richiesta.');
  await claimProposal(client, proposal);
  const { data, error } = await client.from('studio_info').update({ farmaci_preferiti: f.lista }).eq('studio_id', proposal.studioId).select('studio_id');
  if (error || !Array.isArray(data) || data.length !== 1) return { text: 'Esito non confermato: controlla i Farmaci frequenti in Impostazioni prima di ripetere.', changed: ['studio_info'], uncertain: true };
  return { text: `Fatto. ${f.done}`, changed: ['studio_info'] };
}
