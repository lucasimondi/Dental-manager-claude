// BANCHE (PO 2026-11-28): la Cassaforte delle Banche. I codici (numero intero, CVV, PIN, accessi all'home banking)
// si cifrano qui nel browser con AES-GCM 256; la chiave nasce dalla password della Cassaforte (PBKDF2-SHA-256,
// 600.000 giri, come i PIN/PUK dei documenti) e non lascia mai la memoria della pagina (non esportabile).
// Nel database vanno solo { v, iv, cipher } per voce, più sale e verifica in impostazioni_app.
// Password e codici in chiaro non si salvano, non si registrano, non si mandano a nessun modello.
export const CHIAVE_CASSAFORTE = 'personal:banche-cassaforte';
export const MINIMO = 12;
const VERIFICA = 'poliedron-cassaforte-banche';
const testo = new TextEncoder();
const codifica = (a) => btoa(String.fromCharCode(...a));
const decodifica = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function derivaChiave(password, sale, giri = 600000) {
  if (typeof password !== 'string' || password.length < MINIMO) throw new Error(`La password della Cassaforte ha almeno ${MINIMO} caratteri.`);
  const seme = await crypto.subtle.importKey('raw', testo.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sale, iterations: giri, hash: 'SHA-256' }, seme, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// Ogni voce ha il suo iv e il suo id come dato aggiuntivo: un blocco cifrato non si può spostare su un'altra voce.
export async function cifra(chiave, id, valore) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: testo.encode(`banche:${id}`) }, chiave, testo.encode(JSON.stringify(valore)));
  return { v: 1, iv: codifica(iv), cipher: codifica(new Uint8Array(c)) };
}
export async function decifra(chiave, id, blocco) {
  if (blocco?.v !== 1) throw new Error('Formato della Cassaforte non riconosciuto.');
  try {
    const chiaro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decodifica(blocco.iv), additionalData: testo.encode(`banche:${id}`) }, chiave, decodifica(blocco.cipher));
    return JSON.parse(new TextDecoder().decode(chiaro));
  } catch { throw new Error('Codici non leggibili con questa password.'); }
}

// La riga di impostazioni_app con sale e verifica (null = Cassaforte non ancora creata).
export async function leggiCassaforte(db) {
  const { data, error } = await db.from('impostazioni_app').select('valore').eq('chiave', CHIAVE_CASSAFORTE).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.valore || null;
}
export async function preparaCassaforte(password, giri) {
  const sale = crypto.getRandomValues(new Uint8Array(16));
  const chiave = await derivaChiave(password, sale, giri);
  return { chiave, valore: { v: 1, sale: codifica(sale), ...(giri ? { giri } : {}), verifica: await cifra(chiave, 'verifica', { t: VERIFICA }) } };
}
export async function creaCassaforte(db, password) {
  const { chiave, valore } = await preparaCassaforte(password);
  const { error } = await db.from('impostazioni_app').insert({ chiave: CHIAVE_CASSAFORTE, valore, aggiornato_il: new Date().toISOString() });
  if (error) throw new Error(error.code === '23505' ? 'La Cassaforte esiste già: ricarica e usa la sua password.' : error.message);
  return { chiave, valore };
}
export async function apriCassaforte(valore, password) {
  if (valore?.v !== 1) throw new Error('Cassaforte non riconosciuta.');
  const chiave = await derivaChiave(password, decodifica(valore.sale), valore.giri);
  let ok = false;
  try { ok = (await decifra(chiave, 'verifica', valore.verifica))?.t === VERIFICA; } catch { ok = false; }
  if (!ok) throw new Error('Password della Cassaforte non corretta.');
  return chiave;
}
