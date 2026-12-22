import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Ic from './ui/Ic.jsx';
import { euroIt } from '../lib/documenti/preventivoPdf.js';
import { buildNewPlan, markTreatmentItemCompleted, paidOnPlan, treatmentItemRemovalMessage } from '../lib/domain/treatmentPlanService.js';
import { giaPreventivate, messaggioGiaPreventivate } from '../lib/domain/preventivoValidita.js';
import { controllaVoce, leggiImporto, listinoVoce, nettoVoce, pianiDi, pianoPerDenti, prossimoNomePiano, scriviImporto, suggerisci, voceModificata, vociNuove } from '../lib/domain/pianoDalDente.js';
import { suVoce } from '../lib/pianoPersistenza.js';
import { today } from '../lib/utils.js';
import './PianiPaziente.css';

/* PIANO-DAL-DENTE 2 (PO 2026-12-22: «il popup che si apre quando vengono selezionati i denti è tropo
   invasivo», «si deve poter selezionare più denti», «il menù a tendina … si deve aprire cliccando sul Tab
   per scrivere ma solo dopo e con le prestazioni rilevanti rispetto alle lettere»): una barra bassa.
   I denti si continuano a toccare; la tendina esce solo scrivendo; prezzo e sconto solo con un nome.
   Salvata la prestazione i denti si deselezionano (lo fa chi la usa, in onFatto). */
export const Tipo = ({ valore, onChange, nome }) => <span className="pdc-tipo" role="group" aria-label={`Tipo di ${nome}`}>
  {[['pct', '%', 'in percentuale'], ['eur', '€', 'in euro']].map(([id, segno, voce]) => <button type="button" key={id} aria-pressed={valore === id} aria-label={`${nome} ${voce}`} onClick={() => onChange(id)}>{segno}</button>)}
</span>;
const nomeDenti = (denti) => (denti.length ? `${denti.length > 1 ? 'Denti' : 'Dente'} ${denti.join(', ')}` : '');
const UNICA = /ponte|bridge|protesi|scheletrat|arcata/i;

/** `piano`: dove si aggiunge (null = piano nuovo chiamato `nomeNuovo`). `scegliPiano`: lo si sceglie qui.
 *  `modifica`: { indice, voce } per cambiare una voce del piano. */
