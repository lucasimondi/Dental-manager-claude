// DOCUMENTI-NUOVO passo 3 — «Aggiungi un documento» in due passi (PO 2026-12-10: "Fai il carica in due passi").
// 1 · Da dove: Scansiona (lo scanner di sempre, che poi torna qui), File dal telefono, Da Drive o altre app.
// 2 · Controlla e salva: anteprima, titolo, cartella, persona, scadenza e promemoria → Archivia.
// Il salvataggio è lo stesso di «Archivia un documento» (caricaDocumento + verifica nell'archivio).
import { useEffect, useRef, useState } from 'react';
import { archivioDb } from '../../lib/supabasePersonal.js';
import { caricaDocumento } from '../../lib/archivio.js';
import { salvaValidita } from '../../lib/portafoglio.js';
import { mettiInSalute } from '../../lib/salute.js';
import { collega } from '../../lib/mieCose.js';
import { preparaFile as preparaCaricamento } from '../../lib/file.js';
import { titoloProposto, rigaFile, tipoAnteprima, contaPagine, dataValida } from '../../lib/aggiungiDocumento.js';
import { tokenSessione } from '../../ui.jsx';
import { IconaFotocamera, IconaFile, IconaNuvola, IconaTaglia } from '../../Icone.jsx';
import './documentiNuovo.css';

export const RITORNO = 'aggiungi-documento';
const ACCETTA = 'image/*,application/pdf,.heic,.heif,.doc,.docx,.xls,.xlsx,.odt,.ods,.txt,.rtf';

function Passi({ passo }) {
  return (
    <div className="ppa-passi" role="status">
      <span>Passo {passo} di 2</span>
      <span className="ppa-puntini" aria-hidden="true"><i className="ppa-attivo" /><i className={passo === 2 ? 'ppa-attivo' : ''} /></span>
    </div>
  );
}

