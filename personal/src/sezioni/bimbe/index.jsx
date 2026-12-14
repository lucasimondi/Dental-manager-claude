import { differito } from '../../Differito.jsx';
import { iconaTratto } from '../../cose/IconeCose.jsx';

// BIMBE (PO 2026-12-05): «Bimbe», app di Personal e app a sé sulla Home (/poliedron/bimbe/).
// Una scheda per bimba: dati, scuola, salute, taglie, attività, registro e contatti (lib/mieCose.js, tabella mie_cose).
// BIMBE-COMPLETA: la casa delle bimbe (Oggi, Agenda, Bimbe, Spese, Documenti, Salute).
const BimbeCasa = differito(() => import('../../cose/BimbeCasa.jsx'), 'BimbeCasa');
export const bimbe = {
  id: 'bimbe', nome: 'Bimbe', Icona: iconaTratto('bimbe'), Vista: ({ ctx }) => <BimbeCasa ctx={ctx} />,
  pagine: {
    bimbe: { titolo: 'Bimbe', render: (p, { ctx }) => <BimbeCasa ctx={ctx} /> },
  },
};
