// BIMBE-COMPLETA (tavole 10 e 11, PO 2026-12-14: «Solo allegati Bimbe»): documenti delle bimbe con scadenza e
// fronte/retro, visite con referti. I file vanno nella cartella privata della scheda della bimba (bucket `bimbe`):
// li vedono e caricano Luca, la mamma e le bimbe; il resto dell'archivio di Luca resta solo suo. Niente si cancella:
// un documento si archivia.
import { useEffect, useMemo, useRef, useState } from 'react';
import { archivioDb } from '../lib/supabasePersonal.js';
import { primoNome } from '../lib/bimbeScuola.js';
import { dataBreve } from '../lib/mieCose.js';
import {
  archiviaDocumento, caricaFile, campiConScadenza, documentiInScadenza, indirizzoFile, isPdf, mascheraNumero, mimeAmmesso, oggiIso,
  saluteInArrivo, salvaDocumento, statoDocumento, TIPI_DOCUMENTO, visiteDi,
} from '../lib/bimbeCasa.js';
import { Conferma } from '../ui.jsx';
import { Bimba } from './BimbaPallino.jsx';
import { NonAttiva } from './BimbeSpese.jsx';

// Foto ridotta (lato lungo 2000 px, JPEG) prima di caricarla; un PDF o una foto che il browser non legge vanno così.
async function fileDaCaricare(f) {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return { blob: f, mime: f.type || 'application/octet-stream' };
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
    return blob ? { blob, mime: 'image/jpeg' } : { blob: f, mime: f.type };
  } catch { return { blob: f, mime: f.type }; } finally { URL.revokeObjectURL(url); }
}
async function carica(bimba, f) {
  const { blob, mime } = await fileDaCaricare(f);
  if (!mimeAmmesso(mime)) throw new Error('Si possono allegare foto e PDF');
  const path = await caricaFile(archivioDb, bimba, blob, mime);
  return { path, nome: f.name || 'foto', mime };
}

// Un file: anteprima per le foto, etichetta PDF per i PDF; si apre con un indirizzo valido 5 minuti.
function File({ f, etichetta }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let vivo = true; if (!isPdf(f)) indirizzoFile(archivioDb, f.path).then((u) => vivo && setUrl(u)).catch(() => {}); return () => { vivo = false; }; }, [f.path]); // eslint-disable-line react-hooks/exhaustive-deps
  const apri = async () => { try { window.open(url || await indirizzoFile(archivioDb, f.path), '_blank', 'noopener'); } catch { /* niente */ } };
  return <button type="button" className={`pp-bc-file${isPdf(f) ? ' pdf' : ''}`} onClick={apri} aria-label={`Apri ${etichetta || f.nome}`}>
    {isPdf(f) ? <span className="pp-bc-file-pdf">PDF</span> : url ? <img src={url} alt="" /> : <span className="pp-bc-file-pdf">…</span>}
    <em>{etichetta || f.nome}</em>
  </button>;
}

function Scelta({ schede, valore, onScegli, tutte = true }) {
  return <div className="pp-ac-tipi" role="group" aria-label="Di chi">
    {tutte && <button type="button" className={!valore ? 'scelto' : ''} onClick={() => onScegli(null)}>Tutte</button>}
    {schede.map((b) => <button key={b.id} type="button" className={valore === b.id ? 'scelto' : ''} aria-pressed={valore === b.id} onClick={() => onScegli(b.id)}><Bimba s={b} piccolo />{primoNome(b)}</button>)}
  </div>;
}

/* ---------- Documenti (tavola 11) ---------- */

