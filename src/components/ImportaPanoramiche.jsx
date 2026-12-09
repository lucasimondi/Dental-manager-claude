// RADIOGRAFIE-IMPORTA (PO 2026-12-08): importazione in blocco di panoramiche (DICOM o foto) da una
// cartella del computer, abbinate al paziente giusto. L'abbinamento si fa nel browser con i dati del
// DICOM o il nome del file; l'utente controlla l'elenco e conferma. Il caricamento usa l'accesso
// dell'utente sull'archivio protetto `patient-files` (stesse regole dello studio).
import React, { useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { Btn, Modal } from './ui';
import { C } from '../lib/utils';
import { abbina, daIgnorare, dataDicom } from '../lib/radiografie/abbinamento.js';
import { caricaRadiografia, eFileDicom, eFileImmagine } from '../lib/radiografie/carica.js';

const fmtData = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const etichettaPaziente = (p) => `${p.cognome || ''} ${p.nome || ''}`.trim() + (p.dataNascita ? ` (${fmtData(String(p.dataNascita).slice(0, 10))})` : '');
const CERTEZZA = { sicuro: ['Sicuro', '#15803d', '#dcfce7'], probabile: ['Da controllare', '#b45309', '#fef3c7'], manuale: ['Scelto da te', '#5137d0', '#e5e1f8'], nessuno: ['Scegli il paziente', '#b91c1c', '#fee2e2'] };

export default function ImportaPanoramiche({ patients = [], client = supabase, onClose }) {
  const cartellaRef = useRef(null);
  const fileRef = useRef(null);
  const [righe, setRighe] = useState([]);
  const [fase, setFase] = useState('scegli'); // scegli | analizzo | controlla | carico | fatto
  const [progresso, setProgresso] = useState('');
  const [ignorati, setIgnorati] = useState(0);
  const pazienti = useMemo(() => [...patients].sort((a, b) => `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`, 'it')), [patients]);
  const perId = useMemo(() => new Map(patients.map((p) => [String(p.id), p])), [patients]);

  const analizza = async (lista) => {
    const files = Array.from(lista || []);
    if (!files.length) return;
    setFase('analizzo');
    const { leggiIntestazioneDicom } = await import('../lib/radiografie/dicom.js');
    const nuove = []; let saltati = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const percorso = file.webkitRelativePath || file.name;
      setProgresso(`Leggo ${i + 1} di ${files.length}…`);
      if (daIgnorare(percorso)) { saltati++; continue; }
      let dicom = false; let intestazione = null;
      try { dicom = await eFileDicom(file); } catch { dicom = false; }
      if (dicom) intestazione = leggiIntestazioneDicom(await file.arrayBuffer());
      else if (!eFileImmagine(file)) { saltati++; continue; }
      const abb = abbina({ nomeFile: percorso, dicom: intestazione }, patients);
      const esame = dataDicom(intestazione?.dataEsame);
      nuove.push({
        chiave: `${percorso}-${file.size}-${i}`, file, percorso, dicom, intestazione, abb,
        pazienteId: abb.pazienteId != null ? String(abb.pazienteId) : '',
        certezza: abb.pazienteId != null ? abb.certezza : 'nessuno',
        includi: abb.pazienteId != null,
        nomeVisibile: esame ? `${intestazione?.modalita === 'PX' || !intestazione?.descrizione ? 'Panoramica' : intestazione.descrizione} ${fmtData(esame).replace(/\//g, '-')}` : file.name,
        stato: 'attesa', messaggio: '',
      });
    }
    setIgnorati(saltati);
    setRighe(nuove);
    setProgresso('');
    setFase('controlla');
  };

  const cambia = (chiave, patch) => setRighe((rs) => rs.map((r) => (r.chiave === chiave ? { ...r, ...patch } : r)));
  const daCaricare = righe.filter((r) => r.includi && r.pazienteId);

  const carica = async () => {
    setFase('carico');
    for (let i = 0; i < righe.length; i++) {
      const r = righe[i];
      if (!r.includi || !r.pazienteId || r.stato === 'ok') continue;
      setProgresso(`Carico ${daCaricare.indexOf(r) + 1} di ${daCaricare.length}…`);
      cambia(r.chiave, { stato: 'carico' });
      try {
        const { avviso } = await caricaRadiografia(client, perId.get(r.pazienteId)?.id ?? r.pazienteId, r.file, { dicom: r.dicom, nomeVisibile: r.nomeVisibile });
        cambia(r.chiave, { stato: 'ok', includi: false, messaggio: avviso ? `Caricato, ma ${avviso}` : 'Caricato' });
      } catch {
        cambia(r.chiave, { stato: 'errore', messaggio: 'Non riuscito' });
      }
    }
    setProgresso('');
    setFase('fatto');
  };

  const conteggi = righe.reduce((n, r) => ({ ...n, [r.certezza]: (n[r.certezza] || 0) + 1 }), {});
  const caricati = righe.filter((r) => r.stato === 'ok').length;
  const falliti = righe.filter((r) => r.stato === 'errore').length;

  return <Modal title="Importa panoramiche" onClose={fase === 'carico' ? () => {} : onClose} wide>
    <input ref={cartellaRef} type="file" multiple hidden data-testid="importa-cartella" {...{ webkitdirectory: '', directory: '' }} onChange={(e) => { analizza(e.target.files); e.target.value = ''; }} />
    <input ref={fileRef} type="file" multiple hidden data-testid="importa-file" onChange={(e) => { analizza(e.target.files); e.target.value = ''; }} />
    {fase === 'scegli' && <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p style={{ margin: 0, fontSize: 14, color: C.txt, lineHeight: 1.5 }}>Scegli la cartella con le panoramiche (DICOM o foto). Poliedra le abbina ai pazienti con il nome, la data di nascita o il codice fiscale scritti nel DICOM, oppure con il nome del file o della cartella (es. «Rossi Mario»). Prima di caricare controlli tu l'elenco.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn ch="Scegli cartella" ic="folder" onClick={() => cartellaRef.current?.click()} />
        <Btn ch="Scegli file" v="sec" onClick={() => fileRef.current?.click()} />
      </div>
      <p style={{ margin: 0, fontSize: 12, color: C.txm }}>I file vengono letti su questo dispositivo e salvati solo nell'archivio protetto dello studio.</p>
    </div>}
    {(fase === 'analizzo' || progresso) && <div role="status" style={{ padding: 12, color: C.txm }}>{progresso || 'Leggo i file…'}</div>}
    {['controlla', 'carico', 'fatto'].includes(fase) && <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 13, color: C.txm }} data-testid="importa-riepilogo">
        {righe.length} radiografie trovate{ignorati ? ` · ${ignorati} file ignorati (non immagini)` : ''} · {conteggi.sicuro || 0} sicure · {conteggi.probabile || 0} da controllare · {conteggi.nessuno || 0} senza paziente
      </div>
      {fase === 'fatto' && <div role="status" style={{ padding: 10, borderRadius: 10, background: falliti ? '#fee2e2' : '#dcfce7', color: falliti ? '#991b1b' : '#166534', fontWeight: 700, fontSize: 14 }}>{caricati} caricate{falliti ? ` · ${falliti} non riuscite (puoi riprovare)` : ''}. Le trovi nella scheda di ogni paziente, sezione «Panoramiche».</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '55vh', overflowY: 'auto' }}>
        {righe.map((r) => {
          const [lab, col, bg] = CERTEZZA[r.certezza] || CERTEZZA.nessuno;
          const d = r.intestazione;
          return <div key={r.chiave} data-testid="importa-riga" style={{ border: `1px solid ${C.brd}`, borderRadius: 12, padding: 10, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 10px', alignItems: 'center', background: C.sur }}>
            <input type="checkbox" aria-label={`Includi ${r.percorso}`} checked={r.includi} disabled={fase !== 'controlla' || !r.pazienteId} onChange={(e) => cambia(r.chiave, { includi: e.target.checked })} style={{ width: 22, height: 22 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, overflowWrap: 'anywhere' }}>{r.percorso}</div>
              <div style={{ fontSize: 12, color: C.txm }}>{r.dicom ? 'DICOM' : 'Foto'}{d?.nome ? ` · nel file: ${d.nome.replace(/\^/g, ' ')}` : ''}{d?.nascita ? ` · nato ${fmtData(dataDicom(d.nascita))}` : ''}{d?.dataEsame ? ` · esame ${fmtData(dataDicom(d.dataEsame))}` : ''}</div>
            </div>
            <span />
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select aria-label={`Paziente per ${r.percorso}`} value={r.pazienteId} disabled={fase !== 'controlla'} onChange={(e) => cambia(r.chiave, { pazienteId: e.target.value, certezza: e.target.value ? 'manuale' : 'nessuno', includi: !!e.target.value })} style={{ flex: '1 1 220px', minHeight: 44, borderRadius: 10, border: `1px solid ${C.brd}`, padding: '0 8px', fontSize: 14, background: C.sur, color: C.txt }}>
                <option value="">— Scegli il paziente —</option>
                {r.abb.candidati.length > 1 && <optgroup label="Possibili">{r.abb.candidati.map((id) => perId.get(String(id))).filter(Boolean).map((p) => <option key={`c${p.id}`} value={String(p.id)}>{etichettaPaziente(p)}</option>)}</optgroup>}
                <optgroup label="Tutti i pazienti">{pazienti.map((p) => <option key={p.id} value={String(p.id)}>{etichettaPaziente(p)}</option>)}</optgroup>
              </select>
              {r.stato === 'attesa' ? <span title={r.abb.motivo} style={{ fontSize: 12, fontWeight: 700, color: col, background: bg, borderRadius: 8, padding: '4px 8px' }}>{lab}{r.certezza !== 'manuale' && r.abb.motivo ? ` · ${r.abb.motivo}` : ''}</span>
                : <span style={{ fontSize: 12, fontWeight: 700, color: r.stato === 'ok' ? '#15803d' : r.stato === 'errore' ? '#b91c1c' : C.txm }}>{r.stato === 'carico' ? 'Carico…' : r.messaggio}</span>}
            </div>
          </div>;
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {fase === 'controlla' && <><Btn ch="Annulla" v="sec" onClick={onClose} /><Btn ch={`Carica ${daCaricare.length} panoramiche`} ic="upload" dis={!daCaricare.length} onClick={carica} /></>}
        {fase === 'fatto' && <>{falliti > 0 && <Btn ch="Riprova le non riuscite" v="sec" onClick={() => { setRighe((rs) => rs.map((r) => (r.stato === 'errore' ? { ...r, stato: 'attesa' } : r))); setFase('controlla'); }} />}<Btn ch="Chiudi" onClick={onClose} /></>}
      </div>
    </div>}
  </Modal>;
}
