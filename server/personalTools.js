// CONNETTORE-PERSONAL (PO 2026-12-13): strumenti del connettore Personal per Claude e ChatGPT.
// Ogni chiamata usa il token dell'utente sul progetto archivio (RLS e_proprietario): nessuna
// chiave di servizio, nessun SQL libero, nessuna chiamata a modelli.
// Regole dell'archivio (poliedron/archivio/CLAUDE.md): i documenti clinici dei pazienti non
// escono mai; niente modifiche né cancellazioni; le aggiunte si fanno solo dopo «Conferma».
import { campiVoce } from '../personal/src/lib/liste.js';
import { campiContatto, campiPromemoria } from '../personal/src/lib/rubrica.js';

export const CLINICO = 'clinico_pazienti';
const MAX_TESTO = 12000;
const DURATA_RICHIESTA_MIN = 10;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
// Campi segreti che non escono mai, ovunque compaiano (chiavi di oggetti jsonb compresi).
const SEGRETO_RE = /(password|passw|pin\b|^pin|puk|cvv|cvc|otp|segret|cassaforte|codice_accesso|codice accesso|credenzial|token)/i;

const testo = (v, max = 400) => (v == null ? null : String(v).replace(/\s+/g, ' ').trim().slice(0, max) || null);
const intero = (v, def, min, max) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
const oggi = () => new Date().toISOString().slice(0, 10);
const traGiorni = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const esito = ({ data, error }) => { if (error) throw new Error(error.message || 'Errore del database'); return data; };

/** Removes secret-looking keys at any depth (PIN, password, cassaforte, …). */
export function senzaSegreti(v, depth = 0) {
  if (depth > 8 || v == null) return v;
  // Campi di «Le mie cose» / «I miei dati»: { etichetta, valore } con etichetta segreta.
  const etichettaSegreta = (x) => x && typeof x === 'object' && !Array.isArray(x) && SEGRETO_RE.test(String(x.etichetta || x.nome || x.label || x.chiave || ''));
  if (Array.isArray(v)) return v.filter((x) => !etichettaSegreta(x)).map((x) => senzaSegreti(x, depth + 1));
  if (typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      if (SEGRETO_RE.test(k) || etichettaSegreta(x)) continue;
      out[k] = senzaSegreti(x, depth + 1);
    }
    return out;
  }
  if (typeof v === 'string' && v.startsWith('data:image/')) return '[immagine]';
  return v;
}

const DOC_CAMPI = 'id,titolo,data_documento,ente,fascicolo,tipo_documento,riassunto,importo,persona,categoria,tag,azione_richiesta,azione_descrizione,urgenza,pratica_id,drive_url,email_oggetto,email_mittente,email_data,archiviato_il';
const docBreve = (d) => ({
  id: d.id, titolo: d.titolo, data: d.data_documento, ente: d.ente, fascicolo: d.fascicolo, tipo: d.tipo_documento,
  riassunto: testo(d.riassunto, 500), importo: d.importo, persona: d.persona, azione: d.azione_richiesta ? testo(d.azione_descrizione, 300) : null,
  link_drive: d.drive_url || null,
});

const S = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const num = (description, extra = {}) => ({ type: 'number', description, ...extra });
const READ = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

export const TIPI_AGGIUNTA = ['da_fare', 'scadenza', 'spesa', 'regalo', 'contatto', 'promemoria_contatto'];

