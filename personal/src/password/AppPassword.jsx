// PASSWORD-MIE (PO 2026-12-14, mockup «Password Personal» approvato: "Costruisci"). Le password di Luca, importate
// da Google Password Manager (CSV letto solo nel telefono) o scritte a mano, cifrate con la Cassaforte di Banche:
// una sola password o impronta per tutte e due. Password e note in chiaro restano solo in memoria; la Cassaforte si
// richiude da sola dopo 4 minuti senza toccarla o quando si esce dall'app. Mai cancellazioni: Archivia.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { archivioDb } from '../lib/supabasePersonal.js';
import { improntaDisponibile, MINIMO } from '../lib/cassaforte.js';
import { useCassaforte } from '../lib/useCassaforte.js';
import {
  apriStorico, apriTutte, archiviaPassword, caricaPassword, cerca, chiaveVoce, confronta, doppie, dominio, forza, genera, iniziale,
  linkSito, modificaPassword, nuovaPassword, ordinate, vociDaCsv,
} from '../lib/passwordMie.js';
import { IconaColore } from '../IconeColore.jsx';
import { Conferma, Vuoto } from '../ui.jsx';
import './password.css';

const DURATA = 240; // secondi di Cassaforte aperta senza toccarla
const PULISCI_APPUNTI = 30; // secondi, poi gli appunti si svuotano

