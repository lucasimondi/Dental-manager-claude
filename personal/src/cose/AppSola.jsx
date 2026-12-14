// APP-AUTO-CASA-SALUTE: Auto, Casa, Salute (o la Rubrica) aperta come app a sé (icona sulla Home del telefono). Solo l'app, a
// tutto schermo, con un link per tornare a Personal; stessa sessione e stessi dati di Personal.
import { useCallback, useState } from 'react';
import { AppCose } from './AppCose.jsx';
import { AppRubrica } from '../rubrica/AppRubrica.jsx';
import { AppListe } from '../liste/AppListe.jsx'; // SPESA-REGALI
import { AppBanche } from '../banche/AppBanche.jsx'; // BANCHE
import { BimbeCasa } from './BimbeCasa.jsx'; // BIMBE-COMPLETA
import { indirizzoPersonal } from '../lib/scan.js';
import { archivioDb } from '../lib/supabasePersonal.js';
import { APP_COSE } from '../lib/appCose.js';
import './cose.css';

// BIMBE-FAMIGLIA: `famiglia` = account della mamma o delle bimbe: solo Bimbe, senza documenti, con «Esci».
export function AppSola({ id, famiglia = false }) {
  const [toast, setToast] = useState(null);
  const mostra = useCallback((t) => { setToast(t); setTimeout(() => setToast((x) => (x === t ? null : x)), 2600); }, []);
  const esegui = useCallback(async (fn) => { try { return await fn(); } catch (e) { mostra(e.message || 'Errore'); return undefined; } }, [mostra]);
  return <div className="pp-app pp-ac-sola">
    <div className="pp-ac-sola-barra"><span>Poliedron · {APP_COSE[id]?.breve}</span>{famiglia ? <a href="#esci" onClick={(e) => { e.preventDefault(); archivioDb.auth.signOut({ scope: 'local' }); }}>Esci</a> : <a href={indirizzoPersonal()}>Apri Personal</a>}</div>
    <main className="pp-ac-sola-corpo">{id === 'rubrica' ? <AppRubrica ctx={{ esegui, mostra, versione: 0 }} /> : id === 'liste' ? <AppListe ctx={{ esegui, mostra, versione: 0 }} /> : id === 'banche' ? <AppBanche ctx={{ esegui, mostra, versione: 0 }} /> : id === 'bimbe' ? <BimbeCasa ctx={{ esegui, mostra, versione: 0 }} aParte famiglia={famiglia} /> : <AppCose ambito={id} ctx={{ esegui, mostra, versione: 0 }} aParte famiglia={famiglia} />}</main>
    {toast && <div className="pp-ac-sola-toast" role="status">{toast}</div>}
  </div>;
}