export default function BarraPrestazione({ denti = [], etichetta, patient, plans = [], payments = [], pricelist = [], piano = null, nomeNuovo, scegliPiano = false, modifica = null, onSalvaPiano, onFatto, onChiudi }) {
  const iniziale = modifica ? listinoVoce(modifica.voce) : null;
  const [nome, setNome] = useState(modifica?.voce.prestazione || ''), [prezzo, setPrezzo] = useState(scriviImporto(iniziale?.prezzo));
  const [sconto, setSconto] = useState(scriviImporto(iniziale?.sconto)), [tipo, setTipo] = useState(iniziale?.tipo || 'pct');
  const [aMano, setAMano] = useState(!!modifica); // prezzo scritto a mano: non lo si sostituisce
  const [unica, setUnica] = useState(null), [tendina, setTendina] = useState(false);
  const [destinazione, setDestinazione] = useState(null), [conferma, setConferma] = useState(false), [togli, setTogli] = useState('');
  const [errore, setErrore] = useState(''), [occupato, setOccupato] = useState(false);
  const blocco = useRef(false), campo = useRef(null), id = useId();

  const aperti = pianiDi(plans, patient.id).filter((p) => ['attivo', 'accettato'].includes(p.stato || 'attivo'));
  const proposto = scegliPiano ? pianoPerDenti(plans, patient.id, denti) : null;
  const dove = !scegliPiano ? piano : destinazione === 'nuovo' ? null : aperti.find((p) => String(p.id) === destinazione) || proposto.piano;
  const daScegliere = scegliPiano && !destinazione && proposto.scegli;
  const titoloNuovo = String(nomeNuovo || '').trim() || prossimoNomePiano(plans, patient.id);

  const usate = useMemo(() => { const m = new Map(); for (const p of plans) for (const v of p.voci || []) m.set(v.prestazione, (m.get(v.prestazione) || 0) + 1); return m; }, [plans]);
  const proposte = useMemo(() => (tendina ? suggerisci(pricelist, nome, usate) : []), [tendina, pricelist, nome, usate]);
  const insieme = unica ?? UNICA.test(nome), volte = modifica || insieme ? 1 : Math.max(1, denti.length);
  const valori = { nome, prezzo: leggiImporto(prezzo), sconto: leggiImporto(sconto), tipo };
  const pulisci = () => { setErrore(''); setConferma(false); setTogli(''); };

  const scrivi = (testo) => {
    pulisci(); setNome(testo); setTendina(!!testo.trim()); setUnica(null);
    if (aMano) return;
    const esatta = pricelist.find((x) => String(x?.nome || '').trim().toLowerCase() === testo.trim().toLowerCase());
    setPrezzo(esatta ? scriviImporto(esatta.prezzo) : '');
  };
  const scegli = (x) => { pulisci(); setNome(x.nome); setPrezzo(scriviImporto(x.prezzo)); setAMano(false); setUnica(null); setTendina(false); campo.current?.blur(); };

  const lavora = async (azione) => {
    if (blocco.current) return;
    blocco.current = true; setOccupato(true); setErrore('');
    let fatto = null;
    try { fatto = await azione(); } catch (e) { setErrore(e?.message || 'Salvataggio non riuscito. Riprova.'); }
    blocco.current = false; setOccupato(false);
    if (fatto) onFatto(fatto);
  };
  const aggiorna = async (trasforma, testo) => { const dopo = await onSalvaPiano({ id: piano.id, trasforma }); return { testo, denti: [], prima: piano, dopo }; };
  const salva = () => lavora(async () => {
    const problema = controllaVoce(valori);
    if (problema) throw new Error(problema);
    if (modifica) return aggiorna(suVoce(modifica.indice, modifica.voce, (vv, i) => vv.map((v, j) => (j === i ? voceModificata(v, valori) : v))), 'Modifica salvata');
    if (daScegliere) throw new Error('Scegli in quale piano aggiungerla.');
    const nuove = vociNuove({ ...valori, denti, unica: insieme });
    const doppie = conferma ? [] : giaPreventivate(plans, patient.id, nuove);
    if (doppie.length) { setConferma(true); throw new Error(messaggioGiaPreventivate(doppie)); }
    const dopo = dove ? await onSalvaPiano({ id: dove.id, trasforma: (p) => ({ ...p, voci: [...(p.voci || []), ...nuove] }) })
      : await onSalvaPiano({ nuovo: { ...buildNewPlan({ pazienteId: patient.id, titolo: titoloNuovo, voci: nuove }), data: today() } });
    return { testo: `${nuove.length > 1 ? `${nuove.length} prestazioni` : nuove[0].prestazione} in ${dopo.titolo}`, denti, prima: dove, dopo };
  });
  const segnaEseguita = () => lavora(() => aggiorna((p) => { suVoce(modifica.indice, modifica.voce, (x) => x)(p); return markTreatmentItemCompleted(p, modifica.indice).plan; }, `${modifica.voce.prestazione} eseguita`));
  const rimuovi = () => {
    if (!togli) { setErrore(''); setTogli(treatmentItemRemovalMessage(piano, modifica.indice, paidOnPlan(payments, piano.id))); return; }
    lavora(async () => ({ ...await aggiorna(suVoce(modifica.indice, modifica.voce, (vv, k) => vv.filter((_, j) => j !== k)), 'Prestazione tolta'), tolta: modifica.indice }));
  };
  // Mentre si sceglie dalla tendina la barra resta bassa: prezzo e sconto escono dopo.
  const conNome = !!nome.trim() && !proposte.length, netto = nettoVoce(valori.prezzo, valori.sconto, tipo) * volte;

  return <div className="pdc-barra" role="group" aria-label="Prestazione">
    <div className="pdc-barra-testa">
      <strong aria-live="polite">{etichetta || nomeDenti(denti) || 'Senza dente'}</strong>
      {scegliPiano ? <label>in <select aria-label="Piano di cura" value={destinazione || (proposto.piano ? String(proposto.piano.id) : daScegliere ? '' : 'nuovo')} onChange={(e) => { pulisci(); setDestinazione(e.target.value); }}>
        {daScegliere && <option value="">scegli il piano</option>}
        {aperti.map((p) => <option key={p.id} value={String(p.id)}>{p.titolo || 'Piano di cura'}</option>)}
        <option value="nuovo">{prossimoNomePiano(plans, patient.id)} (nuovo)</option>
      </select></label> : <span />}
      <button type="button" className="pdc-tonda" aria-label={modifica ? 'Chiudi modifica' : denti.length ? 'Deseleziona i denti' : 'Chiudi'} disabled={occupato} onClick={onChiudi}><Ic n="x" s={18} c="currentColor" /></button>
    </div>
    <div className="pdc-barra-nome">
      <input ref={campo} role="combobox" aria-expanded={!!proposte.length} aria-controls={`${id}-lista`} aria-autocomplete="list" aria-label="Prestazione" autoComplete="off" autoCorrect="off" enterKeyHint="done" placeholder="Scrivi la prestazione" value={nome}
        onChange={(e) => scrivi(e.target.value)} onFocus={() => setTendina(!!nome.trim() && !modifica)} onBlur={() => setTendina(false)}
        onKeyDown={(e) => { if (e.key === 'Enter') { setTendina(false); e.currentTarget.blur(); } else if (e.key === 'Escape' && proposte.length) { e.stopPropagation(); setTendina(false); } }} />
      {!!proposte.length && <ul id={`${id}-lista`} role="listbox" aria-label="Prestazioni del listino">{proposte.map((x) => <li key={x.id} role="option" aria-selected="false" onPointerDown={(e) => e.preventDefault()} onClick={() => scegli(x)}><span>{x.nome}</span><span>{euroIt(x.prezzo)}</span></li>)}</ul>}
    </div>
    {conNome && !modifica && denti.length > 1 && <div className="pdc-barra-conta" role="group" aria-label="Come contare i denti"><button type="button" aria-pressed={!insieme} onClick={() => { pulisci(); setUnica(false); }}>Una per dente</button><button type="button" aria-pressed={insieme} onClick={() => { pulisci(); setUnica(true); }}>Una sola per tutti</button></div>}
    {conNome && <div className="pdc-barra-soldi">
      <label><small>{volte > 1 ? 'Prezzo a dente' : 'Prezzo'}</small><span className="pdc-campo"><input inputMode="decimal" placeholder="0" value={prezzo} onChange={(e) => { pulisci(); setAMano(true); setPrezzo(e.target.value); }} /><i>€</i></span></label>
      <div><label htmlFor={`${id}-sconto`}><small>Sconto</small></label><span className="pdc-campo"><input id={`${id}-sconto`} inputMode="decimal" placeholder="0" value={sconto} onChange={(e) => { pulisci(); setSconto(e.target.value); }} /><Tipo nome="Sconto" valore={tipo} onChange={(t) => { pulisci(); setTipo(t); }} /></span></div>
    </div>}
    {(errore || togli) && <p className="pdc-nota is-errore" role="alert">{errore || togli}</p>}
    {conNome && <div className="pdc-barra-azioni">
      {modifica && <button type="button" className="pdc-togli" disabled={occupato} onClick={rimuovi}>{togli ? 'Sì, togli' : 'Togli'}</button>}
      {modifica && !modifica.voce.eseguita && <button type="button" className="pdc-secondo" disabled={occupato} onClick={segnaEseguita}>Eseguita</button>}
      <button type="button" className="pdc-primo" disabled={occupato} onClick={salva}>{occupato ? 'Salvo…' : `${modifica ? 'Salva' : conferma ? 'Aggiungi comunque' : 'Aggiungi'} ${euroIt(netto)}`}</button>
    </div>}
  </div>;
}

