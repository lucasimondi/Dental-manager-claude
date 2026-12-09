// RADIOGRAFIE: misure, sagome, percorsi d'archivio e lettura DICOM (dati sintetici).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  angoloGradi, calibra, conLunghezza, descrivi, dist, etichettaLunghezza, figuraSotto, larghezzaPx, lunghezzaFiguraMm,
  normalizzaAnnotazioni, sagomaImpianto, sagomaPerno, sagomaCorona, trasla,
} from '../src/lib/radiografie/geometria.js';
import { datiDaNome, nomeArchivio, percorsoAnteprima, percorsoDisegni, percorsoRx } from '../src/lib/radiografie/archivio.js';
import { applicaFinestra, leggiDicom, sembraDicom, DicomNonSupportato } from '../src/lib/radiografie/dicom.js';
import { applicaContrastoLocale, applicaFiltri, applicaNitidezza, raggioNitidezza, scaleNitidezza, FILTRI_PREDEFINITI } from '../src/lib/radiografie/filtri.js';

test('calibrazione e misura in millimetri', () => {
  const mmPerPx = calibra(200, '10');
  assert.equal(mmPerPx, 0.05);
  assert.equal(calibra(200, '10,5'), 10.5 / 200);
  assert.equal(calibra(0, '10'), null);
  assert.equal(calibra(100, 'abc'), null);
  assert.equal(etichettaLunghezza(300, mmPerPx), '15,0 mm');
  assert.equal(etichettaLunghezza(300, null), '300 px');
});

test('angolo tra due bracci', () => {
  assert.equal(Math.round(angoloGradi({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 10 })), 90);
  assert.equal(Math.round(angoloGradi({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: -10, y: 0 })), 180);
  assert.equal(Math.round(angoloGradi({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 10 })), 45);
});

test('impianto in scala: lunghezza scelta e diametro dal calibro', () => {
  const mmPerPx = 0.1; // 10 px = 1 mm
  const a = { x: 100, y: 100 };
  const b = conLunghezza(a, { x: 100, y: 130 }, 10, mmPerPx);
  assert.deepEqual(b, { x: 100, y: 200 });
  const f = { tipo: 'impianto', a, b, larghezzaMm: 4.1, lunghezzaNominaleMm: 10 };
  assert.ok(Math.abs(larghezzaPx(f, mmPerPx) - 41) < 1e-9);
  assert.ok(Math.abs(lunghezzaFiguraMm(f, mmPerPx) - 10) < 1e-9);
  assert.equal(descrivi({ ...f, dente: '36' }, mmPerPx), 'Impianto Ø 4,1 × 10 mm · dente 36');
  // senza calibrazione la larghezza segue la proporzione diametro/lunghezza
  assert.ok(Math.abs(larghezzaPx(f, null) - 41) < 1e-9);
  const s = sagomaImpianto(a, b, 41, 8);
  assert.ok(s.contorno.length > 10 && s.spire.length > 10);
  for (const p of s.contorno) { assert.ok(p.y >= 100 - 1e-6 && p.y <= 200 + 1e-6, 'contorno dentro la lunghezza'); assert.ok(Math.abs(p.x - 100) <= 20.5 + 1e-6, 'contorno dentro il diametro'); }
  assert.ok(sagomaPerno(a, b, 14).contorno.length > 5);
  assert.ok(sagomaCorona(a, b, 90).contorno.length > 10);
});

test('selezione e spostamento di una figura', () => {
  const figure = [
    { id: 'r', tipo: 'righello', a: { x: 0, y: 0 }, b: { x: 100, y: 0 } },
    { id: 'i', tipo: 'impianto', a: { x: 200, y: 0 }, b: { x: 200, y: 100 }, larghezzaMm: 4, lunghezzaNominaleMm: 10 },
  ];
  assert.equal(figuraSotto(figure, { x: 50, y: 4 }, 5, 0.1)?.id, 'r');
  assert.equal(figuraSotto(figure, { x: 215, y: 50 }, 5, 0.1)?.id, 'i'); // dentro il diametro (20 px di raggio)
  assert.equal(figuraSotto(figure, { x: 150, y: 50 }, 5, 0.1), null);
  const m = trasla(figure[0], 10, 5);
  assert.deepEqual([m.a, m.b], [{ x: 10, y: 5 }, { x: 110, y: 5 }]);
  assert.equal(dist(m.a, m.b), 100);
});

