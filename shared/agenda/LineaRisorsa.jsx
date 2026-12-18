import React from 'react';
import { orarioLinea } from './lineeRisorse.js';

// LINEA-ESTETICA: linea sottile sul bordo destro del giorno. La zona toccabile è più larga
// della linea (12 px) così si prende anche col dito; nel Giorno su computer c'è anche la scritta.
// LINEA-SPESSORE (PO 2026-12-16): tutte le linee con la stessa larghezza a schermo.
export default function LineaRisorsa({ a, top, height, spessore, colore, etichetta = null, conTesto = false, larghezzaTesto = 0, onOpen }) {
  const orario = orarioLinea(a);
  const descrizione = [orario, etichetta, a.tipo].filter(Boolean).join(' · ');
  return (
    <button type="button" className="agenda-linea-risorsa" data-appointment-id={a.id} aria-label={descrizione} title={descrizione}
      onClick={e => { e.stopPropagation(); onOpen?.(e); }}
      style={{ position: 'absolute', top, height, right: 0, width: conTesto ? larghezzaTesto : 12, zIndex: 3, padding: 0, border: 0, margin: 0, background: 'transparent', cursor: 'pointer', display: 'flex', justifyContent: 'flex-end', alignItems: 'stretch', gap: 6, font: 'inherit' }}>
      {conTesto && (
        <span style={{ flex: 1, minWidth: 0, textAlign: 'right', fontSize: 10.5, lineHeight: '13px', color: 'var(--agenda-linea-testo, #5a43c0)', paddingTop: 1, overflow: 'hidden' }}>
          <b style={{ fontVariantNumeric: 'tabular-nums' }}>{orario}</b>
          {height >= 28 && <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[etichetta, a.tipo].filter(Boolean).join(' · ')}</span>}
        </span>
      )}
      {/* Disegnata come bordo e non come sfondo: il bordo viene arrotondato sempre allo stesso numero
          di pixel dello schermo, lo sfondo no (su Android le linee venivano 5 o 6 px a seconda del giorno). */}
      <span aria-hidden="true" style={{ display: 'block', width: 0, marginRight: 1, borderRight: `${spessore}px solid ${colore}`, borderRadius: spessore, flexShrink: 0 }} />
    </button>
  );
}
