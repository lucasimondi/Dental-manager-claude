// BIMBE-CASA (PO 2026-12-10: "Usa la ui pro max e fammi il resto, anche grafica pro e molto fluido e con pochi
// passaggi"; mockup «Bimbe nell'agenda», tavole 6–11). L'app Bimbe diventa l'app della famiglia, con cinque schede in
// basso: Oggi (saluto, bimbe, scuola, la giornata, riepiloghi), Agenda (griglia con le ore: giorno, settimana, mese), Spese (saldo Luca–mamma,
// Pareggia), Salute (in arrivo, visite), Documenti (scadenze). Le schede delle bimbe (dati, orario, password,
// contatti) si aprono toccando una bimba. Ogni aggiunta è un solo foglio dal basso, già compilato dove si può.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ADULTI, campiConSimbolo, campiNuovoDocumento, CHIAVE_CHI, chiSonoQui, coloreDiAltre, COLORI_BIMBE, DIVISIONI, documentiDi, euro, giorniTra,
  impegniAdulti, lunediDi, nascondiNumero, nomeAdulto, oggiIso, pagatiNelMese, piuGiorni, ricordaChi, rigaPareggio, rigaSpesa, saldo, schedaFamiglia,
  SIMBOLI, simboloDi, soloBimbe, speseDi, statoScadenza, testoDivisione, testoSaldo, traQuanto, visiteDi, VOCI_SALUTE,
} from '../lib/bimbeFamiglia.js';
import {
  aggiungiImpegno, cambiaImpegno, coloreBimba, idImpegno, impegniBimbe, leggiOrario, lezioniDel, primoNome, TIPI_IMPEGNO, titoloImpegno, togliImpegno,
} from '../lib/bimbeScuola.js';
import { scadenzeDi } from '../lib/mieCose.js';
import { Conferma } from '../ui.jsx';
import { DettaglioImpegno, NuovoImpegno, Pallino, RigaImpegno } from './BimbeScuola.jsx';
import { IconaSimbolo } from './SimboliBimbe.jsx';
import './bimbe.css';

