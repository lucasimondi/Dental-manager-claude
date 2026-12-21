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
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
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
import com.google.android.gms.common.GoogleApiAvailability;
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
 * POLIEDRA-PDF-PRO fase 1: scanner documenti di Google (ML Kit, gira sul telefono: nessuna pagina esce dal
 * telefono) chiesto dalla pagina con {tipo:'scansiona'}; senza Play Services la pagina usa la sua fotocamera,
 * che qui riceve il permesso (solo video, solo l'origine fidata) e lo scatto del telefono per
 * <input capture>. Barra dell'ora e di navigazione con il fondo Pastello e icone leggibili (chiaro/scuro).
 */
public final class MainActivity extends Activity {
    static final String ORIGIN = "https://personal.poliedrasoft.it";
    static final String HOME = ORIGIN + "/pdf/";
    static final long MAX_BYTES = 40L * 1024 * 1024; // = MAX_PDF_BYTES della pagina
    static final int MAX_FILES = 20;
    static final Pattern MIME = Pattern.compile("application/pdf|image/(jpeg|png|webp|heic|heif)");
    static final int MAX_PAGINE = 30;
    static final int SCEGLI = 1, SALVA = 2, SCANSIONA = 3, SCATTA = 4, PERMESSO_VIDEO = 5, PERMESSO_SCATTO = 6;
    static final int SFONDO_CHIARO = 0xFFF6F2FD, SFONDO_SCURO = 0xFF16122A; // pastelloTutto.css: --pol-bg
    static final String FILE_AUTORITA = "it.poliedrasoft.pdf.file";

    private WebView web;
    private JavaScriptReplyProxy pagina; // la pagina /pdf/ pronta a ricevere (null durante un caricamento)
    private String inAttesa;              // file ricevuti, in attesa che la pagina sia pronta (JSON)
    private ValueCallback<Uri[]> scelta;  // <input type=file> della pagina
    private byte[] daSalvare;
    private FrameLayout radice;
    private JavaScriptReplyProxy attesaScansione; // la pagina che aspetta le pagine dello scanner Google
    private PermissionRequest attesaVideo;        // getUserMedia della pagina, in attesa del permesso Android
    private File fileScatto; private Uri uriScatto; // <input capture>: foto scattata dalla fotocamera del telefono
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
            // Fotocamera dal vivo della pagina (scanner senza Play Services): solo video, solo l'origine fidata.
            @Override public void onPermissionRequest(PermissionRequest richiesta) {
                if (!trusted(richiesta.getOrigin()) || !trusted(Uri.parse(web.getUrl() == null ? "" : web.getUrl()))) { richiesta.deny(); return; }
                for (String r : richiesta.getResources()) if (!PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) { richiesta.deny(); return; }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { richiesta.grant(new String[]{ PermissionRequest.RESOURCE_VIDEO_CAPTURE }); return; }
                if (attesaVideo != null) attesaVideo.deny();
                attesaVideo = richiesta;
                requestPermissions(new String[]{ Manifest.permission.CAMERA }, PERMESSO_VIDEO);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest richiesta) { if (richiesta == attesaVideo) attesaVideo = null; }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (scelta != null) scelta.onReceiveValue(null);
                scelta = callback;
                // <input type=file capture>: si apre la fotocamera del telefono, non l'elenco dei file.
                if (params.isCaptureEnabled()) {
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) scatta();
                    else requestPermissions(new String[]{ Manifest.permission.CAMERA }, PERMESSO_SCATTO);
                    return true;
                }
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                String[] tipi = params.getAcceptTypes();
                List<String> mime = new ArrayList<>();
                if (tipi != null) for (String t : tipi) for (String x : t.split(",")) { x = x.trim(); if (x.contains("/")) mime.add(x); }
                if (!mime.isEmpty()) i.putExtra(Intent.EXTRA_MIME_TYPES, mime.toArray(new String[0]));
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try { startActivityForResult(i, SCEGLI); } catch (Exception e) { scelta = null; callback.onReceiveValue(null); return false; }
                return true;
            }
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
                reply.postMessage(capacita());
            } else if ("scansiona".equals(tipo)) {
                scansiona(reply);
            } else if ("tema".equals(tipo)) {
                tema(m.optBoolean("scuro", false));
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
            uris.add(FileProvider.getUriForFile(this, FILE_AUTORITA, out));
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

    /* ---------- barra dell'ora e di navigazione (POLIEDRA-PDF-PRO fase 1) ---------- */
    // Fondo Pastello sotto le barre e icone scure sul chiaro (chiare sullo scuro): ora e batteria sempre leggibili.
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

    /* ---------- scanner documenti di Google (ML Kit, sul telefono) ---------- */
    private boolean playServices() {
        try { return GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(this) == ConnectionResult.SUCCESS; }
        catch (Exception e) { return false; }
    }

    private String capacita() throws Exception {
        JSONArray l = new JSONArray();
        if (playServices()) l.put("scanner_google");
        if (getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) l.put("fotocamera");
        l.put("condividi").put("salva").put("tema");
        return new JSONObject().put("tipo", "capacita").put("lista", l).toString();
    }

    private void scansiona(JavaScriptReplyProxy reply) {
        if (attesaScansione != null) rispondiScansione("{\"tipo\":\"scansione\",\"annullata\":true}");
        attesaScansione = reply;
        if (!playServices()) { rispondiScansione("{\"tipo\":\"scansione\",\"errore\":\"non_disponibile\"}"); return; }
        GmsDocumentScannerOptions opzioni = new GmsDocumentScannerOptions.Builder()
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
            .setGalleryImportAllowed(true)
            .setPageLimit(MAX_PAGINE)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG, GmsDocumentScannerOptions.RESULT_FORMAT_PDF)
            .build();
        try {
            GmsDocumentScanning.getClient(opzioni).getStartScanIntent(this)
                .addOnSuccessListener(sender -> {
                    try { startIntentSenderForResult(sender, SCANSIONA, null, 0, 0, 0); }
                    catch (IntentSender.SendIntentException e) { rispondiScansione("{\"tipo\":\"scansione\",\"errore\":\"non_disponibile\"}"); }
                })
                .addOnFailureListener(e -> rispondiScansione("{\"tipo\":\"scansione\",\"errore\":\"non_disponibile\"}"));
        } catch (Exception e) { rispondiScansione("{\"tipo\":\"scansione\",\"errore\":\"non_disponibile\"}"); }
    }

    private void rispondiScansione(String json) {
        JavaScriptReplyProxy r = attesaScansione; attesaScansione = null;
        if (r != null) try { r.postMessage(json); } catch (Exception ignored) { }
    }

    // Pagine JPEG già ritagliate e raddrizzate da Google, lette in memoria e poi cancellate dalla cache.
    private void scansionata(Intent data) {
        GmsDocumentScanningResult esito = GmsDocumentScanningResult.fromActivityResultIntent(data);
        List<Uri> pagine = new ArrayList<>();
        if (esito != null && esito.getPages() != null) for (GmsDocumentScanningResult.Page p : esito.getPages()) pagine.add(p.getImageUri());
        Uri pdf = esito != null && esito.getPdf() != null ? esito.getPdf().getUri() : null;
        new Thread(() -> {
            String json;
            try {
                JSONArray files = new JSONArray(); long totale = 0; int n = 0;
                for (Uri u : pagine) {
                    if (++n > MAX_PAGINE) break;
                    byte[] b = leggiTutto(u, MAX_BYTES - totale);
                    totale += b.length;
                    files.put(new JSONObject().put("nome", String.format(java.util.Locale.ROOT, "Scansione %02d.jpg", n)).put("mime", "image/jpeg").put("dati", Base64.encodeToString(b, Base64.NO_WRAP)));
                }
                json = files.length() == 0 ? "{\"tipo\":\"scansione\",\"annullata\":true}" : new JSONObject().put("tipo", "scansione").put("files", files).toString();
            } catch (Exception e) {
                json = "{\"tipo\":\"scansione\",\"errore\":\"Pagine troppo grandi (massimo 40 MB).\"}";
            }
            for (Uri u : pagine) cancella(u);
            if (pdf != null) cancella(pdf);
            final String messaggio = json;
            main.post(() -> rispondiScansione(messaggio));
        }).start();
    }

    private byte[] leggiTutto(Uri u, long massimo) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        try (InputStream in = getContentResolver().openInputStream(u)) {
            if (in == null) throw new Exception("non leggibile");
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) { if (b.size() + n > massimo) throw new Exception("troppo grande"); b.write(buf, 0, n); }
        }
        return b.toByteArray();
    }

    private void cancella(Uri u) {
        try { if ("file".equals(u.getScheme()) && u.getPath() != null) new File(u.getPath()).delete(); } catch (Exception ignored) { }
    }

    /* ---------- <input capture>: fotocamera del telefono ---------- */
    private void scatta() {
        try {
            File cartella = new File(getCacheDir(), "scatti"); cartella.mkdirs();
            fileScatto = new File(cartella, "scatto-" + System.currentTimeMillis() + ".jpg");
            uriScatto = FileProvider.getUriForFile(this, FILE_AUTORITA, fileScatto);
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uriScatto);
            i.setClipData(ClipData.newRawUri("", uriScatto));
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(i, SCATTA);
        } catch (Exception e) {
            fileScatto = null; uriScatto = null;
            if (scelta != null) { scelta.onReceiveValue(null); scelta = null; }
            Toast.makeText(this, "Fotocamera non disponibile", Toast.LENGTH_SHORT).show();
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] permessi, int[] esiti) {
        super.onRequestPermissionsResult(code, permessi, esiti);
        boolean ok = esiti.length > 0 && esiti[0] == PackageManager.PERMISSION_GRANTED;
        if (code == PERMESSO_VIDEO && attesaVideo != null) {
            if (ok) attesaVideo.grant(new String[]{ PermissionRequest.RESOURCE_VIDEO_CAPTURE }); else attesaVideo.deny();
            attesaVideo = null;
        } else if (code == PERMESSO_SCATTO && scelta != null) {
            if (ok) scatta(); else { scelta.onReceiveValue(null); scelta = null; }
        }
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
            Uri u = uriScatto; File f = fileScatto; uriScatto = null; fileScatto = null;
            Uri[] scattata = result == RESULT_OK && f != null && f.length() > 0 ? new Uri[]{ u } : null;
            if (scelta != null) { scelta.onReceiveValue(scattata); scelta = null; }
        } else if (code == SCANSIONA) {
            if (result == RESULT_OK && data != null) scansionata(data);
            else rispondiScansione("{\"tipo\":\"scansione\",\"annullata\":true}");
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
    @Override protected void onDestroy() { if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
