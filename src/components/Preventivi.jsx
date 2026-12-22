import React, { lazy, Suspense, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { listPreventivi, loadPreventivo, archiveQuoteRow, quoteTotal, EVENTO_PREVENTIVI } from '../lib/preventivi.js';
import { euroIt } from '../lib/documenti/preventivoPdf.js';
import { validitaPreventivo } from '../lib/domain/flussoPiano.js';
import { indiciDaDocumento } from '../lib/domain/pianoDalDente.js';
import { useStatoPiano } from '../lib/statoPiano.js';
import QuoteDeliveryActions from './QuoteDeliveryActions.jsx';
import './Preventivi.css';
const PatientPlanEntry = lazy(() => import('./PatientPlanEntry.jsx'));
const PianiPaziente = lazy(() => import('./PianiPaziente.jsx'));
const PdfViewerModal = lazy(() => import('./ui/PdfViewerModal.jsx'));

export default function Preventivi({ patients = [], plans = [], setPlans, pricelist = [], si, onSave, onSalvaPiano, patient, client = supabase, autoOpenNew, onAutoOpenNewHandled }) {
  const [rows,setRows] = useState([]), [query,setQuery] = useState(''), [search,setSearch] = useState(''), [archived,setArchived] = useState(false);
  const [loading,setLoading] = useState(true), [error,setError] = useState(''), [retry,setRetry] = useState(0);
  const [creating,setCreating] = useState(false), [selected,setSelected] = useState(''), [editor,setEditor] = useState(null), [versionSource,setVersionSource] = useState(null), [viewer,setViewer] = useState(null);
  useEffect(()=>{if(autoOpenNew){setCreating(true);onAutoOpenNewHandled?.();}},[autoOpenNew,onAutoOpenNewHandled]);
  const [offset,setOffset] = useState(0), [more,setMore] = useState(false), [working,setWorking] = useState(false);
  useEffect(()=>{const timer=setTimeout(()=>{setOffset(0);setSearch(query);},250);return()=>clearTimeout(timer);},[query]);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    listPreventivi(client, { patientId: patient?.id, archived, offset, query: search }).then(data => {
      if (!active) return;
      setRows(current => offset ? [...current,...data] : data); setMore(data.length === 50);
    }).catch(e => { if(active)setError(e.message); }).finally(()=>{if(active)setLoading(false);});
    return () => { active=false; };
  }, [client,patient?.id,archived,offset,retry,search]);
  const refresh = () => { setOffset(0); setRetry(v=>v+1); };
  useEffect(()=>{ window.addEventListener(EVENTO_PREVENTIVI,refresh); return()=>window.removeEventListener(EVENTO_PREVENTIVI,refresh); },[]);
  const { cambia: cambiaStato, errore: erroreStato } = useStatoPiano({ client, setPlans, plans });
  const [piani,setPiani] = useState(null); // PIANO-DAL-DENTE: { patient, inizio }
  const openEditor = (p,source = null) => {
    setCreating(false);
    if (onSalvaPiano) {
      const piano = source && plans.find(x => String(x.id) === String(source.id));
      if (!source) return setPiani({ patient:p, inizio:{ vista:'piano', pianoId:null, aggiungi:true } });
      if (piano) return setPiani({ patient:p, inizio:{ vista:'bozza', pianoId:piano.id, indici:indiciDaDocumento(piano,source) } });
    }
    setEditor(p); setVersionSource(source); };
  const toggle = async row => {
    if(working)return;setWorking(true);setError('');
    try { await archiveQuoteRow(client,row.id,!archived);refresh(); }
    catch(e) { setError(e.message); } finally {setWorking(false);}
  };
  const open = async row => {
    if(working)return;setWorking(true);setError('');
    try { setViewer(await loadPreventivo(client,row.id)); }
    catch(e) {setError(e.message);} finally {setWorking(false);}
  };
  const visible = rows;
  // PREVENTIVI-LINEARI: un preventivo resta valido finché le sue voci sono nel piano così come sono state preventivate.
  const pianoDi = row => plans.find(p => String(p.id) === String(row.piano_id));
  const validita = row => { if (!plans.length || !row.piano_id) return null; return validitaPreventivo(row.plan_snapshot, pianoDi(row), plans); };
  // Accettare è lo stato del piano (lo stesso di Piani e Denti e cure), non un secondo stato del documento.
  const daAccettare = row => !!setPlans && !archived && !row.accettato_il && ['attivo','accettato','standby'].includes(pianoDi(row)?.stato) && validita(row)?.valido;
  return <section className="quotes-page" aria-label="Preventivi">
    <header className="quotes-heading"><div><small>DOCUMENTI DELLO STUDIO</small><h2>Preventivi</h2><p>{patient ? `${patient.nome} ${patient.cognome}` : 'PDF salvati, pronti da inviare di nuovo.'}</p></div>{onSave && <button type="button" onClick={()=>patient ? openEditor(patient) : setCreating(v=>!v)}>+ Nuovo</button>}</header>
    {creating && <div className="quote-select-patient"><label>Paziente<select value={selected} onChange={e=>{setSelected(e.target.value);const p=patients.find(p=>String(p.id)===e.target.value);if(p)openEditor(p);}}><option value="">Scegli il paziente…</option>{patients.map(p=><option key={p.id} value={p.id}>{p.nome} {p.cognome}</option>)}</select></label></div>}
    <div className="quotes-tools"><input aria-label="Cerca preventivi" placeholder="Paziente, numero, data o titolo…" value={query} onChange={e=>setQuery(e.target.value)} /><button type="button" aria-pressed={archived} onClick={()=>{setArchived(v=>!v);setRows([]);setOffset(0);}}>{archived ? 'Mostra attivi' : 'Archivio'}</button></div>
    {erroreStato && <p role="alert">{erroreStato}</p>}
    {error && <p role="alert">{error} <button type="button" onClick={refresh}>Riprova</button></p>}
    {loading && <p role="status">Caricamento preventivi…</p>}
    {!loading && !error && !visible.length && <div className="quotes-empty">Nessun preventivo trovato.{!archived && <p>Crea un preventivo oppure usa Invia PDF su un piano esistente.</p>}</div>}
    <div className="quotes-list">{visible.map(row=><article className="quote-card" key={row.id}>
      <div className="quote-card-top"><div><small>N° {row.numero} · {new Date(`${row.data}T12:00`).toLocaleDateString('it-IT')}</small><h3>{row.paziente_nome}</h3><p>{row.titolo}</p></div><strong>{euroIt(quoteTotal(row))}</strong></div>
      {(() => { const v = validita(row); return v && (v.valido ? <p className="quote-validity is-valid">Valido · corrisponde al piano</p> : <div className="quote-validity is-stale" role="note"><strong>Non più valido</strong><span>Il piano è cambiato dopo questo preventivo: {v.motivi.slice(0, 3).join('; ')}{v.motivi.length > 3 ? ` e altre ${v.motivi.length - 3} modifiche` : ''}. Usa «Modifica / nuova versione» per rifarlo.</span></div>); })()}
      <QuoteDeliveryActions prepare={()=>loadPreventivo(client,row.id)} onPreview={setViewer} />
      {daAccettare(row) && <button type="button" className="quote-accept" onClick={()=>cambiaStato(row.piano_id, 'accettato', { preventivoId: row.id })}>Ha accettato</button>}
      {row.accettato_il && <p className="quote-validity is-valid">Accettato dal paziente il {new Date(row.accettato_il).toLocaleString('it-IT', { dateStyle:'short', timeStyle:'short' })}</p>}
      <div className="quote-card-menu"><button type="button" disabled={working} onClick={()=>open(row)}>Apri PDF</button><button type="button" disabled={working || !row.piano_id || !(patient || patients.find(p=>String(p.id)===String(row.paziente_id)))} onClick={()=>openEditor(patient || patients.find(p=>String(p.id)===String(row.paziente_id)), row.plan_snapshot)}>Modifica / nuova versione</button><button type="button" disabled={working} onClick={()=>toggle(row)}>{archived ? 'Ripristina' : 'Archivia'}</button></div>
    </article>)}</div>
    {more && <button type="button" disabled={loading} onClick={()=>setOffset(v=>v+50)}>Carica altri</button>}
    {piani && <Suspense fallback={<p role="status">Apertura piani di cura…</p>}><PianiPaziente patient={piani.patient} plans={plans} setPlans={setPlans} pricelist={pricelist} si={si} documentClient={client} onSalvaPiano={onSalvaPiano} inizio={piani.inizio} onClose={()=>{setPiani(null);refresh();}} /></Suspense>}
    {editor && <Suspense fallback={<p role="status">Apertura preventivo…</p>}><PatientPlanEntry patient={editor} sourcePlan={versionSource} mode="quote" plans={plans} pricelist={pricelist} si={si} documentClient={client} onSave={onSave ? draft=>onSave(editor,draft) : undefined} onUpdateSourcePlan={setPlans ? next => setPlans(cur => cur.map(p => String(p.id) === String(next.id) ? next : p)) : undefined} onClose={()=>{setEditor(null);refresh();}} /></Suspense>}
    {viewer && <Suspense fallback={null}><PdfViewerModal {...viewer} zIndex={12000} onClose={()=>setViewer(null)} /></Suspense>}
  </section>;
}
