// PIANO-DAL-DENTE (PO 2026-12-22): regole pure del piano di cura che parte dal dente.
// Lo sconto della singola prestazione NON cambia nessun conto: `prezzo` resta il prezzo finale della
// voce (quello che già leggono totali, incassi e database); il prezzo pieno e lo sconto restano
// scritti accanto (`prezzoListino`, `sconto`, `scontoTipo`) solo per mostrarli.
import { normalizza } from '../ricercaPazienti.js';
import { implantQuoteRows, isImplantQuoteRequest } from './implantQuote.js';

const centesimi = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** «1.100,50», «1100.5», «1.100» → numero; testo non valido → null; vuoto → 0. */
export function leggiImporto(testo) {
  let s = String(testo ?? '').trim().replace(/[€\s]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(s) ? centesimi(s) : null;
}
export const scriviImporto = (n) => (Number(n) ? String(centesimi(n)).replace('.', ',') : '');

export function nettoVoce(prezzo, sconto, tipo) {
  const p = Number(prezzo) || 0, s = Number(sconto) || 0;
  return centesimi(Math.max(0, tipo === 'pct' ? p * (1 - Math.min(100, s) / 100) : p - s));
}
/** Prezzo pieno e sconto di una voce salvata (senza sconto: il prezzo stesso). */
export const listinoVoce = (v) => {
  const pieno = Number(v?.prezzoListino), sconto = Number(v?.sconto) || 0;
  return sconto > 0 && pieno > 0 ? { prezzo: pieno, sconto, tipo: v.scontoTipo === 'eur' ? 'eur' : 'pct' } : { prezzo: Number(v?.prezzo) || 0, sconto: 0, tipo: 'pct' };
};
const prezzi = ({ prezzo, sconto, tipo }) => {
  const p = centesimi(prezzo), s = Number(sconto) || 0;
  return s > 0 && p > 0 ? { prezzo: nettoVoce(p, s, tipo), prezzoListino: p, sconto: s, scontoTipo: tipo === 'eur' ? 'eur' : 'pct' } : { prezzo: p };
};
const senzaSconto = ({ prezzoListino, sconto, scontoTipo, ...voce }) => voce; // eslint-disable-line no-unused-vars

export function controllaVoce({ nome, prezzo, sconto, tipo }) {
  if (!String(nome || '').trim()) return 'Scrivi il nome della prestazione.';
  if (prezzo == null) return 'Il prezzo non è un numero valido.';
  if (sconto == null) return 'Lo sconto non è un numero valido.';
  if (tipo === 'pct' && sconto > 100) return 'Lo sconto non può superare il 100%.';
  if (tipo === 'eur' && sconto > prezzo) return 'Lo sconto è più alto del prezzo.';
  return '';
}
const voce = (nome, dente, p) => ({ prestazione: String(nome).trim(), dente, ...prezzi(p), eseguita: false, incassata: false });
/** Le voci da aggiungere: una per dente, oppure una sola per tutti («13, 14, 15»). «Impianto» si
 *  divide come già deciso (implantQuote: impianto, moncone, corona). */
export function vociNuove({ denti = [], unica, nome, prezzo, sconto = 0, tipo = 'pct' }) {
  const sedi = !denti.length ? [''] : unica ? [denti.join(', ')] : denti.map(String);
  return sedi.flatMap((dente) => {
    if (!isImplantQuoteRequest(nome) || prezzo < 650 || (tipo === 'eur' && sconto > 500)) return [voce(nome, dente, { prezzo, sconto, tipo })];
    return implantQuoteRows({ price: String(prezzo), tooth: dente }).filter((r) => r.price > 0)
      .map((r, i) => voce(r.description, dente, { prezzo: r.price, sconto: tipo === 'pct' || i === 0 ? sconto : 0, tipo }));
  });
}
export const voceModificata = (v, { nome, prezzo, sconto, tipo }) => ({ ...senzaSconto(v), prestazione: String(nome).trim(), ...prezzi({ prezzo, sconto, tipo }) });

export const pianiDi = (plans, pazienteId) => (plans || []).filter((p) => p && String(p.pazienteId ?? p.paziente_id) === String(pazienteId));
/** «Piano di cura 1», poi il numero dopo il più alto già usato (o dopo i piani che ci sono già). */
export function prossimoNomePiano(plans, pazienteId) {
  const suoi = pianiDi(plans, pazienteId);
  const usati = suoi.map((p) => Number(/^piano di cura (\d+)$/i.exec(String(p.titolo || '').trim())?.[1]) || 0);
  return `Piano di cura ${Math.max(suoi.length, 0, ...usati) + 1}`;
}

/** La tendina: solo le prestazioni in cui ogni parola scritta è l'inizio di una parola del nome («cor imp» →
 *  «Corona su impianto»); se non ce ne sono, quelle che contengono le lettere. Senza lettere: niente. */
export function suggerisci(pricelist = [], testo = '', usate = new Map(), limite = 5) {
  const scritto = normalizza(testo).trim(), parole = scritto.split(/\s+/).filter(Boolean);
  if (!parole.length) return [];
  const righe = pricelist.filter((x) => String(x?.nome || '').trim()).map((voce, i) => ({ voce, i, nome: normalizza(voce.nome) }));
  let trovate = righe.filter(({ nome }) => { const inizi = nome.split(/[^a-z0-9]+/); return parole.every((p) => inizi.some((w) => w.startsWith(p))); });
  if (!trovate.length) trovate = righe.filter(({ nome }) => parole.every((p) => nome.includes(p)));
  return trovate.sort((a, b) => Number(b.nome.startsWith(scritto)) - Number(a.nome.startsWith(scritto)) || (usate.get(b.voce.nome) || 0) - (usate.get(a.voce.nome) || 0) || a.i - b.i).slice(0, limite).map((x) => x.voce);
}

/** Dente toccato nella scheda: in quale piano si apre. Quello che ha già una cura da fare su quel dente,
 *  poi l'ultimo in attesa, poi l'unico accettato; più piani accettati → si sceglie (`scegli`). */
export function pianoPerDenti(plans, pazienteId, denti = []) {
  const aperti = pianiDi(plans, pazienteId).filter((p) => ['attivo', 'accettato'].includes(p.stato || 'attivo'));
  const suDente = aperti.filter((p) => (p.voci || []).some((v) => !v.eseguita && (String(v.dente || '').match(/\b[1-4][1-8]\b/g) || []).some((d) => denti.map(String).includes(d))));
  const attesa = aperti.filter((p) => (p.stato || 'attivo') === 'attivo');
  const piano = suDente.at(-1) || attesa.at(-1) || (aperti.length === 1 ? aperti[0] : null);
  return { piano, scegli: !piano && aperti.length > 1 };
}

/** Il documento: le voci scelte con lo sconto totale scritto nella bozza. */
export function documentoDaPiano(piano, indici, { sconto = 0, tipo = 'pct' } = {}) {
  const dentro = new Set(indici), voci = (piano.voci || []).filter((_, i) => dentro.has(i)).map((v) => ({ ...v }));
  const { parziale: _, ...base } = piano;
  return { ...base, voci, sconto: Number(sconto) || 0, scontoTipo: tipo, ...(voci.length < (piano.voci || []).length ? { parziale: true } : {}) };
}
const impronta = (p) => JSON.stringify([p?.titolo || '', Number(p?.sconto) || 0, Number(p?.sconto) ? ((p.scontoTipo ?? p.sconto_tipo ?? 'pct') === 'pct' ? 'pct' : 'eur') : '', !!p?.parziale, p?.scadenzaPagamento || '',
  (p?.voci || []).map((v) => [v.prestazione, String(v.dente || ''), centesimi(v.prezzo), !!v.eseguita, listinoVoce(v)])]);
/** Un documento già archiviato identico a questo: si riusa, senza doppioni. */
export const preventivoUguale = (preventivi, documento) => (preventivi || [])
  .filter((q) => !q.archiviato && String(q.piano_id) === String(documento.id) && impronta(q.plan_snapshot) === impronta(documento))
  .sort((a, b) => String(b.created_at || b.data || '').localeCompare(String(a.created_at || a.data || '')))[0] || null;

/** Le voci del piano che erano nel documento (per rifarlo): stessa cura e stesso dente. */
export function indiciDaDocumento(piano, snapshot) {
  const chiave = (v) => `${String(v?.prestazione || '').trim().toLowerCase()}|${String(v?.dente || '').trim()}`, resto = (snapshot?.voci || []).map(chiave);
  const indici = (piano?.voci || []).flatMap((v, i) => { const k = resto.indexOf(chiave(v)); if (k < 0) return []; resto.splice(k, 1); return [i]; });
  return indici.length ? indici : (piano?.voci || []).map((_, i) => i);
}
