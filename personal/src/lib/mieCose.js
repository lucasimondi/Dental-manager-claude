// APP-AUTO-CASA-SALUTE (PO 2026-11-25): tre app di Personal, anche installabili a parte sulla Home del telefono:
// «Auto e motori» (veicoli con foto, assicurazione, bollo, revisione, tagliandi), «Casa» (immobili con utenze,
// catasto, assicurazione, manutenzioni) e «Salute» (persone con medico, tessera, allergie, controlli periodici).
// Una scheda per cosa (un'auto, una casa, una persona) nella tabella `mie_cose`; i campi sono un elenco libero
// (si aggiungono senza cambiare il database), le date con «avviso» diventano scadenze. Qui solo dati e testo,
// senza React: l'app e i test usano le stesse funzioni.
const esito = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
import { campoOrarioPulito, lezioneValida, oraValida } from './bimbeScuola.js'; // BIMBE-SCUOLA
import { adultoValido, campoSimboloPulito, chiValido, COLORI_BIMBE, quotaValida } from './bimbeFamiglia.js'; // BIMBE-CASA

const pulito = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export const COLORI = ['blu', 'ambra', 'verde', 'viola', 'cielo', 'rosa'];
export const TIPI_CAMPO = [['testo', 'Testo'], ['data', 'Data'], ['numero', 'Numero'], ['password', 'Password']]; // BIMBE-PASSWORD: nascosta, «Mostra»
export const CAMPI_CONTATTO = [['ruolo', 'Ruolo'], ['nome', 'Nome'], ['telefono', 'Telefono'], ['email', 'Email'], ['indirizzo', 'Indirizzo'], ['note', 'Note']];

// t = testo (predefinito), d = data, da = data con avviso (scadenza), n = numero
const C = (gruppo, etichetta, t = '') => ({ gruppo, etichetta, tipo: t.startsWith('d') ? 'data' : t === 'n' ? 'numero' : t === 'p' ? 'password' : 'testo', avviso: t === 'da' });

const VEICOLO = [
  C('veicolo', 'Marca e modello'), C('veicolo', 'Targa'), C('veicolo', 'Telaio (VIN)'), C('veicolo', 'Immatricolazione', 'd'), C('veicolo', 'Alimentazione'), C('veicolo', 'Km attuali', 'n'),
  C('assicurazione', 'Compagnia'), C('assicurazione', 'Numero polizza'), C('assicurazione', 'Agenzia / agente'), C('assicurazione', 'Scadenza assicurazione', 'da'),
  C('scadenze', 'Scadenza bollo', 'da'), C('scadenze', 'Prossima revisione', 'da'),
  C('manutenzione', 'Ultimo tagliando', 'd'), C('manutenzione', 'Km ultimo tagliando', 'n'), C('manutenzione', 'Prossimo tagliando', 'da'), C('manutenzione', 'Prossimo tagliando a km', 'n'),
  C('manutenzione', 'Gomme montate'), C('manutenzione', 'Cambio gomme', 'da'),
];

