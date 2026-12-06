// BIMBE-FAMIGLIA (PO 2026-12-06): la mamma e le bimbe entrano con un account proprio e vedono solo l'app «Bimbe».
// Luca sceglie le email (tabella famiglia_accessi); la RLS dà a quegli account solo le schede 'bimbe' di mie_cose.
export const RUOLI_FAMIGLIA = [['adulto', 'Adulto'], ['bimba', 'Bimba']];

export const emailPulita = (e) => String(e || '').trim().toLowerCase();
export const emailValida = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailPulita(e));

const esito = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// 'proprietario', 'famiglia', 'nessuno' (account senza accesso) o 'errore' (verifica non riuscita: si riprova).
// Se la funzione non c'è ancora (migration non applicata) l'app si comporta come prima: i dati restano comunque
// protetti dalla RLS.
export async function chiSono(db) {
  try {
    const { data, error } = await db.rpc('chi_sono');
    if (error) return error.code === 'PGRST202' || /could not find the function/i.test(error.message || '') ? 'proprietario' : 'errore';
    return data === 'proprietario' || data === 'famiglia' ? data : 'nessuno';
  } catch { return 'errore'; }
}

export async function accessiFamiglia(db) {
  return esito(await db.from('famiglia_accessi').select('email, nome, ruolo, aggiunto_il, tolto_il').is('tolto_il', null).order('aggiunto_il'));
}

export function rigaAccesso({ email, nome, ruolo }) {
  const e = emailPulita(email);
  if (!emailValida(e)) throw new Error('Email non valida');
  const r = RUOLI_FAMIGLIA.some(([id]) => id === ruolo) ? ruolo : 'adulto';
  const n = String(nome || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  return { email: e, nome: n || null, ruolo: r, tolto_il: null };
}

// Aggiungere di nuovo un'email tolta la riattiva.
export async function aggiungiAccesso(db, dati) {
  return esito(await db.from('famiglia_accessi').upsert(rigaAccesso(dati), { onConflict: 'email' }).select('email, nome, ruolo').single());
}

export async function togliAccesso(db, email) {
  return esito(await db.from('famiglia_accessi').update({ tolto_il: new Date().toISOString() }).eq('email', emailPulita(email)).select('email').single());
}

// Messaggio chiaro per la creazione dell'accesso dalla schermata di ingresso.
export function erroreRegistrazione(messaggio = '') {
  if (/signups? not allowed|signup.*disabled/i.test(messaggio)) return 'Le nuove registrazioni sono chiuse: chi gestisce l\'archivio deve riaprirle (Supabase > Authentication).';
  if (/database error|registrazioni chiuse|saving new user/i.test(messaggio)) return 'Questa email non è abilitata: chiedi di essere aggiunta all\'accesso famiglia di Bimbe.';
  if (/already registered|already been registered/i.test(messaggio)) return 'Questa email ha già un accesso: entra con la password o tocca "Imposta o recupera la password".';
  if (/password/i.test(messaggio)) return 'Password troppo corta: almeno 8 caratteri.';
  return `Registrazione non riuscita: ${messaggio}`;
}
