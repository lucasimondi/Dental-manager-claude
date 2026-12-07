// PDF-APP (PO 2026-12-07): il gestore PDF separato da Scan come app «Poliedron PDF»; Scan e PDF si aprono a vicenda dentro l'app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ePdfApp, indirizzoPdf, strumentoPdfDaIndirizzo, identitaPdf, apriStrumentoPdf } from '../personal/src/lib/appPdf.js';
import { ambitoPersonal } from '../personal/src/pdf/ingresso.js';
import { eScan } from '../personal/src/lib/scan.js';
import { appDellaPagina, voceAttiva, AGGIUNTE } from '../personal/src/lib/barra.js';

test('PDF: indirizzi dell\'app, distinti da Scan e da Personal', () => {
  for (const p of ['/poliedron/pdf', '/poliedron/pdf/', '/pdf/', '/pdf']) { assert.equal(ePdfApp(p), true, p); assert.equal(eScan(p), false, p); }
  for (const p of ['/poliedron/personal/', '/personal/', '/pdfx', '/poliedron/scan/', '/']) assert.equal(ePdfApp(p), false, p);
  assert.equal(indirizzoPdf({ hostname: 'personal.poliedrasoft.it' }), '/pdf/');
  assert.equal(indirizzoPdf({ hostname: 'example.vercel.app' }), '/poliedron/pdf/');
  assert.equal(ambitoPersonal('/poliedron/pdf/'), '/poliedron/pdf/');
  assert.equal(ambitoPersonal('/pdf/'), '/pdf/');
});

test('PDF: scorciatoia ?strumento= letta una volta, valori sconosciuti ignorati', () => {
  const win = (u) => { const w = { location: { href: u }, history: { replaceState: (_, __, x) => { w.location.href = String(x); } } }; return w; };
  const a = win('https://x.test/pdf/?strumento=firma');
  assert.equal(strumentoPdfDaIndirizzo(a), 'firma'); assert.equal(a.location.href, 'https://x.test/pdf/');
  assert.equal(strumentoPdfDaIndirizzo(a), null);
  assert.equal(strumentoPdfDaIndirizzo(win('https://x.test/pdf/?strumento=<script>')), null);
});

test('PDF: identità propria (manifest, icona, titolo)', () => {
  const el = {}; const doc = { title: '', querySelector: (s) => (el[s] = el[s] || { setAttribute(k, v) { this[k] = v; } }) };
  identitaPdf(doc, { hostname: 'example.vercel.app' });
  assert.equal(el['link[rel="manifest"]'].href, '/pdf.webmanifest');
  assert.equal(el['link[rel="icon"]'].href, '/pdf-192.png');
  assert.equal(doc.title, 'Poliedron PDF');
  identitaPdf(doc, { hostname: 'personal.poliedrasoft.it' });
  assert.equal(el['link[rel="manifest"]'].href, '/pdf-dominio.webmanifest');
});

