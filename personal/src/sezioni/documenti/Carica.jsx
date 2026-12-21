// Documenti — archivia un file (foto, PDF, scansione): da qui vanno anche bollette e foto degli album.
import { useEffect, useRef, useState } from 'react';
import { archivioDb } from '../../lib/supabasePersonal.js';
import { caricaDocumento, pagamentoDaDocumento, aggiornaScadenza } from '../../lib/archivio.js';
import { catalogaFoto } from '../../lib/foto.js';
import { mettiInSalute } from '../../lib/salute.js';
import { collega } from '../../lib/mieCose.js';
import { preparaFile as preparaCaricamento } from '../../lib/file.js';
import { tokenSessione } from '../../ui.jsx';
import { IconaFotocamera, IconaFile, IconaScansiona } from '../../Icone.jsx';
import { Segmenti } from '../../ui.jsx';
import { ArchiviaStudio } from './ArchiviaStudio.jsx';
import { numeroEuro } from '../../pdf/proposte.js';
import TipoETag, { ricordaTipoETag } from '../../../../shared/documenti/TipoETag.jsx';

export function PaginaCarica({ opzioni, file: fileIniziale, ctx, sostituisci }) {
  const { aggiorna, mostra, impostazioni, fascicoli } = ctx;
  const [file, setFile] = useState(fileIniziale || null);
  const [anteprima, setAnteprima] = useState(() => (fileIniziale?.type?.startsWith('image/') ? URL.createObjectURL(fileIniziale) : null));
  const [descrizione, setDescrizione] = useState(opzioni.descrizione || '');
  const [fascicolo, setFascicolo] = useState(opzioni.fascicolo || '');
  const [persona, setPersona] = useState(opzioni.persona || '');
  const [categoria, setCategoria] = useState(opzioni.categoria || '');
  const [tieni, setTieni] = useState(!!opzioni.portafoglio);
  const [nonAnalizzare, setNonAnalizzare] = useState(!!opzioni.nonAnalizzare || !!opzioni.soloArchiviazione);
  const [stato, setStato] = useState(null);
  // ACQUISISCI-UNICO: dal tasto unico si sceglie dove archiviare (Personale o Studio · paziente).
  const [dove, setDove] = useState('personale');
  const [tag, setTag] = useState([]); // DOCUMENTI-TAG: tag per trovarlo dopo
  // PDF-PRO fase 2: codice pagoPA / bonifico letto nello scanner → importo e scadenza precompilati, modificabili.
  // Diventa solo un promemoria nei pagamenti da fare: nessun pagamento parte da qui.
  const letto = opzioni.pagamentoLetto || null;
  const [importo, setImporto] = useState(letto?.importo != null ? String(letto.importo).replace('.', ',') : '');
  const [scadenza, setScadenza] = useState(letto?.scadenza || '');
  const [daPagare, setDaPagare] = useState(Boolean(letto));
  const fotocamera = useRef(null);
  const archivio = useRef(null);
  const autoAvviato = useRef(false);

  useEffect(() => () => anteprima && URL.revokeObjectURL(anteprima), [anteprima]);
  const scegli = (f) => {
    if (!f) return;
    setFile(f); setStato(null);
    setAnteprima(f.type.startsWith('image/') ? URL.createObjectURL(f) : null);
  };
  const invia = async () => {
    setStato({ invio: true, testo: 'Preparo il file…' });
    try {
      const pronto = await preparaCaricamento(file);
      setStato({ invio: true, testo: nonAnalizzare ? 'Salvo su Drive…' : 'Salvo su Drive e leggo il documento…' });
      const r = await caricaDocumento({ token: await tokenSessione(), ...pronto, descrizione, fascicolo, portafoglio: tieni, nonAnalizzare: opzioni.soloArchiviazione || nonAnalizzare, persona, categoria });
      setStato({ invio: true, testo: 'Verifico il documento nell’archivio…' });
      const verifica = await archivioDb.from('documenti').select('id').eq('id', r.id).maybeSingle();
      if (verifica.error || !verifica.data) {
        throw new Error('Il file potrebbe essere stato salvato su Drive, ma non risulta nell’archivio. Non ripetere il caricamento: verifica prima per evitare duplicati.');
      }
      // DOCUMENTI-TAG: i tag scelti si aggiungono a quelli che l'archivio mette da solo.
      if (r.id && tag.length) {
        const { data: d } = await archivioDb.from('documenti').select('tag').eq('id', r.id).maybeSingle();
        await archivioDb.from('documenti').update({ tag: [...new Set([...(d?.tag || []), ...tag])] }).eq('id', r.id);
        ricordaTipoETag(null, tag);
      }
      // APP-AUTO-CASA-SALUTE: da una scheda di Auto, Casa o Salute il documento resta collegato a quella scheda.
      if (r.id && opzioni.cosa?.id) await collega(archivioDb, { id: r.id }, opzioni.cosa.id, opzioni.cosa.tipo).catch(() => {});
      // Da La mia salute: il documento resta lì anche se la lettura cambia categoria.
      if (r.id && opzioni.salute) await mettiInSalute(archivioDb, r.id).catch(() => {});
      aggiorna();
      // PDF-PRO fase 2: avviso pagoPA / bonifico letto dal codice → promemoria nei pagamenti da fare.
      if (r.id && letto && daPagare) {
        const [primo] = await pagamentoDaDocumento(archivioDb, r.id, {});
        const s = primo ? { ...primo, ...(await aggiornaScadenza(archivioDb, primo.id, { descrizione: descrizione || letto.nome, importo: numeroEuro(importo) ?? '', ...(scadenza ? { data: scadenza } : {}) })) } : null;
        aggiorna();
        mostra('Aggiunto ai pagamenti da fare: controlla importo e scadenza');
        if (s) { sostituisci({ tipo: 'pagamento', s }); return; }
      }
      // Da Conti: il documento diventa (o si collega a) un pagamento da fare.
      if (r.id && (opzioni.pagamento || opzioni.pagamentoId)) {
        const [primo] = await pagamentoDaDocumento(archivioDb, r.id, { categoria: opzioni.categoriaPagamento || null, pagamentoId: opzioni.pagamentoId || null });
        aggiorna();
        mostra(opzioni.pagamentoId ? 'Documento allegato al pagamento' : 'Letto: controlla importo e scadenza');
        if (primo) { sostituisci({ tipo: 'pagamento', s: primo }); return; }
      }
      // Da Foto e video: la foto o il video va nell'album scelto.
      if (r.id && fascicolo === 'foto_video') {
        if (opzioni.album) await catalogaFoto(archivioDb, r.id, { album: opzioni.album }).catch(() => {});
        aggiorna(); mostra(r.duplicato ? 'Era già in archivio' : `Aggiunto a Foto e video${opzioni.album ? ` · ${opzioni.album}` : ''}`);
        sostituisci({ tipo: 'fotovideo', album: opzioni.album || null }); return;
      }
      mostra(r.duplicato ? 'Era già in archivio' : `Archiviato: ${r.titolo}`);
      if (r.id) sostituisci({ tipo: 'documento', id: r.id });
    } catch (e) {
      setStato({ errore: true, testo: e.message });
    }
  };

  // MIA-SALUTE: senza un file già scelto si passa all'unico strumento «Scansiona o allega»
  // (le foto e i video degli album restano qui, con i loro selettori).
  useEffect(() => {
    if (!fileIniziale && opzioni.fascicolo !== 'foto_video') sostituisci({ tipo: 'scansione', opzioni });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Le foto scelte dalle azioni rapide vengono archiviate senza ulteriori tocchi.
  // Il ref impedisce invii duplicati anche con effetti React rieseguiti.
  useEffect(() => {
    if (!opzioni.autoInvia || !file || autoAvviato.current) return;
    autoAvviato.current = true;
    void invia();
  }, []); // Solo al montaggio: il file iniziale è già disponibile.

  return (
    <>
      <input ref={fotocamera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => scegli(e.target.files[0])} />
      <input ref={archivio} type="file" accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.odt,.ods,.txt,.rtf,.heic,.heif" hidden onChange={(e) => scegli(e.target.files[0])} />
      {!file ? (
        opzioni.fascicolo !== 'foto_video' ? (
          <button className="pp-bottone pp-bottone-largo" onClick={() => sostituisci({ tipo: 'scansione', opzioni })}><IconaScansiona size={20} /> Scansiona o allega</button>
        ) : <div className="pp-sorgenti">
          <button className="pp-sorgente" onClick={() => fotocamera.current.click()}><IconaFotocamera size={28} /><span>Scatta una foto</span></button>
          <button className="pp-sorgente pp-sorgente-larga" onClick={() => archivio.current.click()}><IconaFile size={28} /><span>Foto, PDF o file da iCloud, Drive e altre app</span></button>
        </div>
      ) : (
        <div className="pp-scelto">
          {anteprima ? <img src={anteprima} alt="" /> : <span className="pp-scelto-icona"><IconaFile size={28} /></span>}
          <div><strong>{file.name}</strong><span className="pp-riga-meta">{file.size < 1048576 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1048576).toFixed(1)} MB`}</span></div>
          <button className="pp-testo-link" onClick={() => { setFile(null); setAnteprima(null); }}>Cambia</button>
        </div>
      )}
      {opzioni.destinazione && <div className="pp-campo"><span>Dove archiviare</span><Segmenti voci={[['personale', 'Personale'], ['studio', 'Studio · paziente']]} attiva={dove} onScegli={setDove} /></div>}
      {dove === 'studio' ? <ArchiviaStudio file={file} titolo={descrizione || opzioni.descrizione || ''} ctx={ctx} onFatto={() => { ctx.aggiorna?.(); ctx.indietro?.(); }} /> : <>
      <label className="pp-campo"><span>Cos'è (facoltativo)</span>
        <input value={descrizione} onChange={(e) => setDescrizione(e.target.value)} placeholder="Es. Carta d'identità, fronte e retro" />
      </label>
      <div className="pp-due">
        <label className="pp-campo"><span>Persona</span>
          <select className="pp-select" value={persona} onChange={(e) => setPersona(e.target.value)}>
            <option value="">Nessuna</option>
            {impostazioni.persone.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="pp-campo"><span>Tipo</span>
          <select className="pp-select" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Nessuno</option>
            {impostazioni.categorie.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </label>
      </div>
      {letto && <div className="pp-letto-codice">
        <p className="pp-riga-meta">{letto.tipo === 'pagopa' ? `Avviso pagoPA${letto.codiceAvviso ? ` · codice ${letto.codiceAvviso}` : ''}` : `Bonifico${letto.iban ? ` · ${letto.iban}` : ''}`}: dati letti dal codice, controllali.</p>
        <div className="pp-due">
          <label className="pp-campo"><span>Importo (€)</span><input inputMode="decimal" value={importo} onChange={(e) => setImporto(e.target.value)} placeholder="0,00" /></label>
          <label className="pp-campo"><span>Scadenza</span><input type="date" value={scadenza} onChange={(e) => setScadenza(e.target.value)} /></label>
        </div>
        <label className="pp-interruttore"><input type="checkbox" checked={daPagare} onChange={(e) => setDaPagare(e.target.checked)} /><span>Aggiungi ai pagamenti da fare (solo promemoria, non paga nulla)</span></label>
      </div>}
      <TipoETag tag={tag} onTag={setTag} />
      <label className="pp-campo"><span>Fascicolo</span>
        <select className="pp-select" value={fascicolo} onChange={(e) => setFascicolo(e.target.value)}>
          <option value="">Scegli in automatico</option>
          {fascicoli.map((f) => <option key={f.codice} value={f.codice}>{f.nome}</option>)}
        </select>
      </label>
      <label className="pp-interruttore"><input type="checkbox" checked={tieni} onChange={(e) => setTieni(e.target.checked)} /><span>Tieni a portata di mano (Personali)</span></label>
      <label className="pp-interruttore"><input type="checkbox" disabled={!!opzioni.soloArchiviazione} checked={nonAnalizzare} onChange={(e) => setNonAnalizzare(e.target.checked)} /><span>Non leggere il contenuto (solo archiviazione)</span></label>
      <p className="pp-riga-meta">Il file va nel tuo Google Drive, cartella "Archivio personale/Caricati". I documenti dei pazienti non vengono mai letti.</p>
      <button className="pp-bottone pp-bottone-largo" disabled={!file || stato?.invio} onClick={invia}>{stato?.invio ? stato.testo : 'Archivia'}</button>
      {stato?.errore && <p className="pp-messaggio pp-messaggio-errore">{stato.testo}</p>}
      </>}
    </>
  );
}
