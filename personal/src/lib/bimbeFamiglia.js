// BIMBE-CASA (PO 2026-12-10: "Usa la ui pro max e fammi il resto, anche grafica pro e molto fluido e con pochi
// passaggi"; mockup «Bimbe nell'agenda», tavole 6–11). Home della famiglia, agenda, spese condivise con il saldo
// fra Luca e la mamma, salute (visite) e documenti con scadenza, colore e simbolo di ogni bimba.
// Nessuna tabella nuova: tutto vive nelle schede 'bimbe' di `mie_cose` (RLS famiglia già in vigore):
//  * una scheda per bimba: impegni, visite e spese della bimba nel registro; documenti e salute nei campi.
//  * una scheda «Famiglia» (tipo 'famiglia', creata al primo uso): spese per tutte, pareggi, impegni degli adulti.
// Una riga di registro è una spesa se ha `pagato` ('luca' | 'mamma'); `quota` = percentuale a carico di Luca.
const pulito = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const ADULTI = [['luca', 'Luca'], ['mamma', 'Mamma']];
export const nomeAdulto = (id) => ADULTI.find(([a]) => a === id)?.[1] || '';
export const adultoValido = (v) => (ADULTI.some(([a]) => a === v) ? v : '');
export const chiValido = (v) => (['luca', 'mamma', 'famiglia'].includes(v) ? v : '');
export const quotaValida = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return String(v ?? '').trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100 ? String(Math.round(n)) : ''; };

/* ---------- colore e simbolo ---------- */

// Colori delle bimbe (oltre ai sei delle altre app): nome → [etichetta, colore]. Contrasto ≥ 4.5:1 col bianco.
export const COLORI_BIMBE = {
  viola: ['Viola', '#7a4fd0'], fucsia: ['Fucsia', '#b8327e'], fragola: ['Fragola', '#c8374a'], arancio: ['Arancio', '#b85a12'],
  sole: ['Sole', '#9a6b00'], prato: ['Prato', '#2f7d32'], mare: ['Mare', '#0f6f8f'], cielo: ['Cielo', '#1d72b0'],
  notte: ['Notte', '#3a4a8c'], lilla: ['Lilla', '#8a55b5'], laguna: ['Laguna', '#0f7a6c'], pietra: ['Pietra', '#5f6672'],
};
export const SIMBOLI = [['stella', 'Stella'], ['cuore', 'Cuore'], ['luna', 'Luna'], ['fiore', 'Fiore'], ['fulmine', 'Fulmine'], ['nota', 'Nota']];
export const simboloDi = (s) => (s?.campi || []).find((c) => c.tipo === 'simbolo')?.valore || '';
export const campoSimboloPulito = (c) => ({ gruppo: 'bimba', etichetta: 'Simbolo', valore: SIMBOLI.some(([id]) => id === c.valore) ? c.valore : '', tipo: 'simbolo', avviso: false });
export function campiConSimbolo(campi = [], simbolo) {
  const c = campoSimboloPulito({ valore: simbolo });
  const i = campi.findIndex((x) => x.tipo === 'simbolo');
  return i < 0 ? [...campi, c] : campi.map((x, j) => (j === i ? c : x));
}
// Il colore di una sorella non si può prendere: «Arancio è già di Giulia».
export const coloreDiAltre = (schede, id, colore) => schede.find((s) => s.id !== id && s.tipo === 'bimba' && s.colore === colore) || null;

/* ---------- chi sta usando l'app ---------- */

export const CHIAVE_CHI = 'poliedra_bimbe_chi';
// Luca (account principale) è sempre «luca». Un account famiglia sceglie una volta su questo telefono:
// 'mamma' o l'id della scheda di una bimba. È solo per i saluti e i filtri: i dati li protegge la RLS.
export function chiSonoQui(famiglia, schede = [], memoria = globalThis.localStorage) {
  if (!famiglia) return 'luca';
  let v = ''; try { v = memoria?.getItem(CHIAVE_CHI) || ''; } catch { v = ''; }
  return v === 'mamma' || schede.some((s) => s.id === v && s.tipo === 'bimba') ? v : '';
}
export function ricordaChi(v, memoria = globalThis.localStorage) { try { memoria?.setItem(CHIAVE_CHI, v); } catch { /* niente memoria: si richiede */ } }