export const TOOLS = [
  { name: 'cerca_documenti', title: 'Cerca documenti', annotations: READ,
    description: 'Cerca nell\'archivio personale (titolo, ente, riassunto, testo dei file). I documenti clinici dei pazienti non sono mai inclusi.',
    inputSchema: S({ testo: str('Cosa cercare, in parole semplici'), fascicolo: str('Codice del fascicolo (facoltativo), es. fiscale, utenze, veicoli, legale'), limite: num('Quanti risultati (1-30, predefinito 15)') }, ['testo']) },
  { name: 'leggi_documento', title: 'Leggi un documento', annotations: READ,
    description: 'Dettagli di un documento dell\'archivio: dati estratti, scadenze collegate e testo del file (tagliato). Mai i documenti clinici dei pazienti.',
    inputSchema: S({ id: str('ID del documento, da cerca_documenti') }, ['id']) },
  { name: 'scadenze', title: 'Scadenze', annotations: READ,
    description: 'Scadenze personali non completate (bollette, tasse, rinnovi, pratiche), in ordine di data.',
    inputSchema: S({ entro_giorni: num('Solo quelle entro N giorni (facoltativo; le scadute sono sempre incluse)'), comprese_completate: { type: 'boolean', description: 'Includi anche le completate' } }) },
  { name: 'da_fare', title: 'Da fare', annotations: READ,
    description: 'Le cose da fare aperte (promemoria nati dai documenti, passi delle pratiche, aggiunte a mano), con scadenza e priorità.',
    inputSchema: S({ comprese_gestite: { type: 'boolean', description: 'Includi anche quelle già fatte' } }) },
  { name: 'pratiche', title: 'Pratiche e Legal', annotations: READ,
    description: 'Pratiche (legali, fiscali, successione…) con stato, urgenza e scheda di sintesi. Con id: una pratica con passi, scadenze e documenti.',
    inputSchema: S({ testo: str('Filtra per parole nel titolo (facoltativo)'), id: str('ID di una pratica per il dettaglio (facoltativo)') }) },
  { name: 'le_mie_cose', title: 'Le mie cose', annotations: READ,
    description: 'Schede di Casa, Auto, Salute, Soldi, Bimbe (campi, registro, orario della scuola, impegni delle bimbe). Password e PIN non vengono mai mostrati.',
    inputSchema: S({ ambito: str('casa, auto, salute, soldi, bimbe… (facoltativo)') }) },
  { name: 'miei_dati', title: 'I miei dati', annotations: READ,
    description: 'Dati anagrafici e fiscali di Luca e delle sue società. Password e PIN non vengono mai mostrati.',
    inputSchema: S({}) },
  { name: 'banche', title: 'Banche e carte', annotations: READ,
    description: 'Conti e carte (banca, intestatario, IBAN, ultime 4 cifre, scadenza). Mai PIN, codici o cassaforte.',
    inputSchema: S({}) },
  { name: 'rubrica', title: 'Rubrica', annotations: READ,
    description: 'Contatti (professionisti, fornitori, artigiani) con i loro promemoria.',
    inputSchema: S({ testo: str('Nome, categoria o parola da cercare (facoltativo)') }) },
  { name: 'spesa_e_regali', title: 'Spesa e regali', annotations: READ,
    description: 'Lista della spesa e regali per persona (idea, ordinato, arrivato, regalato).',
    inputSchema: S({ lista: str('spesa oppure regali (facoltativo: entrambe)', { enum: ['spesa', 'regali'] }) }) },
  { name: 'concordato', title: 'Concordato', annotations: READ,
    description: 'Beni immobili (dati catastali, quote di Luca e di Anna, vincoli, valori), formalità e proposte di divisione.',
    inputSchema: S({}) },
  { name: 'prepara_aggiunta', title: 'Prepara un\'aggiunta', annotations: WRITE,
    description: 'Prepara (non salva) una nuova voce: da_fare, scadenza, spesa, regalo, contatto o promemoria_contatto. Restituisce un riepilogo e un ID: mostralo per intero e aspetta una NUOVA risposta Conferma o Annulla dell\'utente prima di conferma_richiesta. Non modifica e non cancella mai niente.',
    inputSchema: S({
      tipo: str('Cosa aggiungere', { enum: TIPI_AGGIUNTA }),
      dati: { type: 'object', description: 'da_fare: {titolo, cosa_fare?, scadenza? YYYY-MM-DD, importo?, priorita? alta|media|bassa, categoria? soldi|legale|fisco|lavoro|famiglia, pratica_id?}. scadenza: {data YYYY-MM-DD, descrizione, importo?, categoria?, ricorrenza? mensile|bimestrale|trimestrale|semestrale|annuale}. spesa: {testo, quantita?, negozio?, note?}. regalo: {testo, persona_id? (da spesa_e_regali), prezzo?, negozio?, link?, note?}. contatto: {nome, referente?, telefono?, email?, indirizzo?, sito?, categorie?[], note?}. promemoria_contatto: {contatto_id, cosa, data YYYY-MM-DD, ripeti? mai|1m|3m|6m|1a|2a, note?}.' },
    }, ['tipo', 'dati']) },
  { name: 'conferma_richiesta', title: 'Conferma o annulla', annotations: WRITE,
    description: 'Esegue o annulla un\'aggiunta preparata, solo dopo una nuova risposta esplicita dell\'utente (Conferma o Annulla). Mai nello stesso turno di prepara_aggiunta.',
    inputSchema: S({ id: str('ID restituito da prepara_aggiunta'), decisione: str('conferma oppure annulla', { enum: ['conferma', 'annulla'] }) }, ['id', 'decisione']) },
  { name: 'stato_richiesta', title: 'Stato di una richiesta', annotations: READ,
    description: 'Dice se un\'aggiunta è in attesa, eseguita, annullata, scaduta o finita in errore.',
    inputSchema: S({ id: str('ID della richiesta') }, ['id']) },
];