export function BimbeDocumenti({ ctx, schede, docs, setDocs, cambiaScheda }) {
  const [solo, setSolo] = useState(null), [modulo, setModulo] = useState(null);
  const oggi = oggiIso();
  if (docs === undefined) return <p className="pp-md-mancano">Carico…</p>;
  if (docs === null) return <NonAttiva cosa="Documenti" />;
  const elenco = docs.filter((d) => d.genere === 'documento' && (!solo || d.bimba === solo));
  const avvisi = documentiInScadenza(elenco, oggi);
  const nome = (id) => primoNome(schede.find((b) => b.id === id) || {});
  const salva = (r, id) => ctx.esegui(async () => {
    const d = await salvaDocumento(archivioDb, { ...r, genere: 'documento' }, id);
    setDocs((v) => (id ? v.map((x) => (x.id === id ? d : x)) : [...v, d]));
    // La scadenza di carta d'identità e passaporto va anche nella scheda: la vedono Home e agenda.
    const s = schede.find((b) => b.id === d.bimba); const campi = s && campiConScadenza(s.campi, d.tipo, d.scadenza);
    if (campi) cambiaScheda(s.id, { campi });
    setModulo(null); ctx.mostra?.('Documento salvato');
  });
  const archivia = (id) => ctx.esegui(async () => { await archiviaDocumento(archivioDb, id); setDocs((v) => v.filter((x) => x.id !== id)); setModulo(null); ctx.mostra?.('Documento archiviato'); });

  return <section className="pp-bc-documenti" aria-label="Documenti delle bimbe">
    <div className="pp-bc-agenda-testa"><h2>Documenti</h2><button type="button" className="pp-bottone" onClick={() => setModulo({ bimba: solo || (schede.length === 1 ? schede[0].id : null), tipo: TIPI_DOCUMENTO[0], numero: '', scadenza: '', file: [] })}>+ Documento</button></div>
    {schede.length > 1 && <Scelta schede={schede} valore={solo} onScegli={setSolo} />}
    {avvisi.map(({ d, st }) => <p key={d.id} className={`pp-bc-avviso ${st.stato}`} role="status">
      <strong>{d.tipo} di {nome(d.bimba)}</strong> {st.stato === 'scaduto' ? `è ${st.testo}` : `scade ${st.testo}`}{/identit/i.test(d.tipo) ? ': prenota il rinnovo in Comune.' : '.'}
    </p>)}
    {modulo && !modulo.id && <ModuloDocumento iniziale={modulo} schede={schede} genere="documento" onSalva={(r) => salva(r)} onChiudi={() => setModulo(null)} />}
    {!elenco.length && !modulo && <p className="pp-md-mancano">Nessun documento: aggiungi carta d'identità, passaporto, tessera sanitaria con foto fronte e retro.</p>}
    <div className="pp-bc-docs">
      {elenco.map((d) => <Documento key={d.id} d={d} nome={nome(d.bimba)} oggi={oggi} modifica={modulo?.id === d.id}
        onModifica={() => setModulo(modulo?.id === d.id ? null : d)}
        modulo={<ModuloDocumento iniziale={d} schede={schede} genere="documento" onSalva={(r) => salva(r, d.id)} onChiudi={() => setModulo(null)} onArchivia={() => archivia(d.id)} />} />)}
    </div>
  </section>;
}

function Documento({ d, nome, oggi, modifica, onModifica, modulo }) {
  const [vedi, setVedi] = useState(false);
  const st = statoDocumento(d.scadenza, oggi);
  const fronte = d.file.find((f) => f.lato === 'fronte'), retro = d.file.find((f) => f.lato === 'retro'), altri = d.file.filter((f) => f !== fronte && f !== retro);
  return <article className="pp-bc-card pp-bc-doc">
    <div className="pp-bc-card-testa">
      <div><h3>{d.tipo}</h3><p className="pp-riga-meta">{nome}{d.numero && <> · <span className="pp-bc-numero">{vedi ? d.numero : mascheraNumero(d.numero)}</span></>}{d.titolo && ` · ${d.titolo}`}</p></div>
      {st && <span className={`pp-bc-stato ${st.stato}`}>{st.testo}</span>}
    </div>
    {(fronte || retro || altri.length > 0) && <div className="pp-bc-files">
      {fronte && <File f={fronte} etichetta="fronte" />}{retro && <File f={retro} etichetta="retro" />}{altri.map((f) => <File key={f.path} f={f} />)}
    </div>}
    <div className="pp-bc-doc-piede">
      <span>{d.scadenza ? `Scade il ${dataBreve(d.scadenza)}` : 'Senza scadenza'}</span>
      {d.numero && <button type="button" className="pp-md-copia" aria-pressed={vedi} onClick={() => setVedi(!vedi)}>{vedi ? 'Nascondi' : 'Mostra'}</button>}
      <button type="button" className="pp-md-copia" aria-pressed={modifica} onClick={onModifica}>{modifica ? 'Chiudi' : 'Modifica'}</button>
    </div>
    {modifica && modulo}
  </article>;
}

function ModuloDocumento({ iniziale, schede, genere, onSalva, onChiudi, onArchivia }) {
  const [r, setR] = useState({ ...iniziale, data: iniziale.data || (genere === 'visita' ? oggiIso() : ''), scadenza: iniziale.scadenza || '', file: iniziale.file || [] });
  const [errore, setErrore] = useState(''), [invio, setInvio] = useState(''), [chiedi, setChiedi] = useState(false);
  const metti = (k, v) => setR((x) => ({ ...x, [k]: v }));
  const aggiungi = async (f, lato = null) => {
    if (!f) return;
    if (!r.bimba) { setErrore('Prima scegli la bimba'); return; }
    setInvio('Carico il file…'); setErrore('');
    try {
      const x = await carica(r.bimba, f);
      setR((v) => ({ ...v, file: [...v.file.filter((y) => !lato || y.lato !== lato), { ...x, ...(lato ? { lato } : {}) }] }));
    } catch (e) { setErrore(e.message || 'Caricamento non riuscito'); } finally { setInvio(''); }
  };
  const salva = () => { try { setErrore(''); onSalva(r); } catch (e) { setErrore(e.message); } };
  const tipi = genere === 'visita' ? ['Pediatra', 'Vaccino', 'Dentista', 'Visita specialistica', 'Esami', 'Certificato sportivo', 'Altro'] : TIPI_DOCUMENTO;
  return <div className="pp-bs-nuovo pp-bc-modulo" role="group" aria-label={genere === 'visita' ? 'Visita o referto' : 'Documento'}>
    {!iniziale.id && schede.length > 1 && <><span className="pp-bs-etichetta">Di chi</span><Scelta schede={schede} valore={r.bimba} onScegli={(id) => { if (r.file.length && id !== r.bimba) { setErrore('I file già caricati restano della bimba scelta prima'); return; } metti('bimba', id); }} tutte={false} /></>}
    <span className="pp-bs-etichetta">{genere === 'visita' ? 'Che visita' : 'Che documento'}</span>
    <div className="pp-ac-tipi">{tipi.map((t) => <button key={t} type="button" className={r.tipo === t ? 'scelto' : ''} onClick={() => metti('tipo', t)}>{t}</button>)}</div>
    <div className="pp-ac-nuovo">
      {genere === 'visita' ? <>
        <input value={r.titolo || ''} placeholder="Cosa (es. Bilancio di salute 6 anni)" aria-label="Cosa" onChange={(e) => metti('titolo', e.target.value)} />
        <input type="date" value={r.data} aria-label="Giorno della visita" onChange={(e) => metti('data', e.target.value)} />
        <input value={r.luogo || ''} placeholder="Dove, medico" aria-label="Dove, medico" onChange={(e) => metti('luogo', e.target.value)} />
        <label className="pp-bc-campo">Valido fino al (facoltativo)<input type="date" value={r.scadenza} onChange={(e) => metti('scadenza', e.target.value)} /></label>
      </> : <>
        <input value={r.numero || ''} placeholder="Numero (es. CA12345AB)" aria-label="Numero del documento" autoComplete="off" onChange={(e) => metti('numero', e.target.value)} />
        <label className="pp-bc-campo">Scade il<input type="date" value={r.scadenza} onChange={(e) => metti('scadenza', e.target.value)} /></label>
        {r.tipo === 'Altro' || r.tipo === 'Tessera o abbonamento' ? <input value={r.titolo || ''} placeholder="Nome (es. Tessera piscina)" aria-label="Nome" onChange={(e) => metti('titolo', e.target.value)} /> : null}
      </>}
      <input className="pp-ac-nuovo-note" value={r.note || ''} placeholder="Note" aria-label="Note" onChange={(e) => metti('note', e.target.value)} />
    </div>
    <div className="pp-bc-files">{r.file.map((f) => <File key={f.path} f={f} etichetta={f.lato} />)}</div>
    <div className="pp-ac-carica">
      {genere === 'documento' ? <>
        <Scatta etichetta={r.file.some((f) => f.lato === 'fronte') ? 'Rifai fronte' : 'Foto fronte'} disabled={Boolean(invio)} onFile={(f) => aggiungi(f, 'fronte')} />
        <Scatta etichetta={r.file.some((f) => f.lato === 'retro') ? 'Rifai retro' : 'Foto retro'} disabled={Boolean(invio)} onFile={(f) => aggiungi(f, 'retro')} chiaro />
      </> : <Scatta etichetta="Fotografa referto" disabled={Boolean(invio)} onFile={(f) => aggiungi(f)} />}
      <Scatta etichetta="Allega file" disabled={Boolean(invio)} onFile={(f) => aggiungi(f)} file chiaro />
    </div>
    {invio && <p className="pp-md-mancano" role="status">{invio}</p>}
    {errore && <p className="pp-messaggio pp-messaggio-errore">{errore}</p>}
    {chiedi ? <Conferma testo="Archiviare? Non si cancella, sparisce solo dall'elenco." etichetta="Archivia" onSi={onArchivia} onNo={() => setChiedi(false)} />
      : <div className="pp-ac-nuovo-azioni">
        <button type="button" className="pp-bottone" disabled={Boolean(invio)} onClick={salva}>Salva</button>
        <button type="button" className="pp-bottone pp-bottone-chiaro" onClick={onChiudi}>Annulla</button>
        {onArchivia && <button type="button" className="pp-md-archivia" onClick={() => setChiedi(true)}>Archivia</button>}
      </div>}
    <p className="pp-riga-meta">I file li vedono solo Luca, la mamma e le bimbe.</p>
  </div>;
}

function Scatta({ etichetta, onFile, disabled, file = false, chiaro = false }) {
  const ref = useRef(null);
  return <>
    <button type="button" className={`pp-bottone${chiaro ? ' pp-bottone-chiaro' : ''}`} disabled={disabled} onClick={() => ref.current?.click()}>{etichetta}</button>
    <input ref={ref} type="file" hidden aria-label={etichetta} accept={file ? 'application/pdf,image/*' : 'image/*'} {...(file ? {} : { capture: 'environment' })}
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; onFile(f); }} />
  </>;
}