test('PDF: manifest con Condividi e Apri con per i PDF, icone presenti, rotte prima di quella dello Studio', () => {
  for (const [file, base] of [['public/pdf.webmanifest', '/poliedron/pdf/'], ['public/pdf-dominio.webmanifest', '/pdf/']]) {
    const m = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(m.short_name, 'PDF'); assert.equal(m.id, base); assert.equal(m.start_url, base); assert.equal(m.scope, base);
    for (const i of m.icons) assert.ok(existsSync(`public${i.src}`), i.src);
    assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
    assert.equal(m.share_target.action, `${base}?receive-pdf=1`);
    assert.equal(m.share_target.method, 'POST');
    assert.ok(m.share_target.params.files[0].accept.includes('application/pdf'));
    assert.deepEqual(m.file_handlers[0].accept, { 'application/pdf': ['.pdf'] });
    assert.ok(m.file_handlers[0].action.startsWith(m.scope));
    for (const s of m.shortcuts) assert.ok(s.url.startsWith(base), s.url);
    assert.match(readFileSync(`public${base}sw-notifiche.js`, 'utf8'), /importScripts\('\/personal\/sw-notifiche\.js'\)/);
  }
  const rewrites = JSON.parse(readFileSync('vercel.json', 'utf8')).rewrites;
  for (const s of ['/poliedron/pdf', '/poliedron/pdf/', '/pdf', '/pdf/']) assert.equal(rewrites.find((r) => r.source === s)?.destination, '/personal/index.html', s);
  assert.ok(rewrites.findIndex((r) => r.source === '/pdf/') < rewrites.findIndex((r) => r.source === '/(.*)'));
  const cfg = readFileSync('vite.config.js', 'utf8');
  assert.match(cfg.match(/navigateFallbackDenylist: \[(.*)\]/)[1], /\\\/pdf\(/);
});

test('PDF e Scan si aprono a vicenda dentro l\'app', () => {
  const aperte = []; const viste = [];
  const ctx = { apri: (p) => aperte.push(p), vai: (v) => viste.push(v) };
  for (const id of ['apri', 'firma', 'compila', 'modifica', 'pagine', 'comprimi', 'unisci', 'scanner', 'testo', 'archivio', 'personali']) apriStrumentoPdf(id, ctx);
  assert.deepEqual(aperte, [
    { tipo: 'pdf' }, { tipo: 'pdfStrumento', strumento: 'firma' }, { tipo: 'pdfStrumento', strumento: 'compila' },
    { tipo: 'pdfStrumento', strumento: 'modifica' }, { tipo: 'pdfStrumento', strumento: 'pagine' }, { tipo: 'pdfStrumento', strumento: 'comprimi' },
    { tipo: 'scanner' }, { tipo: 'scanner', fotocamera: true }, { tipo: 'testo' },
  ]);
  assert.deepEqual(viste, ['documenti', 'personali']);
  // Scan: niente più strumenti PDF propri, il riquadro «Gestore PDF» apre il gestore dentro Scan.
  const home = readFileSync('personal/src/scan/ScanHome.jsx', 'utf8');
  assert.match(home, /\['pdf', 'Gestore PDF'/); assert.doesNotMatch(home, /'Firma PDF'|'Comprimi PDF'|'Pagine PDF'/);
  assert.match(readFileSync('personal/src/scan/strumenti.js', 'utf8'), /id === 'pdf'\) apri\(\{ tipo: 'pdf' \}\)/);
  // App PDF: lo scanner è la pagina di Scan, aperta qui dentro.
  const app = readFileSync('personal/src/pdf/AppPdf.jsx', 'utf8');
  assert.match(app, /PAGINE_SCAN\[tipo\] \|\| pagina\(tipo\)/); assert.match(app, /useIngressoPdf\(ricevi, setErrore\)/); assert.match(app, /launchQueue/);
  assert.match(readFileSync('personal/src/App.jsx', 'utf8'), /if \(ePdfApp\(\)\) return <AppPdf/);
});

test('PDF in Personal: app in Start con la sua icona, pagine del gestore accendono «PDF»', () => {
  assert.ok(AGGIUNTE.some((a) => a.id === 'pdf' && a.azione.apri.tipo === 'pdfApp'));
  for (const t of ['pdfApp', 'pdf', 'pdfStrumento']) assert.equal(appDellaPagina({ tipo: t }), 'pdf', t);
  assert.equal(voceAttiva({ vista: 'agenda', pagine: [{ tipo: 'pdfApp' }], dock: ['agenda', 'pdf'] }), 'pdf');
  assert.equal(voceAttiva({ vista: 'agenda', pagine: [{ tipo: 'pdfApp' }], dock: ['agenda'] }), 'agenda');
  assert.match(readFileSync('personal/src/sezioni/scan/index.jsx', 'utf8'), /pdfApp: \{/);
});

test('PDF: i Recenti dell\'app mostrano solo PDF e restano sul telefono', () => {
  const r = readFileSync('personal/src/scan/RecentiFile.jsx', 'utf8');
  assert.match(r, /soloPdf \? tutti\.filter\(ePdf\)/);
  assert.match(readFileSync('personal/src/pdf/PdfHome.jsx', 'utf8'), /<RecentiFile [^>]*soloPdf/);
  assert.doesNotMatch(r, /fetch\(|archivioDb|supabase/);
});
