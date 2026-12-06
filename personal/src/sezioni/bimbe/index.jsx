import { differito } from '../../Differito.jsx';
import { iconaTratto } from '../../cose/IconeCose.jsx';

// BIMBE (PO 2026-12-05): «Bimbe», app di Personal e app a sé sulla Home (/poliedron/bimbe/).
// Una scheda per bimba: dati, scuola, salute, taglie, attività, registro e contatti (lib/mieCose.js, tabella mie_cose).
const AppCose = differito(() => import('../../cose/AppCose.jsx'), 'AppCose');
export const bimbe = {
  id: 'bimbe', nome: 'Bimbe', Icona: iconaTratto('bimbe'), Vista: ({ ctx }) => <AppCose ambito="bimbe" ctx={ctx} />,
  pagine: {
    bimbe: { titolo: 'Bimbe', render: (p, { ctx }) => <AppCose ambito="bimbe" ctx={ctx} /> },
  },
};