/* ---------- Salute (tavola 10) ---------- */

export function BimbeSalute({ ctx, schede, docs, setDocs, vai }) {
  const [solo, setSolo] = useState(null), [modulo, setModulo] = useState(null);
  const oggi = oggiIso();
  const arrivo = useMemo(() => saluteInArrivo(schede, oggi).filter((x) => !solo || x.bimba === solo), [schede, oggi, solo]);
  const nome = (id) => primoNome(schede.find((b) => b.id === id) || {});
  const salva = (r, id) => ctx.esegui(async () => {
    const d = await salvaDocumento(archivioDb, { ...r, genere: 'visita' }, id);
    setDocs((v) => (id ? v.map((x) => (x.id === id ? d : x)) : [...v, d])); setModulo(null); ctx.mostra?.('Visita salvata');
  });
  const archivia = (id) => ctx.esegui(async () => { await archiviaDocumento(archivioDb, id); setDocs((v) => v.filter((x) => x.id !== id)); setModulo(null); ctx.mostra?.('Visita archiviata'); });
  const visite = docs ? visiteDi(docs, solo) : [];
  const perAnno = visite.reduce((m, d) => { const a = String(d.data || '').slice(0, 4) || '—'; (m[a] ||= []).push(d); return m; }, {});

  return <section className="pp-bc-salute" aria-label="Salute delle bimbe">
    <div className="pp-bc-agenda-testa"><h2>Salute</h2></div>
    {schede.length > 1 && <Scelta schede={schede} valore={solo} onScegli={setSolo} />}
    <div className="pp-bc-card">
      <h3>In arrivo</h3>
      {!arrivo.length && <p className="pp-md-mancano">Niente nei prossimi due mesi. Le date di vaccini, bilanci e dentista si scrivono nella scheda di ogni bimba.</p>}
      {arrivo.map((x) => <div key={x.chiave} className={`pp-bc-arrivo${x.giorni < 0 ? ' passato' : ''}`}>
        <span className="pp-bc-riga-testo"><strong>{x.titolo} · {x.nome}</strong><em>{x.data ? `${new Date(`${x.data}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}${x.ora ? ` · ${x.ora}` : ''}` : ''}</em></span>
        <span className="pp-bc-stato presto">{x.giorni < 0 ? 'da fare' : x.giorni === 0 ? 'oggi' : `tra ${x.giorni} g`}</span>
      </div>)}
      <button type="button" className="pp-md-piu" onClick={() => vai('schede')}>Date nelle schede</button>
    </div>

    {docs === undefined ? <p className="pp-md-mancano">Carico…</p> : docs === null ? <NonAttiva cosa="Visite e referti" /> : <>
      {modulo && !modulo.id && <ModuloDocumento iniziale={modulo} schede={schede} genere="visita" onSalva={(r) => salva(r)} onChiudi={() => setModulo(null)} />}
      {!modulo && <button type="button" className="pp-bottone pp-bc-nuova" onClick={() => setModulo({ bimba: solo || (schede.length === 1 ? schede[0].id : null), tipo: 'Pediatra', titolo: '', file: [] })}>+ Visita o referto</button>}
      {!visite.length && !modulo && <p className="pp-md-mancano">Nessuna visita: aggiungi bilanci, vaccini, visite e i loro referti (foto o PDF).</p>}
      {Object.entries(perAnno).sort(([a], [b]) => b.localeCompare(a)).map(([anno, righe]) => <div key={anno} className="pp-bc-card">
        <h3>Visite e referti{solo ? ` di ${nome(solo)}` : ''} · {anno}</h3>
        {righe.map((d) => <div key={d.id} className="pp-bc-visita">
          <span className="pp-bc-data"><b>{d.data ? d.data.slice(8, 10) : '—'}</b>{d.data ? new Date(`${d.data}T12:00:00`).toLocaleDateString('it-IT', { month: 'short' }).toUpperCase() : ''}</span>
          <div className="pp-bc-riga-testo">
            <strong>{d.tipo}{d.titolo ? `: ${d.titolo}` : ''}</strong>
            <em>{[!solo && nome(d.bimba), d.luogo, d.scadenza && `valido fino al ${dataBreve(d.scadenza)}`].filter(Boolean).join(' · ')}</em>
            {d.file.length > 0 && <div className="pp-bc-files">{d.file.map((f) => <File key={f.path} f={f} />)}</div>}
            {modulo?.id === d.id ? <ModuloDocumento iniziale={d} schede={schede} genere="visita" onSalva={(r) => salva(r, d.id)} onChiudi={() => setModulo(null)} onArchivia={() => archivia(d.id)} />
              : <button type="button" className="pp-md-copia" onClick={() => setModulo(d)}>Modifica</button>}
          </div>
        </div>)}
      </div>)}
    </>}
  </section>;
}