export const AMBITI = {
  auto: {
    id: 'auto', nome: 'Auto e motori', breve: 'Auto', colore: '#C46A1B', cosa: 'veicolo',
    sotto: 'Foto, assicurazione, bollo, revisione, tagliandi',
    gruppi: [['veicolo', 'Veicolo'], ['assicurazione', 'Assicurazione'], ['scadenze', 'Bollo e revisione'], ['manutenzione', 'Tagliandi e gomme'], ['altro', 'Altro']],
    // PO 2026-11-25: «le multe non inerenti bisogna metterle in sezione multe» → scheda «Multe e pedaggi».
    tipi: [['auto', 'Auto'], ['moto', 'Moto'], ['barca', 'Barca'], ['multe', 'Multe e pedaggi'], ['altro', 'Altro']],
    base: {
      auto: VEICOLO,
      moto: VEICOLO,
      barca: [C('veicolo', 'Modello'), C('veicolo', 'Nome'), C('veicolo', 'Sigla iscrizione'), C('veicolo', 'Motori'), C('veicolo', 'Ore motore', 'n'), C('veicolo', 'Posto barca'),
        C('assicurazione', 'Compagnia'), C('assicurazione', 'Numero polizza'), C('assicurazione', 'Scadenza assicurazione', 'da'),
        C('scadenze', 'Certificato di sicurezza', 'da'), C('manutenzione', 'Ultimo tagliando motori', 'd'), C('manutenzione', 'Prossimo tagliando', 'da')],
      multe: [C('altro', 'Prossimo pagamento entro', 'da'), C('altro', 'Come pagare')],
      altro: [C('veicolo', 'Descrizione'), C('veicolo', 'Targa / matricola'), C('assicurazione', 'Scadenza assicurazione', 'da')],
    },
    registro: { titolo: 'Tagliandi e interventi', voci: ['Tagliando', 'Cambio gomme', 'Revisione', 'Riparazione', 'Carrozzeria', 'Bollo', 'Assicurazione', 'Multa', 'Altro'], km: true, aggiungi: 'tagliando o intervento' },
    contatti: { titolo: 'Officina e contatti', ruoli: ['Meccanico', 'Gommista', 'Carrozziere', 'Assicurazione', 'Concessionario', 'Soccorso stradale'] },
    nuovo: 'Nuovo veicolo',
  },
  casa: {
    id: 'casa', nome: 'Casa', breve: 'Casa', colore: '#2B6FD6', cosa: 'immobile',
    sotto: 'Utenze, catasto, assicurazione, manutenzioni',
    gruppi: [['immobile', 'Immobile'], ['catasto', 'Catasto'], ['utenze', 'Utenze'], ['assicurazione', 'Assicurazione'], ['manutenzione', 'Manutenzioni e scadenze'], ['altro', 'Altro']],
    tipi: [['casa', 'Casa'], ['ufficio', 'Studio / ufficio'], ['box', 'Box / cantina'], ['terreno', 'Terreno'], ['altro', 'Altro']],
    base: {
      casa: [C('immobile', 'Indirizzo'), C('immobile', 'Titolo (proprietà, affitto…)'), C('immobile', 'Intestatario'),
        C('catasto', 'Foglio'), C('catasto', 'Particella'), C('catasto', 'Subalterno'), C('catasto', 'Categoria'), C('catasto', 'Rendita'),
        C('utenze', 'Luce: fornitore'), C('utenze', 'POD'), C('utenze', 'Gas: fornitore'), C('utenze', 'PDR'), C('utenze', 'Acqua: gestore'), C('utenze', 'Codice utenza acqua'), C('utenze', 'Internet'),
        C('assicurazione', 'Compagnia'), C('assicurazione', 'Numero polizza'), C('assicurazione', 'Scadenza assicurazione', 'da'),
        C('manutenzione', 'Revisione caldaia', 'da'), C('manutenzione', 'Controllo fumi (bollino)', 'da'), C('manutenzione', 'Pulizia canna fumaria', 'da'), C('manutenzione', 'Pulizia condizionatori', 'da')],
      ufficio: null, box: null,
      terreno: [C('immobile', 'Località'), C('immobile', 'Intestatario'), C('catasto', 'Foglio'), C('catasto', 'Particella'), C('catasto', 'Qualità / classe'), C('catasto', 'Reddito dominicale')],
      altro: [C('immobile', 'Descrizione'), C('immobile', 'Indirizzo')],
    },
    registro: { titolo: 'Lavori e manutenzioni', voci: ['Caldaia', 'Idraulico', 'Elettricista', 'Condizionatori', 'Lavori', 'Pulizie', 'Altro'], km: false, aggiungi: 'lavoro' },
    contatti: { titolo: 'Contatti', ruoli: ['Amministratore', 'Idraulico', 'Elettricista', 'Caldaista', 'Tecnico', 'Proprietario', 'Inquilino'] },
    nuovo: 'Nuovo immobile',
  },
  salute: {
    id: 'salute', nome: 'Salute', breve: 'Salute', colore: '#B4235A', cosa: 'persona',
    sotto: 'Medico, tessera, allergie, controlli, esami',
    gruppi: [['persona', 'Dati'], ['medico', 'Medico e tessera'], ['clinica', 'Allergie e terapie'], ['controlli', 'Controlli periodici'], ['altro', 'Altro']],
    tipi: [['persona', 'Persona'], ['animale', 'Animale'], ['altro', 'Altro']],
    base: {
      persona: [C('persona', 'Nome e cognome'), C('persona', 'Data di nascita', 'd'), C('persona', 'Gruppo sanguigno'), C('persona', 'Codice fiscale'),
        C('medico', 'Medico di base'), C('medico', 'Telefono medico'), C('medico', 'Tessera sanitaria: scadenza', 'da'), C('medico', 'Esenzioni'),
        C('clinica', 'Allergie'), C('clinica', 'Patologie'), C('clinica', 'Farmaci abituali'),
        C('controlli', 'Analisi del sangue', 'da'), C('controlli', 'Controllo dentista', 'da'), C('controlli', 'Visita oculistica', 'da'), C('controlli', 'Prossimo vaccino', 'da')],
      animale: [C('persona', 'Nome'), C('persona', 'Specie e razza'), C('persona', 'Microchip'), C('medico', 'Veterinario'), C('controlli', 'Prossimo vaccino', 'da'), C('controlli', 'Antiparassitario', 'da')],
      altro: [C('persona', 'Descrizione')],
    },
    registro: { titolo: 'Visite ed esami', voci: ['Visita', 'Esame del sangue', 'Esame strumentale', 'Vaccino', 'Dentista', 'Ricovero', 'Altro'], km: false, aggiungi: 'visita o esame' },
    contatti: { titolo: 'Medici e specialisti', ruoli: ['Medico di base', 'Dentista', 'Specialista', 'Farmacia', 'Ospedale'] },
    nuovo: 'Nuova persona',
  },
};
// BIMBE-PASSWORD (PO 2026-12-06: "Metti anche sezione password e poi si può collegare a classroom ?"): account della
// scuola e password, visibili a chi entra in Bimbe (Luca, la mamma, le bimbe), nascoste finché non si tocca «Mostra».
export const ACCOUNT_BIMBE = [C('account', 'Account Google della scuola (Classroom)'), C('account', 'Password Google della scuola', 'p'),
  C('account', 'Registro elettronico: utente'), C('account', 'Registro elettronico: password', 'p')];
