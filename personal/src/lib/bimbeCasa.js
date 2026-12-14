// BIMBE-COMPLETA (PO 2026-12-14: "Completiamo app e poi pensiamo agli accessi"; mockup «Bimbe nell'agenda», tavole
// 6–11): la casa delle bimbe per Luca, la mamma e le bimbe. Qui solo dati e calcoli, senza React:
//  * stile di ogni bimba: colore (uno per bimba) e simbolo, scelti da lei (campo «Simbolo» della scheda);
//  * spese condivise Luca / mamma (tabella bimbe_spese): saldo in centesimi, quota di Luca di solito 50%;
//  * documenti e visite delle bimbe (tabella bimbe_documenti) con i file nel bucket privato `bimbe`.
// Le tabelle e il bucket arrivano con la migration 20261214180000_bimbe_completa (archivio-documenti): finché non è
// applicata le sezioni lo dicono e il resto dell'app funziona come prima.
import { dataIso, giorniTra, quando, scadenzeDi } from './mieCose.js';
import { COLORI_BIMBE, impegniBimbe, primoNome } from './bimbeScuola.js';

export { COLORI_BIMBE };

const pulito = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const oggiIso = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/* ---------- colore e simbolo (tavola 8) ---------- */

export const SIMBOLI = [['stella', 'Stella', '★'], ['cuore', 'Cuore', '♥'], ['luna', 'Luna', '☾'], ['fiore', 'Fiore', '✿'], ['fulmine', 'Fulmine', 'ϟ'], ['nota', 'Nota', '♪']];
export const ID_COLORI_BIMBE = COLORI_BIMBE.map(([id]) => id);
export const simboloDi = (s) => (s?.campi || []).find((c) => c.tipo === 'simbolo')?.valore || '';
export const segnoSimbolo = (id) => SIMBOLI.find(([x]) => x === id)?.[2] || '';
// I campi della scheda con il simbolo nuovo (sostituito o aggiunto); '' lo toglie.
export function campiConSimbolo(campi = [], simbolo) {
  const v = SIMBOLI.some(([x]) => x === simbolo) ? simbolo : '';
  const senza = campi.filter((c) => c.tipo !== 'simbolo');
  return v ? [...senza, { gruppo: 'bimba', etichetta: 'Simbolo', tipo: 'simbolo', avviso: false, valore: v }] : senza;
}
// Colori già presi dalle altre bimbe: ognuna ha il suo.
export const coloriPresi = (schede, id) => new Map(schede.filter((s) => s.id !== id && s.colore).map((s) => [s.colore, primoNome(s)]));

/* ---------- chi è collegato ---------- */

// 'luca' (proprietario), 'mamma' (account famiglia adulto) o 'bimba'; il nome serve al saluto e a «la mia scheda».
export function chiE(ruolo, io) {
  if (ruolo !== 'famiglia') return { chi: 'luca', nome: 'Luca' };
  return io?.ruolo === 'bimba' ? { chi: 'bimba', nome: pulito(io.nome) || '' } : { chi: 'mamma', nome: pulito(io?.nome) || 'Mamma' };
}
// La scheda della bimba collegata (per nome), se c'è.
export const miaScheda = (schede, io) => {
  const n = pulito(io?.nome).toLowerCase().split(' ')[0];
  return n ? schede.find((s) => primoNome(s).toLowerCase() === n) || null : null;
};

/* ---------- spese condivise (tavola 9) ---------- */

