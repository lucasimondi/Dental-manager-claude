import { differito } from '../../Differito.jsx';
import { iconaTratto } from '../../cose/IconeCose.jsx';

// BANCHE (PO 2026-11-28, mockup «misto A + B» approvato «Ok crea»): conti con IBAN e carte da copiare, e la Cassaforte
// con tutti i codici (numero intero, CVV, PIN, accessi all'home banking) cifrati nel browser. Si apre come finestra.
const AppBanche = differito(() => import('../../banche/AppBanche.jsx'), 'AppBanche');
export const banche = {
  id: 'banche', nome: 'Banche', Icona: iconaTratto('banche'), Vista: ({ ctx }) => <AppBanche ctx={ctx} />,
  pagine: {
    banche: { titolo: 'Banche', render: (p, { ctx }) => <AppBanche ctx={ctx} /> },
  },
};
