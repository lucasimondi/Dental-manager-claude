// PREVENTIVO-TRE-TOCCHI — synthetic data only, in-memory archive, no network.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import Piani from '../../src/components/Piani.jsx';
import PatientWorkspaceBoundary from '../../src/components/PatientWorkspaceBoundary.jsx';
import { persistPatientEntry } from '../../src/lib/appointmentEntry.js';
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
window.__documenti = documenti; window.__condivisi = []; window.__condividi = 'ok';
Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }) => { if (window.__condividi === 'scaduto') { window.__condividi = 'ok'; throw Object.assign(new Error('gesture'), { name: 'NotAllowedError' }); } window.__condivisi.push(files.map((f) => f.name)); } });
const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u', app_metadata: { studio_id: 's' } } } } }) }, from: (tabella) => {
  const f = []; let single = false, nuovo = null, da = 0, a = 999;
  const c = { select: () => c, eq: (k, val) => { f.push([k, val]); return c; }, or: () => c, in: () => c, is: () => c, gte: () => c, lte: () => c, limit: () => c, order: () => c, range: (x, y) => { da = x; a = y; return c; }, single: () => { single = true; return c; }, maybeSingle: () => { single = true; return c; }, upsert: (r) => { nuovo = r; return c; }, update: () => c, insert: () => c,
    then: (res, rej) => { if (tabella !== 'preventivi') return Promise.resolve({ data: single ? null : [], error: null }).then(res, rej);
      if (nuovo && !documenti.some((d) => d.id === nuovo.id)) documenti.push({ ...nuovo, archiviato: false, created_at: new Date().toISOString() });
      const righe = documenti.filter((d) => f.every(([k, val]) => String(d[k]) === String(val)));
      return Promise.resolve({ data: single ? righe[0] : righe.slice(da, a + 1), error: null }).then(res, rej); } };
  return c; } };
const pricelist = [{ id: 1, nome: 'Otturazione', prezzo: 95 }];
function Fixture() {
  const [plans, setPlans] = useState(iniziali); window.__plans = plans;
  const db = { getById: async (t, id) => (t === 'dm_p' ? patients.find((p) => p.id === id) : window.__plans.find((p) => p.id === id)), getAll: async () => window.__plans, insert: async (t, r) => ({ ...r, id: 100 + window.__plans.length }), update: async () => {} };
  const salva = async (patient, draft) => { let savedPlan; const r = await persistPatientEntry({ db, patient, draft, onApplied: (k, row) => { if (k === 'plan') { savedPlan = row; setPlans((c) => (c.some((p) => p.id === row.id) ? c.map((p) => (p.id === row.id ? row : p)) : [...c, row])); } } }); return { ...r, savedPlan }; };
  const si = { nome: 'Studio Test' }, prenota = (id) => { window.__prenota = id; };
  return <div style={{ padding: 16 }}>{q.get('vista') === 'scheda'
    ? <PatientWorkspaceBoundary paz={patients[0]} plans={plans} setPlans={setPlans} payments={[]} setPayments={() => {}} appointments={[]} si={si} features={{}} pricelist={pricelist} documentClient={client} onSavePatientEntry={salva} onNuovoPiano={() => { window.__altrove = true; }} onNuovoAppuntamento={prenota} onClose={() => {}} richiami={[]} setRichiami={() => {}} setPatients={() => {}} />
    : <Piani patients={patients} plans={plans} setPlans={setPlans} payments={[]} setPayments={() => {}} pricelist={pricelist} si={si} onSavePatientEntry={salva} onNuovoAppuntamento={prenota} onOpenPaz={() => {}} quoteClient={client} />}</div>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
