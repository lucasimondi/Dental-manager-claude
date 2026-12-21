# Poliedra PDF — Android (prima versione)

App Android separata dall'agenda (decisione PO 2026-12-07: «App separata Poliedra PDF»). Serve a far comparire il gestore PDF di Poliedron fra le scelte di **Apri con** e **Condividi** di Android: Download, File, Gmail, WhatsApp. È una WebView sull'app web `https://personal.poliedrasoft.it/pdf/` («Poliedron PDF»), non una copia del gestore.

## Cosa fa

- **Apri con → Poliedra PDF** (PDF) e **Condividi → Poliedra PDF** (PDF e foto, anche più di uno). Un PDF si apre nel gestore, mentre più file o le foto vanno nello scanner per farne un PDF solo.
- Dentro l'app funzionano anche **Apri PDF o foto** (selettore di Android), **Condividi** (foglio di condivisione di Android) e **Scarica** (Android chiede dove salvare).
- Il salvataggio nell'archivio avviene nella pagina, con l'accesso di Personal (stessa email e password; la sessione della WebView è separata da quella di Chrome).
- **Scanner di documenti Google** (0.1.3, PDF-PRO fase 1): «Scansiona» nella Home PDF, lo scanner della Home di Scan e «Scatta» nello scanner aprono lo scanner di Google (ML Kit, modulo di Google Play Services che gira sul telefono: bordi, ritaglio, filtri, fino a 30 pagine, anche dalla galleria). Le pagine tornano alla pagina come JPEG già ritagliati (niente prospettiva rifatta) e diventano un PDF come prima. Senza Play Services, o se il modulo non è disponibile, si usa la fotocamera della pagina.
- **OCR e codici di Google** (0.1.4, PDF-PRO fase 2): «Testo ricercabile (OCR)», «Estrai testo» e il gestore PDF leggono il testo con ML Kit (latino, sul telefono) invece di Tesseract; il testo invisibile va nel PDF come prima. Dopo ogni scansione Google l'OCR propone il titolo del file (prima riga, data, importo): si accetta con **Usa**, non rinomina mai da solo. **Leggi codice pagoPA o QR bonifico** legge il QR o il DataMatrix dell'avviso pagoPA (o il QR SEPA di un bonifico) e precompila nome, importo e scadenza nel foglio **Archivia**, con «Aggiungi ai pagamenti da fare» (solo promemoria: nessun pagamento parte dall'app). Senza Play Services resta Tesseract e il pulsante del codice non compare. Il manifest chiede a Play Store di scaricare subito i moduli `ocr` e `barcode_ui`.
- **Gestore PDF pro** (PDF-PRO fase 3, solo web, nessun APK nuovo): un solo pdf.js 6 (Apache-2.0) e pdf-lib (MIT), niente PDFium né MuPDF. Ricerca con conteggio e ‹ ›; **Evidenzia**, **Penna**, **Testo**, **Nota** (commento PDF vero); **Oscura** e «Oscura tutti» dalla ricerca: oscuramento vero, la pagina viene ricostruita senza il contenuto coperto e il file salvato viene riletto per verificare che quel testo non sia più estraibile; **Comprimi** a tre livelli (Leggera e Forte alleggeriscono solo le immagini e lasciano testo e campi; Massima rende le pagine immagini, come prima). Tutto sul telefono.
- **Fotocamera della pagina** (ripiego): l'app chiede il permesso Fotocamera di Android e lo concede alla pagina solo per la videocamera (`VIDEO_CAPTURE`, mai il microfono) e solo a `https://personal.poliedrasoft.it`. Un `<input capture>` apre la fotocamera di Android; la foto passa da `cache/scatti/` (FileProvider), svuotata a ogni avvio.

- **Barra dell'ora leggibile** (0.1.5): fondo lavanda (#F6F2FD) sotto ora e batteria con icone scure; con il telefono in tema scuro fondo #16122A e icone chiare (la pagina manda `{tipo:'tema', scuro}` e l'app colora le barre). Dentro l'APK la pagina non aggiunge di nuovo il margine della barra (`body.pp-apk`, niente `viewport-fit=cover`).

## Sicurezza (stesse regole dell'APK agenda)

- WebView solo su `https://personal.poliedrasoft.it`. Gli indirizzi esterni si aprono fuori. Un errore SSL blocca la pagina. Niente cleartext, `file://` o `content://` nella WebView.
- Il ponte è `addWebMessageListener("PoliedraPdf")`, limitato all'origine esatta e al frame principale. Non si usa `addJavascriptInterface`. Messaggi: `pronto`, `condividi`, `salva`, `capacita` (risposta `{tipo:'capacita', elenco:['scanner_google']}` se ci sono i Play Services) e `scansiona` (risposta `{tipo:'scansione', files}` con le pagine JPEG, oppure `annullata:true`, oppure `errore:'non_disponibile'|'troppo_grande'|'occupato'`; massimo 40 MB e 30 pagine), `ocr` (`{tipo:'ocr', id, pagine:[{dati}]}` → blocchi, righe e parole con riquadri `[x0,y0,x1,y1]` in pixel dell'immagine) e `codice` (`{tipo:'codice', id}` → `valore` e `formato`, oppure `annullata`). Capacità: `scanner_google`, `ocr_google`, `codice_google`.
- Permessi: `INTERNET` e `CAMERA` (con `android.hardware.camera` non obbligatorio). Nessun permesso di archivio o posizione.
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