export const cent = (v) => {
  const t = String(v ?? '').trim().replace(/\s|€/g, '');
  const n = Number(/,\d{1,2}$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, ''));
  return Number.isFinite(n) && t ? Math.round(n * 100) : null;
};
export const euroCent = (c) => (c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
export const QUOTE = [50, 60, 40, 100, 0];

// Quanto la mamma deve a Luca per una riga (negativo = Luca deve alla mamma), in centesimi.
export function effetto(r) {
  const c = Math.round(Number(r.importo) * 100), q = Number(r.quota_luca ?? 50);
  return r.pagato_da === 'luca' ? Math.round((c * (100 - q)) / 100) : -Math.round((c * q) / 100);
}
const attive = (spese) => (spese || []).filter((r) => !r.archiviata_il);
// Saldo a fine mese, compresi i mesi prima: > 0 la mamma deve a Luca, < 0 Luca deve alla mamma.
export function saldo(spese, mese) {
  const fine = `${mese}-31`;
  const c = attive(spese).filter((r) => String(r.data) <= fine).reduce((t, r) => t + effetto(r), 0);
  return { cent: c, chiDeve: c > 0 ? 'mamma' : c < 0 ? 'luca' : null, importo: Math.abs(c) };
}
export function totaliMese(spese, mese) {
  const m = attive(spese).filter((r) => r.tipo !== 'pareggio' && String(r.data).startsWith(mese));
  const somma = (chi) => m.filter((r) => r.pagato_da === chi).reduce((t, r) => t + Math.round(Number(r.importo) * 100), 0);
  return { luca: somma('luca'), mamma: somma('mamma') };
}
export function speseMese(spese, mese, filtro = 'tutte', io = 'luca') {
  return attive(spese).filter((r) => String(r.data).startsWith(mese))
    .filter((r) => filtro === 'tutte' || (filtro === 'mie' ? r.pagato_da === io : r.bimba === filtro))
    .sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.creato_il || '').localeCompare(String(a.creato_il || '')));
}
// Il pareggio: chi deve paga all'altro il saldo; si registra come riga a carico suo al 100%.
export function rigaPareggio(s, data) {
  if (!s.chiDeve) throw new Error('Siete già pari');
  return { data, descrizione: s.chiDeve === 'mamma' ? 'Pareggio: la mamma ha dato a Luca' : 'Pareggio: Luca ha dato alla mamma',
    bimba: null, importo: s.importo / 100, pagato_da: s.chiDeve, quota_luca: s.chiDeve === 'mamma' ? 100 : 0, tipo: 'pareggio' };
}
export const testoSaldo = (s) => (s.chiDeve === 'mamma' ? `${euroCent(s.importo)} la mamma deve a Luca` : s.chiDeve === 'luca' ? `${euroCent(s.importo)} Luca deve alla mamma` : 'Siete pari');
// Lo stesso saldo detto a chi guarda: «Devi 47,45 € a Luca» / «Luca ti deve …».
export function testoSaldoPer(s, io) {
  if (!s.chiDeve) return 'Siete pari';
  const altro = (chi) => (chi === 'luca' ? 'Luca' : 'la mamma');
  if (s.chiDeve === io) return `Devi ${euroCent(s.importo)} a ${altro(io === 'luca' ? 'mamma' : 'luca')}`;
  return io === 'luca' || io === 'mamma' ? `${altro(s.chiDeve)[0].toUpperCase()}${altro(s.chiDeve).slice(1)} ti deve ${euroCent(s.importo)}` : testoSaldo(s);
}
export const testoQuota = (r) => (r.tipo === 'pareggio' ? 'pareggio' : Number(r.quota_luca) === 50 ? 'metà' : `${r.quota_luca} Luca / ${100 - Number(r.quota_luca)} mamma`);
export const meseDi = (iso) => String(iso).slice(0, 7);
export const nomeMese = (mese) => { const [a, m] = mese.split('-').map(Number); return new Date(a, m - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }); };
export const meseVicino = (mese, n) => { const [a, m] = mese.split('-').map(Number); const d = new Date(a, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

export function spesaPulita(r) {
  const descrizione = pulito(r.descrizione).slice(0, 160);
  if (!descrizione) throw new Error('Scrivi cos\'è la spesa');
  const c = cent(r.importo);
  if (c == null || c <= 0) throw new Error('Scrivi l\'importo');
  if (c >= 10000000) throw new Error('Importo troppo alto');
  const data = dataIso(r.data);
  if (!data) throw new Error('Scegli il giorno');
  const q = Math.round(Number(r.quota_luca ?? 50));
  return { data, descrizione, bimba: r.bimba || null, importo: c / 100, pagato_da: r.pagato_da === 'mamma' ? 'mamma' : 'luca',
    quota_luca: Number.isFinite(q) ? Math.min(100, Math.max(0, q)) : 50, tipo: r.tipo === 'pareggio' ? 'pareggio' : 'spesa', note: pulito(r.note).slice(0, 500) || null };
}

/* ---------- documenti delle bimbe (tavola 11) ---------- */

export const TIPI_DOCUMENTO = ["Carta d'identità", 'Passaporto', 'Tessera sanitaria', 'Tessera o abbonamento', 'Altro'];
// Il campo della scheda che tiene la stessa scadenza: si aggiorna da solo, così Home e agenda la vedono.
const CAMPO_SCADENZA = { "carta d'identità": "Carta d'identità: scadenza", passaporto: 'Passaporto: scadenza' };
export const ENTRO_AVVISO = 90;
export function mascheraNumero(n) {
  const t = pulito(n).replace(/\s/g, '');
  if (t.length < 6) return t ? '••••' : '';
  return `${t.slice(0, 2)} •••• ${t.slice(-3)}`;
}
// 'scaduto', 'presto' (entro 90 giorni), 'valido' o null senza data.
export function statoDocumento(scadenza, oggi = oggiIso()) {
  const d = dataIso(scadenza); if (!d) return null;
  const g = giorniTra(oggi, d);
  return { giorni: g, stato: g < 0 ? 'scaduto' : g <= ENTRO_AVVISO ? 'presto' : 'valido', testo: g < 0 ? quando(g) : g <= ENTRO_AVVISO ? quando(g) : 'valido' };
}
export function campiConScadenza(campi = [], tipo, scadenza) {
  const etichetta = CAMPO_SCADENZA[pulito(tipo).toLowerCase()];
  const d = dataIso(scadenza);
  if (!etichetta || !d) return null;
  const i = campi.findIndex((c) => pulito(c.etichetta).toLowerCase() === etichetta.toLowerCase());
  if (i >= 0 && dataIso(campi[i].valore) === d) return null;
  return i < 0 ? [...campi, { gruppo: 'bimba', etichetta, tipo: 'data', avviso: true, valore: d }] : campi.map((c, j) => (j === i ? { ...c, valore: d, tipo: 'data', avviso: true } : c));
}
export const documentiInScadenza = (docs, oggi = oggiIso()) => (docs || [])
  .filter((d) => d.genere === 'documento' && !d.archiviato_il)
  .map((d) => ({ d, st: statoDocumento(d.scadenza, oggi) }))
  .filter((x) => x.st && x.st.stato !== 'valido')
  .sort((a, b) => a.st.giorni - b.st.giorni);

export function documentoPulito(r) {
  if (!r.bimba) throw new Error('Scegli la bimba');
  const genere = r.genere === 'visita' ? 'visita' : 'documento';
  const tipo = pulito(r.tipo).slice(0, 60) || (genere === 'visita' ? 'Visita' : 'Altro');
  const data = r.data ? dataIso(r.data) : null, scadenza = r.scadenza ? dataIso(r.scadenza) : null;
  if (r.data && !data) throw new Error('Data non valida');
  if (r.scadenza && !scadenza) throw new Error('Scadenza non valida');
  if (genere === 'visita' && !data) throw new Error('Scegli il giorno della visita');
  const file = (r.file || []).filter((f) => f && typeof f.path === 'string' && f.path.startsWith(`${r.bimba}/`)).slice(0, 12)
    .map((f) => ({ path: f.path, nome: pulito(f.nome).slice(0, 120) || 'file', mime: pulito(f.mime).slice(0, 60), ...(f.lato ? { lato: f.lato === 'retro' ? 'retro' : 'fronte' } : {}) }));
  return { bimba: r.bimba, genere, tipo, titolo: pulito(r.titolo).slice(0, 160) || null, numero: pulito(r.numero).slice(0, 60) || null,
    data, scadenza, luogo: pulito(r.luogo).slice(0, 160) || null, note: String(r.note ?? '').trim().slice(0, 1000) || null, file };
}

/* ---------- salute (tavola 10) ---------- */

const VOCI_SALUTE = /^(pediatra|vaccino|dentista|visita)/i;
const CAMPI_SALUTE = /vaccino|bilancio|dentista|certificato medico/i;
// In arrivo: scadenze di salute delle schede (vaccino, bilancio, dentista, certificato sportivo) entro 60 giorni o
// già passate, e visite segnate nel registro nei prossimi 60 giorni.
export function saluteInArrivo(schede, oggi = oggiIso(), giorni = 60) {
  const fine = new Date(`${oggi}T12:00:00`); fine.setDate(fine.getDate() + giorni);
  const a = fine.toLocaleDateString('sv-SE');
  const scad = schede.flatMap((s) => scadenzeDi(s, new Date(`${oggi}T12:00:00`)).filter((x) => CAMPI_SALUTE.test(x.voce) && x.giorni <= giorni)
    .map((x) => ({ chiave: `${s.id}:${x.voce}`, bimba: s.id, nome: primoNome(s), titolo: x.voce.replace(/^prossimo /i, ''), data: x.data, giorni: x.giorni, ora: '' })));
  const vis = impegniBimbe(schede, oggi, a).filter((x) => VOCI_SALUTE.test(x.voce))
    .map((x) => ({ chiave: x.chiave, bimba: x.bimba, nome: x.nome, titolo: [x.voce, x.note].filter(Boolean).join(' · '), data: x.data, giorni: giorniTra(oggi, x.data), ora: x.ora }));
  return [...vis, ...scad].sort((x, y) => x.giorni - y.giorni);
}
export const visiteDi = (docs, bimba) => (docs || []).filter((d) => d.genere === 'visita' && !d.archiviato_il && (!bimba || d.bimba === bimba))
  .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));