export function PaginaAggiungiDocumento({ ctx, sostituisci, opzioni = {}, file: fileIniziale = null }) {
  const { mostra, aggiorna, impostazioni, fascicoli = [] } = ctx;
  const [file, setFile] = useState(fileIniziale);
  const [pagine, setPagine] = useState(null);
  const [anteprima, setAnteprima] = useState(null);
  const [titolo, setTitolo] = useState(opzioni.descrizione || titoloProposto(fileIniziale?.name));
  const [fascicolo, setFascicolo] = useState(opzioni.fascicolo || '');
  const [cambiaCartella, setCambiaCartella] = useState(false);
  const [persona, setPersona] = useState(opzioni.persona || '');
  const [scadenza, setScadenza] = useState('');
  const [ricorda, setRicorda] = useState(true);
  const [leggi, setLeggi] = useState(!opzioni.nonAnalizzare);
  const [stato, setStato] = useState(null);
  const daFile = useRef(null);
  const daDrive = useRef(null);
  const opzioniBase = { ...opzioni, ritorno: RITORNO };

  useEffect(() => {
    if (!file) { setAnteprima(null); setPagine(null); return undefined; }
    let vivo = true;
    const url = tipoAnteprima(file) === 'immagine' ? URL.createObjectURL(file) : null;
    setAnteprima(url);
    contaPagine(file).then((n) => vivo && setPagine(n));
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [file]);

  const scegli = (f) => {
    if (!f) return;
    setFile(f); setStato(null);
    setTitolo((t) => t || titoloProposto(f.name));
  };
  const ricomincia = () => {
    setFile(null); setTitolo(''); setScadenza(''); setStato(null); setCambiaCartella(false);
    setPersona(opzioni.persona || ''); setFascicolo(opzioni.fascicolo || ''); setLeggi(true);
  };
  const nomeCartella = (fascicolo && fascicoli.find((f) => f.codice === fascicolo)?.nome) || (leggi ? 'La sceglie Poliedron leggendolo' : 'Caricati');

  const archivia = async (unAltro = false) => {
    if (!file || stato?.invio) return;
    if (scadenza && !dataValida(scadenza)) { setStato({ errore: true, testo: 'Scegli una scadenza valida.' }); return; }
    setStato({ invio: true, testo: 'Preparo il file…' });
    try {
      const pronto = await preparaCaricamento(file);
      setStato({ invio: true, testo: leggi ? 'Salvo su Drive e leggo il documento…' : 'Salvo su Drive…' });
      const scritto = titolo.trim();
      const proposto = titoloProposto(file.name);
      const r = await caricaDocumento({
        token: await tokenSessione(), ...pronto,
        descrizione: scritto, ...(scritto && scritto !== proposto ? { titolo: scritto } : {}),
        fascicolo, portafoglio: !!opzioni.portafoglio, nonAnalizzare: !leggi, persona, categoria: opzioni.categoria || '',
      });
      setStato({ invio: true, testo: 'Verifico il documento nell’archivio…' });
      const verifica = await archivioDb.from('documenti').select('id').eq('id', r.id).maybeSingle();
      if (verifica.error || !verifica.data) {
        throw new Error('Il file potrebbe essere stato salvato su Drive, ma non risulta nell’archivio. Non ripetere il caricamento: verifica prima per evitare duplicati.');
      }
      if (opzioni.cosa?.id) await collega(archivioDb, { id: r.id }, opzioni.cosa.id, opzioni.cosa.tipo).catch(() => {});
      if (opzioni.salute) await mettiInSalute(archivioDb, r.id).catch(() => {});
      let avviso = '';
      if (scadenza) {
        try { await salvaValidita(archivioDb, { id: r.id, titolo: r.titolo || scritto, persona }, scadenza, { promemoria: ricorda }); }
        catch (e) { avviso = ` · scadenza non salvata: ${e.message}`; }
      }
      ctx.ricorda?.([file]);
      aggiorna();
      mostra(`${r.duplicato ? 'Era già in archivio' : `Archiviato: ${r.titolo || scritto || file.name}`}${avviso}`);
      if (unAltro) { ricomincia(); return; }
      sostituisci({ tipo: 'documento', id: r.id });
    } catch (e) {
      setStato({ errore: true, testo: e.message });
    }
  };

  const inputs = (
    <>
      <input ref={daFile} type="file" accept={ACCETTA} hidden onChange={(e) => { scegli(e.target.files[0]); e.target.value = ''; }} />
      <input ref={daDrive} type="file" hidden onChange={(e) => { scegli(e.target.files[0]); e.target.value = ''; }} />
    </>
  );

  if (!file) {
    return (
      <div className="ppd ppa">
        {inputs}
        <Passi passo={1} />
        <h2 className="ppa-titolo"><span>1</span> Da dove</h2>
        <div className="ppa-sorgenti">
          <button type="button" className="ppa-sorgente ppa-scansiona" onClick={() => sostituisci({ tipo: 'scansione', opzioni: { ...opzioniBase, fotocamera: true } })}>
            <span className="ppa-sorgente-icona"><IconaFotocamera size={26} /></span><strong>Scansiona</strong><span>Fotocamera</span>
          </button>
          <button type="button" className="ppa-sorgente" onClick={() => daFile.current.click()}>
            <span className="ppa-sorgente-icona"><IconaFile size={26} /></span><strong>File</strong><span>Dal telefono</span>
          </button>
          <button type="button" className="ppa-sorgente" onClick={() => daDrive.current.click()}>
            <span className="ppa-sorgente-icona"><IconaNuvola size={26} /></span><strong>Da Drive</strong><span>O altre app</span>
          </button>
        </div>
        <p className="ppa-nota">Gli allegati delle email arrivano in Poliedron da soli: non serve caricarli.</p>
      </div>
    );
  }

  const invio = !!stato?.invio;
  return (
    <div className="ppd ppa">
      {inputs}
      <Passi passo={2} />
      <div className="ppa-testa2">
        <h2 className="ppa-titolo"><span>2</span> Controlla e salva</h2>
        <span className="ppa-proposto">Proposto da Poliedron</span>
      </div>
      <fieldset className="ppa-campi" disabled={invio}>
        <div className="ppd-carta ppa-anteprima">
          {anteprima ? <img src={anteprima} alt="" /> : <span className="ppa-anteprima-icona"><IconaFile size={30} /></span>}
          <div className="ppa-anteprima-testi">
            <strong>{file.name}</strong>
            <span>{rigaFile(file, pagine)}</span>
            {tipoAnteprima(file) !== 'file' && (
              <button type="button" className="ppd-link ppa-ritaglia" onClick={() => sostituisci({ tipo: 'scansione', files: [file], opzioni: { ...opzioniBase, descrizione: titolo } })}>
                <IconaTaglia size={16} /> Ritaglia o aggiungi pagina
              </button>
            )}
          </div>
          <button type="button" className="ppd-link ppa-cambia-file" onClick={ricomincia}>Cambia</button>
        </div>

        <label className="ppa-campo"><span>Titolo</span>
          <input aria-label="Titolo" value={titolo} onChange={(e) => setTitolo(e.target.value)} placeholder={leggi ? 'Lo propone Poliedron leggendolo' : 'Es. Contratto luce 2026'} />
        </label>

        <div className="ppa-campo">
          <span id="ppa-cartella">Cartella</span>
          {cambiaCartella ? (
            <select aria-labelledby="ppa-cartella" className="pp-select" value={fascicolo} onChange={(e) => setFascicolo(e.target.value)}>
              <option value="">{leggi ? 'In automatico (la sceglie Poliedron)' : 'Caricati'}</option>
              {fascicoli.filter((f) => f.codice !== 'clinico_pazienti').map((f) => <option key={f.codice} value={f.codice}>{f.nome}</option>)}
            </select>
          ) : (
            <div className="ppa-valore"><strong>{nomeCartella}</strong><button type="button" className="ppd-link" onClick={() => setCambiaCartella(true)}>Cambia</button></div>
          )}
        </div>

        <div className="ppa-due">
          <label className="ppa-campo"><span>Persona</span>
            <select aria-label="Persona" className="pp-select" value={persona} onChange={(e) => setPersona(e.target.value)}>
              <option value="">Nessuna</option>
              {(impostazioni?.persone || []).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className="ppa-campo"><span>Scadenza</span>
            <input aria-label="Scadenza" type="date" value={scadenza} onChange={(e) => setScadenza(e.target.value)} />
          </label>
        </div>

        {scadenza && (
          <label className="ppa-interruttore">
            <input type="checkbox" role="switch" aria-label="Ricordamelo nelle Scadenze" aria-describedby="ppa-ricorda-nota" checked={ricorda} onChange={(e) => setRicorda(e.target.checked)} />
            <span><strong>Ricordamelo nelle Scadenze</strong><small id="ppa-ricorda-nota">Compare tra le scadenze alla data indicata</small></span>
          </label>
        )}
        <label className="ppa-interruttore">
          <input type="checkbox" role="switch" aria-label="Fai leggere a Poliedron" aria-describedby="ppa-leggi-nota" checked={leggi} onChange={(e) => setLeggi(e.target.checked)} />
          <span><strong>Fai leggere a Poliedron</strong><small id="ppa-leggi-nota">Titolo, cartella e date dal contenuto. I documenti dei pazienti non vengono mai letti.</small></span>
        </label>
      </fieldset>

      {stato?.errore && <p className="pp-messaggio pp-messaggio-errore" role="alert">{stato.testo}</p>}
      <div className="ppa-azioni">
        <button type="button" className="ppa-archivia" disabled={invio} onClick={() => archivia(false)}>{invio ? stato.testo : 'Archivia'}</button>
        <button type="button" className="ppa-altro" disabled={invio} onClick={() => archivia(true)}>Archivia e aggiungi un altro</button>
      </div>
    </div>
  );
}
