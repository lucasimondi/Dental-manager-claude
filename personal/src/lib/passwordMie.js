// PASSWORD-MIE (PO 2026-12-14, mockup «Password Personal» approvato: "Costruisci"). Le password di Luca nell'app
// Password di Personal: importate dal CSV di Google Password Manager (letto solo nel browser) o scritte a mano.
// Password e note si cifrano qui con la chiave della Cassaforte di Banche (ambito 'password'): nel database
// (tabella password_mie dell'archivio) arrivano solo { v, iv, cipher }. Mai cancellazioni: Archivia.
// Niente di questo va a modelli, al connettore Claude/ChatGPT o alla ricerca di Personal.
import { cifra, decifra } from './cassaforte.js';

export const AMBITO = 'password';
export const MAX_STORICO = 20;
const CAMPI = 'id, nome, sito, utente, segreto, storico, origine, creato_il, modificato_il, archiviato_il';

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/* ---------- CSV di Google Password Manager ---------- */
// RFC 4180: virgolette doppie, "" dentro un campo, a capo dentro le virgolette; BOM iniziale ignorato.
export function righeCsv(testo) {
  const s = String(testo ?? '').replace(/^﻿/, '');
  const righe = []; let riga = [], campo = '', dentro = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (dentro) {
      if (c === '"') { if (s[i + 1] === '"') { campo += '"'; i += 1; } else dentro = false; }
      else campo += c;
    } else if (c === '"') dentro = true;
    else if (c === ',') { riga.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i += 1;
      riga.push(campo); campo = '';
      if (riga.some((x) => x !== '')) righe.push(riga);
      riga = [];
    } else campo += c;
  }
  riga.push(campo);
  if (riga.some((x) => x !== '')) righe.push(riga);
  return righe;
}

// Intestazioni di Google (name,url,username,password,note) e dei principali browser che usano lo stesso formato.
const COLONNE = { nome: ['name', 'title', 'nome'], sito: ['url', 'website', 'login_uri', 'sito'], utente: ['username', 'login', 'user', 'utente', 'login_username'], password: ['password', 'login_password'], note: ['note', 'notes', 'extra'] };
export function vociDaCsv(testo) {
  const [testa, ...corpo] = righeCsv(testo);
  if (!testa) throw new Error('Il file è vuoto.');
  const intest = testa.map(norm);
  const indice = Object.fromEntries(Object.entries(COLONNE).map(([k, nomi]) => [k, intest.findIndex((h) => nomi.includes(h))]));
  if (indice.password < 0 || (indice.sito < 0 && indice.nome < 0)) throw new Error('Non è un file di password di Google: mancano le colonne «url» e «password».');
  return corpo.map((r) => {
    const prendi = (k) => (indice[k] >= 0 ? String(r[indice[k]] ?? '') : '');
    const sito = prendi('sito').trim();
    return { nome: (prendi('nome').trim() || nomeDaSito(sito) || 'Senza nome').slice(0, 200), sito: sito.slice(0, 500), utente: prendi('utente').trim().slice(0, 320), password: prendi('password'), note: prendi('note') };
  }).filter((v) => v.password || v.utente);
}

