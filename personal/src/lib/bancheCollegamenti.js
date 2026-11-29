// BANCHE passo 2 (PO 2026-11-29): collegamenti in sola lettura alle banche (Enable Banking, PSD2) e a SumUp.
// L'app non vede mai le chiavi: chiede tutto alla funzione `banche-collega` con il token di sessione, e legge saldi
// e movimenti dalle tabelle (solo lettura, RLS del proprietario). Qui solo dati e testo, senza React.
import { indirizzoAppCosa } from './appCose.js';

export const URL_BANCHE = 'https://tkcwvjzjkfhcuebrjvsp.supabase.co/functions/v1/banche-collega';
const esito = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

export async function chiedi(azione, dati = {}, { token, fetchImpl = globalThis.fetch } = {}) {
  if (!token) throw new Error('Sessione scaduta: rientra in Personal.');
  const r = await fetchImpl(URL_BANCHE, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ azione, ...dati }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(j.errore || `Errore ${r.status}`);
  return j;
}
// Dopo la banca si torna sull'app Banche (anche a sé sulla Home): /poliedron/banche/ o /banche/ sul dominio personale.
export const indirizzoRitorno = (location = globalThis.location) => `${location.origin}${indirizzoAppCosa('banche', location)}`;
// ?banche=collegata|annullato al ritorno: cosa dire, poi l'indirizzo si pulisce.
export function esitoRitorno(search = globalThis.location?.search || '') {
  const v = new URLSearchParams(search).get('banche');
  return v === 'collegata' ? 'Banca collegata: saldo e movimenti arrivano qui' : v === 'annullato' ? 'Collegamento annullato: nessun consenso dato' : null;
}

export const MOVIMENTI = 'id, voce_id, data, data_valuta, importo, valuta, descrizione, controparte, commissione, accredito_il, tipo';
export const caricaMovimenti = async (db, voceId, limite = 60) => esito(await db.from('banche_movimenti').select(MOVIMENTI).eq('voce_id', voceId).order('data', { ascending: false }).limit(limite));

/* ---------- testo ---------- */
export const STATI = { attivo: 'Collegata', scaduto: 'Da rinnovare', errore: 'Errore', revocato: 'Scollegata', in_attesa: 'In attesa' };
export function giorniAllaFine(c, ora = Date.now()) { return c.valido_fino ? Math.floor((Date.parse(c.valido_fino) - ora) / 86400000) : null; }
export function testoCollegamento(c, ora = Date.now()) {
  if (c.stato === 'attivo' && c.fornitore === 'enable_banking') {
    const g = giorniAllaFine(c, ora);
    return g == null ? 'Collegata' : g <= 0 ? 'Rinnovo oggi' : `Collegata · rinnovo tra ${g} ${g === 1 ? 'giorno' : 'giorni'}`;
  }
  return STATI[c.stato] || c.stato;
}
export const daRinnovare = (c, ora = Date.now()) => c.fornitore === 'enable_banking' && (c.stato === 'scaduto' || (c.stato === 'attivo' && (giorniAllaFine(c, ora) ?? 99) <= 14));
export const quandoAggiornato = (iso, ora = new Date()) => {
  if (!iso) return 'mai aggiornato';
  const d = new Date(iso), oggi = ora.toDateString() === d.toDateString();
  const h = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  return oggi ? `aggiornato alle ${h}` : `aggiornato il ${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })} alle ${h}`;
};
export const euro = (n, valuta = 'EUR') => (n == null ? '' : Number(n).toLocaleString('it-IT', { style: 'currency', currency: valuta || 'EUR' }));
// Banche dall'elenco di Enable Banking, filtrate per nome.
export const filtraBanche = (lista, q) => { const t = String(q || '').toLowerCase().trim(); return t ? lista.filter((b) => b.nome.toLowerCase().includes(t)) : lista; };
// Movimenti per giorno, dal più recente.
export function perGiorno(mov) {
  const g = new Map();
  for (const m of mov) { if (!g.has(m.data)) g.set(m.data, []); g.get(m.data).push(m); }
  return [...g.entries()].map(([data, voci]) => ({ data, voci, totale: Math.round(voci.reduce((t, m) => t + Number(m.importo), 0) * 100) / 100 }));
}
