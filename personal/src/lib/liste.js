// SPESA-REGALI (PO 2026-11-28, mockup C «Blocco e cartelle» approvato): la lista della spesa da spuntare man mano e
// le idee regalo per persona (Giulia, Martina…, si aggiungono; «io» = la propria lista desideri). Tabelle
// `regali_persone` e `liste_voci`. Qui solo dati e testo, senza React: l'app e i test usano le stesse funzioni.
// Mai cancellazioni: «Togli» e «Togli spuntati» archiviano.

const esito = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const pulito = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// Colori delle cartelle-persona (l'iniziale sulla cartella gialla), in giro; «io» è sempre blu.
export const COLORI = ['#E0507F', '#8764B8', '#E2852F', '#13A10E', '#038387', '#C42B1C', '#4A8BEA', '#8E562E'];
export const COLORE_IO = '#0F6CBD';
export const coloreNuovo = (persone = []) => {
  const usati = persone.filter((p) => !p.io).map((p) => p.colore);
  return COLORI.find((c) => !usati.includes(c)) || COLORI[usati.length % COLORI.length];
};
export const iniziale = (nome) => (pulito(nome).match(/[\p{L}\d]/u)?.[0] || '?').toUpperCase();

// Un prezzo scritto («35», «35,50», «€ 12.9») → numero con due decimali, o null.
export function prezzo(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
  let t = String(v).replace(/[€\s]/g, '');
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}
export const euro = (n) => Number(n || 0).toLocaleString('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(Number(n || 0)) ? 0 : 2 });

/* ---------- campi da salvare ---------- */
export function campiPersona(s) {
  const out = {};
  if ('nome' in s) { out.nome = pulito(s.nome).slice(0, 80); if (!out.nome) throw new Error('Scrivi il nome'); }
  if ('colore' in s) out.colore = /^#[0-9A-Fa-f]{6}$/.test(s.colore || '') ? s.colore : COLORI[0];
  if ('io' in s) out.io = Boolean(s.io);
  if ('note' in s) out.note = pulito(s.note) || null;
  if ('ordine' in s) out.ordine = Number.isFinite(Number(s.ordine)) ? Math.round(Number(s.ordine)) : 0;
  return out;
}
export function campiVoce(s) {
  const out = {};
  if ('lista' in s) { if (!['spesa', 'regali'].includes(s.lista)) throw new Error('Lista non valida'); out.lista = s.lista; }
  if ('persona_id' in s) out.persona_id = s.persona_id || null;
  if ('testo' in s) { out.testo = pulito(s.testo).slice(0, 200); if (!out.testo) throw new Error('Scrivi cosa'); }
  if ('quantita' in s) out.quantita = pulito(s.quantita).slice(0, 40) || null;
  if ('prezzo' in s) out.prezzo = prezzo(s.prezzo);
  if ('preso' in s) out.preso = Boolean(s.preso);
  if ('note' in s) out.note = pulito(s.note) || null;
  if ('negozio' in s) out.negozio = pulito(s.negozio).slice(0, 80) || null;
  // SPESA-REGALI fase 3: la scheda del regalo.
  if ('stato' in s) { out.stato = STATI.some(([k]) => k === s.stato) ? s.stato : null; if (out.stato) out.preso = out.stato !== 'idea'; }
  if ('titolo' in s) out.titolo = String(s.titolo ?? '').replace(/\s+/g, ' ').trim().slice(0, 600) || null;
  if ('link' in s) out.link = linkValido(s.link);
  if ('foto' in s) out.foto = typeof s.foto === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(s.foto) && s.foto.length <= 300000 ? s.foto : null;
  if ('etichette' in s) out.etichette = pulisciEtichette(s.etichette);
  for (const k of ['ordinato_il', 'arrivato_il']) if (k in s) out[k] = /^\d{4}-\d{2}-\d{2}$/.test(String(s[k] || '')) ? s[k] : null;
  // SPESA-REGALI fase 2: un'idea regalo senza persona resta «Da smistare» finché Luca non sceglie a chi darla.
  if (out.lista === 'spesa') out.persona_id = null;
  return out;
}

/* ---------- viste ---------- */
// La spesa: prima le cose da prendere (nell'ordine in cui sono state scritte), poi quelle già nel carrello.
export const ordinaSpesa = (voci = []) => {
  const per = (a, b) => String(a.creato_il || '').localeCompare(String(b.creato_il || ''));
  return [...voci.filter((v) => !v.preso).sort(per), ...voci.filter((v) => v.preso).sort(per)];
};
// Le persone: prima gli altri (nell'ordine, poi per nome), «io» per ultimo.
export const ordinaPersone = (persone = []) => [...persone].sort((a, b) => Number(Boolean(a.io)) - Number(Boolean(b.io)) || (a.ordine || 0) - (b.ordine || 0) || a.nome.localeCompare(b.nome));
// SPESA-REGALI fase 3: il costo di un regalo è prezzo × quantità (quantità vuota = 1).
export const quanti = (v) => { const n = parseInt(String(v?.quantita ?? ''), 10); return Number.isInteger(n) && n > 0 ? n : 1; };
export const importo = (v) => Math.round((Number(v?.prezzo) || 0) * quanti(v) * 100) / 100;
const somma = (l) => Math.round(l.reduce((t, v) => t + importo(v), 0) * 100) / 100;
export function totali(voci = []) {
  const presi = voci.filter((v) => v.preso);
  return { n: voci.length, presi: presi.length, spesi: somma(presi), totale: somma(voci), senzaPrezzo: voci.filter((v) => v.prezzo === null || v.prezzo === undefined).length };
}
export function riepilogoPersona(persona, voci = []) {
  const t = totali(voci.filter((v) => v.persona_id === persona.id));
  return { ...t, mancano: t.n - t.presi };
}
export const testoConta = (persona, r) => (persona.io ? `${r.n} ${r.n === 1 ? 'desiderio' : 'desideri'}` : `${r.presi}/${r.n} presi`);
// Stato del regalo: idea → ordinato → arrivato → regalato. Le righe vecchie senza stato seguono `preso`.
export const STATI = [['idea', 'Idea'], ['ordinato', 'Ordinato'], ['arrivato', 'Arrivato'], ['regalato', 'Regalato']];
export const statoDi = (v) => (STATI.some(([k]) => k === v?.stato) ? v.stato : v?.preso ? 'ordinato' : 'idea');
export const statoVoce = (v, persona) => { const k = statoDi(v); return k === 'idea' && persona?.io ? 'Vorrei' : STATI.find(([x]) => x === k)[1]; };
const oggiIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
// Il cambio di stato: `preso` segue lo stato, le date si segnano la prima volta.
export function cambioStato(v, stato) {
  const out = { stato, preso: stato !== 'idea' };
  if (stato === 'idea') { out.ordinato_il = null; out.arrivato_il = null; }
  if (stato !== 'idea' && !v.ordinato_il) out.ordinato_il = oggiIso();
  if ((stato === 'arrivato' || stato === 'regalato') && !v.arrivato_il) out.arrivato_il = oggiIso();
  return out;
}
export const linkValido = (t) => { const x = pulito(t); if (!x) return null; const u = /^https?:\/\//i.test(x) ? x : `https://${x}`; return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(u) ? u.slice(0, 2000) : null; };
export const nomeCartella = (p) => (p.io ? 'Io (desideri)' : p.nome);

// Il testo da condividere della spesa (solo le cose ancora da prendere).
export function testoSpesa(voci = []) {
  const da = ordinaSpesa(voci).filter((v) => !v.preso);
  return da.length ? ['Lista della spesa', ...da.map((v) => `- ${v.testo}${v.quantita ? ` (${v.quantita})` : ''}`)].join('\n') : '';
}

/* ---------- database ---------- */
const COL_P = 'id, nome, colore, io, note, ordine, creato_il, modificato_il';
const COL_V = 'id, lista, persona_id, testo, quantita, prezzo, preso, preso_il, note, negozio, stato, titolo, link, foto, ordinato_il, arrivato_il, etichette, creato_il, modificato_il';
export async function caricaListe(db) {
  const [persone, voci] = await Promise.all([
    db.from('regali_persone').select(COL_P).is('archiviato_il', null).order('ordine').order('nome').then(esito),
    db.from('liste_voci').select(COL_V).is('archiviato_il', null).order('creato_il').then(esito),
  ]);
  return { persone: ordinaPersone(persone), voci: voci.map((v) => ({ ...v, prezzo: v.prezzo === null ? null : Number(v.prezzo) })) };
}
const numerico = (v) => (v ? { ...v, prezzo: v.prezzo === null || v.prezzo === undefined ? null : Number(v.prezzo) } : v);
export const creaVoce = async (db, v) => numerico(esito(await db.from('liste_voci').insert(campiVoce(v)).select(COL_V).single()));
export const salvaVoce = async (db, id, patch) => numerico(esito(await db.from('liste_voci').update(campiVoce(patch)).eq('id', id).select(COL_V).single()));
const adesso = () => new Date().toISOString();
// SPESA-REGALI fase 3 (PO 2026-11-29: "Devono poter essere eliminati facilmente"): un regalo si elimina davvero,
// solo dall'app (con «Annulla» per qualche secondo prima della cancellazione). Eccezione registrata in
// poliedron/archivio/CLAUDE.md; Claude non lo fa mai di sua iniziativa.
export async function eliminaRegalo(db, id) {
  if (!id) throw new Error('Regalo mancante');
  // Senza .single(): se la riga non c'è più (già eliminata) non è un errore.
  return esito(await db.from('liste_voci').delete().eq('id', id).eq('lista', 'regali').select('id'));
}
export const togliVoce = async (db, id) => esito(await db.from('liste_voci').update({ archiviato_il: adesso() }).eq('id', id).select('id').single());
// «Togli spuntati»: archivia le cose della spesa già nel carrello (gli id passati, per non toccare altro).
export async function togliSpuntati(db, ids) {
  if (!ids?.length) return [];
  return esito(await db.from('liste_voci').update({ archiviato_il: adesso() }).in('id', ids).eq('lista', 'spesa').eq('preso', true).select('id'));
}
export const creaPersona = async (db, p) => esito(await db.from('regali_persone').insert(campiPersona(p)).select(COL_P).single());
export const salvaPersona = async (db, id, patch) => esito(await db.from('regali_persone').update(campiPersona(patch)).eq('id', id).select(COL_P).single());
export const archiviaPersona = async (db, id) => esito(await db.from('regali_persone').update({ archiviato_il: adesso() }).eq('id', id).select('id').single());

// Per la Home del telefono e Start: quante cose da prendere (lettura leggera).
export async function listeHome(db) {
  const r = await db.from('liste_voci').select('id', { count: 'exact', head: true }).is('archiviato_il', null).eq('lista', 'spesa').eq('preso', false);
  if (r.error) throw new Error(r.error.message);
  return { daPrendere: r.count || 0 };
}

/* ---------- SPESA-REGALI fase 2: Da smistare e idee lette da foto ---------- */
// Le idee regalo senza persona («Da smistare»), nell'ordine in cui sono arrivate.
export const daSmistare = (voci = []) => voci.filter((v) => v.lista === 'regali' && !v.persona_id);
export const DA_SMISTARE = { id: null, nome: 'Da smistare', smistare: true };

// La risposta dello script → righe pulite { testo, prezzo, quantita, negozio, scelta } (senza doppioni).
export function pulisciLette(voci = []) {
  const viste = new Set();
  const out = [];
  for (const v of Array.isArray(voci) ? voci : []) {
    const testo = pulito(v?.nome ?? v?.testo).slice(0, 200);
    if (!testo) continue;
    const chiave = testo.toLowerCase();
    if (viste.has(chiave)) continue;
    viste.add(chiave);
    const q = Number(v?.quantita);
    const box = v?.riquadro && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(Number(v.riquadro[k]))) ? { x: +v.riquadro.x, y: +v.riquadro.y, w: +v.riquadro.w, h: +v.riquadro.h } : null;
    out.push({
      testo, prezzo: prezzo(v?.prezzo), quantita: Number.isInteger(q) && q > 1 ? String(q) : null, negozio: pulito(v?.negozio).slice(0, 80) || null, scelta: v?.spuntato !== false,
      titolo: pulito(v?.titolo).slice(0, 600) || null, immagine: Number.isInteger(v?.immagine) && v.immagine >= 0 ? v.immagine : null, riquadro: box && box.w > 5 && box.h > 5 ? box : null,
    });
  }
  return out;
}

// Manda le foto allo script (Claude, o Gemini di riserva) e riceve gli articoli letti. Solo foto scelte da Luca
// in questa schermata; lo script risponde solo con nomi, prezzi e negozio degli articoli.
export const MAX_FOTO = 12;
export async function leggiRegaliDaFoto({ token, url, immagini }, fetchImpl = fetch) {
  if (!token) throw new Error('Sessione scaduta: esci e rientra.');
  const foto = (immagini || []).slice(0, MAX_FOTO);
  if (!foto.length) throw new Error('Scegli almeno una foto');
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token, azione: 'regali_da_foto', immagini: foto.map((f) => ({ mime: f.mime, dati: f.dati })) }),
  });
  let r;
  try { r = await res.json(); } catch { throw new Error('Lettura delle foto non riuscita: riprova.'); }
  if (!r.ok) throw new Error(r.errore === 'File mancante' ? 'Lo script dell\'archivio va aggiornato per leggere le foto.' : (r.errore || 'Lettura delle foto non riuscita'));
  return pulisciLette(r.voci);
}