const CHIAVE_TAB = 'poliedra_bimbe_tab';
const TAB = [['oggi', 'Oggi'], ['agenda', 'Agenda'], ['spese', 'Spese'], ['salute', 'Salute'], ['documenti', 'Documenti']];
const lunga = (iso, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(`${iso}T12:00:00`).toLocaleDateString('it-IT', o);
const maiuscola = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const nomeMese = (m) => maiuscola(new Date(`${m}-15T12:00:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }));
const meseDopo = (m, n) => { const d = new Date(`${m}-15T12:00:00`); d.setMonth(d.getMonth() + n); return d.toLocaleDateString('sv-SE').slice(0, 7); };

function Icona({ nome, size = 22 }) {
  const p = {
    oggi: <><path d="M4 11.5 12 5l8 6.5" /><path d="M6.5 10v8.5h11V10" /><path d="M10 18.5v-4.5h4v4.5" /></>,
    agenda: <><rect x="4" y="5.5" width="16" height="14" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
    spese: <><path d="M4.5 8.5h15v10h-15z" /><path d="M4.5 8.5 7 5h10l2.5 3.5" /><circle cx="12" cy="13.5" r="2" /></>,
    salute: <><path d="M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.1c0 5.1-7 9.4-7 9.4z" /><path d="M9.5 12.5h5M12 10v5" /></>,
    documenti: <><rect x="4" y="6" width="16" height="12" rx="2.5" /><circle cx="9" cy="11.5" r="2" /><path d="M6.5 15.5c.6-1.3 1.5-2 2.5-2s1.9.7 2.5 2M14 10.5h3.5M14 13.5h3.5" /></>,
    piu: <path d="M12 5v14M5 12h14" />,
    indietro: <path d="M14.5 6 8.5 12l6 6" />,
    avanti: <path d="m9.5 6 6 6-6 6" />,
    chiudi: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
    pennello: <><path d="M14.5 4.5l5 5-7.5 7.5-5-5z" /><path d="M7 12.5c-2 0-3 1.5-3 3.5 0 1.5-.5 2.5-1 3 3 .5 6-.5 6-3.5" /></>,
    occhio: <><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" /><circle cx="12" cy="12" r="2.5" /></>,
  }[nome];
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{p}</svg>;
}

// Foglio dal basso: si chiude con Esc, col tocco fuori o con la ✕; il primo campo prende il fuoco.
function Foglio({ titolo, onChiudi, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const prima = document.activeElement;
    ref.current?.querySelector('input, button:not(.bf-foglio-x)')?.focus({ preventScroll: true });
    const esc = (e) => { if (e.key === 'Escape') onChiudi(); };
    document.addEventListener('keydown', esc);
    document.body.classList.add('bf-foglio-aperto');
    return () => { document.removeEventListener('keydown', esc); document.body.classList.remove('bf-foglio-aperto'); prima?.focus?.({ preventScroll: true }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="bf-velo" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
    <section className="bf-foglio" role="dialog" aria-modal="true" aria-label={titolo} ref={ref}>
      <header><span className="bf-maniglia" aria-hidden="true" /><h3>{titolo}</h3><button type="button" className="bf-foglio-x" aria-label="Chiudi" onClick={onChiudi}><Icona nome="chiudi" /></button></header>
      <div className="bf-foglio-corpo">{children}</div>
    </section>
  </div>;
}

function Scelte({ voci, valore, onScegli, etichetta, multiple = false }) {
  const scelto = (v) => (multiple ? valore.includes(v) : valore === v);
  return <div className="bf-scelte" role="group" aria-label={etichetta}>
    {voci.map(([v, n, extra]) => <button key={v} type="button" className={scelto(v) ? 'scelto' : ''} aria-pressed={scelto(v)} onClick={() => onScegli(v)}>{extra}{n}</button>)}
  </div>;
}

export function AppBimbe({ schede, cambia, creaFamiglia, famiglia, aParte, schedeVista, vaiAScheda, stato }) {
  const oggi = oggiIso();
  const [io, setIo] = useState(() => chiSonoQui(famiglia, schede));
  const [tab, setTab] = useState(() => { try { return sessionStorage.getItem(CHIAVE_TAB) || 'oggi'; } catch { return 'oggi'; } });
  const [foglio, setFoglio] = useState(null); // { tipo: 'impegno' | 'spesa' | 'visita' | 'documento' | 'stile' | 'aggiungi', ... }
  const bimbe = useMemo(() => soloBimbe(schede).filter((s) => s.tipo === 'bimba' || soloBimbe(schede).length === 1), [schede]);
  const eBimba = io && io !== 'luca' && io !== 'mamma';
  const tabs = TAB.filter(([t]) => !(eBimba && t === 'spese'));
  const vai = (t) => { setTab(t); try { sessionStorage.setItem(CHIAVE_TAB, t); } catch { /* */ } globalThis.scrollTo?.({ top: 0, behavior: 'instant' }); };
  useEffect(() => { if (!tabs.some(([t]) => t === tab) && tab !== 'schede') vai('oggi'); }, [tab, eBimba]); // eslint-disable-line react-hooks/exhaustive-deps

  const scheda = (id) => schede.find((s) => s.id === id);
  const apriScheda = (id) => { vai('schede'); if (id) setTimeout(() => vaiAScheda(id), 80); };
  const aggiungiRiga = async (id, riga) => {
    if (id === 'tutte') {
      const f = schedaFamiglia(schede);
      if (f) cambia(f.id, { registro: [...(f.registro || []), riga] }, true); else await creaFamiglia([riga]);
      return;
    }
    const s = scheda(id); if (s) cambia(id, { registro: [...(s.registro || []), riga] }, true);
  };
  const azioni = {
    nuovoImpegno: (ids, imp) => { for (const id of ids) { const s = scheda(id); if (s) cambia(id, { registro: aggiungiImpegno(s, imp) }, true); } setFoglio(null); },
    nuovoMio: ({ titolo, data, ora, chi, note }) => { aggiungiRiga('tutte', { id: idImpegno(), data, ora, voce: 'Impegno', note: [titolo, note].filter(Boolean).join(' · '), chi }); setFoglio(null); },
    modifica: (x, patch) => { const s = scheda(x.bimba || x.scheda); if (s) cambia(s.id, { registro: cambiaImpegno(s, x, patch) }, true); },
    togli: (x) => { const s = scheda(x.bimba || x.scheda); if (s) cambia(s.id, { registro: togliImpegno(s, x) }, true); },
  };

  if (famiglia && !io) return <ChiSei bimbe={bimbe} onScegli={(v) => { ricordaChi(v); setIo(v); }} />;

  const contenuto = {
    oggi: <VistaOggi {...{ schede, bimbe, io, oggi, vai, setFoglio, vaiAScheda: apriScheda, famiglia, setIo, azioni }} />,
    agenda: <VistaAgenda {...{ schede, bimbe, io, oggi, setFoglio, azioni }} />,
    spese: <VistaSpese {...{ schede, bimbe, oggi, setFoglio, aggiungiRiga, azioni }} />,
    salute: <VistaSalute {...{ schede, bimbe, io, oggi, setFoglio, azioni, famiglia, vaiAScheda: apriScheda }} />,
    documenti: <VistaDocumenti {...{ schede, bimbe, io, oggi, setFoglio, cambia, famiglia, vaiAScheda: apriScheda }} />,
    schede: <div className="bf-schede"><button type="button" className="bf-indietro" onClick={() => vai('oggi')}><Icona nome="indietro" size={20} />Oggi</button>{schedeVista}</div>,
  }[tab] || null;

  return <div className={`bf-app${aParte ? ' a-parte' : ''}`} data-io={io}>
    {stato && <span className={`pp-md-stato bf-stato ${stato}`} aria-live="polite">{stato === 'salvo' ? 'Salvo…' : stato === 'salvato' ? 'Salvato' : stato === 'errore' ? 'Non salvato' : ''}</span>}
    <nav className="bf-tab" aria-label="Sezioni di Bimbe" style={{ "--n": tabs.length }}>
      {tabs.map(([t, n]) => <button key={t} type="button" className={tab === t ? 'attiva' : ''} aria-current={tab === t ? 'page' : undefined} onClick={() => vai(t)}><Icona nome={t} /><span>{n}</span></button>)}
    </nav>
    <div className={`bf-vista bf-vista-${tab}`} key={tab}>{contenuto}</div>
    {tab !== 'schede' && <button type="button" className="bf-fab" aria-label="Aggiungi" onClick={() => setFoglio({ tipo: tab === 'spese' ? 'spesa' : tab === 'salute' ? 'visita' : tab === 'documenti' ? 'documento' : tab === 'agenda' ? 'impegno' : 'aggiungi' })}><Icona nome="piu" size={26} /></button>}

    {foglio?.tipo === 'aggiungi' && <Foglio titolo="Aggiungi" onChiudi={() => setFoglio(null)}>
      <div className="bf-aggiungi">
        {[['impegno', 'Impegno', 'Verifica, sport, colloquio', 'agenda'], ...(eBimba ? [] : [['spesa', 'Spesa', 'Chi ha pagato, per chi', 'spese']]), ['visita', 'Visita', 'Pediatra, vaccino, dentista', 'salute'], ['documento', 'Documento', 'Carta d\'identità, tessera…', 'documenti']]
          .map(([t, n, d, i]) => <button key={t} type="button" onClick={() => setFoglio({ tipo: t })}><span className="bf-aggiungi-icona"><Icona nome={i} /></span><strong>{n}</strong><small>{d}</small></button>)}
      </div>
    </Foglio>}
    {foglio?.tipo === 'impegno' && <Foglio titolo="Nuovo impegno" onChiudi={() => setFoglio(null)}>
      <NuovoImpegno schede={eBimba ? bimbe.filter((s) => s.id === io) : bimbe} oggi={oggi} io={io} giornoIniziale={foglio.data} onChiudi={() => setFoglio(null)} onSalva={azioni.nuovoImpegno} onSalvaMio={eBimba ? undefined : azioni.nuovoMio} />
    </Foglio>}
    {foglio?.tipo === 'spesa' && <Foglio titolo="Nuova spesa" onChiudi={() => setFoglio(null)}><NuovaSpesa bimbe={bimbe} io={io} oggi={oggi} onSalva={async (per, riga) => { await aggiungiRiga(per, riga); setFoglio(null); }} /></Foglio>}
    {foglio?.tipo === 'visita' && <Foglio titolo="Nuova visita" onChiudi={() => setFoglio(null)}><NuovaVisita bimbe={eBimba ? bimbe.filter((s) => s.id === io) : bimbe} oggi={oggi} onSalva={(id, riga) => { aggiungiRiga(id, riga); setFoglio(null); }} /></Foglio>}
    {foglio?.tipo === 'documento' && <Foglio titolo="Nuovo documento" onChiudi={() => setFoglio(null)}><NuovoDocumento bimbe={eBimba ? bimbe.filter((s) => s.id === io) : bimbe} onSalva={(id, nome, data, numero) => { const s = scheda(id); cambia(id, { campi: campiNuovoDocumento(s.campi || [], nome, data, numero) }, true); setFoglio(null); }} /></Foglio>}
    {foglio?.tipo === 'stile' && <Foglio titolo={eBimba ? 'Il tuo stile' : 'Colore e simbolo'} onChiudi={() => setFoglio(null)}><Stile schede={schede} bimbe={eBimba ? bimbe.filter((s) => s.id === io) : bimbe} iniziale={foglio.id} cambia={cambia} onFatto={() => setFoglio(null)} /></Foglio>}
  </div>;
}

/* ---------- chi sei ---------- */

function ChiSei({ bimbe, onScegli }) {
  return <section className="bf-chi" aria-label="Chi sei">
    <h2>Chi sei?</h2>
    <p>Serve solo per salutarti e mostrarti per prima le tue cose. Lo chiediamo una volta su questo telefono.</p>
    <div className="bf-chi-scelte">
      <button type="button" onClick={() => onScegli('mamma')}><span className="bf-bs-avatar" style={{ '--c': '#b8327e' }}>M</span>Mamma</button>
      {bimbe.map((s) => <button key={s.id} type="button" onClick={() => onScegli(s.id)}><Pallino s={s} grande />{primoNome(s)}</button>)}
    </div>
  </section>;
}

/* ---------- Oggi ---------- */

function elementiGiorno(schede, giorno, io) {
  const b = impegniBimbe(schede, giorno, giorno).map((x) => ({ ...x, tipo: 'bimba' }));
  const a = impegniAdulti(schede, giorno, giorno).map((x) => ({ ...x, tipo: 'adulto' }));
  const eBimba = io && io !== 'luca' && io !== 'mamma';
  return [...(eBimba ? b.filter((x) => x.bimba === io) : b), ...(eBimba ? [] : a)].sort((x, y) => (x.ora || '99').localeCompare(y.ora || '99'));
}

function RigaGiorno({ x, schede, io, onApri }) {
  const s = x.tipo === 'bimba' ? schede.find((y) => y.id === x.bimba) : null;
  const chi = x.tipo === 'adulto' ? (x.chi === io ? 'Tu' : x.chi === 'famiglia' ? 'Famiglia' : nomeAdulto(x.chi)) : x.nome;
  const porta = x.accompagna ? (x.accompagna === io ? ' · la porti tu' : ` · la porta ${nomeAdulto(x.accompagna).toLowerCase() === 'mamma' ? 'la mamma' : nomeAdulto(x.accompagna)}`) : '';
  return <button type="button" className={`bf-riga-giorno ${x.tipo}`} style={{ '--c': s ? coloreBimba(s) : x.chi === 'mamma' ? '#b8327e' : '#5a43c0' }} onClick={onApri}>
    <span className="bf-ora">{x.ora || '—'}</span>
    <span className="bf-riga-corpo"><strong>{x.tipo === 'bimba' ? titoloImpegno(x) : x.titolo}</strong><small>{chi}{x.lezione ? ` · ${x.lezione}ª ora` : ''}{porta}</small></span>
    {s ? <Pallino s={s} piccolo /> : <span className="bf-bs-avatar piccolo">{chi.slice(0, 1)}</span>}
  </button>;
}

function VistaOggi({ schede, bimbe, io, oggi, vai, setFoglio, vaiAScheda, famiglia, setIo }) {
  const eBimba = io && io !== 'luca' && io !== 'mamma';
  const io_s = eBimba ? bimbe.find((s) => s.id === io) : null;
  const nome = eBimba ? primoNome(io_s) : io === 'mamma' ? 'Mamma' : 'Luca';
  const oggiEl = elementiGiorno(schede, oggi, io);
  const domani = piuGiorni(oggi, 1), domaniEl = elementiGiorno(schede, domani, io);
  const s = saldo(speseDi(schede));
  const docs = bimbe.flatMap((b) => documentiDi(b).filter((d) => d.data).map((d) => ({ ...d, b, g: giorniTra(oggi, d.data) }))).filter((d) => d.g <= 90).sort((a, b) => a.g - b.g);
  const prossimaSalute = [...visiteDi(schede).filter((v) => v.data >= oggi).map((v) => ({ testo: `${v.voce} ${primoNome(schede.find((y) => y.id === v.bimba))}`, g: giorniTra(oggi, v.data) })),
    ...bimbe.flatMap((b) => scadenzeDi(b).filter((x) => /vaccin|salute|dentist|sportiv/i.test(x.voce) && x.giorni >= 0).map((x) => ({ testo: `${x.voce.replace(/^prossimo /i, '')} ${primoNome(b)}`, g: x.giorni })))].sort((a, b) => a.g - b.g)[0];
  const scuola = (eBimba ? [io_s] : bimbe).map((b) => ({ b, lez: lezioniDel(leggiOrario(b), oggi) })).filter((x) => x.lez.length);
  const daFare = impegniBimbe(schede, oggi, oggi);
  return <>
    <header className="bf-ciao">
      <p>{maiuscola(lunga(oggi))}</p>
      <h2>Ciao {nome}!</h2>
      {famiglia && <button type="button" className="bf-link" onClick={() => { try { localStorage.removeItem(CHIAVE_CHI); } catch { /* */ } setIo(''); }}>Non sei {nome}?</button>}
    </header>
    <div className="bf-avatar-riga" role="list" aria-label="Le bimbe">
      {bimbe.map((b) => <button key={b.id} type="button" role="listitem" className="bf-avatar" onClick={() => vaiAScheda(b.id)}><Pallino s={b} grande /><span>{primoNome(b)}</span></button>)}
      <button type="button" className="bf-avatar bf-avatar-stile" onClick={() => setFoglio({ tipo: 'stile', id: eBimba ? io : bimbe[0]?.id })}><span className="bf-bs-avatar grande chiaro"><Icona nome="pennello" /></span><span>{eBimba ? 'Il tuo stile' : 'Colori'}</span></button>
    </div>

    {scuola.length > 0 && <section className="bf-carta bf-scuola" aria-label="Oggi a scuola">
      <h3>Oggi a scuola</h3>
      {scuola.map(({ b, lez }) => <div key={b.id} className="bf-scuola-riga"><Pallino s={b} piccolo />
        <div className="bf-lezioni">{lez.map((l) => { const imp = daFare.find((x) => x.bimba === b.id && Number(x.lezione) === l.lezione);
          return <span key={l.lezione} className={imp ? 'segnata' : ''}><em>{l.lezione}ª</em>{l.materia || '—'}{imp && <b> · {imp.voce.toLowerCase()}</b>}</span>; })}</div>
      </div>)}
    </section>}

    <section className="bf-carta" aria-label="La giornata">
      <div className="bf-titolo"><h3>Oggi</h3><button type="button" className="bf-link" onClick={() => vai('agenda')}>Agenda</button></div>
      {oggiEl.length ? oggiEl.map((x) => <RigaGiorno key={x.chiave} x={x} schede={schede} io={io} onApri={() => vai('agenda')} />)
        : <p className="bf-vuoto">Niente in programma oggi.</p>}
      {domaniEl.length > 0 && <><h4 className="bf-sotto">Domani</h4>{domaniEl.slice(0, 3).map((x) => <RigaGiorno key={x.chiave} x={x} schede={schede} io={io} onApri={() => vai('agenda')} />)}</>}
    </section>

    <div className="bf-riassunti">
      {!eBimba && <button type="button" className={`bf-riassunto${Math.abs(s) >= 0.005 ? ' evidenza' : ''}`} onClick={() => vai('spese')}>
        <small>Spese condivise</small><strong>{Math.abs(s) < 0.005 ? 'Pari' : euro(Math.abs(s))}</strong><span>{Math.abs(s) < 0.005 ? 'Nessun debito' : io === 'mamma' ? (s > 0 ? 'Devi a Luca' : 'Luca ti deve') : (s > 0 ? 'La mamma ti deve' : 'Devi alla mamma')}</span></button>}
      <button type="button" className={`bf-riassunto${docs.some((d) => d.g <= 30) ? ' allarme' : ''}`} onClick={() => vai('documenti')}>
        <small>Documenti</small><strong>{docs.length || 'Ok'}</strong><span>{docs.length ? `${docs.length === 1 ? '1 in scadenza' : `${docs.length} in scadenza`}` : 'Niente in scadenza'}</span></button>
      <button type="button" className="bf-riassunto" onClick={() => vai('salute')}>
        <small>Salute</small><strong>{prossimaSalute ? traQuanto(prossimaSalute.g) : '—'}</strong><span>{prossimaSalute?.testo || 'Nessuna visita in arrivo'}</span></button>
      <button type="button" className="bf-riassunto" onClick={() => vai('schede')}>
        <small>Bimbe</small><strong>{bimbe.length}</strong><span>Schede, orari, password</span></button>
    </div>
  </>;
}

/* ---------- Agenda ---------- */

const CHIAVE_VISTA_AGENDA = 'poliedra_bimbe_agenda';
const ORA_PX = 48;
const minuti = (o) => { const m = /^(\d{1,2}):(\d{2})$/.exec(o || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const coloreEvento = (x) => x.colore || (x.chi === 'mamma' ? '#b8327e' : '#5a43c0');
const titoloBreve = (x) => (x.tipo === 'bimba' ? [x.voce, x.materia || x.note].filter(Boolean).join(' ') : x.titolo);
// Nei blocchi stretti della settimana: «Verif. Matematica», «Nuoto» (lo sport si capisce dal nome).
const ABBR = { Verifica: 'Verif.', Interrogazione: 'Interr.', Compito: 'Compito', Sport: '', Colloquio: 'Coll.' };
const titoloStretto = (x) => (x.tipo === 'bimba' ? [x.voce in ABBR ? ABBR[x.voce] : x.voce, x.materia || x.note].filter(Boolean).join(' ') || x.voce : x.titolo);
// Impegni dello stesso giorno che si sovrappongono (durata 1 h): affiancati in corsie, come in ogni calendario.
function inCorsie(ev) {
  const out = []; let gruppo = [], fine = -1;
  const chiudi = () => { const n = Math.max(...gruppo.map((g) => g.corsia)) + 1; gruppo.forEach((g) => out.push({ ...g, corsie: n })); gruppo = []; };
  for (const x of ev) {
    const a = minuti(x.ora), b = a + 60;
    if (gruppo.length && a >= fine) { chiudi(); fine = -1; }
    const usate = new Set(gruppo.filter((g) => g.b > a).map((g) => g.corsia));
    let corsia = 0; while (usate.has(corsia)) corsia += 1;
    gruppo.push({ x, a, b, corsia }); fine = Math.max(fine, b);
  }
  if (gruppo.length) chiudi();
  return out;
}

// Griglia oraria (Giorno o Settimana) come nel mockup «Agenda della mamma»: riga «tutto il giorno», ore, blocchi colorati.
function GrigliaOre({ giorni, eventi, oggi, giorno, onGiorno, onApri, onNuovo }) {
  const conOra = eventi.filter((x) => minuti(x.ora) != null);
  const inizio = Math.min(8, ...conOra.map((x) => Math.floor(minuti(x.ora) / 60)));
  const fine = Math.min(24, Math.max(19, ...conOra.map((x) => Math.floor(minuti(x.ora) / 60) + 1)));
  const ore = Array.from({ length: fine - inizio }, (_, i) => inizio + i);
  const [adesso, setAdesso] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); });
  useEffect(() => { const t = setInterval(() => { const d = new Date(); setAdesso(d.getHours() * 60 + d.getMinutes()); }, 60000); return () => clearInterval(t); }, []);
  const tutto = (g) => eventi.filter((x) => x.data === g && minuti(x.ora) == null);
  const unGiorno = giorni.length === 1;
  return <div className={`bf-cal${unGiorno ? ' uno' : ''}`} style={{ '--g': giorni.length, '--h': `${ORA_PX}px` }}>
    <div className="bf-cal-testa bf-settimana" role="tablist" aria-label="Giorni">
      <span aria-hidden="true" />
      {giorni.map((g) => <button key={g} type="button" role="tab" aria-selected={g === giorno} className={`${g === giorno ? 'scelto' : ''}${g === oggi ? ' oggi' : ''}`} onClick={() => onGiorno(g)}>
        <small>{lunga(g, { weekday: unGiorno ? 'long' : 'short' }).replace('.', '')}</small><strong>{Number(g.slice(8))}</strong>
      </button>)}
    </div>
    {giorni.some((g) => tutto(g).length) && <div className="bf-cal-tutto" aria-label="Tutto il giorno">
      <span>tutto il giorno</span>
      {giorni.map((g) => <div key={g}>{tutto(g).map((x) => <button key={x.chiave} type="button" className="bf-pillola" style={{ '--c': coloreEvento(x) }} onClick={() => onApri(x)} title={titoloBreve(x)}>
        {x.tipo === 'bimba' && <b>{x.iniziale}</b>}{titoloBreve(x)}</button>)}</div>)}
    </div>}
    <div className="bf-cal-corpo" style={{ height: ore.length * ORA_PX }}>
      <div className="bf-cal-ore" aria-hidden="true">{ore.map((h) => <span key={h} style={{ top: (h - inizio) * ORA_PX }}>{String(h).padStart(2, '0')}:00</span>)}</div>
      {giorni.map((g) => <div key={g} className={`bf-cal-col${g === oggi ? ' oggi' : ''}`} aria-label={lunga(g)}
        onClick={(e) => { if (e.target === e.currentTarget) onNuovo(g); }}>
        {inCorsie(eventi.filter((x) => x.data === g && minuti(x.ora) != null).sort((a, b) => minuti(a.ora) - minuti(b.ora))).map(({ x, a, corsia, corsie }) =>
          <button key={x.chiave} type="button" className={`bf-blocco${x.esito ? ' fatto' : ''}`} onClick={() => onApri(x)}
            style={{ '--c': coloreEvento(x), top: (a / 60 - inizio) * ORA_PX + 1, height: ORA_PX - 3, left: `calc(${corsia} * 100% / ${corsie} + 2px)`, width: `calc(100% / ${corsie} - 4px)` }}
            aria-label={`${x.ora} ${x.tipo === 'bimba' ? `${x.nome}: ${titoloImpegno(x)}` : x.titolo}`}>
            <span className="bf-blocco-testa">{x.tipo === 'bimba' && <b>{x.iniziale}</b>}{x.ora}</span>
            <span className="bf-blocco-titolo">{unGiorno ? titoloBreve(x) : titoloStretto(x)}</span>
          </button>)}
        {g === oggi && adesso >= inizio * 60 && adesso < fine * 60 && <i className="bf-adesso" style={{ top: (adesso / 60 - inizio) * ORA_PX }} aria-hidden="true" />}
      </div>)}
    </div>
  </div>;
}

function GrigliaMese({ mese, eventi, oggi, giorno, onGiorno }) {
  const inizio = lunediDi(`${mese}-01`);
  const giorni = Array.from({ length: 42 }, (_, i) => piuGiorni(inizio, i));
  const settimane = giorni[35].slice(0, 7) === mese ? 6 : 5;
  return <div className="bf-mese-griglia" role="grid" aria-label={nomeMese(mese)}>
    {['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'].map((g) => <span key={g} className="bf-mese-nome" aria-hidden="true">{g}</span>)}
    {giorni.slice(0, settimane * 7).map((g) => { const el = eventi.filter((x) => x.data === g).sort((a, b) => (a.ora || '00').localeCompare(b.ora || '00'));
      return <button key={g} type="button" role="gridcell" aria-selected={g === giorno} aria-label={`${lunga(g)}${el.length ? `, ${el.length} impegni` : ''}`}
        className={`${g.slice(0, 7) !== mese ? 'fuori' : ''}${g === oggi ? ' oggi' : ''}${g === giorno ? ' scelto' : ''}`} onClick={() => onGiorno(g)}>
        <strong>{Number(g.slice(8))}</strong>
        {el.slice(0, 2).map((x) => <span key={x.chiave} className="bf-mese-voce" style={{ "--c": coloreEvento(x) }}>{titoloStretto(x)}</span>)}
        {el.length > 2 && <small>+{el.length - 2}</small>}
      </button>; })}
  </div>;
}

function VistaAgenda({ schede, bimbe, io, oggi, setFoglio, azioni }) {
  const eBimba = io && io !== 'luca' && io !== 'mamma';
  const [vista, setVistaS] = useState(() => { try { return sessionStorage.getItem(CHIAVE_VISTA_AGENDA) || 'settimana'; } catch { return 'settimana'; } });
  const setVista = (v) => { setVistaS(v); try { sessionStorage.setItem(CHIAVE_VISTA_AGENDA, v); } catch { /* */ } };
  const [giorno, setGiorno] = useState(oggi);
  const [filtro, setFiltro] = useState(eBimba ? io : 'tutte');
  const [aperto, setAperto] = useState(null);
  const cartaGiorno = useRef(null);
  const lunedi = lunediDi(giorno), mese = giorno.slice(0, 7);
  const giorni = vista === 'giorno' ? [giorno] : Array.from({ length: 7 }, (_, i) => piuGiorni(lunedi, i));
  const daVis = vista === 'mese' ? lunediDi(`${mese}-01`) : giorni[0];
  const aVis = vista === 'mese' ? piuGiorni(daVis, 41) : giorni.at(-1);
  const da = daVis < piuGiorni(oggi, -21) ? daVis : piuGiorni(oggi, -21);
  const tutti = useMemo(() => [...impegniBimbe(schede, da, aVis).map((x) => ({ ...x, tipo: 'bimba' })),
    ...(eBimba ? [] : impegniAdulti(schede, da, aVis).map((x) => ({ ...x, tipo: 'adulto' })))], [schede, da, aVis, eBimba]);
  const filtrati = tutti.filter((x) => filtro === 'tutte' || (filtro === 'adulti' ? x.tipo === 'adulto' : x.bimba === filtro));
  const visibili = filtrati.filter((x) => x.data >= daVis && x.data <= aVis);
  const delGiorno = (g) => filtrati.filter((x) => x.data === g).sort((a, b) => (a.ora || '99').localeCompare(b.ora || '99'));
  const esiti = filtrati.filter((x) => x.tipo === 'bimba' && x.data < oggi && !x.esito && TIPI_IMPEGNO.slice(0, 3).includes(x.voce));
  const xAperto = aperto && tutti.find((x) => x.chiave === aperto);
  const scorri = (n) => setGiorno(vista === 'giorno' ? piuGiorni(giorno, n) : vista === 'settimana' ? piuGiorni(giorno, 7 * n) : `${meseDopo(mese, n)}-01`);
  const apri = (x) => {
    setGiorno(x.data); setAperto(x.chiave);
    requestAnimationFrame(() => cartaGiorno.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  };
  const voci = [['tutte', 'Tutte'], ...(eBimba ? [] : bimbe.map((b) => [b.id, primoNome(b), <Pallino key="p" s={b} piccolo />])), ...(eBimba ? [[io, 'Le mie']] : [['adulti', 'Adulti']])];
  const titolo = vista === 'giorno' ? maiuscola(lunga(giorno)) : nomeMese(vista === 'settimana' && lunedi.slice(0, 7) !== giorni.at(-1).slice(0, 7) ? giorni.at(-1).slice(0, 7) : mese);

  return <>
    <header className="bf-intesta"><h2>{titolo}</h2>
      <div className="bf-frecce"><button type="button" aria-label={`${vista === 'mese' ? 'Mese' : vista === 'giorno' ? 'Giorno' : 'Settimana'} prima`} onClick={() => scorri(-1)}><Icona nome="indietro" /></button>
        <button type="button" className="bf-oggi" onClick={() => setGiorno(oggi)}>Oggi</button>
        <button type="button" aria-label={`${vista === 'mese' ? 'Mese' : vista === 'giorno' ? 'Giorno' : 'Settimana'} dopo`} onClick={() => scorri(1)}><Icona nome="avanti" /></button></div></header>
    <div className="bf-vista-scelta" role="group" aria-label="Vista">
      {[['giorno', 'Giorno'], ['settimana', 'Settimana'], ['mese', 'Mese']].map(([v, n]) => <button key={v} type="button" aria-pressed={vista === v} className={vista === v ? 'attivo' : ''} onClick={() => setVista(v)}>{n}</button>)}
    </div>
    {voci.length > 2 && <Scelte etichetta="Filtra" voci={voci} valore={filtro} onScegli={setFiltro} />}

    {vista === 'mese'
      ? <GrigliaMese mese={mese} eventi={visibili} oggi={oggi} giorno={giorno} onGiorno={setGiorno} />
      : <GrigliaOre giorni={giorni} eventi={visibili} oggi={oggi} giorno={giorno} onGiorno={setGiorno} onApri={apri} onNuovo={(g) => setFoglio({ tipo: 'impegno', data: g })} />}

    {esiti.length > 0 && <section className="bf-carta bf-esiti"><h3>Com'è andata?</h3>
      {esiti.slice(0, 3).map((x) => <RigaImpegno key={x.chiave} x={x} oggi={oggi} aperta={aperto === x.chiave} onApri={() => setAperto(aperto === x.chiave ? null : x.chiave)} />)}</section>}

    <section className="bf-carta bf-giorno-carta" aria-label={lunga(giorno)} ref={cartaGiorno}>
      <div className="bf-titolo"><h3>{giorno === oggi ? 'Oggi' : maiuscola(lunga(giorno))}</h3><button type="button" className="bf-link" onClick={() => setFoglio({ tipo: 'impegno', data: giorno })}>+ Impegno</button></div>
      {delGiorno(giorno).length ? delGiorno(giorno).map((x) => (x.tipo === 'bimba'
        ? <RigaImpegno key={x.chiave} x={x} oggi={oggi} aperta={aperto === x.chiave} onApri={() => setAperto(aperto === x.chiave ? null : x.chiave)} />
        : <RigaGiorno key={x.chiave} x={x} schede={schede} io={io} onApri={() => setAperto(aperto === x.chiave ? null : x.chiave)} />))
        : <p className="bf-vuoto">Giornata libera.</p>}
      {xAperto && xAperto.data === giorno && (xAperto.tipo === 'bimba'
        ? <DettaglioImpegno x={xAperto} s={schede.find((s) => s.id === xAperto.bimba)} oggi={oggi} onChiudi={() => setAperto(null)} onCambia={(p) => azioni.modifica(xAperto, p)} onTogli={() => { azioni.togli(xAperto); setAperto(null); }} />
        : <DettaglioAdulto x={xAperto} onChiudi={() => setAperto(null)} onCambia={(p) => azioni.modifica(xAperto, p)} onTogli={() => { azioni.togli(xAperto); setAperto(null); }} />)}
      {xAperto && xAperto.data !== giorno && xAperto.data < oggi && <DettaglioImpegno x={xAperto} s={schede.find((s) => s.id === xAperto.bimba)} oggi={oggi} onChiudi={() => setAperto(null)} onCambia={(p) => azioni.modifica(xAperto, p)} onTogli={() => { azioni.togli(xAperto); setAperto(null); }} />}
    </section>
  </>;
}

function DettaglioAdulto({ x, onChiudi, onCambia, onTogli }) {
  const [chiedi, setChiedi] = useState(false), [giorno, setGiorno] = useState(x.data);
  return <div className="pp-bs-dettaglio" role="group" aria-label={x.titolo}>
    <h4>{x.titolo}</h4>
    <p className="pp-riga-meta">{maiuscola(lunga(x.data))}{x.ora ? ` · ${x.ora}` : ''} · {x.chi === 'famiglia' ? 'Famiglia' : nomeAdulto(x.chi)}</p>
    <label className="pp-bs-sposta"><span>Sposta al</span><input type="date" value={giorno} onChange={(e) => setGiorno(e.target.value)} />
      <button type="button" className="pp-bottone pp-bottone-chiaro" disabled={!giorno || giorno === x.data} onClick={() => { onCambia({ data: giorno }); onChiudi(); }}>Sposta</button></label>
    {chiedi ? <Conferma testo="Togliere questo impegno?" etichetta="Togli" onSi={onTogli} onNo={() => setChiedi(false)} />
      : <div className="pp-ac-nuovo-azioni"><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={onChiudi}>Chiudi</button><button type="button" className="pp-md-archivia" onClick={() => setChiedi(true)}>Togli impegno</button></div>}
  </div>;
}

/* ---------- Spese ---------- */

function VistaSpese({ schede, bimbe, oggi, setFoglio, aggiungiRiga, azioni }) {
  const [mese, setMese] = useState(oggi.slice(0, 7)), [filtro, setFiltro] = useState('tutte'), [aperta, setAperta] = useState(null), [pareggia, setPareggia] = useState(false);
  const tutte = speseDi(schede);
  const s = saldo(tutte), pagati = pagatiNelMese(tutte, mese);
  const delMese = tutte.filter((x) => x.data.startsWith(mese) && (filtro === 'tutte' || x.per === filtro || (filtro === 'comuni' && x.per === 'tutte')));
  const conferma = () => { aggiungiRiga('tutte', rigaPareggio(s, oggi)); setPareggia(false); };
  return <>
    <header className="bf-intesta"><h2>Spese condivise</h2>
      <div className="bf-frecce"><button type="button" aria-label="Mese prima" onClick={() => setMese(meseDopo(mese, -1))}><Icona nome="indietro" /></button>
        <span className="bf-mese">{nomeMese(mese)}</span>
        <button type="button" aria-label="Mese dopo" onClick={() => setMese(meseDopo(mese, 1))}><Icona nome="avanti" /></button></div></header>
    <section className={`bf-saldo${Math.abs(s) < 0.005 ? ' pari' : ''}`} aria-label="Saldo">
      <small>Saldo da pareggiare</small>
      <div className="bf-saldo-riga"><span className="bf-bs-avatar" style={{ '--c': '#b8327e' }}>M</span><span className="bf-freccia" aria-hidden="true">{s > 0 ? '→' : s < 0 ? '←' : '='}</span><span className="bf-bs-avatar" style={{ '--c': '#5a43c0' }}>L</span>
        <strong>{euro(Math.abs(s))}</strong></div>
      <p>{testoSaldo(s)}</p>
      <div className="bf-saldo-mese"><span>{nomeMese(mese)}: Luca ha pagato <b>{euro(pagati.luca)}</b></span><span>Mamma <b>{euro(pagati.mamma)}</b></span></div>
      {Math.abs(s) >= 0.005 && (pareggia
        ? <div className="bf-conferma"><span>{s > 0 ? 'La mamma' : 'Luca'} ha dato {euro(Math.abs(s))} {s > 0 ? 'a Luca' : 'alla mamma'}?</span><button type="button" className="pp-bottone" onClick={conferma}>Sì, pari</button><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => setPareggia(false)}>No</button></div>
        : <button type="button" className="bf-pareggia" onClick={() => setPareggia(true)}>Pareggia</button>)}
    </section>
    <Scelte etichetta="Per chi" voci={[['tutte', 'Tutte'], ...bimbe.map((b) => [b.id, primoNome(b), <Pallino key="p" s={b} piccolo />]), ['comuni', 'Comuni']]} valore={filtro} onScegli={setFiltro} />
    <section className="bf-carta" aria-label={`Spese di ${nomeMese(mese)}`}>
      {delMese.length ? delMese.map((x) => <div key={x.chiave}>
        <button type="button" className={`bf-spesa${x.pareggio ? ' pareggio' : ''}`} aria-expanded={aperta === x.chiave} onClick={() => setAperta(aperta === x.chiave ? null : x.chiave)}>
          <span className="bf-bs-avatar piccolo" style={{ '--c': x.pagato === 'mamma' ? '#b8327e' : '#5a43c0' }}>{x.pagato === 'mamma' ? 'M' : 'L'}</span>
          <span className="bf-riga-corpo"><strong>{x.cosa}{!x.pareggio && <em className="bf-chip">{x.nome}</em>}</strong>
            <small>{lunga(x.data, { day: 'numeric', month: 'short' })} · {x.pareggio ? `${nomeAdulto(x.pagato)} ha pareggiato` : `pagato da ${nomeAdulto(x.pagato)} · ${testoDivisione(x.quota).toLowerCase()}`}</small></span>
          <span className="bf-importo">{euro(x.importo)}</span>
        </button>
        {aperta === x.chiave && <TogliSpesa onTogli={() => { azioni.togli(x); setAperta(null); }} onChiudi={() => setAperta(null)} />}
      </div>) : <p className="bf-vuoto">Nessuna spesa a {nomeMese(mese).toLowerCase()}. Tocca + per aggiungerne una: il saldo si calcola da solo.</p>}
    </section>
    <button type="button" className="pp-bottone bf-largo" onClick={() => setFoglio({ tipo: 'spesa' })}>+ Spesa</button>
  </>;
}

function TogliSpesa({ onTogli, onChiudi }) {
  const [chiedi, setChiedi] = useState(false);
  return <div className="bf-spesa-azioni">{chiedi ? <Conferma testo="Togliere questa spesa? Il saldo si ricalcola." etichetta="Togli" onSi={onTogli} onNo={() => setChiedi(false)} />
    : <><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={onChiudi}>Chiudi</button><button type="button" className="pp-md-archivia" onClick={() => setChiedi(true)}>Togli spesa</button></>}</div>;
}

function NuovaSpesa({ bimbe, io, oggi, onSalva }) {
  const [importo, setImporto] = useState(''), [cosa, setCosa] = useState(''), [per, setPer] = useState(bimbe.length === 1 ? bimbe[0].id : 'tutte');
  const [pagato, setPagato] = useState(io === 'mamma' ? 'mamma' : 'luca'), [quota, setQuota] = useState('50'), [data, setData] = useState(oggi), [errore, setErrore] = useState('');
  const salva = () => { try { onSalva(per, rigaSpesa({ cosa, importo, pagato, quota, data })); } catch (e) { setErrore(e.message); } };
  return <div className="bf-modulo">
    <label className="bf-importo-campo"><span>Quanto</span><input inputMode="decimal" value={importo} placeholder="0,00" onChange={(e) => setImporto(e.target.value)} aria-label="Importo in euro" /><b aria-hidden="true">€</b></label>
    <label className="bf-campo"><span>Cosa</span><input value={cosa} placeholder="Es. scarpe da ginnastica, mensa" onChange={(e) => setCosa(e.target.value)} /></label>
    <span className="pp-bs-etichetta">Per chi</span>
    <Scelte etichetta="Per chi" voci={[['tutte', 'Tutte'], ...bimbe.map((b) => [b.id, primoNome(b), <Pallino key="p" s={b} piccolo />])]} valore={per} onScegli={setPer} />
    <span className="pp-bs-etichetta">Chi ha pagato</span>
    <Scelte etichetta="Chi ha pagato" voci={ADULTI.map(([a, n]) => [a, n])} valore={pagato} onScegli={setPagato} />
    <span className="pp-bs-etichetta">Come si divide</span>
    <Scelte etichetta="Come si divide" voci={DIVISIONI} valore={quota} onScegli={setQuota} />
    <label className="bf-campo"><span>Giorno</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
    {errore && <p className="pp-messaggio pp-messaggio-errore">{errore}</p>}
    <button type="button" className="pp-bottone bf-largo" onClick={salva}>Salva spesa</button>
  </div>;
}

/* ---------- Salute ---------- */

function VistaSalute({ schede, bimbe, io, oggi, setFoglio, azioni, famiglia, vaiAScheda }) {
  const eBimba = io && io !== 'luca' && io !== 'mamma';
  const [filtro, setFiltro] = useState(eBimba ? io : 'tutte'), [aperta, setAperta] = useState(null);
  const scelte = bimbe.filter((b) => filtro === 'tutte' || b.id === filtro);
  const visite = visiteDi(schede).filter((v) => scelte.some((b) => b.id === v.bimba));
  const arrivo = [...visite.filter((v) => v.data >= oggi).map((v) => ({ chiave: v.chiave, titolo: v.voce, b: schede.find((s) => s.id === v.bimba), quando: `${maiuscola(lunga(v.data))}${v.ora ? ` · ${v.ora}` : ''}${v.luogo ? ` · ${v.luogo}` : ''}`, g: giorniTra(oggi, v.data) })),
    ...scelte.flatMap((b) => scadenzeDi(b).filter((x) => /vaccin|salute|dentist|sportiv|pediatr/i.test(x.voce)).map((x) => ({ chiave: `${b.id}-${x.voce}`, titolo: x.voce.replace(/^prossimo /i, ''), b, quando: x.giorni < 0 ? 'da rifare' : `entro il ${lunga(x.data, { day: 'numeric', month: 'long' })}`, g: x.giorni })))]
    .sort((a, b) => a.g - b.g);
  const passate = visite.filter((v) => v.data < oggi);
  const anni = [...new Set(passate.map((v) => v.data.slice(0, 4)))];
  return <>
    <header className="bf-intesta"><h2>Salute</h2></header>
    {bimbe.length > 1 && !eBimba && <Scelte etichetta="Bimba" voci={[['tutte', 'Tutte'], ...bimbe.map((b) => [b.id, primoNome(b), <Pallino key="p" s={b} piccolo />])]} valore={filtro} onScegli={setFiltro} />}
    <section className="bf-carta" aria-label="In arrivo"><h3>In arrivo</h3>
      {arrivo.length ? arrivo.map((x) => <div key={x.chiave} className={`bf-arrivo ${statoScadenza(x.g) === 'ok' ? '' : statoScadenza(x.g)}`} style={{ '--c': coloreBimba(x.b) }}>
        <Pallino s={x.b} piccolo /><span className="bf-riga-corpo"><strong>{maiuscola(x.titolo)}{scelte.length > 1 ? ` · ${primoNome(x.b)}` : ''}</strong><small>{x.quando}</small></span><em>{traQuanto(x.g)}</em></div>)
        : <p className="bf-vuoto">Niente in arrivo. Le date di vaccini e controlli si scrivono nella scheda della bimba.</p>}
    </section>
    <section className="bf-carta" aria-label="Visite e referti"><h3>Visite e referti</h3>
      {anni.map((a) => <div key={a}><h4 className="bf-sotto">{a}</h4>
        {passate.filter((v) => v.data.startsWith(a)).map((v) => { const b = schede.find((s) => s.id === v.bimba); return <div key={v.chiave}>
          <button type="button" className="bf-visita" style={{ '--c': coloreBimba(b) }} aria-expanded={aperta === v.chiave} onClick={() => setAperta(aperta === v.chiave ? null : v.chiave)}>
            <span className="bf-data-blocco"><b>{v.data.slice(8)}</b>{lunga(v.data, { month: 'short' }).replace('.', '')}</span>
            <span className="bf-riga-corpo"><strong>{v.voce}{scelte.length > 1 ? ` · ${primoNome(b)}` : ''}</strong><small>{[v.luogo, v.note, v.esito].filter(Boolean).join(' · ') || 'Tocca per scrivere com\'è andata'}</small></span>
          </button>
          {aperta === v.chiave && <EsitoVisita v={v} onCambia={(p) => azioni.modifica(v, p)} onTogli={() => { azioni.togli(v); setAperta(null); }} onChiudi={() => setAperta(null)} />}
        </div>; })}
      </div>)}
      {!passate.length && <p className="bf-vuoto">Nessuna visita registrata.</p>}
      {!famiglia && <button type="button" className="bf-link" onClick={() => vaiAScheda(scelte[0]?.id)}>Referti e certificati nell'archivio</button>}
    </section>
    <button type="button" className="pp-bottone bf-largo" onClick={() => setFoglio({ tipo: 'visita' })}>+ Visita</button>
  </>;
}

function EsitoVisita({ v, onCambia, onTogli, onChiudi }) {
  const [esito, setEsito] = useState(v.esito), [chiedi, setChiedi] = useState(false);
  return <div className="pp-bs-dettaglio">
    <label className="bf-campo"><span>Com'è andata, cosa ha detto il medico</span><input value={esito} onChange={(e) => setEsito(e.target.value)} onBlur={() => esito !== v.esito && onCambia({ esito })} /></label>
    {chiedi ? <Conferma testo="Togliere questa visita?" etichetta="Togli" onSi={onTogli} onNo={() => setChiedi(false)} />
      : <div className="pp-ac-nuovo-azioni"><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={onChiudi}>Chiudi</button><button type="button" className="pp-md-archivia" onClick={() => setChiedi(true)}>Togli visita</button></div>}
  </div>;
}

function NuovaVisita({ bimbe, oggi, onSalva }) {
  const [per, setPer] = useState(bimbe[0]?.id || ''), [voce, setVoce] = useState('Pediatra'), [data, setData] = useState(oggi), [ora, setOra] = useState('');
  const [luogo, setLuogo] = useState(''), [note, setNote] = useState(''), [errore, setErrore] = useState('');
  const salva = () => { if (!per) return setErrore('Per chi?'); if (!data) return setErrore('Scegli il giorno'); return onSalva(per, { id: idImpegno(), data, ora, voce, luogo, note }); };
  return <div className="bf-modulo">
    {bimbe.length > 1 && <><span className="pp-bs-etichetta">Per chi</span><Scelte etichetta="Per chi" voci={bimbe.map((b) => [b.id, primoNome(b), <Pallino key="p" s={b} piccolo />])} valore={per} onScegli={setPer} /></>}
    <span className="pp-bs-etichetta">Cos'è</span>
    <Scelte etichetta="Cos'è" voci={VOCI_SALUTE.map((v) => [v, v])} valore={voce} onScegli={setVoce} />
    <div className="bf-due"><label className="bf-campo"><span>Giorno</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
      <label className="bf-campo"><span>Ora</span><input type="time" value={ora} onChange={(e) => setOra(e.target.value)} /></label></div>
    <label className="bf-campo"><span>Dove o con chi</span><input value={luogo} placeholder="Es. ASL, Dott.ssa pediatra" onChange={(e) => setLuogo(e.target.value)} /></label>
    <label className="bf-campo"><span>Note</span><input value={note} placeholder={data < oggi ? 'Com\'è andata' : 'Cosa portare'} onChange={(e) => setNote(e.target.value)} /></label>
    {errore && <p className="pp-messaggio pp-messaggio-errore">{errore}</p>}
    <button type="button" className="pp-bottone bf-largo" onClick={salva}>Salva visita</button>
    <p className="pp-riga-meta">Se è nel futuro compare anche in agenda.</p>
  </div>;
}

/* ---------- Documenti ---------- */

function VistaDocumenti({ bimbe, io, oggi, setFoglio, cambia, famiglia, vaiAScheda }) {
  const eBimba = io && io !== 'luca' && io !== 'mamma';
  const [filtro, setFiltro] = useState(eBimba ? io : 'tutte');
  const scelte = bimbe.filter((b) => filtro === 'tutte' || b.id === filtro);
  const tutti = scelte.flatMap((b) => documentiDi(b).map((d) => ({ ...d, b, g: d.data ? giorniTra(oggi, d.data) : null })))
    .sort((a, b) => (a.g ?? 99999) - (b.g ?? 99999));
  const primo = tutti.find((d) => d.g != null && d.g <= 90);
  return <>
    <header className="bf-intesta"><h2>Documenti</h2></header>
    {bimbe.length > 1 && !eBimba && <Scelte etichetta="Bimba" voci={[['tutte', 'Tutte'], ...bimbe.map((b) => [b.id, primoNome(b), <Pallino key="p" s={b} piccolo />])]} valore={filtro} onScegli={setFiltro} />}
    {primo && <p className={`bf-avviso ${statoScadenza(primo.g)}`} role="status"><strong>{primo.nome} di {primoNome(primo.b)}</strong> {primo.g < 0 ? 'è scaduta' : `scade ${traQuanto(primo.g)}`}{/carta d'identit/i.test(primo.nome) ? ': prenota il rinnovo in Comune.' : '.'}</p>}
    <div className="bf-documenti">
      {tutti.map((d) => <Documento key={`${d.b.id}-${d.i}`} d={d} mostraNome={scelte.length > 1} cambia={(campi) => cambia(d.b.id, { campi }, true)} />)}
    </div>
    {!tutti.length && <p className="bf-vuoto">Nessun documento con scadenza. Aggiungi carta d'identità, passaporto, tessera sanitaria: ti avvisiamo tre mesi prima.</p>}
    {!famiglia && <button type="button" className="bf-link" onClick={() => vaiAScheda(scelte[0]?.id)}>Foto e file nell'archivio</button>}
    <button type="button" className="pp-bottone bf-largo" onClick={() => setFoglio({ tipo: 'documento' })}>+ Documento</button>
  </>;
}

function Documento({ d, mostraNome, cambia }) {
  const [vedi, setVedi] = useState(false), [modifica, setModifica] = useState(false);
  const [data, setData] = useState(d.data), [numero, setNumero] = useState(d.numero);
  const stato = d.g == null ? 'vuoto' : statoScadenza(d.g);
  const salva = () => {
    const campi = [...(d.b.campi || [])];
    campi[d.i] = { ...campi[d.i], valore: data };
    if (d.iNumero >= 0) campi[d.iNumero] = { ...campi[d.iNumero], valore: numero };
    else if (numero.trim()) campi.push({ gruppo: 'documenti', etichetta: `${d.nome}: numero`, valore: numero, tipo: 'testo', avviso: false });
    cambia(campi); setModifica(false);
  };
  return <article className={`bf-doc ${stato}`} style={{ '--c': coloreBimba(d.b) }}>
    <div className="bf-doc-testa"><Pallino s={d.b} piccolo /><strong>{d.nome}{mostraNome ? ` · ${primoNome(d.b)}` : ''}</strong>
      <em className="bf-doc-stato">{d.g == null ? 'senza data' : traQuanto(d.g)}</em></div>
    {modifica ? <div className="bf-due">
      <label className="bf-campo"><span>Scadenza</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
      <label className="bf-campo"><span>Numero</span><input value={numero} onChange={(e) => setNumero(e.target.value)} autoComplete="off" /></label>
      <div className="pp-ac-nuovo-azioni"><button type="button" className="pp-bottone" onClick={salva}>Salva</button><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => setModifica(false)}>Annulla</button></div>
    </div> : <>
      <p className="bf-doc-numero">{d.numero ? (vedi ? d.numero : nascondiNumero(d.numero)) : 'Numero non scritto'}
        {d.numero && <button type="button" className="bf-mini" aria-pressed={vedi} onClick={() => setVedi(!vedi)}><Icona nome="occhio" size={16} />{vedi ? 'Nascondi' : 'Mostra'}</button>}</p>
      <div className="bf-doc-piede"><span>{d.data ? `Scade il ${lunga(d.data, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Scrivi la scadenza'}</span>
        <button type="button" className="bf-mini" onClick={() => setModifica(true)}>Modifica</button></div>
    </>}
  </article>;
}

const TIPI_DOC = ['Carta d\'identità', 'Passaporto', 'Tessera sanitaria', 'Abbonamento', 'Altro'];
function NuovoDocumento({ bimbe, onSalva }) {
  const [per, setPer] = useState(bimbe[0]?.id || ''), [tipo, setTipo] = useState(TIPI_DOC[0]), [altro, setAltro] = useState('');
  const [data, setData] = useState(''), [numero, setNumero] = useState(''), [errore, setErrore] = useState('');
  const salva = () => { try { if (!per) throw new Error('Per chi?'); onSalva(per, tipo === 'Altro' ? altro : tipo, data, numero); } catch (e) { setErrore(e.message); } };
  return <div className="bf-modulo">
    {bimbe.length > 1 && <><span className="pp-bs-etichetta">Di chi</span><Scelte etichetta="Di chi" voci={bimbe.map((b) => [b.id, primoNome(b), <Pallino key="p" s={b} piccolo />])} valore={per} onScegli={setPer} /></>}
    <span className="pp-bs-etichetta">Che documento</span>
    <Scelte etichetta="Che documento" voci={TIPI_DOC.map((t) => [t, t])} valore={tipo} onScegli={setTipo} />
    {tipo === 'Altro' && <label className="bf-campo"><span>Nome</span><input value={altro} placeholder="Es. Tessera piscina" onChange={(e) => setAltro(e.target.value)} /></label>}
    <div className="bf-due"><label className="bf-campo"><span>Scadenza</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
      <label className="bf-campo"><span>Numero</span><input value={numero} autoComplete="off" onChange={(e) => setNumero(e.target.value)} /></label></div>
    {errore && <p className="pp-messaggio pp-messaggio-errore">{errore}</p>}
    <button type="button" className="pp-bottone bf-largo" onClick={salva}>Salva documento</button>
  </div>;
}

/* ---------- colore e simbolo ---------- */

function Stile({ schede, bimbe, iniziale, cambia, onFatto }) {
  const [id, setId] = useState(bimbe.some((b) => b.id === iniziale) ? iniziale : bimbe[0]?.id);
  const s = schede.find((x) => x.id === id);
  if (!s) return <p className="bf-vuoto">Aggiungi prima una bimba.</p>;
  const simbolo = simboloDi(s);
  const occupato = Object.keys(COLORI_BIMBE).map((c) => [c, coloreDiAltre(schede, s.id, c)]).filter(([, o]) => o);
  return <div className="bf-modulo">
    {bimbe.length > 1 && <Scelte etichetta="Bimba" voci={bimbe.map((b) => [b.id, primoNome(b), <Pallino key="p" s={b} piccolo />])} valore={id} onScegli={setId} />}
    <p className="bf-stile-intro">Così {primoNome(s)} si riconosce subito, anche in agenda.</p>
    <span className="pp-bs-etichetta">Il colore</span>
    <div className="bf-colori" role="radiogroup" aria-label="Colore">
      {Object.entries(COLORI_BIMBE).map(([c, [n, hex]]) => { const o = coloreDiAltre(schede, s.id, c);
        return <button key={c} type="button" role="radio" aria-checked={s.colore === c} disabled={Boolean(o)} aria-label={o ? `${n}, già di ${primoNome(o)}` : n} style={{ '--c': hex }} className={s.colore === c ? 'scelto' : ''} onClick={() => cambia(s.id, { colore: c }, true)}><i />{n}</button>; })}
    </div>
    {occupato.length > 0 && <p className="pp-riga-meta">{occupato.map(([c, o]) => `${COLORI_BIMBE[c][0]} è già di ${primoNome(o)}`).join(' · ')}: ognuna ha il suo.</p>}
    <span className="pp-bs-etichetta">Il simbolo</span>
    <div className="bf-simboli" role="radiogroup" aria-label="Simbolo">
      {SIMBOLI.map(([sid, n]) => <button key={sid} type="button" role="radio" aria-checked={simbolo === sid} className={simbolo === sid ? 'scelto' : ''} style={{ '--c': coloreBimba(s) }} onClick={() => cambia(s.id, { campi: campiConSimbolo(s.campi || [], simbolo === sid ? '' : sid) }, true)}><IconaSimbolo id={sid} size={22} /><span>{n}</span></button>)}
    </div>
    <span className="pp-bs-etichetta">Anteprima</span>
    <div className="bf-anteprima" style={{ '--c': coloreBimba(s) }}><Pallino s={s} /><span><b>10:00</b> Verifica di matematica</span></div>
    <button type="button" className="pp-bottone bf-largo" onClick={onFatto}>Fatto!</button>
  </div>;
}
