// RADIOGRAFIE (PO 2026-12-08: «mi serve una sezione panoramica, dove possa allegare foto panoramica
// o proprio DICOM, che si possa anche misurare con righello e disegnare ad esempio impianti, corone,
// perni radicolari»). Elenco delle radiografie del paziente nell'archivio protetto `patient-files`
// (cartella <paziente>/rx) e apertura nel visualizzatore con misure e disegni.
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { Btn, Crd } from './ui';
import { C } from '../lib/utils';
import { BUCKET_RX, cartellaMeta, cartellaRx, datiDaNome, eImmagine, nomeArchivio, percorsoAnteprima, percorsoDisegni, percorsoRx } from '../lib/radiografie/archivio.js';

const RadiografiaViewer = lazy(() => import('./RadiografiaViewer.jsx'));

const withTimeout = (operation, ms = 20000) => Promise.race([
  operation,
  new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
]);

const fmtData = (d) => (d ? d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');

// Anteprima JPEG di un DICOM (lato lungo 640 px), creata nel browser al caricamento.
async function anteprimaDicom(file) {
  const [{ leggiDicom, applicaFinestra }] = await Promise.all([import('../lib/radiografie/dicom.js')]);
  const d = await leggiDicom(await file.arrayBuffer());
  const c = document.createElement('canvas'); c.width = d.larghezza; c.height = d.altezza;
  const ctx = c.getContext('2d');
  if (d.valori) { const img = ctx.createImageData(d.larghezza, d.altezza); applicaFinestra(d.valori, d.finestra, { monochrome1: d.monochrome1 }, img.data); ctx.putImageData(img, 0, 0); }
  else if (d.rgba) ctx.putImageData(new ImageData(d.rgba, d.larghezza, d.altezza), 0, 0);
  else { ctx.drawImage(d.bitmap, 0, 0); if (d.monochrome1) { ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); } }
  const s = Math.min(1, 640 / Math.max(c.width, c.height));
  const t = document.createElement('canvas'); t.width = Math.round(c.width * s); t.height = Math.round(c.height * s);
  t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
  return new Promise((ok) => t.toBlob(ok, 'image/jpeg', 0.82));
}

async function eFileDicom(file) {
  if (/\.(dcm|dicom)$/i.test(file.name) || file.type === 'application/dicom') return true;
  const testa = new Uint8Array(await file.slice(0, 132).arrayBuffer());
  return testa.length >= 132 && testa[128] === 0x44 && testa[129] === 0x49 && testa[130] === 0x43 && testa[131] === 0x4d;
}

