// BANCHE passo 2: le parti pure della funzione `banche-collega` (nessuna rete, nessun database), usate dalla funzione
// (Deno) e dai test (Node). Enable Banking: JWT firmato RS256 con la chiave dell'applicazione (kid = id applicazione,
// iss enablebanking.com, aud api.enablebanking.com, come negli esempi ufficiali). SumUp: chiave API Bearer.

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const testoB64url = (s) => b64url(new TextEncoder().encode(s));

/* ---------- chiave dell'applicazione Enable Banking (file .pem) ---------- */
// Accetta PKCS#8 («BEGIN PRIVATE KEY») e PKCS#1 («BEGIN RSA PRIVATE KEY»): la seconda si avvolge in PKCS#8.
function lunghezzaDer(n) {
  if (n < 0x80) return [n];
  const b = []; while (n > 0) { b.unshift(n & 0xff); n >>= 8; }
  return [0x80 | b.length, ...b];
}
const derSeq = (tag, contenuto) => new Uint8Array([tag, ...lunghezzaDer(contenuto.length), ...contenuto]);
export function chiaveDaPem(pem) {
  const testo = String(pem || '').replace(/\\n/g, '\n').trim();
  const m = testo.match(/-----BEGIN (RSA )?PRIVATE KEY-----([\s\S]+?)-----END (RSA )?PRIVATE KEY-----/);
  if (!m) throw new Error('Chiave di Enable Banking non valida: serve il file .pem dell\'applicazione.');
  const der = Uint8Array.from(atob(m[2].replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  if (!m[1]) return der; // già PKCS#8
  const algoritmo = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]; // rsaEncryption, NULL
  return derSeq(0x30, [0x02, 0x01, 0x00, ...algoritmo, ...derSeq(0x04, der)]);
}
export async function jwtEnable(appId, pem, ora = Date.now(), durata = 3600) {
  if (!appId) throw new Error('Manca l\'id dell\'applicazione Enable Banking.');
  const chiave = await crypto.subtle.importKey('pkcs8', chiaveDaPem(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const iat = Math.floor(ora / 1000);
  const corpo = `${testoB64url(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: appId }))}.${testoB64url(JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat, exp: iat + durata }))}`;
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', chiave, new TextEncoder().encode(corpo));
  return `${corpo}.${b64url(firma)}`;
}

/* ---------- consenso ---------- */
export const GIORNI_CONSENSO = 180;
// Fino a quando chiedere il consenso: 180 giorni o meno se la banca ne permette meno (maximum_consent_validity, secondi).
export function validoFino(massimoSecondi, ora = Date.now()) {
  const max = GIORNI_CONSENSO * 86400;
  const s = Number(massimoSecondi) > 0 ? Math.min(max, Number(massimoSecondi)) : max;
  return new Date(ora + (s - 600) * 1000).toISOString(); // 10 minuti di margine
}
// Dove tornare dopo la banca: solo le app di Poliedron (mai un indirizzo qualsiasi scritto da fuori).
export function ritornoSicuro(url) {
  try {
    const u = new URL(url);
    const ok = (u.protocol === 'https:' && /(^|\.)poliedrasoft\.it$|\.vercel\.app$|\.netlify\.app$/.test(u.hostname)) || (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname));
    return ok ? `${u.origin}${u.pathname}` : null;
  } catch { return null; }
}

/* ---------- Enable Banking: conti, saldi, movimenti ---------- */
const pulito = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const ibanDi = (a) => pulito(a?.account_id?.iban || a?.account_id?.other?.identification || '').replace(/\s/g, '').toUpperCase() || null;
export function contoDaEnable(a, banca) {
  return {
    esterno_uid: a.uid,
    iban: /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(ibanDi(a) || '') ? ibanDi(a) : null,
    nome: pulito(a.product || a.details || (a.cash_account_type === 'CARD' ? 'Carta' : '') || 'Conto').slice(0, 120) || 'Conto',
    banca: pulito(banca).slice(0, 120),
    intestatario: pulito(a.name).slice(0, 200) || null,
    valuta: /^[A-Z]{3}$/.test(a.currency || '') ? a.currency : 'EUR',
  };
}
// Il saldo da mostrare: prima il disponibile, poi il contabile.
const PREFERITI = ['ITAV', 'CLAV', 'XPCD', 'ITBD', 'CLBD', 'OPAV', 'OPBD', 'PRCD', 'FWAV'];
export function saldoDaEnable(balances) {
  const lista = (balances || []).filter((b) => b?.balance_amount?.amount != null);
  if (!lista.length) return null;
  const b = [...lista].sort((x, y) => (PREFERITI.indexOf(x.balance_type) + 1 || 99) - (PREFERITI.indexOf(y.balance_type) + 1 || 99))[0];
  const n = Number(b.balance_amount.amount);
  if (!Number.isFinite(n)) return null;
  return { saldo: Math.round(n * 100) / 100, saldo_valuta: b.balance_amount.currency || 'EUR', saldo_tipo: b.balance_type || null };
}
async function impronta(testo) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(testo));
  return Array.from(new Uint8Array(h).slice(0, 12), (x) => x.toString(16).padStart(2, '0')).join('');
}
const dataIso = (d) => (/^\d{4}-\d{2}-\d{2}/.test(d || '') ? d.slice(0, 10) : null);
// Un movimento contabilizzato → riga di banche_movimenti. Quelli in attesa (PDNG) si saltano: cambiano id e importo.
export async function movimentoDaEnable(t, voceId) {
  if (!t || (t.status && t.status !== 'BOOK')) return null;
  const n = Number(t.transaction_amount?.amount);
  const data = dataIso(t.booking_date) || dataIso(t.value_date) || dataIso(t.transaction_date);
  if (!Number.isFinite(n) || !data) return null;
  const uscita = t.credit_debit_indicator === 'DBIT';
  const descrizione = pulito([].concat(t.remittance_information || []).join(' ')) || pulito(t.bank_transaction_code?.description || t.note || '') || null;
  const controparte = pulito(uscita ? t.creditor?.name : t.debtor?.name) || null;
  const id = pulito(t.entry_reference || t.transaction_id || '') || `h:${await impronta([data, n, uscita, descrizione, controparte].join('|'))}`;
  return { voce_id: voceId, id_esterno: id.slice(0, 300), data, data_valuta: dataIso(t.value_date), importo: Math.round((uscita ? -Math.abs(n) : Math.abs(n)) * 100) / 100,
    valuta: t.transaction_amount?.currency || 'EUR', descrizione: descrizione && descrizione.slice(0, 1000), controparte: controparte && controparte.slice(0, 300), tipo: t.bank_transaction_code?.code || null };
}
// Da quando chiedere i movimenti: la prima volta 90 giorni, poi dall'ultimo aggiornamento con 5 giorni di margine.
export function daQuando(ultimo, ora = Date.now()) {
  const g = ultimo ? Math.min(90, Math.ceil((ora - Date.parse(ultimo)) / 86400000) + 5) : 90;
  return new Date(ora - g * 86400000).toISOString().slice(0, 10);
}