const ETICHETTA_CLASSROOM = /^account google della scuola/i;
// Classroom si apre con l'account della scuola della bimba (authuser accetta l'email).
export function indirizzoClassroom(s) {
  const email = pulito((s.campi || []).find((c) => ETICHETTA_CLASSROOM.test(pulito(c.etichetta)))?.valore).toLowerCase();
  return `https://classroom.google.com/${/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? `?authuser=${encodeURIComponent(email)}` : ''}`;
}
// BIMBE (PO 2026-12-05): una scheda per bimba: dati, scuola, salute, taglie, attività; registro di visite,
// colloqui e attività; contatti di scuola, pediatra, babysitter.
AMBITI.bimbe = {
  id: 'bimbe', nome: 'Bimbe', breve: 'Bimbe', colore: '#8B5CF6', cosa: 'bimba',
  sotto: 'Scuola, pediatra, vaccini, taglie, attività',
  gruppi: [['bimba', 'Dati'], ['documenti', 'Documenti'], ['scuola', 'Scuola'], ['orario', 'Orario'], ['account', 'Account e password'], ['salute', 'Salute'], ['taglie', 'Taglie'], ['attivita', 'Attività e sport'], ['altro', 'Altro']],
  tipi: [['bimba', 'Bimba'], ['altro', 'Altro'], ['famiglia', 'Famiglia']], // BIMBE-CASA: «Famiglia» = spese per tutte, pareggi, impegni degli adulti
  base: {
    bimba: [C('bimba', 'Nome e cognome'), C('bimba', 'Data di nascita', 'd'), C('bimba', 'Codice fiscale'), C('bimba', "Carta d'identità: scadenza", 'da'), C('bimba', 'Passaporto: scadenza', 'da'),
      C('scuola', 'Scuola'), C('scuola', 'Classe e sezione'), C('scuola', 'Maestre / insegnanti'), C('scuola', 'Orari'), C('scuola', 'Iscrizione prossimo anno', 'da'), C('scuola', 'Mensa e trasporto'),
      ...ACCOUNT_BIMBE,
      C('salute', 'Pediatra'), C('salute', 'Telefono pediatra'), C('salute', 'Allergie'), C('salute', 'Gruppo sanguigno'), C('salute', 'Prossimo vaccino', 'da'), C('salute', 'Bilancio di salute', 'da'), C('salute', 'Controllo dentista', 'da'),
      C('taglie', 'Altezza (cm)', 'n'), C('taglie', 'Peso (kg)', 'n'), C('taglie', 'Taglia vestiti'), C('taglie', 'Numero di scarpe'),
      C('attivita', 'Sport / corso'), C('attivita', 'Giorni e orari'), C('attivita', 'Certificato medico sportivo', 'da')],
    altro: [C('bimba', 'Descrizione')],
    famiglia: [C('altro', 'Accordi sulle spese')],
  },
  registro: { titolo: 'Visite, scuola e attività', voci: ['Verifica', 'Interrogazione', 'Compito', 'Pediatra', 'Vaccino', 'Dentista', 'Colloquio scuola', 'Pagella', 'Gita', 'Sport', 'Festa', 'Spesa', 'Altro'], km: false, aggiungi: 'visita, colloquio o attività' },
  contatti: { titolo: 'Contatti', ruoli: ['Pediatra', 'Scuola', 'Maestra', 'Babysitter', 'Allenatore', 'Nonni', 'Genitori amici'] },
  nuovo: 'Nuova bimba',
};
AMBITI.casa.base.ufficio = AMBITI.casa.base.casa;
AMBITI.casa.base.box = AMBITI.casa.base.casa.filter((c) => !['utenze', 'manutenzione'].includes(c.gruppo));
export const ambito = (id) => AMBITI[id] || null;
// Il registro di una scheda: per «Multe e pedaggi» le righe sono multe (senza km).
export const REGISTRO_MULTE = { titolo: 'Multe e pedaggi', voci: ['Multa', 'Pedaggio', 'Sollecito', 'Preavviso di ruolo', 'Altro'], km: false, aggiungi: 'multa o pedaggio' };
export const registroDi = (s) => (s.ambito === 'auto' && s.tipo === 'multe' ? REGISTRO_MULTE : ambito(s.ambito)?.registro);
export const ID_AMBITI = Object.keys(AMBITI);