/* ---------- file nel bucket `bimbe` ---------- */

export const BUCKET = 'bimbe';
export const FILE_MASSIMO = 10 * 1024 * 1024;
const ESTENSIONI = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf' };
export const mimeAmmesso = (m) => Boolean(ESTENSIONI[m]);
export function percorsoFile(bimba, mime, caso = Math.random) {
  if (!/^[0-9a-f-]{36}$/.test(String(bimba))) throw new Error('Scheda non valida');
  if (!mimeAmmesso(mime)) throw new Error('Si possono allegare foto e PDF');
  return `${bimba}/${Date.now().toString(36)}-${caso().toString(36).slice(2, 8)}.${ESTENSIONI[mime]}`;
}
export const isPdf = (f) => /pdf/.test(f?.mime || '');

/* ---------- database ---------- */

const esito = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
// Tabella o funzione non ancora create (migration non applicata): la sezione lo dice, niente errori rossi.
export const nonAttivo = (error) => Boolean(error) && (['42P01', 'PGRST205', 'PGRST202', '42883'].includes(error.code) || /does not exist|could not find/i.test(error.message || ''));

export async function ioFamiglia(db) {
  const { data, error } = await db.rpc('famiglia_io');
  if (error) return null;
  return Array.isArray(data) ? data[0] || null : data || null;
}
const COL_SPESE = 'id, data, descrizione, bimba, importo, pagato_da, quota_luca, tipo, note, creato_il, archiviata_il';
export async function caricaSpese(db) {
  const { data, error } = await db.from('bimbe_spese').select(COL_SPESE).is('archiviata_il', null).order('data', { ascending: false }).limit(2000);
  if (nonAttivo(error)) return null;
  return esito({ data, error });
}
export async function salvaSpesa(db, r, id = null) {
  const riga = spesaPulita(r);
  return esito(await (id ? db.from('bimbe_spese').update({ ...riga, modificato_il: new Date().toISOString() }).eq('id', id) : db.from('bimbe_spese').insert(riga)).select(COL_SPESE).single());
}
export async function archiviaSpesa(db, id) {
  return esito(await db.from('bimbe_spese').update({ archiviata_il: new Date().toISOString() }).eq('id', id).select('id').single());
}
const COL_DOC = 'id, bimba, genere, tipo, titolo, numero, data, scadenza, luogo, note, file, creato_il, archiviato_il';
export async function caricaDocumenti(db) {
  const { data, error } = await db.from('bimbe_documenti').select(COL_DOC).is('archiviato_il', null).order('creato_il').limit(1000);
  if (nonAttivo(error)) return null;
  return esito({ data, error });
}
export async function salvaDocumento(db, r, id = null) {
  const riga = documentoPulito(r);
  return esito(await (id ? db.from('bimbe_documenti').update({ ...riga, modificato_il: new Date().toISOString() }).eq('id', id) : db.from('bimbe_documenti').insert(riga)).select(COL_DOC).single());
}
export async function archiviaDocumento(db, id) {
  return esito(await db.from('bimbe_documenti').update({ archiviato_il: new Date().toISOString() }).eq('id', id).select('id').single());
}
export async function caricaFile(db, bimba, blob, mime) {
  if (blob.size > FILE_MASSIMO) throw new Error('File troppo grande (massimo 10 MB)');
  const path = percorsoFile(bimba, mime);
  const { error } = await db.storage.from(BUCKET).upload(path, blob, { contentType: mime, upsert: false });
  if (error) throw new Error(/bucket not found/i.test(error.message) ? 'Archivio file delle bimbe non ancora attivo' : error.message);
  return path;
}
export async function indirizzoFile(db, path) {
  return esito(await db.storage.from(BUCKET).createSignedUrl(path, 300)).signedUrl;
}
export const dataIsoValida = (v) => ISO.test(String(v));
