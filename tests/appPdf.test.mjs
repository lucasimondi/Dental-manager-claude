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

/* ---------- APK «Poliedra PDF» (android/pdf) ---------- */
import { leggiMessaggio, collegaApk, ponte, comeBase64 } from '../personal/src/pdf/nativo.js';

test('APK: il messaggio con i file diventa File, tipi e dimensioni controllati', async () => {
  const pdf = Buffer.from('%PDF-1.4 prova').toString('base64');
  const r = leggiMessaggio(JSON.stringify({ tipo: 'file', files: [{ nome: 'a/b:c.pdf', mime: 'application/pdf', dati: pdf }, { nome: 'x.exe', mime: 'application/x-msdownload', dati: pdf }] }));
  assert.equal(r.files.length, 1);
  assert.equal(r.files[0].name, 'a_b_c.pdf'); assert.equal(r.files[0].type, 'application/pdf');
  assert.equal(await r.files[0].text(), '%PDF-1.4 prova');
  assert.deepEqual(leggiMessaggio(JSON.stringify({ tipo: 'file', files: [{ mime: 'text/html', dati: pdf }] })), { errore: 'Si possono aprire solo PDF e foto.' });
  assert.deepEqual(leggiMessaggio(JSON.stringify({ tipo: 'errore', testo: 'troppo grande' })), { errore: 'troppo grande' });
  for (const x of ['non json', JSON.stringify({ tipo: 'altro' }), JSON.stringify(null), 42]) assert.equal(leggiMessaggio(x), null);
  const grande = Buffer.alloc(21 * 1024 * 1024).toString('base64');
  assert.deepEqual(leggiMessaggio(JSON.stringify({ tipo: 'file', files: [{ mime: 'application/pdf', dati: grande }, { mime: 'application/pdf', dati: grande }] })), { errore: 'Il totale supera 40 MB.' });
});

test('APK: fuori dall\'APK nessun effetto; dentro: pronto, file ricevuti, condividi e salva verso l\'app', async () => {
  assert.equal(ponte({}), null);
  assert.equal(typeof collegaApk({ onFiles() {} }, { navigator: {} }), 'function');
  const inviati = []; const nav = {};
  const win = { navigator: nav, PoliedraPdf: { postMessage: (m) => inviati.push(JSON.parse(m)) } };
  const ricevuti = []; const errori = [];
  const stacca = collegaApk({ onFiles: (f) => ricevuti.push(...f), onErrore: (e) => errori.push(e) }, win);
  assert.deepEqual(inviati[0], { tipo: 'pronto' });
  win.PoliedraPdf.onmessage({ data: JSON.stringify({ tipo: 'file', files: [{ nome: 'm.pdf', mime: 'application/pdf', dati: Buffer.from('%PDF').toString('base64') }] }) });
  win.PoliedraPdf.onmessage({ data: JSON.stringify({ tipo: 'errore', testo: 'no' }) });
  assert.equal(ricevuti[0].name, 'm.pdf'); assert.deepEqual(errori, ['no']);
  const f = new File(['%PDF-1.7'], 'firmato.pdf', { type: 'application/pdf' });
  assert.equal(nav.canShare({ files: [f] }), true);
  assert.equal(nav.canShare({ files: [new File(['x'], 'x.html', { type: 'text/html' })] }), false);
  await nav.share({ files: [f], title: 'Firmato' });
  assert.deepEqual(inviati[1], { tipo: 'condividi', titolo: 'Firmato', files: [{ nome: 'firmato.pdf', mime: 'application/pdf', dati: await comeBase64(f) }] });
  await win.__poliedraSalva(f);
  assert.equal(inviati[2].tipo, 'salva'); assert.equal(inviati[2].file.nome, 'firmato.pdf');
  stacca(); assert.equal(win.__poliedraSalva, undefined);
});

