import React from 'react';
import { Ic } from './ui';

/* POL-UI-003 — premium desktop/tablet-large navigation sidebar.
   Visual-only shell around the app's real navigation: it renders the same
   `nav` items and calls the same `setPage` App.jsx already uses for the
   bottom nav / MobileDock. No routing logic lives here — see App.jsx for
   the single source of truth (`navVisibile`, `page`, `setPage`). Mobile
   keeps its existing MobileDock; this component only ever mounts when
   `!isMobile`.
   POL-UI-004 Recovery — `logoSrc` is resolved in App.jsx (studio's custom
   logo, falling back to the original per-vertical Poliedra asset) and
   rendered directly, restoring the original logo lockup.
   DESKTOP-GRAFICA (PO 2026-12-08): the same items, grouped (Lavoro di tutti i giorni first,
   then Pazienti e cassa, Gestione, Strumenti) so up to 19 voci read at a glance; only the
   list scrolls, Impostazioni and Esci stay at the bottom. Items not listed in a group
   (future ones) land in «Altro», so nothing visible can disappear. */
const GRUPPI = [
  { id: 'giorno', titolo: null, voci: ['home', 'studio', 'agenda', 'paz'] },
  { id: 'cassa', titolo: 'Pazienti e cassa', voci: ['piani', 'preventivi', 'paga', 'richiami', 'attivita'] },
  { id: 'gestione', titolo: 'Gestione', voci: ['listino', 'spese', 'controllo', 'archivio', 'wa'] },
  { id: 'strumenti', titolo: 'Strumenti', voci: ['poliedron', 'chat', 'note', 'password', 'agenteai'] },
];
const IN_FONDO = ['set'];

export function gruppiSidebar(nav) {
  const usati = new Set(IN_FONDO);
  const gruppi = GRUPPI.map((g) => {
    const voci = g.voci.map((id) => nav.find((n) => n.id === id)).filter(Boolean);
    voci.forEach((n) => usati.add(n.id));
    return { ...g, voci };
  });
  const altri = nav.filter((n) => !usati.has(n.id));
  if (altri.length) gruppi.push({ id: 'altro', titolo: 'Altro', voci: altri });
  return { gruppi: gruppi.filter((g) => g.voci.length), inFondo: nav.filter((n) => IN_FONDO.includes(n.id)) };
}

export default function PremiumSidebar({ nav, page, setPage, logoSrc, logoChiaroSrc, studioName, userName, onLogout }) {
  const { gruppi, inFondo } = gruppiSidebar(nav);
  const voce = (n) => (
    <button
      key={n.id}
      type="button"
      className={`premium-sidebar__item${page === n.id ? ' is-active' : ''}`}
      aria-current={page === n.id ? 'page' : undefined}
      title={n.l}
      onClick={() => setPage(n.id)}
    >
      <Ic n={n.ic} s={16} c={page === n.id ? '#fff' : 'currentColor'} />
      <span>{n.l}</span>
    </button>
  );
  return (
    <aside className="premium-sidebar">
      <div className="premium-sidebar__brand">
        {/* Pastello: barra chiara → logo con scritta scura; tema scuro → logo bianco (CSS sceglie quale si vede). */}
        <img src={logoChiaroSrc || logoSrc} alt={studioName || 'Poliedra'} className="premium-sidebar__logo premium-sidebar__logo--chiaro" />
        <img src={logoSrc} alt={studioName || 'Poliedra'} className="premium-sidebar__logo premium-sidebar__logo--scuro" />
      </div>

      <nav className="premium-sidebar__nav" aria-label="Navigazione principale">
        {gruppi.map((g) => (
          <div key={g.id} className="premium-sidebar__group" role="group" aria-label={g.titolo || 'Ogni giorno'}>
            {g.titolo && <div className="premium-sidebar__group-title" aria-hidden="true">{g.titolo}</div>}
            {g.voci.map(voce)}
          </div>
        ))}
      </nav>

      <div className="premium-sidebar__footer">
        {inFondo.map(voce)}
        <div className="premium-sidebar__account">
          <div className="premium-sidebar__identity">
            {studioName && <div className="premium-sidebar__studio">{studioName}</div>}
            {userName && <div className="premium-sidebar__user">{userName}</div>}
          </div>
          <button type="button" className="premium-sidebar__footer-btn premium-sidebar__logout" onClick={onLogout} aria-label="Esci" title="Esci">
            <Ic n="x" s={14} c="currentColor" /><span>Esci</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
