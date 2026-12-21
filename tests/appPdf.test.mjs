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

/* ---------- PDF-PRO fase 1: scanner Google e fotocamera nell'APK ---------- */
import { capacitaApk, scansionaNativo, leggiScansione, conScannerGoogle, erroreScansione, MAX_PAGINE_SCAN } from '../personal/src/pdf/nativo.js';

const apkFinto = (rispondi) => {
  const inviati = [];
  const win = { navigator: {}, PoliedraPdf: { postMessage: (m) => { const x = JSON.parse(m); inviati.push(x); rispondi?.(x, (r) => setTimeout(() => win.PoliedraPdf.onmessage({ data: JSON.stringify(r) }), 0)); } } };
  return { win, inviati };
};
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');

test('PDF-PRO ponte: capacità chieste una volta; fuori dall\'APK o APK vecchio → nessuna', async () => {
  assert.deepEqual(await capacitaApk({}), []);
  const vecchio = apkFinto(); // non risponde a 'capacita'
  assert.deepEqual(await capacitaApk(vecchio.win, 20), []);
  const { win, inviati } = apkFinto((m, r) => m.tipo === 'capacita' && r({ tipo: 'capacita', elenco: ['scanner_google', '<x>', 5] }));
  assert.deepEqual(await capacitaApk(win), ['scanner_google']);
  assert.deepEqual(await capacitaApk(win), ['scanner_google']);
  assert.equal(inviati.filter((m) => m.tipo === 'capacita').length, 1);
});

test('PDF-PRO ponte: scansione → JPEG già ritagliati; annullata; senza Play Services; limiti 30 pagine e 40 MB', async () => {
  const pagine = Array.from({ length: 35 }, (_, i) => ({ nome: `Scansione ${i + 1}.jpg`, mime: 'image/jpeg', dati: jpeg }));
  const r = leggiScansione(JSON.stringify({ tipo: 'scansione', files: [...pagine, { nome: 'x.pdf', mime: 'application/pdf', dati: jpeg }] }));
  assert.equal(r.files.length, MAX_PAGINE_SCAN);
  assert.equal(r.files[0].type, 'image/jpeg'); assert.equal(r.files[0].giaRitagliata, true);
  assert.deepEqual(leggiScansione(JSON.stringify({ tipo: 'scansione', annullata: true })), { annullata: true });
  assert.deepEqual(leggiScansione(JSON.stringify({ tipo: 'scansione', errore: 'non_disponibile' })), { errore: 'non_disponibile' });
  const grande = Buffer.alloc(21 * 1024 * 1024).toString('base64');
  assert.deepEqual(leggiScansione(JSON.stringify({ tipo: 'scansione', files: [{ mime: 'image/jpeg', dati: grande }, { mime: 'image/jpeg', dati: grande }] })), { errore: 'troppo_grande' });
  assert.equal(leggiScansione(JSON.stringify({ tipo: 'file', files: [] })), null);

  const { win, inviati } = apkFinto((m, rispondi) => {
    if (m.tipo === 'capacita') rispondi({ tipo: 'capacita', elenco: ['scanner_google'] });
    if (m.tipo === 'scansiona') rispondi({ tipo: 'scansione', files: pagine.slice(0, 2) });
  });
  const ricevuti = []; collegaApk({ onFiles: (f) => ricevuti.push(...f) }, win);
  const s = await scansionaNativo(win);
  assert.equal(s.files.length, 2); assert.equal(s.files[1].name, 'Scansione 2.jpg');
  assert.equal(ricevuti.length, 0, 'le pagine scansionate non passano dal gestore di «Apri con»');
  assert.ok(inviati.some((m) => m.tipo === 'scansiona'));
});

