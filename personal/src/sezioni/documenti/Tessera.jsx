// IDENTITA-TESSERE (PO 2026-12-11) — la scheda di un documento d'identità, aperta dalla tessera:
// il documento intero (fronte e retro), stato e scadenza, i dati da copiare con un tocco, PIN e PUK
// protetti (cifrati sul telefono con la password dei codici: si sbloccano, si copiano, si cambiano),
// invio, le altre copie e «Togli da Identità» (va fra i Documenti vecchi: nulla si cancella).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { archivioDb } from '../../lib/supabasePersonal.js';
import { documentoCompleto, documentiPersonali } from '../../lib/archivio.js';
import { archiviaPersonale, avvisoDocumento, dataScadenza, salvaValidita } from '../../lib/portafoglio.js';
import { vociIdentita, bollino, nomeBreve } from '../../lib/identita.js';
import { raggruppaTessere, tipoTessera, campiCopiabili, dataItaliana } from '../../lib/tessere.js';
import { leggiCodici, decifraCodici, salvaCodici } from '../../lib/codiciDocumento.js';
import { titoloDoc, Vuoto, BottoniInvio } from '../../ui.jsx';
import { Anteprima } from './AnteprimaDocumento.jsx';
import { Glifo, Stato, scadenzaTessera, useImmagineDocumento } from './TessereUi.jsx';
import './documentiNuovo.css';

