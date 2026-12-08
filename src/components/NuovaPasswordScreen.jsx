import React, { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import gemma from '../assets/poliedra-gemma-pastello.svg';

// Aperta dal link «Password dimenticata?» dell'email: la sessione di recupero
// è già attiva, qui si sceglie solo la nuova password.
export const PASSWORD_MIN = 8;

export function controllaNuovaPassword(password, conferma) {
  if (!password || password.length < PASSWORD_MIN) return `La password deve avere almeno ${PASSWORD_MIN} caratteri.`;
  if (password !== conferma) return 'Le due password non coincidono.';
  return '';
}

export default function NuovaPasswordScreen({ onFatto }) {
  const [password, setPassword] = useState('');
  const [conferma, setConferma] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const salva = async (e) => {
    e.preventDefault();
    const problema = controllaNuovaPassword(password, conferma);
    if (problema) { setErr(problema); return; }
    setErr('');
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setErr(/different from the old/i.test(error.message || '') ? 'Scegli una password diversa da quella vecchia.' : (error.message || 'Salvataggio non riuscito.'));
      return;
    }
    // Toglie dall'indirizzo i residui del link, poi entra nello studio.
    try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignora */ }
    onFatto();
  };

  const campo = { width: '100%', padding: '12px 13px', border: '1.5px solid #E2E8F0', borderRadius: 10, fontSize: 16, boxSizing: 'border-box' };
  const etichetta = { display: 'block', fontSize: 11, fontWeight: 700, color: '#4A5568', marginBottom: 5, textTransform: 'uppercase', letterSpacing: '0.05em' };

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg,#124E66,#1A6B8A)', padding: 20 }}>
      <div style={{ background: '#fff', borderRadius: 18, padding: '34px 26px', width: '100%', maxWidth: 380, boxShadow: '0 10px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <img src={gemma} alt="Poliedra" style={{ width: 60, height: 60, margin: '0 auto 12px', display: 'block' }} />
          <div style={{ fontSize: 20, fontWeight: 800, color: '#1A202C' }}>Nuova password</div>
          <div style={{ fontSize: 12, color: '#718096', marginTop: 2 }}>Scegli la password per accedere allo studio</div>
        </div>
        <form onSubmit={salva}>
          <div style={{ marginBottom: 14 }}>
            <label style={etichetta}>Nuova password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={PASSWORD_MIN} autoComplete="new-password" autoFocus style={campo} />
          </div>
          <div style={{ marginBottom: 18 }}>
            <label style={etichetta}>Ripeti password</label>
            <input type="password" value={conferma} onChange={(e) => setConferma(e.target.value)} required autoComplete="new-password" style={campo} />
          </div>
          {err && <div style={{ background: '#FDECEA', color: '#C53030', padding: '9px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, marginBottom: 14 }}>{err}</div>}
          <button type="submit" disabled={loading} style={{ width: '100%', padding: '13px 0', background: loading ? '#999' : '#1A6B8A', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 800, fontSize: 15, cursor: loading ? 'wait' : 'pointer' }}>
            {loading ? 'Salvataggio…' : 'Salva e accedi'}
          </button>
        </form>
      </div>
    </div>
  );
}
