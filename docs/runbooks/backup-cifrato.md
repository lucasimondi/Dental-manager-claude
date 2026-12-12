# Backup cifrato dello studio (BACKUP-CIFRATO, PO 2026-12-12)

Il progetto Supabase **DentalManager** è sul piano Free, che non ha backup automatici.
Ogni notte il workflow `.github/workflows/backup-cifrato.yml` fa una copia fuori da Supabase:

1. `pg_dump` (PostgreSQL 17, formato custom) degli schemi `public`, `auth` e `storage`.
2. Tutti i file dello Storage (radiografie, documenti) con `scripts/backup-storage.mjs`.
3. Un solo archivio `tar.gz` **cifrato con age** prima di lasciare il runner.
4. Caricamento su Google Drive del PO in `Backup Poliedra/studio/` con rclone.
   Le copie più vecchie di 30 giorni vengono cancellate.

Il repository è pubblico: il job stampa solo dimensioni e numeri, mai nomi, righe o contenuti.
Senza la chiave privata l'archivio è illeggibile, anche per chi ha accesso a Drive o a GitHub.

## Segreti (GitHub → Settings → Secrets and variables → Actions)

| Nome | Contenuto |
| --- | --- |
| `BACKUP_DB_URL` | Supabase → Connect → *Session pooler* URI, con la password del database |
| `BACKUP_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → chiave `service_role` / secret |
| `BACKUP_AGE_RECIPIENT` | chiave **pubblica** age (`age1…`), non è segreta |
| `BACKUP_RCLONE_CONFIG` | contenuto di `rclone.conf` con un remote chiamato `drive` (Google Drive) |

La **chiave privata** age (`AGE-SECRET-KEY-1…`) non va mai su GitHub, su Drive o nel repository.
Il PO la conserva offline in almeno due posti (chiavetta USB e gestore di password).
Persa la chiave, i backup non si possono più aprire.

## Ripristino

```sh
age -d -i poliedra-backup-chiave-privata.txt poliedra-studio-AAAA-MM-GG.tar.gz.age | tar -xzf -
# db/studio.dump  = database;   storage/<bucket>/...  = file
pg_restore --list db/studio.dump                         # verifica
pg_restore --no-owner --no-privileges -d "<URL database di destinazione>" db/studio.dump
```

Ripristinare prima su un progetto o database **di prova**, mai direttamente sulla produzione.
Il ripristino in produzione richiede l'autorizzazione esplicita del PO (vedi `docs/runbooks/rollback.md`).
I file vanno ricaricati nei bucket con gli stessi percorsi (`storage/<bucket>/<percorso>`).

## Verifica

- Actions → *Backup cifrato* → *Run workflow* per una prova a mano.
- Il log mostra: dimensione del database, numero di file dello Storage, dimensione dell'archivio, copie presenti su Drive.
- Una volta al mese: scaricare una copia e fare una prova di ripristino su un database di prova.

Rollback: disattivare o cancellare il workflow; le copie su Drive restano finché non le si elimina.
