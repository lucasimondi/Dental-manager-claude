package it.poliedrasoft.pdf;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailabilityLight;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * PDF-APP / ANDROID-DOCUMENTI-1 (PO 2026-12-07: «fare apk per averlo come scelta in apri con», app separata
 * «Poliedra PDF»). Stesse regole dell'APK agenda: una WebView solo su https://personal.poliedrasoft.it, ponte
 * WebMessage limitato a quell'origine e al frame principale, nessuna credenziale nell'app nativa, niente
 * backup. Il file ricevuto da «Apri con» / «Condividi» si legge dal content:// solo mentre serve (in memoria,
 * nessuna copia su disco) e passa alla pagina /pdf/, che lo apre nel gestore PDF. Il salvataggio nell'archivio
 * avviene nella pagina con la sessione di Personal. Per «Condividi» il PDF va in una cartella temporanea della
 * cache (svuotata alla condivisione successiva e a ogni avvio); «Salva» lo scrive dove sceglie l'utente.
 *
 * PDF-PRO fase 1 (PO 2026-12-21): {tipo:'capacita'} → elenco ('scanner_google' con Play Services) e
 * {tipo:'scansiona'} → scanner di documenti Google (ML Kit, modulo di Play Services: nessun dato esce dal
 * telefono), pagine JPEG già ritagliate restituite alla pagina come i file di «Apri con» (40 MB / 30 pagine).
 * Senza Play Services la pagina usa la sua fotocamera: permesso CAMERA concesso alla WebView solo per
 * VIDEO_CAPTURE all'origine trusted, e <input capture> apre la fotocamera di Android (cache/scatti/).
 *
 * PDF-PRO fase 2: {tipo:'ocr', id, pagine} → testo di Google (ML Kit latino) con blocchi/righe/parole e
 * riquadri in pixel dell'immagine; {tipo:'codice', id} → lettore di codici di Google (QR, DataMatrix…) per
 * avvisi pagoPA e QR di bonifico: solo lettura del valore, nessun pagamento. Capacità 'ocr_google' e
 * 'codice_google' con Play Services. Le immagini restano in memoria: nulla su disco, nulla in rete.
 */
public final class MainActivity extends Activity {
    static final String ORIGIN = "https://personal.poliedrasoft.it";
    static final String HOME = ORIGIN + "/pdf/";
    static final long MAX_BYTES = 40L * 1024 * 1024; // = MAX_PDF_BYTES della pagina
    static final int MAX_FILES = 20;
    static final int MAX_PAGINE_SCAN = 30; // pageLimit dello scanner Google
    static final Pattern MIME = Pattern.compile("application/pdf|image/(jpeg|png|webp|heic|heif)");
    static final int SCEGLI = 1, SALVA = 2, SCANSIONA = 3, SCATTA = 4, PERMESSO_CAMERA = 5;