test('disegni salvati: pulizia del JSON', () => {
  const d = normalizzaAnnotazioni({ mmPerPx: 0.1, figure: [
    { id: 1, tipo: 'righello', a: { x: 1, y: 2 }, b: { x: 3, y: 4 } },
    { tipo: 'impianto', a: { x: 1, y: 2 }, b: { x: 3, y: 4 }, larghezzaMm: 'x' },
    { tipo: 'script', a: { x: 1, y: 2 } },
    { tipo: 'matita', punti: [{ x: 1, y: 1 }] },
    { tipo: 'testo', a: { x: 1, y: 1 }, testo: 'nota' },
    { tipo: 'angolo', a: { x: 1, y: 1 }, b: { x: 2, y: 2 } },
  ] });
  assert.equal(d.mmPerPx, 0.1);
  assert.deepEqual(d.figure.map((f) => f.tipo), ['righello', 'impianto', 'testo']);
  assert.equal(d.figure[1].larghezzaMm, 4.1);
  assert.deepEqual(normalizzaAnnotazioni('x').figure, []);
});

test('percorsi nell\'archivio protetto: prima cartella = paziente', () => {
  const nome = nomeArchivio('OPT 2026 (1)', { dicom: true, adesso: 1765000000000 });
  assert.equal(nome, '1765000000000_LABEL_OPT_2026__1_.dcm');
  assert.equal(percorsoRx('p1', nome), `p1/rx/${nome}`);
  assert.equal(percorsoDisegni('p1', nome), `p1/rx/meta/${nome}.json`);
  assert.equal(percorsoAnteprima('p1', nome), `p1/rx/meta/${nome}.jpg`);
  const dati = datiDaNome(nome);
  assert.equal(dati.etichetta, 'OPT_2026__1_');
  assert.equal(dati.dicom, true);
  assert.equal(dati.data.getTime(), 1765000000000);
  assert.equal(nomeArchivio('pano.jpg', { adesso: 1 }), '1_LABEL_pano.jpg');
});

test('finestra DICOM: grigi, inversione e MONOCHROME1', () => {
  const v = new Float32Array([0, 50, 100]);
  const out = applicaFinestra(v, { centro: 50, ampiezza: 100 });
  assert.equal(out[0], 0); assert.ok(Math.abs(out[4] - 128) <= 1); assert.equal(out[8], 255);
  const inv = applicaFinestra(v, { centro: 50, ampiezza: 100 }, { inverti: true });
  assert.deepEqual([inv[0], inv[8]], [255, 0]);
  const m1 = applicaFinestra(v, { centro: 50, ampiezza: 100 }, { monochrome1: true });
  assert.deepEqual([m1[0], m1[8]], [255, 0]);
});