// ---------------------------------------------------------------- aggiunte (validazione e riepilogo)

const euro = (n) => (n == null ? '' : ` · ${Number(n).toFixed(2).replace('.', ',')} €`);
const dataIt = (d) => (d ? d.split('-').reverse().join('/') : '');
const importo = (v) => { if (v == null || v === '') return null; const n = Number(String(v).replace(',', '.')); if (!Number.isFinite(n) || n < 0) throw new Error('Importo non valido'); return Math.round(n * 100) / 100; };
const dataValida = (v, obbligatoria, nome = 'data') => {
  if (v == null || v === '') { if (obbligatoria) throw new Error(`Manca la ${nome} (YYYY-MM-DD)`); return null; }
  const s = String(v); if (!DATA_RE.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) throw new Error(`La ${nome} deve essere YYYY-MM-DD`); return s;
};
const uuidValido = (v) => /^[0-9a-f-]{36}$/i.test(String(v || ''));

/** Validates the model's fields and returns { tabella, riga, riepilogo }. Throws a readable error. */
export function preparaRiga(tipo, dati = {}) {
  if (!dati || typeof dati !== 'object' || Array.isArray(dati)) throw new Error('dati deve essere un oggetto');
  if (tipo === 'da_fare') {
    const titolo = testo(dati.titolo, 200); if (!titolo) throw new Error('Scrivi il titolo');
    const priorita = ['alta', 'media', 'bassa'].includes(dati.priorita) ? dati.priorita : 'media';
    const categoria = ['soldi', 'legale', 'fisco', 'lavoro', 'famiglia'].includes(dati.categoria) ? dati.categoria : null;
    const scadenza = dataValida(dati.scadenza, false, 'scadenza');
    const pratica_id = dati.pratica_id ? (uuidValido(dati.pratica_id) ? dati.pratica_id : (() => { throw new Error('pratica_id non valido'); })()) : null;
    const riga = { titolo, cosa_fare: testo(dati.cosa_fare, 2000), scadenza, importo: importo(dati.importo), priorita, categoria, stato: 'aperto', pratica_id, origine: 'connettore' };
    return { tabella: 'promemoria_azioni', riga, riepilogo: `Da fare: «${titolo}»${scadenza ? ` entro il ${dataIt(scadenza)}` : ''}${euro(riga.importo)} · priorità ${priorita}${categoria ? ` · ${categoria}` : ''}${riga.cosa_fare ? `\nCosa fare: ${riga.cosa_fare}` : ''}` };
  }
  if (tipo === 'scadenza') {
    const descrizione = testo(dati.descrizione, 300); if (!descrizione) throw new Error('Scrivi la descrizione');
    const data = dataValida(dati.data, true);
    const ricorrenza = dati.ricorrenza == null || dati.ricorrenza === '' ? null : (['mensile', 'bimestrale', 'trimestrale', 'semestrale', 'annuale'].includes(dati.ricorrenza) ? dati.ricorrenza : (() => { throw new Error('Ricorrenza non valida'); })());
    const riga = { data, descrizione, importo: importo(dati.importo), categoria: testo(dati.categoria, 60), ricorrenza, completata: false, storica: false };
    return { tabella: 'scadenze', riga, riepilogo: `Scadenza: «${descrizione}» il ${dataIt(data)}${euro(riga.importo)}${ricorrenza ? ` · ogni ${ricorrenza}` : ''}` };
  }
  if (tipo === 'spesa' || tipo === 'regalo') {
    const lista = tipo === 'spesa' ? 'spesa' : 'regali';
    const sorgente = { lista, testo: dati.testo, quantita: dati.quantita, note: dati.note, negozio: dati.negozio };
    if (lista === 'regali') { sorgente.persona_id = dati.persona_id || null; sorgente.prezzo = dati.prezzo; sorgente.link = dati.link; sorgente.stato = 'idea'; }
    if (sorgente.persona_id && !uuidValido(sorgente.persona_id)) throw new Error('persona_id non valido');
    for (const k of Object.keys(sorgente)) if (sorgente[k] === undefined) delete sorgente[k];
    const riga = campiVoce(sorgente);
    if (!riga.testo) throw new Error('Scrivi cosa');
    return { tabella: 'liste_voci', riga, riepilogo: lista === 'spesa' ? `Spesa: «${riga.testo}»${riga.quantita ? ` × ${riga.quantita}` : ''}${riga.negozio ? ` · ${riga.negozio}` : ''}` : `Regalo (idea): «${riga.testo}»${euro(riga.prezzo)}${riga.persona_id ? '' : ' · da smistare'}${riga.negozio ? ` · ${riga.negozio}` : ''}` };
  }
  if (tipo === 'contatto') {
    const riga = campiContatto({ nome: dati.nome, referente: dati.referente, telefono: dati.telefono, email: dati.email, indirizzo: dati.indirizzo, sito: dati.sito, note: dati.note, ...(Array.isArray(dati.categorie) ? { categorie: dati.categorie } : {}) });
    for (const k of Object.keys(riga)) if (riga[k] === undefined) delete riga[k];
    return { tabella: 'rubrica', riga, riepilogo: `Contatto: «${riga.nome}»${riga.telefono ? ` · ${riga.telefono}` : ''}${riga.email ? ` · ${riga.email}` : ''}${riga.categorie?.length ? ` · ${riga.categorie.join(', ')}` : ''}` };
  }
  if (tipo === 'promemoria_contatto') {
    if (!uuidValido(dati.contatto_id)) throw new Error('contatto_id mancante o non valido (usa rubrica)');
    const riga = { contatto_id: dati.contatto_id, ...campiPromemoria({ cosa: dati.cosa, data: dataValida(dati.data, true), ...(dati.ripeti ? { ripeti: dati.ripeti } : {}), ...(dati.note ? { note: dati.note } : {}) }) };
    return { tabella: 'rubrica_promemoria', riga, riepilogo: `Promemoria contatto: «${riga.cosa}» il ${dataIt(riga.data)}${riga.ripeti && riga.ripeti !== 'mai' ? ` · ripeti ${riga.ripeti}` : ''}` };
  }
  throw new Error(`Tipo non valido: usa ${TIPI_AGGIUNTA.join(', ')}`);
}

