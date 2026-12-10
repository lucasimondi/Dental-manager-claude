// CORNICE-PERSONAL (PO 2026-12-10): barra in basso del telefono Oggi · Documenti · Poliedron · Vita · Studio
// (mockup «Tutta l'app Personal — più snella»). La gemma al centro apre il foglio di Poliedron: chiedi o
// aggiungi. Sostituisce sul telefono la barra stile Windows, il + e Acquisisci; Start, notifiche e finestre
// restano quelli di prima (BarraApplicazioni resta montata, solo la sua barra è nascosta).
import { useEffect, useRef, useState } from 'react';
import { sectionDestination } from '../../shared/agenda/navigation.js';
import { VOCI_BARRA_TELEFONO, voceTelefonoAttiva } from './lib/cornice.js';
export { useCornice } from './lib/cornice.js';
import gemma from '../../src/assets/poliedra-gemma-pastello.svg';
import './barraTelefono.css';

const DISEGNI = {
  oggi: <path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  documenti: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  vita: <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>,
  studio: <path d="M8 3c-3 0-4 3-3.5 6 .4 2.5 1 4 1.5 7 .4 2 1 5 2.5 5s1.5-4 3.5-4 2 4 3.5 4 2.1-3 2.5-5c.5-3 1.1-4.5 1.5-7 .5-3-.5-6-3.5-6-2 0-2.5 1-4 1S10 3 8 3z" />,
};
const Icona = ({ id }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">{DISEGNI[id]}</svg>;

// Aggiunte rapide del foglio: id di ctx.aggiungi (lib/ingressi.js, Aggiungi.jsx).
export const AGGIUNTE_RAPIDE = [
  ['documentoNuovo', 'Documento', 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10'],
  ['spesa', 'Spesa', 'M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0'],
  ['evento', 'Impegno', 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4'],
  ['pagamento', 'Promemoria', 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4'],
  ['nota', 'Nota', 'M5 4h14v12l-4 4H5zM15 20v-4h4'],
  ['foto', 'Foto', 'M3 6h18v14H3zM8 11a2 2 0 1 0 0-.1M21 16l-5-5-9 9'],
];

export function BarraTelefono({ vista, conteggi = {}, vai, onGemma }) {
  const attiva = voceTelefonoAttiva(vista);
  const urgenti = Number(conteggi.urgenti) || 0;
  const tocca = (v) => {
    if (v.gemma) { onGemma(); return; }
    if (v.href) { window.location.assign(sectionDestination(v.href, v.href)); return; }
    vai(v.vai);
  };
  return (
    <nav className="ppb" aria-label="Navigazione principale">
      {VOCI_BARRA_TELEFONO.map((v) => (v.gemma
        ? <button key={v.id} type="button" className={`ppb-gemma${attiva === 'poliedron' ? ' attiva' : ''}`} onClick={() => tocca(v)} aria-label="Poliedron: chiedi o aggiungi" aria-haspopup="dialog">
            <img src={gemma} alt="" width="34" height="34" />
          </button>
        : <button key={v.id} type="button" className={`ppb-voce${attiva === v.id ? ' attiva' : ''}`} onClick={() => tocca(v)}
            aria-current={attiva === v.id ? 'page' : undefined} aria-label={v.id === 'oggi' && urgenti ? `Oggi, ${urgenti} urgenti` : v.nome}>
            <span className="ppb-pillola"><Icona id={v.id} />{v.id === 'oggi' && urgenti > 0 && <span className="ppb-numero" aria-hidden="true">{urgenti > 9 ? '9+' : urgenti}</span>}</span>
            <span className="ppb-nome">{v.nome}</span>
          </button>))}
    </nav>
  );
}

// Foglio della gemma: una casella per chiedere (va alla chat di Poliedron e parte subito) e le aggiunte più usate.
export function FoglioPoliedron({ onChiedi, onAggiungi, onTutte, onChat, onChiudi }) {
  const [testo, setTesto] = useState('');
  const casella = useRef(null);
  useEffect(() => {
    const tasto = (e) => { if (e.key === 'Escape') onChiudi(); };
    window.addEventListener('keydown', tasto);
    return () => window.removeEventListener('keydown', tasto);
  }, [onChiudi]);
  const invia = (e) => { e.preventDefault(); const q = testo.trim(); if (q) onChiedi(q); else casella.current?.focus(); };
  return (
    <div className="ppf-sfondo" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="ppf" role="dialog" aria-modal="true" aria-label="Poliedron">
        <span className="ppf-maniglia" aria-hidden="true" />
        <div className="ppf-testa">
          <img src={gemma} alt="" width="30" height="30" />
          <strong>Poliedron</strong>
          <button type="button" className="ppf-chiudi" onClick={onChiudi} aria-label="Chiudi"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        </div>
        <form className="ppf-chiedi" onSubmit={invia}>
          <input ref={casella} type="text" enterKeyHint="send" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Chiedi: «ricordami il bollo»" aria-label="Chiedi a Poliedron" />
          <button type="submit" aria-label="Invia a Poliedron"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></button>
        </form>
        <p className="ppf-etichetta">Oppure aggiungi subito</p>
        <div className="ppf-griglia">
          {AGGIUNTE_RAPIDE.map(([id, nome, d]) => (
            <button key={id} type="button" className="ppf-azione" onClick={() => onAggiungi(id)}>
              <span className="ppf-icona"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={d} /></svg></span>{nome}
            </button>
          ))}
        </div>
        <div className="ppf-piede">
          <button type="button" className="ppf-link" onClick={onTutte}>Tutte le aggiunte</button>
          <button type="button" className="ppf-link" onClick={onChat}>Apri la chat</button>
        </div>
      </div>
    </div>
  );
}

// La barra e il foglio della gemma insieme (App.jsx resta solo la cornice).
// Chiedi: la domanda va alla chat di Poliedron e parte subito (chat.invia, come dalla ricerca della Home).
export function CorniceTelefono({ vista, conteggi, vai, aggiungi, setChat, onTutte }) {
  const [aperto, setAperto] = useState(false);
  const chiudi = () => setAperto(false);
  return (
    <>
      <BarraTelefono vista={vista} conteggi={conteggi} vai={vai} onGemma={() => setAperto(true)} />
      {aperto && <FoglioPoliedron onChiudi={chiudi}
        onChiedi={(q) => { chiudi(); setChat((c) => ({ ...c, modo: 'ai', invia: q })); vai('poliedron', `domanda-${Date.now()}`); }}
        onAggiungi={(id) => { chiudi(); aggiungi(id); }} onTutte={() => { chiudi(); onTutte(); }} onChat={() => { chiudi(); vai('poliedron'); }} />}
    </>
  );
}