export function dominio(sito) {
  const s = String(sito || '').trim();
  if (!s) return '';
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`); return u.hostname.replace(/^www\./, '').toLowerCase(); }
  catch { return ''; }
}
export function nomeDaSito(sito) {
  const d = dominio(sito);
  if (!d) return '';
  const parti = d.split('.'); const base = parti.length > 2 && parti.at(-2).length <= 3 ? parti.at(-3) : parti.at(-2) || parti[0];
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : d;
}
export const chiaveVoce = (v) => `${dominio(v.sito) || norm(v.nome)}|${norm(v.utente)}`;

// Confronto con l'elenco già decifrato: nuove, uguali (saltate) e diverse (aggiornano quella che c'è).
export function confronta(importate, esistenti) {
  const perChiave = new Map(esistenti.filter((e) => !e.archiviato_il).map((e) => [chiaveVoce(e), e]));
  const viste = new Set(); const out = { nuove: [], diverse: [], uguali: [] };
  for (const v of importate) {
    const k = chiaveVoce(v);
    if (viste.has(k)) continue; viste.add(k);
    const e = perChiave.get(k);
    if (!e) out.nuove.push(v);
    else if (e.password === v.password && (e.note || '') === (v.note || '')) out.uguali.push(v);
    else out.diverse.push({ ...v, id: e.id });
  }
  return out;
}

/* ---------- testo ---------- */
export function cerca(voci, testo) {
  const parole = norm(testo).split(/\s+/).filter(Boolean);
  if (!parole.length) return voci;
  return voci.filter((v) => { const dove = norm(`${v.nome} ${v.sito} ${v.utente}`); return parole.every((p) => dove.includes(p)); });
}
export const ordinate = (voci) => [...voci].sort((a, b) => norm(a.nome).localeCompare(norm(b.nome), 'it'));
export const iniziale = (v) => (String(v.nome || '?').trim()[0] || '?').toUpperCase();
export function doppie(voci) {
  const conta = new Map();
  voci.forEach((v) => { const k = chiaveVoce(v); conta.set(k, (conta.get(k) || 0) + 1); });
  return voci.filter((v) => conta.get(chiaveVoce(v)) > 1);
}
export function linkSito(sito) {
  const s = String(sito || '').trim();
  if (!s) return '';
  try { const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''; } catch { return ''; }
}

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%&*+-=?@_';
export function genera(n = 16, casuali = (k) => crypto.getRandomValues(new Uint32Array(k))) {
  const limite = Math.floor(2 ** 32 / ALFABETO.length) * ALFABETO.length;
  let out = '';
  while (out.length < n) for (const x of casuali(n)) { if (x < limite && out.length < n) out += ALFABETO[x % ALFABETO.length]; }
  return out;
}
export function forza(pw) {
  const s = String(pw || '');
  const tipi = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(s)).length;
  if (s.length >= 14 && tipi >= 3) return { livello: 'robusta', testo: `Robusta · ${s.length} caratteri` };
  if (s.length >= 10 && tipi >= 2) return { livello: 'media', testo: `Discreta · ${s.length} caratteri` };
  return { livello: 'debole', testo: s ? `Debole · ${s.length} caratteri` : 'Vuota' };
}

/* ---------- database ---------- */
const esito = ({ data, error }) => {
  if (error) {
    const t = `${error.code || ''} ${error.message || ''}`;
    throw new Error(/42P01|PGRST205|password_mie/.test(t) && /exist|schema cache|not find|relation/i.test(t) ? 'L\'app Password sarà disponibile dopo l\'aggiornamento del database.' : error.message);
  }
  return data;
};
function controlla(v) {
  const nome = String(v.nome ?? '').trim();
  if (!nome) throw new Error('Scrivi il nome (es. Banca, Email).');
  if (nome.length > 200 || String(v.sito ?? '').length > 500 || String(v.utente ?? '').length > 320) throw new Error('Campo troppo lungo.');
  if (String(v.password ?? '').length > 1000 || String(v.note ?? '').length > 4000) throw new Error('Password o note troppo lunghe.');
  return { nome, sito: String(v.sito ?? '').trim(), utente: String(v.utente ?? '').trim() };
}
export async function caricaPassword(db) {
  return esito(await db.from('password_mie').select(CAMPI).order('nome', { ascending: true }).limit(5000)) || [];
}
// Password e note insieme in un solo blocco cifrato, legato all'id della voce.
export const apriVoce = async (chiave, riga) => ({ ...riga, ...(await decifra(chiave, riga.id, riga.segreto, AMBITO)) });
export async function apriTutte(chiave, righe) {
  return Promise.all(righe.map(async (r) => { try { return await apriVoce(chiave, r); } catch { return { ...r, password: null, note: null, illeggibile: true }; } }));
}
export async function nuovaPassword(db, chiave, v, origine = 'manuale', uuid = () => crypto.randomUUID()) {
  const campi = controlla(v); const id = uuid();
  const segreto = await cifra(chiave, id, { password: String(v.password ?? ''), note: String(v.note ?? '') }, AMBITO);
  return esito(await db.from('password_mie').insert({ id, ...campi, segreto, origine }).select(CAMPI).single());
}
// La versione precedente (già cifrata) va nello storico; le più vecchie oltre MAX_STORICO escono.
export async function modificaPassword(db, chiave, riga, v) {
  const campi = controlla(v);
  const segreto = await cifra(chiave, riga.id, { password: String(v.password ?? ''), note: String(v.note ?? '') }, AMBITO);
  const storico = [{ ...riga.segreto, fino_al: new Date().toISOString() }, ...(riga.storico || [])].slice(0, MAX_STORICO);
  return esito(await db.from('password_mie').update({ ...campi, segreto, storico, modificato_il: new Date().toISOString() }).eq('id', riga.id).select(CAMPI).single());
}
export async function apriStorico(chiave, riga) {
  return Promise.all((riga.storico || []).map(async (b) => { try { return { ...(await decifra(chiave, riga.id, b, AMBITO)), fino_al: b.fino_al }; } catch { return { password: null, fino_al: b.fino_al }; } }));
}
export async function archiviaPassword(db, id, archivia = true) {
  return esito(await db.from('password_mie').update({ archiviato_il: archivia ? new Date().toISOString() : null }).eq('id', id).select(CAMPI).single());
}