export function nuovaCosa(idAmbito, tipo, nome = '', ordine = 0) {
  const a = ambito(idAmbito); if (!a) throw new Error('Ambito sconosciuto');
  const t = a.tipi.some(([x]) => x === tipo) ? tipo : a.tipi[0][0];
  const base = a.base[t] || a.base[a.tipi[0][0]];
  return {
    ambito: a.id, tipo: t, nome: pulito(nome) || (t === 'altro' ? 'Nuova scheda' : a.nuovo), descrizione: '', colore: COLORI[ordine % COLORI.length], ordine,
    campi: base.map((c) => ({ ...c, valore: '' })), registro: [], persone: [], foto: null, note: '',
  };
}

export const gruppiDi = (idAmbito) => ambito(idAmbito)?.gruppi || [['altro', 'Altro']];
export const campiDi = (s, gruppo) => {
  const validi = gruppiDi(s.ambito).map(([g]) => g);
  return (s.campi || []).map((c, i) => ({ ...c, i })).filter((c) => c.tipo !== 'simbolo' && (validi.includes(c.gruppo) ? c.gruppo : 'altro') === gruppo); // BIMBE-CASA: il simbolo non è un campo da leggere
};
export const daCompilare = (s) => (s.campi || []).filter((c) => c.tipo !== 'orario' && c.tipo !== 'simbolo' && !pulito(c.valore)).length;

