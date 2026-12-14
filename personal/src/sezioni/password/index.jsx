import { differito } from '../../Differito.jsx';
// Sezione Password: le password di Luca cifrate con la Cassaforte (PASSWORD-MIE, PO 2026-12-14).
import { IconaLucchetto } from '../../Icone.jsx';
const VistaPassword = differito(() => import('./Password.jsx'), 'VistaPassword');

export const password = { id: 'password', nome: 'Password', Icona: IconaLucchetto, Vista: VistaPassword, pagine: {}, senzaPiu: true, senzaTitolo: true };