### 0.1.5 — barra dell'ora
- Ora, batteria e icone di navigazione scure su lavanda; la pagina parte subito sotto l'ora, senza fascia vuota.
- Tema scuro del telefono: barre scure con icone chiare, pagina scura; cambiando tema ad app aperta le barre seguono.

Sull'OPPO di Luca: Apri con da Download, da Gmail e da WhatsApp; Condividi con più foto; firma; Condividi verso WhatsApp; Scarica; accesso a Personal dentro l'app.

### 0.1.3 — scanner Google e fotocamera (PDF-PRO fase 1)

Installa sopra la 0.1.2 (stessa chiave, non serve disinstallare), poi:

1. Home PDF → **Scansiona**: si apre lo scanner di Google (la prima volta Android può scaricare il modulo: serve Internet per qualche secondo). Scansiona 2–3 fogli, tocca **Salva/Fine**: si apre lo Scanner di Poliedron con le pagine già ritagliate, senza la scritta «Raddrizzata». Prova **Archivia il PDF** e **WhatsApp**.
2. Di nuovo **Scansiona** e poi la ✕ dello scanner Google: si resta sulla Home, nessun errore.
3. Nello scanner Google tocca l'icona galleria e importa una foto dall'album: arriva come pagina.
4. Scanner di Poliedron → **Scatta** → si apre di nuovo lo scanner Google; le nuove pagine si aggiungono in fondo.
5. Scansiona circa 25–30 pagine: arrivano tutte (oltre 40 MB compare «Le pagine scansionate superano 40 MB»).
6. Fotocamera di Android per `<input capture>`: Home PDF → **Estrai testo** → **Scatta**: la prima volta Android chiede il permesso Fotocamera. **Consenti** → si apre la fotocamera del telefono (prima si apriva la scelta dei documenti); scatta e conferma: la foto arriva nella pagina. Ripeti dallo Scanner di Poliedron con **Foto** (deve aprirsi la galleria, non la fotocamera).
7. Permesso negato: Impostazioni Android → App → Poliedra PDF → Autorizzazioni → Fotocamera → **Non consentire**; ripeti il punto 6: invece della fotocamera si apre la scelta dei file, senza blocchi. Rimetti **Consenti** alla fine.
8. Lo scanner dal vivo di Poliedron (anteprima con il contorno del foglio) dentro l'app compare solo sui telefoni senza Google Play Services: sull'OPPO non si vede, è coperto dai test automatici.

### 0.1.4 — OCR e codici di Google (PDF-PRO fase 2)

1. Home PDF → **Scansiona** una bolletta: nello Scanner sotto «Nome» compare **Titolo proposto** (es. «ENEL … - 12-03-2026 - 84,50 euro»). Il nome resta vuoto finché non tocchi **Usa**; la ✕ lo ignora.
2. **Leggi codice pagoPA o QR bonifico** → inquadra il QR (o il DataMatrix del bollettino) di un avviso pagoPA: compare «Avviso pagoPA · importo · scadenza» e il nome si riempie se era vuoto. **Archivia il PDF**: nel foglio ci sono importo e scadenza da controllare e «Aggiungi ai pagamenti da fare»; dopo l'archiviazione il promemoria è in Conti. Nessun pagamento parte.
3. Prova anche un QR di bonifico (fattura con «paga con QR»), se ne hai uno.
4. Scanner con **Testo ricercabile (OCR)** acceso → Archivia/Scarica il PDF e cerca una parola nel PDF con un altro lettore: si trova. Più veloce di prima (niente download di circa 5 MB).
5. Home PDF → **Estrai testo** su una foto: il testo arriva subito.

### Gestore PDF pro (PDF-PRO fase 3, solo web)

Nessun APK nuovo: l'app apre la pagina web, quindi la fase 3 arriva da sola dopo il merge (basta riaprire l'app). Un solo pdf.js (6) per tutta l'app; decoder e font vengono dal nostro sito e restano in cache: tutto succede sul telefono.

1. Apri un PDF con testo (una bolletta o un referto finto) → **⌕**, scrivi una parola: vedi «1 di N»; **‹ ›** scorrono i risultati.
2. Nella stessa barra **Oscura tutti** → ogni occorrenza ha un riquadro nero. Aggiungine uno a mano con **Oscura** (trascinalo, ↘ per la misura). Tocca **Applica oscuramento** → conferma: compare «Verificato: il testo coperto non si può più copiare né cercare».
3. **Salva / Invia** → **Condividi** su WhatsApp o Drive, poi apri il file con un altro lettore (Adobe o Drive): cerca la parola oscurata, non si trova; il resto del testo si cerca ancora. Le pagine oscurate diventano immagine (collegamenti e campi di quelle pagine spariscono).
4. **Nota** → scrivi «prova» → **Aggiungi nota**; trascinala, toccala per modificarla. Salva e apri in Adobe: c'è il fumetto del commento con il testo.
5. **Evidenzia**: trascina il dito su una riga di testo → giallo. **Penna** (era «Disegno»): scrivi a mano. Salva: si vedono in Adobe come annotazioni.
6. **Comprimi** → **Leggera** su un PDF con foto (es. una scansione fatta da Scan senza OCR, o un PDF con immagini): il peso scende e il testo resta selezionabile; **Massima** è la compressione di prima (pagine come immagini).
7. Apri un PDF scansionato vecchio o «strano» (JPEG 2000, fax): si vede come prima.

### Ordine consigliato con una sola installazione

Installa la 0.1.4 dalla release `pdf-android` dopo il merge, poi: 0.1.3 punti 1–7, 0.1.4 punti 1–5, gestore PDF pro punti 1–7.

Rollback: disinstallare l'app. Nessun dato viene modificato.