// Copia negli appunti (con il ripiego per i browser vecchi).
export async function copiaTesto(testo) {
  try { await navigator.clipboard.writeText(testo); return true; } catch { /* ripiego */ }
  try {
    const t = document.createElement('textarea'); t.value = testo; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok;
  } catch { return false; }
}
const IconaCopia = () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>;
const IconaLucchetto = () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>;
const IconaOcchio = ({ chiuso }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" />{chiuso && <path d="M4 4l16 16" />}</svg>;

function RigaCopia({ etichetta, valore, segreto = false, visibile = true, onCopia }) {
  return (
    <div className="ppt-riga">
      <span className="ppt-riga-testi"><span className="ppt-etichetta">{etichetta}</span><span className={`ppt-valore${segreto && !visibile ? ' nascosto' : ''}`}>{segreto && !visibile ? '•'.repeat(Math.max(4, String(valore).length)) : valore}</span></span>
      <button type="button" className="ppt-copia" aria-label={`Copia ${etichetta}`} onClick={onCopia}><IconaCopia /></button>
    </div>
  );
}

// PIN e PUK: stessa cifratura di prima (lib/codiciDocumento.js, password di almeno 12 caratteri, mai salvata).
function PinPuk({ id, copia }) {
  const [riga, setRiga] = useState(undefined);
  const [password, setPassword] = useState('');
  const [codici, setCodici] = useState(null);
  const [modifica, setModifica] = useState(false);
  const [vedi, setVedi] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [messaggio, setMessaggio] = useState('');
  const blocca = () => { setPassword(''); setCodici(null); setVedi(false); setModifica(false); };
  useEffect(() => { let vivo = true; leggiCodici(archivioDb, id).then((r) => vivo && setRiga(r)).catch(() => vivo && setMessaggio('Impossibile caricare i codici.')); return () => { vivo = false; }; }, [id]);
  useEffect(() => { const via = () => { if (document.hidden) blocca(); }; document.addEventListener('visibilitychange', via); return () => document.removeEventListener('visibilitychange', via); }, []);
  const sblocca = async (e) => {
    e.preventDefault(); setOccupato(true); setMessaggio('');
    try { const c = riga ? await decifraCodici(id, riga.valore, password) : { pin: '', puk: '' }; setCodici(c); setModifica(!riga); } catch (err) { setMessaggio(err.message); } finally { setOccupato(false); }
  };
  const salva = async () => {
    setOccupato(true); setMessaggio('');
    try { const r = await salvaCodici(archivioDb, id, codici, password, riga?.aggiornato_il); setRiga(r); setModifica(false); setMessaggio('Codici salvati.'); } catch (err) { setMessaggio(err.message); } finally { setOccupato(false); }
  };
  return (
    <section className="ppt-sezione" aria-labelledby="ppt-codici">
      <div className="ppt-sezione-testa"><h2 id="ppt-codici"><IconaLucchetto /> PIN e PUK</h2>{codici && <button type="button" className="ppd-link" onClick={blocca}>Blocca</button>}</div>
      {!codici ? (
        <form className="ppd-carta ppt-blocco" onSubmit={sblocca}>
          <p>{riga ? 'Cifrati sul telefono con la tua password dei codici.' : riga === null ? 'Nessun codice salvato. Scegli una password (almeno 12 caratteri) per proteggerli.' : 'Carico…'}</p>
          <label className="ppa-campo"><span>{riga ? 'Password dei codici' : 'Nuova password dei codici'}</span>
            <input type="password" autoComplete="off" value={password} minLength={12} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button type="submit" className="ppt-primario" disabled={occupato || riga === undefined || password.length < 12}>{riga ? 'Sblocca' : 'Aggiungi PIN e PUK'}</button>
        </form>
      ) : modifica ? (
        <div className="ppd-carta ppt-blocco">
          {['pin', 'puk'].map((k) => (
            <label key={k} className="ppa-campo"><span>{k.toUpperCase()}</span>
              <input type={vedi ? 'text' : 'password'} inputMode="numeric" autoComplete="off" maxLength={64} value={codici[k] || ''} onChange={(e) => setCodici({ ...codici, [k]: e.target.value })} />
            </label>
          ))}
          <div className="ppt-due-tasti">
            <button type="button" className="ppt-secondario" onClick={() => setVedi(!vedi)}>{vedi ? 'Nascondi' : 'Mostra'}</button>
            <button type="button" className="ppt-primario" disabled={occupato} onClick={salva}>Salva codici</button>
          </div>
        </div>
      ) : (
        <div className="ppd-carta ppt-elenco">
          {['pin', 'puk'].filter((k) => codici[k]).map((k) => (
            <RigaCopia key={k} etichetta={k.toUpperCase()} valore={codici[k]} segreto visibile={vedi} onCopia={() => copia(codici[k], k.toUpperCase())} />
          ))}
          {!codici.pin && !codici.puk && <p className="ppt-vuoto">Nessun codice inserito.</p>}
          <div className="ppt-due-tasti ppt-dentro">
            <button type="button" className="ppt-secondario" onClick={() => setVedi(!vedi)}><IconaOcchio chiuso={vedi} /> {vedi ? 'Nascondi' : 'Mostra'}</button>
            <button type="button" className="ppt-secondario" onClick={() => setModifica(true)}>Modifica</button>
          </div>
        </div>
      )}
      {messaggio && <p className="ppt-messaggio" role="status">{messaggio}</p>}
    </section>
  );
}

function Copia({ v, onApri, onTogli }) {
  const [el, src] = useImmagineDocumento(v);
  const b = bollino(v);
  return (
    <div className="ppt-copia-riga">
      <button type="button" className="ppt-copia-apri" onClick={onApri}>
        <span ref={el} className="ppt-copia-mini">{src ? <img src={src} alt="" /> : <Glifo tipo={v.tipo} />}</span>
        <span className="ppd-testi"><strong>{titoloDoc(v)}</strong><span>{scadenzaTessera(v)}</span></span>
        <Stato b={b} />
      </button>
      <button type="button" className="ppt-togli-copia" onClick={onTogli} aria-label={`Togli la copia ${titoloDoc(v)} da Identità`}>Togli</button>
    </div>
  );
}

export function PaginaTessera({ id, ctx, chiudi, sostituisci }) {
  const { esegui, apri, mostra, aggiorna, impostazioni, versione } = ctx;
  const [doc, setDoc] = useState(null);
  const [tutti, setTutti] = useState(null);
  const [nuovaData, setNuovaData] = useState(null);
  const carica = useCallback(() => esegui(async () => {
    const [d, elenco] = await Promise.all([documentoCompleto(archivioDb, id), documentiPersonali(archivioDb)]);
    setDoc(d); setTutti(elenco);
  }), [esegui, id]);
  useEffect(() => { carica(); }, [carica, versione]);
  const persone = impostazioni?.persone || [];
  const categorie = impostazioni?.categorie || [];
  const gruppo = useMemo(() => {
    if (!tutti) return null;
    return raggruppaTessere(vociIdentita(tutti, { persone, categorie })).find((g) => g.id === id || g.copie.some((c) => c.id === id)) || null;
  }, [tutti, id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!doc) return <Vuoto>Carico…</Vuoto>;

  const nomeCategoria = categorie.find((c) => c.id === doc.categoria)?.nome || null;
  const v = { ...doc, nomeCategoria, avviso: avvisoDocumento(doc) };
  const tipo = tipoTessera(v);
  const nome = nomeCategoria || titoloDoc(doc);
  const b = bollino(v);
  const campi = campiCopiabili(doc).filter((c) => !/^scadenza documento$/i.test(c.etichetta));
  const altre = gruppo ? [gruppo, ...gruppo.copie].filter((c) => c.id !== id) : [];
  const copia = async (testo, etichetta) => mostra((await copiaTesto(testo)) ? `Copiato: ${etichetta}` : 'Copia non riuscita: tieni premuto sul testo per copiarlo');
  const togli = (x, questo) => esegui(async () => {
    await archiviaPersonale(archivioDb, x, true);
    aggiorna();
    mostra(`${questo ? nome : titoloDoc(x)} tolto da Identità`, { etichetta: 'Annulla', fai: async () => { await archiviaPersonale(archivioDb, x, false); aggiorna(); return 'Rimesso in Identità'; } });
    if (questo) chiudi?.();
  });
  const salvaData = () => esegui(async () => { await salvaValidita(archivioDb, doc, nuovaData); setNuovaData(null); await carica(); aggiorna(); mostra('Scadenza salvata'); });
  const tuttiDati = [
    ...(doc.persona ? [{ chiave: '_persona', etichetta: 'Intestatario', valore: doc.persona }] : []),
    ...campi,
    ...(v.avviso ? [{ chiave: '_scadenza', etichetta: 'Scadenza', valore: dataItaliana(v.avviso.data) }] : []),
  ];

  return (
    <div className="ppd ppt">
      <figure className={`ppt-documento t-${tipo}`}>
        <figcaption className="ppt-documento-testa"><Glifo tipo={tipo} /><span><strong>{nome}</strong>{doc.persona && <span>{nomeBreve(doc.persona)}</span>}</span><Stato b={b} /></figcaption>
        <div className="ppt-documento-corpo"><Anteprima doc={doc} avvisoSenza /></div>
        <button type="button" className="ppt-apri" onClick={() => apri({ tipo: 'documento', id: doc.id })}>Apri il file · firma, modifica, scarica</button>
      </figure>

      <section className="ppt-sezione" aria-labelledby="ppt-validita">
        <div className="ppt-sezione-testa"><h2 id="ppt-validita">Validità</h2>{nuovaData === null && <button type="button" className="ppd-link" onClick={() => setNuovaData(dataScadenza(doc) || '')}>{v.avviso ? 'Cambia' : 'Aggiungi'}</button>}</div>
        {nuovaData === null ? (
          <div className={`ppd-carta ppt-validita s-${b.stato}`}><strong>{scadenzaTessera(v)}</strong><span>{b.stato === 'scaduto' ? 'Da rinnovare: il promemoria è in Scadenze.' : b.stato === 'in-scadenza' ? 'Ricordati di rinnovarlo.' : v.avviso ? 'Ti avviso prima della scadenza.' : 'Aggiungi la scadenza per avere il promemoria.'}</span></div>
        ) : (
          <div className="ppd-carta ppt-blocco">
            <label className="ppa-campo"><span>Data di scadenza</span><input type="date" value={nuovaData} onChange={(e) => setNuovaData(e.target.value)} /></label>
            <div className="ppt-due-tasti"><button type="button" className="ppt-secondario" onClick={() => setNuovaData(null)}>Annulla</button><button type="button" className="ppt-primario" disabled={!nuovaData} onClick={salvaData}>Salva</button></div>
          </div>
        )}
      </section>

      <section className="ppt-sezione" aria-labelledby="ppt-dati">
        <div className="ppt-sezione-testa"><h2 id="ppt-dati">Dati</h2>{tuttiDati.length > 1 && <button type="button" className="ppd-link" onClick={() => copia(tuttiDati.map((c) => `${c.etichetta}: ${c.valore}`).join('\n'), 'tutti i dati')}>Copia tutto</button>}</div>
        {tuttiDati.length ? (
          <div className="ppd-carta ppt-elenco">{tuttiDati.map((c) => <RigaCopia key={c.chiave} etichetta={c.etichetta} valore={c.valore} onCopia={() => copia(c.valore, c.etichetta)} />)}</div>
        ) : <p className="ppt-vuoto">Nessun dato letto da questo documento.</p>}
      </section>

      <PinPuk id={doc.id} copia={copia} />

      <section className="ppt-sezione" aria-labelledby="ppt-invia">
        <div className="ppt-sezione-testa"><h2 id="ppt-invia">Invia</h2></div>
        <BottoniInvio doc={doc} mostra={mostra} />
      </section>

      {altre.length > 0 && (
        <section className="ppt-sezione" aria-labelledby="ppt-copie">
          <div className="ppt-sezione-testa"><h2 id="ppt-copie">Altre copie ({altre.length})</h2></div>
          <p className="ppt-nota">Stesso documento caricato più volte. In Identità si vede solo quella con la scadenza più lontana.</p>
          <div className="ppd-carta ppt-elenco">{altre.map((x) => <Copia key={x.id} v={{ ...x, tipo: tipoTessera(x) }} onApri={() => sostituisci({ tipo: 'scheda-documento', id: x.id })} onTogli={() => togli(x, false)} />)}</div>
        </section>
      )}

      <button type="button" className="ppt-togli" onClick={() => togli(doc, true)}>Togli da Identità</button>
      <p className="ppt-nota ppt-nota-fine">Non si cancella: lo ritrovi in Documenti › Documenti vecchi.</p>
    </div>
  );
}