/* ---------- date e scadenze ---------- */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const IT = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;
// Una data scritta a mano («12/03/2027») o dal selettore («2027-03-12») → «2027-03-12»; altrimenti null.
export function dataIso(v) {
  const s = pulito(v);
  let m = s.match(ISO); if (m) return s;
  m = s.match(IT); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
const oggiIso = (oggi = new Date()) => new Date(oggi.getTime() - oggi.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const giorniTra = (da, a) => Math.round((Date.UTC(...a.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0))) - Date.UTC(...da.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0)))) / 86400000);
export const dataBreve = (iso) => { const [a, m, g] = String(iso).split('-'); return `${g}/${m}/${a}`; };
export const numero = (v) => { const n = Number(String(v ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '')); return Number.isFinite(n) && String(v ?? '').trim() ? n : null; };

// 'scaduta' (passata), 'presto' (entro 30 giorni), 'ok'.
export const statoGiorni = (g) => (g < 0 ? 'scaduta' : g <= 30 ? 'presto' : 'ok');
export const quando = (g) => (g < -1 ? `scaduta da ${-g} giorni` : g === -1 ? 'scaduta ieri' : g === 0 ? 'oggi' : g === 1 ? 'domani' : g <= 60 ? `tra ${g} giorni` : `tra ${Math.round(g / 30)} mesi`);

// Le scadenze di una scheda: le date con avviso, più il tagliando a km se i km attuali ci sono quasi.
export function scadenzeDi(s, oggi = new Date()) {
  const o = oggiIso(oggi);
  const out = [];
  for (const c of s.campi || []) {
    if (!c.avviso) continue;
    const d = dataIso(c.valore); if (!d) continue;
    const g = giorniTra(o, d);
    out.push({ cosa: s.id, nome: s.nome, voce: pulito(c.etichetta), data: d, giorni: g, stato: statoGiorni(g) });
  }
  const val = (re) => numero((s.campi || []).find((c) => re.test(pulito(c.etichetta)))?.valore);
  const km = val(/^km attuali$/i), prossimi = val(/^prossimo tagliando a km$/i);
  if (km != null && prossimi != null && prossimi - km <= 1500) {
    const mancano = prossimi - km;
    out.push({ cosa: s.id, nome: s.nome, voce: 'Tagliando', km: true, data: null, giorni: mancano < 0 ? -1 : 0, stato: mancano < 0 ? 'scaduta' : 'presto',
      testo: mancano < 0 ? `superato di ${(-mancano).toLocaleString('it-IT')} km` : `tra ${mancano.toLocaleString('it-IT')} km` });
  }
  return out.sort((a, b) => a.giorni - b.giorni);
}
export const scadenzeTutte = (schede, oggi = new Date()) => schede.flatMap((s) => scadenzeDi(s, oggi)).sort((a, b) => a.giorni - b.giorni);
export const testoScadenza = (x) => x.testo || `${dataBreve(x.data)} · ${quando(x.giorni)}`;
export const daGuardare = (schede, oggi = new Date()) => scadenzeTutte(schede, oggi).filter((x) => x.stato !== 'ok').length;

/* ---------- registro (tagliandi, lavori, visite) ---------- */

export function ordinaRegistro(r = []) {
  return [...r].sort((a, b) => String(dataIso(b.data) || '').localeCompare(String(dataIso(a.data) || '')));
}
export function totaleRegistro(r = [], anno = null) {
  return r.filter((x) => !anno || String(dataIso(x.data) || '').startsWith(String(anno))).reduce((t, x) => t + (numero(x.importo) || 0), 0);
}
export const euro = (n) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });

/* ---------- testo da copiare e ricerca ---------- */

