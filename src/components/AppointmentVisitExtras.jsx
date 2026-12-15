import React, { useEffect, useRef, useState } from 'react';
import { fetchSaldiPiani, aggregateSaldi } from '../lib/domain/incassiService.js';
import { prossimoStatoVoce } from '../lib/domain/visitaStato.js';
import { acquisisciDocumento, titoloDaFile, validaFile, ACCETTA_FILE } from '../lib/documentiStudio.js';
import { linkWhatsApp } from '../../shared/agenda/contatti.js';
import { today } from '../lib/utils.js';

// SCHEDA-VISITA-SEMPLIFICATA (PO 2026-12-15): saldo, piano di cura semplice, foto in scheda,
// «Non si è presentato». Nessuna nuova formula: saldo = get_saldo_piano (server), «Fatto oggi» =
// markTreatmentItemCompleted (stessa regola di Piani e Denti e cure).

export const euro = (n) => Number(n || 0).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
const PARCHEGGIATI = new Set(['rifiutato', 'annullato', 'archiviato']);

export function SaldoPaziente({ patient, plans }) {
  const [saldo, setSaldo] = useState(null);
  const ids = plans.filter((p) => p && String(p.pazienteId) === String(patient.id) && !PARCHEGGIATI.has(p.stato)).map((p) => p.id);
  const chiave = ids.join(',');
  useEffect(() => {
    let vivo = true;
    if (!ids.length) { setSaldo(0); return undefined; }
    fetchSaldiPiani(ids).then((mappa) => { if (vivo) setSaldo(Object.keys(mappa).length ? aggregateSaldi(Object.values(mappa)).saldo_piano : null); }).catch(() => { if (vivo) setSaldo(null); });
    return () => { vivo = false; };
  }, [chiave]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!(saldo > 0)) return null;
  return <p className="visit-saldo" role="status">Saldo aperto {euro(saldo)}</p>;
}

/** Plan rows the visit can tick: still to do, or done today. */
export function righePiano(plans, patientId) {
  const oggi = today();
  const piani = plans.filter((p) => p && String(p.pazienteId) === String(patientId) && ['attivo', 'accettato'].includes(p.stato));
  const righe = [];
  let fatte = 0, totali = 0;
  piani.forEach((piano) => (piano.voci || []).forEach((voce, index) => {
    totali += 1;
    if (voce.eseguita) fatte += 1;
    if (!voce.eseguita || voce.dataEsec === oggi) righe.push({ planId: piano.id, index, titolo: piano.titolo, nome: [voce.prestazione, voce.dente].filter(Boolean).join(' '), prezzo: Number(voce.prezzo || 0), oggi: !!voce.eseguita, stato: voce.eseguita ? 'fatto' : String(voce.stato || '').toLowerCase().replace(' ', '_') === 'in_corso' ? 'in_corso' : 'da_fare' });
  }));
  return { righe, fatte, totali, piani: piani.length };
}

// SCHEDA-VISITA-RITOCCHI (PO 2026-12-15): un tocco fa avanzare lo stato — da fare → in corso (arancione)
// → fatto oggi (verde) → di nuovo da fare, per correggere un errore. «In corso» usa voce.stato='in_corso',
// lo stesso valore che mapLegacyTreatmentStatus già riconosce; «fatto» usa markTreatmentItemCompleted.
const STATI = { da_fare: { label: 'Da fare', next: 'In corso' }, in_corso: { label: 'In corso', next: 'Fatto oggi' }, fatto: { label: 'Fatto oggi ✓', next: 'Da fare' } };
export function PianoCura({ patient, plans, setPlans, onOpenPatient, onOpenPlan }) {
  const { righe, fatte, totali, piani } = righePiano(plans, patient.id);
  const azioni = <div className="visit-card-links">{onOpenPatient && <button type="button" className="visit-link" onClick={onOpenPatient}>Apri scheda</button>}{onOpenPlan && <button type="button" className="visit-link" onClick={onOpenPlan}>Apri piano di cura</button>}</div>;
  if (!piani || !totali) return (onOpenPatient || onOpenPlan) ? <section className="visit-card visit-plan" aria-label="Piano di cura"><div className="visit-card-head"><h2>Piano di cura</h2>{azioni}</div><p className="visit-muted">{piani ? 'Nessuna cura nel piano.' : 'Nessun piano attivo.'}</p></section> : null;
  const avanza = (riga) => setPlans?.((cur) => cur.map((p) => (String(p.id) === String(riga.planId) ? prossimoStatoVoce(p, riga.index) : p)));
  return <section className="visit-card visit-plan" aria-label="Piano di cura">
    <div className="visit-card-head"><h2>Piano di cura</h2>{azioni}</div>
    <p className="visit-muted">{fatte} di {totali} cure fatte · tocca lo stato per cambiarlo</p>
    <div className="visit-progress" aria-hidden="true"><span style={{ width: `${Math.round((fatte / totali) * 100)}%` }} /></div>
    <ul className="visit-plan-list">{righe.slice(0, 8).map((r) => <li key={`${r.planId}-${r.index}`}>
      <span className={`visit-dot ${r.stato}`} aria-hidden="true" />
      <span className="visit-plan-text"><strong>{r.nome || 'Prestazione'}</strong><small>{euro(r.prezzo)}</small></span>
      <button type="button" className={`visit-state ${r.stato}`} disabled={!setPlans} aria-label={`${r.nome}: ${STATI[r.stato].label}. Tocca per: ${STATI[r.stato].next}`} onClick={() => avanza(r)}>{STATI[r.stato].label}</button>
    </li>)}</ul>
  </section>;
}

