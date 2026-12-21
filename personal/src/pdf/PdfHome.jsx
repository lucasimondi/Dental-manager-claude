// PDF-APP (PO 2026-12-07) — la Home di «Poliedron PDF»: aprire un PDF in evidenza, firma e moduli subito
// sotto, gli strumenti a griglia, da dove prendere il file (telefono, Poliedron, Scan) e i PDF recenti di
// questo telefono. Ogni strumento apre la sua pagina sopra la Home; chiudendola si torna qui.
// Lo scanner è quello di Scan, aperto dentro l'app PDF (e da Scan si apre questo gestore).
import { useRef, useState } from 'react';
import { RecentiFile } from '../scan/RecentiFile.jsx';
import { ScegliPoliedron } from '../scan/ScegliPoliedron.jsx';
import { scansionaConGoogle } from './nativo.js';
import './app-pdf.css';
import { IconaScansiona, IconaTesto, IconaDocumenti, IconaGraffetta, IconaPortafoglio } from '../Icone.jsx';

const Tratto = ({ size = 24, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const IconaFirma = (p) => <Tratto {...p}><path d="M3 17c2.5-3 4-7 5.5-7S8 17 10 17s3-4 4.5-4 1 3 2.5 3 2-1.5 3-1.5" /><path d="M3 21h18" /></Tratto>;
export const IconaModulo = (p) => <Tratto {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h5" /><path d="m8 16 1.5 1.5L12 15" /></Tratto>;
export const IconaPagine = (p) => <Tratto {...p}><rect x="3" y="4" width="8" height="10" rx="1.5" /><rect x="13" y="4" width="8" height="10" rx="1.5" /><path d="M7 18v2M17 18v2M3 20h18" /></Tratto>;
export const IconaComprimi = (p) => <Tratto {...p}><path d="M12 3v6m0 0-3-3m3 3 3-3M12 21v-6m0 0-3 3m3-3 3 3" /><path d="M4 12h16" /></Tratto>;
export const IconaScrivi = (p) => <Tratto {...p}><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z" /><path d="m13.5 6.5 4 4" /></Tratto>;
export const IconaApri = (p) => <Tratto {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" /><path d="M9 15h6M12 12v6" /></Tratto>;

// [id, nome, icona]: gli strumenti che lavorano su un PDF chiedono prima il file.
export const STRUMENTI_PDF = [
  ['pagine', 'Pagine', IconaPagine],
  ['modifica', 'Testo e timbro', IconaScrivi],
  ['comprimi', 'Comprimi', IconaComprimi],
  ['unisci', 'Unisci in un PDF', IconaGraffetta],
  ['testo', 'Estrai testo', IconaTesto],
  ['scanner', 'Scansiona', IconaScansiona],
  ['archivio', 'Archivio', IconaDocumenti],
  ['personali', 'Documenti personali', IconaPortafoglio],
];
export const CHIEDONO_FILE = new Set(['firma', 'compila', 'pagine', 'modifica', 'comprimi']);

export function PdfHome({ ctx, versioneRecenti, onStrumento, onFile, coperta = false }) {
  const [daPoliedron, setDaPoliedron] = useState(false);
  const scelta = useRef(null), attesa = useRef(null);
  // Strumento che chiede il file: si sceglie il PDF e si apre già con lo strumento.
  const conFile = (id) => { attesa.current = id; scelta.current.click(); };
  // POLIEDRA-PDF-PRO fase 1: «Scansiona» nell'APK apre lo scanner di Google; senza, la fotocamera di Scan.
  const scansiona = async () => {
    if (!(await scansionaConGoogle({ onFiles: (files) => ctx.apri({ tipo: 'scanner', files }), onErrore: ctx.mostra }))) onStrumento('scanner');
  };
  const tocca = (id) => (CHIEDONO_FILE.has(id) ? conFile(id) : id === 'scanner' ? scansiona() : onStrumento(id));

  return (
    <div className="scan-home pdf-home">
      <input ref={scelta} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        const id = attesa.current; attesa.current = null;
        if (f) onFile(f, id);
      }} />

      <div className="scan-hero pdf-hero">
        <button className="scan-hero-grande pdf-hero-apri" onClick={() => conFile(null)}>
          <strong>Apri un PDF</strong><span>leggi, annota, condividi</span>
          <span className="pdf-hero-foglio" aria-hidden="true"><span className="pdf-hero-etichetta">PDF</span><i /><i /><i /><b /></span>
        </button>
        <button className="scan-hero-piccolo pdf-hero-firma" onClick={() => conFile('firma')}>
          <span className="pdf-hero-piccola-icona" aria-hidden="true"><IconaFirma size={22} /></span>
          <strong>Firma</strong><span>con il dito, a biro</span>
        </button>
        <button className="scan-hero-piccolo pdf-hero-compila" onClick={() => conFile('compila')}>
          <span className="pdf-hero-piccola-icona" aria-hidden="true"><IconaModulo size={22} /></span>
          <strong>Compila modulo</strong><span>campi riempiti da soli</span>
        </button>
      </div>

      <div className="scan-griglia" role="group" aria-label="Strumenti PDF">
        {STRUMENTI_PDF.map(([id, nome, Icona]) => (
          <button key={id} className={`scan-strumento pdf-strumento-${id}`} onClick={() => tocca(id)}>
            <span className="scan-strumento-icona"><Icona size={24} /></span><span>{nome}</span>
          </button>
        ))}
      </div>

      <div className="scan-sorgenti">
        <button onClick={() => conFile(null)}><IconaApri size={20} /> Dal telefono</button>
        <button onClick={() => setDaPoliedron(true)}><IconaDocumenti size={20} /> Poliedron</button>
        <button onClick={scansiona}><IconaScansiona size={20} /> Da Scan</button>
      </div>

      <RecentiFile ctx={ctx} versione={versioneRecenti} soloPdf vuoto={<>
        <strong>Nessun PDF recente</strong>
        <p>I PDF che apri, firmi, condividi o scarichi da qui restano in questo elenco, solo su questo telefono.</p>
      </>} />

      {daPoliedron && <ScegliPoliedron onChiudi={() => setDaPoliedron(false)} onScegli={(files) => {
        setDaPoliedron(false);
        const pdf = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
        if (pdf.length === 1 && pdf.length === files.length) onFile(pdf[0], null);
        else if (files.length) ctx.apri({ tipo: 'scanner', files }); // più file o foto: si uniscono in un PDF
      }} />}
      {!coperta && <button className="scan-fab pdf-fab" aria-label="Apri un PDF" onClick={() => conFile(null)}><IconaApri size={28} /></button>}
    </div>
  );
}