export function testoCosa(s) {
  const parti = [pulito(s.nome)];
  for (const [g, titolo] of gruppiDi(s.ambito)) {
    const r = campiDi(s, g).filter((c) => pulito(c.valore) && c.tipo !== 'password' && c.tipo !== 'orario'); // BIMBE-SCUOLA: l'orario non è testo // le password non escono con «Copia tutto»
    if (r.length) parti.push('', titolo.toUpperCase(), ...r.map((c) => `${pulito(c.etichetta)}: ${c.tipo === 'data' && dataIso(c.valore) ? dataBreve(dataIso(c.valore)) : pulito(c.valore)}`));
  }
  if (s.persone?.length) parti.push('', 'CONTATTI', ...s.persone.map(testoContatto));
  return parti.join('\n');
}
export const testoContatto = (p) => [p.ruolo && `${pulito(p.ruolo)}:`, pulito(p.nome), p.telefono && `tel. ${pulito(p.telefono)}`, p.email && pulito(p.email), p.indirizzo && `(${pulito(p.indirizzo)})`].filter(Boolean).join(' ');

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function filtra(schede, q) {
  const t = norm(q).trim();
  if (!t) return schede;
  const testo = (s) => norm([s.nome, s.descrizione, s.note, ...(s.campi || []).flatMap((c) => [c.etichetta, c.tipo === 'password' ? '' : c.valore]), ...(s.registro || []).flatMap((r) => [r.voce, r.note]), ...(s.persone || []).flatMap((p) => Object.values(p))].join(' '));
  return schede.filter((s) => t.split(/\s+/).every((p) => testo(s).includes(p)));
}

/* ---------- foto ---------- */

export const FOTO_MASSIMA = 600000; // caratteri del data URL (circa 450 KB): una foto per scheda, nel database
// Lato più lungo e qualità per stare sotto il limite: si prova a scendere finché ci sta.
export const PASSI_FOTO = [[1280, 0.8], [1280, 0.65], [1024, 0.6], [800, 0.55], [640, 0.5]];

/* ---------- salvataggio ---------- */

// Prima di salvare: niente spazi doppi, gruppi e tipi validi, righe vuote tolte.
export function campiCosa(s, idAmbito = s.ambito) {
  const a = ambito(idAmbito);
  const gruppi = gruppiDi(idAmbito).map(([g]) => g);
  const out = {};
  if ('ambito' in s) { if (!ambito(s.ambito)) throw new Error('Ambito sconosciuto'); out.ambito = s.ambito; }
  if ('nome' in s) { out.nome = pulito(s.nome); if (!out.nome) throw new Error('Scrivi il nome'); }
  if ('descrizione' in s) out.descrizione = pulito(s.descrizione) || null;
  if ('note' in s) out.note = String(s.note ?? '').trim() || null;
  if ('tipo' in s) out.tipo = a?.tipi.some(([t]) => t === s.tipo) ? s.tipo : 'altro';
  if ('colore' in s) out.colore = COLORI.includes(s.colore) || (idAmbito === 'bimbe' && COLORI_BIMBE[s.colore]) ? s.colore : COLORI[0]; // BIMBE-CASA: i colori delle bimbe
  if ('ordine' in s) out.ordine = Number(s.ordine) || 0;
  if ('foto' in s) {
    const f = s.foto || null;
    if (f && (!/^data:image\/(jpeg|png|webp);base64,/.test(f) || f.length > FOTO_MASSIMA)) throw new Error('Foto troppo grande o non valida');
    out.foto = f;
  }
  if ('campi' in s) {
    out.campi = (s.campi || []).map((c) => {
      if (c.tipo === 'orario' && gruppi.includes('orario')) return campoOrarioPulito(c); // BIMBE-SCUOLA
      if (c.tipo === 'simbolo' && idAmbito === 'bimbe') return campoSimboloPulito(c); // BIMBE-CASA
      const tipo = TIPI_CAMPO.some(([t]) => t === c.tipo) ? c.tipo : 'testo';
      const valore = tipo === 'data' ? (dataIso(c.valore) || pulito(c.valore)) : tipo === 'password' ? String(c.valore ?? '').slice(0, 200) : pulito(c.valore); // una password resta com'è
      return { gruppo: gruppi.includes(c.gruppo) ? c.gruppo : 'altro', etichetta: pulito(c.etichetta) || 'Campo', valore, tipo, avviso: tipo === 'data' && Boolean(c.avviso) };
    });
  }
  if ('registro' in s) {
    // BIMBE-SCUOLA: un impegno della scuola ha anche id, ora, ora di lezione, materia ed esito.
    out.registro = (s.registro || []).map((r) => ({ id: /^[a-z0-9]{4,24}$/.test(String(r.id ?? '')) ? r.id : '', data: dataIso(r.data) || '', voce: pulito(r.voce), km: pulito(r.km), importo: pulito(r.importo), note: pulito(r.note),
      ora: oraValida(r.ora), lezione: lezioneValida(r.lezione), materia: pulito(r.materia).slice(0, 60), esito: pulito(r.esito).slice(0, 80),
      // BIMBE-CASA: spese condivise (chi ha pagato, quota di Luca), chi accompagna, di chi è l'impegno, dove.
      pagato: adultoValido(r.pagato), quota: adultoValido(r.pagato) ? quotaValida(r.quota) : '', accompagna: adultoValido(r.accompagna), chi: chiValido(r.chi), luogo: pulito(r.luogo).slice(0, 80) }))
      .filter((r) => r.data || r.voce || r.note || r.importo)
      .map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v)));
  }
  if ('persone' in s) {
    out.persone = (s.persone || []).map((p) => Object.fromEntries(CAMPI_CONTATTO.map(([k]) => [k, pulito(p[k])]).filter(([, v]) => v)))
      .filter((p) => Object.keys(p).some((k) => k !== 'ruolo'));
  }
  return out;
}

