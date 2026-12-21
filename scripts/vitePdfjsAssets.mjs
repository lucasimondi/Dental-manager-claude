// PDF-PRO fase 3 (PO 2026-12-21: «pdf.js 6 e pdf-lib, senza PDFium») — un solo pdf.js per
// tutta l'app. I decoder (JPEG 2000, JBIG2, profili colore), i font standard e le CMap
// vengono serviti dal nostro sito sotto /pdfjs/<versione>/ (copiati da node_modules al build,
// niente binari nel repository, niente CDN a runtime): il PDF non lascia mai il dispositivo.
// L'interprete JavaScript dei PDF (quickjs) NON viene pubblicato: gli script dei PDF restano spenti.
import { createReadStream, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const radice = dirname(require.resolve('pdfjs-dist/package.json'));
export const VERSIONE_PDFJS = JSON.parse(readFileSync(join(radice, 'package.json'), 'utf8')).version;
export const BASE_PDFJS = `/pdfjs/${VERSIONE_PDFJS}/`;

const CARTELLE = {
  wasm: n => !/quickjs/i.test(n),
  standard_fonts: () => true,
  cmaps: () => true,
};

export function filePdfjs() {
  const file = {};
  for (const [cartella, tieni] of Object.entries(CARTELLE)) {
    for (const nome of readdirSync(join(radice, cartella))) if (tieni(nome)) file[`${BASE_PDFJS.slice(1)}${cartella}/${nome}`] = join(radice, cartella, nome);
  }
  file[`${BASE_PDFJS.slice(1)}LICENSE`] = join(radice, 'LICENSE');
  return file;
}

const TIPI = { '.wasm': 'application/wasm', '.js': 'text/javascript', '.ttf': 'font/ttf', '.pfb': 'application/octet-stream', '.bcmap': 'application/octet-stream' };

export function pdfjsAssets() {
  const file = filePdfjs();
  return {
    name: 'poliedra-pdfjs-assets',
    config: () => ({ define: { __BASE_PDFJS__: JSON.stringify(BASE_PDFJS) } }),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const percorso = file[decodeURIComponent((req.url || '').split('?')[0]).replace(/^\//, '')];
        if (!percorso) return next();
        res.setHeader('Content-Type', TIPI[percorso.slice(percorso.lastIndexOf('.'))] || 'application/octet-stream');
        createReadStream(percorso).pipe(res);
      });
    },
    generateBundle() {
      for (const [fileName, percorso] of Object.entries(file)) this.emitFile({ type: 'asset', fileName, source: readFileSync(percorso) });
    },
  };
}
