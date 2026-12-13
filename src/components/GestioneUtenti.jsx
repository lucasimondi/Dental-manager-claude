import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase.js';
import { C } from '../lib/utils';
import { Crd, Fld, Inp, Sel, Modal, Toast, Btn, Ic, Bdg, EmptyState } from './ui';
import { resolveTeamCapabilities, getCapabilityPresentation } from '../lib/roleLabels';
import { personaleVisibile } from '../lib/accessoPersonale.js';

export default function GestioneUtenti({ studioId, currentUserId, features, isStudioAdmin, vertical, si = null, onAccessoPersonale = null }) {
  const [utenti, setUtenti] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [invitaModal, setInvitaModal] = useState(false);
  const [form, setForm] = useState({ email: '', nome: '', ruolo: 'utente' });
  const [sending, setSending] = useState(false);
  const [capabilityRows, setCapabilityRows] = useState([]);

  useEffect(() => { loadUtenti(); }, []);

  const loadUtenti = async () => {
    setLoading(true);
    if (!studioId) { setUtenti([]); setCapabilityRows([]); setLoading(false); return; }
    const [{ data }, { data: assignments }] = await Promise.all([
      supabase.from('studio_users').select('*').eq('studio_id', studioId).order('created_at'),
      supabase.from('studio_user_capabilities').select('studio_id,user_id,capability').eq('studio_id', studioId),
    ]);
    if (data) setUtenti(data);
    if (assignments) setCapabilityRows(assignments);
    setLoading(false);
  };

  const maxUtenti = features?.max_utenti ?? null; // include il titolare nel conteggio
  const limiteRaggiunto = maxUtenti != null && (utenti.length + 1) >= maxUtenti;

  const invita = async () => {
    if (!form.email || !form.nome) return;
    if (limiteRaggiunto) { setToast(`Limite di ${maxUtenti} utenti del tuo piano raggiunto. Passa a un piano superiore per aggiungerne altri.`); return; }
    setSending(true);
    try {
      // 1. Crea record in studio_users
      const { error } = await supabase.from('studio_users').insert([{
        studio_id: studioId,
        email: form.email,
        nome: form.nome,
        ruolo: form.ruolo,
        stato: 'invitato',
      }]);
      if (error) throw error;

      // 2. Invia magic link via Supabase
      await supabase.auth.admin?.inviteUserByEmail?.(form.email) ||
        await supabase.auth.signInWithOtp({ email: form.email });

      setToast(`Invito inviato a ${form.email} ✓`);
      setInvitaModal(false);
      setForm({ email: '', nome: '', ruolo: 'utente' });
      loadUtenti();
    } catch (e) {
      setToast('Errore: ' + e.message);
    }
    setSending(false);
  };

  const cambiaRuolo = async (id, ruolo) => {
    const { error } = await supabase.from('studio_users').update({ ruolo }).eq('id', id);
    if (error) { setToast('Errore: ' + error.message); return; }
    setUtenti(prev => prev.map(u => u.id === id ? { ...u, ruolo } : u));
    setToast('Ruolo aggiornato ✓');
  };

  const toggleCapability = async (userId, capability, enabled) => {
    if (!isStudioAdmin || !studioId || !userId) return;
    const query = enabled
      ? supabase.from('studio_user_capabilities').delete().eq('studio_id',studioId).eq('user_id',userId).eq('capability',capability)
      : supabase.from('studio_user_capabilities').insert({ studio_id:studioId,user_id:userId,capability });
    const { error } = await query;
    if (error) { setToast('Capability non aggiornata: ' + error.message); return; }
    await loadUtenti();
    setToast('Capability aggiornata ✓');
  };

  const rimuovi = async (id, email) => {
    if (!confirm(`Rimuovere ${email} dallo studio?`)) return;
    const { error } = await supabase.from('studio_users').delete().eq('id', id);
    if (error) { setToast('Errore: ' + error.message); return; }
    setUtenti(prev => prev.filter(u => u.id !== id));
    setToast('Utente rimosso ✓');
  };

  const RUOLI = { admin: { label: 'Admin', color: C.pri }, utente: { label: 'Utente', color: C.suc } };
  const STATI = { attivo: { label: 'Attivo', color: C.suc }, invitato: { label: 'Invitato', color: C.war } };

  return (
    <div style={{ marginBottom: 20 }}>
      {toast && <Toast msg={toast} onDone={() => setToast('')} />}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: C.txt, display:'flex', alignItems:'center', gap:6 }}><Ic n="users" s={14} c={C.txt} />Team</div>
        {isStudioAdmin && (
          <Btn
            ch={limiteRaggiunto ? 'Limite raggiunto' : 'Invita utente'}
            ic={limiteRaggiunto ? 'lock' : 'plus'}
            sz="sm"
            v={limiteRaggiunto ? 'sec' : 'pri'}
            onClick={() => { if (limiteRaggiunto) { setToast(`Limite di ${maxUtenti} utenti raggiunto per il tuo piano.`); return; } setForm({ email: '', nome: '', ruolo: 'utente' }); setInvitaModal(true); }}
          />
        )}
      </div>
      {!isStudioAdmin && (
        <div style={{ fontSize: 11.5, color: C.txm, background: C.bg, borderRadius: 8, padding: '8px 12px', marginBottom: 12 }}>
          Solo gli admin dello studio possono invitare, cambiare ruolo o rimuovere utenti.
        </div>
      )}
      {maxUtenti != null && (
        <div style={{ fontSize: 11, color: limiteRaggiunto ? C.dan : C.txl, marginBottom: 12, marginTop: -8 }}>
          {utenti.length + 1}/{maxUtenti} utenti usati (incluso il titolare) nel piano attuale
        </div>
      )}

      {loading && <div style={{ textAlign: 'center', color: C.txl, padding: 20 }}>Caricamento...</div>}
      {!loading && utenti.length === 0 && (
        <EmptyState icon="users" title="Nessun altro utente" subtitle="Invita colleghi per condividere l'accesso allo studio" />
      )}

      {utenti.map(u => {
        const isMe = u.user_id === currentUserId;
        const ruolo = RUOLI[u.ruolo] || RUOLI.utente;
        const stato = STATI[u.stato] || STATI.invitato;
        const heldCapabilities = capabilityRows.filter((row) => row.user_id === u.user_id).map((row) => row.capability);
        const userCapabilities = new Set(heldCapabilities);
        const teamCapabilities = resolveTeamCapabilities(vertical, heldCapabilities);
        return (
          <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap:'wrap', padding: '12px 14px', background: isMe ? C.priL : C.bg, borderRadius: 10, marginBottom: 8, border: `1px solid ${isMe ? C.pri + '30' : C.brd}` }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: ruolo.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>{u.nome?.charAt(0)?.toUpperCase() || '?'}</span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: C.txt, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {u.nome} {isMe && <span style={{ fontSize: 10, color: C.pri }}>(tu)</span>}
              </div>
              <div style={{ fontSize: 11, color: C.txl, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.email}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
              <Bdg ch={ruolo.label} co={ruolo.color} />
              <Bdg ch={stato.label} co={stato.color} />
            </div>
            {!isMe && isStudioAdmin && (
              <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                <Sel value={u.ruolo} onChange={e => cambiaRuolo(u.id, e.target.value)}
                  style={{ fontSize: 11, padding: '4px 6px', width: 'auto' }}>
                  <option value="utente">Utente</option>
                  <option value="admin">Admin</option>
                </Sel>
                <button onClick={() => rimuovi(u.id, u.email)}
                  style={{ background: C.danL, border: 'none', borderRadius: 7, padding: '5px 7px', cursor: 'pointer' }}>
                  <Ic n="del" s={12} c={C.dan} />
                </button>
              </div>
            )}
            {isStudioAdmin && u.user_id && <div style={{ flexBasis:'100%',display:'flex',flexDirection:'column',gap:8,paddingTop:8,borderTop:`1px solid ${C.brd}` }}>
              <div style={{fontSize:10,fontWeight:800,color:C.txl,textTransform:'uppercase',letterSpacing:'0.06em'}}>Accessi</div>
              <div style={{display:'flex',gap:5,flexWrap:'wrap'}}>
                {teamCapabilities.map((capability) => {
                  const enabled=userCapabilities.has(capability);
                  const { label, description } = getCapabilityPresentation(capability, vertical);
                  return <button key={capability} type="button" aria-pressed={enabled} title={description} onClick={()=>toggleCapability(u.user_id,capability,enabled)}
                    style={{display:'flex',alignItems:'center',gap:4,border:`1px solid ${enabled?C.pri:C.brd}`,borderRadius:7,padding:'5px 8px',background:enabled?C.priL:C.sur,color:enabled?C.pri:C.txm,fontSize:10,fontWeight:700,cursor:'pointer'}}>{enabled&&<Ic n="ok" s={9} c={C.pri} />}{label}</button>;
                })}
              </div>
              {/* ACCESSO-PERSONALE (PO 2026-12-13): l'admin sceglie chi vede Personale; non su se stesso, per non chiudersi fuori. */}
              {onAccessoPersonale && !isMe && (() => {
                const vede = personaleVisibile(si, u.user_id);
                return <label style={{display:'flex',alignItems:'center',gap:8,fontSize:11.5,color:C.txt,cursor:'pointer'}}>
                  <input type="checkbox" checked={vede} onChange={(e)=>onAccessoPersonale(u.user_id, !e.target.checked)} style={{width:16,height:16,accentColor:C.pri}} />
                  <span><b>Vede Personale</b><span style={{color:C.txl}}> · {vede ? 'Studio e Personale' : 'solo Studio'}</span></span>
                </label>;
              })()}
            </div>}
          </div>
        );
      })}

      {/* MODAL INVITA */}
      {invitaModal && (
        <Modal title="Invita utente" icon="mail" onClose={() => setInvitaModal(false)}>
          <div style={{ fontSize: 12, color: C.txm, marginBottom: 14, lineHeight: 1.5 }}>
            L'utente riceverà un'email con il link per accedere allo studio.
          </div>
          <Fld label="Nome e cognome"><Inp value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} placeholder="es. Mario Rossi" /></Fld>
          <Fld label="Email"><Inp type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="email@esempio.it" /></Fld>
          <Fld label="Ruolo">
            <Sel value={form.ruolo} onChange={e => setForm(f => ({ ...f, ruolo: e.target.value }))}>
              <option value="utente">Utente — accesso completo</option>
              <option value="admin">Admin — accesso completo + gestione utenti</option>
            </Sel>
          </Fld>
          <div style={{ background: C.priL, borderRadius: 8, padding: '9px 12px', marginBottom: 10, display:'flex', alignItems:'flex-start', gap:6 }}>
            <Ic n="mail" s={12} c={C.pri} />
            <div style={{ fontSize: 11, color: C.pri, fontWeight: 600 }}>Verrà inviata un'email con il link di accesso a {form.email || 'questo indirizzo'}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <Btn ch="Annulla" v="sec" onClick={() => setInvitaModal(false)} full />
            <Btn ch={sending ? 'Invio...' : 'Invia invito'} onClick={invita} dis={!form.email || !form.nome || sending} full />
          </div>
        </Modal>
      )}
    </div>
  );
}