/* ---------- SPESA-REGALI fase 3b: rileggere un carrello già inserito aggiorna, non duplica ---------- */
const VUOTE = new Set(['di', 'da', 'del', 'della', 'per', 'con', 'e', 'il', 'la', 'le', 'lo', 'gli', 'un', 'una', 'in', 'a', 'the', 'set', 'x']);
const parole = (t) => new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !VUOTE.has(w)));
export function somiglianza(a, b) {
  const x = parole(a), y = parole(b);
  if (!x.size || !y.size) return 0;
  let comuni = 0; for (const w of x) if (y.has(w)) comuni += 1;
  return comuni / Math.min(x.size, y.size);
}
// Per ogni articolo letto, il regalo già presente più simile (≥ 0,6 delle parole del nome più corto), senza doppioni.
export function abbina(lette = [], regali = []) {
  const presi = new Set();
  return lette.map((x) => {
    let meglio = null, punti = 0;
    for (const v of regali) {
      if (presi.has(v.id)) continue;
      const p = Math.max(somiglianza(x.testo, v.testo), v.titolo ? somiglianza(x.testo, v.titolo) : 0);
      if (p > punti) { punti = p; meglio = v; }
    }
    if (meglio && punti >= 0.6) { presi.add(meglio.id); return { ...x, aggiorna: meglio.id, aggiornaId: meglio.id, aggiornaNome: meglio.testo }; }
    return { ...x, aggiorna: null };
  });
}
// Cosa scrivere su un regalo esistente da un articolo riletto: solo i campi vuoti (foto, titolo, prezzo, negozio).
export function patchDaLetta(v, x, foto) {
  const out = {};
  if (foto && !v.foto) out.foto = foto;
  if (x.titolo && !v.titolo) out.titolo = x.titolo;
  if (x.prezzo !== null && x.prezzo !== undefined && (v.prezzo === null || v.prezzo === undefined)) out.prezzo = x.prezzo;
  if (x.negozio && !v.negozio) out.negozio = x.negozio;
  return out;
}

