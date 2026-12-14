// BIMBE-COMPLETA (PO 2026-12-14: "Completiamo app e poi pensiamo agli accessi"; mockup «Bimbe nell'agenda»,
// tavole 6–11): l'app Bimbe diventa la casa delle bimbe per Luca, la mamma e le bimbe, con sei parti:
// Oggi (saluto, impegni di oggi, riquadri), Agenda (settimana con gli impegni delle bimbe), Bimbe (le schede di
// sempre), Spese condivise (solo adulti), Documenti e Salute. La mamma vede solo gli impegni delle bimbe (PO).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { archivioDb } from '../lib/supabasePersonal.js';
import { caricaCose, salvaCosa } from '../lib/mieCose.js';
import {
  aggiungiImpegno, cambiaImpegno, coloreBimba, impegniBimbe, inizialeBimba, primoNome, quandoImpegno, titoloImpegno, togliImpegno,
} from '../lib/bimbeScuola.js';
import {
  campiConSimbolo, caricaDocumenti, caricaSpese, chiE, COLORI_BIMBE, coloriPresi, documentiInScadenza, ioFamiglia, miaScheda, oggiIso,
  saldo, saluteInArrivo, segnoSimbolo, simboloDi, SIMBOLI, testoSaldoPer,
} from '../lib/bimbeCasa.js';
import { AppCose } from './AppCose.jsx';
import { DettaglioImpegno, NuovoImpegno } from './BimbeScuola.jsx';
import { BimbeSpese } from './BimbeSpese.jsx';
import { BimbeDocumenti, BimbeSalute } from './BimbeDocumenti.jsx';
import { Bimba } from './BimbaPallino.jsx';
import './bimbeCasa.css';

export { Bimba };

