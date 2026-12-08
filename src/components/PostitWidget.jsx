import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AREE_NOTE, aggiungiNota, aggiornaNota, eliminaNota, leggiNote, scadenzaDisponibile } from '../../shared/note/note.js';
import { attivitaDaPostit, cartaPostit, daGuardare, etichettaScadenza, ordinaPostit, righePostit, spuntaRiga, statoScadenza } from '../lib/postit.js';
import './PostitWidget.css';

/* HOME-STILE-A (PO 2026-12-08): «un widget con i fogli tipo post-it che posso compilare… molto user
   friendly ma con le cose giuste». I fogli sono le Note private dell'utente (note_personali): quello
   che si scrive qui si ritrova in Strumenti › Note. Scrivi e premi Invio; «-» all'inizio della riga =
   casella da spuntare; puntina, colore (area), data «entro il…», trasforma in attività del team. */

const quando = (iso) => {
  if (!iso) return '';
  const d = new Date(iso), oggi = new Date();
  if (d.toDateString() === oggi.toDateString()) return `oggi ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
};

function ScegliColore({ valore, onScegli, etichetta }) {
  return (
    <span className="postit-colori" role="radiogroup" aria-label={etichetta}>
      {AREE_NOTE.map((a) => (
        <button key={a.id} type="button" role="radio" aria-checked={valore === a.id} title={a.nome} aria-label={a.nome}
          className={valore === a.id ? 'on' : ''} style={{ background: cartaPostit(a.id) }} onClick={() => onScegli(a.id)} />
      ))}
    </span>
  );
}

function Foglio({ nota, paziente, occupato, onAggiorna, onElimina, onAttivita, onApriPaziente }) {
  const [modifica, setModifica] = useState(false);
  const [testo, setTesto] = useState(nota.testo);
  const [conferma, setConferma] = useState(false);
  const [data, setData] = useState(false);
  useEffect(() => { if (!modifica) setTesto(nota.testo); }, [nota.testo, modifica]);
  const righe = righePostit(nota.testo);
  const stato = statoScadenza(nota.scadenza);
  const area = AREE_NOTE.find((a) => a.id === nota.area) || AREE_NOTE[AREE_NOTE.length - 1];
  const salva = () => {
    setModifica(false);
    if (testo.trim() && testo !== nota.testo) onAggiorna(nota, { testo });
    else setTesto(nota.testo);
  };
  return (
    <article className={`postit${nota.fissata ? ' postit--fissato' : ''}${stato ? ` postit--${stato}` : ''}`} style={{ background: cartaPostit(nota.area) }} aria-busy={occupato}>
      {nota.fissata && <span className="postit__puntina" aria-hidden="true" />}
      {modifica ? (
        <textarea className="postit__testo-edit" aria-label="Modifica post-it" value={testo} autoFocus rows={5}
          onChange={(e) => setTesto(e.target.value)} onBlur={salva}
          onKeyDown={(e) => { if (e.key === 'Escape') { setTesto(nota.testo); setModifica(false); } if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) salva(); }} />
      ) : (
        <div className="postit__corpo">
          {righe.map((r, i) => r.tipo === 'casella' ? (
            <label key={r.indice} className={`postit__casella${r.fatta ? ' fatta' : ''}`}>
              <input type="checkbox" checked={r.fatta} disabled={occupato} onChange={() => onAggiorna(nota, { testo: spuntaRiga(nota.testo, r.indice) })} />
              <span>{r.testo}</span>
            </label>
          ) : (
            <button key={r.indice} type="button" className={`postit__riga${i === 0 && righe.length > 1 ? ' postit__riga--titolo' : ''}`} onClick={() => setModifica(true)} title="Clicca per modificare">
              {r.testo || ' '}
            </button>
          ))}
        </div>
      )}
      <div className="postit__meta">
        <span className="postit__chip">{area.nome}</span>
        {paziente && <button type="button" className="postit__chip postit__chip--link" onClick={() => onApriPaziente(paziente)} title="Apri la scheda">{paziente.nome} {paziente.cognome}</button>}
        {stato && <span className={`postit__chip postit__chip--${stato}`}>{etichettaScadenza(nota.scadenza)}</span>}
        {!stato && <span className="postit__quando">{quando(nota.updated_at || nota.created_at)}</span>}
      </div>
      {data && (
        <div className="postit__data">
          <label>Entro il <input type="date" defaultValue={nota.scadenza || ''} autoFocus
            onChange={(e) => { onAggiorna(nota, { scadenza: e.target.value || null }); setData(false); }} /></label>
          {nota.scadenza && <button type="button" onClick={() => { onAggiorna(nota, { scadenza: null }); setData(false); }}>Togli data</button>}
          <button type="button" onClick={() => setData(false)}>Chiudi</button>
        </div>
      )}
      {conferma ? (
        <div className="postit__azioni postit__azioni--conferma" role="group" aria-label="Conferma eliminazione">
          <span>Eliminare il post-it?</span>
          <button type="button" className="postit__azione postit__azione--pericolo" onClick={() => onElimina(nota)}>Elimina</button>
          <button type="button" className="postit__azione" onClick={() => setConferma(false)}>No</button>
        </div>
      ) : (
        <div className="postit__azioni" role="group" aria-label="Azioni del post-it">
          <button type="button" className="postit__azione" aria-pressed={nota.fissata} disabled={occupato} onClick={() => onAggiorna(nota, { fissata: !nota.fissata })}>{nota.fissata ? 'Stacca' : 'Fissa'}</button>
          {scadenzaDisponibile() && <button type="button" className="postit__azione" disabled={occupato} onClick={() => setData((v) => !v)}>Data</button>}
          <button type="button" className="postit__azione" disabled={occupato} onClick={() => onAttivita(nota)} title="Crea un'attività per il team con questo testo">In attività</button>
          <button type="button" className="postit__azione" disabled={occupato} onClick={() => setModifica(true)}>Modifica</button>
          <button type="button" className="postit__azione postit__azione--x" disabled={occupato} onClick={() => setConferma(true)} aria-label="Elimina post-it" title="Elimina">✕</button>
        </div>
      )}
    </article>
  );
}

export default function PostitWidget({ db, studioId, patients = [], onOpenPaz, onApriNote, onToast, size = 'wide' }) {
  const [note, setNote] = useState(null);
  const [errore, setErrore] = useState('');
  const [occupato, setOccupato] = useState(null);
  const [nuovo, setNuovo] = useState('');
  const [area, setArea] = useState('studio');
  const nuovoRef = useRef(null);

  const carica = useCallback(async () => {
    try { setNote(await leggiNote(db)); setErrore(''); } catch (e) { setErrore(e.message); setNote([]); }
  }, [db]);
  useEffect(() => { carica(); }, [carica]);

  const esegui = async (id, fn) => {
    setOccupato(id);
    try { await fn(); setErrore(''); } catch (e) { setErrore(e.message); } finally { setOccupato(null); }
  };
  const sostituisci = (riga) => setNote((xs) => (xs || []).map((n) => (n.id === riga.id ? riga : n)));

  const attacca = () => esegui('nuovo', async () => {
    if (!nuovo.trim()) return;
    const riga = await aggiungiNota(db, { studioId, testo: nuovo, area });
    setNote((xs) => [riga, ...(xs || [])]);
    setNuovo('');
    nuovoRef.current?.focus();
  });
  const aggiorna = (nota, modifiche) => esegui(nota.id, async () => sostituisci(await aggiornaNota(db, nota.id, modifiche)));
  const elimina = (nota) => esegui(nota.id, async () => { await eliminaNota(db, nota.id); setNote((xs) => (xs || []).filter((n) => n.id !== nota.id)); });
  const inAttivita = (nota) => esegui(nota.id, async () => {
    const { error } = await db.from('todos').insert([attivitaDaPostit(nota)]);
    if (error) throw new Error('Attività non creata: riprova.');
    onToast && onToast('Attività creata: la trovi in Attività e promemoria');
  });

  const ordinate = useMemo(() => ordinaPostit(note || []), [note]);
  const quanti = size === 'wide' ? 7 : 3;
  const visibili = ordinate.slice(0, quanti);
  const urgenti = daGuardare(note || []);
  const pazientePer = (id) => (id == null ? null : patients.find((p) => String(p.id) === String(id)) || null);

  return (
    <section className={`postit-widget postit-widget--${size}`} aria-label="Post-it">
      <div className="postit-widget__testa">
        <h2>Post-it</h2>
        {urgenti > 0 && <span className="postit-widget__badge">{urgenti} da fare entro oggi</span>}
        <span className="postit-widget__nota">solo tuoi</span>
        {onApriNote && <button type="button" className="postit-widget__link" onClick={onApriNote}>Tutte le note{note && note.length > quanti ? ` (${note.length})` : ''}</button>}
      </div>
      {errore && <p className="postit-widget__errore" role="alert">{errore}</p>}
      <div className="postit-griglia">
        <div className="postit postit--nuovo" style={{ background: cartaPostit(area) }}>
          <textarea ref={nuovoRef} aria-label="Scrivi un post-it" placeholder={'Scrivi un post-it…\nInvio per attaccarlo, «-» per una lista'} value={nuovo} rows={4}
            disabled={occupato === 'nuovo'}
            onChange={(e) => setNuovo(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); attacca(); } }} />
          <div className="postit__meta">
            <ScegliColore valore={area} onScegli={setArea} etichetta="Colore del nuovo post-it" />
            <button type="button" className="postit__azione postit__azione--attacca" disabled={!nuovo.trim() || occupato === 'nuovo'} onClick={attacca}>Attacca</button>
          </div>
        </div>
        {note === null && <div className="postit postit--vuoto">Caricamento…</div>}
        {visibili.map((n) => (
          <Foglio key={n.id} nota={n} paziente={pazientePer(n.paziente_id)} occupato={occupato === n.id}
            onAggiorna={aggiorna} onElimina={elimina} onAttivita={inAttivita} onApriPaziente={(p) => onOpenPaz && onOpenPaz(p, 'info')} />
        ))}
      </div>
    </section>
  );
}