// Costruisce un DICOM Part 10 sintetico (Explicit VR Little Endian, 16 bit).
function dicomSintetico({ righe = 2, colonne = 3, pixel = [0, 100, 200, 300, 400, 500], spacing = '0.1\\0.1', imager = null, mag = null } = {}) {
  const parti = [];
  const el = (g, e, vr, val) => {
    const lungo = ['OB', 'OW', 'SQ', 'UN', 'UT'].includes(vr);
    let dati = typeof val === 'string' ? Buffer.from(val.length % 2 ? `${val} ` : val, 'latin1') : val;
    if (vr === 'UI' && typeof val === 'string' && val.length % 2) dati = Buffer.concat([Buffer.from(val, 'latin1'), Buffer.from([0])]);
    const h = Buffer.alloc(lungo ? 12 : 8);
    h.writeUInt16LE(g, 0); h.writeUInt16LE(e, 2); h.write(vr, 4, 'latin1');
    if (lungo) h.writeUInt32LE(dati.length, 8); else h.writeUInt16LE(dati.length, 6);
    parti.push(h, dati);
  };
  const us = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
  const meta = [];
  const push = parti;
  el(0x0002, 0x0010, 'UI', '1.2.840.10008.1.2.1');
  const metaBuf = Buffer.concat(push.splice(0));
  const lenGroup = Buffer.alloc(12); lenGroup.writeUInt16LE(2, 0); lenGroup.writeUInt16LE(0, 2); lenGroup.write('UL', 4, 'latin1'); lenGroup.writeUInt16LE(4, 6); lenGroup.writeUInt32LE(metaBuf.length, 8);
  meta.push(lenGroup, metaBuf);
  el(0x0008, 0x0060, 'CS', 'PX');
  if (mag) el(0x0018, 0x1114, 'DS', mag);
  if (imager) el(0x0018, 0x1164, 'DS', imager);
  el(0x0028, 0x0002, 'US', us(1));
  el(0x0028, 0x0004, 'CS', 'MONOCHROME2');
  el(0x0028, 0x0010, 'US', us(righe));
  el(0x0028, 0x0011, 'US', us(colonne));
  if (spacing) el(0x0028, 0x0030, 'DS', spacing);
  el(0x0028, 0x0100, 'US', us(16));
  el(0x0028, 0x0101, 'US', us(12));
  el(0x0028, 0x0103, 'US', us(0));
  const px = Buffer.alloc(pixel.length * 2); pixel.forEach((v, i) => px.writeUInt16LE(v, i * 2));
  el(0x7fe0, 0x0010, 'OW', px);
  const corpo = Buffer.concat(parti);
  const buf = Buffer.concat([Buffer.alloc(128), Buffer.from('DICM'), ...meta, corpo]);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
}

test('lettura DICOM non compresso: dimensioni, valori e millimetri per pixel', async () => {
  const ab = dicomSintetico();
  assert.equal(sembraDicom('senza-estensione', new Uint8Array(ab)), true);
  assert.equal(sembraDicom('foto.jpg', new Uint8Array(200)), false);
  const d = await leggiDicom(ab);
  assert.equal(d.larghezza, 3); assert.equal(d.altezza, 2);
  assert.deepEqual(Array.from(d.valori), [0, 100, 200, 300, 400, 500]);
  assert.equal(d.min, 0); assert.equal(d.max, 500);
  assert.equal(d.mmPerPx, 0.1);
  assert.equal(d.info.modalita, 'PX');
});

test('DICOM con Imager Pixel Spacing e ingrandimento', async () => {
  const d = await leggiDicom(dicomSintetico({ spacing: null, imager: '0.13\\0.13', mag: '1.3' }));
  assert.ok(Math.abs(d.mmPerPx - 0.1) < 1e-9);
});

test('file non DICOM: errore leggibile', async () => {
  await assert.rejects(() => leggiDicom(new ArrayBuffer(50)), DicomNonSupportato);
});

test('scheda paziente: sezione Panoramiche solo per lo studio dentistico, nell\'archivio protetto', () => {
  const scheda = readFileSync(new URL('../src/components/SchedaPaz.jsx', import.meta.url), 'utf8');
  assert.match(scheda, /isDentistico \? \[\{ id: 'impl'[^\]]*\{ id: 'rx', icon: 'eye', label: 'Panoramiche' \}\]/);
  assert.match(scheda, /tab === 'rx' && isDentistico && .*<PatientRadiographs patientId=\{paz\.id\} client=\{documentClient\} \/>/);
  const foto = readFileSync(new URL('../src/components/PatientPhotos.jsx', import.meta.url), 'utf8');
  assert.match(foto, /entry\.name !== 'rx'/);
});