const piuGiorni = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
const lunediDi = (iso) => { const d = new Date(`${iso}T12:00:00`); const g = (d.getDay() + 6) % 7; return piuGiorni(iso, -g); };
const giornoLungo = (iso) => { const t = new Date(`${iso}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };

const PARTE_KEY = 'poliedra_bimbe_parte'; // la parte aperta resta finché la scheda del browser è aperta
const PARTI = [['oggi', 'Oggi', 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z'], ['agenda', 'Agenda', 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5'],
  ['schede', 'Bimbe', 'M8 8a3 3 0 1 0 0-.01M16 8a3 3 0 1 0 0-.01M3 20c0-3 2.5-5 5-5s5 2 5 5M11 20c0-3 2.5-5 5-5s5 2 5 5'],
  ['spese', 'Spese', 'M4 7h16v12H4zM4 11h16M15 15h2'], ['documenti', 'Documenti', 'M4 6h16v12H4zM8 10h3M8 14h8'],
  ['salute', 'Salute', 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z']];

export function BimbeCasa({ ctx, aParte = false, famiglia = false }) {
  const [parte, setParte] = useState(() => { let p = null; try { p = sessionStorage.getItem(PARTE_KEY); } catch { /* niente */ } return PARTI.some(([x]) => x === p) ? p : 'oggi'; });
  const [schede, setSchede] = useState(null), [spese, setSpese] = useState(undefined), [docs, setDocs] = useState(undefined);
  const [io, setIo] = useState(null), [giro, setGiro] = useState(0), [stile, setStile] = useState(null);
  const ricarica = useCallback(() => setGiro((n) => n + 1), []);

  useEffect(() => {
    let vivo = true;
    ctx.esegui(async () => {
      const [s, sp, d, chi] = await Promise.all([caricaCose(archivioDb, 'bimbe'), caricaSpese(archivioDb).catch(() => null), caricaDocumenti(archivioDb).catch(() => null), famiglia ? ioFamiglia(archivioDb) : null]);
      if (!vivo) return;
      setSchede(s); setSpese(sp); setDocs(d); setIo(chi);
    });
    return () => { vivo = false; };
  }, [ctx.esegui, ctx.versione, giro, famiglia]); // eslint-disable-line react-hooks/exhaustive-deps

  const chi = chiE(famiglia ? 'famiglia' : 'proprietario', io);
  const adulto = chi.chi !== 'bimba';
  const parti = PARTI.filter(([p]) => adulto || p !== 'spese');
  const vai = (p) => { setParte(p); if (p !== 'schede' && parte === 'schede') ricarica(); try { sessionStorage.setItem(PARTE_KEY, p); } catch { /* niente */ } window.scrollTo?.({ top: 0 }); };
  // Le modifiche fatte da qui (impegni, stile, scadenze dei documenti) si salvano subito nella scheda.
  const cambiaScheda = useCallback((id, patch) => {
    setSchede((v) => v.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    ctx.esegui(async () => { await salvaCosa(archivioDb, id, patch, 'bimbe'); });
  }, [ctx]);

  if (!schede) return <div className="pp-bc"><p className="pp-md-mancano">Carico…</p></div>;
  const bimbe = schede.filter((s) => s.tipo === 'bimba' || schede.length === 1);
  const comune = { ctx, schede: bimbe.length ? bimbe : schede, tutte: schede, chi, cambiaScheda, ricarica, vai };
  const sStile = stile && schede.find((s) => s.id === stile);

  return <div className={`pp-bc${aParte ? ' a-parte' : ''}`}>
    <nav className={`pp-bc-parti${aParte ? ' in-basso' : ''}`} aria-label="Parti di Bimbe">
      {parti.map(([p, nome, d]) => <button key={p} type="button" className={parte === p ? 'attiva' : ''} aria-current={parte === p ? 'page' : undefined} onClick={() => vai(p)}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
        <span>{nome}</span>
      </button>)}
    </nav>
    {sStile ? <Stile s={sStile} schede={schede} onCambia={(patch) => cambiaScheda(sStile.id, patch)} onChiudi={() => setStile(null)} />
      : parte === 'oggi' ? <Oggi {...comune} spese={spese} docs={docs} io={io} apriStile={setStile} />
        : parte === 'agenda' ? <Agenda {...comune} />
          : parte === 'schede' ? <AppCose ambito="bimbe" ctx={{ ...ctx, versione: `${ctx.versione}-${giro}` }} aParte={aParte} famiglia={famiglia} />
            : parte === 'spese' && adulto ? <BimbeSpese {...comune} spese={spese} setSpese={setSpese} />
              : parte === 'documenti' ? <BimbeDocumenti {...comune} docs={docs} setDocs={setDocs} />
                : <BimbeSalute {...comune} docs={docs} setDocs={setDocs} />}
  </div>;
}

/* ---------- Oggi (tavola 6) ---------- */

function Oggi({ ctx, schede, chi, cambiaScheda, vai, spese, docs, io, apriStile }) {
  const oggi = oggiIso();
  const [nuovo, setNuovo] = useState(false), [aperto, setAperto] = useState(null);
  const diOggi = useMemo(() => impegniBimbe(schede, oggi, oggi), [schede, oggi]);
  const s = spese ? saldo(spese, oggi.slice(0, 7)) : null;
  const scad = docs ? documentiInScadenza(docs, oggi) : [];
  const salute = saluteInArrivo(schede, oggi)[0];
  const mia = chi.chi === 'bimba' ? miaScheda(schede, io) : null;
  const xAperto = aperto && diOggi.find((x) => x.chiave === aperto);
  const scheda = (id) => schede.find((x) => x.id === id);

  return <section className="pp-bc-oggi" aria-label="Oggi">
    <header className="pp-bc-saluto">
      {mia ? <Bimba s={mia} grande /> : <span className="pp-bc-bimba grande" style={{ '--c': chi.chi === 'luca' ? '#0c447c' : '#b5179e' }} aria-hidden="true">{chi.nome.slice(0, 1).toUpperCase() || '·'}</span>}
      <div><p>{giornoLungo(oggi)}</p><h2>Ciao {chi.chi === 'mamma' && !io?.nome ? 'Mamma' : chi.nome || ''}!</h2></div>
    </header>
    <div className="pp-bc-famiglia" aria-label="Le bimbe: tocca per scegliere colore e simbolo">
      {schede.map((b) => <button key={b.id} type="button" onClick={() => apriStile(b.id)}><Bimba s={b} /><span>{primoNome(b)}</span></button>)}
    </div>

    <div className="pp-bc-card">
      <div className="pp-bc-card-testa"><h3>Oggi</h3><button type="button" className="pp-bc-link" onClick={() => vai('agenda')}>Agenda</button></div>
      {!diOggi.length && <p className="pp-md-mancano">Niente in programma oggi per le bimbe.</p>}
      {diOggi.map((x) => <button key={x.chiave} type="button" className="pp-bc-riga" style={{ '--c': x.colore }} onClick={() => setAperto(aperto === x.chiave ? null : x.chiave)}>
        <span className="pp-bc-ora">{x.ora || (x.lezione ? `${x.lezione}ª ora` : '—')}</span>
        <span className="pp-bc-riga-testo"><strong>{titoloImpegno(x)}</strong><em>{x.nome}</em></span>
      </button>)}
      {xAperto && <DettaglioImpegno x={xAperto} s={scheda(xAperto.bimba)} oggi={oggi} onChiudi={() => setAperto(null)}
        onCambia={(patch) => { const b = scheda(xAperto.bimba); cambiaScheda(b.id, { registro: cambiaImpegno(b, xAperto, patch) }); }}
        onTogli={() => { const b = scheda(xAperto.bimba); cambiaScheda(b.id, { registro: togliImpegno(b, xAperto) }); setAperto(null); }} />}
      {nuovo ? <NuovoImpegno schede={schede} oggi={oggi} onChiudi={() => setNuovo(false)} onSalva={(ids, imp) => {
        for (const id of ids) { const b = scheda(id); if (b) cambiaScheda(id, { registro: aggiungiImpegno(b, imp) }); }
        setNuovo(false); ctx.mostra?.('Impegno salvato');
      }} /> : <button type="button" className="pp-md-piu" onClick={() => setNuovo(true)}>+ Impegno</button>}
    </div>

    <div className="pp-bc-riquadri">
      {chi.chi !== 'bimba' && <button type="button" className="pp-bc-riquadro spese" onClick={() => vai('spese')}>
        <span>Spese condivise</span><strong>{s ? testoSaldoPer(s, chi.chi) : spese === null ? 'In attivazione' : '…'}</strong>
      </button>}
      <button type="button" className={`pp-bc-riquadro documenti${scad.length ? ' avviso' : ''}`} onClick={() => vai('documenti')}>
        <span>Documenti</span><strong>{docs === null ? 'In attivazione' : scad.length ? `${scad.length} in scadenza` : 'Tutto in regola'}</strong>
      </button>
      <button type="button" className="pp-bc-riquadro salute" onClick={() => vai('salute')}>
        <span>Salute</span><strong>{salute ? `${salute.titolo} ${salute.nome} ${salute.giorni < 0 ? '(passato)' : salute.giorni === 0 ? 'oggi' : `tra ${salute.giorni} giorni`}` : 'Niente in arrivo'}</strong>
      </button>
      <button type="button" className="pp-bc-riquadro schede" onClick={() => vai('schede')}>
        <span>Bimbe</span><strong>Schede, orari, password</strong>
      </button>
    </div>
  </section>;
}

/* ---------- Agenda (tavola 7): la settimana con gli impegni delle bimbe ---------- */

const ORE = Array.from({ length: 12 }, (_, i) => 8 + i); // 8:00 – 19:00
function Agenda({ ctx, schede, cambiaScheda }) {
  const oggi = oggiIso();
  const [lunedi, setLunedi] = useState(lunediDi(oggi)), [solo, setSolo] = useState(null), [aperto, setAperto] = useState(null), [nuovo, setNuovo] = useState(false);
  const giorni = Array.from({ length: 7 }, (_, i) => piuGiorni(lunedi, i));
  const tutti = useMemo(() => impegniBimbe(schede, giorni[0], giorni[6]), [schede, lunedi]); // eslint-disable-line react-hooks/exhaustive-deps
  const imp = solo ? tutti.filter((x) => x.bimba === solo) : tutti;
  const scheda = (id) => schede.find((x) => x.id === id);
  const xAperto = aperto && tutti.find((x) => x.chiave === aperto);
  const mese = new Date(`${giorni[3]}T12:00:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  const posto = (x) => { const [h, m] = x.ora.split(':').map(Number); return Math.max(0, Math.min(ORE.length - 0.5, h - ORE[0] + m / 60)); };

  return <section className="pp-bc-agenda" aria-label="Agenda delle bimbe">
    <div className="pp-bc-agenda-testa">
      <button type="button" className="pp-bc-freccia" aria-label="Settimana prima" onClick={() => setLunedi(piuGiorni(lunedi, -7))}>‹</button>
      <h2>{mese[0].toUpperCase() + mese.slice(1)}</h2>
      <button type="button" className="pp-bc-freccia" aria-label="Settimana dopo" onClick={() => setLunedi(piuGiorni(lunedi, 7))}>›</button>
      {lunedi !== lunediDi(oggi) && <button type="button" className="pp-bc-link" onClick={() => setLunedi(lunediDi(oggi))}>Oggi</button>}
      <button type="button" className="pp-bottone" onClick={() => { setNuovo(!nuovo); setAperto(null); }}>+ Impegno</button>
    </div>
    {schede.length > 1 && <div className="pp-ac-tipi" role="group" aria-label="Di chi">
      <button type="button" className={!solo ? 'scelto' : ''} onClick={() => setSolo(null)}>Tutte</button>
      {schede.map((b) => <button key={b.id} type="button" className={solo === b.id ? 'scelto' : ''} onClick={() => setSolo(solo === b.id ? null : b.id)}><Bimba s={b} piccolo />{primoNome(b)}</button>)}
    </div>}
    {nuovo && <NuovoImpegno schede={schede} oggi={oggi} onChiudi={() => setNuovo(false)} onSalva={(ids, x) => {
      for (const id of ids) { const b = scheda(id); if (b) cambiaScheda(id, { registro: aggiungiImpegno(b, x) }); }
      setNuovo(false); ctx.mostra?.('Impegno salvato');
    }} />}

    <div className="pp-bc-settimana" style={{ '--ore': ORE.length }}>
      <div className="pp-bc-angolo" />
      {giorni.map((g) => { const d = new Date(`${g}T12:00:00`); return <div key={g} className={`pp-bc-giorno${g === oggi ? ' oggi' : ''}`}>
        <span>{d.toLocaleDateString('it-IT', { weekday: 'short' })}</span><strong>{d.getDate()}</strong>
      </div>; })}
      <div className="pp-bc-tuttoil">tutto il g.</div>
      {giorni.map((g) => <div key={g} className="pp-bc-tuttoil-giorno">
        {imp.filter((x) => x.data === g && !x.ora).map((x) => <button key={x.chiave} type="button" className="pp-bc-pillola" style={{ '--c': x.colore }} onClick={() => setAperto(x.chiave)} title={`${x.nome} · ${titoloImpegno(x)}`}>
          {x.iniziale} {x.voce}
        </button>)}
      </div>)}
      <div className="pp-bc-ore">{ORE.map((h) => <span key={h}>{String(h).padStart(2, '0')}:00</span>)}</div>
      {giorni.map((g) => <div key={g} className={`pp-bc-colonna${g === oggi ? ' oggi' : ''}`}>
        {imp.filter((x) => x.data === g && x.ora).map((x) => <button key={x.chiave} type="button" className="pp-bc-blocco" style={{ '--c': x.colore, '--y': posto(x) }}
          onClick={() => setAperto(x.chiave)} aria-label={`${x.nome}, ${x.ora}, ${titoloImpegno(x)}`}>
          <b>{x.iniziale}</b><span>{x.ora} {x.materia || x.voce}</span>
        </button>)}
      </div>)}
    </div>
    {!imp.length && <p className="pp-md-mancano">Nessun impegno delle bimbe questa settimana.</p>}
    {xAperto && <div className="pp-bc-foglio" role="dialog" aria-label="Impegno">
      <DettaglioImpegno x={xAperto} s={scheda(xAperto.bimba)} oggi={oggi} onChiudi={() => setAperto(null)}
        onCambia={(patch) => { const b = scheda(xAperto.bimba); cambiaScheda(b.id, { registro: cambiaImpegno(b, xAperto, patch) }); }}
        onTogli={() => { const b = scheda(xAperto.bimba); cambiaScheda(b.id, { registro: togliImpegno(b, xAperto) }); setAperto(null); }} />
      <p className="pp-riga-meta">{quandoImpegno(xAperto)}</p>
    </div>}
  </section>;
}

/* ---------- Colore e simbolo (tavola 8) ---------- */

function Stile({ s, schede, onCambia, onChiudi }) {
  const presi = coloriPresi(schede, s.id);
  const [colore, setColore] = useState(s.colore), [simbolo, setSimbolo] = useState(simboloDi(s));
  const prova = { ...s, colore, campi: campiConSimbolo(s.campi, simbolo) };
  const nome = primoNome(s);
  return <section className="pp-bc-stile" aria-label={`Stile di ${nome}`}>
    <header className="pp-bc-saluto"><Bimba s={prova} grande /><div><h2>Il tuo stile, {nome}</h2><p>Così ti riconoscono tutti nell'agenda</p></div></header>
    <h3>Il tuo colore</h3>
    <div className="pp-bc-tinte" role="radiogroup" aria-label="Colore">
      {COLORI_BIMBE.map(([id, n, hex]) => { const di = presi.get(id); return <button key={id} type="button" role="radio" aria-checked={colore === id} disabled={Boolean(di)} style={{ '--c': hex }}
        className={colore === id ? 'scelto' : ''} onClick={() => setColore(id)} title={di ? `${n}: è già di ${di}` : n}>
        <span aria-hidden="true">{colore === id ? '✓' : ''}</span><em>{n}</em>
      </button>; })}
    </div>
    {[...presi].length > 0 && <p className="pp-riga-meta">{[...presi].map(([c, n]) => `${COLORI_BIMBE.find(([x]) => x === c)?.[1] || c} è già di ${n}`).join(' · ')}: ognuna ha il suo.</p>}
    <h3>Il tuo simbolo</h3>
    <div className="pp-bc-simboli" role="radiogroup" aria-label="Simbolo">
      {SIMBOLI.map(([id, n, segno]) => <button key={id} type="button" role="radio" aria-checked={simbolo === id} className={simbolo === id ? 'scelto' : ''} onClick={() => setSimbolo(simbolo === id ? '' : id)}>
        <span aria-hidden="true">{segno}</span><em>{n}</em>
      </button>)}
    </div>
    <h3>Anteprima</h3>
    <div className="pp-bc-blocco anteprima" style={{ '--c': coloreBimba(prova) }}><b>{inizialeBimba(s)}</b><span>10:00 Verifica di matematica</span></div>
    <div className="pp-ac-nuovo-azioni">
      <button type="button" className="pp-bottone" onClick={() => { onCambia({ colore, campi: campiConSimbolo(s.campi, simbolo) }); onChiudi(); }}>Fatto!</button>
      <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={onChiudi}>Annulla</button>
    </div>
  </section>;
}
