import { AppPassword } from '../../password/AppPassword.jsx';

// PASSWORD-MIE (PO 2026-12-14): in Personal la sezione Password è l'app cifrata con la Cassaforte (tabella
// password_mie dell'archivio). Il registro condiviso dello Studio (PASSWORD-PERSONALI) resta solo nello Studio.
export function VistaPassword({ ctx }) {
  // «nuova» (dal + dell'agenda) apre il modulo; altrimenti il testo arriva dalla ricerca.
  const nuova = ctx?.sotto === 'nuova';
  const cerca = typeof ctx?.sotto === 'string' && !nuova ? ctx.sotto : '';
  return <AppPassword ctx={ctx} cercaIniziale={cerca} nuovaSubito={nuova} />;
}
