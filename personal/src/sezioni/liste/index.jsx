import { differito } from '../../Differito.jsx';
import { iconaTratto } from '../../cose/IconeCose.jsx';

// SPESA-REGALI (PO 2026-11-28, mockup C «Blocco e cartelle» approvato): la lista della spesa da spuntare man mano e
// le idee regalo per persona (Giulia, Martina…, si aggiungono, anche «io»). App di Personal e app a sé sulla Home
// (/poliedron/liste/). Dati in lib/liste.js (tabelle regali_persone e liste_voci).
const AppListe = differito(() => import('../../liste/AppListe.jsx'), 'AppListe');
export const liste = {
  id: 'liste', nome: 'Spesa e regali', Icona: iconaTratto('liste'), Vista: ({ ctx }) => <AppListe ctx={ctx} />,
  pagine: {
    liste: { titolo: 'Spesa e regali', render: (p, { ctx }) => <AppListe ctx={ctx} /> },
  },
};
