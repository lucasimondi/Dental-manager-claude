// HOME-STILE-A — logica del widget Post-it (senza React, testabile). I post-it sono le Note private
// dell'utente (tabella note_personali): stessa fonte della pagina Note.

// Colore del foglio per area: tinte chiare, testo sempre scuro (contrasto alto).
export const CARTA_POSTIT = Object.freeze({
  studio: '#FFF3B8',
  idee: '#E7DEFF',
  personale: '#D6F3E6',
  famiglia: '#FFDCE8',
  casa: '#FFE2D1',
});
export const cartaPostit = (area) => CARTA_POSTIT[area] || CARTA_POSTIT.personale;

// Righe che iniziano con «-», «*» o «[ ]» diventano caselle; «[x]» = spuntata.
const RIGA_LISTA = /^\s*(?:[-*]\s*)?\[( |x|X)\]\s?(.*)$|^\s*[-*]\s+(.*)$/;
export function righePostit(testo) {
  return String(testo || '').split('\n').map((riga, indice) => {
    const m = riga.match(RIGA_LISTA);
    if (!m) return { indice, tipo: 'testo', testo: riga };
    if (m[1] !== undefined) return { indice, tipo: 'casella', fatta: m[1].toLowerCase() === 'x', testo: m[2] };
    return { indice, tipo: 'casella', fatta: false, testo: m[3] };
  });
}
export function spuntaRiga(testo, indice) {
  const righe = String(testo || '').split('\n');
  const riga = righePostit(testo)[indice];
  if (!riga || riga.tipo !== 'casella') return String(testo || '');
  righe[indice] = `- [${riga.fatta ? ' ' : 'x'}] ${riga.testo}`;
  return righe.join('\n');
}

const giorno = (d) => (d instanceof Date ? d : new Date(d)).toISOString().slice(0, 10);
const dataLocale = (d = new Date()) => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return giorno(x);
};

// Stato della data «entro il…»: scaduta, oggi, presto (≤ 3 giorni), più avanti.
export function statoScadenza(scadenza, oggi = dataLocale()) {
  if (!scadenza) return null;
  const s = String(scadenza).slice(0, 10);
  if (s < oggi) return 'scaduta';
  if (s === oggi) return 'oggi';
  const diff = (Date.parse(`${s}T00:00:00Z`) - Date.parse(`${oggi}T00:00:00Z`)) / 86400000;
  return diff <= 3 ? 'presto' : 'avanti';
}

export function etichettaScadenza(scadenza, oggi = dataLocale()) {
  const stato = statoScadenza(scadenza, oggi);
  if (!stato) return '';
  if (stato === 'scaduta') return `scaduta il ${formattaGiorno(scadenza)}`;
  if (stato === 'oggi') return 'entro oggi';
  return `entro ${formattaGiorno(scadenza)}`;
}

export function formattaGiorno(scadenza) {
  const d = new Date(`${String(scadenza).slice(0, 10)}T12:00:00`);
  return d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
}

// Ordine: in scadenza (scadute e oggi) in alto, poi fissati, poi i più recenti.
const PESO = { scaduta: 0, oggi: 1 };
export function ordinaPostit(note, oggi = dataLocale()) {
  return [...(note || [])].sort((a, b) => {
    const pa = PESO[statoScadenza(a.scadenza, oggi)] ?? 9;
    const pb = PESO[statoScadenza(b.scadenza, oggi)] ?? 9;
    if (pa !== pb) return pa - pb;
    if (Boolean(b.fissata) !== Boolean(a.fissata)) return Number(Boolean(b.fissata)) - Number(Boolean(a.fissata));
    return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
  });
}
export const daGuardare = (note, oggi = dataLocale()) => (note || []).filter((n) => ['scaduta', 'oggi'].includes(statoScadenza(n.scadenza, oggi))).length;

// «Trasforma in attività»: stessa riga che crea la pagina Attività (tabella todos, visibile al team).
export function attivitaDaPostit(nota, { oggi = dataLocale(), id = Date.now() } = {}) {
  const testo = righePostit(nota?.testo).map((r) => (r.tipo === 'casella' ? `${r.fatta ? '✓' : '•'} ${r.testo}` : r.testo)).join('\n').trim();
  if (!testo) throw new Error('Il post-it è vuoto.');
  // «data» resta il giorno di creazione, come per ogni altra attività; la scadenza va nel testo.
  const entro = nota?.scadenza ? ` (entro ${formattaGiorno(nota.scadenza)})` : '';
  return { id, testo: `${testo}${entro}`, fatto: false, data: oggi, paziente_id: nota?.paziente_id ?? null, categoria: 'GENERICO' };
}

// Widget «Il mese» (stesso file per restare testabile senza JSX): solo presentazione dei valori canonici.
export const euroIntero = (n) => `€ ${Math.round(Number(n) || 0).toLocaleString('it-IT', { useGrouping: 'always' })}`;
export function quotaIncassata(incassato, prodotto) {
  const i = Number(incassato), p = Number(prodotto);
  if (!(p > 0) || !Number.isFinite(i)) return null;
  return Math.max(0, Math.min(100, Math.round((i / p) * 100)));
}
