// BANCHE (PO 2026-11-28): la Cassaforte delle Banche. I codici (numero intero, CVV, PIN, accessi all'home banking)
// si cifrano qui nel browser con AES-GCM 256 e una chiave casuale della Cassaforte («chiave dei dati»).
// La chiave dei dati si salva solo chiusa:
//  * con la password della Cassaforte (PBKDF2-SHA-256, 600.000 giri, come i PIN/PUK dei documenti);
//  * con l'impronta di ogni telefono attivato (WebAuthn, estensione PRF: il telefono dà un segreto solo dopo
//    impronta, volto o PIN del telefono; da lì HKDF → chiave che chiude la chiave dei dati).
// Cambiare la password richiude solo la chiave dei dati: i codici già cifrati restano come sono (un solo salvataggio).
// Nel database: per voce { v, iv, cipher }; in impostazioni_app sale, chiave chiusa e impronte.
// Password, segreti dell'impronta e codici in chiaro non si salvano, non si registrano, non vanno a nessun modello.
export const CHIAVE_CASSAFORTE = 'personal:banche-cassaforte';
export const MINIMO = 12;
const testo = new TextEncoder();
const codifica = (a) => btoa(String.fromCharCode(...new Uint8Array(a)));
const decodifica = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (a) => codifica(a).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const daB64url = (s) => decodifica(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
const casuali = (n) => crypto.getRandomValues(new Uint8Array(n));
const AES = { name: 'AES-GCM', length: 256 };

function controllaPassword(password) {
  if (typeof password !== 'string' || password.length < MINIMO) throw new Error(`La password della Cassaforte ha almeno ${MINIMO} caratteri.`);
}
// Chiave che chiude la chiave dei dati, dalla password.
async function chiaveDaPassword(password, sale, giri = 600000) {
  controllaPassword(password);
  const seme = await crypto.subtle.importKey('raw', testo.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sale, iterations: giri, hash: 'SHA-256' }, seme, AES, false, ['encrypt', 'decrypt']);
}
// Chiave che chiude la chiave dei dati, dal segreto PRF dell'impronta.
async function chiaveDaImpronta(segreto) {
  const seme = await crypto.subtle.importKey('raw', segreto, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: testo.encode('poliedron cassaforte banche') }, seme, AES, false, ['encrypt', 'decrypt']);
}
async function chiudi(chiave, grezza, uso) {
  const iv = casuali(12);
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: testo.encode(uso) }, chiave, grezza);
  return { iv: codifica(iv), cipher: codifica(c) };
}
async function apri(chiave, blocco, uso) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodifica(blocco.iv), additionalData: testo.encode(uso) }, chiave, decodifica(blocco.cipher)));
}
// La chiave dei dati in uso: non esportabile. `grezza` resta in memoria solo a Cassaforte aperta (serve per
// cambiare password o attivare l'impronta) e si azzera alla chiusura.
async function aperta(grezza) {
  return { chiave: await crypto.subtle.importKey('raw', grezza, 'AES-GCM', false, ['encrypt', 'decrypt']), grezza };
}
export function dimentica(aperta) { aperta?.grezza?.fill(0); }

// Ogni voce ha il suo iv e il suo id come dato aggiuntivo: un blocco cifrato non si può spostare su un'altra voce.
// `ambito` separa le app che usano la stessa Cassaforte (Banche, Password): un blocco non passa dall'una all'altra.
export async function cifra(chiave, id, valore, ambito = 'banche') {
  const iv = casuali(12);
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: testo.encode(`${ambito}:${id}`) }, chiave, testo.encode(JSON.stringify(valore)));
  return { v: 1, iv: codifica(iv), cipher: codifica(c) };
}
export async function decifra(chiave, id, blocco, ambito = 'banche') {
  if (blocco?.v !== 1) throw new Error('Formato della Cassaforte non riconosciuto.');
  try {
    const chiaro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodifica(blocco.iv), additionalData: testo.encode(`${ambito}:${id}`) }, chiave, decodifica(blocco.cipher));
    return JSON.parse(new TextDecoder().decode(chiaro));
  } catch { throw new Error('Codici non leggibili con questa chiave.'); }
}

/* ---------- password ---------- */
// Valore v2: { v: 2, sale, giri?, chiave: {iv, cipher}, impronte: [{ id, nome, sale, iv, cipher, creata_il }] }
async function conPassword(valore, grezza, password, giri) {
  const sale = casuali(16);
  const chiusa = await chiudi(await chiaveDaPassword(password, sale, giri), grezza, 'cassaforte:password');
  const { giri: _vecchi, ...resto } = valore || {};
  return { ...resto, v: 2, sale: codifica(sale), ...(giri ? { giri } : {}), chiave: chiusa, impronte: valore?.impronte || [] };
}
export async function preparaCassaforte(password, giri) {
  controllaPassword(password);
  const grezza = casuali(32);
  return { ...(await aperta(grezza)), valore: await conPassword(null, grezza, password, giri) };
}
export async function apriCassaforte(valore, password) {
  if (valore?.v !== 2) throw new Error('Cassaforte non riconosciuta.');
  const k = await chiaveDaPassword(password, decodifica(valore.sale), valore.giri);
  let grezza;
  try { grezza = await apri(k, valore.chiave, 'cassaforte:password'); } catch { throw new Error('Password della Cassaforte non corretta.'); }
  return aperta(grezza);
}
// Nuova password: richiude la stessa chiave dei dati (i codici non cambiano). Serve la Cassaforte aperta.
export async function cambiaPassword(valore, grezza, nuova, giri) {
  if (!grezza) throw new Error('Apri prima la Cassaforte.');
  return conPassword(valore, grezza, nuova, giri);
}