/* ---------- scheda Famiglia ---------- */

export const schedaFamiglia = (schede = []) => schede.find((s) => s.tipo === 'famiglia') || null;
export const soloBimbe = (schede = []) => schede.filter((s) => s.tipo !== 'famiglia');

/* ---------- spese condivise ---------- */

const soldi = (v) => { const n = Number(String(v ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '')); return Number.isFinite(n) && String(v ?? '').trim() ? n : null; };
const cent = (n) => Math.round(n * 100) / 100;
export const DIVISIONI = [['50', 'Metà'], ['60', '60 Luca / 40 mamma'], ['40', '40 Luca / 60 mamma'], ['100', 'Tutto Luca'], ['0', 'Tutto mamma']];
export const testoDivisione = (q) => DIVISIONI.find(([v]) => v === String(q))?.[1] || `${q} Luca / ${100 - Number(q)} mamma`;

// Tutte le spese (righe con `pagato`) delle schede, con per chi sono.
export function speseDi(schede = []) {
  const out = [];
  for (const s of schede) {
    const fam = s.tipo === 'famiglia';
    (s.registro || []).forEach((r, indice) => {
      if (!adultoValido(r.pagato) || soldi(r.importo) == null || !ISO.test(String(r.data))) return;
      out.push({
        chiave: `${s.id}:${r.id || indice}`, scheda: s.id, id: r.id || '', indice, data: r.data, importo: cent(soldi(r.importo)),
        cosa: pulito(r.note) || pulito(r.voce) || 'Spesa', pagato: r.pagato, quota: quotaValida(r.quota) || '50',
        pareggio: fam && pulito(r.voce) === 'Pareggio', per: fam ? 'tutte' : s.id, nome: fam ? 'Tutte' : pulito(s.nome).split(' ')[0],
      });
    });
  }
  return out.sort((a, b) => b.data.localeCompare(a.data) || b.importo - a.importo);
}
// Quanto la mamma deve a Luca (positivo) o Luca alla mamma (negativo), al netto dei pareggi.
export function saldo(spese = []) {
  let deve = 0;
  for (const x of spese) {
    if (x.pareggio) { deve += x.pagato === 'mamma' ? -x.importo : x.importo; continue; }
    const luca = x.importo * Number(x.quota) / 100, mamma = x.importo - luca;
    deve += x.pagato === 'luca' ? mamma : -luca;
  }
  return cent(deve) || 0; // mai -0
}
export const testoSaldo = (n) => (Math.abs(n) < 0.005 ? 'Siete pari' : n > 0 ? 'la mamma deve a Luca' : 'Luca deve alla mamma');
export const pagatiNelMese = (spese = [], mese) => {
  const m = spese.filter((x) => !x.pareggio && x.data.startsWith(mese));
  return Object.fromEntries(ADULTI.map(([a]) => [a, cent(m.filter((x) => x.pagato === a).reduce((t, x) => t + x.importo, 0))]));
};
export function rigaSpesa({ cosa, importo, pagato, quota, data }) {
  const n = soldi(importo);
  if (n == null || n <= 0) throw new Error('Scrivi l\'importo');
  if (!ISO.test(String(data))) throw new Error('Scegli il giorno');
  if (!adultoValido(pagato)) throw new Error('Chi ha pagato?');
  return { id: Math.random().toString(36).slice(2, 10).padEnd(8, '0'), data, voce: 'Spesa', note: pulito(cosa) || 'Spesa', importo: n.toFixed(2).replace('.', ','), pagato, quota: quotaValida(quota) || '50' };
}
// Pareggia: chi deve paga all'altro il saldo; il saldo torna a zero.
export function rigaPareggio(s, data) {
  if (Math.abs(s) < 0.005) throw new Error('Siete già pari');
  return { id: Math.random().toString(36).slice(2, 10).padEnd(8, '0'), data, voce: 'Pareggio', note: 'Pareggio', importo: Math.abs(s).toFixed(2).replace('.', ','), pagato: s > 0 ? 'mamma' : 'luca', quota: '0' };
}
export const euro = (n) => Number(n || 0).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });

/* ---------- salute ---------- */

