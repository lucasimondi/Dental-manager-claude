// Synthetic-only fixture (RADIOGRAFIE): «Panoramiche» with an in-memory storage client
// holding a drawn panoramic (PNG) and a synthetic DICOM. No network.
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/designTokens.css';
import PatientRadiographs from '../../src/components/PatientRadiographs.jsx';
import ImportaPanoramiche from '../../src/components/ImportaPanoramiche.jsx';

const archivio = new Map();
window.rxTest = { archivio, scritture: [] };

function panoramica(w = 1200, h = 600) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w / 1.6); g.addColorStop(0, '#666'); g.addColorStop(1, '#111');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = '#ddd';
  for (let i = 0; i < 14; i++) { const cx = 180 + i * 64; x.fillRect(cx, 170, 44, 110); x.fillRect(cx + 6, 320, 40, 120); }
  x.fillStyle = '#999'; x.fillRect(560, 330, 30, 100); // «impianto» esistente
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

function dicom(w = 400, h = 200, paziente = null) {
  const parti = []; const enc = new TextEncoder();
  const el = (g, e, vr, dati) => {
    const lungo = ['OB', 'OW'].includes(vr);
    const hdr = new DataView(new ArrayBuffer(lungo ? 12 : 8));
    hdr.setUint16(0, g, true); hdr.setUint16(2, e, true); hdr.setUint8(4, vr.charCodeAt(0)); hdr.setUint8(5, vr.charCodeAt(1));
    if (lungo) hdr.setUint32(8, dati.byteLength, true); else hdr.setUint16(6, dati.byteLength, true);
    parti.push(new Uint8Array(hdr.buffer), dati);
  };
  const s = (t) => enc.encode(t.length % 2 ? `${t} ` : t);
  const us = (n) => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, n, true); return b; };
  const ts = enc.encode('1.2.840.10008.1.2.1\0');
  el(0x0002, 0x0010, 'UI', ts);
  const metaLen = parti.reduce((n, p) => n + p.byteLength, 0);
  const gl = new DataView(new ArrayBuffer(12)); gl.setUint16(0, 2, true); gl.setUint16(2, 0, true); gl.setUint8(4, 85); gl.setUint8(5, 76); gl.setUint16(6, 4, true); gl.setUint32(8, metaLen, true);
  parti.unshift(new Uint8Array(gl.buffer));
  el(0x0008, 0x0020, 'DA', s('20251103'));
  el(0x0008, 0x0060, 'CS', s('PX'));
  if (paziente) { el(0x0010, 0x0010, 'PN', s(paziente.nome)); el(0x0010, 0x0020, 'LO', s(paziente.id || '')); el(0x0010, 0x0030, 'DA', s(paziente.nascita || '')); }
  el(0x0028, 0x0002, 'US', us(1)); el(0x0028, 0x0004, 'CS', s('MONOCHROME2'));
  el(0x0028, 0x0010, 'US', us(h)); el(0x0028, 0x0011, 'US', us(w));
  el(0x0028, 0x0030, 'DS', s('0.1\\0.1'));
  el(0x0028, 0x0100, 'US', us(16)); el(0x0028, 0x0101, 'US', us(12)); el(0x0028, 0x0103, 'US', us(0));
  const px = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = 600 + Math.round(400 * Math.sin(x / 30) * Math.cos(y / 40)) + ((x % 50) < 25 && y > 60 && y < 150 ? 2500 : 0);
  el(0x7fe0, 0x0010, 'OW', new Uint8Array(px.buffer));
  const tutti = [new Uint8Array(128), enc.encode('DICM'), ...parti];
  return new Blob(tutti, { type: 'application/dicom' });
}

const pid = 'paziente-test';
const lista = (prefisso) => [...archivio.keys()].filter((k) => k.startsWith(prefisso) && !k.slice(prefisso.length).includes('/')).map((k) => ({ name: k.slice(prefisso.length), id: k }));
const client = { storage: { from: () => ({
  list: async (cart) => {
    const items = lista(cart);
    if (cart === `${pid}/rx/` && [...archivio.keys()].some((k) => k.startsWith(`${pid}/rx/meta/`))) items.push({ name: 'meta', id: null });
    return { data: items, error: null };
  },
  createSignedUrl: async (p) => (archivio.has(p) ? { data: { signedUrl: URL.createObjectURL(archivio.get(p)) }, error: null } : { data: null, error: { message: 'not found' } }),
  download: async (p) => (archivio.has(p) ? { data: archivio.get(p), error: null } : { data: null, error: { message: 'not found' } }),
  upload: async (p, blob, opt) => { if (archivio.has(p) && !opt?.upsert) return { error: { message: 'exists' } }; archivio.set(p, blob); window.rxTest.scritture.push(p); return { data: { path: p }, error: null }; },
  remove: async (ps) => { ps.forEach((p) => archivio.delete(p)); return { data: [], error: null }; },
}) } };

window.rxTest.dicom = dicom;
archivio.set(`${pid}/rx/1765000000000_LABEL_OPT_marzo.png`, await panoramica());
const patients = [{ id: 'p-beppe', nome: 'Beppe', cognome: 'Dottore', dataNascita: '1960-01-10' }, { id: 'p-r1', nome: 'Mario', cognome: 'Rossi', dataNascita: '1970-05-01' }, { id: 'p-r2', nome: 'Mario', cognome: 'Rossi', dataNascita: '1985-02-02' }, { id: 'p-anna', nome: 'Anna', cognome: 'Verdi' }];
window.rxTest.panoramica = panoramica;
if (new URLSearchParams(location.search).get('vista') === 'importa') {
  createRoot(document.getElementById('root')).render(<ImportaPanoramiche patients={patients} client={client} onClose={() => { window.rxTest.chiuso = true; }} />);
} else createRoot(document.getElementById('root')).render(<div style={{ padding: 16, maxWidth: 1100, margin: '0 auto' }}><PatientRadiographs patientId={pid} client={client} /></div>);
