// RADIOGRAFIE: filtri della panoramica fuori dal thread principale (l'app resta fluida mentre si
// muovono i cursori). Riceve i pixel RGBA, li restituisce filtrati (buffer trasferiti, senza copie).
import { applicaFiltri } from './filtri.js';

self.onmessage = (e) => {
  const { id, buf, w, h, opz } = e.data;
  applicaFiltri(new Uint8ClampedArray(buf), w, h, opz);
  self.postMessage({ id, buf }, [buf]);
};