/* ---------- impronta (WebAuthn PRF) ---------- */
export const improntaDisponibile = () => typeof window !== 'undefined' && Boolean(window.PublicKeyCredential && navigator.credentials?.create && window.isSecureContext);
const sfida = () => casuali(32);
// Il telefono crea una passkey solo per la Cassaforte (resta sul telefono o nel suo gestore di password).
export async function attivaImpronta(valore, grezza, nome = 'Questo telefono', cred = navigator.credentials) {
  if (!grezza) throw new Error('Apri prima la Cassaforte.');
  const sale = casuali(32);
  const nuova = await cred.create({ publicKey: {
    rp: { name: 'Poliedron Personal' }, user: { id: casuali(16), name: 'cassaforte-banche', displayName: 'Cassaforte Banche' }, challenge: sfida(),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' }, timeout: 120000,
    extensions: { prf: { eval: { first: sale } } },
  } });
  if (!nuova) throw new Error('Impronta non attivata.');
  const id = b64url(nuova.rawId);
  const prf = nuova.getClientExtensionResults?.()?.prf;
  if (prf && prf.enabled === false) throw new Error('Questo telefono non permette di aprire la Cassaforte con l\'impronta. Resta la password.');
  // Alcuni telefoni danno il segreto solo alla prima apertura: lo si chiede subito (seconda impronta).
  let segreto = prf?.results?.first;
  if (!segreto) segreto = (await segretoImpronta([{ id, sale: codifica(sale) }], cred)).segreto;
  const chiusa = await chiudi(await chiaveDaImpronta(segreto), grezza, `cassaforte:impronta:${id}`);
  const impronte = (valore.impronte || []).filter((x) => x.id !== id);
  return { ...valore, impronte: [...impronte, { id, nome: String(nome).slice(0, 60), sale: codifica(sale), ...chiusa, creata_il: new Date().toISOString() }] };
}
async function segretoImpronta(impronte, cred = navigator.credentials) {
  const r = await cred.get({ publicKey: {
    challenge: sfida(), userVerification: 'required', timeout: 120000,
    allowCredentials: impronte.map((x) => ({ type: 'public-key', id: daB64url(x.id) })),
    extensions: { prf: { evalByCredential: Object.fromEntries(impronte.map((x) => [x.id, { first: decodifica(x.sale) }])) } },
  } });
  const segreto = r?.getClientExtensionResults?.()?.prf?.results?.first;
  if (!segreto) throw new Error('Questo telefono non ha dato il segreto dell\'impronta. Usa la password.');
  return { id: b64url(r.rawId), segreto };
}
export async function apriConImpronta(valore, cred = navigator.credentials) {
  if (!valore?.impronte?.length) throw new Error('Nessuna impronta attivata.');
  const { id, segreto } = await segretoImpronta(valore.impronte, cred);
  const imp = valore.impronte.find((x) => x.id === id);
  if (!imp) throw new Error('Impronta non riconosciuta.');
  try { return await aperta(await apri(await chiaveDaImpronta(segreto), imp, `cassaforte:impronta:${id}`)); }
  catch { throw new Error('Impronta non valida per questa Cassaforte. Usa la password.'); }
}
export const togliImpronta = (valore, id) => ({ ...valore, impronte: (valore.impronte || []).filter((x) => x.id !== id) });

/* ---------- database ---------- */
export async function leggiCassaforte(db) {
  const { data, error } = await db.from('impostazioni_app').select('valore, aggiornato_il').eq('chiave', CHIAVE_CASSAFORTE).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.valore ? { ...data.valore, aggiornato_il: data.aggiornato_il } : null;
}
const senzaData = ({ aggiornato_il: _d, ...v }) => v;
export async function creaCassaforte(db, password) {
  const r = await preparaCassaforte(password);
  const aggiornato_il = new Date().toISOString();
  const { error } = await db.from('impostazioni_app').insert({ chiave: CHIAVE_CASSAFORTE, valore: r.valore, aggiornato_il });
  if (error) throw new Error(error.code === '23505' ? 'La Cassaforte esiste già: ricarica e usa la sua password.' : error.message);
  return { ...r, valore: { ...r.valore, aggiornato_il } };
}
// Salva password o impronte nuove; se un altro dispositivo l'ha cambiata nel frattempo, si ferma.
export async function salvaCassaforte(db, valore) {
  const aggiornato_il = new Date().toISOString();
  let q = db.from('impostazioni_app').update({ valore: senzaData(valore), aggiornato_il }).eq('chiave', CHIAVE_CASSAFORTE);
  if (valore.aggiornato_il) q = q.eq('aggiornato_il', valore.aggiornato_il);
  const { data, error } = await q.select('aggiornato_il').maybeSingle();
  if (error || !data) throw new Error('Cassaforte non salvata: è stata cambiata su un altro dispositivo. Ricarica e riprova.');
  return { ...senzaData(valore), aggiornato_il: data.aggiornato_il };
}
