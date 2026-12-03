// Synthetic-only fixture (RICERCA-AI): phone Home search bar answered by Poliedron AI, then the chat.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../personal/src/personal.css';
import '../../personal/src/pro.css';
import '../../personal/src/personale.css';
import { archivioDb } from '../../personal/src/lib/supabasePersonal.js';
import { CHAT_VUOTA } from '../../personal/src/lib/chat.js';
import { HomeTelefono } from '../../personal/src/sezioni/altro/HomeTelefono.jsx';
import { VistaPoliedron } from '../../personal/src/sezioni/poliedron/Poliedron.jsx';
archivioDb.auth.getSession = async () => ({ data: { session: { access_token: 't' } } }); // fake session, no network
const iniziale = new URLSearchParams(location.search).get('invia');
window.ricercaTest = { vai: [], aperti: [] };
function App() {
  const [vista, setVista] = useState(iniziale ? 'poliedron' : 'altro');
  const [chat, setChat] = useState(iniziale ? { ...CHAT_VUOTA, invia: iniziale } : CHAT_VUOTA);
  window.ricercaTest.chat = chat;
  const ctx = {
    esegui: async (fn) => fn(), aggiorna: () => {}, mostra: () => {}, versione: 0, sotto: null, fascicoli: [], impostazioni: { etichette: [] },
    vai: (v, s) => { window.ricercaTest.vai.push([v, s || null]); setVista(v); },
    apri: (p) => window.ricercaTest.aperti.push({ tipo: p.tipo, id: p.id || null }),
    apriAggiungi: () => {}, pagato: () => {}, chat, setChat,
  };
  return <div className={`pp-app pp-vista-${vista}`} style={{ padding: 16 }}>{vista === 'poliedron' ? <VistaPoliedron ctx={ctx} /> : <HomeTelefono ctx={ctx} />}</div>;
}
createRoot(document.getElementById('root')).render(<App />);
