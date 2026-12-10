import { differito } from '../../Differito.jsx';
import { IconaPerTe } from '../../Icone.jsx';
// CORNICE-PERSONAL (PO 2026-12-10): «Vita», una delle quattro porte della barra del telefono.
// Le cose di casa (Casa, Auto, Salute, Bimbe, Soldi, Spesa e regali) con la prossima cosa da sapere,
// poi tutte le altre app di Personal. Solo un ingresso: ogni app resta quella di prima.
const VistaVita = differito(() => import('./Vita.jsx'), 'VistaVita');

export const vita = { id: 'vita', nome: 'Vita', Icona: IconaPerTe, Vista: VistaVita, pagine: {}, senzaPiu: true };