test('APK: modulo separato, Apri con / Condividi per i PDF, stessa sicurezza dell\'APK agenda', () => {
  const man = readFileSync('android/pdf/app/src/main/AndroidManifest.xml', 'utf8');
  assert.match(man, /android:label="Poliedra PDF"/);
  assert.match(man, /android\.intent\.action\.VIEW/); assert.match(man, /android\.intent\.action\.SEND_MULTIPLE/);
  assert.match(man, /android:mimeType="application\/pdf"/);
  assert.match(man, /allowBackup="false"/); assert.match(man, /usesCleartextTraffic="false"/);
  assert.match(man, /FileProvider" android:authorities="it\.poliedrasoft\.pdf\.file" android:exported="false" android:grantUriPermissions="true"/);
  assert.match(readFileSync('android/pdf/app/build.gradle', 'utf8'), /applicationId 'it\.poliedrasoft\.pdf'/);
  const java = readFileSync('android/pdf/app/src/main/java/it/poliedrasoft/pdf/MainActivity.java', 'utf8');
  assert.match(java, /HOME = ORIGIN \+ "\/pdf\/"/);
  assert.match(java, /addWebMessageListener\(web, "PoliedraPdf", Collections\.singleton\(ORIGIN\)/);
  assert.match(java, /if \(!mainFrame \|\| !trusted\(sourceOrigin\)/);
  assert.match(java, /setAllowFileAccess\(false\)/); assert.match(java, /handler\.cancel\(\)/);
  assert.doesNotMatch(java, /addJavascriptInterface|SharedPreferences|token/i);
  assert.match(java, /MAX_BYTES = 40L \* 1024 \* 1024/);
  assert.match(readFileSync('android/pdf/app/src/main/res/xml/file_paths.xml', 'utf8'), /cache-path name="condivisi" path="condivisi\/"/);
  assert.match(readFileSync('personal/src/pdf/AppPdf.jsx', 'utf8'), /collegaApk\(/);
  assert.match(readFileSync('personal/src/lib/condividi.js', 'utf8'), /__poliedraSalva/);
});

test('Indietro del telefono: le pagine di PDF e Scan tornano alla Home invece di uscire', () => {
  for (const f of ['personal/src/pdf/AppPdf.jsx', 'personal/src/scan/Scan.jsx']) {
    assert.match(readFileSync(f, 'utf8'), /useIndietroPagine\(pagine\.length > 0, /, f);
  }
  assert.match(readFileSync('personal/src/lib/indietro.js', 'utf8'), /export function useIndietroPagine[\s\S]*useLayoutEffect/);
});

test('APK: Android 15 a tutto schermo, la pagina non finisce sotto la barra dell\'ora', () => {
  const java = readFileSync('android/pdf/app/src/main/java/it/poliedrasoft/pdf/MainActivity.java', 'utf8');
  assert.match(java, /radice\.setOnApplyWindowInsetsListener/);
  assert.match(java, /WindowInsets\.Type\.systemBars\(\) \| WindowInsets\.Type\.displayCutout\(\)/);
  assert.match(java, /setContentView\(radice\)/);
  assert.doesNotMatch(java, /web\.setOnApplyWindowInsetsListener|setContentView\(web\)/);
});

/* ---------- POLIEDRA-PDF-PRO fase 1: scanner Google, fotocamera, barra dell'ora ---------- */
import { leggiScansione, capacita, scansionaNativo, scansionaConGoogle, avviaApk } from '../personal/src/pdf/nativo.js';

const finto = () => {
  const inviati = [];
  const win = { navigator: {}, PoliedraPdf: { postMessage: (m) => inviati.push(JSON.parse(m)) } };
  const risponde = (m) => win.PoliedraPdf.onmessage({ data: JSON.stringify(m) });
  return { win, inviati, risponde };
};
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');

test('PDF-PRO: esito dello scanner Google letto con limiti, pagine segnate come già ritagliate', async () => {
  const r = leggiScansione(JSON.stringify({ tipo: 'scansione', files: [{ nome: 'Scansione 01.jpg', mime: 'image/jpeg', dati: jpeg }, { nome: 'x.pdf', mime: 'application/pdf', dati: jpeg }] }));
  assert.equal(r.files.length, 1); assert.equal(r.files[0].type, 'image/jpeg'); assert.equal(r.files[0].giaRitagliata, true);
  assert.deepEqual(leggiScansione(JSON.stringify({ tipo: 'scansione', annullata: true })), { annullata: true });
  assert.deepEqual(leggiScansione(JSON.stringify({ tipo: 'scansione', errore: 'non_disponibile' })), { errore: 'non_disponibile' });
  assert.equal(leggiScansione(JSON.stringify({ tipo: 'file', files: [] })), null);
  const trenta = Array.from({ length: 35 }, () => ({ mime: 'image/jpeg', dati: jpeg }));
  assert.equal(leggiScansione(JSON.stringify({ tipo: 'scansione', files: trenta })).files.length, 30);
});

test('PDF-PRO: capacità chiesta una volta, scanner Google usato solo se c\'è, altrimenti fotocamera', async () => {
  assert.deepEqual(await capacita({}), []);
  assert.equal(await scansionaConGoogle({ onFiles() {} }, {}), false); // fuori dall'APK: Fotocamera.jsx
  const { win, inviati, risponde } = finto();
  const c = capacita(win); const c2 = capacita(win);
  assert.deepEqual(inviati, [{ tipo: 'capacita' }]);
  risponde({ tipo: 'capacita', lista: ['scanner_google', 'fotocamera', 7] });
  assert.deepEqual(await c, ['scanner_google', 'fotocamera']); assert.deepEqual(await c2, ['scanner_google', 'fotocamera']);
  const ricevute = [];
  const p = scansionaConGoogle({ onFiles: (f) => ricevute.push(...f) }, win);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(inviati.at(-1), { tipo: 'scansiona' });
  risponde({ tipo: 'scansione', files: [{ nome: 'Scansione 01.jpg', mime: 'image/jpeg', dati: jpeg }] });
  assert.equal(await p, true); assert.equal(ricevute.length, 1);
  const annullata = scansionaNativo(win); risponde({ tipo: 'scansione', annullata: true });
  assert.deepEqual(await annullata, { annullata: true });
  const senza = scansionaConGoogle({ onFiles() {} }, win);
  await new Promise((r) => setTimeout(r, 0));
  risponde({ tipo: 'scansione', errore: 'non_disponibile' });
  assert.equal(await senza, false); // senza Play Services: si torna alla fotocamera della pagina
  const nessuno = finto(); const q = capacita(nessuno.win); nessuno.risponde({ tipo: 'capacita', lista: ['fotocamera'] });
  await q; assert.equal(await scansionaConGoogle({ onFiles() {} }, nessuno.win), false);
  assert.deepEqual(nessuno.inviati.map((m) => m.tipo), ['capacita']);
});

test('PDF-PRO: nell\'APK niente seconda barra dell\'ora, tema mandato all\'app; fuori nulla', () => {
  assert.equal(avviaApk({}), false);
  const { win, inviati } = finto();
  const classi = new Set(); let vista = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
  let cambio = null;
  win.document = { body: { classList: { add: (c) => classi.add(c) } }, querySelector: () => ({ getAttribute: () => vista, setAttribute: (_, v) => { vista = v; } }) };
  win.matchMedia = () => ({ matches: true, addEventListener: (_, f) => { cambio = f; } });
  assert.equal(avviaApk(win), true);
  assert.ok(classi.has('pp-apk')); assert.equal(vista, 'width=device-width, initial-scale=1.0');
  assert.deepEqual(inviati.slice(0, 2), [{ tipo: 'tema', scuro: true }, { tipo: 'capacita' }]);
  cambio(); assert.deepEqual(inviati.at(-1), { tipo: 'tema', scuro: true });
});

test('PDF-PRO: APK 0.1.3 con scanner Google, permesso fotocamera limitato, barre Pastello', () => {
  const gradle = readFileSync('android/pdf/app/build.gradle', 'utf8');
  assert.match(gradle, /versionCode 4; versionName '0\.1\.3'/);
  assert.match(gradle, /play-services-mlkit-document-scanner:16\.0\.0/);
  const man = readFileSync('android/pdf/app/src/main/AndroidManifest.xml', 'utf8');
  assert.match(man, /android\.permission\.CAMERA/); assert.match(man, /android\.hardware\.camera" android:required="false"/);
  assert.match(man, /android:theme="@style\/Tema"/);
  const java = readFileSync('android/pdf/app/src/main/java/it/poliedrasoft/pdf/MainActivity.java', 'utf8');
  assert.match(java, /public final class MainActivity extends Activity/);
  assert.match(java, /SCANNER_MODE_FULL/); assert.match(java, /setGalleryImportAllowed\(true\)/); assert.match(java, /MAX_PAGINE = 30/);
  assert.match(java, /RESULT_FORMAT_JPEG, GmsDocumentScannerOptions\.RESULT_FORMAT_PDF/);
  assert.match(java, /startIntentSenderForResult\(sender, SCANSIONA/); assert.match(java, /GmsDocumentScanningResult\.fromActivityResultIntent/);
  assert.match(java, /errore\\":\\"non_disponibile/); assert.match(java, /annullata\\":true/);
  // getUserMedia: solo video e solo l'origine fidata, dopo il permesso Android.
  assert.match(java, /onPermissionRequest\(PermissionRequest richiesta\) \{\s*if \(!trusted\(richiesta\.getOrigin\(\)\)/);
  assert.match(java, /!PermissionRequest\.RESOURCE_VIDEO_CAPTURE\.equals\(r\)\) \{ richiesta\.deny\(\)/);
  assert.match(java, /params\.isCaptureEnabled\(\)/); assert.match(java, /MediaStore\.ACTION_IMAGE_CAPTURE/); assert.match(java, /svuota\("scatti"\)/);
  assert.match(readFileSync('android/pdf/app/src/main/res/xml/file_paths.xml', 'utf8'), /cache-path name="scatti" path="scatti\/"/);
  // Barra dell'ora: fondo Pastello e icone scure, chiare nel tema scuro.
  assert.match(java, /SFONDO_CHIARO = 0xFFF6F2FD, SFONDO_SCURO = 0xFF16122A/);
  assert.match(java, /APPEARANCE_LIGHT_STATUS_BARS \| WindowInsetsController\.APPEARANCE_LIGHT_NAVIGATION_BARS/);
  assert.match(java, /SYSTEM_UI_FLAG_LIGHT_STATUS_BAR/); assert.match(java, /"tema"\.equals\(tipo\)/);
  assert.doesNotMatch(java, /Color\.WHITE/);
  assert.match(readFileSync('android/pdf/app/src/main/res/values/themes.xml', 'utf8'), /#F6F2FD/);
  assert.match(readFileSync('android/pdf/app/src/main/res/values-night/themes.xml', 'utf8'), /#16122A/);
  // Web: scanner Google dove si scatta, pagine non rifatte in prospettiva.
  const agg = readFileSync('personal/src/Aggiungi.jsx', 'utf8');
  assert.match(agg, /scansionaConGoogle\(/); assert.match(agg, /file\.giaRitagliata \? null/);
  assert.match(readFileSync('personal/src/pdf/PdfHome.jsx', 'utf8'), /scansionaConGoogle\(/);
  assert.match(readFileSync('personal/src/scan/ScanHome.jsx', 'utf8'), /scansionaConGoogle\(/);
  assert.match(readFileSync('personal/src/main.jsx', 'utf8'), /avviaApk\(\)/);
});

test('PDF-PRO: i file XML dell\'APK non hanno «--» dentro i commenti (Android rifiuta la build)', async () => {
  const { readdirSync, statSync } = await import('node:fs');
  const tutti = (d) => readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? tutti(p) : p.endsWith('.xml') ? [p] : []; });
  for (const f of tutti('android/pdf/app/src/main')) {
    for (const [, c] of readFileSync(f, 'utf8').matchAll(/<!--([\s\S]*?)-->/g)) assert.doesNotMatch(c, /--/, f);
  }
});
