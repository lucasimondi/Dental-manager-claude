// BANCHE passo 2 (PO 2026-11-29: "Ok, partiamo con Enable Banking e SumUp"): saldi e movimenti in sola lettura.
// Progetto archivio-documenti. Le chiavi stanno solo nei segreti delle Edge Functions:
//   ENABLE_BANKING_APP_ID, ENABLE_BANKING_KEY (contenuto del file .pem), SUMUP_API_KEY, SUMUP_MERCHANT_CODE (facoltativo).
// - POST {azione} con il token di sessione del proprietario: 'stato', 'banche', 'collega', 'aggiorna', 'scollega', 'sumup'.
// - GET …/banche-collega/ritorno?code=&state=: la banca rimanda qui dopo il consenso; si crea la sessione e si torna
//   all'app. Lo `state` è casuale, monouso e scade dopo un'ora.
// - POST {azione:'notturno'} con l'intestazione x-banche-cron (segreto nel Vault, lo usa solo pg_cron): aggiornamento
//   del mattino.
// Nessun pagamento, nessuna cancellazione nelle banche (scollegare chiude solo il consenso). Niente a modelli AI.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import * as L from './logica.js';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const RITORNO = `${SUPABASE_URL}/functions/v1/banche-collega/ritorno`;
const EB = 'https://api.enablebanking.com';
const SU = 'https://api.sumup.com';
const db = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const vai = (url: string) => new Response(null, { status: 302, headers: { Location: url } });
const conParametro = (url: string, k: string, v: string) => `${url}${url.includes('?') ? '&' : '?'}${k}=${encodeURIComponent(v)}`;
// deno-lint-ignore no-explicit-any
const ok = (r: { data: any; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

const enableConfigurato = () => Boolean(Deno.env.get('ENABLE_BANKING_APP_ID') && Deno.env.get('ENABLE_BANKING_KEY'));
const sumupConfigurato = () => Boolean(Deno.env.get('SUMUP_API_KEY'));

// Chi è il proprietario lo decide il database (e_proprietario(), la stessa regola della RLS): qui nessun indirizzo.
async function eProprietario(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  const utente = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = await utente.rpc('e_proprietario');
  return !error && data === true;
}
async function eCron(req: Request) {
  const dato = req.headers.get('x-banche-cron') || '';
  if (dato.length < 32) return false;
  const { data } = await db.rpc('banche_token_cron');
  return typeof data === 'string' && data.length >= 32 && data === dato;
}

/* ---------- Enable Banking ---------- */
type Psu = { ip?: string; agente?: string } | null;
let jwt: { valore: string; scade: number } | null = null;
async function eb(percorso: string, { metodo = 'GET', corpo, psu }: { metodo?: string; corpo?: unknown; psu?: Psu } = {}) {
  if (!enableConfigurato()) throw new Error('Enable Banking non configurato: mancano le chiavi nei segreti delle funzioni.');
  if (!jwt || jwt.scade < Date.now() + 60000) jwt = { valore: await L.jwtEnable(Deno.env.get('ENABLE_BANKING_APP_ID'), Deno.env.get('ENABLE_BANKING_KEY')), scade: Date.now() + 3600000 };
  const headers: Record<string, string> = { Authorization: `Bearer ${jwt.valore}`, 'Content-Type': 'application/json' };
  // Con il proprietario presente (app aperta) le banche non contano la lettura tra le poche permesse in automatico.
  if (psu?.ip) headers['psu-ip-address'] = psu.ip;
  if (psu?.agente) headers['psu-user-agent'] = psu.agente;
  const r = await fetch(`${EB}${percorso}`, { method: metodo, headers, body: corpo ? JSON.stringify(corpo) : undefined });
  const testo = await r.text();
  if (!r.ok) throw Object.assign(new Error(`Enable Banking ${r.status}: ${testo.slice(0, 300)}`), { stato: r.status });
  return testo ? JSON.parse(testo) : {};
}
const psuDa = (req: Request): Psu => ({ ip: (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || undefined, agente: req.headers.get('user-agent') || undefined });

type Collegamento = { id: string; fornitore: string; banca: string; paese: string | null; tipo_cliente: string; stato: string; valido_fino: string | null; ultimo_aggiornamento: string | null; sessione: string | null };
const COLONNE_APP = 'id, fornitore, banca, paese, tipo_cliente, stato, valido_fino, ultimo_aggiornamento, ultimo_errore, creato_il';

// I conti della sessione → righe di `banche` (stesso IBAN = stesso conto già scritto a mano; se no conto nuovo).
async function collegaConti(c: Collegamento, conti: Record<string, unknown>[]) {
  for (const a of conti) {
    const k = L.contoDaEnable(a, c.banca);
    if (!k.esterno_uid) continue;
    const gia = ok(await db.from('banche').select('id').eq('esterno_uid', k.esterno_uid).maybeSingle());
    const stesso = gia || (k.iban ? ok(await db.from('banche').select('id').eq('iban', k.iban).eq('tipo', 'conto').is('archiviato_il', null).limit(1).maybeSingle()) : null);
    if (stesso) ok(await db.from('banche').update({ collegamento_id: c.id, esterno_uid: k.esterno_uid }).eq('id', stesso.id));
    else ok(await db.from('banche').insert({ tipo: 'conto', banca: k.banca, nome: k.nome, iban: k.iban, intestatario: k.intestatario, societa: c.tipo_cliente === 'business', collegamento_id: c.id, esterno_uid: k.esterno_uid }));
  }
}

async function aggiornaEnable(c: Collegamento, psu: Psu) {
  if (c.valido_fino && Date.parse(c.valido_fino) < Date.now()) {
    ok(await db.from('banche_collegamenti').update({ stato: 'scaduto', ultimo_errore: 'Consenso scaduto: ricollega la banca.' }).eq('id', c.id));
    return { banca: c.banca, stato: 'scaduto' };
  }
  const conti = ok(await db.from('banche').select('id, esterno_uid').eq('collegamento_id', c.id).not('esterno_uid', 'is', null)) as { id: string; esterno_uid: string }[];
  let movimenti = 0;
  for (const k of conti) {
    const saldi = await eb(`/accounts/${encodeURIComponent(k.esterno_uid)}/balances`, { psu });
    const s = L.saldoDaEnable(saldi.balances);
    if (s) ok(await db.from('banche').update({ ...s, saldo_al: new Date().toISOString() }).eq('id', k.id));
    let chiave: string | null = null, pagine = 0;
    const da = L.daQuando(c.ultimo_aggiornamento);
    do {
      const q = new URLSearchParams({ date_from: da, ...(chiave ? { continuation_key: chiave } : {}) });
      const r = await eb(`/accounts/${encodeURIComponent(k.esterno_uid)}/transactions?${q}`, { psu });
      const righe = (await Promise.all((r.transactions || []).map((t: unknown) => L.movimentoDaEnable(t, k.id)))).filter(Boolean);
      if (righe.length) { ok(await db.from('banche_movimenti').upsert(righe, { onConflict: 'voce_id,id_esterno', ignoreDuplicates: true })); movimenti += righe.length; }
      chiave = r.continuation_key || null;
    } while (chiave && ++pagine < 30);
  }
  ok(await db.from('banche_collegamenti').update({ ultimo_aggiornamento: new Date().toISOString(), ultimo_errore: null, stato: 'attivo' }).eq('id', c.id));
  await promemoriaConsenso(c);
  return { banca: c.banca, conti: conti.length, movimenti };
}

// 14 giorni prima della fine del consenso: un promemoria in «Da fare» (uno per scadenza, mai doppioni).
async function promemoriaConsenso(c: Collegamento) {
  if (!c.valido_fino) return;
  const giorni = Math.floor((Date.parse(c.valido_fino) - Date.now()) / 86400000);
  if (giorni > 14) return;
  const data = c.valido_fino.slice(0, 10);
  await db.from('promemoria_azioni').upsert([{
    origine: `banche-consenso:${c.id}:${data}`, titolo: `Rinnova il collegamento con ${c.banca}`, ente: c.banca, categoria: 'soldi', stato: 'aperto', priorita: giorni <= 3 ? 'alta' : 'media', scadenza: data,
    spiegazione: `Il consenso dato a ${c.banca} per leggere saldo e movimenti finisce il ${data}. Dopo, Banche non si aggiorna più.`,
    cosa_fare: 'Apri Banche › Collegamenti e tocca «Rinnova»: entri nella banca e confermi per altri 180 giorni.',
  }], { onConflict: 'origine', ignoreDuplicates: true });
}

/* ---------- SumUp ---------- */
async function su(percorso: string) {
  const chiave = Deno.env.get('SUMUP_API_KEY');
  if (!chiave) throw new Error('SumUp non configurato: manca la chiave nei segreti delle funzioni.');
  const r = await fetch(`${SU}${percorso}`, { headers: { Authorization: `Bearer ${chiave}`, Accept: 'application/json' } });
  const testo = await r.text();
  if (!r.ok) throw Object.assign(new Error(`SumUp ${r.status}: ${testo.slice(0, 300)}`), { stato: r.status });
  return testo ? JSON.parse(testo) : {};
}
async function codiceSumup() {
  return Deno.env.get('SUMUP_MERCHANT_CODE') || L.codiceEsercente(await su('/v0.1/memberships?kind=merchant&limit=50'));
}
async function collegaSumup() {
  const codice = await codiceSumup();
  if (!codice) throw new Error('SumUp: non trovo il codice esercente. Aggiungi SUMUP_MERCHANT_CODE nei segreti.');
  let c = ok(await db.from('banche_collegamenti').select('*').eq('fornitore', 'sumup').neq('stato', 'revocato').limit(1).maybeSingle()) as Collegamento | null;
  if (!c) c = ok(await db.from('banche_collegamenti').insert({ fornitore: 'sumup', banca: 'SumUp', tipo_cliente: 'business', stato: 'attivo' }).select('*').single()) as Collegamento;
  const uid = `sumup:${codice}`;
  const gia = ok(await db.from('banche').select('id').eq('esterno_uid', uid).maybeSingle());
  if (gia) ok(await db.from('banche').update({ collegamento_id: c.id }).eq('id', gia.id));
  else ok(await db.from('banche').insert({ tipo: 'conto', banca: 'SumUp', nome: 'Incassi POS', societa: true, collegamento_id: c.id, esterno_uid: uid, note: `Codice esercente ${codice}` }));
  return c;
}
async function aggiornaSumup(c: Collegamento) {
  const codice = await codiceSumup();
  const voce = ok(await db.from('banche').select('id').eq('esterno_uid', `sumup:${codice}`).single()) as { id: string };
  const dal = L.daQuando(c.ultimo_aggiornamento);
  const oggi = new Date().toISOString().slice(0, 10);
  const pagamenti = await su(`/v1.0/merchants/${encodeURIComponent(codice)}/payouts?start_date=${dal}&end_date=${oggi}&format=json&limit=9999`).catch(() => []);
  const commissioni = L.commissioniPerTransazione(Array.isArray(pagamenti) ? pagamenti : []);
  let q: string | null = new URLSearchParams({ limit: '100', order: 'ascending', oldest_time: `${dal}T00:00:00Z` }).toString();
  let pagine = 0, movimenti = 0;
  while (q && pagine++ < 50) {
    const r = await su(`/v2.1/merchants/${encodeURIComponent(codice)}/transactions/history?${q}`);
    const righe = (r.items || []).map((t: unknown) => L.movimentoDaSumup(t, voce.id, commissioni)).filter(Boolean);
    // Qui si aggiorna anche una riga già scritta: la commissione e la data di accredito arrivano dopo l'incasso.
    if (righe.length) { ok(await db.from('banche_movimenti').upsert(righe, { onConflict: 'voce_id,id_esterno' })); movimenti += righe.length; }
    q = (r.items || []).length ? L.prossimaPagina(r.links) : null;
  }
  ok(await db.from('banche_collegamenti').update({ ultimo_aggiornamento: new Date().toISOString(), ultimo_errore: null, stato: 'attivo' }).eq('id', c.id));
  return { banca: 'SumUp', movimenti };
}

async function aggiornaTutto(psu: Psu) {
  const lista = ok(await db.from('banche_collegamenti').select('*').in('stato', ['attivo', 'errore']).not('fornitore', 'is', null)) as Collegamento[];
  const esiti = [];
  for (const c of lista) {
    if (c.fornitore === 'enable_banking' && !c.sessione) continue; // consenso mai completato
    try { esiti.push(c.fornitore === 'sumup' ? await aggiornaSumup(c) : await aggiornaEnable(c, psu)); }
    catch (e) {
      const msg = String((e as Error).message || e).slice(0, 1000);
      const scaduto = [401, 403].includes((e as { stato?: number }).stato || 0) && c.fornitore === 'enable_banking';
      await db.from('banche_collegamenti').update({ ultimo_errore: msg, stato: scaduto ? 'scaduto' : 'errore' }).eq('id', c.id);
      esiti.push({ banca: c.banca, errore: msg });
    }
  }
  return esiti;
}

/* ---------- richieste ---------- */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  try {
    if (req.method === 'GET' && url.pathname.endsWith('/ritorno')) {
      const stato = url.searchParams.get('state') || '';
      const c = stato.length >= 32 ? ok(await db.from('banche_collegamenti').select('*').eq('stato_ritorno', stato).eq('stato', 'in_attesa').maybeSingle()) : null;
      if (!c || Date.now() - Date.parse(c.creato_il) > 3600000) return new Response('Collegamento non valido o scaduto: riprova da Banche.', { status: 400 });
      const app = c.ritorno_app as string;
      const codice = url.searchParams.get('code');
      if (!codice) {
        const motivo = (url.searchParams.get('error_description') || url.searchParams.get('error') || 'annullato').slice(0, 300);
        ok(await db.from('banche_collegamenti').update({ stato: 'errore', stato_ritorno: null, ultimo_errore: `Consenso non dato: ${motivo}` }).eq('id', c.id));
        return vai(conParametro(app, 'banche', 'annullato'));
      }
      const psu = psuDa(req);
      const s = await eb('/sessions', { metodo: 'POST', corpo: { code: codice }, psu });
      const aggiornato = { ...c, sessione: s.session_id, stato: 'attivo', valido_fino: s.access?.valid_until || c.valido_fino } as Collegamento;
      ok(await db.from('banche_collegamenti').update({ sessione: s.session_id, stato: 'attivo', stato_ritorno: null, valido_fino: aggiornato.valido_fino, ultimo_errore: null }).eq('id', c.id));
      await collegaConti(aggiornato, s.accounts || []);
      try { await aggiornaEnable(aggiornato, psu); } catch (e) { await db.from('banche_collegamenti').update({ ultimo_errore: String((e as Error).message).slice(0, 1000) }).eq('id', c.id); }
      return vai(conParametro(app, 'banche', 'collegata'));
    }
    if (req.method !== 'POST') return json({ ok: false, errore: 'Metodo non permesso' }, 405);
    const corpo = await req.json().catch(() => ({}));
    if (corpo.azione === 'notturno') {
      if (!(await eCron(req))) return json({ ok: false, errore: 'Accesso non autorizzato' }, 401);
      return json({ ok: true, esiti: await aggiornaTutto(null) });
    }
    if (!(await eProprietario(req))) return json({ ok: false, errore: 'Accesso non autorizzato' }, 401);

    if (corpo.azione === 'stato') {
      const collegamenti = ok(await db.from('banche_collegamenti').select(COLONNE_APP).neq('stato', 'in_attesa').order('creato_il'));
      return json({ ok: true, enable: enableConfigurato(), sumup: sumupConfigurato(), collegamenti });
    }
    if (corpo.azione === 'banche') {
      const paese = /^[A-Z]{2}$/.test(corpo.paese || '') ? corpo.paese : 'IT';
      const tipo = corpo.tipo === 'business' ? 'business' : 'personal';
      const r = await eb(`/aspsps?country=${paese}&psu_type=${tipo}`);
      return json({ ok: true, banche: (r.aspsps || []).map((a: Record<string, unknown>) => ({ nome: a.name, paese: a.country, logo: a.logo, massimo: a.maximum_consent_validity })) });
    }
    if (corpo.azione === 'collega') {
      const ritorno = L.ritornoSicuro(corpo.ritorno || '');
      if (!ritorno) return json({ ok: false, errore: 'Indirizzo di ritorno non permesso' }, 400);
      const paese = /^[A-Z]{2}$/.test(corpo.paese || '') ? corpo.paese : 'IT';
      const tipo = corpo.tipo === 'business' ? 'business' : 'personal';
      const banca = String(corpo.banca || '').slice(0, 160);
      const elenco = await eb(`/aspsps?country=${paese}&psu_type=${tipo}`);
      const a = (elenco.aspsps || []).find((x: Record<string, unknown>) => x.name === banca);
      if (!a) return json({ ok: false, errore: `Banca non trovata: ${banca}` }, 400);
      const stato = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, '');
      const fino = L.validoFino(a.maximum_consent_validity);
      const r = await eb('/auth', { metodo: 'POST', psu: psuDa(req), corpo: { access: { valid_until: fino }, aspsp: { name: a.name, country: a.country }, state: stato, redirect_url: RITORNO, psu_type: tipo } });
      ok(await db.from('banche_collegamenti').insert({ fornitore: 'enable_banking', banca: a.name, paese: a.country, tipo_cliente: tipo, stato: 'in_attesa', valido_fino: fino, stato_ritorno: stato, ritorno_app: ritorno }));
      return json({ ok: true, url: r.url });
    }
    if (corpo.azione === 'aggiorna') return json({ ok: true, esiti: await aggiornaTutto(psuDa(req)) });
    if (corpo.azione === 'sumup') {
      const c = await collegaSumup();
      return json({ ok: true, esiti: [await aggiornaSumup(c)] });
    }
    if (corpo.azione === 'scollega') {
      const c = ok(await db.from('banche_collegamenti').select('*').eq('id', String(corpo.id || '')).maybeSingle()) as Collegamento | null;
      if (!c) return json({ ok: false, errore: 'Collegamento non trovato' }, 404);
      if (c.fornitore === 'enable_banking' && c.sessione) await eb(`/sessions/${encodeURIComponent(c.sessione)}`, { metodo: 'DELETE' }).catch(() => null);
      ok(await db.from('banche_collegamenti').update({ stato: 'revocato', sessione: null }).eq('id', c.id));
      return json({ ok: true });
    }
    return json({ ok: false, errore: 'Azione sconosciuta' }, 400);
  } catch (e) {
    return json({ ok: false, errore: String((e as Error).message || e).slice(0, 500) }, 500);
  }
});
