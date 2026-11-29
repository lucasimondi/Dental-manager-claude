// BANCHE (PO 2026-11-28, mockup «misto A + B» approvato «Ok crea»): le carte da scorrere in alto, i conti per banca
// sotto, ogni dato con Copia. Nella scheda di ogni conto e carta c'è la Cassaforte con tutti i codici (numero intero,
// CVV, PIN, accessi all'home banking), cifrati nel browser con la password della Cassaforte: si apre, si copia, si
// richiude da sola dopo 60 secondi o quando si esce dall'app. I codici in chiaro restano solo in memoria.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { archivioDb } from '../lib/supabasePersonal.js';
import {
  archiviaVoce, campiDaModificare, campiVoce, carteInScadenza, carteOrdinate, caricaBanche, CIRCUITI, COLORI, coloreDi, contiPerBanca, creaVoce, cerca,
  datiIbanItaliano, ETICHETTA_NUMERO, ibanGruppi, ibanLeggibile, ibanPulito, ibanValido, leggiCodici, numeroCarta, numeroLeggibile, salvaCodici, salvaVoce, scadenzeInDaFare,
  sigla, statoScadenza, telefonoChiamabile, testoBonifico, testoPagamento, testoScadenza, TIPI_CARTA, valoreCodice,
} from '../lib/banche.js';
import { apriCassaforte, apriConImpronta, attivaImpronta, cambiaPassword, creaCassaforte, dimentica, improntaDisponibile, leggiCassaforte, MINIMO, salvaCassaforte, togliImpronta } from '../lib/cassaforte.js';
import { IconaColore } from '../IconeColore.jsx';
import { Conferma, Vuoto, tokenSessione } from '../ui.jsx';
import { caricaMovimenti, chiedi, daRinnovare, esitoRitorno, euro, filtraBanche, indirizzoRitorno, perGiorno, quandoAggiornato, testoCollegamento } from '../lib/bancheCollegamenti.js'; // BANCHE passo 2
import './banche.css';

const DURATA = 60; // secondi di Cassaforte aperta senza toccarla

async function copia(testo, mostra, cosa = 'Copiato') {
  try { await navigator.clipboard.writeText(testo); mostra?.(cosa); }
  catch { mostra?.('Copia non riuscita: tieni premuto sul testo e copialo a mano'); }
}
const Icona = ({ id, size = 26 }) => <IconaColore id={id} size={size} className="pp-bk-ic" />;
const Tile = ({ id, size = 34 }) => <span className="pp-bk-tile" style={{ width: size, height: size }}><Icona id={id} size={Math.round(size * 0.72)} /></span>;
const Sigla = ({ v }) => <span className={`pp-bk-sigla c-${coloreDi(v)}`} aria-hidden="true">{sigla(v.banca)}</span>;

