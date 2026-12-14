// BIMBE-SCUOLA (PO 2026-12-10, mockup «Bimbe nell'agenda»): in cima all'app Bimbe «Oggi a scuola» (le lezioni di
// oggi dall'orario) e «Prossimi impegni» (verifiche, interrogazioni, compiti, sport…) con «+ Impegno»; nella scheda
// di ogni bimba l'orario settimanale. Tutto si salva nella scheda della bimba (lib/bimbeScuola.js).
import { useMemo, useState } from 'react';
import {
  aggiungiImpegno, cambiaImpegno, campiConOrario, coloreBimba, GIORNI_SCUOLA, impegniBimbe, inizialeBimba, leggiOrario, lezioniDel,
  MAX_ORE, normalizzaOrario, orarioVuoto, primoNome, quandoImpegno, suggerimentoOrario, TIPI_IMPEGNO, titoloImpegno, togliImpegno,
} from '../lib/bimbeScuola.js';
import { Conferma } from '../ui.jsx';

const oggiIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const piuGiorni = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
const giornoBreve = (iso, oggi) => (iso === oggi ? 'Oggi' : iso === piuGiorni(oggi, 1) ? 'Domani'
  : new Date(`${iso}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'short' }));
const Pallino = ({ s, piccolo }) => <span className={`pp-bs-pallino${piccolo ? ' piccolo' : ''}`} style={{ '--c': coloreBimba(s) }} aria-hidden="true">{inizialeBimba(s)}</span>;

export function PannelloBimbe({ schede, cambia }) {
  const oggi = oggiIso();
  const [nuovo, setNuovo] = useState(false), [aperto, setAperto] = useState(null), [tutti, setTutti] = useState(false);
  const prossimi = useMemo(() => impegniBimbe(schede, oggi, piuGiorni(oggi, 60)), [schede, oggi]);
  const passati = useMemo(() => impegniBimbe(schede, piuGiorni(oggi, -21), piuGiorni(oggi, -1)).filter((x) => !x.esito && TIPI_IMPEGNO.slice(0, 3).includes(x.voce)), [schede, oggi]);
  const bimbe = schede.filter((s) => s.tipo === 'bimba' || schede.length === 1);
  const conLezioni = bimbe.map((s) => ({ s, lez: lezioniDel(leggiOrario(s), oggi) })).filter((x) => x.lez.length);
  const visibili = tutti ? prossimi : prossimi.slice(0, 6);
  const scheda = (id) => schede.find((s) => s.id === id);
  // Il dettaglio resta aperto anche quando l'esito toglie la verifica da «Com'è andata?».
  const xAperto = aperto && impegniBimbe(schede, piuGiorni(oggi, -21), piuGiorni(oggi, 60)).find((x) => x.chiave === aperto);

  return <section className="pp-bs" aria-label="Scuola e impegni">
    {conLezioni.length > 0 && <div className="pp-bs-oggi">
      <h3>Oggi a scuola</h3>
      {conLezioni.map(({ s, lez }) => <div key={s.id} className="pp-bs-oggi-riga">
        <Pallino s={s} piccolo />
        <div className="pp-bs-lezioni" aria-label={`Lezioni di ${primoNome(s)} oggi`}>
          {lez.map((l) => { const imp = prossimi.find((x) => x.bimba === s.id && x.data === oggi && Number(x.lezione) === l.lezione);
            return <span key={l.lezione} className={imp ? 'segnata' : ''} title={imp ? titoloImpegno(imp) : undefined}><em>{l.lezione}ª</em>{l.materia || '—'}{imp && <b> · {imp.voce.toLowerCase()}</b>}</span>; })}
        </div>
      </div>)}
    </div>}

    <div className="pp-bs-impegni">
      <div className="pp-bs-titolo"><h3>Prossimi impegni</h3><button type="button" className="pp-bottone" onClick={() => { setNuovo(true); setAperto(null); }}>+ Impegno</button></div>
      {nuovo && <NuovoImpegno schede={bimbe.length ? bimbe : schede} oggi={oggi} onChiudi={() => setNuovo(false)} onSalva={(ids, imp) => {
        for (const id of ids) { const s = scheda(id); if (s) cambia(id, { registro: aggiungiImpegno(s, imp) }, true); }
        setNuovo(false);
      }} />}
      {passati.length > 0 && <div className="pp-bs-esiti">
        <p>Com'è andata?</p>
        {passati.slice(0, 3).map((x) => <RigaImpegno key={x.chiave} x={x} oggi={oggi} aperta={aperto === x.chiave} onApri={() => setAperto(aperto === x.chiave ? null : x.chiave)} />)}
      </div>}
      {!prossimi.length && !nuovo && <p className="pp-md-mancano">Nessun impegno in arrivo. Aggiungi verifiche, interrogazioni, compiti, sport e colloqui: compaiono anche nell'agenda.</p>}
      {visibili.map((x) => <RigaImpegno key={x.chiave} x={x} oggi={oggi} aperta={aperto === x.chiave} onApri={() => setAperto(aperto === x.chiave ? null : x.chiave)} />)}
      {prossimi.length > 6 && <button type="button" className="pp-md-piu" onClick={() => setTutti(!tutti)}>{tutti ? 'Mostra meno' : `Tutti (${prossimi.length})`}</button>}
      {xAperto && <DettaglioImpegno x={xAperto} s={scheda(xAperto.bimba)} oggi={oggi} onChiudi={() => setAperto(null)}
        onCambia={(patch) => { const s = scheda(xAperto.bimba); cambia(s.id, { registro: cambiaImpegno(s, xAperto, patch) }, true); }}
        onTogli={() => { const s = scheda(xAperto.bimba); cambia(s.id, { registro: togliImpegno(s, xAperto) }, true); setAperto(null); }} />}
    </div>
  </section>;
}

function RigaImpegno({ x, oggi, aperta, onApri }) {
  return <button type="button" className={`pp-bs-riga${aperta ? ' aperta' : ''}`} style={{ '--c': x.colore }} aria-expanded={aperta} onClick={onApri}>
    <span className="pp-bs-pallino piccolo" aria-hidden="true">{x.iniziale}</span>
    <span className="pp-bs-riga-testo">
      <small>{x.voce}{x.esito ? ` · ${x.esito}` : ''}</small>
      <strong>{[x.materia, x.note].filter(Boolean).join(': ') || x.voce}</strong>
    </span>
    <span className={`pp-bs-riga-quando${x.data === oggi ? ' oggi' : ''}`}>{giornoBreve(x.data, oggi)}<em>{quandoImpegno(x)}</em></span>
  </button>;
}

export function DettaglioImpegno({ x, s, oggi, onChiudi, onCambia, onTogli }) {
  const [esito, setEsito] = useState(x.esito), [chiedi, setChiedi] = useState(false), [giorno, setGiorno] = useState(x.data);
  const passato = x.data <= oggi;
  return <div className="pp-bs-dettaglio" role="group" aria-label={`Impegno di ${x.nome}`}>
    <p className="pp-bs-chi"><Pallino s={s} piccolo />{x.nome} · {x.voce}</p>
    <h4>{[x.materia, x.note].filter(Boolean).join(': ') || x.voce}</h4>
    <p className="pp-riga-meta">{giornoBreve(x.data, oggi)} · {quandoImpegno(x)}</p>
    {passato && <div className="pp-bs-esito">
      <span>Com'è andata</span>
      <div className="pp-ac-tipi">{['Fatta', 'Rimandata'].map((t) => <button key={t} type="button" className={x.esito === t ? 'scelto' : ''} onClick={() => onCambia({ esito: t })}>{t}</button>)}</div>
      <input value={esito} placeholder="Voto o com'è andata…" aria-label="Voto o com'è andata" onChange={(e) => setEsito(e.target.value)} onBlur={() => esito !== x.esito && onCambia({ esito })} />
    </div>}
    <label className="pp-bs-sposta"><span>Sposta al</span><input type="date" value={giorno} onChange={(e) => setGiorno(e.target.value)} />
      <button type="button" className="pp-bottone pp-bottone-chiaro" disabled={!giorno || giorno === x.data} onClick={() => { onCambia({ data: giorno }); onChiudi(); }}>Sposta</button></label>
    {chiedi ? <Conferma testo="Togliere questo impegno?" etichetta="Togli" onSi={onTogli} onNo={() => setChiedi(false)} />
      : <div className="pp-ac-nuovo-azioni"><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={onChiudi}>Chiudi</button><button type="button" className="pp-md-archivia" onClick={() => setChiedi(true)}>Togli impegno</button></div>}
  </div>;
}

export function NuovoImpegno({ schede, oggi, onSalva, onChiudi }) {
  const [per, setPer] = useState(schede.length === 1 ? [schede[0].id] : []), [voce, setVoce] = useState('Verifica');
  const [materia, setMateria] = useState(''), [note, setNote] = useState(''), [data, setData] = useState(piuGiorni(oggi, 1));
  const [lezione, setLezione] = useState(''), [ora, setOra] = useState(''), [errore, setErrore] = useState('');
  const scuola = TIPI_IMPEGNO.slice(0, 3).includes(voce);
  const prima = schede.find((s) => s.id === per[0]);
  const consiglio = per.length === 1 && scuola && data ? suggerimentoOrario(prima, data, materia, lezione) : null;
  const lezioniGiorno = per.length === 1 ? lezioniDel(leggiOrario(prima), data) : [];
  const tocca = (id) => setPer((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const salva = () => {
    if (!per.length) { setErrore('Scegli per chi è'); return; }
    if (!data) { setErrore('Scegli il giorno'); return; }
    onSalva(per, { voce, materia: materia || (scuola && lezione ? consiglio?.materia : '') || '', note, data, lezione: scuola ? lezione : '', ora });
  };
  return <div className="pp-bs-nuovo" role="group" aria-label="Nuovo impegno">
    <span className="pp-bs-etichetta">Per chi</span>
    <div className="pp-ac-tipi">
      {schede.map((s) => <button key={s.id} type="button" className={per.includes(s.id) ? 'scelto' : ''} aria-pressed={per.includes(s.id)} onClick={() => tocca(s.id)}><Pallino s={s} piccolo />{primoNome(s)}</button>)}
      {schede.length > 1 && <button type="button" className={per.length === schede.length ? 'scelto' : ''} onClick={() => setPer(per.length === schede.length ? [] : schede.map((s) => s.id))}>Tutte</button>}
    </div>
    <span className="pp-bs-etichetta">Cos'è</span>
    <div className="pp-ac-tipi">{TIPI_IMPEGNO.map((t) => <button key={t} type="button" className={voce === t ? 'scelto' : ''} aria-pressed={voce === t} onClick={() => setVoce(t)}>{t}</button>)}</div>
    <div className="pp-ac-nuovo">
      <input value={materia} placeholder={scuola ? 'Materia (es. Matematica)' : 'Titolo (es. Gara di nuoto)'} aria-label={scuola ? 'Materia' : 'Titolo'} onChange={(e) => setMateria(e.target.value)} />
      <input type="date" value={data} aria-label="Giorno" onChange={(e) => { setData(e.target.value); setLezione(''); }} />
      {scuola && <div className="pp-bs-ore" role="group" aria-label="Ora di lezione">
        {(lezioniGiorno.length ? lezioniGiorno : Array.from({ length: 5 }, (_, i) => ({ lezione: i + 1, materia: '' }))).map((l) => <button key={l.lezione} type="button" className={Number(lezione) === l.lezione ? 'scelto' : ''} aria-pressed={Number(lezione) === l.lezione}
          onClick={() => { setLezione(Number(lezione) === l.lezione ? '' : String(l.lezione)); if (!materia && l.materia) setMateria(l.materia); }}>{l.lezione}ª{l.materia && <small>{l.materia.slice(0, 6)}</small>}</button>)}
      </div>}
      {!scuola && <input type="time" value={ora} aria-label="Ora" onChange={(e) => setOra(e.target.value)} />}
      {consiglio && <p className="pp-bs-consiglio">{consiglio.testo}</p>}
      <input className="pp-ac-nuovo-note" value={note} placeholder={scuola ? 'Argomento, pagine (es. frazioni, pag. 112)' : 'Dove, cosa portare'} aria-label="Note" onChange={(e) => setNote(e.target.value)} />
      {errore && <p className="pp-messaggio pp-messaggio-errore pp-ac-nuovo-note">{errore}</p>}
      <div className="pp-ac-nuovo-azioni"><button type="button" className="pp-bottone" onClick={salva}>{per.length === 1 ? `Salva per ${primoNome(prima)}` : 'Salva'}</button><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={onChiudi}>Annulla</button></div>
    </div>
    <p className="pp-riga-meta">Lo vedono Luca, la mamma e le bimbe in Bimbe; compare anche nell'agenda.</p>
  </div>;
}

// Orario settimanale nella scheda della bimba: si legge a griglia, «Modifica orario» la rende scrivibile.
export function OrarioScuola({ s, cambia }) {
  const salvato = leggiOrario(s);
  const [bozza, setBozza] = useState(null);
  const o = bozza || salvato;
  const metti = (patch) => setBozza(normalizzaOrario({ ...o, ...patch }));
  const cella = (r, g, v) => metti({ ore: o.ore.map((riga, i) => (i === r ? riga.map((x, j) => (j === g ? v : x)) : riga)) });
  const salva = () => { cambia({ campi: campiConOrario(s.campi || [], bozza) }, true); setBozza(null); };
  if (!o) return <section className="pp-md-gruppo pp-bs-orario"><h4>Orario settimanale</h4>
    <button type="button" className="pp-md-piu" onClick={() => setBozza(orarioVuoto())}>+ Scrivi l'orario della scuola</button>
    <p className="pp-md-mancano">Con l'orario, «Oggi a scuola» mostra le lezioni del giorno e il nuovo impegno propone la materia.</p></section>;
  const giorni = GIORNI_SCUOLA.slice(0, o.giorni);
  const oggi = oggiIso();
  const colonnaOggi = lezioniDel(o, oggi).length ? new Date(`${oggi}T12:00:00`).getDay() - 1 : -1;
  return <section className={`pp-md-gruppo pp-bs-orario${bozza ? ' in-modifica' : ''}`}>
    <h4>Orario settimanale</h4>
    <div className="pp-bs-griglia" style={{ '--giorni': giorni.length }} role="table" aria-label={`Orario di ${primoNome(s)}`}>
      <span role="columnheader" />
      {giorni.map((g, i) => <span key={g} role="columnheader" className={i === colonnaOggi ? 'oggi' : ''}>{g}</span>)}
      {o.ore.map((riga, r) => [<span key={`o${r}`} role="rowheader" className="pp-bs-ora">{r + 1}ª</span>,
        ...giorni.map((g, i) => (bozza
          ? <input key={`${r}-${g}`} value={riga[i]} aria-label={`${g} ${r + 1}ª ora`} onChange={(e) => cella(r, i, e.target.value)} />
          : <span key={`${r}-${g}`} role="cell" className={`${riga[i] ? '' : 'vuota'}${i === colonnaOggi ? ' oggi' : ''}`}>{riga[i] || '—'}</span>))])}
    </div>
    {bozza ? <div className="pp-bs-orario-mod">
      <div className="pp-ac-tipi">
        <button type="button" className={o.giorni === 5 ? 'scelto' : ''} onClick={() => metti({ giorni: 5 })}>Lun–Ven</button>
        <button type="button" className={o.giorni === 6 ? 'scelto' : ''} onClick={() => metti({ giorni: 6 })}>Lun–Sab</button>
        <button type="button" disabled={o.ore.length >= MAX_ORE} onClick={() => metti({ ore: [...o.ore, Array(6).fill('')] })}>+ Ora</button>
        <button type="button" disabled={o.ore.length <= 1} onClick={() => metti({ ore: o.ore.slice(0, -1) })}>− Ora</button>
      </div>
      <label>Entrata<input type="time" value={o.entrata} onChange={(e) => metti({ entrata: e.target.value })} /></label>
      <label>Uscita<input type="time" value={o.uscita} onChange={(e) => metti({ uscita: e.target.value })} /></label>
      <input className="pp-bs-orario-note" value={o.note} placeholder="Es. mar e gio uscita 16:15 con mensa" aria-label="Note sull'orario" onChange={(e) => metti({ note: e.target.value })} />
      <div className="pp-ac-nuovo-azioni"><button type="button" className="pp-bottone" onClick={salva}>Salva orario</button><button type="button" className="pp-bottone pp-bottone-chiaro" onClick={() => setBozza(null)}>Annulla</button></div>
    </div> : <>
      {(o.entrata || o.uscita || o.note) && <p className="pp-riga-meta">{[o.entrata && `Entrata ${o.entrata}`, o.uscita && `uscita ${o.uscita}`].filter(Boolean).join(' · ')}{o.note ? `${o.entrata || o.uscita ? ' · ' : ''}${o.note}` : ''}</p>}
      <button type="button" className="pp-md-piu" onClick={() => setBozza(o)}>Modifica orario</button>
    </>}
  </section>;
}

