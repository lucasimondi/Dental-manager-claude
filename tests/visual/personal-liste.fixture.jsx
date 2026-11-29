// Synthetic-only fixture (SPESA-REGALI): the Spesa e regali app with a fake local session, Supabase answered by the test. No real data.
import { ARCHIVIO_STORAGE_KEY } from '../../personal/src/lib/archivioConfig.js';
const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const exp = Math.floor(Date.now() / 1000) + 86400;
const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u-test', exp, aud: 'authenticated', email: 'prova@example.com' })}.firma`;
localStorage.setItem(ARCHIVIO_STORAGE_KEY, JSON.stringify({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: { id: 'u-test', aud: 'authenticated', email: 'prova@example.com' } }));
await import('../../personal/src/personal.css');
const React = (await import('react')).default;
const { createRoot } = await import('react-dom/client');
const { AppListe } = await import('../../personal/src/liste/AppListe.jsx');
const { AppSola } = await import('../../personal/src/cose/AppSola.jsx');
const q = new URLSearchParams(location.search);
window.liTest = { toast: [] };
// Come in App.jsx: un ctx nuovo a ogni disegno (esegui e mostra fanno ridisegnare). Serve a riprodurre lo
// sfarfallio del 2026-11-29 (cancellazione ripetuta a ogni nuovo ctx).
function Prova() {
  const [, setGiro] = React.useState(0);
  const esegui = React.useCallback(async (fn) => { try { return await fn(); } finally { setGiro((g) => g + 1); } }, []); // stabile come in App.jsx
  const mostra = React.useCallback((t) => { window.liTest.toast.push(t); setGiro((g) => g + 1); }, []);
  const ctx = { esegui, mostra, versione: 0 }; // oggetto nuovo a ogni disegno, come in App.jsx
  React.useEffect(() => { const t = setInterval(() => setGiro((g) => g + 1), 400); return () => clearInterval(t); }, []); // App si ridisegna spesso (orologio, notifiche)
  return <div className="pp-app"><main className="pp-pagina"><AppListe ctx={ctx} /></main></div>;
}
createRoot(document.getElementById('root')).render(q.get('sola') ? <AppSola id="liste" /> : <Prova />);
