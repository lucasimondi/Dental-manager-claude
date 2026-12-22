import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Ic from './ui/Ic.jsx';
import { lockPageScroll } from './ui/Modal.jsx';
import AnteprimaPdf from './AnteprimaPdf.jsx';
import { DENTAL_QUADRANTS } from '../lib/patientDentalOverview.js';
import { patientEntryViewport } from '../lib/patientEntryPresentation.js';
import { euroIt, totaliPreventivo } from '../lib/documenti/preventivoPdf.js';
import { buildNewPlan, markTreatmentItemCompleted, paidOnPlan, planTotals, treatmentItemRemovalMessage } from '../lib/domain/treatmentPlanService.js';
import { giaPreventivate, messaggioGiaPreventivate, preventiviResiNonValidi } from '../lib/domain/preventivoValidita.js';
import { controllaVoce, documentoDaPiano, leggiImporto, listinoVoce, nettoVoce, pianiDi, preventivoUguale, prossimoNomePiano, scriviImporto, voceModificata, vociNuove } from '../lib/domain/pianoDalDente.js';
import { suVoce } from '../lib/pianoPersistenza.js';
import { archivePreventivo, loadPreventivo, preventiviEmessiPiano, quoteRequestId } from '../lib/preventivi.js';
import { quotePdfFile, shareQuoteFiles } from '../lib/quoteFiles.js';
import { scaricaPdf } from '../lib/condivisionePdf.js';
import { puoStampare, stampaPdf } from '../lib/stampaPdf.js';
import { STATI_PIANO, useStatoPiano } from '../lib/statoPiano.js';
import { nomeListinoPaziente, useListini, usePricelistPaziente } from '../lib/listini.js';
import { normalizza } from '../lib/ricercaPazienti.js';
import { fmtD, today } from '../lib/utils.js';
import { supabase } from '../lib/supabase.js';
import './PianiPaziente.css';

/* PIANO-DAL-DENTE (PO 2026-12-22, mockup approvato): si parte dal piano di cura e dall'odontogramma.
   Dente toccato → pannello della prestazione (listino o a mano, prezzo, sconto % o €) → bozza del
   preventivo (voci scelte, ritocchi, sconto totale) → PDF da inviare, scaricare o stampare.
   Ogni passo si salva subito sul piano: niente da perdere se l'app si chiude. */
const MOLARE = 'M5 3Q8 1 12 3Q16 1 19 3Q23 7 19 15L17 25Q16 28 14 24L12 17L10 24Q8 28 7 25L5 15Q1 7 5 3Z';
const DENTE = 'M7 3Q12 1 17 3Q21 6 18 13L14 25Q12 28 10 25L6 13Q3 6 7 3Z';
const PANNELLO = { passo: 'scelta', denti: [], cerca: '', nome: '', prezzo: '', sconto: '', tipo: 'pct', unica: false, indice: null, fatto: '', conferma: false, togli: '' };
const numeri = (sede) => (String(sede || '').match(/\b[1-4][1-8]\b/g) || []).map(Number);
const dove = (v) => { const n = String(v.dente || '').trim(); return !n ? 'Bocca' : numeri(n).length > 1 ? `Denti ${n}` : `Dente ${n}`; };
const testoSconto = (l) => (l.tipo === 'pct' ? `${String(l.sconto).replace('.', ',')}%` : euroIt(l.sconto));

function Tipo({ valore, onChange, nome }) {
  return <span className="pdc-tipo" role="group" aria-label={`Tipo di ${nome}`}>
    {[['pct', '%', 'in percentuale'], ['eur', '€', 'in euro']].map(([id, segno, voce]) => <button type="button" key={id} aria-pressed={valore === id} aria-label={`${nome} ${voce}`} onClick={() => onChange(id)}>{segno}</button>)}
  </span>;
}