/* ---------- SumUp: incassi del POS ---------- */
export function codiceEsercente(memberships) {
  const m = (memberships?.items || []).find((x) => (x.type === 'merchant' || x.resource?.type === 'merchant') && (x.status || 'accepted') === 'accepted');
  return m?.resource?.id || m?.resource_id || null;
}
// Il link «next» della cronologia: un indirizzo intero o solo la parte dopo il «?».
export function prossimaPagina(links) {
  const l = (links || []).find((x) => x.rel === 'next');
  if (!l?.href) return null;
  const h = String(l.href);
  return h.includes('?') ? h.slice(h.indexOf('?') + 1) : h;
}
export function commissioniPerTransazione(payouts) {
  const m = new Map();
  for (const p of payouts || []) if (p.transaction_code && Number.isFinite(Number(p.fee))) m.set(p.transaction_code, { fee: Number(p.fee), date: p.date });
  return m;
}
const TIPI_SUMUP = { PAYMENT: 'Incasso', REFUND: 'Rimborso', CHARGE_BACK: 'Storno' };
export function movimentoDaSumup(t, voceId, commissioni = new Map()) {
  if (!t?.transaction_code || !['SUCCESSFUL', 'REFUNDED'].includes(t.status)) return null;
  const n = Number(t.amount);
  const data = dataIso(t.timestamp);
  if (!Number.isFinite(n) || !data) return null;
  const entrata = t.type !== 'REFUND' && t.type !== 'CHARGE_BACK';
  const c = commissioni.get(t.transaction_code);
  return { voce_id: voceId, id_esterno: `sumup:${t.transaction_code}`, data, importo: Math.round((entrata ? n : -Math.abs(n)) * 100) / 100, valuta: t.currency || 'EUR',
    descrizione: [TIPI_SUMUP[t.type] || 'Incasso', t.payment_type === 'POS' ? 'POS' : t.payment_type, t.card_type, t.product_summary].filter(Boolean).join(' · ').slice(0, 1000),
    commissione: c ? Math.round(c.fee * 100) / 100 : null, accredito_il: dataIso(t.payout_date) || dataIso(c?.date), tipo: t.type || null };
}