/** «Aggiunta», con il tasto per metterne un'altra sugli stessi denti. Sparisce da sola. */
export function ConfermaPrestazione({ ultima, onAltra, onFine }) {
  const fine = useRef(onFine); fine.current = onFine;
  useEffect(() => { const t = setTimeout(() => fine.current(), 7000); return () => clearTimeout(t); }, [ultima]);
  return <div className="pdc-fatto" role="status"><span>{ultima.testo}</span>{!!ultima.denti?.length && <button type="button" onClick={() => onAltra(ultima.denti)}>Un’altra {ultima.denti.length > 1 ? 'sugli stessi denti' : `sul ${ultima.denti[0]}`}</button>}</div>;
}

/** La barra sopra la scheda del paziente, attaccata al fondo dello schermo o alla tastiera. */
export function BarraFissa({ children }) {
  const [sotto, setSotto] = useState(0);
  useLayoutEffect(() => {
    const v = window.visualViewport;
    const misura = () => setSotto(v ? Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)) : 0);
    v?.addEventListener('resize', misura); v?.addEventListener('scroll', misura); misura();
    return () => { v?.removeEventListener('resize', misura); v?.removeEventListener('scroll', misura); };
  }, []);
  return createPortal(<div className="pdc-fissa" style={{ bottom: sotto }}>{children}</div>, document.body);
}