const COLONNE = 'id, ambito, tipo, nome, descrizione, colore, ordine, foto, campi, registro, persone, note, creato_il, modificato_il';
export async function caricaCose(db, idAmbito) {
  return esito(await db.from('mie_cose').select(COLONNE).eq('ambito', idAmbito).is('archiviata_il', null).order('ordine').order('creato_il'));
}
export async function salvaCosa(db, id, campi, idAmbito) {
  return esito(await db.from('mie_cose').update(campiCosa(campi, idAmbito)).eq('id', id).select('id, modificato_il').single());
}
export async function creaCosa(db, cosa) {
  return esito(await db.from('mie_cose').insert(campiCosa(cosa)).select(COLONNE).single());
}
// Mai cancellazioni: la scheda si archivia.
export async function archiviaCosa(db, id) {
  return esito(await db.from('mie_cose').update({ archiviata_il: new Date().toISOString() }).eq('id', id).select('id').single());
}
// Scadenze di tutte le app per la Home: una sola lettura leggera (senza foto).
export async function scadenzeHome(db, oggi = new Date()) {
  const righe = esito(await db.from('mie_cose').select('id, ambito, nome, campi').is('archiviata_il', null));
  const per = Object.fromEntries(ID_AMBITI.map((id) => [id, { n: 0, guardare: 0, prossima: null }]));
  for (const s of righe) {
    const p = per[s.ambito]; if (!p) continue;
    p.n += 1;
    const sc = scadenzeDi(s, oggi);
    p.guardare += sc.filter((x) => x.stato !== 'ok').length;
    if (sc[0] && (!p.prossima || sc[0].giorni < p.prossima.giorni)) p.prossima = sc[0];
  }
  return per;
}

