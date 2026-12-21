// PDF-PRO fase 2 (PO 2026-12-21): dopo una scansione l'OCR propone il titolo del file (prime righe, date,
// importi) — una proposta che Luca accetta con un tocco, mai un rinomina automatico. I codici degli avvisi
// pagoPA (QR e DataMatrix) e i QR di bonifico SEPA precompilano nome, importo e scadenza del foglio di
// salvataggio. Solo lettura: nessun pagamento parte da qui. Tutto in locale, nessuna rete.

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const due = (n) => String(n).padStart(2, '0');

/** Data valida → 'AAAA-MM-GG' (null se non è una data vera). */
export function dataIso(g, m, a) {
  let anno = Number(a); if (String(a).length === 2) anno += 2000;
  const giorno = Number(g), mese = Number(m);
  if (!(anno >= 1990 && anno <= 2100 && mese >= 1 && mese <= 12 && giorno >= 1 && giorno <= 31)) return null;
  const d = new Date(Date.UTC(anno, mese - 1, giorno));
  return d.getUTCMonth() === mese - 1 ? `${anno}-${due(mese)}-${due(giorno)}` : null;
}

const RE_DATA = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g;
const RE_DATA_MESE = new RegExp(`\\b(\\d{1,2})\\s+(${MESI.join('|')})\\s+(\\d{4})\\b`, 'gi');

/** Tutte le date del testo, nell'ordine in cui compaiono: [{ iso, indice }]. */
export function trovaDate(testo) {
  const t = String(testo || ''); const out = [];
  for (const m of t.matchAll(RE_DATA)) { const iso = dataIso(m[1], m[2], m[3]); if (iso) out.push({ iso, indice: m.index }); }
  for (const m of t.matchAll(RE_DATA_MESE)) { const iso = dataIso(m[1], MESI.indexOf(m[2].toLowerCase()) + 1, m[3]); if (iso) out.push({ iso, indice: m.index }); }
  return out.sort((a, b) => a.indice - b.indice);
}

/** «Scadenza / entro il / da pagare entro» seguito da una data → 'AAAA-MM-GG'. */
export function trovaScadenza(testo) {
  const t = String(testo || '');
  const chiave = /(scadenz\w*|scade\b|entro\s+il|da\s+pagare\s+entro|pagare\s+entro)/gi;
  for (const m of t.matchAll(chiave)) {
    const dopo = trovaDate(t.slice(m.index, m.index + 60));
    if (dopo.length) return dopo[0].iso;
  }
  return null;
}

