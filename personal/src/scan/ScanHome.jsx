// SCAN-HUB (PO 2026-11-12: «Questo è un software di scansione e gestione PDF che va bene, riesci a
// crearlo così? Modificando Scan?») — la Home di Scan: scanner in evidenza, strumenti a griglia,
// «Da album» / «Da file», i Recenti di questo telefono e il tasto fotocamera sempre in basso.
// Ogni strumento apre una pagina sopra la Home; chiudendola si torna qui.
import { useRef, useState } from 'react';
import { RecentiFile } from './RecentiFile.jsx';
import { ScegliPoliedron } from './ScegliPoliedron.jsx';
import { scansionaConGoogle } from '../pdf/nativo.js';
import {
  IconaScansiona, IconaFile, IconaTessera, IconaTesto, IconaFotocamera, IconaFoto, IconaDocumenti,
  IconaPortafoglio, IconaGraffetta,
} from '../Icone.jsx';

// PDF-APP (PO 2026-11-25 «Scan deve essere Scan e gestore deve essere gestore»; 2026-12-07 «possono essere
// richiamati dalle rispettive app in app»): firma, pagine e comprimi sono nell'app «Poliedron PDF». Da Scan
// il riquadro «Gestore PDF» apre il gestore qui dentro, senza uscire.
export const STRUMENTI_SCAN = [
  ['testo', 'Estrai testo', IconaTesto],
  ['tessera', "Carta d'identità", IconaTessera],
  ['unisci', 'Unisci in un PDF', IconaGraffetta],
  ['pdf', 'Gestore PDF', IconaFile],
  ['archivio', 'Archivio', IconaDocumenti],
  ['personali', 'Documenti personali', IconaPortafoglio],
];

export function ScanHome({ ctx, versioneRecenti, onStrumento, onFiles, coperta = false }) {
  const [daPoliedron, setDaPoliedron] = useState(false); // SCAN-POLIEDRON
  const album = useRef(null), daFile = useRef(null), camera = useRef(null);
  // POLIEDRA-PDF-PRO fase 1: nell'APK lo scanner di Google (pagine già ritagliate); altrimenti la fotocamera di Scan.
  const scanner = async () => {
    if (!(await scansionaConGoogle({ onFiles: (files) => files.length && onFiles(files), onErrore: ctx.mostra }))) onStrumento('scanner');
  };

  return (
    <div className="scan-home">
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
      <input ref={album} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
      <input ref={daFile} type="file" accept="application/pdf,image/*,.heic,.heif" multiple hidden onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />

      <div className="scan-hero">
        <button className="scan-hero-grande" onClick={scanner}>
          <strong>Scanner</strong><span>Fogli, ricevute, referti → PDF</span>
          <span className="scan-hero-icona" aria-hidden="true"><IconaScansiona size={46} /></span>
        </button>
        <button className="scan-hero-piccolo scan-hero-pdf" onClick={() => onStrumento('pdf')}>
          <strong>Gestore PDF</strong><span>apri, firma, pagine</span>
        </button>
        <button className="scan-hero-piccolo scan-hero-tessera" onClick={() => onStrumento('tessera')}>
          <strong>Carta d'identità</strong><span>fronte e retro su A4</span>
        </button>
      </div>

      <div className="scan-griglia scan-griglia-3" role="group" aria-label="Strumenti">
        {STRUMENTI_SCAN.map(([id, nome, Icona]) => (
          <button key={id} className={`scan-strumento scan-strumento-${id}`} onClick={() => onStrumento(id)}>
            <span className="scan-strumento-icona"><Icona size={24} /></span><span>{nome}</span>
          </button>
        ))}
      </div>

      <div className="scan-sorgenti">
        <button onClick={() => album.current.click()}><IconaFoto size={20} /> Da album</button>
        <button onClick={() => daFile.current.click()}><IconaFile size={20} /> Da file</button>
        <button onClick={() => setDaPoliedron(true)}><IconaDocumenti size={20} /> Poliedron</button>
      </div>

      <RecentiFile ctx={ctx} versione={versioneRecenti} />

      {daPoliedron && <ScegliPoliedron onChiudi={() => setDaPoliedron(false)} onScegli={(files) => { setDaPoliedron(false); onFiles(files); }} />}
      {!coperta && <button className="scan-fab" aria-label="Scatta e scansiona" onClick={scanner}><IconaFotocamera size={28} /></button>}
    </div>
  );
}
