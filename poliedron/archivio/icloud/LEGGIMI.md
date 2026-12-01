# Importare iCloud (posta e foto) nell'Archivio personale

Importazione da fare una volta, dal PC Windows. Su iCloud non si sposta, segna o cancella niente.

## 0. Una volta sola

1. **Python**: installa «Python 3.12» dal Microsoft Store, poi apri *Terminale* (o *Prompt dei comandi*) e scrivi:
   ```
   python -m pip install requests icloudpd
   ```
2. **Questo programma**: scarica `icloud_import.py` (da questa cartella del repository) in `C:\iCloud`.
3. **Password per app di iCloud** (serve per la posta, non è la password Apple): su
   account.apple.com → Accesso e sicurezza → Password specifiche per app → crea «Poliedra».
   Tienila a portata: il programma la chiede e non la salva.
4. **Login di Personal**:
   ```
   cd C:\iCloud
   python icloud_import.py accedi
   ```
   Email e password sono quelle dell'app Personal.

## 1. Posta iCloud

```
python icloud_import.py posta --max 50
```
Prova su 50 messaggi; se va bene, senza `--max`:
```
python icloud_import.py posta
```
Legge tutte le cartelle tranne Indesiderata, Cestino e Bozze, e manda gli allegati all'archivio,
con le stesse regole di Gmail: niente doppioni, documenti dei pazienti in «Clinico pazienti» senza analisi.

## 2. Foto e video iCloud

Prima si scaricano sul PC con icloudpd (chiede il codice di verifica Apple sul telefono o via SMS):
```
icloudpd --directory C:\iCloudFoto --username TUO_INDIRIZZO@icloud.com --skip-live-photos
```
Se è attiva la «Protezione avanzata dei dati», prima attiva «Accedi ai dati di iCloud sul web» nelle
impostazioni di iCloud. Serve spazio sul disco quanto la libreria.

Poi si mandano all'archivio:
```
python icloud_import.py foto C:\iCloudFoto --max 20
python icloud_import.py foto C:\iCloudFoto
```
Finiscono su Drive in `Archivio personale/Foto e video/<anno>`, con rilevanza bassa (nascoste nella
vista normale dell'app). Le foto non vanno mai a un modello.

## Da sapere

- Si può interrompere (Ctrl+C) e rilanciare: riparte da dove era arrivato.
- Google limita le chiamate dello script al giorno: con molte foto, quando compare «quota giornaliera»
  rilancia il giorno dopo.
- `python icloud_import.py stato` mostra quanto è stato importato e i file non riusciti.
- A lavoro finito: `python icloud_import.py esci`, poi revoca la password per app su account.apple.com.
  La cartella `C:\iCloudFoto` la puoi cancellare tu quando hai controllato l'archivio.