test('PDF-PRO fallback: senza scanner Google si usa la fotocamera della pagina', async () => {
  assert.equal(await scansionaNativo({}), null);
  assert.equal(await conScannerGoogle({ onFiles: () => assert.fail() }, {}), false);
  const senzaGms = apkFinto((m, r) => m.tipo === 'capacita' && r({ tipo: 'capacita', elenco: [] }));
  assert.equal(await conScannerGoogle({ onFiles: () => assert.fail() }, senzaGms.win), false);
  const nonDisponibile = apkFinto((m, r) => r(m.tipo === 'capacita' ? { tipo: 'capacita', elenco: ['scanner_google'] } : { tipo: 'scansione', errore: 'non_disponibile' }));
  assert.equal(await conScannerGoogle({ onFiles: () => assert.fail() }, nonDisponibile.win), false);
  const annullata = apkFinto((m, r) => r(m.tipo === 'capacita' ? { tipo: 'capacita', elenco: ['scanner_google'] } : { tipo: 'scansione', annullata: true }));
  assert.equal(await conScannerGoogle({ onFiles: () => assert.fail() }, annullata.win), true);
  const msg = []; const rotto = apkFinto((m, r) => r(m.tipo === 'capacita' ? { tipo: 'capacita', elenco: ['scanner_google'] } : { tipo: 'scansione', errore: 'troppo_grande' }));
  assert.equal(await conScannerGoogle({ onFiles: () => assert.fail(), mostra: (t) => msg.push(t) }, rotto.win), true);
  assert.deepEqual(msg, [erroreScansione('troppo_grande')]);
  assert.equal(erroreScansione('non_disponibile'), null);
});