const TIPI_FOTO = [['documento', 'Foto clinica'], ['referto', 'RX / referto'], ['consenso', 'Consenso firmato'], ['altro', 'Altro documento']];

export function AcquisisciInScheda({ patient, db, studioId, onSaved, onClose }) {
  const [tipo, setTipo] = useState('documento'), [stato, setStato] = useState(''), [errore, setErrore] = useState(''), [salvando, setSalvando] = useState(false);
  const foto = useRef(null), file = useRef(null);
  const prendi = async (f) => {
    if (!f) return;
    setErrore(''); setStato(''); setSalvando(true);
    try {
      validaFile(f);
      const nome = TIPI_FOTO.find(([id]) => id === tipo)?.[1] || 'Documento';
      await acquisisciDocumento(db, { studioId, file: f, titolo: titoloDaFile(f.name) && !/^image|^IMG|^PXL|^\d/.test(f.name) ? titoloDaFile(f.name) : `${nome} ${today()}`, tipo, pazienteId: patient.id });
      setStato('Salvato nella scheda del paziente.'); onSaved?.();
    } catch (e) { setErrore(e.message); } finally { setSalvando(false); if (foto.current) foto.current.value = ''; if (file.current) file.current.value = ''; }
  };
  return <div className="visit-sheet-layer"><div className="visit-sheet" role="dialog" aria-modal="true" aria-label="Aggiungi foto o documento">
    <h2>Aggiungi alla scheda</h2>
    <p className="visit-muted">Va nei documenti di {patient.nome} {patient.cognome}, con la data di oggi.</p>
    <div className="visit-chips" role="radiogroup" aria-label="Cosa stai acquisendo">{TIPI_FOTO.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={tipo === id} className={tipo === id ? 'on' : ''} onClick={() => setTipo(id)}>{label}</button>)}</div>
    <input ref={foto} type="file" accept="image/*" capture="environment" hidden onChange={(e) => prendi(e.target.files?.[0])} />
    <input ref={file} type="file" accept={ACCETTA_FILE} hidden onChange={(e) => prendi(e.target.files?.[0])} />
    <button type="button" className="visit-option" disabled={salvando || !studioId} onClick={() => foto.current?.click()}><strong>Scatta foto</strong><small>Fotocamera, salvata subito in scheda</small></button>
    <button type="button" className="visit-option" disabled={salvando || !studioId} onClick={() => file.current?.click()}><strong>Scegli foto o file</strong><small>Galleria, PDF o documento scansionato</small></button>
    {salvando && <p role="status">Salvataggio…</p>}{stato && <p role="status" className="visit-ok">{stato}</p>}{errore && <p role="alert" className="visit-error">{errore}</p>}
    <button type="button" className="visit-sheet-close" onClick={onClose}>Chiudi</button>
  </div></div>;
}

const RICHIAMI = [[7, '1 settimana'], [14, '2 settimane'], [30, '1 mese']];

export function NonPresentato({ patient, appointment, onConfirm, onClose }) {
  const [giorni, setGiorni] = useState(7), [avvisa, setAvvisa] = useState(true), [errore, setErrore] = useState(''), [salvando, setSalvando] = useState(false);
  const wa = linkWhatsApp(patient.telefono, `Buongiorno ${patient.nome}, oggi l'abbiamo aspettata per l'appuntamento delle ${String(appointment.ora || '').slice(0, 5)}. Vuole riprenotare?`);
  const conferma = async () => {
    setSalvando(true); setErrore('');
    try { await onConfirm({ giorni }); if (avvisa && wa) window.open(wa, '_blank', 'noopener'); onClose(true); }
    catch (e) { setErrore(e.message || 'Non salvato. Riprova.'); setSalvando(false); }
  };
  return <div className="visit-sheet-layer"><div className="visit-sheet" role="dialog" aria-modal="true" aria-label="Non si è presentato">
    <h2>Non si è presentato</h2>
    <p className="visit-muted">L'appuntamento resta in agenda come «non presentato» e viene creato un richiamo.</p>
    <div className="visit-label">Richiamare tra</div>
    <div className="visit-segment" role="radiogroup" aria-label="Richiamare tra">{RICHIAMI.map(([g, label]) => <button key={g} type="button" role="radio" aria-checked={giorni === g} className={giorni === g ? 'on' : ''} onClick={() => setGiorni(g)}>{label}</button>)}</div>
    <label className="visit-switch"><span><strong>Scrivi subito su WhatsApp</strong><small>{wa ? 'Messaggio per riprenotare' : 'Nessun numero di telefono'}</small></span><input type="checkbox" checked={avvisa && !!wa} disabled={!wa} onChange={(e) => setAvvisa(e.target.checked)} /></label>
    {errore && <p role="alert" className="visit-error">{errore}</p>}
    <button type="button" className="visit-accent-button" disabled={salvando} onClick={conferma}>Segna assenza e crea richiamo</button>
    <button type="button" className="visit-sheet-close" onClick={() => onClose(false)}>Indietro</button>
  </div></div>;
}
