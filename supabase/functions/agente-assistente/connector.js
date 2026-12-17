import { prepareImpianti, executeImpianti, STRUMENTO_IMPIANTI } from './impianti.js';
import { preparePiani, executePiani, PIANI_TOOLS } from './piani.js';
import { preparePagamenti, executePagamenti, PAGAMENTI_TOOLS } from './pagamenti.js';
import { prepareAgenda, executeAgenda } from './agenda.js';
import { preparePazienti, executePazienti, PAZIENTI_TOOLS } from './pazienti.js';
import { RICETTA_FIRMATA_TOOL, prepareRicettaFirmata, executeRicettaFirmata } from './ricettaFirmata.js';
import { LEGGI_FARMACI_FREQUENTI_TOOL, SALVA_FARMACO_FREQUENTE_TOOL, leggiFarmaciFrequenti, prepareFarmacoFrequente, executeFarmacoFrequente } from './farmaciFrequenti.js';
import { signProposal, verifyProposal, claimProposal, studioToday } from './confirmation.js';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const schema = properties => ({ type: 'object', properties, additionalProperties: false });
const patientSchema = { ...schema({ paziente_id: { type: 'integer' } }), required: ['paziente_id'] };
const DRAFTS = {
  prepara_impianti: ['registra_impianti_paziente','impianti'], prepara_preventivo: ['crea_piano_cura','piani'], prepara_incasso: ['registra_pagamento_paziente','pagamenti'],
  prepara_appuntamento: ['crea_appuntamento','agenda'], prepara_modifica_appuntamento: ['modifica_appuntamento','agenda'], prepara_annulla_appuntamento: ['elimina_appuntamento','agenda'],
  prepara_paziente: ['crea_paziente','pazienti'], prepara_modifica_paziente: ['modifica_paziente','pazienti'], prepara_nota_paziente: ['aggiungi_nota_paziente','pazienti'],
  prepara_richiamo: ['crea_richiamo','pazienti'], prepara_promemoria: ['crea_promemoria','pazienti'], prepara_impegno: ['crea_impegno_personale','pazienti'],
  prepara_ricetta_firmata: ['crea_ricetta_firmata','ricetta'], prepara_farmaco_frequente: ['salva_farmaco_frequente','farmaci'],
};
// Drafts that act on one existing patient (checked in the studio before preparing). The others
// either create the patient, act on an appointment, or have an optional patient (promemoria).
const PATIENT_DRAFTS = new Set(['registra_impianti_paziente','crea_piano_cura','registra_pagamento_paziente','crea_appuntamento','modifica_paziente','aggiungi_nota_paziente','crea_richiamo','crea_ricetta_firmata']);
const APPOINTMENT_DRAFTS = new Set(['modifica_appuntamento','elimina_appuntamento']);
const READS = ['cerca_pazienti','appuntamenti','disponibilita_agenda','catalogo_prestazioni','scheda_paziente','richiami','situazione_economica','kpi_controllo_gestione','andamento_kpi'];
const DOMAIN_OF = (action) => Object.values(DRAFTS).find(([a]) => a === action)?.[1];
export function verifiedTokenClaims(header) {
  // Call ONLY after auth.getUser verified this exact bearer token.
  try { const part = header.replace(/^Bearer\s+/i,'').split('.')[1]; return JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/'))); } catch { return {}; }
}
async function clinical(client, studioId) {
  const { data, error } = await client.rpc('has_studio_capability_v1', { p_studio_id: studioId, p_capability: 'clinical.general' });
  if (error || data !== true) throw new Error('Questo connettore richiede accesso clinico generale.');
}
export async function authorizeConnector(client, claims, studioId) {
  if (!UUID.test(claims.client_id || '')) throw new Error('Sessione del connettore non valida.');
  const { data, error } = await client.from('poliedra_connector_clients').select('client_id, provider, resource_uri, enabled').eq('client_id', claims.client_id).eq('enabled', true).single();
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (error || !data || !aud.includes(data.resource_uri) || !aud.includes('authenticated') || claims.app_metadata?.studio_id !== studioId) throw new Error('Connettore non autorizzato o studio cambiato.');
  await clinical(client, studioId);
  return data;
}
export function connectorTools(allowedNames, tools) {
  const output = [];
  for (const name of READS) {
    const source = tools.find(t => t.name === name);
    if (source && allowedNames.has(name)) output.push({ name, description: source.description, inputSchema: source.input_schema, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } });
  }
  if (allowedNames.has('scheda_paziente')) {
    for (const [name, description] of [['ultimi_appuntamenti_paziente','Ultimi dieci appuntamenti passati del paziente. Una data di agenda non prova la data di chirurgia: chiedi conferma.'],['impianti_paziente','Impianti registrati del paziente.'],['piani_paziente','Piani/preventivi reali del paziente.']]) output.push({ name, description, inputSchema: patientSchema, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } });
  }
  if (allowedNames.has('farmaci_frequenti')) output.push({ name: 'farmaci_frequenti', description: LEGGI_FARMACI_FREQUENTI_TOOL.description, inputSchema: LEGGI_FARMACI_FREQUENTI_TOOL.input_schema, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } });
  for (const [name, [action]] of Object.entries(DRAFTS)) {
    const source = [...tools, STRUMENTO_IMPIANTI, ...PIANI_TOOLS, ...PAGAMENTI_TOOLS, ...PAZIENTI_TOOLS, RICETTA_FIRMATA_TOOL, SALVA_FARMACO_FREQUENTE_TOOL].find(t => t.name === action);
    const extra = action === 'registra_impianti_paziente' ? STRUMENTO_IMPIANTI.description
      : APPOINTMENT_DRAFTS.has(action) ? `${source?.description || ''} Usa l’id dell’appuntamento letto con appuntamenti.`
      : action === 'crea_ricetta_firmata' ? `${RICETTA_FIRMATA_TOOL.description} Conferma solo in chat.`
      : action === 'salva_farmaco_frequente' ? `${SALVA_FARMACO_FREQUENTE_TOOL.description} Conferma solo in chat.`
      : DOMAIN_OF(action) === 'pazienti' ? (source?.description || '').replace(/Eseguito subito se i dati sono validi\. /, '') : '';
    if (source && allowedNames.has(action)) output.push({ name, description: `Prepara un riepilogo da dati espliciti dell’utente/foto leggibile; non registra ancora. Restituisce il riepilogo da mostrare nella chat; attendi una nuova risposta Conferma o Annulla prima di usare conferma_richiesta. Il link è facoltativo. Chiedi i dati mancanti; non inventare paziente, prezzo, dente o data. ${extra}`.trim(), inputSchema: action === 'registra_pagamento_paziente' ? { ...source.input_schema, required: [...source.input_schema.required, 'data', 'metodo', 'stato'] } : source.input_schema, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } });
  }
  output.push({ name: 'conferma_richiesta', description: 'Esegui SOLO dopo aver mostrato il summary integrale all’utente e ricevuto una sua nuova risposta esplicita Conferma oppure Annulla. Non chiamare insieme alla preparazione. Esegue esclusivamente la richiesta immutabile indicata, senza aprire Poliedra. Non ripetere dopo errore/esito incerto.', inputSchema: { ...schema({ richiesta_id: { type: 'string', format: 'uuid' }, decisione: { type: 'string', enum: ['Conferma','Annulla'] } }), required: ['richiesta_id','decisione'] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } });
  output.push({ name: 'stato_richiesta', description: 'Esito della richiesta. Solo done con risultato verificato significa registrato. Non ripetere automaticamente dopo esito incerto.', inputSchema: { ...schema({ richiesta_id: { type: 'string', format: 'uuid' } }), required: ['richiesta_id'] }, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } });
  return output.map(t => ({ ...t, securitySchemes: [{ type: 'oauth2', scopes: ['openid'] }], _meta: { securitySchemes: [{ type: 'oauth2', scopes: ['openid'] }] } }));
}
async function prepareDomain(client, name, domain, args, studioId) {
  // The connector already checked the patient/appointment belongs to the studio before this call.
  const observed = { patients: new Set([args.paziente_id]), appointments: new Set([args.appuntamento_id]) };
  return domain === 'impianti' ? prepareImpianti(client, args, studioId, observed)
    : domain === 'pazienti' ? preparePazienti(client, name, args, studioId, observed)
    : domain === 'ricetta' ? prepareRicettaFirmata(client, args, studioId)
    : domain === 'farmaci' ? prepareFarmacoFrequente(client, args, studioId)
    : domain === 'piani' ? preparePiani(client, name, args, studioId, observed)
    : domain === 'pagamenti' ? preparePagamenti(client, name, args, studioId, observed)
    : prepareAgenda(client, name, args, studioId, observed);
}
export async function runConnector({ request, client, claims, studioId, userId, allowedNames, tools, secret, read, verifyGrant, jsPDF = null, log = async () => {} }) {
  const approved = await authorizeConnector(client, claims, studioId);
  if (!await verifyGrant(claims.client_id)) throw new Error('Collegamento revocato.');
  const catalog = connectorTools(allowedNames, tools);
  if (request.operation === 'tools') return { tools: catalog };
  if (request.operation !== 'call' || !catalog.some(t => t.name === request.name)) throw new Error('Strumento non consentito.');
  const args = request.arguments;
  if (!args || Array.isArray(args) || typeof args !== 'object' || JSON.stringify(args).length > 60000) throw new Error('Argomenti non validi.');
  if (request.name === 'conferma_richiesta') {
    if (!['Conferma','Annulla'].includes(args.decisione)) throw new Error('Serve una conferma esplicita dell’utente sul riepilogo.');
    const cancelled = args.decisione === 'Annulla';
    const stored = await connectorReview(client, args.richiesta_id, claims, userId, studioId, secret, allowedNames, verifyGrant, cancelled, true);
    const proposal = await verifyProposal(stored.proposal_token, secret, { userId, studioId, allowedNames });
    let out;
    try {
      if (cancelled) { await claimProposal(client, proposal); out = { text: 'Operazione annullata. Nessuna modifica eseguita.' }; }
      else {
        out = proposal.ricetta ? await executeRicettaFirmata(client, proposal, { jsPDF }) : proposal.farmaci ? await executeFarmacoFrequente(client, proposal) : proposal.impianti ? await executeImpianti(client, proposal) : proposal.pazienti ? await executePazienti(client, proposal) : proposal.piani ? await executePiani(client, proposal) : proposal.pagamenti ? await executePagamenti(client, proposal) : await executeAgenda(client, proposal);
        await log(proposal, out);
      }
    } catch { out = { text: 'Esito non confermato. Controlla i dati prima di ripetere; nessun tentativo automatico.', uncertain: true }; }
    const status = out.uncertain ? 'uncertain' : cancelled ? 'cancelled' : 'done';
    const saved = await client.from('poliedra_connector_requests').update({ status, result: { text: out.text, changed: out.changed || [], uncertain: !!out.uncertain } }).eq('id', stored.id).eq('studio_id', studioId).eq('user_id', userId).eq('client_id', claims.client_id).eq('status','pending');
    if (saved.error) return { ...out, status: 'uncertain', uncertain: true, message: 'Esito della richiesta non aggiornato: verifica prima di ripetere.' };
    return { ...out, status, richiesta_id: stored.id };
  }
  if (request.name === 'stato_richiesta') {
    if (!UUID.test(args.richiesta_id || '')) throw new Error('Richiesta non valida.');
    const { data, error } = await client.from('poliedra_connector_requests').select('id, status, result, expires_at').eq('id', args.richiesta_id).eq('studio_id', studioId).eq('user_id', userId).eq('client_id', claims.client_id).single();
    if (error || !data) throw new Error('Richiesta non disponibile.');
    return { id: data.id, result: data.result, expires_at: data.expires_at, status: data.status === 'pending' && Date.parse(data.expires_at) <= Date.now() ? 'expired' : data.status };
  }
  if (request.name === 'farmaci_frequenti') return leggiFarmaciFrequenti(client, studioId);
  const draft = DRAFTS[request.name];
  const patientRead = ['ultimi_appuntamenti_paziente','impianti_paziente','piani_paziente'].includes(request.name);
  if (!draft && !patientRead) {
    if (request.name === 'cerca_pazienti' && (typeof args.query !== 'string' || args.query.trim().length < 2 || args.query.length > 80)) throw new Error('Indica almeno due caratteri del nome.');
    return read(request.name, args);
  }
  const action = draft?.[0];
  const needsPatient = patientRead || PATIENT_DRAFTS.has(action) || (['crea_promemoria','modifica_appuntamento'].includes(action) && args.paziente_id != null);
  let patient = null;
  if (needsPatient) {
    if (!Number.isSafeInteger(args.paziente_id) || args.paziente_id <= 0) throw new Error('Scegli il paziente trovato nel gestionale.');
    const { data, error } = await client.from('patients').select('id, nome, cognome').eq('studio_id', studioId).eq('id', args.paziente_id).single();
    if (error || !data) throw new Error('Paziente non disponibile nello studio.');
    patient = data;
  } else if (args.paziente_id != null) throw new Error('Questa operazione non richiede un paziente.');
  if (APPOINTMENT_DRAFTS.has(action)) {
    if (!Number.isSafeInteger(args.appuntamento_id) || args.appuntamento_id <= 0) throw new Error('Indica l’appuntamento letto con appuntamenti.');
    const { data, error } = await client.from('appointments').select('id').eq('studio_id', studioId).eq('id', args.appuntamento_id).single();
    if (error || !data) throw new Error('Appuntamento non disponibile nello studio.');
  }
  if (patientRead) {
    if (request.name === 'piani_paziente') return read('storico_paziente', args);
    const implants = request.name === 'impianti_paziente';
    let query = client.from(implants ? 'implants' : 'appointments').select(implants ? 'id, dente, data_inserimento, marca, modello, lotto, diametro, lunghezza' : 'id, data, ora, durata, tipo, stato').eq('studio_id', studioId).eq('paziente_id', patient.id);
    if (!implants) query = query.lte('data', studioToday());
    const out = await query.order(implants ? 'data_inserimento' : 'data', { ascending: false }).limit(implants ? 100 : 10);
    if (out.error) throw new Error('Lettura non disponibile.');
    return { paziente: patient, risultati: out.data || [] };
  }
  const [name, domain] = draft;
  if (domain === 'pagamenti' && (!args.data || !args.metodo || !args.stato)) throw new Error('Indica data, metodo e se il pagamento è stato ricevuto.');
  if (domain === 'agenda' && args.forza_sovrapposizione === true) throw new Error('Scegli uno slot libero, nessuna sovrapposizione forzata dal connettore.');
  const prepared = await prepareDomain(client, name, domain, args, studioId);
  const id = crypto.randomUUID(), expiresAt = Date.now() + 10 * 60 * 1000;
  const proposal = { id, userId, studioId, name, [domain]: prepared, expiresAt, connectorClientId: claims.client_id, connectorInput: args };
  const token = await signProposal(proposal, secret);
  if (token.length > 32000 || prepared.summary.length > 16000) throw new Error('Troppi dati: dividi la richiesta.');
  const { error: saveError } = await client.from('poliedra_connector_requests').insert({ id, studio_id: studioId, user_id: userId, client_id: claims.client_id, proposal_token: token, summary: prepared.summary, expires_at: new Date(expiresAt).toISOString() });
  if (saveError) throw new Error('Riepilogo non confermato. Controlla Richieste assistenti prima di riprovare.');
  const review = new URL('/connector/review', approved.resource_uri); review.searchParams.set('id', id);
  return { richiesta_id: id, status: 'pending', summary: prepared.summary, review_url: review.href, expires_at: new Date(expiresAt).toISOString(), message: 'Mostra il riepilogo completo qui in chat e chiedi Conferma o Annulla. Attendi una nuova risposta dell’utente prima di chiamare conferma_richiesta. Nessun dato ancora registrato; il link è facoltativo.' };
}
export async function connectorReview(client, id, claims, userId, studioId, secret, allowedNames, verifyGrant, cancelled = false, delegated = false) {
  if ((!delegated && claims.client_id) || (delegated && !claims.client_id) || !UUID.test(id || '')) throw new Error('Apri il riepilogo dal tuo accesso personale a Poliedra.');
  await clinical(client, studioId);
  const { data, error } = await client.from('poliedra_connector_requests').select('id, client_id, proposal_token, status, expires_at').eq('id', id).eq('studio_id', studioId).eq('user_id', userId).single();
  if (error || !data || data.status !== 'pending' || Date.parse(data.expires_at) <= Date.now()) throw new Error('Richiesta scaduta, già gestita o non disponibile.');
  if (delegated && data.client_id !== claims.client_id) throw new Error('La richiesta appartiene a un altro connettore.');
  const active = await client.from('poliedra_connector_clients').select('client_id').eq('client_id', data.client_id).eq('enabled', true).single();
  if (active.error || !active.data || !await verifyGrant(data.client_id)) throw new Error('Collegamento revocato.');
  const proposal = await verifyProposal(data.proposal_token, secret, { userId, studioId, allowedNames });
  if (proposal.id !== id || proposal.connectorClientId !== data.client_id) throw new Error('Riepilogo non valido.');
  const domain = Object.values(DRAFTS).find(([action]) => action === proposal.name)?.[1];
  if (!domain || !proposal.connectorInput) throw new Error('Riepilogo non valido.');
  if (cancelled) return data;
  const fresh = await prepareDomain(client, proposal.name, domain, proposal.connectorInput, studioId);
  if (JSON.stringify(fresh) !== JSON.stringify(proposal[domain])) throw new Error('I dati sono cambiati dopo il riepilogo: aggiorna la richiesta dalla chat prima di registrare.');
  return data;
}