/* ---------- SPESA-REGALI etichette: Natale, Compleanno, Altro (o scritte), con i totali per etichetta ---------- */
export const ETICHETTE_BASE = ['Natale', 'Compleanno', 'Altro'];
export const SENZA_ETICHETTA = '__senza';
export const etichetta = (t) => { const x = pulito(t).slice(0, 30); return x ? x.charAt(0).toUpperCase() + x.slice(1) : ''; };
export function pulisciEtichette(l) {
  const out = [];
  for (const t of Array.isArray(l) ? l : []) { const e = etichetta(t); if (e && !out.some((x) => x.toLowerCase() === e.toLowerCase())) out.push(e); }
  return out.slice(0, 6);
}
// Le etichette da offrire: prima quelle base, poi quelle usate nei regali (in ordine alfabetico).
export function etichetteDisponibili(voci = []) {
  const usate = new Set();
  for (const v of voci) for (const e of v.etichette || []) usate.add(e);
  return [...ETICHETTE_BASE, ...[...usate].filter((u) => !ETICHETTE_BASE.some((b) => b.toLowerCase() === u.toLowerCase())).sort((a, b) => a.localeCompare(b, 'it'))];
}
const ha = (v, e) => (v.etichette || []).some((x) => x.toLowerCase() === String(e).toLowerCase());
// Filtro: null = tutti, SENZA_ETICHETTA = quelli senza etichetta, altrimenti quelli con quell'etichetta.
export const filtraEtichetta = (voci = [], filtro = null) => (!filtro ? voci : filtro === SENZA_ETICHETTA ? voci.filter((v) => !(v.etichette || []).length) : voci.filter((v) => ha(v, filtro)));
// Totale di ogni etichetta (un regalo con due etichette conta in tutte e due), più «senza etichetta».
export function totaliPerEtichetta(voci = []) {
  const out = etichetteDisponibili(voci).map((e) => ({ etichetta: e, ...totali(filtraEtichetta(voci, e)) }));
  const senza = filtraEtichetta(voci, SENZA_ETICHETTA);
  return senza.length ? [...out, { etichetta: SENZA_ETICHETTA, ...totali(senza) }] : out;
}
export const alternaEtichetta = (lista = [], e) => (ha({ etichette: lista }, e) ? lista.filter((x) => x.toLowerCase() !== e.toLowerCase()) : pulisciEtichette([...lista, e]));
