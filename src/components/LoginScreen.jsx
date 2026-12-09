import React, { useState } from 'react';
import RegisterScreen from './RegisterScreen.jsx';
import { supabase } from '../lib/supabase.js';
import gemma from '../assets/poliedra-gemma-pastello.svg';

export default function LoginScreen({ onLogin, brand = 'Poliedra' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  // «Password dimenticata?»: stessa schermata, si chiede solo l'email.
  const [recupero, setRecupero] = useState(false);
  const [inviato, setInviato] = useState(false);

  const inviaRecupero = async (e) => {
    e.preventDefault();
    if (!email) return;
    setErr('');
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + window.location.pathname,
    });
    setLoading(false);
    if (error) { setErr(messaggioRecupero(error)); return; }
    setInviato(true);
  };

  const cambiaModo = (r) => { setRecupero(r); setInviato(false); setErr(''); setPassword(''); };

  const submit = async (e) => {
    e.preventDefault();
    if (!email || !password) return;
    setErr('');
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setErr(error.message === 'Invalid login credentials' ? 'Email o password errati.' : error.message);
      return;
    }
    onLogin(data.user);
  };

  if (showRegister) return <RegisterScreen onBack={() => setShowRegister(false)} />;

  return (
    <div style={{
      minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg,#124E66,#1A6B8A)', padding: 20,
    }}>
      <div style={{
        background: '#fff', borderRadius: 18, padding: '34px 26px', width: '100%',
        maxWidth: 380, boxShadow: '0 10px 40px rgba(0,0,0,0.25)',
      }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <img src={gemma} alt="Poliedra" style={{ width: 60, height: 60, margin: '0 auto 12px', display: 'block' }} />
          <div style={{ fontSize: 20, fontWeight: 800, color: '#1A202C' }}>{brand}</div>
          <div style={{ fontSize: 12, color: '#718096', marginTop: 2 }}>{recupero ? 'Recupera la password' : 'Accedi al tuo studio'}</div>
        </div>
        {recupero ? (
          <form onSubmit={inviaRecupero}>
            {inviato ? (
              <div role="status" style={{ background: '#E6F4EA', color: '#276749', padding: '11px 12px', borderRadius: 8, fontSize: 13, fontWeight: 600, marginBottom: 14, lineHeight: 1.4 }}>
                Se {email.trim()} è registrata, riceverai un'email con il link per scegliere una nuova password. Controlla anche lo spam.
              </div>
            ) : (
              <>
                <div style={{ fontSize: 13, color: '#4A5568', marginBottom: 14, lineHeight: 1.4 }}>
                  Scrivi la tua email: ti mandiamo un link per scegliere una nuova password.
                </div>
                <div style={{ marginBottom: 18 }}>
                  <label style={etichetta}>Email</label>
                  <input
                    type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoFocus
                    style={campo}
                  />
                </div>
                {err && <div style={erroreStile}>{err}</div>}
                <button type="submit" disabled={loading} style={bottone(loading)}>
                  {loading ? 'Invio in corso…' : 'Invia link'}
                </button>
              </>
            )}
            <div style={{ textAlign: 'center', marginTop: 16 }}>
              <button type="button" onClick={() => cambiaModo(false)} style={linkStile}>
                ← Torna all'accesso
              </button>
            </div>
          </form>
        ) : (<>
        <form onSubmit={submit}>
          <div style={{ marginBottom: 14 }}>
            <label style={{
              display: 'block', fontSize: 11, fontWeight: 700, color: '#4A5568', marginBottom: 5,
              textTransform: 'uppercase', letterSpacing: '0.05em',
            }}>
              Email
            </label>
            <input
              type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username"
              style={{ width: '100%', padding: '12px 13px', border: '1.5px solid #E2E8F0', borderRadius: 10, fontSize: 16, boxSizing: 'border-box' }}
            />
          </div>
          <div style={{ marginBottom: 18 }}>
            <label style={{
              display: 'block', fontSize: 11, fontWeight: 700, color: '#4A5568', marginBottom: 5,
              textTransform: 'uppercase', letterSpacing: '0.05em',
            }}>
              Password
            </label>
            <input
              type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password"
              style={{ width: '100%', padding: '12px 13px', border: '1.5px solid #E2E8F0', borderRadius: 10, fontSize: 16, boxSizing: 'border-box' }}
            />
          </div>
          {err && (
            <div style={{ background: '#FDECEA', color: '#C53030', padding: '9px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, marginBottom: 14 }}>
              {err}
            </div>
          )}
          <button
            type="submit" disabled={loading}
            style={{
              width: '100%', padding: '13px 0', background: loading ? '#999' : '#1A6B8A', color: '#fff',
              border: 'none', borderRadius: 10, fontWeight: 800, fontSize: 15, cursor: loading ? 'wait' : 'pointer',
            }}
          >
            {loading ? 'Accesso in corso…' : 'Accedi'}
          </button>
        </form>
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <button type="button" onClick={() => cambiaModo(true)} style={{ ...linkStile, color: '#1A6B8A', fontWeight: 700 }}>
            Password dimenticata?
          </button>
        </div>
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <button onClick={() => setShowRegister(true)} style={{ background: 'none', border: 'none', color: '#718096', fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>
            Nuovo studio? Registrati
          </button>
        </div>
        </>)}
      </div>
    </div>
  );
}

function messaggioRecupero(error) {
  const m = String(error?.message || '');
  if (error?.status === 429 || /rate limit|security purposes/i.test(m)) {
    return 'Troppe richieste ravvicinate. Riprova tra qualche minuto.';
  }
  return m || 'Invio non riuscito. Riprova.';
}

const etichetta = {
  display: 'block', fontSize: 11, fontWeight: 700, color: '#4A5568', marginBottom: 5,
  textTransform: 'uppercase', letterSpacing: '0.05em',
};
const campo = { width: '100%', padding: '12px 13px', border: '1.5px solid #E2E8F0', borderRadius: 10, fontSize: 16, boxSizing: 'border-box' };
const erroreStile = { background: '#FDECEA', color: '#C53030', padding: '9px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, marginBottom: 14 };
const linkStile = { background: 'none', border: 'none', color: '#718096', fontSize: 13, cursor: 'pointer', textDecoration: 'underline' };
const bottone = (loading) => ({
  width: '100%', padding: '13px 0', background: loading ? '#999' : '#1A6B8A', color: '#fff',
  border: 'none', borderRadius: 10, fontWeight: 800, fontSize: 15, cursor: loading ? 'wait' : 'pointer',
});