// RADIOGRAFIE-IMPORTA: abbinamento file → paziente (dati sintetici).
import { abbina, daIgnorare, dataDicom, normalizza } from '../src/lib/radiografie/abbinamento.js';
const PAZ = [
  { id: 1, nome: 'Mario', cognome: 'Rossi', dataNascita: '1970-05-01', cf: 'RSSMRA70E01H501X' },
  { id: 2, nome: 'Mario', cognome: 'Rossi', dataNascita: '1985-02-02' },
  { id: 3, nome: 'Beppe', cognome: 'Dottore', dataNascita: '1960-01-10' },
  { id: 4, nome: 'Anna Maria', cognome: 'De Luca' },
  { id: 5, nome: 'Anna', cognome: 'De Luca' },
  { id: 6, nome: 'Niccolò', cognome: "D'Amico" },
];

test('abbinamento: codice fiscale nel DICOM', () => {
  const r = abbina({ nomeFile: 'x.dcm', dicom: { nome: 'QUALSIASI', id: 'rssmra70e01h501x' } }, PAZ);
  assert.deepEqual([r.pazienteId, r.certezza], [1, 'sicuro']);
});

test('abbinamento: nome DICOM e data di nascita', () => {
  assert.deepEqual(Object.values(abbina({ dicom: { nome: 'ROSSI^MARIO', nascita: '19850202' } }, PAZ)).slice(0, 2), [2, 'sicuro']);
  const omonimi = abbina({ dicom: { nome: 'ROSSI^MARIO' } }, PAZ);
  assert.equal(omonimi.pazienteId, null); assert.deepEqual(omonimi.candidati, [1, 2]);
  assert.deepEqual(Object.values(abbina({ dicom: { nome: 'DOTTORE^BEPPE' } }, PAZ)).slice(0, 2), [3, 'probabile']);
  assert.deepEqual(Object.values(abbina({ dicom: { nome: 'DOTTORE^BEPPE', nascita: '19600110' } }, PAZ)).slice(0, 2), [3, 'sicuro']);
  const dataDiversa = abbina({ dicom: { nome: 'DOTTORE^BEPPE', nascita: '19990101' } }, PAZ);
  assert.equal(dataDiversa.pazienteId, null); assert.deepEqual(dataDiversa.candidati, [3]);
  assert.equal(abbina({ dicom: { nome: 'DAMICO^NICCOLO' } }, PAZ).pazienteId, null); // apostrofo: «d amico» ≠ «damico»
  assert.equal(abbina({ dicom: { nome: "D'AMICO^NICCOLO" } }, PAZ).pazienteId, 6);
});

test('abbinamento: nome del file o della cartella', () => {
  assert.equal(abbina({ nomeFile: 'Panoramiche/Beppe Dottore/OPT 2025.jpg' }, PAZ).pazienteId, 3);
  assert.equal(abbina({ nomeFile: 'dottore_beppe_opt.png' }, PAZ).certezza, 'probabile');
  assert.equal(abbina({ nomeFile: 'De Luca Anna Maria.jpg' }, PAZ).pazienteId, 4); // più parole in comune vince
  assert.equal(abbina({ nomeFile: 'IMG0001.dcm', dicom: {} }, PAZ).pazienteId, null);
  assert.equal(abbina({ nomeFile: 'Bianchi Luigi.jpg' }, PAZ).motivo, 'paziente non trovato');
});

test('abbinamento: utilità', () => {
  assert.equal(normalizza('Niccolò  Dell\'Orto'), 'niccolo dell orto');
  assert.equal(dataDicom('20251231'), '2025-12-31'); assert.equal(dataDicom(''), null);
  assert.ok(daIgnorare('Panoramiche/DICOMDIR')); assert.ok(daIgnorare('a/.DS_Store')); assert.ok(daIgnorare('referto.pdf'));
  assert.ok(!daIgnorare('Panoramiche/Rossi/IMG0001')); assert.ok(!daIgnorare('opt.jpg'));
});