export default function PianiPaziente({ patient, plans = [], setPlans, payments = [], pricelist: base = [], si, documentClient, onSalvaPiano, inizio = {}, onClose }) {
  const client = documentClient || supabase;
  const pricelist = usePricelistPaziente(base, patient), nomeListino = nomeListinoPaziente(patient, useListini());
  const dentale = !si?.vertical || si.vertical === 'dentistico';
  const suoi = pianiDi(plans, patient.id);
  const { cambia: cambiaStato, errore: erroreStato } = useStatoPiano({ client, setPlans, plans });
  const [vista, setVista] = useState(inizio.vista || 'elenco');
  const [pianoId, setPianoId] = useState(inizio.pianoId ?? null);
  const [nome, setNome] = useState(() => suoi.find((p) => String(p.id) === String(inizio.pianoId))?.titolo || prossimoNomePiano(plans, patient.id));
  const [pannello, setPannello] = useState(() => (inizio.vista === 'piano' && (inizio.denti?.length || (!dentale && inizio.aggiungi)) ? { ...PANNELLO, denti: inizio.denti || [] } : null));
  const [menu, setMenu] = useState(null), [avviso, setAvviso] = useState(''), [errore, setErrore] = useState(''), [occupato, setOccupato] = useState(false);
  const [fuori, setFuori] = useState([]); // indici delle voci tolte dalla bozza (restano nel piano)
  const [totale, setTotale] = useState({ sconto: '', tipo: 'pct' });
  const [pdf, setPdf] = useState(null), [esito, setEsito] = useState('');
  const [spazio, setSpazio] = useState(() => patientEntryViewport(window.visualViewport, window.innerHeight));
  const radice = useRef(null), titolo = useRef(null), blocco = useRef(false), chiudiRef = useRef(null), richiesta = useRef(new Map());

  const piano = pianoId == null ? null : suoi.find((p) => String(p.id) === String(pianoId)) || null;
  const voci = piano?.voci || [], chi = [patient.nome, patient.cognome].filter(Boolean).join(' ');

  // Dal «Prepara» alla bozza: tutte le voci, o solo quelle spuntate prima; lo sconto del piano è già scritto.
  const apriBozza = (p, indici) => {
    setFuori(indici ? (p.voci || []).map((_, i) => i).filter((i) => !indici.includes(i)) : []);
    setTotale({ sconto: scriviImporto(p.sconto), tipo: p.scontoTipo === 'eur' ? 'eur' : 'pct' });
    setErrore(''); setAvviso(''); setPannello(null); setVista('bozza');
  };
  useEffect(() => { if (inizio.vista === 'bozza' && piano) apriBozza(piano, inizio.indici); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chiudiPannello = () => { setErrore(''); setPannello(null); };
  const indietro = () => {
    if (blocco.current) return;
    if (pannello) return chiudiPannello();
    setErrore(''); setAvviso('');
    if (vista === 'documento') return setVista('bozza');
    if (vista === 'bozza') return setVista('piano');
    if (vista === 'piano') { setPianoId(null); return setVista('elenco'); }
    return onClose();
  };
  chiudiRef.current = indietro;
  useLayoutEffect(() => {
    const v = window.visualViewport, misura = () => setSpazio(patientEntryViewport(v, window.innerHeight));
    v?.addEventListener('resize', misura); v?.addEventListener('scroll', misura); window.addEventListener('resize', misura); misura();
    return () => { v?.removeEventListener('resize', misura); v?.removeEventListener('scroll', misura); window.removeEventListener('resize', misura); };
  }, []);
  useEffect(() => {
    const prima = document.activeElement, libera = lockPageScroll(), io = radice.current;
    const dietro = [...document.body.children].filter((el) => el !== io).map((el) => [el, el.inert]);
    dietro.forEach(([el]) => { el.inert = true; });
    const tasti = (e) => { if (e.key === 'Escape') { e.preventDefault(); chiudiRef.current(); } };
    document.addEventListener('keydown', tasti);
    return () => { document.removeEventListener('keydown', tasti); dietro.forEach(([el, inerte]) => { el.inert = inerte; }); libera(); if (prima?.isConnected) prima.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => { titolo.current?.focus({ preventScroll: true }); }, [vista]);

  const lavora = async (azione) => {
    if (blocco.current) return undefined;
    blocco.current = true; setOccupato(true); setErrore('');
    try { return await azione(); } catch (e) { setErrore(e?.message || 'Operazione non riuscita. Riprova.'); return undefined; } finally { blocco.current = false; setOccupato(false); }
  };
  // PREVENTIVI-LINEARI: dopo una modifica si dice quali preventivi già preparati non valgono più.
  const avvisaPreventivi = async (prima, dopo) => {
    try {
      const persi = preventiviResiNonValidi(await preventiviEmessiPiano(client, prima.id), prima, dopo);
      if (persi.length) setAvviso(`${persi.length === 1 ? `Il preventivo N° ${persi[0].numero} non è più valido` : `I preventivi ${persi.map((q) => `N° ${q.numero}`).join(', ')} non sono più validi`}: prepara quello aggiornato.`);
    } catch { /* il prossimo passo del piano lo dirà comunque */ }
  };
  const salva = async (trasforma) => { const prima = piano, dopo = await onSalvaPiano({ id: prima.id, trasforma }); avvisaPreventivi(prima, dopo); return dopo; };

  // Denti già scelti nella scheda: aspettano che si scelga il piano, poi aprono subito il pannello.
  const attesa = useRef(inizio.vista === 'elenco' ? inizio.denti || [] : []);
  const conAttesa = () => { const d = attesa.current; attesa.current = []; return d.length ? { ...PANNELLO, denti: d } : null; };
  const nuovoPiano = () => { setPianoId(null); setNome(prossimoNomePiano(plans, patient.id)); setAvviso(''); setErrore(''); setMenu(null); setPannello(conAttesa() || (dentale ? null : { ...PANNELLO })); setVista('piano'); };
  const apriPiano = (p) => { setPianoId(p.id); setNome(p.titolo || ''); setAvviso(''); setErrore(''); setMenu(null); setPannello(conAttesa()); setVista('piano'); };
  const rinomina = () => {
    const pulito = nome.trim();
    if (!piano) { if (!pulito) setNome(prossimoNomePiano(plans, patient.id)); return; }
    if (!pulito) { setNome(piano.titolo || ''); return; }
    if (pulito !== piano.titolo) lavora(() => onSalvaPiano({ id: piano.id, trasforma: (p) => ({ ...p, titolo: pulito }) }));
  };

  // ── Pannello della prestazione ──
  const agg = (campi) => { setErrore(''); setPannello((p) => ({ ...p, conferma: false, togli: '', ...campi })); };
  const toccaDente = (n) => {
    if (occupato) return;
    setErrore('');
    setPannello((p) => {
      if (!p || p.indice != null) return { ...PANNELLO, denti: [n] };
      const denti = p.denti.includes(n) ? p.denti.filter((d) => d !== n) : [...p.denti, n].sort((a, b) => a - b);
      return denti.length ? { ...p, denti, fatto: '', conferma: false } : null;
    });
  };
  const scegli = (voce, prezzo) => agg({ passo: 'prezzo', nome: voce, prezzo: scriviImporto(prezzo), sconto: '', tipo: 'pct', cerca: '', fatto: '', unica: /ponte|bridge|protesi|scheletrat|arcata/i.test(voce) });
  const apriVoce = (i) => { const v = voci[i], l = listinoVoce(v); setErrore(''); setPannello({ ...PANNELLO, passo: 'prezzo', denti: numeri(v.dente), indice: i, voce: v, nome: v.prestazione, prezzo: scriviImporto(l.prezzo), sconto: scriviImporto(l.sconto), tipo: l.tipo, unica: true }); };
  const gia = pannello?.passo === 'scelta' && pannello.denti.length ? voci.map((v, i) => [v, i]).filter(([v]) => numeri(v.dente).some((d) => pannello.denti.includes(d))) : [];
  const valori = pannello && { nome: pannello.nome, prezzo: leggiImporto(pannello.prezzo), sconto: leggiImporto(pannello.sconto), tipo: pannello.tipo };
  const volte = pannello && pannello.indice == null && !pannello.unica ? Math.max(1, pannello.denti.length) : 1;
  const usate = useMemo(() => { const m = new Map(); for (const p of plans) for (const v of p.voci || []) m.set(v.prestazione, (m.get(v.prestazione) || 0) + 1); return m; }, [plans]);
  const elencoListino = useMemo(() => {
    const parole = normalizza(pannello?.cerca || '').split(/\s+/).filter(Boolean);
    return pricelist.filter((x) => x?.nome && parole.every((w) => normalizza(x.nome).includes(w))).map((x, i) => [x, i]).sort((a, b) => (usate.get(b[0].nome) || 0) - (usate.get(a[0].nome) || 0) || a[1] - b[1]).map(([x]) => x);
  }, [pricelist, pannello?.cerca, usate]);

  const salvaVoce = (confermato) => lavora(async () => {
    const problema = controllaVoce(valori);
    if (problema) throw new Error(problema);
    if (pannello.indice != null) {
      await salva(suVoce(pannello.indice, pannello.voce, (vv, i) => vv.map((v, j) => (j === i ? voceModificata(v, valori) : v))));
      setPannello(null); return;
    }
    const nuove = vociNuove({ ...valori, denti: pannello.denti, unica: pannello.unica });
    const doppie = confermato ? [] : giaPreventivate(plans, patient.id, nuove);
    if (doppie.length) { setPannello((p) => ({ ...p, conferma: true })); throw new Error(messaggioGiaPreventivate(doppie)); }
    if (piano) await salva((p) => ({ ...p, voci: [...(p.voci || []), ...nuove] }));
    else { const creato = await onSalvaPiano({ nuovo: { ...buildNewPlan({ pazienteId: patient.id, titolo: nome.trim() || prossimoNomePiano(plans, patient.id), voci: nuove }), data: today() } }); setPianoId(creato.id); }
    setPannello({ ...PANNELLO, denti: pannello.denti, fatto: nuove.length > 1 ? `Nel piano: ${nuove.length} prestazioni` : `Nel piano: ${nuove[0].prestazione}` });
  });
  const segnaEseguita = (i) => { const v = voci[i]; lavora(async () => { await onSalvaPiano({ id: piano.id, trasforma: (p) => { suVoce(i, v, (x) => x)(p); return markTreatmentItemCompleted(p, i).plan; } }); setPannello((p) => p && { ...p, fatto: `Eseguita: ${v.prestazione}` }); }); };
  const togliVoce = (confermato) => {
    const i = pannello.indice;
    if (!confermato) { setPannello((p) => ({ ...p, togli: treatmentItemRemovalMessage(piano, i, paidOnPlan(payments, piano.id)) })); return; }
    lavora(async () => {
      await salva(suVoce(i, pannello.voce, (vv, k) => vv.filter((_, j) => j !== k)));
      setFuori((f) => f.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)));
      setPannello(null);
    });
  };

  // ── Bozza e documento ──
  const dentro = voci.map((_, i) => i).filter((i) => !fuori.includes(i)), tutte = !!voci.length && dentro.length === voci.length;
  const scontoTotale = leggiImporto(totale.sconto);
  const documento = piano ? documentoDaPiano(piano, dentro, { sconto: scontoTotale || 0, tipo: totale.tipo }) : null;
  const conti = documento ? totaliPreventivo(documento) : { subtotale: 0, scontato: 0, totale: 0 };
  const genera = () => lavora(async () => {
    if (scontoTotale == null) throw new Error('Lo sconto totale non è un numero valido.');
    if (totale.tipo === 'pct' && scontoTotale > 100) throw new Error('Lo sconto non può superare il 100%.');
    if (totale.tipo === 'eur' && scontoTotale > conti.subtotale) throw new Error('Lo sconto totale è più alto della somma delle voci.');
    // Con tutte le voci lo sconto totale è quello del piano; con una parte vale solo per questo documento.
    const attuale = tutte ? await onSalvaPiano({ id: piano.id, trasforma: (p) => ({ ...p, sconto: scontoTotale, scontoTipo: totale.tipo }) }) : piano;
    const doc = documentoDaPiano(attuale, dentro, { sconto: scontoTotale, tipo: totale.tipo });
    const uguale = preventivoUguale(await preventiviEmessiPiano(client, piano.id), doc);
    const chiave = JSON.stringify(doc);
    if (!richiesta.current.has(chiave)) richiesta.current.set(chiave, quoteRequestId());
    const pronto = uguale ? await loadPreventivo(client, uguale.id) : await archivePreventivo(client, { id: richiesta.current.get(chiave), piano: doc, paziente: patient, si });
    setPdf(pronto); setEsito(''); setAvviso(''); setVista('documento');
  });
  const invia = () => lavora(async () => {
    const r = await shareQuoteFiles([quotePdfFile(pdf)]);
    if (r === 'unsupported') { scaricaPdf(pdf.dataUrl, pdf.filename); setEsito('Qui non c’è la condivisione: PDF scaricato, allegalo nella chat del paziente.'); }
    else setEsito(r === 'cancelled' ? 'Condivisione annullata. Il preventivo resta salvato.' : 'File condiviso. L’invio si completa nell’app scelta.');
  });
  const scarica = () => { scaricaPdf(pdf.dataUrl, pdf.filename); setEsito('PDF scaricato.'); };
  const stampa = () => lavora(async () => {
    if (puoStampare()) { setEsito(''); await stampaPdf(pdf); return; }
    const r = await shareQuoteFiles([quotePdfFile(pdf)]);
    if (r === 'unsupported') scaricaPdf(pdf.dataUrl, pdf.filename);
    setEsito(r === 'unsupported' ? 'PDF scaricato: aprilo per stamparlo.' : 'Per stampare scegli «Stampa» nel menu.');
  });
  const accettato = piano?.stato === 'accettato';
  const messaggio = errore || erroreStato;

  const intestazione = (testo, sotto, azione) => <header className="pdc-testa">
    <button type="button" className="pdc-tonda" aria-label={vista === 'elenco' ? 'Chiudi' : 'Indietro'} disabled={occupato} onClick={() => { if (pannello) chiudiPannello(); else indietro(); }}><Ic n={vista === 'elenco' ? 'x' : 'back'} s={20} c="currentColor" /></button>
    <div>{testo}<p>{sotto}</p></div>{azione}
  </header>;
  const h1 = (t) => <h1 ref={titolo} tabIndex={-1}>{t}</h1>;
  const nota = (messaggio || avviso) && <p className={`pdc-nota${messaggio ? ' is-errore' : ''}`} role={messaggio ? 'alert' : 'status'}>{messaggio || avviso}</p>;

  return createPortal(<div ref={radice} className="pdc" style={{ top: spazio.top, height: spazio.height }}><section role="dialog" aria-modal="true" aria-label={`Piani di cura di ${chi}`}>
    {vista === 'elenco' && <>
      {intestazione(h1('Piani di cura'), chi)}
      <div className="pdc-corpo">
        {nota}
        {inizio.scegli && <p className="pdc-nota" role="status">In quale piano aggiungo la prestazione{inizio.denti?.length ? ` ${inizio.denti.length > 1 ? 'sui denti' : 'sul'} ${inizio.denti.join(', ')}` : ''}?</p>}
        {!suoi.length && <p className="pdc-vuoto">Nessun piano di cura. Creane uno e parti dal dente.</p>}
        {suoi.map((p) => {
          const stato = STATI_PIANO.find(([id]) => id === (p.stato || 'attivo')) || ['', p.stato, ''], aperto = menu === p.id, n = (p.voci || []).length, fatte = (p.voci || []).filter((v) => v.eseguita).length;
          return <article key={p.id} className={`pdc-piano is-${stato[0]}`}>
            <button type="button" className="pdc-piano-apri" onClick={() => apriPiano(p)}><span><strong>{p.titolo || 'Piano di cura'}</strong><small>{n === 1 ? '1 prestazione' : `${n} prestazioni`}{fatte ? `, ${fatte} eseguite` : ''}</small></span><b>{euroIt(planTotals(p.voci || [], p.sconto || 0, p.scontoTipo || 'pct').finale)}</b></button>
            <button type="button" className={`pdc-stato is-${stato[0]}`} aria-expanded={aperto} aria-label={`Stato di ${p.titolo}: ${stato[1]}. Cambia`} onClick={() => setMenu(aperto ? null : p.id)}>{stato[1]}<svg className="pdc-freccia" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" /></svg></button>
            {aperto && <div className="pdc-stati" role="group" aria-label={`Scegli lo stato di ${p.titolo}`}>{STATI_PIANO.map(([id, testo, spiega]) => <button type="button" key={id} className={`is-${id}`} aria-pressed={stato[0] === id} onClick={() => { cambiaStato(p.id, id); setMenu(null); }}>{testo}<small>{spiega}</small></button>)}</div>}
          </article>;
        })}
      </div>
      <footer className="pdc-piede"><button type="button" className="pdc-primo" onClick={nuovoPiano}>Nuovo piano di cura</button></footer>
    </>}

    {vista === 'piano' && <>
      {intestazione(<label className="pdc-nome"><input aria-label="Nome del piano" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} onBlur={rinomina} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /><Ic n="edit" s={15} c="currentColor" /></label>, `${chi}${nomeListino ? `, listino ${nomeListino}` : ''}`,
        <button type="button" className="pdc-secondo" onClick={() => { setErrore(''); setPannello({ ...PANNELLO }); }}>{dentale ? 'Senza dente' : 'Aggiungi'}</button>)}
      <div className="pdc-corpo">
        {!pannello && nota}
        {patient.anamnesiAllarme && !pannello && <p className="pdc-nota is-errore">Allarme anamnesi: verifica le segnalazioni nella scheda paziente.</p>}
        {dentale && <div className="pdc-denti" role="group" aria-label="Odontogramma">{DENTAL_QUADRANTS.map((q) => <div key={q.label} role="group" aria-label={q.label}>{q.teeth.map((n) => {
          const sue = voci.filter((v) => numeri(v.dente).includes(n)), scelto = !!pannello?.denti.includes(n);
          return <button type="button" key={n} aria-pressed={scelto} aria-label={`Dente ${n}${sue.length ? `, ${sue.length === 1 ? '1 prestazione' : `${sue.length} prestazioni`}` : ''}`} className={sue.length ? (sue.every((v) => v.eseguita) ? 'is-fatto' : 'is-pieno') : ''} onClick={() => toccaDente(n)}><svg viewBox="0 0 24 28" aria-hidden="true" focusable="false" style={{ transform: n < 30 ? 'scaleY(-1)' : 'none' }}><path d={n % 10 >= 6 ? MOLARE : DENTE} /></svg><span>{n}</span></button>;
        })}</div>)}</div>}
        {!voci.length && !pannello && <p className="pdc-vuoto">{dentale ? 'Tocca un dente per aggiungere la prima prestazione. Per un ponte tocca più denti.' : 'Tocca «Aggiungi» per la prima prestazione.'}</p>}
        {!!voci.length && <><h2>{voci.length === 1 ? '1 prestazione' : `${voci.length} prestazioni`}</h2>
          <ul className="pdc-voci">{voci.map((v, i) => { const l = listinoVoce(v), n = numeri(v.dente); return <li key={i}><button type="button" aria-label={`Modifica ${v.prestazione}, ${dove(v)}`} onClick={() => apriVoce(i)}>
            <span className="pdc-sede">{!String(v.dente || '').trim() ? 'Bocca' : n.length > 2 && n.every((d, k) => !k || d === n[k - 1] + 1) ? `${n[0]}–${n.at(-1)}` : n.length ? n.join(' ') : v.dente}</span>
            <span className="pdc-voce"><strong>{v.prestazione}</strong>{v.eseguita && <small className="is-fatta">Eseguita{v.dataEsec ? ` il ${fmtD(v.dataEsec)}` : ''}</small>}</span>
            <span className="pdc-prezzo"><b>{euroIt(v.prezzo)}</b>{l.sconto > 0 && <small><s>{euroIt(l.prezzo)}</s> −{testoSconto(l)}</small>}</span>
          </button></li>; })}</ul></>}
      </div>
      {!pannello && !!voci.length && (() => { const t = planTotals(voci, piano.sconto || 0, piano.scontoTipo || 'pct'), pieno = voci.reduce((s, v) => s + listinoVoce(v).prezzo, 0), risparmio = pieno - t.finale; return <footer className="pdc-piede is-totale"><div><strong>{euroIt(t.finale)}</strong>{risparmio > 0.004 && <small>Sconti {euroIt(risparmio)}</small>}</div><button type="button" className="pdc-primo" onClick={() => apriBozza(piano)}>Prepara preventivo</button></footer>; })()}
    </>}

    {vista === 'bozza' && piano && <>
      {intestazione(h1('Prepara il preventivo'), `${chi}, ${piano.titolo}`)}
      <div className="pdc-corpo">
        {!pannello && nota}
        <label className="pdc-tutte"><input type="checkbox" checked={tutte} onChange={() => setFuori(tutte ? voci.map((_, i) => i) : [])} />Tutte le voci<span>{dentro.length} di {voci.length}</span></label>
        <ul className="pdc-voci is-scelta">{voci.map((v, i) => { const l = listinoVoce(v), si2 = !fuori.includes(i); return <li key={i} className={si2 ? '' : 'is-fuori'}>
          <label><input type="checkbox" aria-label={`Nel preventivo: ${v.prestazione}, ${dove(v)}`} checked={si2} onChange={() => setFuori((f) => (si2 ? [...f, i] : f.filter((x) => x !== i)))} /></label>
          <button type="button" aria-label={`Modifica ${v.prestazione}, ${dove(v)}`} onClick={() => apriVoce(i)}><span className="pdc-voce"><strong>{v.prestazione}</strong><small>{dove(v)}{l.sconto > 0 ? `, sconto ${testoSconto(l)}` : ''}{v.eseguita ? ', eseguita' : ''}</small></span><b>{euroIt(v.prezzo)}</b><Ic n="edit" s={16} c="currentColor" /></button>
        </li>; })}</ul>
        <button type="button" className="pdc-tratto" onClick={() => { setErrore(''); setPannello({ ...PANNELLO }); }}><Ic n="plus" s={16} c="currentColor" />Aggiungi una voce</button>
        <div className="pdc-conti"><p><span>Somma delle voci</span><span>{euroIt(conti.subtotale)}</span></p>
          <div><label htmlFor="pdc-totale">Sconto totale</label><span className="pdc-campo"><input id="pdc-totale" inputMode="decimal" placeholder="0" value={totale.sconto} onChange={(e) => { setErrore(''); setTotale((t) => ({ ...t, sconto: e.target.value })); }} /><Tipo nome="Sconto totale" valore={totale.tipo} onChange={(tipo) => setTotale((t) => ({ ...t, tipo }))} /></span></div>
          {!tutte && scontoTotale > 0 && <small>Vale solo per questo preventivo: il totale del piano intero non cambia.</small>}
        </div>
      </div>
      <footer className="pdc-piede is-totale"><div><strong>{euroIt(conti.totale)}</strong><small>{conti.scontato > 0 ? `Sconto totale ${euroIt(conti.scontato)}` : dentro.length === 1 ? '1 voce' : `${dentro.length} voci`}</small></div><button type="button" className="pdc-primo" disabled={!dentro.length || occupato} onClick={genera}>{occupato && !pannello ? 'Preparo…' : 'Genera'}</button></footer>
    </>}

    {vista === 'documento' && pdf && <>
      {intestazione(h1('Preventivo pronto'), `N° ${pdf.numero}`, <button type="button" className="pdc-secondo" disabled={occupato} onClick={() => setVista('bozza')}>Modifica</button>)}
      <div className="pdc-corpo pdc-foglio"><AnteprimaPdf pdf={pdf} /></div>
      <footer className="pdc-piede">
        <p role="status" className={messaggio ? 'is-errore' : ''}>{messaggio || esito || 'Salvato nei preventivi del paziente'}</p>
        <div className="pdc-tre"><button type="button" className="pdc-secondo" disabled={occupato} onClick={scarica}>Scarica</button><button type="button" className="pdc-secondo" disabled={occupato} onClick={stampa}>Stampa</button><button type="button" className="pdc-primo" disabled={occupato} onClick={invia}>Invia</button></div>
        {setPlans && (accettato && pdf.accettato_il ? <p className="pdc-accettato">Accettato dal paziente</p> : <button type="button" className="pdc-accetta" disabled={occupato} onClick={() => { cambiaStato(piano.id, 'accettato', { preventivoId: pdf.id }); setPdf((x) => ({ ...x, accettato_il: new Date().toISOString() })); setEsito('Piano accettato.'); }}>Il paziente ha accettato</button>)}
      </footer>
    </>}

    {pannello && (vista === 'piano' || vista === 'bozza') && <>
      {vista === 'bozza' && <div className="pdc-velo" onClick={() => { if (!occupato) chiudiPannello(); }} />}
      <div className={`pdc-pannello${vista === 'bozza' ? ' is-sopra' : ''}`} role="group" aria-label="Prestazione">
        <div className="pdc-pannello-testa"><div><h2>{pannello.indice != null ? dove(pannello.voce) : pannello.denti.length > 1 ? `Denti ${pannello.denti.join(', ')}` : pannello.denti.length ? `Dente ${pannello.denti[0]}` : dentale ? 'Senza dente' : 'Nuova prestazione'}</h2><p role="status" className={pannello.fatto ? 'is-fatto' : ''}>{pannello.fatto || (pannello.indice != null ? 'Modifica prestazione' : pannello.denti.length ? 'Tocca altri denti per aggiungerli' : 'Vale in generale')}</p></div><button type="button" disabled={occupato} onClick={chiudiPannello}>{pannello.fatto ? 'Fatto' : 'Annulla'}</button></div>
        {pannello.passo === 'scelta' ? <>
          {errore && <p className="pdc-nota is-errore" role="alert">{errore}</p>}
          {!!gia.length && !pannello.cerca && <ul className="pdc-gia" aria-label="Già nel piano su questi denti">{gia.map(([v, i]) => <li key={i}><button type="button" aria-label={`Modifica ${v.prestazione}, ${dove(v)}`} onClick={() => apriVoce(i)}><strong>{v.prestazione}</strong><small>{v.eseguita ? `Eseguita${v.dataEsec ? ` il ${fmtD(v.dataEsec)}` : ''}` : 'Da fare'}, {euroIt(v.prezzo)}</small></button>{!v.eseguita && <button type="button" className="pdc-secondo" disabled={occupato} aria-label={`Segna eseguita: ${v.prestazione}`} onClick={() => segnaEseguita(i)}>Eseguita</button>}</li>)}</ul>}
          <label className="pdc-campo is-cerca"><Ic n="srch" s={18} c="currentColor" /><input aria-label="Cerca nel listino" placeholder="Cerca nel listino o scrivi" value={pannello.cerca} onChange={(e) => agg({ cerca: e.target.value, fatto: '' })} /></label>
          <button type="button" className="pdc-tratto" onClick={() => scegli(pannello.cerca.trim(), 0)}><Ic n="edit" s={16} c="currentColor" />{pannello.cerca.trim() ? `Scrivi a mano «${pannello.cerca.trim()}»` : 'Scrivi a mano nome e prezzo'}</button>
          <ul className="pdc-listino">{elencoListino.map((x) => <li key={x.id}><button type="button" onClick={() => scegli(x.nome, x.prezzo)}><span>{x.nome}</span><span>{euroIt(x.prezzo)}</span></button></li>)}</ul>
        </> : <>
          <div className="pdc-pannello-corpo">
            <div className="pdc-campo"><input className="is-nome" aria-label="Nome della prestazione" placeholder="Nome della prestazione" value={pannello.nome} onChange={(e) => agg({ nome: e.target.value })} />{pannello.indice == null && <button type="button" className="pdc-testo" onClick={() => agg({ passo: 'scelta' })}>Listino</button>}</div>
            {pannello.indice == null && pannello.denti.length > 1 && <div className="pdc-due" role="group" aria-label="Come contare i denti"><button type="button" aria-pressed={!pannello.unica} onClick={() => agg({ unica: false })}>Una per dente</button><button type="button" aria-pressed={pannello.unica} onClick={() => agg({ unica: true })}>Voce unica (ponte)</button></div>}
            <div className="pdc-due">
              <label>{volte > 1 ? 'Prezzo per dente' : 'Prezzo'}<span className="pdc-campo"><input inputMode="decimal" placeholder="0" value={pannello.prezzo} onChange={(e) => agg({ prezzo: e.target.value })} /><i>€</i></span></label>
              <div><label htmlFor="pdc-sconto">Sconto</label><span className="pdc-campo"><input id="pdc-sconto" inputMode="decimal" placeholder="0" value={pannello.sconto} onChange={(e) => agg({ sconto: e.target.value })} /><Tipo nome="Sconto" valore={pannello.tipo} onChange={(tipo) => agg({ tipo })} /></span></div>
            </div>
            <div className="pdc-rapidi" role="group" aria-label="Sconti rapidi">{(pannello.tipo === 'pct' ? [0, 5, 10, 20] : [0, 20, 50, 100]).map((n) => <button type="button" key={n} aria-pressed={(valori.sconto || 0) === n} onClick={() => agg({ sconto: n ? String(n) : '' })}>{!n ? 'Nessuno' : pannello.tipo === 'pct' ? `${n}%` : `€ ${n}`}</button>)}</div>
            {(errore || pannello.togli) && <p className="pdc-nota is-errore" role="alert">{errore || pannello.togli}</p>}
          </div>
          <div className="pdc-pannello-piede">
            <p><span>{volte > 1 ? `${volte} × ` : ''}{euroIt(valori.prezzo || 0)}{valori.sconto > 0 ? ` − ${testoSconto(valori)}` : ''}</span><strong>{euroIt(nettoVoce(valori.prezzo, valori.sconto, valori.tipo) * volte)}</strong></p>
            <div>{pannello.indice != null && <button type="button" className="pdc-togli" disabled={occupato} onClick={() => togliVoce(!!pannello.togli)}>{pannello.togli ? 'Sì, togli' : 'Togli'}</button>}
              <button type="button" className="pdc-primo" disabled={occupato || !pannello.nome.trim()} onClick={() => salvaVoce(pannello.conferma)}>{occupato ? 'Salvo…' : pannello.indice != null ? 'Salva' : pannello.conferma ? 'Aggiungi comunque' : volte > 1 ? `Aggiungi ${volte} prestazioni` : 'Aggiungi al piano'}</button></div>
          </div>
        </>}
      </div>
    </>}
  </section></div>, document.body);
}
