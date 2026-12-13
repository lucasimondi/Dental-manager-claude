// Accesso a Personal: email e password, recupero password via link, scelta della nuova password.
import { useEffect, useState } from 'react';
import { archivioDb } from './lib/supabasePersonal.js';
import { INDIRIZZO_APP } from './ui.jsx';
import IconaGiorno from '../../shared/altro/IconaGiorno.jsx';
import { chiSono, erroreRegistrazione } from './lib/famiglia.js';
import { appCosaDaIndirizzo } from './lib/appCose.js';

/* ---------- accesso ---------- */
export function Accesso() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [modo, setModo] = useState('entra');
  const [stato, setStato] = useState(null);
  const [invio, setInvio] = useState(false);

  const entra = async (e) => {
    e.preventDefault();
    setInvio(true); setStato(null);
    if (modo === 'entra') {
      const { error } = await archivioDb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setStato({ errore: true, testo: /confirm/i.test(error.message) ? 'Email non ancora confermata: apri il link che ti è arrivato.' : 'Email o password non corretti. Se non hai ancora una password, tocca "Imposta o recupera la password".' });
    } else if (modo === 'crea') {
      // BIMBE-FAMIGLIA: la mamma e le bimbe creano il loro accesso (solo le email che Luca ha aggiunto).
      const { data, error } = await archivioDb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: INDIRIZZO_APP() } });
      if (error) setStato({ errore: true, testo: erroreRegistrazione(error.message) });
      else if (data?.user && !data.user.identities?.length) setStato({ errore: true, testo: erroreRegistrazione('already registered') });
      else if (!data?.session) setStato({ testo: 'Ti ho mandato un\'email: aprila e tocca il link per confermare. Poi torna qui ed entra con email e password.' });
    } else {
      const { error } = await archivioDb.auth.resetPasswordForEmail(email.trim(), { redirectTo: INDIRIZZO_APP() });
      setStato(error ? { errore: true, testo: `Invio non riuscito: ${error.message}` } : { testo: 'Ti ho mandato un\'email. Aprila, tocca il link e scegli la password nella pagina che si apre. Poi torna qui ed entra con email e password.' });
    }
    setInvio(false);
  };

  const bimbe = appCosaDaIndirizzo() === 'bimbe';
  return (
    <main className="pp-accesso">
      <div className="pp-accesso-marchio">{bimbe ? <img src="/bimbe-192.png" alt="" width="56" height="56" /> : <IconaGiorno size={56} className="pp-icona-giorno" />}</div>
      <p className="pp-accesso-eyebrow">{bimbe ? 'LE COSE DELLE BIMBE' : 'IL TUO SPAZIO PERSONALE'}</p>
      <h1>{bimbe ? 'Bimbe' : 'Poliedron'}</h1>
      <p className="pp-accesso-sotto">{bimbe ? 'Scuola, salute, taglie e attività: tutto in un posto, per tutta la famiglia.' : 'Documenti, impegni e pensieri. Tutto, in un unico posto.'}</p>
      <form onSubmit={entra} className="pp-modulo">
        <label className="pp-campo"><span>Email</span>
          <input type="email" required autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@esempio.it" />
        </label>
        {modo !== 'recupera' && (
          <label className="pp-campo"><span>{modo === 'crea' ? 'Scegli una password (almeno 8 caratteri)' : 'Password'}</span>
            <input type="password" required minLength={modo === 'crea' ? 8 : undefined} autoComplete={modo === 'crea' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        <button type="submit" className="pp-bottone pp-bottone-largo" disabled={invio}>{invio ? 'Attendi…' : modo === 'entra' ? 'Entra' : modo === 'crea' ? 'Crea l\'accesso' : 'Mandami il link'}</button>
      </form>
      <button className="pp-testo-link" onClick={() => { setModo(modo === 'entra' ? 'recupera' : 'entra'); setStato(null); }}>
        {modo === 'entra' ? 'Imposta o recupera la password' : 'Ho già la password, entra'}
      </button>
      {bimbe && modo === 'entra' && <button className="pp-testo-link" onClick={() => { setModo('crea'); setStato(null); }}>Prima volta? Crea il tuo accesso</button>}
      {stato && <p className={stato.errore ? 'pp-messaggio pp-messaggio-errore' : 'pp-messaggio'}>{stato.testo}</p>}
    </main>
  );
}

// BIMBE-FAMIGLIA: chi è l'account collegato ('proprietario', 'famiglia', 'nessuno', 'errore'; null = verifico).
export function useRuolo(utente) {
  const [ruolo, setRuolo] = useState(null);
  const [giro, setGiro] = useState(0);
  useEffect(() => {
    setRuolo(null);
    if (!utente) return undefined;
    let vivo = true;
    // Senza rete vale l'ultimo ruolo verificato su questo telefono (i dati li protegge comunque la RLS).
    const chiave = `personal:ruolo:${utente}`;
    chiSono(archivioDb).then((r) => {
      try { if (r === 'errore') r = localStorage.getItem(chiave) || r; else localStorage.setItem(chiave, r); } catch { /* facoltativo */ }
      if (vivo) setRuolo(r);
    });
    return () => { vivo = false; };
  }, [utente, giro]);
  return [ruolo, () => setGiro((n) => n + 1)];
}

// BIMBE-FAMIGLIA: account entrato ma senza accesso (non in lista o tolto), o verifica non riuscita.
export function SenzaAccesso({ errore, email, onRiprova }) {
  return (
    <main className="pp-accesso">
      <h1>{errore ? 'Non riesco a verificare l\'accesso' : 'Accesso non abilitato'}</h1>
      <p className="pp-accesso-sotto">{errore ? 'Controlla la connessione e riprova.' : `L'account ${email || ''} non è abilitato. Chiedi di essere aggiunto all'accesso famiglia di Bimbe.`}</p>
      {errore && <button className="pp-bottone pp-bottone-largo" onClick={onRiprova}>Riprova</button>}
      <button className="pp-testo-link" onClick={() => archivioDb.auth.signOut({ scope: 'local' })}>Esci</button>
    </main>
  );
}

export function NuovaPassword({ onFatto }) {
  const [password, setPassword] = useState('');
  const [stato, setStato] = useState(null);
  const salva = async (e) => {
    e.preventDefault();
    const { error } = await archivioDb.auth.updateUser({ password });
    if (error) setStato(`Errore: ${error.message}`);
    else onFatto();
  };
  return (
    <main className="pp-accesso">
      <div className="pp-accesso-marchio"><IconaGiorno size={56} className="pp-icona-giorno" /></div>
      <h1>Scegli la password</h1>
      <p className="pp-accesso-sotto">La userai per entrare nell'app dalla schermata Home. L'iPhone può ricordarla con Face ID.</p>
      <form onSubmit={salva} className="pp-modulo">
        <label className="pp-campo"><span>Nuova password (almeno 8 caratteri)</span>
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button type="submit" className="pp-bottone pp-bottone-largo">Salva password</button>
      </form>
      {stato && <p className="pp-messaggio pp-messaggio-errore">{stato}</p>}
    </main>
  );
}