test('abbinamento: data segnaposto 19000101 ignorata, soprannomi solo «da controllare»', () => {
  const r = abbina({ dicom: { nome: 'DOTTORE^BEPPE', nascita: '19000101' } }, PAZ);
  assert.deepEqual([r.pazienteId, r.certezza], [3, 'probabile']);
  const s = abbina({ dicom: { nome: 'DOTTORE^GIUSEPPE', nascita: '19600110' } }, PAZ);
  assert.deepEqual([s.pazienteId, s.certezza, s.motivo], [3, 'probabile', 'nome simile (soprannome)']);
  assert.equal(abbina({ dicom: { nome: 'DOTTORE^GIUSEPPE', nascita: '19990101' } }, PAZ).pazienteId, null);
});

test('DICOM Carestream: frammenti senza tabella degli offset e finestra automatica', async () => {
  const { finestraAutomatica } = await import('../src/lib/radiografie/dicom.js');
  const v = new Float32Array(1000); for (let i = 0; i < 1000; i++) v[i] = i < 300 ? 100 : 2000 + i;
  const f = finestraAutomatica(v, 100, 2999);
  assert.ok(f.centro - f.ampiezza / 2 >= 100 && f.centro + f.ampiezza / 2 <= 3000 && f.ampiezza > 500, JSON.stringify(f));
  const src = readFileSync(new URL('../src/lib/radiografie/dicom.js', import.meta.url), 'utf8');
  assert.match(src, /readEncapsulatedPixelDataFromFragments\(ds, el, 0, n\)/);
});

test('Scheda Paziente 2.0: sezione Panoramiche per gli studi dentistici', () => {
  const v2 = readFileSync(new URL('../src/components/PatientWorkspaceV2.jsx', import.meta.url), 'utf8');
  assert.match(v2, /conPanoramiche \? \[\['rx', 'Panoramiche'\]\]/);
  assert.match(v2, /tab === 'rx' && conPanoramiche \? .*<PatientRadiographs patientId=\{patient\?\.id\} client=\{documentClient\} \/>/);
});

test('Nitidezza: un bordo diventa più netto, le zone uniformi non cambiano, forza 0 non tocca nulla', () => {
  const w = 60; const h = 6; const crea = () => { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = (y * w + x) * 4; const g = x < 30 ? 80 : 160; a[j] = g; a[j + 1] = g; a[j + 2] = g; a[j + 3] = 255; } return a; };
  const a = crea(); applicaNitidezza(a, w, h, 60, 1);
  const px = (x) => a[(2 * w + x) * 4];
  assert.equal(px(2), 80); assert.equal(px(57), 160);
  assert.ok(px(29) < 60 && px(30) > 180, `bordo accentuato: ${px(29)} / ${px(30)}`);
  assert.equal(a[(2 * w + 29) * 4], a[(2 * w + 29) * 4 + 1], 'resta grigio');
  const b = crea(); applicaNitidezza(b, w, h, 0); assert.deepEqual(b, crea());
  assert.equal(raggioNitidezza(2900, 1400), 3); assert.equal(raggioNitidezza(300, 200), 1);
  assert.deepEqual(scaleNitidezza(2900, 1400), [3, 6, 21]);
});

test('Nitidezza: la grana fine (pochi livelli) non viene amplificata come un bordo vero', () => {
  const w = 80; const h = 40; const rumore = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const g = 100 + ((i * 7919) % 5) - 2; rumore[i * 4] = g; rumore[i * 4 + 1] = g; rumore[i * 4 + 2] = g; rumore[i * 4 + 3] = 255; }
  const prima = rumore.slice(); applicaNitidezza(rumore, w, h, 100, 1);
  let max = 0; for (let i = 0; i < rumore.length; i += 4) max = Math.max(max, Math.abs(rumore[i] - prima[i]));
  assert.ok(max <= 8, `grana amplificata troppo: ${max}`);
});

