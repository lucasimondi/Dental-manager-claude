// PDF-APP (PO 2026-12-07): «Poliedron PDF» aperto come app dentro Personal (Start e barra), come Scan:
// la Home del gestore PDF; ogni strumento apre la sua pagina sopra. Stesse pagine dell'app installata (/pdf/).
import { PdfHome } from '../../pdf/PdfHome.jsx';
import { apriStrumentoPdf, indirizzoPdf } from '../../lib/appPdf.js';

export function PdfApp({ ctx, versioneRecenti = 0 }) {
  return (
    <div className="pp-scan-in-personal pdf-in-personal">
      <PdfHome ctx={ctx} versioneRecenti={versioneRecenti} coperta
        onStrumento={(id) => apriStrumentoPdf(id, ctx)}
        onFile={(file, id) => { ctx.ricorda?.([file]); ctx.apri(id ? { tipo: 'pdfStrumento', strumento: id, file } : { tipo: 'pdf', file }); }} />
      <a className="pp-testo-link pp-scan-installa" href={indirizzoPdf()} target="_blank" rel="noreferrer">Apri PDF da solo (per metterlo sulla schermata Home)</a>
    </div>
  );
}