/** Importo in euro «1.234,56» / «84,50 €» / «EUR 12.30» → numero. */
export const numeroEuro = (s) => {
  const x = String(s ?? '').replace(/\s/g, '').replace(/€|EUR/gi, '');
  if (!/\d/.test(x)) return null;
  const n = /,\d{1,2}$/.test(x) ? Number(x.replace(/\./g, '').replace(',', '.')) : Number(x.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

/** L'importo più probabile: quello vicino a «totale / importo / da pagare», altrimenti il più alto con €. */
export function trovaImporto(testo) {
  const t = String(testo || '');
  const valore = '(\\d{1,3}(?:[.\\s]\\d{3})*(?:,\\d{2})|\\d+(?:[.,]\\d{2}))';
  const vicino = new RegExp(`(?:totale(?:\\s+da\\s+pagare)?|importo(?:\\s+da\\s+pagare)?|da\\s+pagare|saldo)[^\\d\\n]{0,25}${valore}`, 'i').exec(t);
  if (vicino) { const n = numeroEuro(vicino[1]); if (n > 0) return n; }
  const conEuro = [...t.matchAll(new RegExp(`(?:€|EUR)\\s*${valore}|${valore}\\s*(?:€|EUR|euro)`, 'gi'))]
    .map((m) => numeroEuro(m[1] || m[2])).filter((n) => n > 0);
  return conEuro.length ? Math.max(...conEuro) : null;
}

export const euro = (n) => `${n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const dataBreve = (iso) => { const [a, m, g] = iso.split('-'); return `${g}-${m}-${a}`; };

/** Prima riga che sembra un titolo: lettere vere, non un numero, non un indirizzo e-mail/web. */
function rigaTitolo(testo) {
  const righe = String(testo || '').split(/\n+/).map((r) => r.replace(/\s+/g, ' ').trim());
  for (const r of righe.slice(0, 12)) {
    const lettere = (r.match(/[A-Za-zÀ-ÿ]/g) || []).length;
    if (lettere < 4 || lettere / r.length < 0.5) continue;
    if (/@|https?:|www\.|^pag(ina)?\.?\s*\d/i.test(r)) continue;
    const pulita = r.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
    if (pulita.length >= 4) return pulita.length > 48 ? `${pulita.slice(0, 48).replace(/\s+\S*$/, '')}` : pulita;
  }
  return null;
}

/** Titolo proposto per il file: «Prima riga - GG-MM-AAAA - 84,50 euro» (null se il testo non basta).
 * Solo caratteri che restano nel nome del file (nomePdf): trattini, virgola, lettere e cifre. */
export function propostaTitolo(testo) {
  const riga = rigaTitolo(testo);
  if (!riga) return null;
  const data = trovaDate(testo)[0]?.iso;
  const importo = trovaImporto(testo);
  const soldi = importo && `${importo.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\./g, '')} euro`;
  return [riga.replace(/[^\w\-, àèéìòù]+/gi, ' ').replace(/\s+/g, ' ').trim(), data && dataBreve(data), soldi].filter(Boolean).join(' - ');
}

/* ---------- codici: pagoPA (QR e DataMatrix) e bonifico SEPA (EPC) ---------- */
const centesimi = (s) => { const n = Number(s); return Number.isFinite(n) && n > 0 ? Math.round(n) / 100 : null; };

/**
 * Valore letto dal codice → { tipo, nome, importo, scadenza, codiceAvviso?, ente?, iban? } o null se non è un
 * codice di pagamento. Nessun pagamento parte da qui.
 */
export function leggiCodicePagamento(valore) {
  const v = String(valore || '').trim();
  // QR pagoPA: PAGOPA|002|<codice avviso 18>|<CF ente 11>|<importo in centesimi>
  let m = /^PAGOPA\|00\d\|(\d{18})\|(\d{11})\|(\d{1,12})$/i.exec(v);
  if (m) return { tipo: 'pagopa', codiceAvviso: m[1], ente: m[2], importo: centesimi(m[3]), scadenza: null, nome: `Avviso pagoPA ${m[1].slice(-6)}` };
  // DataMatrix del bollettino pagoPA (Poste): codfase=NBPA;18<avviso>12<conto>10<importo>3896<CF ente><CF debitore><nome><causale>
  m = /^codfase=NBPA;18(\d{18})12(\d{12})10(\d{10})3(\d{3})(\w{11})([\w ]{16})(.{0,40})(.{0,110})/i.exec(v);
  if (m) {
    const causale = m[8].replace(/\s+/g, ' ').trim();
    return { tipo: 'pagopa', codiceAvviso: m[1], ente: m[5], importo: centesimi(m[3]), scadenza: null, nome: causale ? causale.slice(0, 60) : `Avviso pagoPA ${m[1].slice(-6)}` };
  }
  // QR di bonifico SEPA (EPC069-12): BCD / versione / codifica / SCT / BIC / beneficiario / IBAN / EUR12.34 / … / causale
  const r = v.split(/\r?\n/);
  if (r[0] === 'BCD' && /^00[12]$/.test(r[1] || '') && r[3] === 'SCT' && r[5] && r[6]) {
    const imp = /^EUR(\d+(?:\.\d{1,2})?)$/.exec(r[7] || '');
    const causale = (r[10] || r[9] || '').trim();
    return { tipo: 'bonifico', iban: r[6].replace(/\s/g, ''), importo: imp ? Number(imp[1]) : null, scadenza: null, nome: [r[5].trim(), causale].filter(Boolean).join(' · ').slice(0, 80) };
  }
  return null;
}