export default function PatientRadiographs({ patientId, client = supabase }) {
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [aperto, setAperto] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true); setError('');
      try {
        const storage = client.storage.from(BUCKET_RX);
        const [listed, meta] = await Promise.all([
          withTimeout(storage.list(`${cartellaRx(patientId)}/`, { sortBy: { column: 'name', order: 'desc' }, limit: 500 })),
          withTimeout(storage.list(`${cartellaMeta(patientId)}/`, { limit: 1000 })),
        ]);
        if (listed.error) throw listed.error;
        const nomiMeta = new Set((meta.data || []).map((m) => m.name));
        const files = (listed.data || []).filter((e) => e.name.includes('_LABEL_') && e.id !== null);
        const next = [];
        for (const f of files) {
          const dati = datiDaNome(f.name);
          const anteprima = dati.dicom ? (nomiMeta.has(`${f.name}.jpg`) ? percorsoAnteprima(patientId, f.name) : null) : (eImmagine(f.name) ? percorsoRx(patientId, f.name) : null);
          let url = null;
          if (anteprima) {
            const signed = await withTimeout(storage.createSignedUrl(anteprima, 600));
            if (!signed.error) url = signed.data?.signedUrl || null;
          }
          next.push({ name: f.name, ...dati, url, conDisegni: nomiMeta.has(`${f.name}.json`) });
        }
        next.sort((a, b) => (b.data?.getTime() || 0) - (a.data?.getTime() || 0));
        if (active) setItems(next);
      } catch {
        if (active) { setItems([]); setError('Impossibile caricare le radiografie. Riprova.'); }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [client, patientId, reload]);

  const upload = async (files) => {
    setError('');
    const storage = client.storage.from(BUCKET_RX);
    const avvisi = [];
    try {
      for (const file of files) {
        setBusy(`Carico ${file.name}…`);
        const dicom = await eFileDicom(file);
        const immagine = !dicom && (/^image\//.test(file.type) || eImmagine(file.name));
        if (!dicom && !immagine) { avvisi.push(`${file.name}: formato non riconosciuto (servono foto o DICOM).`); continue; }
        const nome = nomeArchivio(file.name, { dicom });
        const res = await withTimeout(storage.upload(percorsoRx(patientId, nome), file, { upsert: false, contentType: dicom ? 'application/dicom' : (file.type || 'image/jpeg') }), 120000);
        if (res.error) throw res.error;
        if (dicom) {
          try {
            const jpg = await anteprimaDicom(file);
            if (jpg) await withTimeout(storage.upload(percorsoAnteprima(patientId, nome), jpg, { upsert: true, contentType: 'image/jpeg' }));
          } catch (e) {
            avvisi.push(`${file.name}: caricato, ma ${e?.message?.startsWith('Compressione') ? e.message : 'non riesco a leggerne l\'immagine.'}`);
          }
        }
      }
    } catch {
      avvisi.push('Caricamento non riuscito. Riprova.');
    } finally {
      setBusy('');
      if (avvisi.length) setError(avvisi.join(' '));
      setReload((v) => v + 1);
    }
  };

  const remove = async (item) => {
    if (!window.confirm(`Eliminare «${item.etichetta}» con le sue misure e i disegni?`)) return;
    try {
      const result = await withTimeout(client.storage.from(BUCKET_RX).remove([percorsoRx(patientId, item.name), percorsoDisegni(patientId, item.name), percorsoAnteprima(patientId, item.name)]));
      if (result.error) throw result.error;
      setReload((v) => v + 1);
    } catch { setError('Eliminazione non riuscita. Riprova.'); }
  };

  return <div>
    <input ref={inputRef} type="file" multiple hidden data-testid="rx-input" onChange={(e) => { upload(Array.from(e.target.files || [])); e.target.value = ''; }} />
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
      <div style={{ fontSize: 13, color: C.txm, flex: '1 1 220px' }}>Panoramiche e radiografie: foto (JPG, PNG) o DICOM. Apri una radiografia per misurarla con il righello e disegnare impianti, corone e perni.</div>
      <Btn ch="Carica panoramica o DICOM" onClick={() => inputRef.current?.click()} dis={!!busy} />
    </div>
    {busy && <div role="status" style={{ padding: 12, color: C.txm }}>{busy}</div>}
    {error && <div role="alert" style={{ padding: 12, color: C.dan }}>{error}</div>}
    {loading && !busy && <div role="status" style={{ padding: 20, textAlign: 'center', color: C.txm }}>Caricamento radiografie…</div>}
    {!loading && !error && items.length === 0 && <Crd><div style={{ color: C.txm, textAlign: 'center' }}>Nessuna radiografia caricata.</div></Crd>}
    {!loading && items.length > 0 && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: 12 }}>
      {items.map((item) => <Crd key={item.name} style={{ padding: 8, overflow: 'hidden' }}>
        <button type="button" onClick={() => setAperto(item)} aria-label={`Apri ${item.etichetta}`} style={{ display: 'block', width: '100%', padding: 0, border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left', color: C.txt }}>
          <div style={{ position: 'relative', height: 120, borderRadius: 8, overflow: 'hidden', background: '#05070b', display: 'grid', placeItems: 'center' }}>
            {item.url ? <img src={item.url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <span style={{ color: '#94a3b8', fontWeight: 800, fontSize: 14 }}>{item.dicom ? 'DICOM' : 'File'}</span>}
            {item.dicom && <span style={{ position: 'absolute', top: 6, left: 6, fontSize: 12, fontWeight: 700, background: 'rgba(37,99,235,.9)', color: '#fff', borderRadius: 6, padding: '2px 6px' }}>DICOM</span>}
            {item.conDisegni && <span style={{ position: 'absolute', top: 6, right: 6, fontSize: 12, fontWeight: 700, background: 'rgba(22,163,74,.9)', color: '#fff', borderRadius: 6, padding: '2px 6px' }}>Misure</span>}
          </div>
          <div style={{ marginTop: 6, fontSize: 13, fontWeight: 700, overflowWrap: 'anywhere' }}>{item.etichetta}</div>
          <div style={{ fontSize: 12, color: C.txm }}>{fmtData(item.data)}</div>
        </button>
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <Btn ch="Apri e misura" sz="sm" onClick={() => setAperto(item)} full />
          <Btn ch="Elimina" v="dan" sz="sm" onClick={() => remove(item)} />
        </div>
      </Crd>)}
    </div>}
    {aperto && <Suspense fallback={<div role="status" style={{ position: 'fixed', inset: 0, zIndex: 900, display: 'grid', placeItems: 'center', background: '#05070b', color: '#cbd5e1' }}>Apro il visualizzatore…</div>}>
      <RadiografiaViewer patientId={patientId} file={aperto} client={client} onClose={() => setAperto(null)} onSalvato={() => setReload((v) => v + 1)} />
    </Suspense>}
  </div>;
}