test('Dettaglio (CLAHE): più contrasto dentro una zona piatta e scura, zone uniformi restano piatte, 0 non tocca nulla', () => {
  const w = 128; const h = 64; const crea = () => { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = (y * w + x) * 4; const g = 40 + ((x >> 3) % 2) * 10; a[j] = g; a[j + 1] = g; a[j + 2] = g; a[j + 3] = 255; } return a; };
  const a = crea(); applicaContrastoLocale(a, w, h, 60);
  const scarto = (arr) => { let lo = 255; let hi = 0; for (let x = 0; x < w; x++) { const v = arr[(32 * w + x) * 4]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
  assert.ok(scarto(a) >= scarto(crea()) * 1.2, `contrasto locale: ${scarto(crea())} → ${scarto(a)}`);
  const piatto = new Uint8ClampedArray(w * h * 4).fill(120); const p2 = piatto.slice(); applicaContrastoLocale(piatto, w, h, 60);
  let maxd = 0; for (let i = 0; i < piatto.length; i += 4) maxd = Math.max(maxd, Math.abs(piatto[i] - p2[i])); 
  const uniforme = new Set(); for (let i = 0; i < piatto.length; i += 4) uniforme.add(piatto[i]); assert.equal(uniforme.size, 1, 'zona uniforme resta uniforme');
  const b = crea(); applicaFiltri(b, w, h, { nitidezza: 0, dettaglio: 0 }); assert.deepEqual(b, crea());
  assert.deepEqual(FILTRI_PREDEFINITI, { nitidezza: 50, dettaglio: 35 });
});

test('Visore: regolazione Nitidezza attiva di base e anteprime DICOM più grandi', () => {
  const v = readFileSync(new URL('../src/components/RadiografiaViewer.jsx', import.meta.url), 'utf8');
  assert.match(v, /nitidezza: FILTRI_PREDEFINITI\.nitidezza, dettaglio: FILTRI_PREDEFINITI\.dettaglio/); assert.match(v, /imageSmoothingQuality = 'high'/);
  assert.match(v, /Dettaglio \(contrasto locale\)/); assert.match(v, /filtraPixel\(/);
  const c = readFileSync(new URL('../src/lib/radiografie/carica.js', import.meta.url), 'utf8');
  assert.match(c, /1280 \/ Math\.max/);
});

test('Visore panoramiche sopra a tutto: portale sul body e niente dock flottanti', () => {
  const v = readFileSync(new URL('../src/components/RadiografiaViewer.jsx', import.meta.url), 'utf8');
  assert.match(v, /createPortal\(<div className=\{`rxv rxv--\$\{layout\}`\}/); assert.match(v, /classList\.add\('pol-rx-aperto'\)/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /body\.pol-rx-aperto \.poliedron-orb/);
});

test('Visore sul telefono: verticale a gruppi, girato a tutto schermo, computer invariato', async () => {
  const v = readFileSync(new URL('../src/components/RadiografiaViewer.jsx', import.meta.url), 'utf8');
  // tre layout scelti dalla forma dello schermo
  assert.match(v, /MQ_VERTICALE = '\(max-width: 719px\) and \(orientation: portrait\)'/);
  assert.match(v, /MQ_ORIZZONTALE = '\(orientation: landscape\) and \(max-height: 500px\)'/);
  // gruppi della barra in basso: tutti e 9 gli strumenti restano raggiungibili
  for (const g of ["id: 'misura', label: 'Misura', strumenti: \\['righello', 'angolo', 'calibra'\\]", "id: 'protesi', label: 'Protesi', strumenti: \\['impianto', 'corona', 'perno'\\]", "id: 'segna', label: 'Segna', strumenti: \\['matita', 'testo'\\]"]) assert.match(v, new RegExp(g));
  assert.match(v, /requestFullscreen/); assert.match(v, /screen\.orientation\.lock\('landscape'\)/);
  assert.match(v, /esciSchermoIntero\(\);\n    onClose\(\);/, 'chiudendo si esce dal tutto schermo');
  // il computer conserva la fila di strumenti e i pannelli laterali
  assert.match(v, /<nav className="rxv-strumenti" aria-label="Strumenti">/); assert.match(v, /layout === 'desktop' && pannello === 'immagine' && <aside className="rxv-lato"/);
  const css = readFileSync(new URL('../src/components/TelefonoPastello.css', import.meta.url), 'utf8');
  assert.match(css, /pol-rx-orizzontale \.poliedron-orb/, 'gemma Poliedron sempre presente anche girato');
});