/* ---------- Cassaforte: una per tutta l'app, si chiude da sola ---------- */
function useCassaforte(mostra) {
  const [valore, setValore] = useState(undefined), [aperta, setAperta] = useState(null), [resta, setResta] = useState(0);
  const scade = useRef(0), corrente = useRef(null);
  useEffect(() => { let vivo = true; leggiCassaforte(archivioDb).then((v) => { if (vivo) setValore(v); }).catch(() => { if (vivo) setValore(undefined); mostra?.('Cassaforte non raggiungibile'); }); return () => { vivo = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const chiudi = useCallback(() => { dimentica(corrente.current); corrente.current = null; setAperta(null); setResta(0); scade.current = 0; }, []);
  const tocca = useCallback(() => { if (scade.current) { scade.current = Date.now() + DURATA * 1000; setResta(DURATA); } }, []);
  const apriCon = (a) => { dimentica(corrente.current); corrente.current = a; setAperta(a); scade.current = Date.now() + DURATA * 1000; setResta(DURATA); };
  useEffect(() => {
    if (!aperta) return undefined;
    const t = setInterval(() => { const r = Math.ceil((scade.current - Date.now()) / 1000); if (r <= 0) chiudi(); else setResta(r); }, 1000);
    const nascosta = () => { if (document.hidden) chiudi(); };
    document.addEventListener('visibilitychange', nascosta); window.addEventListener('pagehide', chiudi);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', nascosta); window.removeEventListener('pagehide', chiudi); };
  }, [aperta, chiudi]);
  useEffect(() => () => dimentica(corrente.current), []);
  const salva = async (nuovo) => setValore(await salvaCassaforte(archivioDb, nuovo));
  return {
    valore, chiave: aperta?.chiave || null, resta, chiudi, tocca,
    apri: async (password) => apriCon(await apriCassaforte(valore, password)),
    apriImpronta: async () => apriCon(await apriConImpronta(valore)),
    crea: async (password) => { const r = await creaCassaforte(archivioDb, password); setValore(r.valore); apriCon({ chiave: r.chiave, grezza: r.grezza }); },
    cambiaPassword: async (nuova) => salva(await cambiaPassword(valore, corrente.current?.grezza, nuova)),
    attivaImpronta: async (nome) => salva(await attivaImpronta(valore, corrente.current?.grezza, nome)),
    togliImpronta: async (id) => salva(togliImpronta(valore, id)),
  };
}

export function AppBanche({ ctx }) {
  const [voci, setVoci] = useState(null), [vista, setVista] = useState({});
  const [stato, setStato] = useState('');
  const cassa = useCassaforte(ctx.mostra);
  useEffect(() => { let vivo = true; ctx.esegui(async () => { const d = await caricaBanche(archivioDb); if (vivo) setVoci(d); scadenzeInDaFare(archivioDb, d).catch(() => {}); }); return () => { vivo = false; }; }, [ctx.esegui, ctx.versione]); // eslint-disable-line react-hooks/exhaustive-deps

  const aggiorna = useCallback((id, patch) => setVoci((l) => l.map((v) => (v.id === id ? { ...v, ...patch } : v))), []);
  const cambia = useCallback(async (id, patch) => {
    let pulita;
    try { pulita = campiVoce(patch); } catch (e) { setStato('errore'); ctx.mostra?.(`Non salvato: ${e.message}`); return false; }
    let prima; setVoci((l) => l.map((v) => { if (v.id !== id) return v; prima = v; return { ...v, ...pulita }; }));
    setStato('salvo');
    try { await salvaVoce(archivioDb, id, patch); setStato('salvato'); }
    catch (e) { setStato('errore'); if (prima) aggiorna(id, Object.fromEntries(Object.keys(pulita).map((k) => [k, prima[k]]))); ctx.mostra?.(`Non salvato: ${e.message}`); return false; }
    return true;
  }, [aggiorna, ctx]);

  // Ritorno dalla banca (?banche=collegata|annullato): avviso, Collegamenti aperti, indirizzo pulito.
  useEffect(() => {
    const t = esitoRitorno();
    if (!t) return;
    ctx.mostra?.(t); setVista({ collegamenti: true });
    try { const u = new URL(window.location.href); u.searchParams.delete('banche'); window.history.replaceState(null, '', u); } catch { /* niente */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ricarica = () => ctx.esegui(async () => setVoci(await caricaBanche(archivioDb)));

  if (!voci) return <Vuoto>Carico…</Vuoto>;
  const voce = (id) => voci.find((v) => v.id === id);
  const apri = (id) => setVista({ scheda: id });
  const azioni = {
    nuova: (v) => ctx.esegui(async () => { const r = await creaVoce(archivioDb, v); setVoci((l) => [...l, r]); ctx.mostra?.(v.tipo === 'carta' ? 'Carta salvata' : 'Conto salvato'); apri(r.id); }),
    archivia: (id) => ctx.esegui(async () => { await archiviaVoce(archivioDb, id); setVoci((l) => l.filter((v) => v.id !== id)); ctx.mostra?.('Archiviato'); setVista({}); }),
  };
  const scheda = vista.scheda && voce(vista.scheda);
  return <div className="pp-bk" onPointerDown={cassa.tocca} onKeyDown={cassa.tocca}>
    <header className="pp-bk-testa">
      <Icona id="banche" size={46} />
      <div><h2>Banche</h2><p>Conti, IBAN e carte: tutto da copiare</p></div>
      <span className={`pp-md-stato ${stato}`} aria-live="polite">{stato === 'salvo' ? 'Salvo…' : stato === 'salvato' ? 'Salvato' : stato === 'errore' ? 'Non salvato' : ''}</span>
    </header>
    {vista.collegamenti ? <Collegamenti indietro={() => setVista({})} mostra={ctx.mostra} ricarica={ricarica} />
      : vista.nuovo ? <Nuova tipo={vista.nuovo} voci={voci} chiudi={() => setVista({})} salva={azioni.nuova} />
      : scheda ? <Scheda key={scheda.id} v={scheda} voci={voci} cambia={(p) => cambia(scheda.id, p)} aggiorna={(r) => aggiorna(scheda.id, r)} cassa={cassa} mostra={ctx.mostra}
        indietro={() => setVista({})} apri={apri} archivia={() => azioni.archivia(scheda.id)} />
        : <Elenco voci={voci} apri={apri} nuovo={(tipo) => setVista({ nuovo: tipo })} mostra={ctx.mostra} collegamenti={() => setVista({ collegamenti: true })} />}
  </div>;
}

/* ---------- Home: carte da scorrere (B) e conti per banca (A) ---------- */
function Elenco({ voci, apri, nuovo, mostra, collegamenti }) {
  const [q, setQ] = useState('');
  const trovate = useMemo(() => cerca(voci, q), [voci, q]);
  const carte = useMemo(() => carteOrdinate(trovate), [trovate]);
  const gruppi = useMemo(() => contiPerBanca(trovate), [trovate]);
  const scadono = useMemo(() => carteInScadenza(voci), [voci]);
  return <>
    <div className="pp-bk-barra">
      <input className="pp-md-cerca" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca banca, IBAN, carta…" aria-label="Cerca nelle banche" />
      <button type="button" className="pp-bottone" onClick={() => nuovo('conto')}>+ Conto</button>
      <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => nuovo('carta')}>+ Carta</button>
    </div>
    {!voci.length && <div className="pp-bk-vuoto">
      <Icona id="banche" size={54} />
      <strong>I tuoi conti e le tue carte</strong>
      <span>Aggiungi i conti con IBAN e BIC e le carte con scadenza e numeri per bloccarle. Nella Cassaforte di ognuno metti numero intero, CVV, PIN e codici dell'home banking: così copi tutto da qui senza aprire l'app della banca.</span>
      <div className="pp-bk-riga-bottoni"><button type="button" className="pp-bottone" onClick={() => nuovo('conto')}>Aggiungi un conto</button><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => nuovo('carta')}>Aggiungi una carta</button></div>
    </div>}
    {voci.length > 0 && !trovate.length && <div className="pp-bk-vuoto"><span>Niente per «{q}».</span></div>}
    {!q && scadono.map(({ v, quando, stato }) => <button key={v.id} type="button" className={`pp-bk-avviso ${stato}`} onClick={() => apri(v.id)}>
      <Icona id="scade" size={28} /><span><strong>{v.nome}{v.ultime4 ? ` · •••• ${v.ultime4}` : ''}</strong><span>{v.banca} · {quando} ({testoScadenza(v.scadenza)})</span></span><i aria-hidden="true">›</i>
    </button>)}
    {!q && <button type="button" className="pp-bk-avviso pp-bk-collegamenti" onClick={collegamenti}>
      <Icona id="collega" size={28} /><span><strong>Collegamenti</strong><span>{voci.some((v) => v.esterno_uid) ? `Saldi e movimenti · ${quandoAggiornato(voci.filter((v) => v.saldo_al).map((v) => v.saldo_al).sort().pop())}` : 'Collega banche e SumUp: saldi e movimenti da soli'}</span></span><i aria-hidden="true">›</i>
    </button>}
    {carte.length > 0 && <section aria-label="Carte">
      <h3 className="pp-bk-etichetta">Carte · {carte.length}</h3>
      <div className="pp-bk-mazzo">{carte.map((c) => <button key={c.id} type="button" className="pp-bk-mazzo-voce" onClick={() => apri(c.id)} aria-label={`${c.nome} ${c.banca}`}><CartaVisiva v={c} piccola /></button>)}</div>
    </section>}
    {gruppi.length > 0 && <h3 className="pp-bk-etichetta">Conti · {gruppi.reduce((n, g) => n + g.conti.length, 0)}</h3>}
    {gruppi.map((g) => <section key={`${g.societa}${g.banca}`} className="pp-bk-gruppo" aria-label={g.banca}>
      <h4>{g.societa ? <Icona id="societa" size={22} /> : <Sigla v={g.conti[0]} />}{g.banca}</h4>
      <div className="pp-bk-lista">{g.conti.map((c) => <div key={c.id} className="pp-bk-riga">
        <button type="button" className="pp-bk-riga-apri" onClick={() => apri(c.id)}>
          <Tile id={c.societa ? 'societa' : 'conto'} />
          <span className="pp-bk-riga-testo"><strong>{c.nome}{g.societa ? ` · ${c.banca}` : ''}</strong>{c.iban ? <code>{ibanLeggibile(c.iban)}</code> : c.esterno_uid ? null : <em>IBAN da aggiungere</em>}{c.saldo != null && <span className="pp-bk-saldo-riga">{euro(c.saldo, c.saldo_valuta)}</span>}</span>
        </button>
        {c.iban && <button type="button" className="pp-bk-copia" onClick={() => copia(c.iban, mostra, 'IBAN copiato')} aria-label={`Copia IBAN ${c.nome}`}>Copia</button>}
      </div>)}</div>
    </section>)}
  </>;
}

function CartaVisiva({ v, numero, piccola = false }) {
  const s = statoScadenza(v.scadenza);
  return <div className={`pp-bk-carta c-${coloreDi(v)}${piccola ? ' piccola' : ''}`}>
    <div className="pp-bk-carta-su"><span>{v.banca}{!piccola && v.tipo_carta ? ` · ${v.tipo_carta}` : ''}</span><span className="pp-bk-chip" aria-hidden="true" /></div>
    <div className="pp-bk-carta-num">{numero ? numeroLeggibile(numero) : `•••• ${piccola ? '' : '•••• •••• '}${v.ultime4 || '••••'}`}</div>
    <div className="pp-bk-carta-giu">
      {!piccola && <span>Titolare<b>{v.intestatario || '—'}</b></span>}
      <span>{piccola ? v.nome : 'Scade'}<b className={s && s.stato !== 'ok' ? 'caldo' : ''}>{testoScadenza(v.scadenza) || '—'}</b></span>
      <span className="pp-bk-circuito">{v.circuito || ''}</span>
    </div>
  </div>;
}

/* ---------- campi: si salvano quando esci dal campo ---------- */
function Campo({ etichetta, valore, salva, tipo = 'text', lista, placeholder, mono = false, area = false }) {
  const [t, setT] = useState(valore ?? ''); const ultimo = useRef(valore ?? ''); const ora = useRef(t); ora.current = t;
  useEffect(() => { setT(valore ?? ''); ultimo.current = valore ?? ''; }, [valore]);
  const fine = () => {
    if (ora.current === ultimo.current) return;
    ultimo.current = ora.current;
    Promise.resolve(salva(ora.current)).then((r) => { if (r === false) { setT(valore ?? ''); ultimo.current = valore ?? ''; } });
  };
  useEffect(() => () => fine(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const props = { value: t, onChange: (e) => setT(e.target.value), onBlur: fine, placeholder, className: mono ? 'mono' : undefined, 'aria-label': etichetta };
  return <label className="pp-bk-campo">{etichetta}{area ? <textarea rows={3} {...props} /> : <input type={tipo} list={lista} autoComplete="off" {...props} />}</label>;
}

function Dato({ etichetta, valore, copiaValore, mostra, mono = false, azione }) {
  if (!valore) return null;
  return <div className="pp-bk-dato"><span className="pp-bk-dato-testo"><span>{etichetta}</span><strong className={mono ? 'mono' : ''}>{valore}</strong></span>
    {azione}<button type="button" className="pp-bk-copia" onClick={() => copia(copiaValore ?? valore, mostra, `${etichetta} copiato`)} aria-label={`Copia ${etichetta}`}>Copia</button></div>;
}

/* ---------- scheda di un conto o di una carta ---------- */
function Scheda({ v, voci, cambia, aggiorna, cassa, mostra, indietro, apri, archivia }) {
  const [modifica, setModifica] = useState(false), [chiedi, setChiedi] = useState(false), [codici, setCodici] = useState(null);
  useEffect(() => { if (!cassa.chiave) setCodici(null); }, [cassa.chiave]);
  const carta = v.tipo === 'carta';
  const conto = carta && v.conto_id ? voci.find((x) => x.id === v.conto_id) : null;
  const carteDelConto = carta ? [] : voci.filter((x) => x.tipo === 'carta' && x.conto_id === v.id);
  const it = datiIbanItaliano(v.iban) || {};
  const abi = v.abi || it.abi, cab = v.cab || it.cab, nconto = v.numero_conto || it.numero_conto;
  const numero = carta ? numeroCarta(valoreCodice(codici, ETICHETTA_NUMERO)) : '';
  const s = statoScadenza(v.scadenza);
  const tel = telefonoChiamabile(v.telefono), bl = telefonoChiamabile(v.blocco), ble = telefonoChiamabile(v.blocco_estero);
  const metti = (k) => (val) => cambia({ [k]: val });

  return <article className="pp-bk-scheda" aria-label={`${v.nome} ${v.banca}`}>
    <div className="pp-bk-scheda-barra">
      <button type="button" className="pp-bk-link" onClick={indietro}>‹ Banche</button>
      <button type="button" className="pp-bk-link forte" aria-pressed={modifica} onClick={() => setModifica(!modifica)}>{modifica ? 'Fatto' : 'Modifica'}</button>
    </div>

    {carta ? <>
      <CartaVisiva v={v} numero={numero} />
      {s && s.stato !== 'ok' && <div className={`pp-bk-avviso ${s.stato}`}><Icona id="scade" size={28} /><span><strong>{s.stato === 'scaduta' ? 'Carta scaduta' : `La carta ${s.quando}`}</strong><span>Controlla che sia arrivata la nuova e aggiorna la scadenza.</span></span></div>}
      {numero && <button type="button" className="pp-bottone pp-bk-largo" onClick={() => copia(testoPagamento(v, numero), mostra, 'Dati per pagare copiati')}>Copia dati per pagare online</button>}
    </> : <div className="pp-bk-conto">
      <div className="pp-bk-conto-testa"><Tile id={v.societa ? 'societa' : 'conto'} size={44} /><span className="pp-bk-riga-testo"><strong>{v.nome}</strong><span>{v.banca}{v.bic ? ` · BIC ${v.bic}` : ''}</span></span></div>
      {v.saldo != null && <div className="pp-bk-saldo"><span>Saldo {v.saldo_tipo === 'CLBD' || v.saldo_tipo === 'ITBD' ? 'contabile' : 'disponibile'}</span><strong>{euro(v.saldo, v.saldo_valuta)}</strong><small>{quandoAggiornato(v.saldo_al)}</small></div>}
      {v.iban ? <>
        <div className="pp-bk-iban" aria-label={`IBAN ${ibanLeggibile(v.iban)}`}>{ibanGruppi(v.iban).map((g, i) => <span key={i}>{g}</span>)}</div>
        {!ibanValido(v.iban) && <p className="pp-bk-attenzione">Il controllo dell'IBAN non torna: ricontrolla le cifre.</p>}
        <div className="pp-bk-due">
          <button type="button" className="pp-bottone" onClick={() => copia(ibanPulito(v.iban), mostra, 'IBAN copiato')}>Copia IBAN</button>
          <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => copia(testoBonifico(v), mostra, 'Coordinate per bonifico copiate')}>Per bonifico</button>
        </div>
      </> : <p className="pp-bk-aiuto">Nessun IBAN: tocca «Modifica».</p>}
    </div>}

    {modifica ? <section className="pp-bk-box pp-bk-modifica">
      <div className="pp-bk-due">
        <Campo etichetta="Banca" valore={v.banca} salva={metti('banca')} lista="bk-banche" />
        <Campo etichetta={carta ? 'Nome della carta' : 'Nome del conto'} valore={v.nome} salva={metti('nome')} />
      </div>
      <datalist id="bk-banche">{[...new Set(voci.map((x) => x.banca))].map((b) => <option key={b} value={b} />)}</datalist>
      <Campo etichetta={carta ? 'Titolare' : 'Intestatario'} valore={v.intestatario} salva={metti('intestatario')} />
      {carta ? <>
        <div className="pp-bk-campo"><span>Tipo</span><div className="pp-bk-chips">{TIPI_CARTA.map(([k, n]) => <button key={k} type="button" aria-pressed={v.tipo_carta === k} onClick={() => cambia({ tipo_carta: v.tipo_carta === k ? null : k })}>{n}</button>)}</div></div>
        <div className="pp-bk-due">
          <Campo etichetta="Circuito" valore={v.circuito} salva={metti('circuito')} lista="bk-circuiti" />
          <Campo etichetta="Scadenza (MM/AA)" valore={testoScadenza(v.scadenza)} salva={metti('scadenza')} placeholder="01/27" mono />
        </div>
        <datalist id="bk-circuiti">{CIRCUITI.map((c) => <option key={c} value={c} />)}</datalist>
        <div className="pp-bk-due">
          <Campo etichetta="Ultime 4 cifre" valore={v.ultime4} salva={metti('ultime4')} placeholder="4821" mono />
          <Campo etichetta="Plafond" valore={v.plafond} salva={metti('plafond')} placeholder="3.000 € al mese" />
        </div>
        <label className="pp-bk-campo">Addebito sul conto<select value={v.conto_id || ''} onChange={(e) => cambia({ conto_id: e.target.value || null })}>
          <option value="">Nessuno</option>{voci.filter((x) => x.tipo === 'conto').map((x) => <option key={x.id} value={x.id}>{x.banca} · {x.nome}</option>)}
        </select></label>
        <div className="pp-bk-due">
          <Campo etichetta="Numero per bloccarla" valore={v.blocco} salva={metti('blocco')} tipo="tel" mono />
          <Campo etichetta="Blocco dall'estero" valore={v.blocco_estero} salva={metti('blocco_estero')} tipo="tel" mono />
        </div>
        <div className="pp-bk-campo"><span>Colore</span><div className="pp-bk-colori">{COLORI.map((c) => <button key={c} type="button" className={`c-${c}`} aria-label={c} aria-pressed={coloreDi(v) === c} onClick={() => cambia({ colore: c })} />)}</div></div>
      </> : <>
        <Campo etichetta="IBAN" valore={v.iban ? ibanLeggibile(v.iban) : ''} salva={metti('iban')} placeholder="IT60 X054 2811 1010 0000 0123 456" mono />
        <div className="pp-bk-due">
          <Campo etichetta="BIC / SWIFT" valore={v.bic} salva={metti('bic')} mono />
          <Campo etichetta="Telefono banca o gestore" valore={v.telefono} salva={metti('telefono')} tipo="tel" />
        </div>
        <div className="pp-bk-due">
          <Campo etichetta="Filiale" valore={v.filiale} salva={metti('filiale')} />
          <Campo etichetta="Gestore" valore={v.gestore} salva={metti('gestore')} />
        </div>
        <label className="pp-bk-spunta"><input type="checkbox" checked={Boolean(v.societa)} onChange={(e) => cambia({ societa: e.target.checked })} />Conto di una società (l'intestatario è la società)</label>
      </>}
      <Campo etichetta="Note" valore={v.note} salva={metti('note')} area />
    </section> : <>
      <section className="pp-bk-box">
        {carta ? <>
          <Dato etichetta="Titolare" valore={v.intestatario} copiaValore={(v.intestatario || '').toUpperCase()} mostra={mostra} />
          <Dato etichetta="Scadenza" valore={testoScadenza(v.scadenza)} mostra={mostra} mono />
          {(v.tipo_carta || v.circuito) && <div className="pp-bk-dato"><span className="pp-bk-dato-testo"><span>Tipo</span><strong>{[TIPI_CARTA.find(([k]) => k === v.tipo_carta)?.[1], v.circuito].filter(Boolean).join(' · ')}</strong></span></div>}
          {conto && <div className="pp-bk-dato"><span className="pp-bk-dato-testo"><span>Addebito su</span><strong>{conto.banca} · {conto.nome}</strong></span>
            <button type="button" className="pp-bk-link" onClick={() => apri(conto.id)}>Apri</button>
            {conto.iban && <button type="button" className="pp-bk-copia" onClick={() => copia(conto.iban, mostra, 'IBAN copiato')}>IBAN</button>}</div>}
          <Dato etichetta="Plafond" valore={v.plafond} mostra={mostra} />
        </> : <>
          <Dato etichetta="Intestatario" valore={v.intestatario} mostra={mostra} />
          <Dato etichetta="IBAN" valore={v.iban && ibanLeggibile(v.iban)} copiaValore={v.iban} mostra={mostra} mono />
          <Dato etichetta="BIC / SWIFT" valore={v.bic} mostra={mostra} mono />
          <Dato etichetta="ABI" valore={abi} mostra={mostra} mono />
          <Dato etichetta="CAB" valore={cab} mostra={mostra} mono />
          <Dato etichetta="Numero conto" valore={nconto} mostra={mostra} mono />
          <Dato etichetta="Filiale" valore={v.filiale} mostra={mostra} />
          <Dato etichetta="Gestore" valore={v.gestore} mostra={mostra} />
          <Dato etichetta="Telefono" valore={v.telefono} copiaValore={tel} mostra={mostra} azione={tel && <a className="pp-bk-link" href={`tel:${tel}`}>Chiama</a>} />
        </>}
        {!carta && !v.intestatario && !v.bic && !v.filiale && !v.gestore && !v.telefono && <p className="pp-bk-aiuto">Tocca «Modifica» per aggiungere intestatario, BIC, filiale e gestore.</p>}
      </section>
      {carta && (bl || ble) && <section className="pp-bk-box pp-bk-blocca">
        {bl && <div className="pp-bk-dato"><Icona id="blocca" /><span className="pp-bk-dato-testo"><span>Blocco carta · 24 ore</span><strong className="mono">{v.blocco}</strong></span><a className="pp-bk-chiama" href={`tel:${bl}`}>Chiama</a></div>}
        {ble && <div className="pp-bk-dato"><Icona id="blocca" /><span className="pp-bk-dato-testo"><span>Dall'estero</span><strong className="mono">{v.blocco_estero}</strong></span><a className="pp-bk-chiama" href={`tel:${ble}`}>Chiama</a></div>}
      </section>}
      {carta && !bl && !ble && <p className="pp-bk-aiuto">Aggiungi il numero per bloccare la carta (Modifica): ti serve quando la perdi.</p>}
    </>}

    <Cassaforte v={v} cassa={cassa} mostra={mostra} codici={codici} setCodici={setCodici} aggiorna={aggiorna} />

    {!carta && carteDelConto.length > 0 && <section className="pp-bk-sez"><h4>Carte di questo conto</h4>
      <div className="pp-bk-lista">{carteDelConto.map((c) => <div key={c.id} className="pp-bk-riga"><button type="button" className="pp-bk-riga-apri" onClick={() => apri(c.id)}><Tile id="carta" /><span className="pp-bk-riga-testo"><strong>{c.nome}{c.ultime4 ? ` · •••• ${c.ultime4}` : ''}</strong><code>scade {testoScadenza(c.scadenza) || '—'}</code></span></button></div>)}</div>
    </section>}
    {!carta && v.esterno_uid && <Movimenti v={v} />}
    {!modifica && v.note && <section className="pp-bk-sez"><h4>Note</h4><p className="pp-bk-note">{v.note}</p></section>}

    <div className="pp-bk-riga-bottoni">
      {!chiedi && <button type="button" className="pp-md-archivia" onClick={() => setChiedi(true)}>Archivia</button>}
    </div>
    {chiedi && <Conferma testo={`Archiviare «${v.nome}»? Sparisce da Banche ma resta salvato.`} etichetta="Archivia" onSi={archivia} onNo={() => setChiedi(false)} />}
  </article>;
}

/* ---------- la Cassaforte di una voce ---------- */
function Cassaforte({ v, cassa, mostra, codici, setCodici, aggiorna }) {
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [capito, setCapito] = useState(false), [errore, setErrore] = useState(''), [lavoro, setLavoro] = useState(false);
  const [modifica, setModifica] = useState(null), [svelati, setSvelati] = useState({}), [impostazioni, setImpostazioni] = useState(false);
  const titolo = 'Cassaforte';
  useEffect(() => {
    let vivo = true; setErrore('');
    if (cassa.chiave && !codici) leggiCodici(cassa.chiave, v).then((c) => { if (vivo) setCodici(c); }).catch((e) => { if (vivo) setErrore(e.message); });
    if (!cassa.chiave) { setModifica(null); setSvelati({}); setImpostazioni(false); }
    return () => { vivo = false; };
  }, [cassa.chiave, v.cassaforte]); // eslint-disable-line react-hooks/exhaustive-deps
  const fai = async (fn) => { setLavoro(true); setErrore(''); try { await fn(); setPw(''); setPw2(''); } catch (e) { setErrore(e.message); } finally { setLavoro(false); } };

  if (cassa.valore === undefined) return <section className="pp-bk-cassa"><div className="pp-bk-cassa-testa"><Icona id="password" size={24} /><strong>{titolo}</strong></div><p className="pp-bk-aiuto pp-bk-pad">Carico…</p></section>;
  if (!cassa.chiave) {
    const nuova = cassa.valore === null;
    const ok = nuova ? pw.length >= MINIMO && pw === pw2 && capito : pw.length >= MINIMO;
    return <section className="pp-bk-cassa">
      <div className="pp-bk-cassa-testa"><Icona id="password" size={24} /><strong>{titolo}</strong><small>{v.cassaforte ? 'Codici salvati' : 'Vuota'}</small></div>
      <form className="pp-bk-chiusa" onSubmit={(e) => { e.preventDefault(); if (ok && !lavoro) fai(() => (nuova ? cassa.crea(pw) : cassa.apri(pw))); }}>
        {nuova ? <>
          <p>Scegli la password della Cassaforte (almeno {MINIMO} caratteri). Cifra sul telefono numero intero, CVV, PIN e codici di accesso: nel database arriva solo testo illeggibile. È una sola per tutte le banche.</p>
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password della Cassaforte" aria-label="Nuova password della Cassaforte" />
          <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Ripeti la password" aria-label="Ripeti la password" />
          {pw2 && pw !== pw2 && <p className="pp-bk-attenzione">Le due password non sono uguali.</p>}
          <label className="pp-bk-spunta"><input type="checkbox" checked={capito} onChange={(e) => setCapito(e.target.checked)} />Ho capito: se la dimentico i codici sono persi, nessuno li può recuperare.</label>
          <button type="submit" className="pp-bottone pp-bk-largo" disabled={!ok || lavoro}>{lavoro ? 'Preparo…' : 'Crea la Cassaforte'}</button>
        </> : <>
          <p>{v.cassaforte ? 'Inserisci la password della Cassaforte per vedere e copiare i codici.' : 'Apri la Cassaforte per aggiungere numero intero, CVV, PIN e codici di accesso.'}</p>
          <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password della Cassaforte" aria-label="Password della Cassaforte" />
          <button type="submit" className="pp-bottone pp-bk-largo" disabled={!ok || lavoro}>{lavoro ? 'Apro…' : 'Apri'}</button>
          {cassa.valore?.impronte?.length > 0 && improntaDisponibile() && <button type="button" className="pp-bottone pp-bottone-chiaro pp-bk-largo" disabled={lavoro} onClick={() => fai(cassa.apriImpronta)}>Apri con l'impronta</button>}
        </>}
        {errore && <p className="pp-bk-attenzione" role="alert">{errore}</p>}
      </form>
    </section>;
  }

  const campi = codici?.campi || [];
  const salva = () => fai(async () => {
    const { riga, codici: nuovi } = await salvaCodici(archivioDb, cassa.chiave, v, modifica);
    aggiorna({ cassaforte: riga.cassaforte, ultime4: riga.ultime4 }); setCodici(nuovi); setModifica(null); mostra?.('Codici salvati e cifrati');
  });
  return <section className="pp-bk-cassa aperta">
    <div className="pp-bk-cassa-testa"><Icona id="password" size={24} /><strong>{titolo}</strong>
      <span className="pp-bk-timer" aria-label={`Si chiude tra ${cassa.resta} secondi`}>{Math.floor(cassa.resta / 60)}:{String(cassa.resta % 60).padStart(2, '0')}</span>
      <button type="button" className="pp-bk-link" aria-pressed={impostazioni} onClick={() => setImpostazioni(!impostazioni)}>Impostazioni</button>
      <button type="button" className="pp-bk-link" onClick={cassa.chiudi}>Chiudi</button></div>
    {impostazioni && <ImpostazioniCassaforte cassa={cassa} mostra={mostra} />}
    {errore && <p className="pp-bk-attenzione pp-bk-pad" role="alert">{errore}</p>}
    {!codici && !errore && <p className="pp-bk-aiuto pp-bk-pad">Apro…</p>}
    {codici && !modifica && <>
      {campi.map((c, i) => { const visto = !c.coperto || svelati[i]; return <div key={i} className="pp-bk-dato pp-bk-codice">
        <span className="pp-bk-dato-testo"><span>{c.etichetta}</span><strong className="mono">{visto ? (c.etichetta === ETICHETTA_NUMERO ? numeroLeggibile(c.valore) : c.valore) : '•'.repeat(Math.min(10, Math.max(4, c.valore.length)))}</strong></span>
        {c.coperto && <button type="button" className="pp-bk-occhio" aria-pressed={Boolean(svelati[i])} aria-label={`${svelati[i] ? 'Nascondi' : 'Mostra'} ${c.etichetta}`} onClick={() => setSvelati({ ...svelati, [i]: !svelati[i] })}>{svelati[i] ? 'Nascondi' : 'Mostra'}</button>}
        <button type="button" className="pp-bk-copia" onClick={() => copia(c.etichetta === ETICHETTA_NUMERO ? numeroCarta(c.valore) : c.valore, mostra, `${c.etichetta} copiato`)} aria-label={`Copia ${c.etichetta}`}>Copia</button>
      </div>; })}
      {!campi.length && <p className="pp-bk-aiuto pp-bk-pad">Nessun codice salvato.</p>}
      <div className="pp-bk-pad"><button type="button" className="pp-bottone pp-bottone-chiaro pp-bk-largo" onClick={() => setModifica(campiDaModificare(v.tipo, codici))}>{campi.length ? 'Modifica codici' : 'Aggiungi i codici'}</button></div>
    </>}
    {modifica && <div className="pp-bk-pad pp-bk-modifica-codici">
      {modifica.map((c, i) => <div key={i} className="pp-bk-codice-mod">
        <input className="etichetta" value={c.etichetta} onChange={(e) => setModifica(modifica.map((x, j) => (j === i ? { ...x, etichetta: e.target.value } : x)))} aria-label={`Nome del codice ${i + 1}`} />
        <input className="mono" type={c.coperto && !svelati[`m${i}`] ? 'password' : 'text'} autoComplete="off" value={c.valore} onChange={(e) => setModifica(modifica.map((x, j) => (j === i ? { ...x, valore: e.target.value } : x)))} aria-label={c.etichetta || `Codice ${i + 1}`} />
        <label className="pp-bk-spunta piccola"><input type="checkbox" checked={c.coperto} onChange={(e) => setModifica(modifica.map((x, j) => (j === i ? { ...x, coperto: e.target.checked } : x)))} />Coperto</label>
        <button type="button" className="pp-md-x" aria-label={`Togli ${c.etichetta || 'codice'}`} onClick={() => setModifica(modifica.filter((_, j) => j !== i))}>✕</button>
      </div>)}
      <button type="button" className="pp-md-piu" onClick={() => setModifica([...modifica, { etichetta: '', valore: '', coperto: false }])}>+ Altro codice</button>
      <p className="pp-bk-aiuto">I campi vuoti non si salvano. «Coperto» = resta nascosto anche a Cassaforte aperta.</p>
      <div className="pp-bk-riga-bottoni"><button type="button" className="pp-bottone" disabled={lavoro} onClick={salva}>{lavoro ? 'Cifro…' : 'Salva codici'}</button><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => setModifica(null)}>Annulla</button></div>
    </div>}
  </section>;
}

/* ---------- impostazioni della Cassaforte: impronta e password ---------- */
function ImpostazioniCassaforte({ cassa, mostra }) {
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [nome, setNome] = useState('Questo telefono'), [errore, setErrore] = useState(''), [lavoro, setLavoro] = useState(false);
  const impronte = cassa.valore?.impronte || [];
  const fai = async (fn, ok) => { setLavoro(true); setErrore(''); try { await fn(); mostra?.(ok); setPw(''); setPw2(''); } catch (e) { setErrore(e?.name === 'NotAllowedError' ? 'Impronta annullata.' : e.message); } finally { setLavoro(false); } };
  return <div className="pp-bk-pad pp-bk-impostazioni">
    <h5>Apri con l'impronta</h5>
    {impronte.map((x) => <div key={x.id} className="pp-bk-dato"><span className="pp-bk-dato-testo"><span>Attiva dal {new Date(x.creata_il).toLocaleDateString('it-IT')}</span><strong>{x.nome}</strong></span>
      <button type="button" className="pp-bk-link" disabled={lavoro} onClick={() => fai(() => cassa.togliImpronta(x.id), 'Impronta tolta')}>Togli</button></div>)}
    {improntaDisponibile() ? <div className="pp-bk-riga-campi">
      <input value={nome} onChange={(e) => setNome(e.target.value)} aria-label="Nome del telefono" />
      <button type="button" className="pp-bottone" disabled={lavoro} onClick={() => fai(() => cassa.attivaImpronta(nome), 'Impronta attivata')}>Attiva su questo telefono</button>
    </div> : <p className="pp-bk-aiuto">Questo browser non permette l'impronta: usa la password.</p>}
    <p className="pp-bk-aiuto">Il telefono chiede impronta, volto o PIN e solo allora apre la Cassaforte. La password resta valida.</p>
    <h5>Cambia la password</h5>
    <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={`Nuova password (almeno ${MINIMO} caratteri)`} aria-label="Nuova password" />
    <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Ripeti la nuova password" aria-label="Ripeti la nuova password" />
    {pw2 && pw !== pw2 && <p className="pp-bk-attenzione">Le due password non sono uguali.</p>}
    <button type="button" className="pp-bottone pp-bottone-chiaro pp-bk-largo" disabled={lavoro || pw.length < MINIMO || pw !== pw2} onClick={() => fai(() => cassa.cambiaPassword(pw), 'Password della Cassaforte cambiata')}>Cambia password</button>
    {errore && <p className="pp-bk-attenzione" role="alert">{errore}</p>}
  </div>;
}

/* ---------- movimenti letti dalla banca (o da SumUp) ---------- */
function Movimenti({ v }) {
  const [mov, setMov] = useState(null), [q, setQ] = useState('');
  useEffect(() => { let vivo = true; caricaMovimenti(archivioDb, v.id).then((m) => { if (vivo) setMov(m); }).catch(() => { if (vivo) setMov([]); }); return () => { vivo = false; }; }, [v.id, v.saldo_al]);
  const t = q.toLowerCase().trim();
  const visibili = (mov || []).filter((m) => !t || `${m.descrizione || ''} ${m.controparte || ''} ${m.importo}`.toLowerCase().includes(t));
  return <section className="pp-bk-sez" aria-label="Movimenti">
    <h4>Movimenti{mov ? ` · ultimi ${mov.length}` : ''}</h4>
    {mov?.length > 5 && <input className="pp-md-cerca" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca nei movimenti" aria-label="Cerca nei movimenti" />}
    {!mov ? <p className="pp-bk-aiuto">Carico…</p> : !mov.length ? <p className="pp-bk-aiuto">Nessun movimento ancora: arrivano con il prossimo aggiornamento.</p>
      : perGiorno(visibili).map((g) => <div key={g.data} className="pp-bk-giorno">
        <h5>{new Date(`${g.data}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: g.data.slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' })}</h5>
        <div className="pp-bk-lista">{g.voci.map((m) => <div key={m.id} className="pp-bk-mov">
          <span className="pp-bk-riga-testo"><strong>{m.controparte || m.descrizione || 'Movimento'}</strong>{m.controparte && m.descrizione && <span>{m.descrizione}</span>}
            {(m.commissione != null || m.accredito_il) && <span>{[m.commissione != null && `commissione ${euro(m.commissione, m.valuta)}`, m.accredito_il && `accredito il ${new Date(`${m.accredito_il}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}`].filter(Boolean).join(' · ')}</span>}</span>
          <span className={`pp-bk-importo${Number(m.importo) < 0 ? ' uscita' : ''}`}>{Number(m.importo) > 0 ? '+' : ''}{euro(m.importo, m.valuta)}</span>
        </div>)}</div>
      </div>)}
  </section>;
}

/* ---------- collegamenti: banche (Enable Banking) e SumUp ---------- */
function Collegamenti({ indietro, mostra, ricarica }) {
  const [st, setSt] = useState(null), [errore, setErrore] = useState(''), [lavoro, setLavoro] = useState(''), [scegli, setScegli] = useState(null), [togli, setTogli] = useState(null);
  const fai = async (chi, fn) => { setLavoro(chi); setErrore(''); try { return await fn(await tokenSessione()); } catch (e) { setErrore(e.message); return undefined; } finally { setLavoro(''); } };
  const leggi = (token) => chiedi('stato', {}, { token }).then(setSt);
  useEffect(() => { fai('stato', leggi); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const aggiornaOra = () => fai('aggiorna', async (t) => {
    const r = await chiedi('aggiorna', {}, { token: t }); const ko = r.esiti.filter((x) => x.errore);
    mostra?.(ko.length ? `Aggiornato, ma ${ko.length === 1 ? '1 collegamento ha' : `${ko.length} collegamenti hanno`} un errore` : 'Saldi e movimenti aggiornati');
    await leggi(t); ricarica();
  });
  const elenco = (tipo) => fai(`banche-${tipo}`, async (t) => { const r = await chiedi('banche', { paese: 'IT', tipo }, { token: t }); setScegli({ tipo, lista: r.banche, q: '' }); });
  const collega = (nome, paese, tipo) => fai(`collega-${nome}`, async (t) => { const r = await chiedi('collega', { banca: nome, paese, tipo, ritorno: indirizzoRitorno() }, { token: t }); window.location.assign(r.url); });
  const sumup = () => fai('sumup', async (t) => { const r = await chiedi('sumup', {}, { token: t }); mostra?.(`SumUp collegato: ${r.esiti[0]?.movimenti ?? 0} incassi letti`); await leggi(t); ricarica(); });
  const scollega = (c) => fai(`scollega-${c.id}`, async (t) => { await chiedi('scollega', { id: c.id }, { token: t }); setTogli(null); mostra?.('Scollegata: i movimenti già letti restano'); await leggi(t); });
  const attivi = (st?.collegamenti || []).filter((c) => c.stato !== 'revocato');
  const sumupAttivo = attivi.some((c) => c.fornitore === 'sumup');
  return <article className="pp-bk-scheda" aria-label="Collegamenti">
    <div className="pp-bk-scheda-barra"><button type="button" className="pp-bk-link" onClick={indietro}>‹ Banche</button>
      {attivi.length > 0 && <button type="button" className="pp-bk-link forte" disabled={Boolean(lavoro)} onClick={aggiornaOra}>{lavoro === 'aggiorna' ? 'Aggiorno…' : 'Aggiorna ora'}</button>}</div>
    <div className="pp-bk-avviso blu"><Icona id="collega" size={28} /><span><strong>Sola lettura</strong><span>Saldo e movimenti arrivano da soli ogni mattina. Da qui non si può fare nessun pagamento; le credenziali della banca non passano mai da Poliedron.</span></span></div>
    {errore && <p className="pp-bk-attenzione" role="alert">{errore}</p>}
    {!st ? <p className="pp-bk-aiuto">{lavoro ? 'Carico…' : ''}</p> : <>
      {attivi.length > 0 && <div className="pp-bk-lista">{attivi.map((c) => <div key={c.id} className="pp-bk-riga pp-bk-coll">
        <span className="pp-bk-riga-apri" style={{ cursor: 'default' }}><Sigla v={{ banca: c.banca }} />
          <span className="pp-bk-riga-testo"><strong>{c.banca}{c.tipo_cliente === 'business' && c.fornitore !== 'sumup' ? ' · azienda' : ''}</strong>
            <span className={`pp-bk-pill ${c.stato}`}>{testoCollegamento(c)}</span>
            <span>{quandoAggiornato(c.ultimo_aggiornamento)}</span>
            {c.ultimo_errore && c.stato !== 'attivo' && <em>{c.ultimo_errore.slice(0, 160)}</em>}</span></span>
        <span className="pp-bk-coll-azioni">
          {daRinnovare(c) && <button type="button" className="pp-bk-copia" disabled={Boolean(lavoro)} onClick={() => collega(c.banca, c.paese, c.tipo_cliente)}>Rinnova</button>}
          {c.stato === 'errore' && c.fornitore === 'enable_banking' && !daRinnovare(c) && <button type="button" className="pp-bk-copia" disabled={Boolean(lavoro)} onClick={() => collega(c.banca, c.paese, c.tipo_cliente)}>Ricollega</button>}
          <button type="button" className="pp-bk-link" onClick={() => setTogli(c)}>Scollega</button>
        </span>
      </div>)}</div>}
      {togli && <Conferma testo={`Scollegare ${togli.banca}? Il consenso si chiude; saldo e movimenti già letti restano.`} etichetta="Scollega" onSi={() => scollega(togli)} onNo={() => setTogli(null)} />}

      <section className="pp-bk-box pp-bk-modifica">
        <h5 className="pp-bk-titoletto">Collega una banca</h5>
        {st.enable ? <>
          <p className="pp-bk-aiuto">Scegli la banca: si apre la sua pagina, entri con le tue credenziali e confermi per 180 giorni. Revolut, N26 e Wise si confermano nella loro app.</p>
          <div className="pp-bk-due">
            <button type="button" className="pp-bottone" disabled={Boolean(lavoro)} onClick={() => elenco('personal')}>{lavoro === 'banche-personal' ? 'Carico…' : 'Conto personale'}</button>
            <button type="button" className="pp-bottone pp-bottone-chiaro" disabled={Boolean(lavoro)} onClick={() => elenco('business')}>{lavoro === 'banche-business' ? 'Carico…' : 'Conto aziendale'}</button>
          </div>
          {scegli && <div className="pp-bk-scegli">
            <input className="pp-md-cerca" type="search" autoFocus value={scegli.q} onChange={(e) => setScegli({ ...scegli, q: e.target.value })} placeholder="Cerca: Intesa, Fineco, Revolut, N26, Wise…" aria-label="Cerca la banca" />
            <div className="pp-bk-lista">{filtraBanche(scegli.lista, scegli.q).slice(0, 40).map((b) => <button key={`${b.nome}-${b.paese}`} type="button" className="pp-bk-riga pp-bk-riga-apri" disabled={Boolean(lavoro)} onClick={() => collega(b.nome, b.paese, scegli.tipo)}>
              <Sigla v={{ banca: b.nome }} /><span className="pp-bk-riga-testo"><strong>{b.nome}</strong><span>{lavoro === `collega-${b.nome}` ? 'Apro la banca…' : b.paese}</span></span></button>)}</div>
            {!filtraBanche(scegli.lista, scegli.q).length && <p className="pp-bk-aiuto">Nessuna banca con «{scegli.q}».</p>}
          </div>}
        </> : <p className="pp-bk-aiuto">Enable Banking non è ancora configurato: servono l'id dell'applicazione e il file .pem nei segreti delle funzioni (ENABLE_BANKING_APP_ID, ENABLE_BANKING_KEY).</p>}
      </section>

      <section className="pp-bk-box pp-bk-modifica">
        <h5 className="pp-bk-titoletto">SumUp · incassi del POS</h5>
        {st.sumup ? sumupAttivo ? <p className="pp-bk-aiuto">Collegato: incassi, commissioni e date di accredito arrivano ogni mattina nel conto «SumUp · Incassi POS».</p>
          : <button type="button" className="pp-bottone" disabled={Boolean(lavoro)} onClick={sumup}>{lavoro === 'sumup' ? 'Collego…' : 'Collega SumUp'}</button>
          : <p className="pp-bk-aiuto">SumUp non è ancora configurato: serve la chiave API di SumUp nei segreti delle funzioni (SUMUP_API_KEY).</p>}
      </section>
    </>}
  </article>;
}

/* ---------- nuovo conto o nuova carta ---------- */
function Nuova({ tipo: iniziale, voci, chiudi, salva }) {
  const [tipo, setTipo] = useState(iniziale);
  const [v, setV] = useState({ banca: '', nome: '', intestatario: '', iban: '', bic: '', societa: false, tipo_carta: 'credito', circuito: '', ultime4: '', scadenza: '', conto_id: '' });
  const [errore, setErrore] = useState('');
  const metti = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const carta = tipo === 'carta';
  const ok = v.banca.trim() && v.nome.trim();
  const invia = (e) => {
    e.preventDefault(); if (!ok) return; setErrore('');
    const base = { tipo, banca: v.banca, nome: v.nome, intestatario: v.intestatario };
    const dati = carta ? { ...base, tipo_carta: v.tipo_carta, circuito: v.circuito, ultime4: v.ultime4, scadenza: v.scadenza, conto_id: v.conto_id || null } : { ...base, iban: v.iban, bic: v.bic, societa: v.societa };
    try { salva(dati); } catch (err) { setErrore(err.message); }
  };
  return <form className="pp-bk-form" onSubmit={invia}>
    <div className="pp-bk-form-testa"><button type="button" className="pp-bk-link" onClick={chiudi}>Annulla</button><strong>{carta ? 'Nuova carta' : 'Nuovo conto'}</strong><button type="submit" className="pp-bk-link forte" disabled={!ok}>Salva</button></div>
    <div className="pp-bk-tab" role="tablist" aria-label="Tipo">
      <button type="button" role="tab" aria-selected={!carta} onClick={() => setTipo('conto')}><Icona id="conto" size={20} />Conto</button>
      <button type="button" role="tab" aria-selected={carta} onClick={() => setTipo('carta')}><Icona id="carta" size={20} />Carta</button>
    </div>
    <div className="pp-bk-due">
      <label className="pp-bk-campo">Banca<input list="bk-banche-n" value={v.banca} onChange={metti('banca')} placeholder="Es. Intesa Sanpaolo" autoFocus /></label>
      <label className="pp-bk-campo">{carta ? 'Nome della carta' : 'Nome del conto'}<input value={v.nome} onChange={metti('nome')} placeholder={carta ? 'Es. Mastercard, Bancomat' : 'Es. Conto personale'} /></label>
    </div>
    <datalist id="bk-banche-n">{[...new Set(voci.map((x) => x.banca))].map((b) => <option key={b} value={b} />)}</datalist>
    <label className="pp-bk-campo">{carta ? 'Titolare' : 'Intestatario'}<input value={v.intestatario} onChange={metti('intestatario')} /></label>
    {carta ? <>
      <div className="pp-bk-campo"><span>Tipo</span><div className="pp-bk-chips">{TIPI_CARTA.map(([k, n]) => <button key={k} type="button" aria-pressed={v.tipo_carta === k} onClick={() => setV({ ...v, tipo_carta: k })}>{n}</button>)}</div></div>
      <div className="pp-bk-due">
        <label className="pp-bk-campo">Circuito<input list="bk-circuiti-n" value={v.circuito} onChange={metti('circuito')} /></label>
        <label className="pp-bk-campo">Scadenza (MM/AA)<input className="mono" inputMode="numeric" value={v.scadenza} onChange={metti('scadenza')} placeholder="01/27" /></label>
      </div>
      <datalist id="bk-circuiti-n">{CIRCUITI.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="pp-bk-due">
        <label className="pp-bk-campo">Ultime 4 cifre<input className="mono" inputMode="numeric" maxLength={4} value={v.ultime4} onChange={metti('ultime4')} placeholder="4821" /></label>
        <label className="pp-bk-campo">Addebito sul conto<select value={v.conto_id} onChange={metti('conto_id')}><option value="">Nessuno</option>{voci.filter((x) => x.tipo === 'conto').map((x) => <option key={x.id} value={x.id}>{x.banca} · {x.nome}</option>)}</select></label>
      </div>
    </> : <>
      <label className="pp-bk-campo">IBAN<input className="mono" value={v.iban} onChange={metti('iban')} placeholder="IT60 X054 2811 1010 0000 0123 456" autoCapitalize="characters" /></label>
      {v.iban.trim() && !ibanValido(v.iban) && <p className="pp-bk-attenzione">Il controllo dell'IBAN non torna: ricontrolla (si può salvare lo stesso).</p>}
      <label className="pp-bk-campo">BIC / SWIFT<input className="mono" value={v.bic} onChange={metti('bic')} autoCapitalize="characters" /></label>
      <label className="pp-bk-spunta"><input type="checkbox" checked={v.societa} onChange={(e) => setV({ ...v, societa: e.target.checked })} />Conto di una società</label>
    </>}
    <p className="pp-bk-aiuto">{carta ? 'Numero intero, CVV e PIN si mettono dopo, nella Cassaforte della carta.' : 'Filiale, gestore e codici di accesso si aggiungono dopo, dalla scheda.'}</p>
    {errore && <p className="pp-bk-attenzione" role="alert">{errore}</p>}
    <button type="submit" className="pp-bottone" disabled={!ok}>{carta ? 'Salva carta' : 'Salva conto'}</button>
  </form>;
}