export const VOCI_SALUTE = ['Pediatra', 'Vaccino', 'Dentista', 'Visita', 'Oculista', 'Analisi', 'Certificato'];
const SALUTE = /pediatr|vaccin|dentist|visit|oculist|analisi|certificat|ortodont|logoped|bilancio/i;
export const eSalute = (r) => !adultoValido(r.pagato) && SALUTE.test(`${r.voce || ''} ${r.materia || ''}`);
// Visite delle bimbe (registro) e scadenze di salute (campi): per la pagina Salute.
export function visiteDi(schede = []) {
  const out = [];
  for (const s of soloBimbe(schede)) (s.registro || []).forEach((r, indice) => {
    if (!eSalute(r) || !ISO.test(String(r.data))) return;
    out.push({ chiave: `${s.id}:${r.id || indice}`, bimba: s.id, id: r.id || '', indice, data: r.data, voce: pulito(r.voce), ora: pulito(r.ora), luogo: pulito(r.luogo), note: pulito(r.note), esito: pulito(r.esito) });
  });
  return out.sort((a, b) => b.data.localeCompare(a.data));
}

/* ---------- documenti ---------- */

const DOC = /carta d'identit|passaporto|tessera|certificato|permesso|abbonament|green pass|patente/i;
// I documenti di una bimba: le date con scadenza dei campi che parlano di documenti, col numero accanto se c'è.
export function documentiDi(s) {
  const campi = s.campi || [];
  return campi.map((c, i) => ({ c, i })).filter(({ c }) => c.tipo === 'data' && c.avviso && (c.gruppo === 'documenti' || DOC.test(c.etichetta)))
    .map(({ c, i }) => {
      const nome = pulito(c.etichetta).replace(/\s*:\s*scadenza$/i, '');
      const numero = campi.findIndex((x) => x.tipo !== 'data' && pulito(x.etichetta).toLowerCase() === `${nome.toLowerCase()}: numero`);
      return { i, nome, data: ISO.test(String(c.valore)) ? c.valore : '', numero: numero >= 0 ? pulito(campi[numero].valore) : '', iNumero: numero };
    });
}
export const nascondiNumero = (n) => (pulito(n).length > 4 ? `•••• ${pulito(n).slice(-3)}` : pulito(n));
export function campiNuovoDocumento(campi = [], nome, data, numero) {
  const n = pulito(nome);
  if (!n) throw new Error('Scrivi che documento è');
  return [...campi, { gruppo: 'documenti', etichetta: `${n}: scadenza`, valore: data || '', tipo: 'data', avviso: true },
    ...(pulito(numero) ? [{ gruppo: 'documenti', etichetta: `${n}: numero`, valore: pulito(numero), tipo: 'testo', avviso: false }] : [])];
}

/* ---------- giorni ---------- */

export const oggiIso = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const piuGiorni = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
export const giorniTra = (da, a) => Math.round((new Date(`${a}T12:00:00`) - new Date(`${da}T12:00:00`)) / 86400000);
export const lunediDi = (iso) => { const d = new Date(`${iso}T12:00:00`); const g = (d.getDay() + 6) % 7; return piuGiorni(iso, -g); };
export function traQuanto(giorni) {
  if (giorni < -1) return `scaduto da ${-giorni} giorni`;
  if (giorni === -1) return 'scaduto ieri';
  if (giorni === 0) return 'oggi';
  if (giorni === 1) return 'domani';
  if (giorni < 45) return `tra ${giorni} giorni`;
  if (giorni < 365) return `tra ${Math.round(giorni / 30)} mesi`;
  return 'valido';
}
export const statoScadenza = (giorni) => (giorni < 0 ? 'scaduta' : giorni <= 90 ? 'presto' : 'ok');

// Impegni degli adulti (scheda Famiglia): { voce: 'Impegno', note = titolo, data, ora, chi }.
export function impegniAdulti(schede = [], da, a) {
  const f = schedaFamiglia(schede); if (!f) return [];
  return (f.registro || []).map((r, indice) => ({ r, indice })).filter(({ r }) => !adultoValido(r.pagato) && ISO.test(String(r.data)) && r.data >= da && r.data <= a)
    .map(({ r, indice }) => ({ chiave: `${f.id}:${r.id || indice}`, scheda: f.id, id: r.id || '', indice, data: r.data, ora: pulito(r.ora), titolo: pulito(r.note) || pulito(r.voce) || 'Impegno', chi: chiValido(r.chi) || 'famiglia' }));
}
