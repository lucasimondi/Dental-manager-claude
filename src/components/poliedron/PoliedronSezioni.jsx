import React from 'react';
import { DockIc } from '../ui';
import './PoliedronSezioni.css';

/* NAV-TELEFONO 'gemma' (PO 2026-12-08: "fammi vedere se ci fosse solo Poliedron, e che da lì avremmo accesso a
   tutto"): senza barra in basso, il pannello di Poliedron apre con tutte le sezioni a cui l'utente ha accesso
   (le stesse del dock e della ricerca, già filtrate per permessi). Le azioni rapide restano sotto. */
function Voce({ voce, onApri, principale }) {
  return (
    <button type="button" className={`pol-sezioni__voce${principale ? ' is-principale' : ''}`} onClick={() => onApri?.(voce.id)}>
      <span className="pol-sezioni__icona" aria-hidden="true"><DockIc n={voce.icon} style="outline" s={22} c="currentColor" /></span>
      <span className="pol-sezioni__nome">{voce.label}</span>
    </button>
  );
}

export default function PoliedronSezioni({ sezioni, onApri }) {
  if (!sezioni) return null;
  return (
    <nav className="pol-sezioni" aria-label="Sezioni">
      <div className="pol-sezioni__titolo">VAI A</div>
      <div className="pol-sezioni__griglia">
        {sezioni.principali.map((voce) => <Voce key={voce.id} voce={voce} onApri={onApri} principale />)}
      </div>
      {sezioni.altre.length > 0 && (
        <>
          <div className="pol-sezioni__titolo">TUTTE LE SEZIONI</div>
          <div className="pol-sezioni__griglia">
            {sezioni.altre.map((voce) => <Voce key={voce.id} voce={voce} onApri={onApri} />)}
          </div>
        </>
      )}
    </nav>
  );
}