const data = (t) => (t ? new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export function AppPassword({ ctx, cercaIniziale = '', nuovaSubito = false }) {
  const [righe, setRighe] = useState(null), [chiari, setChiari] = useState(null);
  const [vista, setVista] = useState(nuovaSubito ? { modifica: 'nuova' } : {});
  const cassa = useCassaforte(ctx.mostra, DURATA);
  const timer = useRef(null);
  useEffect(() => { let vivo = true; ctx.esegui(async () => { const d = await caricaPassword(archivioDb); if (vivo) setRighe(d); }); return () => { vivo = false; }; }, [ctx.esegui, ctx.versione]); // eslint-disable-line react-hooks/exhaustive-deps
  // Aperta la Cassaforte, si decifra tutto in memoria; chiusa, si dimentica.
  useEffect(() => {
    let vivo = true;
    if (!cassa.chiave || !righe) { setChiari(null); return undefined; }
    apriTutte(cassa.chiave, righe).then((l) => { if (vivo) setChiari(new Map(l.map((v) => [v.id, v]))); });
    return () => { vivo = false; };
  }, [cassa.chiave, righe]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copia = useCallback(async (testo, cosa, segreto = false) => {
    try {
      await navigator.clipboard.writeText(testo);
      ctx.mostra?.(segreto ? `${cosa} copiata: tra ${PULISCI_APPUNTI} secondi la tolgo dagli appunti` : `${cosa} copiato`);
      if (segreto) { clearTimeout(timer.current); timer.current = setTimeout(() => { navigator.clipboard.writeText('').catch(() => {}); }, PULISCI_APPUNTI * 1000); }
    } catch { ctx.mostra?.('Copia non riuscita'); }
  }, [ctx]);

  if (!righe) return <Vuoto>Carico…</Vuoto>;
  const voci = chiari ? righe.map((r) => chiari.get(r.id) || r) : righe;
  const sostituisci = (r) => setRighe((l) => (l.some((x) => x.id === r.id) ? l.map((x) => (x.id === r.id ? r : x)) : [...l, r]));
  const azioni = {
    salva: (prima, v) => ctx.esegui(async () => {
      const r = prima ? await modificaPassword(archivioDb, cassa.chiave, prima, v) : await nuovaPassword(archivioDb, cassa.chiave, v);
      sostituisci(r); ctx.mostra?.(prima ? 'Password aggiornata' : 'Password salvata'); setVista({ scheda: r.id });
    }),
    archivia: (id, si = true) => ctx.esegui(async () => { sostituisci(await archiviaPassword(archivioDb, id, si)); ctx.mostra?.(si ? 'Archiviata' : 'Ripristinata'); setVista(si ? {} : { scheda: id }); }),
  };
  const scheda = vista.scheda && voci.find((v) => v.id === vista.scheda);
  const daModificare = vista.modifica && vista.modifica !== 'nuova' ? voci.find((v) => v.id === vista.modifica) : null;
  const serveChiave = (vista.modifica || vista.importa) && !cassa.chiave;

  return <div className="pp-pw" onPointerDown={cassa.tocca} onKeyDown={cassa.tocca}>
    <header className="pp-pw-testa">
      <IconaColore id="password" size={46} className="pp-pw-ic" />
      <div><h2>Password</h2><p>{righe.filter((r) => !r.archiviato_il).length} salvate · cifrate con la Cassaforte</p></div>
      {cassa.chiave && <span className="pp-pw-aperta"><span aria-label={`Si chiude tra ${cassa.resta} secondi`}>{Math.floor(cassa.resta / 60)}:{String(cassa.resta % 60).padStart(2, '0')}</span>
        <button type="button" className="pp-pw-link" onClick={cassa.chiudi}>Chiudi</button></span>}
    </header>
    {!cassa.chiave && <Sblocca cassa={cassa} perche={serveChiave ? (vista.importa ? 'Apri la Cassaforte per cifrare le password importate.' : 'Apri la Cassaforte per scrivere la password.') : ''} />}
    {cassa.chiave && !chiari && <p className="pp-pw-aiuto">Decifro…</p>}
    {vista.importa ? <Importa voci={voci} cassa={cassa} pronta={Boolean(cassa.chiave && chiari)} chiudi={() => setVista({})} esegui={ctx.esegui} mostra={ctx.mostra} sostituisci={sostituisci} />
      : vista.modifica ? <Modifica key={vista.modifica} prima={daModificare} voci={voci} pronta={Boolean(cassa.chiave && chiari)} chiudi={() => setVista(daModificare ? { scheda: daModificare.id } : {})} salva={azioni.salva} />
        : scheda ? <Scheda key={scheda.id} v={scheda} cassa={cassa} aperta={Boolean(chiari)} copia={copia} indietro={() => setVista({})}
          modifica={() => setVista({ modifica: scheda.id })} archivia={(si) => azioni.archivia(scheda.id, si)} />
          : <Elenco voci={voci} cercaIniziale={cercaIniziale} apri={(id) => setVista({ scheda: id })} nuova={() => setVista({ modifica: 'nuova' })} importa={() => setVista({ importa: true })} />}
  </div>;
}

/* ---------- Cassaforte chiusa: la stessa di Banche ---------- */
function Sblocca({ cassa, perche }) {
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [capito, setCapito] = useState(false), [errore, setErrore] = useState(''), [lavoro, setLavoro] = useState(false);
  const fai = async (fn) => { setLavoro(true); setErrore(''); try { await fn(); setPw(''); setPw2(''); } catch (e) { setErrore(e?.name === 'NotAllowedError' ? 'Impronta annullata.' : e.message); } finally { setLavoro(false); } };
  if (cassa.valore === undefined) return <p className="pp-pw-aiuto">Carico la Cassaforte…</p>;
  const nuova = cassa.valore === null;
  const ok = nuova ? pw.length >= MINIMO && pw === pw2 && capito : pw.length >= MINIMO;
  return <form className="pp-pw-cassa" onSubmit={(e) => { e.preventDefault(); if (ok && !lavoro) fai(() => (nuova ? cassa.crea(pw) : cassa.apri(pw))); }}>
    <div className="pp-pw-cassa-testa"><IconaColore id="password" size={22} /><strong>Cassaforte chiusa</strong></div>
    {nuova ? <>
      <p>{perche || 'Le password si cifrano sul telefono con la Cassaforte, la stessa di Banche.'} Scegli la sua password (almeno {MINIMO} caratteri).</p>
      <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password della Cassaforte" aria-label="Nuova password della Cassaforte" />
      <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Ripeti la password" aria-label="Ripeti la password" />
      {pw2 && pw !== pw2 && <p className="pp-pw-attenzione">Le due password non sono uguali.</p>}
      <label className="pp-pw-spunta"><input type="checkbox" checked={capito} onChange={(e) => setCapito(e.target.checked)} />Ho capito: se la dimentico le password salvate sono perse, nessuno le può recuperare.</label>
      <button type="submit" className="pp-bottone pp-pw-largo" disabled={!ok || lavoro}>{lavoro ? 'Preparo…' : 'Crea la Cassaforte'}</button>
    </> : <>
      <p>{perche || 'Per vedere e copiare le password apri la Cassaforte (la stessa di Banche).'}</p>
      <div className="pp-pw-riga">
        <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password della Cassaforte" aria-label="Password della Cassaforte" />
        <button type="submit" className="pp-bottone" disabled={!ok || lavoro}>{lavoro ? 'Apro…' : 'Apri'}</button>
      </div>
      {cassa.valore?.impronte?.length > 0 && improntaDisponibile() && <button type="button" className="pp-bottone pp-bottone-chiaro pp-pw-largo" disabled={lavoro} onClick={() => fai(cassa.apriImpronta)}>Apri con l'impronta</button>}
    </>}
    {errore && <p className="pp-pw-attenzione" role="alert">{errore}</p>}
  </form>;
}

/* ---------- elenco ---------- */
function Avatar({ v }) {
  const d = dominio(v.sito);
  return <span className={`pp-pw-av c${(d || v.nome || '').length % 6}`} aria-hidden="true">{iniziale(v)}</span>;
}
function Elenco({ voci, cercaIniziale, apri, nuova, importa }) {
  const [q, setQ] = useState(cercaIniziale), [filtro, setFiltro] = useState('tutte');
  const attive = useMemo(() => voci.filter((v) => !v.archiviato_il), [voci]);
  const doppi = useMemo(() => doppie(attive), [attive]);
  const base = filtro === 'archiviate' ? voci.filter((v) => v.archiviato_il) : filtro === 'doppie' ? doppi : attive;
  const trovate = useMemo(() => ordinate(cerca(base, q)), [base, q]);
  const gruppi = useMemo(() => { const g = new Map(); trovate.forEach((v) => { const k = iniziale(v); g.set(k, [...(g.get(k) || []), v]); }); return [...g]; }, [trovate]);
  const doppioId = new Set(doppi.map((v) => v.id));
  return <>
    <div className="pp-pw-barra">
      <input className="pp-md-cerca" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca sito, nome o utente" aria-label="Cerca password" />
      <button type="button" className="pp-bottone" onClick={nuova}>+ Nuova</button>
    </div>
    <div className="pp-pw-filtri" role="group" aria-label="Filtro">
      {[['tutte', `Tutte · ${attive.length}`], ['doppie', `Doppie · ${doppi.length}`], ['archiviate', 'Archiviate']].map(([k, t]) => <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>)}
    </div>
    {!voci.length && <div className="pp-pw-vuoto"><IconaColore id="password" size={44} /><strong>Nessuna password ancora</strong>
      <span>Importa quelle di Google Password Manager (un file CSV che resta sul telefono) o aggiungine una.</span>
      <button type="button" className="pp-bottone" onClick={importa}>Importa da Google</button></div>}
    {voci.length > 0 && <button type="button" className="pp-pw-importa" onClick={importa}><IconaColore id="password" size={28} /><span><strong>Importa da Google Password</strong><span>Nuove e cambiate, senza doppioni</span></span><i aria-hidden="true">›</i></button>}
    {voci.length > 0 && !trovate.length && <p className="pp-pw-aiuto">Niente da mostrare.</p>}
    {gruppi.map(([lettera, l]) => <section key={lettera} className="pp-pw-gruppo">
      <h3>{lettera}</h3>
      <div className="pp-pw-lista">{l.map((v) => <button key={v.id} type="button" className="pp-pw-voce" onClick={() => apri(v.id)}>
        <Avatar v={v} />
        <span className="pp-pw-voce-testo"><strong>{v.nome}</strong><span>{v.utente || dominio(v.sito) || '—'}</span></span>
        {doppioId.has(v.id) && <em className="pp-pw-tag">Doppia</em>}
        {v.illeggibile && <em className="pp-pw-tag rosso">Illeggibile</em>}
        <i aria-hidden="true">›</i>
      </button>)}</div>
    </section>)}
  </>;
}

/* ---------- scheda ---------- */
function Riga({ etichetta, children, azioni }) {
  return <div className="pp-pw-dato"><span className="pp-pw-dato-testo"><span>{etichetta}</span>{children}</span>{azioni}</div>;
}
function Scheda({ v, cassa, aperta, copia, indietro, modifica, archivia }) {
  const [vedi, setVedi] = useState(false), [chiedi, setChiedi] = useState(false), [storico, setStorico] = useState(null), [vediStorico, setVediStorico] = useState({});
  useEffect(() => { if (!cassa.chiave) { setVedi(false); setStorico(null); setVediStorico({}); } }, [cassa.chiave]);
  const link = linkSito(v.sito);
  const pw = aperta && typeof v.password === 'string' ? v.password : null;
  const f = pw != null ? forza(pw) : null;
  return <div className="pp-pw-scheda">
    <button type="button" className="pp-pw-link indietro" onClick={indietro}>‹ Password</button>
    <div className="pp-pw-scheda-testa"><Avatar v={v} /><div><h3>{v.nome}</h3>{link ? <a href={link} target="_blank" rel="noopener noreferrer">{dominio(v.sito) || v.sito}</a> : <span>{v.sito}</span>}</div></div>
    {v.archiviato_il && <p className="pp-pw-attenzione">Archiviata il {data(v.archiviato_il)}.</p>}
    <div className="pp-pw-carta">
      <Riga etichetta="Utente" azioni={v.utente && <button type="button" className="pp-pw-copia" onClick={() => copia(v.utente, 'Utente')}>Copia</button>}><strong>{v.utente || '—'}</strong></Riga>
      <Riga etichetta="Password" azioni={pw != null && <>
        <button type="button" className="pp-pw-occhio" aria-pressed={vedi} onClick={() => setVedi(!vedi)}>{vedi ? 'Nascondi' : 'Mostra'}</button>
        <button type="button" className="pp-pw-copia" onClick={() => copia(pw, 'Password', true)}>Copia</button></>}>
        <strong className="mono">{pw == null ? (v.illeggibile ? 'Non si decifra' : '••••••••••') : vedi ? pw : '•'.repeat(Math.min(14, Math.max(8, pw.length)))}</strong>
        {f && <small className={`pp-pw-forza ${f.livello}`}>{f.testo}</small>}
      </Riga>
      {aperta && v.note && <Riga etichetta="Note"><span className="pp-pw-note">{v.note}</span></Riga>}
    </div>
    {!cassa.chiave && <p className="pp-pw-aiuto">Apri la Cassaforte qui sopra per vedere e copiare la password.</p>}
    {aperta && (v.storico || []).length > 0 && <div className="pp-pw-carta">
      <div className="pp-pw-dato"><span className="pp-pw-dato-testo"><span>Storico</span><strong>{v.storico.length} {v.storico.length === 1 ? 'versione precedente' : 'versioni precedenti'}</strong></span>
        {!storico && <button type="button" className="pp-pw-link" onClick={() => apriStorico(cassa.chiave, v).then(setStorico)}>Vedi</button>}</div>
      {storico?.map((s, i) => <Riga key={i} etichetta={`Usata fino al ${data(s.fino_al)}`} azioni={s.password != null && <>
        <button type="button" className="pp-pw-occhio" aria-pressed={Boolean(vediStorico[i])} onClick={() => setVediStorico({ ...vediStorico, [i]: !vediStorico[i] })}>{vediStorico[i] ? 'Nascondi' : 'Mostra'}</button>
        <button type="button" className="pp-pw-copia" onClick={() => copia(s.password, 'Password', true)}>Copia</button></>}>
        <strong className="mono">{s.password == null ? 'Non si decifra' : vediStorico[i] ? s.password : '••••••••'}</strong></Riga>)}
    </div>}
    <p className="pp-pw-meta">{v.origine === 'google' ? 'Importata da Google' : 'Aggiunta a mano'} il {data(v.creato_il)}{v.modificato_il && v.modificato_il !== v.creato_il ? ` · cambiata il ${data(v.modificato_il)}` : ''}</p>
    {chiedi ? <Conferma testo="Archiviare questa password? Resta tra le Archiviate e si può ripristinare." etichetta="Archivia" onSi={() => { setChiedi(false); archivia(true); }} onNo={() => setChiedi(false)} />
      : <div className="pp-pw-riga-bottoni">
        {!v.archiviato_il && <button type="button" className="pp-bottone" onClick={modifica} disabled={!aperta}>Modifica</button>}
        {v.archiviato_il ? <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => archivia(false)}>Ripristina</button>
          : <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => setChiedi(true)}>Archivia</button>}
      </div>}
  </div>;
}

/* ---------- nuova o modifica ---------- */
function Modifica({ prima, voci, pronta, chiudi, salva }) {
  const [v, setV] = useState(() => ({ nome: prima?.nome || '', sito: prima?.sito || '', utente: prima?.utente || '', password: prima?.password || '', note: prima?.note || '' }));
  const [vedi, setVedi] = useState(!prima);
  const F = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const gemella = v.nome || v.sito ? voci.find((x) => !x.archiviato_il && x.id !== prima?.id && chiaveVoce(x) === chiaveVoce(v)) : null;
  const f = forza(v.password);
  return <form className="pp-pw-scheda" onSubmit={(e) => { e.preventDefault(); if (pronta && v.nome.trim()) salva(prima, v); }}>
    <button type="button" className="pp-pw-link indietro" onClick={chiudi}>‹ Annulla</button>
    <h3>{prima ? `Modifica ${prima.nome}` : 'Nuova password'}</h3>
    <label className="pp-pw-campo">Nome<input value={v.nome} onChange={F('nome')} placeholder="Es. Banca, Email, Netflix" maxLength={200} required /></label>
    <label className="pp-pw-campo">Sito<input value={v.sito} onChange={F('sito')} placeholder="es. accounts.google.com" inputMode="url" autoCapitalize="none" maxLength={500} /></label>
    <label className="pp-pw-campo">Utente o email<input value={v.utente} onChange={F('utente')} autoCapitalize="none" autoComplete="off" maxLength={320} /></label>
    <label className="pp-pw-campo">Password
      <span className="pp-pw-riga">
        <input className="mono" type={vedi ? 'text' : 'password'} value={v.password} onChange={F('password')} autoComplete="new-password" autoCapitalize="none" spellCheck={false} maxLength={1000} />
        <button type="button" className="pp-pw-occhio" aria-pressed={vedi} onClick={() => setVedi(!vedi)}>{vedi ? 'Nascondi' : 'Mostra'}</button>
        <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => { setV({ ...v, password: genera() }); setVedi(true); }}>Genera</button>
      </span>
      <small className={`pp-pw-forza ${f.livello}`}>{f.testo}</small>
    </label>
    <label className="pp-pw-campo">Note<textarea rows={3} value={v.note} onChange={F('note')} maxLength={4000} placeholder="Domande di sicurezza, codici di recupero…" /></label>
    {gemella && <p className="pp-pw-attenzione">C'è già «{gemella.nome}» con lo stesso sito e utente: salvando ne avrai due.</p>}
    {prima && <p className="pp-pw-aiuto">La password di prima va nello storico, cifrata.</p>}
    <div className="pp-pw-riga-bottoni"><button type="submit" className="pp-bottone" disabled={!pronta || !v.nome.trim()}>{pronta ? 'Cifra e salva' : 'Apri la Cassaforte'}</button>
      <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={chiudi}>Annulla</button></div>
  </form>;
}

/* ---------- importa da Google Password Manager ---------- */
function Importa({ voci, pronta, chiudi, esegui, mostra, sostituisci, cassa }) {
  const [esito, setEsito] = useState(null), [scelte, setScelte] = useState({}), [errore, setErrore] = useState(''), [lavoro, setLavoro] = useState(null), [fatto, setFatto] = useState(null);
  const leggi = async (file) => {
    setErrore(''); setEsito(null); setFatto(null);
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('File troppo grande per un elenco di password.');
      const c = confronta(vociDaCsv(await file.text()), voci);
      setEsito(c); setScelte(Object.fromEntries([...c.nuove.map((_, i) => [`n${i}`, true]), ...c.diverse.map((_, i) => [`d${i}`, true])]));
    } catch (e) { setErrore(e.message); }
  };
  const scelteN = esito ? esito.nuove.filter((_, i) => scelte[`n${i}`]) : [];
  const scelteD = esito ? esito.diverse.filter((_, i) => scelte[`d${i}`]) : [];
  const importa = () => esegui(async () => {
    const tot = scelteN.length + scelteD.length; let n = 0;
    setLavoro({ n, tot });
    try {
      for (const v of scelteN) { sostituisci(await nuovaPassword(archivioDb, cassa.chiave, v, 'google')); setLavoro({ n: ++n, tot }); }
      for (const v of scelteD) { const prima = voci.find((x) => x.id === v.id); sostituisci(await modificaPassword(archivioDb, cassa.chiave, prima, v)); setLavoro({ n: ++n, tot }); }
      setFatto({ nuove: scelteN.length, cambiate: scelteD.length, uguali: esito.uguali.length }); setEsito(null); mostra?.(`${tot} password cifrate e salvate`);
    } finally { setLavoro(null); }
  });
  const Voce = ({ v, k, nota }) => <label className="pp-pw-imp-voce"><input type="checkbox" checked={Boolean(scelte[k])} onChange={(e) => setScelte({ ...scelte, [k]: e.target.checked })} />
    <span className="pp-pw-voce-testo"><strong>{v.nome}</strong><span>{v.utente || dominio(v.sito)}{nota ? ` · ${nota}` : ''}</span></span></label>;
  return <div className="pp-pw-scheda">
    <button type="button" className="pp-pw-link indietro" onClick={chiudi}>‹ Password</button>
    <h3>Importa da Google Password</h3>
    {fatto ? <div className="pp-pw-carta pp-pw-pad">
      <p><strong>Fatto.</strong> {fatto.nuove} nuove, {fatto.cambiate} aggiornate (la vecchia è nello storico), {fatto.uguali} già uguali saltate.</p>
      <p className="pp-pw-attenzione">Ora cancella il file CSV dai Download del telefono: contiene tutte le password in chiaro.</p>
      <button type="button" className="pp-bottone pp-pw-largo" onClick={chiudi}>Vai alle password</button>
    </div> : <>
      <ol className="pp-pw-passi">
        <li>Apri <strong>passwords.google.com</strong> → Impostazioni → <strong>Esporta password</strong>. Google scarica un file CSV.</li>
        <li>Scegli qui il file: si legge solo su questo telefono, non va a nessun server.</li>
        <li>Controlla, poi «Cifra e importa». Dopo, cancella il CSV.</li>
      </ol>
      <label className="pp-bottone pp-bottone-chiaro pp-pw-largo pp-pw-file">Scegli il file CSV<input type="file" accept=".csv,text/csv" onChange={(e) => { leggi(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {errore && <p className="pp-pw-attenzione" role="alert">{errore}</p>}
      {esito && <>
        <p className="pp-pw-riassunto"><span><b>{esito.nuove.length}</b> nuove</span><span><b>{esito.diverse.length}</b> cambiate</span><span><b>{esito.uguali.length}</b> già uguali</span></p>
        {esito.nuove.length > 0 && <div className="pp-pw-carta"><h4>Nuove</h4>{esito.nuove.map((v, i) => <Voce key={`n${i}`} v={v} k={`n${i}`} />)}</div>}
        {esito.diverse.length > 0 && <div className="pp-pw-carta"><h4>Cambiate in Google</h4>{esito.diverse.map((v, i) => <Voce key={`d${i}`} v={v} k={`d${i}`} nota="tengo quella di Google, la vecchia va nello storico" />)}</div>}
        {!esito.nuove.length && !esito.diverse.length && <p className="pp-pw-aiuto">Niente di nuovo: sono già tutte qui.</p>}
        {(scelteN.length + scelteD.length) > 0 && <button type="button" className="pp-bottone pp-pw-largo" disabled={!pronta || Boolean(lavoro)} onClick={importa}>
          {lavoro ? `Cifro ${lavoro.n} di ${lavoro.tot}…` : pronta ? `Cifra e importa ${scelteN.length + scelteD.length}` : 'Apri la Cassaforte qui sopra'}</button>}
      </>}
    </>}
  </div>;
}
