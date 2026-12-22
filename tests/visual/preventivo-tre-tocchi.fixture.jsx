// PREVENTIVO-TRE-TOCCHI — synthetic data only, in-memory archive, no network.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Piani from '../../src/components/Piani.jsx';
import PatientWorkspaceBoundary from '../../src/components/PatientWorkspaceBoundary.jsx';
import { salvaPiano } from '../../src/lib/pianoPersistenza.js';
import '../../src/styles.css';
import '../../src/styles/designTokens.css';
import '../../src/styles/pastelloTutto.css';
const q = new URLSearchParams(location.search);
if (q.get('tema') === 'dark') document.documentElement.dataset.theme = 'dark';
const v = (prestazione, dente, prezzo, eseguita = false) => ({ prestazione, dente, prezzo, eseguita, incassata: false });
const patients = [{ id: 7, nome: 'Paola', cognome: 'Sintetica' }, { id: 8, nome: 'Ugo', cognome: 'Prova' }];
const pl = (id, pazienteId, titolo, stato, voci, extra = {}) => ({ id, pazienteId, titolo, stato, voci, data: '2026-12-01', sconto: 0, scontoTipo: 'pct', scadenzaPagamento: '', ...extra });
const iniziali = [
  pl(1, 7, 'Impianto 36', 'attivo', [v('Impianto osteointegrato', '36', 1100), v('Corona in zirconio su impianto', '36', 750), v('Igiene orale', '', 90)], { sconto: 10 }),
  pl(2, 7, 'Ponte', 'attivo', [v('Ponte in ceramica', '13, 14, 15', 1500)]),
  pl(3, 8, 'Conservativa', 'attivo', [v('Otturazione', '46', 95)]),
  pl(4, 8, 'Protesi', 'accettato', [v('Scheletrato', '', 700)]),
];
const documenti = [
  { id: 'v', studio_id: 's', piano_id: 3, paziente_id: 8, data: '2026-12-09', created_at: '2026-12-09T09:00:00Z', numero: 'VALIDO', archiviato: false, plan_snapshot: iniziali[2], pdf_base64: 'data:application/pdf;base64,JVBERi0xLjQ=', paziente_nome: 'Ugo Prova', titolo: 'Conservativa' },
  { id: 'x', studio_id: 's', piano_id: 2, paziente_id: 7, data: '2026-12-08', created_at: '2026-12-08T09:00:00Z', numero: 'VECCHIO', archiviato: false, plan_snapshot: { ...iniziali[1], voci: [v('Ponte in ceramica', '13, 14, 15', 1400)] }, paziente_nome: 'Paola Sintetica', titolo: 'Ponte' },
];
window.__documenti = documenti; window.__condivisi = []; window.__stampe = []; window.print = () => { window.__stampe.push(document.querySelectorAll('.stampa-pdf img').length); }; window.__condividi = 'ok';
Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }) => { if (window.__condividi === 'scaduto') { window.__condividi = 'ok'; throw Object.assign(new Error('gesture'), { name: 'NotAllowedError' }); } window.__condivisi.push(files.map((f) => f.name)); } });
const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u', app_metadata: { studio_id: 's' } } } } }) }, from: (tabella) => {
  const f = []; let cambi = null, single = false, nuovo = null, da = 0, a = 999;
  const c = { select: () => c, eq: (k, val) => { f.push([k, val]); return c; }, or: () => c, in: () => c, is: () => c, gte: () => c, lte: () => c, limit: () => c, order: () => c, range: (x, y) => { da = x; a = y; return c; }, single: () => { single = true; return c; }, maybeSingle: () => { single = true; return c; }, upsert: (r) => { nuovo = r; return c; }, update: (x) => { cambi = x; return c; }, not: (k) => { f.push([k, '*']); return c; }, insert: () => c,
    then: (res, rej) => { if (tabella !== 'preventivi') return Promise.resolve({ data: single ? null : [], error: null }).then(res, rej);
      if (nuovo && !documenti.some((d) => d.id === nuovo.id)) documenti.push({ ...nuovo, archiviato: false, created_at: new Date().toISOString() });
      const righe = documenti.filter((d) => f.every(([k, val]) => (val === '*' ? d[k] != null : String(d[k]) === String(val)))); if (cambi) righe.forEach((d) => Object.assign(d, cambi));
      return Promise.resolve({ data: single ? righe[0] : righe.slice(da, a + 1), error: null }).then(res, rej); } };
  return c; } };
const pricelist = [['Otturazione', 95], ['Devitalizzazione', 180], ['Estrazione', 80], ['Impianto osteointegrato', 1100], ['Corona su impianto', 750], ['Ponte in ceramica', 1500], ['Igiene orale', 80]].map(([nome, prezzo], i) => ({ id: i + 1, nome, prezzo }));
function Fixture() {
  const [plans, setPlans] = useState(iniziali); window.__plans = plans;
  const db = { getById: async (t, id) => (t === 'dm_p' ? patients.find((p) => p.id === id) : window.__plans.find((p) => p.id === id)), getAll: async () => window.__plans, insert: async (t, r) => ({ ...r, id: 100 + window.__plans.length }), update: async (t, id, cambi) => { window.__plans = window.__plans.map((p) => (p.id === id ? { ...p, ...cambi } : p)); } };
  const salva = (r) => salvaPiano({ ...r, db, onApplied: (row) => { window.__plans = window.__plans.some((p) => p.id === row.id) ? window.__plans.map((p) => (p.id === row.id ? row : p)) : [...window.__plans, row]; setPlans(window.__plans); } });
  const si = { nome: 'Studio Test' }, prenota = (id) => { window.__prenota = id; };
  return <div style={{ padding: 16 }}>{q.get('vista') === 'scheda'
    ? <PatientWorkspaceBoundary paz={patients[0]} plans={plans} setPlans={setPlans} payments={[]} setPayments={() => {}} appointments={[]} si={si} features={{}} pricelist={pricelist} documentClient={client} onSalvaPiano={salva} onNuovoPiano={() => { window.__altrove = true; }} onNuovoAppuntamento={prenota} onClose={() => {}} richiami={[]} setRichiami={() => {}} setPatients={() => {}} />
    : <Piani patients={patients} plans={plans} setPlans={setPlans} payments={[]} setPayments={() => {}} pricelist={pricelist} si={si} onSalvaPiano={salva} onNuovoAppuntamento={prenota} onOpenPaz={() => {}} quoteClient={client} />}</div>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