    private WebView web;
    private JavaScriptReplyProxy pagina; // la pagina /pdf/ pronta a ricevere (null durante un caricamento)
    private String inAttesa;              // file ricevuti, in attesa che la pagina sia pronta (JSON)
    private ValueCallback<Uri[]> scelta;  // <input type=file> della pagina
    private byte[] daSalvare;
    private JavaScriptReplyProxy scansione; // pagina in attesa dello scanner Google
    private Uri scatto;                     // foto di <input capture> in cache/scatti/
    private Runnable dopoPermesso, permessoNegato; // azione in attesa del permesso CAMERA
    private PermissionRequest richiestaCamera;     // getUserMedia della pagina in attesa del permesso
    private final Handler main = new Handler(Looper.getMainLooper());

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        svuotaCondivisi();
        svuota("scatti");
        web = new WebView(this);
        // Android 15 disegna sotto barra dell'ora e barra di navigazione:
        // il margine va sul contenitore, non sulla WebView (che lo ignora).
        radice = new FrameLayout(this);
        radice.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        radice.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(b.left, b.top, b.right, b.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        setContentView(radice);
        tema((getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl(); if (trusted(uri)) return false;
                // External destinations never enter the WebView or receive the native bridge.
                if (request.isForMainFrame() && ("https".equals(uri.getScheme()) || "mailto".equals(uri.getScheme()) || "tel".equals(uri.getScheme()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) { }
                }
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) { pagina = null; }
            @Override public void onReceivedSslError(WebView view, android.webkit.SslErrorHandler handler, android.net.http.SslError error) { handler.cancel(); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (scelta != null) scelta.onReceiveValue(null);
                scelta = callback;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                String[] tipi = params.getAcceptTypes();
                List<String> mime = new ArrayList<>();
                if (tipi != null) for (String t : tipi) for (String x : t.split(",")) { x = x.trim(); if (x.contains("/")) mime.add(x); }
                if (!mime.isEmpty()) i.putExtra(Intent.EXTRA_MIME_TYPES, mime.toArray(new String[0]));
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                // <input accept="image/*" capture>: la fotocamera di Android (prima apriva sempre i documenti).
                if (params.isCaptureEnabled() && accettaFoto(mime)) {
                    conCamera(() -> scatta(i), () -> scegli(i));
                    return true;
                }
                return scegli(i);
            }
            // getUserMedia (Fotocamera.jsx, scanner dal vivo): solo la videocamera, solo alla pagina trusted,
            // solo dopo il permesso CAMERA di Android. Microfono e tutto il resto: negati.
            @Override public void onPermissionRequest(PermissionRequest request) {
                boolean video = false;
                for (String r : request.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) video = true;
                if (!video || !trusted(request.getOrigin())) { request.deny(); return; }
                if (richiestaCamera != null) richiestaCamera.deny();
                richiestaCamera = request;
                conCamera(() -> { if (richiestaCamera == request) { richiestaCamera = null; request.grant(new String[]{ PermissionRequest.RESOURCE_VIDEO_CAPTURE }); } },
                          () -> { if (richiestaCamera == request) { richiestaCamera = null; request.deny(); } });
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) { if (richiestaCamera == request) richiestaCamera = null; }
        });
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "PoliedraPdf", Collections.singleton(ORIGIN), (view, message, sourceOrigin, mainFrame, reply) -> {
                if (!mainFrame || !trusted(sourceOrigin) || !trusted(Uri.parse(view.getUrl() == null ? "" : view.getUrl()))) return;
                ricevi(message.getData(), reply);
            });
        } else {
            Toast.makeText(this, "Aggiorna Android System WebView per aprire i file", Toast.LENGTH_LONG).show();
        }
        web.loadUrl(HOME);
        apri(getIntent());
    }

    static boolean accettaFoto(List<String> mime) {
        if (mime.isEmpty()) return true;
        for (String m : mime) if (m.startsWith("image/")) return true;
        return false;
    }

    private boolean scegli(Intent i) {
        try { startActivityForResult(i, SCEGLI); return true; }
        catch (Exception e) { if (scelta != null) scelta.onReceiveValue(null); scelta = null; return false; }
    }

    /** Fotocamera di Android per <input capture>: la foto va in cache/scatti/ (FileProvider, svuotata all'avvio). */
    private void scatta(Intent ripiego) {
        try {
            File cartella = new File(getCacheDir(), "scatti"); cartella.mkdirs();
            File f = new File(cartella, "Scatto-" + System.currentTimeMillis() + ".jpg");
            scatto = FileProvider.getUriForFile(this, "it.poliedrasoft.pdf.file", f);
            Intent i = new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE).putExtra(android.provider.MediaStore.EXTRA_OUTPUT, scatto)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(i, SCATTA);
        } catch (Exception e) { scatto = null; scegli(ripiego); }
    }

    /** Esegue `ok` con il permesso CAMERA di Android (chiedendolo se serve), altrimenti `no`. */
    private void conCamera(Runnable ok, Runnable no) {
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { ok.run(); return; }
        if (permessoNegato != null) permessoNegato.run();
        dopoPermesso = ok; permessoNegato = no;
        requestPermissions(new String[]{ Manifest.permission.CAMERA }, PERMESSO_CAMERA);
    }

    @Override public void onRequestPermissionsResult(int code, String[] permessi, int[] esiti) {
        super.onRequestPermissionsResult(code, permessi, esiti);
        if (code != PERMESSO_CAMERA) return;
        Runnable ok = dopoPermesso, no = permessoNegato; dopoPermesso = null; permessoNegato = null;
        boolean concesso = esiti.length > 0 && esiti[0] == PackageManager.PERMISSION_GRANTED;
        Runnable r = concesso ? ok : no;
        if (r != null) r.run();
    }

    /* ---------- barra dell'ora e di navigazione (PDF-PRO, APK 0.1.5) ---------- */
    // Fondo Pastello sotto le barre (pastelloTutto.css, colore pol-bg) e icone scure sul chiaro, chiare sullo scuro:
    // ora e batteria sempre leggibili. La pagina manda {tipo:'tema', scuro} all'avvio e quando cambia.
    static final int SFONDO_CHIARO = 0xFFF6F2FD, SFONDO_SCURO = 0xFF16122A;
    private FrameLayout radice;
    private void tema(boolean scuro) {
        int fondo = scuro ? SFONDO_SCURO : SFONDO_CHIARO;
        radice.setBackgroundColor(fondo);
        web.setBackgroundColor(fondo);
        Window w = getWindow();
        if (Build.VERSION.SDK_INT < 35) { w.setStatusBarColor(fondo); w.setNavigationBarColor(fondo); }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = w.getInsetsController();
            int chiare = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(scuro ? 0 : chiare, chiare);
        } else {
            View d = w.getDecorView();
            int chiare = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int f = d.getSystemUiVisibility();
            d.setSystemUiVisibility(scuro ? f & ~chiare : f | chiare);
        }
    }

    static boolean trusted(Uri uri) { return "https".equals(uri.getScheme()) && "personal.poliedrasoft.it".equals(uri.getHost()) && (uri.getPort() == -1 || uri.getPort() == 443); }

    /* ---------- dalla pagina ---------- */
    private void ricevi(String dati, JavaScriptReplyProxy reply) {
        try {
            JSONObject m = new JSONObject(dati == null ? "" : dati);
            String tipo = m.optString("tipo");
            if ("pronto".equals(tipo)) {
                pagina = reply;
                if (inAttesa != null) { reply.postMessage(inAttesa); inAttesa = null; }
            } else if ("capacita".equals(tipo)) {
                JSONArray elenco = new JSONArray();
                if (playServices()) { elenco.put("scanner_google"); elenco.put("ocr_google"); elenco.put("codice_google"); }
                reply.postMessage(new JSONObject().put("tipo", "capacita").put("elenco", elenco).toString());
            } else if ("tema".equals(tipo)) {
                tema(m.optBoolean("scuro", false));
            } else if ("scansiona".equals(tipo)) {
                scansiona(reply);
            } else if ("ocr".equals(tipo)) {
                ocr(m.optInt("id"), m.optJSONArray("pagine"), reply);
            } else if ("codice".equals(tipo)) {
                codice(m.optInt("id"), reply);
            } else if ("condividi".equals(tipo)) {
                condividi(m.getJSONArray("files"), m.optString("titolo", ""));
            } else if ("salva".equals(tipo)) {
                JSONObject f = m.getJSONObject("file");
                String mime = f.optString("mime");
                if (!MIME.matcher(mime).matches()) return;
                daSalvare = Base64.decode(f.getString("dati"), Base64.NO_WRAP);
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, nomeSicuro(f.optString("nome"), mime));
                startActivityForResult(i, SALVA);
            }
        } catch (Exception e) {
            Toast.makeText(this, "Operazione non riuscita", Toast.LENGTH_SHORT).show();
        }
    }

    private boolean playServices() {
        try { return GoogleApiAvailabilityLight.getInstance().isGooglePlayServicesAvailable(this) == ConnectionResult.SUCCESS; }
        catch (Throwable t) { return false; }
    }

    static String esitoScansione(String chiave, Object valore) {
        try { return new JSONObject().put("tipo", "scansione").put(chiave, valore).toString(); } catch (Exception e) { return "{\"tipo\":\"scansione\",\"errore\":\"errore\"}"; }
    }

    /** Scanner di documenti Google: modalità completa, galleria, 30 pagine, JPEG + PDF. */
    private void scansiona(JavaScriptReplyProxy reply) {
        if (scansione != null) { reply.postMessage(esitoScansione("errore", "occupato")); return; }
        if (!playServices()) { reply.postMessage(esitoScansione("errore", "non_disponibile")); return; }
        scansione = reply;
        GmsDocumentScannerOptions opzioni = new GmsDocumentScannerOptions.Builder()
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
            .setGalleryImportAllowed(true)
            .setPageLimit(MAX_PAGINE_SCAN)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG, GmsDocumentScannerOptions.RESULT_FORMAT_PDF)
            .build();
        GmsDocumentScanning.getClient(opzioni).getStartScanIntent(this)
            .addOnSuccessListener(this, (IntentSender sender) -> {
                try { startIntentSenderForResult(sender, SCANSIONA, null, 0, 0, 0); }
                catch (Exception e) { fineScansione(esitoScansione("errore", "non_disponibile")); }
            })
            .addOnFailureListener(this, e -> fineScansione(esitoScansione("errore", "non_disponibile")));
    }

    /* ---------- PDF-PRO fase 2: OCR e codici ---------- */
    private TextRecognizer lettore;

    static JSONArray riquadro(Rect r) {
        JSONArray a = new JSONArray();
        if (r != null) { a.put(r.left); a.put(r.top); a.put(r.right); a.put(r.bottom); }
        return a;
    }

    static String errore(String tipo, int id, String codice) {
        try { return new JSONObject().put("tipo", tipo).put("id", id).put("errore", codice).toString(); } catch (Exception e) { return "{}"; }
    }

    /** Testo di Google su ogni pagina (in un thread: Tasks.await non va sul thread principale). */
    private void ocr(int id, JSONArray pagine, JavaScriptReplyProxy reply) {
        if (!playServices() || pagine == null) { reply.postMessage(errore("ocr", id, "non_disponibile")); return; }
        if (lettore == null) lettore = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        final TextRecognizer l = lettore;
        new Thread(() -> {
            String messaggio;
            try {
                JSONArray out = new JSONArray(); long totale = 0;
                for (int k = 0; k < pagine.length() && k < MAX_PAGINE_SCAN; k++) {
                    byte[] b = Base64.decode(pagine.getJSONObject(k).getString("dati"), Base64.NO_WRAP);
                    totale += b.length; if (totale > MAX_BYTES) throw new Exception("troppo_grande");
                    Bitmap bmp = BitmapFactory.decodeByteArray(b, 0, b.length);
                    if (bmp == null) { out.put(new JSONObject().put("larghezza", 0).put("altezza", 0).put("testo", "").put("blocchi", new JSONArray())); continue; }
                    Text t = Tasks.await(l.process(InputImage.fromBitmap(bmp, 0)));
                    JSONArray blocchi = new JSONArray();
                    for (Text.TextBlock blocco : t.getTextBlocks()) {
                        JSONArray righe = new JSONArray();
                        for (Text.Line riga : blocco.getLines()) {
                            JSONArray parole = new JSONArray();
                            for (Text.Element w : riga.getElements()) parole.put(new JSONObject().put("testo", w.getText()).put("box", riquadro(w.getBoundingBox())));
                            righe.put(new JSONObject().put("testo", riga.getText()).put("box", riquadro(riga.getBoundingBox())).put("parole", parole));
                        }
                        blocchi.put(new JSONObject().put("testo", blocco.getText()).put("box", riquadro(blocco.getBoundingBox())).put("righe", righe));
                    }
                    out.put(new JSONObject().put("larghezza", bmp.getWidth()).put("altezza", bmp.getHeight()).put("testo", t.getText()).put("blocchi", blocchi));
                    bmp.recycle();
                }
                messaggio = new JSONObject().put("tipo", "ocr").put("id", id).put("pagine", out).toString();
            } catch (Exception e) {
                messaggio = errore("ocr", id, "troppo_grande".equals(e.getMessage()) ? "troppo_grande" : "errore");
            }
            final String m = messaggio;
            main.post(() -> reply.postMessage(m));
        }).start();
    }

    /** Lettore di codici di Google: restituisce solo il valore letto (pagoPA, bonifico). Nessun pagamento. */
    private void codice(int id, JavaScriptReplyProxy reply) {
        if (!playServices()) { reply.postMessage(errore("codice", id, "non_disponibile")); return; }
        GmsBarcodeScannerOptions opzioni = new GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE, Barcode.FORMAT_DATA_MATRIX, Barcode.FORMAT_PDF417, Barcode.FORMAT_CODE_128)
            .build();
        GmsBarcodeScanning.getClient(this, opzioni).startScan()
            .addOnSuccessListener(this, (Barcode b) -> {
                try { reply.postMessage(new JSONObject().put("tipo", "codice").put("id", id).put("valore", b.getRawValue() == null ? "" : b.getRawValue()).put("formato", b.getFormat()).toString()); }
                catch (Exception e) { reply.postMessage(errore("codice", id, "errore")); }
            })
            .addOnCanceledListener(this, () -> {
                try { reply.postMessage(new JSONObject().put("tipo", "codice").put("id", id).put("annullata", true).toString()); } catch (Exception ignored) { }
            })
            .addOnFailureListener(this, e -> reply.postMessage(errore("codice", id, "non_disponibile")));
    }

    private void fineScansione(String messaggio) {
        JavaScriptReplyProxy r = scansione; scansione = null;
        if (r != null) r.postMessage(messaggio);
    }

    /** Pagine JPEG dello scanner → stesso formato dei file di «Apri con» (nome, mime, base64). */
    private String leggiScansione(GmsDocumentScanningResult esito) throws Exception {
        JSONArray files = new JSONArray(); long totale = 0;
        List<GmsDocumentScanningResult.Page> pagine = esito == null ? null : esito.getPages();
        if (pagine == null || pagine.isEmpty()) return esitoScansione("annullata", true);
        ContentResolver cr = getContentResolver();
        for (GmsDocumentScanningResult.Page p : pagine) {
            if (files.length() >= MAX_PAGINE_SCAN) break;
            Uri u = p.getImageUri();
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            try (InputStream in = cr.openInputStream(u)) {
                if (in == null) continue;
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) { totale += n; if (totale > MAX_BYTES) return esitoScansione("errore", "troppo_grande"); b.write(buf, 0, n); }
            }
            togliCopia(u);
            if (b.size() == 0) continue;
            files.put(new JSONObject().put("nome", "Scansione " + (files.length() + 1) + ".jpg").put("mime", "image/jpeg").put("dati", Base64.encodeToString(b.toByteArray(), Base64.NO_WRAP)));
        }
        if (esito.getPdf() != null) togliCopia(esito.getPdf().getUri());
        if (files.length() == 0) return esitoScansione("errore", "errore");
        return esitoScansione("files", files);
    }

    /** Le copie dello scanner nella cache di questa app si cancellano appena lette. */
    private void togliCopia(Uri u) {
        try {
            if (u == null || !"file".equals(u.getScheme()) || u.getPath() == null) return;
            File f = new File(u.getPath());
            if (f.getCanonicalPath().startsWith(getCacheDir().getCanonicalPath())) f.delete();
        } catch (Exception ignored) { }
    }

    private void condividi(JSONArray files, String titolo) throws Exception {
        svuotaCondivisi();
        File cartella = new File(getCacheDir(), "condivisi"); cartella.mkdirs();
        ArrayList<Uri> uris = new ArrayList<>(); String tipo = null; long totale = 0;
        for (int k = 0; k < files.length() && k < MAX_FILES; k++) {
            JSONObject f = files.getJSONObject(k); String mime = f.optString("mime");
            if (!MIME.matcher(mime).matches()) continue;
            byte[] b = Base64.decode(f.getString("dati"), Base64.NO_WRAP);
            totale += b.length; if (totale > MAX_BYTES) break;
            File out = new File(cartella, nomeSicuro(f.optString("nome"), mime));
            try (OutputStream o = new FileOutputStream(out)) { o.write(b); }
            uris.add(FileProvider.getUriForFile(this, "it.poliedrasoft.pdf.file", out));
            tipo = tipo == null || tipo.equals(mime) ? mime : "*/*";
        }
        if (uris.isEmpty()) return;
        Intent i = new Intent(uris.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND).setType(tipo);
        if (uris.size() > 1) i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris); else i.putExtra(Intent.EXTRA_STREAM, uris.get(0));
        if (!titolo.isEmpty()) i.putExtra(Intent.EXTRA_SUBJECT, titolo);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(Intent.createChooser(i, "Condividi").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    }

    private void svuotaCondivisi() { svuota("condivisi"); }

    private void svuota(String nome) {
        File[] vecchi = new File(getCacheDir(), nome).listFiles();
        if (vecchi != null) for (File f : vecchi) f.delete();
    }

    static String nomeSicuro(String nome, String mime) {
        String n = nome == null ? "" : nome.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (n.isEmpty() || n.startsWith(".")) n = "Documento" + n;
        if (n.length() > 120) n = n.substring(0, 120);
        if ("application/pdf".equals(mime) && !n.toLowerCase().endsWith(".pdf")) n += ".pdf";
        return n;
    }

    /* ---------- verso la pagina: «Apri con» e «Condividi» ---------- */
    private void apri(Intent intent) {
        if (intent == null) return;
        List<Uri> uris = new ArrayList<>();
        String a = intent.getAction();
        if (Intent.ACTION_VIEW.equals(a) && intent.getData() != null) uris.add(intent.getData());
        else if (Intent.ACTION_SEND.equals(a)) { Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM); if (u != null) uris.add(u); }
        else if (Intent.ACTION_SEND_MULTIPLE.equals(a)) { ArrayList<Uri> l = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (l != null) uris.addAll(l); }
        if (uris.isEmpty()) return;
        // Il permesso di lettura del content:// vale per questo intent: si legge subito, in memoria.
        new Thread(() -> {
            String json; try { json = leggi(uris); } catch (Exception e) { json = "{\"tipo\":\"errore\",\"testo\":\"File non leggibile o troppo grande (massimo 40 MB).\"}"; }
            final String messaggio = json;
            main.post(() -> { if (pagina != null) pagina.postMessage(messaggio); else inAttesa = messaggio; });
        }).start();
    }

    private String leggi(List<Uri> uris) throws Exception {
        ContentResolver cr = getContentResolver();
        JSONArray files = new JSONArray(); long totale = 0;
        for (Uri u : uris) {
            if (files.length() >= MAX_FILES) break;
            if (!"content".equals(u.getScheme())) continue;
            String mime = cr.getType(u); if (mime == null || !MIME.matcher(mime).matches()) continue;
            String nome = "Documento";
            try (Cursor c = cr.query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst() && !c.isNull(0)) nome = c.getString(0); }
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            try (InputStream in = cr.openInputStream(u)) {
                if (in == null) continue;
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) { totale += n; if (totale > MAX_BYTES) throw new Exception("troppo grande"); b.write(buf, 0, n); }
            }
            if (b.size() == 0) continue;
            files.put(new JSONObject().put("nome", nomeSicuro(nome, mime)).put("mime", mime).put("dati", Base64.encodeToString(b.toByteArray(), Base64.NO_WRAP)));
        }
        if (files.length() == 0) return "{\"tipo\":\"errore\",\"testo\":\"Si possono aprire solo PDF e foto.\"}";
        return new JSONObject().put("tipo", "file").put("files", files).toString();
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == SCEGLI && scelta != null) {
            Uri[] scelti = null;
            if (result == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null) { scelti = new Uri[clip.getItemCount()]; for (int k = 0; k < scelti.length; k++) scelti[k] = clip.getItemAt(k).getUri(); }
                else if (data.getData() != null) scelti = new Uri[]{ data.getData() };
            }
            scelta.onReceiveValue(scelti); scelta = null;
        } else if (code == SCATTA) {
            Uri u = scatto; scatto = null;
            File f = u == null ? null : new File(new File(getCacheDir(), "scatti"), u.getLastPathSegment() == null ? "" : u.getLastPathSegment());
            boolean ok = result == RESULT_OK && f != null && f.length() > 0;
            if (scelta != null) { scelta.onReceiveValue(ok ? new Uri[]{ u } : null); scelta = null; }
        } else if (code == SCANSIONA) {
            if (scansione == null) return;
            if (result == RESULT_CANCELED) { fineScansione(esitoScansione("annullata", true)); return; }
            if (result != RESULT_OK) { fineScansione(esitoScansione("errore", "errore")); return; }
            GmsDocumentScanningResult esito = GmsDocumentScanningResult.fromActivityResultIntent(data);
            new Thread(() -> {
                String m; try { m = leggiScansione(esito); } catch (Exception e) { m = esitoScansione("errore", "errore"); }
                final String messaggio = m;
                main.post(() -> fineScansione(messaggio));
            }).start();
        } else if (code == SALVA) {
            byte[] b = daSalvare; daSalvare = null;
            if (result != RESULT_OK || data == null || data.getData() == null || b == null) return;
            try (OutputStream o = getContentResolver().openOutputStream(data.getData())) {
                if (o == null) throw new Exception("non scrivibile");
                o.write(b);
                Toast.makeText(this, "PDF salvato", Toast.LENGTH_SHORT).show();
            } catch (Exception e) { Toast.makeText(this, "Salvataggio non riuscito", Toast.LENGTH_SHORT).show(); }
        }
    }

    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); setIntent(intent); apri(intent); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { if (lettore != null) { lettore.close(); lettore = null; } if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
