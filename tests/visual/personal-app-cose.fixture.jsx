// Synthetic-only fixture (APP-AUTO-CASA-SALUTE): Auto / Casa / Salute with a fake local session, Supabase answered by the test. No real data.
import { ARCHIVIO_STORAGE_KEY } from '../../personal/src/lib/archivioConfig.js';
const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const exp = Math.floor(Date.now() / 1000) + 86400;
const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u-test', exp, aud: 'authenticated', email: 'prova@example.com' })}.firma`;
localStorage.setItem(ARCHIVIO_STORAGE_KEY, JSON.stringify({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: { id: 'u-test', aud: 'authenticated', email: 'prova@example.com' } }));
await import('../../personal/src/personal.css');
const React = (await import('react')).default;
const { createRoot } = await import('react-dom/client');
const { AppCose } = await import('../../personal/src/cose/AppCose.jsx');
const { AppSola } = await import('../../personal/src/cose/AppSola.jsx');
const cornice = new URLSearchParams(location.search).get('cornice') === '1';
let Cornice = null;
if (cornice) { // BIMBE-CASA: same shell as App.jsx with the new phone frame (header, pp-contenuto, phone bar, Start bar styles).
  await import('../../personal/src/pro.css'); await import('../../personal/src/personale.css'); await import('../../personal/src/pastello.css'); await import('../../personal/src/barra.css');
  const { applicaCornice, leggiCornice } = await import('../../personal/src/lib/cornice.js');
  applicaCornice(document.documentElement, leggiCornice());
  Cornice = (await import('../../personal/src/BarraTelefono.jsx')).CorniceTelefono;
}
const q = new URLSearchParams(location.search), ambito = q.get('ambito') || 'auto';
window.acTest = { toast: [], aperte: [] };
const ctx = { esegui: async (fn) => fn(), mostra: (t) => window.acTest.toast.push(t), apri: (p) => window.acTest.aperte.push(p), versione: 0 };
createRoot(document.getElementById('root')).render(q.get('sola')
  ? <AppSola id={ambito} famiglia={q.get('famiglia') === '1'} />
  : cornice
    ? <div className={`pp-app pp-vista-${ambito}${innerWidth <= 719 ? ' pp-barra-nuova' : ''}`}>
        <header className="pp-testata"><div className="pp-testata-titoli"><button className="pp-brand"><span>Poliedron <small>PERSONAL</small></span></button><h1>Bimbe</h1></div></header>
        <main className="pp-contenuto"><AppCose ambito={ambito} ctx={ctx} /></main>
        {innerWidth <= 719 && <Cornice vista={ambito} conteggi={{}} vai={() => {}} aggiungi={() => {}} setChat={() => {}} onTutte={() => {}} />}
      </div>
    : <div className="pp-app"><main className="pp-pagina"><AppCose ambito={ambito} ctx={ctx} /></main></div>);
