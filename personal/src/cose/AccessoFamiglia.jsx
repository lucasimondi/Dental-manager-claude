// BIMBE-FAMIGLIA (PO 2026-12-06): Luca sceglie chi della famiglia entra in «Bimbe» con un account proprio
// (la mamma, le bimbe). Quegli account leggono e modificano solo le schede delle bimbe; «Togli» chiude subito
// l'accesso (non si cancella nulla).
import { useEffect, useState } from 'react';
import { archivioDb } from '../lib/supabasePersonal.js';
import { accessiFamiglia, aggiungiAccesso, emailValida, RUOLI_FAMIGLIA, togliAccesso } from '../lib/famiglia.js';
import { indirizzoAppCosa } from '../lib/appCose.js';

export function AccessoFamiglia({ ctx }) {
  const [righe, setRighe] = useState(null), [aperto, setAperto] = useState(false), [giro, setGiro] = useState(0);
  const [email, setEmail] = useState(''), [nome, setNome] = useState(''), [ruolo, setRuolo] = useState('adulto');

  useEffect(() => {
    if (!aperto) return undefined;
    let vivo = true;
    accessiFamiglia(archivioDb).then((r) => { if (vivo) setRighe(r); }).catch((e) => { if (vivo) { setRighe([]); ctx.mostra?.(e.message); } });
    return () => { vivo = false; };
  }, [aperto, giro]); // eslint-disable-line react-hooks/exhaustive-deps

  const aggiungi = (e) => {
    e.preventDefault();
    ctx.esegui(async () => {
      await aggiungiAccesso(archivioDb, { email, nome, ruolo });
      setEmail(''); setNome(''); setGiro((n) => n + 1);
      ctx.mostra?.('Aggiunta: ora può creare il suo accesso da Bimbe');
    });
  };
  const togli = (r) => ctx.esegui(async () => {
    await togliAccesso(archivioDb, r.email); setGiro((n) => n + 1);
    ctx.mostra?.(`${r.nome || r.email} non entra più in Bimbe`);
  });
  const indirizzo = `${globalThis.location?.origin || ''}${indirizzoAppCosa('bimbe')}`;

  return <section className="pp-md-gruppo pp-ac-famiglia" aria-label="Accesso famiglia">
    <button type="button" className="pp-bottone pp-bottone-chiaro" aria-expanded={aperto} onClick={() => setAperto((x) => !x)}>
      {aperto ? 'Chiudi accesso famiglia' : 'Accesso famiglia'}
    </button>
    {aperto && <>
      <p className="pp-md-mancano">Chi aggiungi qui entra in Bimbe con la sua email e una password sua: vede e modifica solo le schede delle bimbe, non i documenti né il resto di Personal. Indirizzo da aprire sul suo telefono: <strong>{indirizzo}</strong>, poi «Prima volta? Crea il tuo accesso».</p>
      {righe === null ? <p className="pp-md-mancano">Carico…</p> : righe.map((r) => <div key={r.email} className="pp-ac-doc">
        <span className="pp-ac-doc-testo"><strong>{r.nome || r.email}</strong><span>{[r.nome ? r.email : null, RUOLI_FAMIGLIA.find(([id]) => id === r.ruolo)?.[1]].filter(Boolean).join(' · ')}</span></span>
        <button type="button" className="pp-md-x" aria-label={`Togli l'accesso a ${r.nome || r.email}`} onClick={() => togli(r)}>Togli</button>
      </div>)}
      {righe?.length === 0 && <p className="pp-md-mancano">Nessuno, per ora.</p>}
      <form className="pp-modulo" onSubmit={aggiungi}>
        <label className="pp-campo"><span>Email</span>
          <input type="email" required inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@esempio.it" />
        </label>
        <label className="pp-campo"><span>Nome (facoltativo)</span>
          <input type="text" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <div className="pp-ac-tipi" role="radiogroup" aria-label="Chi è">
          {RUOLI_FAMIGLIA.map(([id, n]) => <button key={id} type="button" role="radio" aria-checked={id === ruolo} className={id === ruolo ? 'scelto' : ''} onClick={() => setRuolo(id)}>{n}</button>)}
        </div>
        <button type="submit" className="pp-bottone" disabled={!emailValida(email)}>Aggiungi</button>
      </form>
    </>}
  </section>;
}
