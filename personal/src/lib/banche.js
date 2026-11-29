// BANCHE (PO 2026-11-28, mockup «misto A + B» approvato «Ok crea»): conti e carte in un posto, tutto da copiare.
// Tabella `banche` (una riga per conto o carta). I codici (numero intero, CVV, PIN, accessi) stanno cifrati nella
// colonna `cassaforte` (lib/cassaforte.js). Qui solo dati e testo, senza React: l'app e i test usano le stesse funzioni.
import { cifra, decifra } from './cassaforte.js';

const esito = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const pulito = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const oggiIso = (oggi = new Date()) => new Date(oggi.getTime() - oggi.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/* ---------- IBAN ---------- */
export const ibanPulito = (s) => String(s || '').replace(/[\s-]/g, '').toUpperCase();
export const ibanGruppi = (s) => ibanPulito(s).match(/.{1,4}/g) || [];
export const ibanLeggibile = (s) => ibanGruppi(s).join(' ');
// Controllo ISO 13616 (modulo 97): segnala un IBAN scritto male, non blocca il salvataggio.
export function ibanValido(s) {
  const i = ibanPulito(s);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(i)) return false;
  if (i.startsWith('IT') && i.length !== 27) return false;
  const numeri = (i.slice(4) + i.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let resto = 0;
  for (const c of numeri) resto = (resto * 10 + Number(c)) % 97;
  return resto === 1;
}
// Da un IBAN italiano: ABI, CAB e numero di conto (si possono copiare da soli).
export function datiIbanItaliano(s) {
  const i = ibanPulito(s);
  if (!/^IT\d{2}[A-Z]\d{10}[A-Z0-9]{12}$/.test(i)) return null;
  return { abi: i.slice(5, 10), cab: i.slice(10, 15), numero_conto: i.slice(15) };
}

/* ---------- scadenza delle carte (MM/AA) ---------- */
// «01/27», «1/2027», «2027-01» → ultimo giorno del mese (la carta vale fino a fine mese).
export function scadenzaDa(s) {
  const t = pulito(s);
  if (!t) return null;
  let m, a;
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(t)) [a, m] = t.split('-').map(Number);
  else { const x = t.match(/^(\d{1,2})\s*[/.-]\s*(\d{2}|\d{4})$/); if (!x) return undefined; m = Number(x[1]); a = Number(x[2]); if (a < 100) a += 2000; }
  if (!(m >= 1 && m <= 12) || a < 2000 || a > 2100) return undefined;
  return `${a}-${String(m).padStart(2, '0')}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`;
}
export const testoScadenza = (d) => (d ? `${d.slice(5, 7)}/${d.slice(2, 4)}` : '');
// 'scaduta', 'presto' (entro 60 giorni: il tempo di farsi mandare la nuova), 'ok'.
export function statoScadenza(d, oggi = new Date()) {
  if (!d) return null;
  const giorni = Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${oggiIso(oggi)}T12:00:00Z`)) / 86400000);
  const quando = giorni < 0 ? 'scaduta' : giorni === 0 ? 'scade oggi' : giorni === 1 ? 'scade domani' : giorni < 60 ? `scade tra ${giorni} giorni` : '';
  return { giorni, stato: giorni < 0 ? 'scaduta' : giorni <= 60 ? 'presto' : 'ok', quando };
}
export const carteInScadenza = (voci, oggi = new Date()) => voci.filter((v) => v.tipo === 'carta' && v.scadenza)
  .map((v) => ({ v, ...statoScadenza(v.scadenza, oggi) })).filter((x) => x.stato !== 'ok').sort((a, b) => a.giorni - b.giorni);

/* ---------- aspetto ---------- */
export const COLORI = ['blu', 'verde', 'oro', 'viola', 'rosso', 'grafite'];
export const sigla = (banca) => pulito(banca).split(' ').filter((w) => /[\p{L}\d]/u.test(w[0] || '')).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
// Colore fisso per banca (stessa banca = stesso colore), cambiabile dalla scheda.
export function coloreDi(v) {
  if (COLORI.includes(v.colore)) return v.colore;
  let h = 0; for (const c of norm(v.banca)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORI[h % COLORI.length];
}
export const TIPI_CARTA = [['credito', 'Credito'], ['debito', 'Debito'], ['prepagata', 'Prepagata']];
export const CIRCUITI = ['Mastercard', 'Visa', 'Maestro', 'American Express', 'Bancomat', 'V Pay'];

/* ---------- elenchi ---------- */
const testoVoce = (v) => norm([v.banca, v.nome, v.intestatario, v.iban, v.bic, v.filiale, v.gestore, v.circuito, v.tipo_carta, v.ultime4, v.note].join(' '));
export function cerca(voci, q) {
  const parole = norm(q).split(/\s+/).filter(Boolean);
  if (!parole.length) return voci;
  return voci.filter((v) => { const t = testoVoce(v), compatto = t.replace(/\s/g, ''); return parole.every((p) => t.includes(p) || compatto.includes(p)); });
}
// I conti per banca (prima i personali, le società in fondo), ognuno con le sue carte.
export function contiPerBanca(voci) {
  const gruppi = new Map();
  for (const v of voci.filter((x) => x.tipo === 'conto')) {
    const k = v.societa ? `~${v.intestatario || v.banca}` : v.banca;
    if (!gruppi.has(k)) gruppi.set(k, { banca: v.societa ? (v.intestatario || v.banca) : v.banca, societa: Boolean(v.societa), conti: [] });
    gruppi.get(k).conti.push(v);
  }
  return [...gruppi.values()].sort((a, b) => a.societa - b.societa || a.banca.localeCompare(b.banca, 'it'))
    .map((g) => ({ ...g, conti: g.conti.sort((a, b) => a.nome.localeCompare(b.nome, 'it')) }));
}
export const carteOrdinate = (voci, oggi = new Date()) => voci.filter((v) => v.tipo === 'carta')
  .sort((a, b) => ((statoScadenza(a.scadenza, oggi)?.stato === 'ok') - (statoScadenza(b.scadenza, oggi)?.stato === 'ok')) || a.banca.localeCompare(b.banca, 'it') || a.nome.localeCompare(b.nome, 'it'));

/* ---------- carte in scadenza in «Da fare» ---------- */
// Un promemoria per carta e scadenza (origine unica): segnato «risolto» non torna; con la carta nuova
// (scadenza aggiornata) ne nascerà un altro quando sarà il momento.
export function promemoriaCarte(voci, oggi = new Date()) {
  return carteInScadenza(voci, oggi).map(({ v, stato, quando }) => ({
    origine: `banche:${v.id}:${v.scadenza}`,
    titolo: `${stato === 'scaduta' ? 'Carta scaduta' : 'Carta in scadenza'}: ${pulito(v.nome)}${v.ultime4 ? ` •••• ${v.ultime4}` : ''}`,
    ente: pulito(v.banca),
    spiegazione: `La carta ${pulito(v.nome)} di ${pulito(v.banca)} vale fino a fine ${testoScadenza(v.scadenza)} (${quando}).`,
    cosa_fare: 'Controlla che sia arrivata la carta nuova (o chiedila alla banca), poi aggiorna scadenza e codici in Banche.',
    scadenza: v.scadenza, priorita: stato === 'scaduta' ? 'alta' : 'media', categoria: 'soldi', stato: 'aperto',
  }));
}
export async function scadenzeInDaFare(db, voci, oggi = new Date()) {
  const righe = promemoriaCarte(voci, oggi);
  if (!righe.length) return [];
  return esito(await db.from('promemoria_azioni').upsert(righe, { onConflict: 'origine', ignoreDuplicates: true }).select('id'));
}
// Da «Da fare»: legge solo le carte (niente Cassaforte) e scrive i promemoria che mancano.
export async function sincronizzaScadenzeCarte(db, oggi = new Date()) {
  const carte = esito(await db.from('banche').select('id, tipo, banca, nome, ultime4, scadenza').eq('tipo', 'carta').is('archiviato_il', null).not('scadenza', 'is', null));
  return scadenzeInDaFare(db, carte, oggi);
}

/* ---------- «I miei dati»: gli IBAN vengono da Banche ---------- */
export const contiPerDati = async (db) => esito(await db.from('banche').select('id, banca, nome, intestatario, societa, iban, bic').eq('tipo', 'conto').is('archiviato_il', null).order('banca').order('nome'));
const compatto = (t) => norm(t).replace(/[^a-z0-9]/g, '');
// I conti di una scheda: intestatario uguale (o contenuto) al nome della scheda o alla sua intestazione/ragione sociale;
// per una persona anche i conti personali senza intestatario.
export function contiDellaScheda(conti, scheda) {
  const nomi = [scheda.nome, ...(scheda.campi || []).filter((c) => /^(intestazione|ragione sociale|denominazione)$/i.test(pulito(c.etichetta))).map((c) => c.valore)]
    .map(compatto).filter((x) => x.length > 2);
  return conti.filter((c) => {
    if (!c.iban) return false;
    const i = compatto(c.intestatario);
    if (!i) return scheda.tipo === 'persona' && !c.societa;
    return nomi.some((n) => i.includes(n) || n.includes(i));
  });
}
// Mette l'IBAN nella scheda: nel primo campo IBAN vuoto, se no in un campo nuovo del gruppo Banca.
export function campiConIban(campi, conto) {
  const valore = ibanLeggibile(conto.iban);
  if ((campi || []).some((c) => ibanPulito(c.valore) === conto.iban)) return campi;
  const i = (campi || []).findIndex((c) => /iban/i.test(c.etichetta) && !pulito(c.valore));
  if (i >= 0) return campi.map((c, j) => (j === i ? { ...c, valore } : c));
  return [...(campi || []), { gruppo: 'banca', etichetta: `IBAN ${pulito(conto.banca)}`, valore }];
}

/* ---------- testi da copiare ---------- */
export function testoBonifico(c) {
  return [c.intestatario && `Intestatario: ${pulito(c.intestatario)}`, c.iban && `IBAN: ${ibanLeggibile(c.iban)}`, c.bic && `BIC/SWIFT: ${c.bic}`,
    `Banca: ${pulito(c.banca)}${c.filiale ? `, ${pulito(c.filiale)}` : ''}`].filter(Boolean).join('\n');
}
export const numeroCarta = (n) => String(n || '').replace(/\D/g, '');
export const numeroLeggibile = (n) => (numeroCarta(n).match(/.{1,4}/g) || []).join(' ');
export function testoPagamento(carta, numero) {
  return [numero && `Numero: ${numeroLeggibile(numero)}`, carta.scadenza && `Scadenza: ${testoScadenza(carta.scadenza)}`,
    carta.intestatario && `Titolare: ${pulito(carta.intestatario).toUpperCase()}`].filter(Boolean).join('\n');
}
export const telefonoChiamabile = (t) => String(t || '').replace(/[^\d+]/g, '');

/* ---------- Cassaforte: i codici di una voce ---------- */
// [etichetta, coperto]: «coperto» resta nascosto anche a Cassaforte aperta (◉ lo mostra, Copia lo copia lo stesso).
export const MODELLI = {
  carta: [['Numero carta', false], ['CVV', false], ['PIN', true], ['Password acquisti online (3D Secure)', true]],
  conto: [['Codice cliente', false], ['Codice titolare', false], ['PIN di accesso', true], ['Password', true], ['Domanda di sicurezza', false]],
};
export const ETICHETTA_NUMERO = 'Numero carta';
// I campi da mostrare in modifica: quelli salvati e, dopo, quelli del modello che mancano.
export function campiDaModificare(tipo, codici) {
  const salvati = codici?.campi || [];
  const mancano = (MODELLI[tipo] || []).filter(([e]) => !salvati.some((c) => c.etichetta === e)).map(([etichetta, coperto]) => ({ etichetta, valore: '', coperto }));
  return [...salvati.map((c) => ({ ...c })), ...mancano];
}
export function codiciPuliti(campi) {
  return { campi: (campi || []).map((c) => ({ etichetta: pulito(c.etichetta).slice(0, 80), valore: String(c.valore ?? '').trim().slice(0, 500), coperto: Boolean(c.coperto) }))
    .filter((c) => c.etichetta && c.valore).slice(0, 30) };
}
export const valoreCodice = (codici, etichetta) => codici?.campi?.find((c) => c.etichetta === etichetta)?.valore || '';
export async function salvaCodici(db, chiave, voce, campi) {
  const codici = codiciPuliti(campi);
  const patch = { cassaforte: codici.campi.length ? await cifra(chiave, voce.id, codici) : null };
  // Le ultime 4 cifre della carta (non segrete) seguono il numero intero.
  const n = numeroCarta(valoreCodice(codici, ETICHETTA_NUMERO));
  if (voce.tipo === 'carta' && n.length >= 12) patch.ultime4 = n.slice(-4);
  const riga = esito(await db.from('banche').update(patch).eq('id', voce.id).select(COLONNE).single());
  return { riga, codici };
}
export const leggiCodici = (chiave, voce) => (voce.cassaforte ? decifra(chiave, voce.id, voce.cassaforte) : Promise.resolve({ campi: [] }));

/* ---------- salvataggio ---------- */
const TESTI = ['intestatario', 'filiale', 'gestore', 'telefono', 'circuito', 'plafond', 'blocco', 'blocco_estero'];
export function campiVoce(s) {
  const out = {};
  if ('tipo' in s) { if (!['conto', 'carta'].includes(s.tipo)) throw new Error('Scegli conto o carta'); out.tipo = s.tipo; }
  if ('banca' in s) { out.banca = pulito(s.banca); if (!out.banca) throw new Error('Scrivi la banca'); }
  if ('nome' in s) { out.nome = pulito(s.nome); if (!out.nome) throw new Error('Scrivi il nome'); }
  for (const k of TESTI) if (k in s) out[k] = pulito(s[k]) || null;
  if ('note' in s) out.note = String(s.note ?? '').trim() || null;
  if ('societa' in s) out.societa = Boolean(s.societa);
  if ('iban' in s) {
    const i = ibanPulito(s.iban);
    if (i && !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(i)) throw new Error('IBAN non valido: controlla le lettere e i numeri');
    out.iban = i || null;
  }
  if ('bic' in s) { const b = ibanPulito(s.bic); if (b && !/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(b)) throw new Error('BIC di 8 o 11 caratteri'); out.bic = b || null; }
  for (const k of ['abi', 'cab', 'numero_conto']) if (k in s) out[k] = String(s[k] ?? '').replace(/\s/g, '') || null;
  if ('tipo_carta' in s) out.tipo_carta = TIPI_CARTA.some(([k]) => k === s.tipo_carta) ? s.tipo_carta : null;
  if ('ultime4' in s) { const u = String(s.ultime4 ?? '').replace(/\D/g, ''); if (u && u.length !== 4) throw new Error('Le ultime cifre sono 4'); out.ultime4 = u || null; }
  if ('scadenza' in s) { const d = scadenzaDa(s.scadenza); if (d === undefined) throw new Error('Scadenza come 01/27'); out.scadenza = d; }
  if ('conto_id' in s) out.conto_id = s.conto_id || null;
  if ('colore' in s) out.colore = COLORI.includes(s.colore) ? s.colore : null;
  return out;
}

const COLONNE = 'id, tipo, banca, nome, intestatario, societa, iban, bic, abi, cab, numero_conto, filiale, gestore, telefono, tipo_carta, circuito, ultime4, scadenza, conto_id, plafond, blocco, blocco_estero, note, colore, cassaforte, collegamento_id, esterno_uid, saldo, saldo_valuta, saldo_tipo, saldo_al, creato_il, modificato_il';
export const caricaBanche = async (db) => esito(await db.from('banche').select(COLONNE).is('archiviato_il', null).order('banca').order('nome'));
export const creaVoce = async (db, v) => esito(await db.from('banche').insert(campiVoce(v)).select(COLONNE).single());
export const salvaVoce = async (db, id, patch) => esito(await db.from('banche').update(campiVoce(patch)).eq('id', id).select('id, modificato_il').single());
// Archiviare toglie dall'elenco senza cancellare (le regole dell'archivio: niente cancellazioni).
export const archiviaVoce = async (db, id) => esito(await db.from('banche').update({ archiviato_il: new Date().toISOString() }).eq('id', id).select('id').single());