// ---------------------------------------------------------------- esecuzione

async function nonClinico(db, documentoId) {
  if (!documentoId) return true;
  const d = esito(await db.from('documenti').select('fascicolo').eq('id', documentoId).maybeSingle());
  return Boolean(d) && d.fascicolo !== CLINICO;
}

export async function eseguiStrumento(db, name, args = {}, ctx = {}) {
  const a = args && typeof args === 'object' ? args : {};
  switch (name) {
    case 'cerca_documenti': {
      const q = testo(a.testo, 200); if (!q) throw new Error('Scrivi cosa cercare');
      const limite = intero(a.limite, 15, 1, 30);
      const fasc = testo(a.fascicolo, 40);
      if (fasc === CLINICO) return { documenti: [], nota: 'I documenti clinici dei pazienti non sono disponibili nel connettore.' };
      const r = await db.rpc('cerca_archivio_v2', { p_testo: q, p_filtri: { poco_utili: true, ...(fasc ? { fascicoli: [fasc] } : {}) }, p_lim: limite * 2 });
      const righe = r.error ? esito(await db.rpc('cerca_documenti', { q, fasc, lim: limite * 2 })) : (r.data || []);
      return { documenti: righe.filter((d) => d && d.fascicolo !== CLINICO && !d.archiviato_il).slice(0, limite).map(docBreve) };
    }
    case 'leggi_documento': {
      if (!uuidValido(a.id)) throw new Error('ID non valido');
      const d = esito(await db.from('documenti').select(`${DOC_CAMPI},dati_estratti,nome_file_originale,luogo`).eq('id', a.id).maybeSingle());
      if (!d || d.fascicolo === CLINICO) throw new Error('Documento non trovato o non disponibile nel connettore');
      const [t, sc] = await Promise.all([
        db.from('documenti_testo').select('testo,stato').eq('documento_id', a.id).maybeSingle(),
        db.from('scadenze').select('id,data,descrizione,importo,completata').eq('documento_id', a.id).order('data'),
      ]);
      const testoFile = t.data?.testo ? String(t.data.testo) : null;
      return { documento: { ...docBreve(d), riassunto: d.riassunto, email: d.email_oggetto ? { oggetto: d.email_oggetto, mittente: d.email_mittente, data: d.email_data } : null, file: d.nome_file_originale, dati_estratti: senzaSegreti(d.dati_estratti), tag: d.tag },
        scadenze: sc.data || [], testo: testoFile ? testoFile.slice(0, MAX_TESTO) : null, testo_tagliato: Boolean(testoFile && testoFile.length > MAX_TESTO) };
    }
    case 'scadenze': {
      let q = db.from('scadenze').select('id,data,descrizione,importo,categoria,ricorrenza,completata,pratica_id,documento:documenti(id,titolo,fascicolo)').eq('storica', false).order('data').limit(300);
      if (!a.comprese_completate) q = q.eq('completata', false);
      if (a.entro_giorni != null) q = q.lte('data', traGiorni(intero(a.entro_giorni, 30, 0, 3650)));
      const righe = esito(await q).filter((s) => s.documento?.fascicolo !== CLINICO);
      return { oggi: oggi(), scadenze: righe.map((s) => ({ id: s.id, data: s.data, descrizione: s.descrizione, importo: s.importo, categoria: s.categoria, ricorrenza: s.ricorrenza, completata: s.completata, scaduta: !s.completata && s.data < oggi(), documento: s.documento ? { id: s.documento.id, titolo: s.documento.titolo } : null, pratica_id: s.pratica_id })) };
    }
    case 'da_fare': {
      let q = db.from('promemoria_azioni').select('id,titolo,ente,spiegazione,cosa_fare,scadenza,importo,priorita,stato,categoria,rimanda_al,note,pratica_id,documento:documenti(id,titolo,fascicolo)').order('scadenza', { ascending: true, nullsFirst: false }).limit(300);
      q = a.comprese_gestite ? q.neq('stato', 'rimosso') : q.eq('stato', 'aperto');
      const righe = esito(await q).filter((p) => p.documento?.fascicolo !== CLINICO);
      return { oggi: oggi(), da_fare: righe.map(({ documento, ...p }) => ({ ...p, documento: documento ? { id: documento.id, titolo: documento.titolo } : null })) };
    }
    case 'pratiche': {
      if (a.id) {
        if (!uuidValido(a.id)) throw new Error('ID non valido');
        const [p, sch, passi, sc, docs] = await Promise.all([
          db.from('pratiche').select('id,titolo,fascicolo,stato,urgenza,note,creata_il,aggiornata_il').eq('id', a.id).maybeSingle(),
          db.from('pratiche_schede').select('oggetto,controparte,autorita,importo,sintesi,punti,attenzione,parti,filo,mancanti,tipo').eq('pratica_id', a.id).maybeSingle(),
          db.from('promemoria_azioni').select('id,titolo,cosa_fare,scadenza,stato,priorita').eq('pratica_id', a.id).neq('stato', 'rimosso').order('scadenza', { nullsFirst: false }),
          db.from('scadenze').select('id,data,descrizione,importo,completata').eq('pratica_id', a.id).order('data'),
          db.from('documenti').select(DOC_CAMPI).eq('pratica_id', a.id).neq('fascicolo', CLINICO).is('archiviato_il', null).order('data_documento', { ascending: false, nullsFirst: false }).limit(60),
        ]);
        const pr = esito(p); if (!pr) throw new Error('Pratica non trovata');
        return { pratica: pr, scheda: senzaSegreti(sch.data || null), passi: passi.data || [], scadenze: sc.data || [], documenti: (docs.data || []).map(docBreve) };
      }
      let q = db.from('pratiche').select('id,titolo,fascicolo,stato,urgenza,note,aggiornata_il').neq('stato', 'archiviata').order('aggiornata_il', { ascending: false }).limit(200);
      const t = testo(a.testo, 80); if (t) q = q.ilike('titolo', `%${t.replace(/[%_,()]/g, ' ')}%`);
      const pr = esito(await q);
      const schede = pr.length ? esito(await db.from('pratiche_schede').select('pratica_id,oggetto,sintesi,controparte').in('pratica_id', pr.map((x) => x.id))) : [];
      const perId = new Map(schede.map((s) => [s.pratica_id, s]));
      return { pratiche: pr.map((x) => ({ ...x, oggetto: perId.get(x.id)?.oggetto || null, controparte: perId.get(x.id)?.controparte || null, sintesi: testo(perId.get(x.id)?.sintesi, 600) })) };
    }
    case 'le_mie_cose': {
      let q = db.from('mie_cose').select('id,ambito,tipo,nome,descrizione,campi,registro,persone,note,modificato_il').is('archiviata_il', null).order('ambito').order('ordine');
      const amb = testo(a.ambito, 40); if (amb) q = q.eq('ambito', amb.toLowerCase());
      return { cose: esito(await q).map((c) => senzaSegreti(c)) };
    }
    case 'miei_dati':
      return { dati: esito(await db.from('miei_dati').select('id,tipo,nome,descrizione,campi,persone,note').is('archiviata_il', null).order('ordine')).map((c) => senzaSegreti(c)) };
    case 'banche':
      return { banche: esito(await db.from('banche').select('id,tipo,banca,nome,intestatario,societa,iban,bic,filiale,gestore,telefono,tipo_carta,circuito,ultime4,scadenza,conto_id,plafond,note').is('archiviato_il', null)).map((b) => senzaSegreti(b)) };
    case 'rubrica': {
      const [c, p] = await Promise.all([
        db.from('rubrica').select('id,nome,referente,categorie,telefono,telefono2,email,indirizzo,sito,orari,parole,note,voto,preferito,interventi').is('archiviato_il', null).order('nome').limit(500),
        db.from('rubrica_promemoria').select('id,contatto_id,cosa,data,ripeti,avviso_giorni,note,ultimo_fatto').is('archiviato_il', null).order('data'),
      ]);
      let contatti = esito(c); const prom = esito(p);
      const t = testo(a.testo, 80)?.toLowerCase();
      if (t) contatti = contatti.filter((x) => [x.nome, x.referente, x.parole, x.note, ...(x.categorie || [])].some((v) => String(v || '').toLowerCase().includes(t)));
      return { contatti: contatti.map((x) => ({ ...x, promemoria: prom.filter((r) => r.contatto_id === x.id) })) };
    }
    case 'spesa_e_regali': {
      let q = db.from('liste_voci').select('id,lista,persona_id,testo,titolo,quantita,prezzo,preso,negozio,stato,link,note,ordinato_il,arrivato_il,etichette').is('archiviato_il', null).order('creato_il', { ascending: false }).limit(500);
      if (a.lista) q = q.eq('lista', a.lista === 'spesa' ? 'spesa' : 'regali');
      const [v, p] = await Promise.all([q, db.from('regali_persone').select('id,nome,io,note').is('archiviato_il', null).order('ordine')]);
      return { persone: esito(p), voci: esito(v) };
    }
    case 'concordato': {
      const [b, f, s] = await Promise.all([
        db.from('concordato_beni').select('*').order('ordine'),
        db.from('concordato_formalita').select('*').order('ordine'),
        db.from('divisione_scenari').select('*').order('creato_il'),
      ]);
      return { beni: esito(b), formalita: esito(f), scenari: esito(s) };
    }
    case 'prepara_aggiunta': {
      const { tabella, riga, riepilogo } = preparaRiga(a.tipo, a.dati);
      if (tabella === 'liste_voci' && riga.persona_id) {
        const p = esito(await db.from('regali_persone').select('nome').eq('id', riga.persona_id).maybeSingle());
        if (!p) throw new Error('Persona non trovata (usa spesa_e_regali)');
      }
      let testoRiepilogo = riepilogo;
      if (tabella === 'rubrica_promemoria') {
        const c = esito(await db.from('rubrica').select('nome').eq('id', riga.contatto_id).maybeSingle());
        if (!c) throw new Error('Contatto non trovato (usa rubrica)');
        testoRiepilogo += ` · per ${c.nome}`;
      }
      const r = esito(await db.from('connettore_richieste').insert({ client_id: ctx.clientId, tipo: a.tipo, tabella, dati: riga, riepilogo: testoRiepilogo, scade_il: new Date(Date.now() + DURATA_RICHIESTA_MIN * 60000).toISOString() }).select('id,scade_il').single());
      return { id: r.id, riepilogo: testoRiepilogo, scade_il: r.scade_il, istruzioni: 'Mostra il riepilogo all\'utente e chiedi Conferma o Annulla. Niente è stato ancora salvato.' };
    }
    case 'conferma_richiesta': {
      if (!uuidValido(a.id)) throw new Error('ID non valido');
      if (!['conferma', 'annulla'].includes(a.decisione)) throw new Error('decisione deve essere conferma o annulla');
      const nuovo = a.decisione === 'conferma' ? 'in_corso' : 'annullata';
      // Presa unica: solo una richiesta in attesa, non scaduta, dello stesso client.
      const presa = esito(await db.from('connettore_richieste').update({ stato: nuovo, deciso_il: new Date().toISOString() }).eq('id', a.id).eq('client_id', ctx.clientId).eq('stato', 'in_attesa').gt('scade_il', new Date().toISOString()).select('id,tabella,dati,riepilogo'));
      if (!presa?.length) {
        const s = esito(await db.from('connettore_richieste').select('stato,scade_il,esito').eq('id', a.id).eq('client_id', ctx.clientId).maybeSingle());
        if (!s) throw new Error('Richiesta non trovata');
        return { stato: s.stato === 'in_attesa' ? 'scaduta' : s.stato, esito: s.esito, nota: 'Questa richiesta non è più eseguibile: preparane una nuova se serve.' };
      }
      const rq = presa[0];
      if (nuovo === 'annullata') return { stato: 'annullata', riepilogo: rq.riepilogo };
      try {
        const salvata = esito(await db.from(rq.tabella).insert(rq.dati).select('id').single());
        await db.from('connettore_richieste').update({ stato: 'eseguita', esito: { id: salvata.id } }).eq('id', rq.id);
        return { stato: 'eseguita', id_creato: salvata.id, riepilogo: rq.riepilogo };
      } catch (e) {
        await db.from('connettore_richieste').update({ stato: 'errore', esito: { errore: String(e.message || e).slice(0, 300) } }).eq('id', rq.id);
        return { stato: 'errore', errore: String(e.message || e).slice(0, 300), nota: 'Non salvato. Non ripetere senza controllare in Personal.' };
      }
    }
    case 'stato_richiesta': {
      if (!uuidValido(a.id)) throw new Error('ID non valido');
      const s = esito(await db.from('connettore_richieste').select('id,tipo,riepilogo,stato,scade_il,esito,creato_il,deciso_il').eq('id', a.id).eq('client_id', ctx.clientId).maybeSingle());
      if (!s) throw new Error('Richiesta non trovata');
      return { ...s, stato: s.stato === 'in_attesa' && s.scade_il < new Date().toISOString() ? 'scaduta' : s.stato };
    }
    default:
      throw new Error('Strumento sconosciuto');
  }
}