test('PDF-PRO pagina: Scatta, Home PDF e Home Scan usano lo scanner Google; pagine Google senza prospettiva', () => {
  const agg = readFileSync('personal/src/Aggiungi.jsx', 'utf8');
  assert.match(agg, /const apriScatto = async \(\) => \{\s*if \(await conScannerGoogle\(/);
  assert.match(agg, /angoli: file\.giaRitagliata \? null :/);
  assert.match(agg, /massimo di 30 documenti/);
  for (const f of ['personal/src/pdf/PdfHome.jsx', 'personal/src/scan/ScanHome.jsx']) assert.match(readFileSync(f, 'utf8'), /conScannerGoogle\(\{ onFiles/, f);
});

test('PDF-PRO APK 0.1.3: scanner Google, permesso fotocamera solo VIDEO_CAPTURE, <input capture> con la fotocamera', () => {
  const gradle = readFileSync('android/pdf/app/build.gradle', 'utf8');
  assert.ok(Number(/versionCode (\d+);/.exec(gradle)[1]) >= 4, 'versionCode almeno 4 (0.1.3)');
  assert.match(gradle, /play-services-mlkit-document-scanner:16\.0\.0/);
  const man = readFileSync('android/pdf/app/src/main/AndroidManifest.xml', 'utf8');
  assert.match(man, /android\.permission\.CAMERA/);
  assert.match(man, /android\.hardware\.camera" android:required="false"/);
  assert.match(readFileSync('android/pdf/app/src/main/res/xml/file_paths.xml', 'utf8'), /cache-path name="scatti" path="scatti\/"/);
  const java = readFileSync('android/pdf/app/src/main/java/it/poliedrasoft/pdf/MainActivity.java', 'utf8');
  assert.match(java, /public final class MainActivity extends Activity/);
  assert.match(java, /SCANNER_MODE_FULL/); assert.match(java, /setGalleryImportAllowed\(true\)/);
  assert.match(java, /setPageLimit\(MAX_PAGINE_SCAN\)/); assert.match(java, /MAX_PAGINE_SCAN = 30/);
  assert.match(java, /RESULT_FORMAT_JPEG, GmsDocumentScannerOptions\.RESULT_FORMAT_PDF/);
  assert.match(java, /startIntentSenderForResult\(sender, SCANSIONA/);
  assert.match(java, /GmsDocumentScanningResult\.fromActivityResultIntent\(data\)/);
  assert.match(java, /"capacita"\.equals\(tipo\)/); assert.match(java, /"scansiona"\.equals\(tipo\)/);
  assert.match(java, /esitoScansione\("annullata", true\)/); assert.match(java, /esitoScansione\("errore", "non_disponibile"\)/);
  // getUserMedia: solo video, solo origine trusted, solo dopo il permesso di Android.
  assert.match(java, /if \(!video \|\| !trusted\(request\.getOrigin\(\)\)\) \{ request\.deny\(\); return; \}/);
  assert.match(java, /request\.grant\(new String\[\]\{ PermissionRequest\.RESOURCE_VIDEO_CAPTURE \}\)/);
  assert.doesNotMatch(java, /RESOURCE_AUDIO_CAPTURE|request\.grant\(request\.getResources\(\)\)/);
  assert.match(java, /checkSelfPermission\(Manifest\.permission\.CAMERA\)/);
  // <input capture>: fotocamera di Android su cache/scatti/ via FileProvider, svuotata all'avvio.
  assert.match(java, /params\.isCaptureEnabled\(\) && accettaFoto\(mime\)/);
  assert.match(java, /ACTION_IMAGE_CAPTURE/); assert.match(java, /svuota\("scatti"\)/);
  assert.doesNotMatch(java, /addJavascriptInterface/);
});

/* ---------- PDF-PRO fase 2: OCR e codici di Google nell'APK ---------- */
import { ocrNativo, codiceNativo, leggiOcr } from '../personal/src/pdf/nativo.js';

test('PDF-PRO fase 2 ponte: OCR e codice con id; senza capacità → null (Tesseract / niente lettore)', async () => {
  assert.equal(await ocrNativo(['x'], {}), null); assert.equal(await codiceNativo({}), null);
  const senza = apkFinto((m, r) => m.tipo === 'capacita' && r({ tipo: 'capacita', elenco: ['scanner_google'] }));
  assert.equal(await ocrNativo(['x'], senza.win), null); assert.equal(await codiceNativo(senza.win), null);
  const { win, inviati } = apkFinto((m, r) => {
    if (m.tipo === 'capacita') r({ tipo: 'capacita', elenco: ['scanner_google', 'ocr_google', 'codice_google'] });
    if (m.tipo === 'ocr') r({ tipo: 'ocr', id: m.id, pagine: [{ larghezza: 100, altezza: 200, testo: 'Ciao', blocchi: [{ testo: 'Ciao', box: [1, 2, 3, 4], righe: [{ testo: 'Ciao', box: [1, 2, 3, 4], parole: [{ testo: 'Ciao', box: [1, 2, 3, 4] }] }] }] }] });
    if (m.tipo === 'codice') r({ tipo: 'codice', id: m.id, valore: 'PAGOPA|002|301000000012345678|01234567890|8450', formato: 256 });
  });
  const [o, c] = await Promise.all([ocrNativo(['QUJD'], win), codiceNativo(win)]);
  assert.equal(o.pagine[0].testo, 'Ciao'); assert.deepEqual(o.pagine[0].blocchi[0].righe[0].parole[0].box, [1, 2, 3, 4]);
  assert.equal(c.valore.startsWith('PAGOPA|'), true); assert.equal(c.formato, 256);
  const ocr = inviati.find((m) => m.tipo === 'ocr'); assert.deepEqual(ocr.pagine, [{ mime: 'image/jpeg', dati: 'QUJD' }]);
  assert.notEqual(ocr.id, inviati.find((m) => m.tipo === 'codice').id);
  assert.deepEqual(leggiOcr({ tipo: 'ocr', errore: 'non_disponibile' }), { errore: 'non_disponibile' });
  assert.deepEqual(leggiOcr({ tipo: 'ocr', pagine: [{ blocchi: [{ box: 'x', righe: [{ parole: [{ testo: 5, box: [1] }] }] }] }] }).pagine[0].blocchi[0].righe[0].parole[0], { testo: '5', box: null });
  const annullato = apkFinto((m, r) => r(m.tipo === 'capacita' ? { tipo: 'capacita', elenco: ['codice_google'] } : { tipo: 'codice', id: m.id, annullata: true }));
  assert.deepEqual(await codiceNativo(annullato.win), { annullata: true });
});

test('PDF-PRO APK 0.1.4: dipendenze ML Kit OCR e codici, moduli scaricati all\'installazione, ponte ocr/codice', () => {
  const gradle = readFileSync('android/pdf/app/build.gradle', 'utf8');
  assert.ok(Number(/versionCode (\d+);/.exec(gradle)[1]) >= 5, 'versionCode almeno 5 (0.1.4)');
  assert.match(gradle, /play-services-mlkit-text-recognition:19\.0\.2/);
  assert.match(gradle, /play-services-code-scanner:16\.1\.0/);
  assert.match(readFileSync('android/pdf/app/src/main/AndroidManifest.xml', 'utf8'), /com\.google\.mlkit\.vision\.DEPENDENCIES" android:value="ocr,barcode_ui"/);
  const java = readFileSync('android/pdf/app/src/main/java/it/poliedrasoft/pdf/MainActivity.java', 'utf8');
  assert.match(java, /"ocr"\.equals\(tipo\)/); assert.match(java, /"codice"\.equals\(tipo\)/);
  assert.match(java, /TextRecognizerOptions\.DEFAULT_OPTIONS/); assert.match(java, /Tasks\.await\(l\.process\(InputImage\.fromBitmap\(bmp, 0\)\)\)/);
  assert.match(java, /FORMAT_QR_CODE, Barcode\.FORMAT_DATA_MATRIX/);
  assert.match(java, /elenco\.put\("ocr_google"\); elenco\.put\("codice_google"\)/);
  assert.doesNotMatch(java, /addJavascriptInterface|ACTION_PAY|Intent\.ACTION_VIEW, Uri\.parse\("upi/);
});

/* ---------- PDF-PRO barra dell'ora leggibile e tema (APK 0.1.5) ---------- */
import { avviaApk } from '../personal/src/pdf/nativo.js';

test('PDF-PRO barra: nell\'APK niente seconda barra dell\'ora, tema mandato all\'app; fuori nulla', () => {
  assert.equal(avviaApk({}), false);
  const inviati = []; const classi = new Set(); let vista = 'width=device-width, initial-scale=1.0, viewport-fit=cover'; let cambio = null;
  const win = {
    PoliedraPdf: { postMessage: (m) => inviati.push(JSON.parse(m)) },
    document: { body: { classList: { add: (c) => classi.add(c) } }, querySelector: () => ({ getAttribute: () => vista, setAttribute: (_, v) => { vista = v; } }) },
    matchMedia: () => ({ matches: true, addEventListener: (_, f) => { cambio = f; } }),
  };
  assert.equal(avviaApk(win), true);
  assert.ok(classi.has('pp-apk')); assert.equal(vista, 'width=device-width, initial-scale=1.0');
  assert.deepEqual(inviati, [{ tipo: 'tema', scuro: true }]);
  cambio(); assert.deepEqual(inviati.at(-1), { tipo: 'tema', scuro: true });
  assert.match(readFileSync('personal/src/main.jsx', 'utf8'), /avviaApk\(\)/);
});

test('PDF-PRO barra: APK 0.1.5 con fondo Pastello e icone scure (chiare nel tema scuro)', () => {
  assert.match(readFileSync('android/pdf/app/build.gradle', 'utf8'), /versionCode 6; versionName '0\.1\.5'/);
  assert.match(readFileSync('android/pdf/app/src/main/AndroidManifest.xml', 'utf8'), /android:theme="@style\/Tema"/);
  const java = readFileSync('android/pdf/app/src/main/java/it/poliedrasoft/pdf/MainActivity.java', 'utf8');
  assert.match(java, /SFONDO_CHIARO = 0xFFF6F2FD, SFONDO_SCURO = 0xFF16122A/);
  assert.match(java, /APPEARANCE_LIGHT_STATUS_BARS \| WindowInsetsController\.APPEARANCE_LIGHT_NAVIGATION_BARS/);
  assert.match(java, /SYSTEM_UI_FLAG_LIGHT_STATUS_BAR/); assert.match(java, /"tema"\.equals\(tipo\)/);
  assert.doesNotMatch(java, /Color\.WHITE/);
  assert.match(readFileSync('android/pdf/app/src/main/res/values/themes.xml', 'utf8'), /#F6F2FD/);
  assert.match(readFileSync('android/pdf/app/src/main/res/values-v27/themes.xml', 'utf8'), /windowLightNavigationBar">true/);
  assert.match(readFileSync('android/pdf/app/src/main/res/values-night/themes.xml', 'utf8'), /#16122A/);
});

test('PDF-PRO: i file XML dell\'APK non hanno «--» dentro i commenti (Android rifiuta la build)', async () => {
  const { readdirSync, statSync } = await import('node:fs');
  const tutti = (d) => readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? tutti(p) : p.endsWith('.xml') ? [p] : []; });
  for (const f of tutti('android/pdf/app/src/main')) {
    for (const [, c] of readFileSync(f, 'utf8').matchAll(/<!--([\s\S]*?)-->/g)) assert.doesNotMatch(c, /--/, f);
  }
});
