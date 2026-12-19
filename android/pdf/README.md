# Poliedra PDF — Android (prima versione)

App Android separata dall'agenda (decisione PO 2026-12-07: «App separata Poliedra PDF»). Serve a far comparire il gestore PDF di Poliedron fra le scelte di **Apri con** e **Condividi** di Android: Download, File, Gmail, WhatsApp. È una WebView sull'app web `https://personal.poliedrasoft.it/pdf/` («Poliedron PDF»), non una copia del gestore.

## Cosa fa

- **Apri con → Poliedra PDF** (PDF) e **Condividi → Poliedra PDF** (PDF e foto, anche più di uno). Un PDF si apre nel gestore, mentre più file o le foto vanno nello scanner per farne un PDF solo.
- Dentro l'app funzionano anche **Apri PDF o foto** (selettore di Android), **Condividi** (foglio di condivisione di Android) e **Scarica** (Android chiede dove salvare).
- Il salvataggio nell'archivio avviene nella pagina, con l'accesso di Personal (stessa email e password; la sessione della WebView è separata da quella di Chrome).

## Sicurezza (stesse regole dell'APK agenda)

- WebView solo su `https://personal.poliedrasoft.it`. Gli indirizzi esterni si aprono fuori. Un errore SSL blocca la pagina. Niente cleartext, `file://` o `content://` nella WebView.
- Il ponte è `addWebMessageListener("PoliedraPdf")`, limitato all'origine esatta e al frame principale. Non si usa `addJavascriptInterface`.
- Nessuna credenziale nell'app nativa, nessun backup (`allowBackup=false`, regole di estrazione dati vuote), `FLAG_SECURE`.
- Il file ricevuto si legge dal `content://` solo durante l'intent, in memoria, fino a 40 MB in tutto (come `MAX_PDF_BYTES`) e 20 file. Si accettano solo PDF, JPEG, PNG, WebP e HEIC.
- Per **Condividi** il file passa da `cache/condivisi/`, condivisa con `FileProvider` (non esportato, permesso di lettura temporaneo). La cartella si svuota alla condivisione successiva e a ogni avvio.

## Build e installazione

JDK 17, Android SDK 35, Gradle 8.11.1:

```
gradle -p android/pdf :app:assembleDebug :app:lintDebug
```

La CI **Android Poliedra PDF** compila e verifica l'APK su ogni PR che tocca `android/pdf/**`. Dopo il merge su master lo pubblica come file `poliedra-pdf.apk` nella pre-release fissa `pdf-android` (pagina Releases del repository): scaricalo e aprilo direttamente. È un APK di prova firmato in debug, non la versione del Play Store. Chiave di firma fissa (PO 2026-12-15): la CI la ricava dai segreti `POLIEDRA_PDF_KEYSTORE_B64` (il file PKCS12 in base64, alias `poliedra-pdf`) e `POLIEDRA_PDF_KEYSTORE_PASSWORD`; la chiave non va mai nel repository, che è pubblico. Con la chiave fissa un APK nuovo si installa sopra il vecchio; senza segreti la CI firma in debug e serve disinstallare. La copia di riserva del file la tiene il PO fuori da GitHub.

Funziona solo dopo il rilascio della pagina web `/pdf/` (app «Poliedron PDF»).

## Prove manuali (non coperte dalla CI)

Sull'OPPO di Luca: Apri con da Download, da Gmail e da WhatsApp; Condividi con più foto; firma; Condividi verso WhatsApp; Scarica; accesso a Personal dentro l'app.

Rollback: disinstallare l'app. Nessun dato viene modificato.

## Play Store — test interno (PDF-PLAYSTORE, PO 2026-12-19)
- La CI produce anche `app-release.aab` (artefatto `poliedra-pdf-aab`), firmato con la chiave fissa che fa da **chiave di caricamento**: Google firma poi l'app con la propria chiave (Play App Signing). Per questo l'app installata dal Play Store ha una firma diversa dall'APK di GitHub, e il passaggio dall'una all'altra richiede una disinstallazione, una volta sola.
- Il versionCode è `100 + numero di esecuzione` della CI, quindi cresce sempre, come vuole Google.
- **Il primo caricamento lo fa il PO a mano** in Play Console, perché l'API non può creare l'app: Test › Test interno › Crea release › carica l'AAB scaricato dagli artefatti della CI.
- I caricamenti successivi li fa la CI da master (job `play`), solo se esiste il segreto `PLAY_SERVICE_ACCOUNT_JSON`. È la chiave JSON di un account di servizio Google Cloud invitato in Play Console con il permesso di rilasciare nei canali di test. Il segreto non va mai nel repository.