/* ---------- documenti e allegati (PO 2026-11-25: "inserimenti Scan o file di assicurazione e del libretto") ---------- */
// Un documento dell'archivio si collega a una scheda con il tag `cosa:<id>` (più `allegato:<tipo>` per dire cos'è):
// niente nuove colonne, i documenti restano dove sono su Drive e nell'archivio. Mai i documenti dei pazienti.
export const TIPI_ALLEGATO = {
  auto: ['Assicurazione', 'Libretto', 'Bollo', 'Revisione', 'Tagliando', 'Multa', 'Altro'],
  casa: ['Contratto / atto', 'Catasto', 'Bolletta', 'Assicurazione', 'Manutenzione', 'Altro'],
  salute: ['Referto', 'Ricetta', 'Tessera sanitaria', 'Vaccino', 'Altro'],
  bimbe: ['Scuola', 'Pagella', 'Referto', 'Vaccino', 'Certificato', 'Documento', 'Altro'],
};
export const FASCICOLO_ALLEGATI = { auto: 'veicoli', casa: 'immobili', salute: 'sanitario_famiglia', bimbe: 'famiglia_scuola' };
export const tagCosa = (id) => `cosa:${id}`;
const tagTipo = (tipo) => `allegato:${pulito(tipo).toLowerCase()}`;
export const tipoAllegato = (doc, idAmbito) => {
  const t = (doc.tag || []).find((x) => x.startsWith('allegato:'))?.slice(9);
  return (TIPI_ALLEGATO[idAmbito] || []).find((x) => x.toLowerCase() === t) || (t ? t[0].toUpperCase() + t.slice(1) : null);
};
// I nuovi tag di un documento quando si collega (o si scollega) da una scheda; gli altri tag restano.
export function tagAllegato(tag = [], id, tipo, dentro = true) {
  const altri = (tag || []).filter((t) => t !== tagCosa(id) && !(dentro && tipo && t.startsWith('allegato:')));
  return dentro ? [...altri, tagCosa(id), ...(tipo ? [tagTipo(tipo)] : [])] : altri;
}
// Valori della scheda che servono a trovare documenti già in archivio (targa, polizza, telaio, POD, PDR).
const CHIAVI_RICERCA = /^(targa|numero polizza|telaio( \(vin\))?|pod|pdr|sigla iscrizione|codice utenza acqua)$/i;
export const chiaviRicerca = (s) => [...new Set((s.campi || []).filter((c) => CHIAVI_RICERCA.test(pulito(c.etichetta)))
  .map((c) => pulito(c.valore).replace(/[^\p{L}\d]/gu, '')).filter((v) => v.length >= 5))];

const CAMPI_ALLEGATO = 'id, titolo, fascicolo, tipo_documento, data_documento, email_data, creato_il, drive_url, drive_file_id, mime_type, tag, importo, ente';
const ordinaDoc = (d) => [...d].sort((a, b) => String(b.data_documento || b.email_data || b.creato_il || '').localeCompare(String(a.data_documento || a.email_data || a.creato_il || '')));
export async function allegatiDi(db, id) {
  return ordinaDoc(esito(await db.from('documenti').select(CAMPI_ALLEGATO).contains('tag', [tagCosa(id)]).limit(200))
    .filter((d) => d.fascicolo !== 'clinico_pazienti'));
}
// Documenti già in archivio che parlano di questa cosa (nel titolo c'è la targa, la polizza, il POD…), non ancora collegati.
export async function suggeriti(db, s, collegati = []) {
  const chiavi = chiaviRicerca(s);
  if (!chiavi.length) return [];
  const righe = esito(await db.from('documenti').select(CAMPI_ALLEGATO).or(chiavi.map((k) => `titolo.ilike.*${k}*`).join(',')).limit(40));
  const gia = new Set(collegati.map((d) => d.id));
  return ordinaDoc(righe.filter((d) => d.fascicolo !== 'clinico_pazienti' && !gia.has(d.id) && !(d.tag || []).includes(tagCosa(s.id)))).slice(0, 8);
}
export async function collega(db, doc, id, tipo, dentro = true) {
  if (doc.fascicolo === 'clinico_pazienti') throw new Error('Documento non collegabile');
  const riga = esito(await db.from('documenti').select('id, tag, fascicolo').eq('id', doc.id).single());
  if (riga.fascicolo === 'clinico_pazienti') throw new Error('Documento non collegabile');
  return esito(await db.from('documenti').update({ tag: tagAllegato(riga.tag, id, tipo, dentro) }).eq('id', doc.id).select('id, tag').single());
}
