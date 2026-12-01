#!/usr/bin/env python3
"""Importazione una tantum da iCloud (posta e foto) nell'Archivio personale.

Gira sul PC di Luca (Windows, macOS o Linux, Python 3.9+, solo la libreria `requests`).

    python icloud_import.py accedi            login di Personal (email e password dell'app)
    python icloud_import.py posta             allegati della posta iCloud (IMAP, sola lettura)
    python icloud_import.py foto C:\\iCloudFoto  foto e video già scaricati da iCloud in quella cartella
    python icloud_import.py stato             quanto è stato importato
    python icloud_import.py esci              dimentica il login su questo PC

Regole (poliedron/archivio/CLAUDE.md):
- Su iCloud non si sposta, segna o cancella nulla: la cartella IMAP si apre in sola lettura e i
  messaggi si leggono con BODY.PEEK (non diventano «letti»).
- La password per app di iCloud si chiede ogni volta (o dalla variabile ICLOUD_PASSWORD_APP) e non
  viene mai salvata. Il login di Personal resta solo su questo PC, nella cartella dell'utente.
- Il programma non parla con nessun modello: decide tutto lo script di Apps Script (clinici mai a un
  modello, foto e video mai a un modello).
"""
from __future__ import annotations

import argparse
import base64
import email
import email.policy
import email.utils
import getpass
import hashlib
import imaplib
import json
import mimetypes
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

try:
    import requests
except ImportError:  # pragma: no cover
    sys.exit("Manca la libreria requests: esegui  python -m pip install requests")

# Valori pubblici (gli stessi dell'app Personal): nessuna chiave segreta.
SUPABASE_URL = "https://tkcwvjzjkfhcuebrjvsp.supabase.co"
SUPABASE_PUBBLICA = "sb_publishable_oJeCgTR2TiLKJmC9L_kiFA_mL4hb48f"
WEBAPP_URL = os.environ.get(
    "ARCHIVIO_WEBAPP_URL",
    "https://script.google.com/macros/s/AKfycbzQf7Hb8R4zBC8xAa3N-BH6GnScWO__a_kQgZ6uMHhFGLr4rsVYupyLBfpxJHlmIwSUDw/exec",
)
IMAP_HOST = "imap.mail.me.com"

CARTELLA_DATI = Path(os.environ.get("APPDATA") or Path.home() / ".config") / "poliedra-icloud"
FILE_SESSIONE = CARTELLA_DATI / "sessione.json"
FILE_STATO = CARTELLA_DATI / "stato.json"

DENTRO_MAX = 12 * 1024 * 1024        # file più piccoli: dentro la richiesta; più grandi: caricamento a riprese
LOTTO_MAX_BYTE = 24 * 1024 * 1024    # byte (prima del base64) per richiesta allo script
LOTTO_MAX_VOCI = 20
PEZZO = 8 * 1024 * 1024              # multiplo di 256 KB, richiesto da Drive
IMMAGINE_MIN_BYTE = 40 * 1024        # come CONFIG.IMMAGINE_MIN_BYTE: sotto sono loghi e firme
FILE_DA_IGNORARE = re.compile(r"^(image\d{3}\.(png|jpe?g|gif)|smime\.p7s|signature\.asc|.*\.ics|.*\.vcf)$", re.I)
CARTELLE_ESCLUSE_FLAG = {"\\junk", "\\trash", "\\drafts", "\\noselect"}
CARTELLE_ESCLUSE_NOME = {"junk", "deleted messages", "drafts", "bozze", "cestino", "posta indesiderata", "spam", "trash"}
ESTENSIONI_FOTO = {".jpg", ".jpeg", ".heic", ".heif", ".png", ".gif", ".webp", ".tif", ".tiff", ".dng",
                   ".mov", ".mp4", ".m4v", ".avi", ".3gp"}
MIME_EXTRA = {".heic": "image/heic", ".heif": "image/heif", ".dng": "image/x-adobe-dng",
              ".mov": "video/quicktime", ".m4v": "video/x-m4v", ".3gp": "video/3gpp"}


class QuotaFinita(Exception):
    pass


# ---------------------------------------------------------------- stato locale

def leggi_json(percorso: Path, predefinito):
    try:
        return json.loads(percorso.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return predefinito


def scrivi_json(percorso: Path, dati) -> None:
    CARTELLA_DATI.mkdir(parents=True, exist_ok=True)
    tmp = percorso.with_suffix(".tmp")
    tmp.write_text(json.dumps(dati, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, percorso)


class Stato:
    """Cosa è già stato fatto: si può interrompere e riprendere quando si vuole."""

    def __init__(self):
        d = leggi_json(FILE_STATO, {})
        self.fatti: set[str] = set(d.get("fatti", []))
        self.caricati: dict[str, str] = d.get("caricati", {})   # sha256 -> id Drive già caricato, da registrare
        self.errori: dict[str, str] = d.get("errori", {})
        self.conteggi: dict[str, int] = d.get("conteggi", {})
        self._ultimo = time.time()

    def conta(self, chiave: str, n: int = 1) -> None:
        self.conteggi[chiave] = self.conteggi.get(chiave, 0) + n

    def salva(self, subito: bool = True) -> None:
        if not subito and time.time() - self._ultimo < 10:
            return
        scrivi_json(FILE_STATO, {"fatti": sorted(self.fatti), "caricati": self.caricati,
                                 "errori": self.errori, "conteggi": self.conteggi})
        self._ultimo = time.time()


# ---------------------------------------------------------------- login di Personal

class Sessione:
    def __init__(self):
        self.dati = leggi_json(FILE_SESSIONE, None)
        if not self.dati:
            sys.exit("Prima esegui:  python icloud_import.py accedi")

    @staticmethod
    def accedi() -> None:
        utente = input("Email di Personal: ").strip()
        password = getpass.getpass("Password di Personal (non si vede mentre scrivi): ")
        r = requests.post(f"{SUPABASE_URL}/auth/v1/token?grant_type=password",
                          headers={"apikey": SUPABASE_PUBBLICA}, json={"email": utente, "password": password}, timeout=30)
        if r.status_code != 200:
            sys.exit("Accesso non riuscito: controlla email e password di Personal.")
        Sessione._salva(r.json())
        print("Accesso fatto. Il login resta solo su questo PC, in", FILE_SESSIONE)

    @staticmethod
    def _salva(j) -> None:
        scrivi_json(FILE_SESSIONE, {"access_token": j["access_token"], "refresh_token": j["refresh_token"],
                                    "scade": time.time() + int(j.get("expires_in", 3600))})

    def token(self) -> str:
        if time.time() > self.dati["scade"] - 300:
            r = requests.post(f"{SUPABASE_URL}/auth/v1/token?grant_type=refresh_token",
                              headers={"apikey": SUPABASE_PUBBLICA},
                              json={"refresh_token": self.dati["refresh_token"]}, timeout=30)
            if r.status_code != 200:
                sys.exit("Il login è scaduto: esegui di nuovo  python icloud_import.py accedi")
            Sessione._salva(r.json())
            self.dati = leggi_json(FILE_SESSIONE, None)
        return self.dati["access_token"]


# ---------------------------------------------------------------- archivio (Supabase e script)

class Archivio:
    def __init__(self, sessione: Sessione):
        self.s = sessione

    def gia_presenti(self, hashes: list[str]) -> set[str]:
        """Doppioni chiesti direttamente all'archivio (lettura col login di Luca): niente quota dello script."""
        trovati: set[str] = set()
        for i in range(0, len(hashes), 80):
            parte = hashes[i:i + 80]
            r = requests.get(f"{SUPABASE_URL}/rest/v1/documenti",
                             params={"select": "hash_sha256", "hash_sha256": "in.(" + ",".join(parte) + ")"},
                             headers={"apikey": SUPABASE_PUBBLICA, "Authorization": "Bearer " + self.s.token()},
                             timeout=60)
            r.raise_for_status()
            trovati.update(x["hash_sha256"] for x in r.json())
        return trovati

    def script(self, corpo: dict) -> dict:
        corpo = dict(corpo, token=self.s.token())
        for tentativo in range(5):
            try:
                r = requests.post(WEBAPP_URL, data=json.dumps(corpo), headers={"Content-Type": "text/plain"}, timeout=400)
                j = r.json()
            except (requests.RequestException, ValueError) as e:
                attesa = 15 * (tentativo + 1)
                print(f"  rete o script non raggiungibile ({e.__class__.__name__}), riprovo tra {attesa} s")
                time.sleep(attesa)
                continue
            testo = json.dumps(j)
            if re.search(r"too many times|troppe volte", testo, re.I):
                raise QuotaFinita()
            if not j.get("ok") and "da aggiornare" in testo.lower():
                sys.exit("Lo script di Apps Script non ha ancora le azioni iCloud: va pubblicata la versione nuova.")
            if not j.get("ok") and "non autorizzato" in testo.lower():
                sys.exit("Lo script non riconosce il login: esegui  python icloud_import.py accedi")
            return j
        raise RuntimeError("Lo script non risponde: riprova più tardi.")

    def carica_grande(self, percorso_o_byte, nome: str, mime: str, sha: str, dimensione: int) -> str | None:
        """Caricamento a riprese su Drive. Restituisce l'id del file, None se era già in archivio."""
        j = self.script({"azione": "icloud_sessione", "sha256": sha, "nome": nome, "mime": mime, "dimensione": dimensione})
        if j.get("duplicato"):
            return None
        if not j.get("ok"):
            raise RuntimeError(j.get("errore") or "sessione di caricamento non aperta")
        url = j["upload_url"]
        inizio = 0
        errori = 0
        while True:
            fine = min(inizio + PEZZO, dimensione) - 1
            pezzo = leggi_pezzo(percorso_o_byte, inizio, fine - inizio + 1)
            try:
                r = requests.put(url, data=pezzo, timeout=600,
                                 headers={"Content-Length": str(len(pezzo)),
                                          "Content-Range": f"bytes {inizio}-{fine}/{dimensione}"})
            except requests.RequestException:
                r = None
            if r is not None and r.status_code in (200, 201):
                return r.json()["id"]
            if r is not None and r.status_code == 308:
                rng = r.headers.get("Range")
                inizio = int(rng.split("-")[1]) + 1 if rng else 0
                errori = 0
                print(f"    {nome}: {inizio * 100 // dimensione}%", end="\r")
                continue
            errori += 1
            if errori > 5:
                raise RuntimeError(f"caricamento interrotto ({r.status_code if r is not None else 'rete'})")
            time.sleep(10 * errori)
            # Chiede a Drive fin dove è arrivato e riparte da lì.
            try:
                q = requests.put(url, headers={"Content-Range": f"bytes */{dimensione}", "Content-Length": "0"}, timeout=60)
                if q.status_code in (200, 201):
                    return q.json()["id"]
                rng = q.headers.get("Range")
                inizio = int(rng.split("-")[1]) + 1 if rng else 0
            except requests.RequestException:
                pass


def leggi_pezzo(sorgente, inizio: int, quanti: int) -> bytes:
    if isinstance(sorgente, (bytes, bytearray)):
        return bytes(sorgente[inizio:inizio + quanti])
    with open(sorgente, "rb") as f:
        f.seek(inizio)
        return f.read(quanti)


def impronte(sorgente) -> tuple[str, str]:
    sha, md5 = hashlib.sha256(), hashlib.md5()
    if isinstance(sorgente, (bytes, bytearray)):
        sha.update(sorgente)
        md5.update(sorgente)
    else:
        with open(sorgente, "rb") as f:
            for blocco in iter(lambda: f.read(1024 * 1024), b""):
                sha.update(blocco)
                md5.update(blocco)
    return sha.hexdigest(), md5.hexdigest()


# ---------------------------------------------------------------- invio di un gruppo di file

def invia(archivio: Archivio, stato: Stato, voci: list[dict]) -> set[str]:
    """voci: {chiave, sorgente (byte o percorso), nome, mime, dimensione, tipo, data?, email?}.
    Restituisce le chiavi finite (importate, doppioni o errori definitivi); le altre si riprovano."""
    finite: set[str] = set()
    presenti = archivio.gia_presenti([v["sha256"] for v in voci])
    pronte = []
    for v in voci:
        if v["sha256"] in presenti:
            stato.conta("doppioni")
            finite.add(v["chiave"])
            continue
        if v["dimensione"] > DENTRO_MAX:
            drive_id = stato.caricati.get(v["sha256"])
            if not drive_id:
                drive_id = archivio.carica_grande(v["sorgente"], v["nome"], v["mime"], v["sha256"], v["dimensione"])
                if drive_id is None:
                    stato.conta("doppioni")
                    finite.add(v["chiave"])
                    continue
                stato.caricati[v["sha256"]] = drive_id
                stato.salva()
            v["drive_file_id"] = drive_id
        pronte.append(v)

    gruppo, byte_gruppo = [], 0
    for v in pronte + [None]:
        peso = 0 if v is None or "drive_file_id" in v else v["dimensione"]
        if gruppo and (v is None or len(gruppo) >= LOTTO_MAX_VOCI or byte_gruppo + peso > LOTTO_MAX_BYTE):
            finite |= registra(archivio, stato, gruppo)
            gruppo, byte_gruppo = [], 0
        if v is not None:
            gruppo.append(v)
            byte_gruppo += peso
    return finite


def registra(archivio: Archivio, stato: Stato, gruppo: list[dict]) -> set[str]:
    richiesta = []
    for v in gruppo:
        r = {k: v[k] for k in ("tipo", "nome", "mime", "sha256") if k in v}
        for k in ("data", "album", "email", "md5", "drive_file_id"):
            if v.get(k):
                r[k] = v[k]
        if "drive_file_id" not in v:
            r["dati"] = base64.b64encode(leggi_pezzo(v["sorgente"], 0, v["dimensione"])).decode("ascii")
        richiesta.append(r)
    j = archivio.script({"azione": "icloud_registra", "voci": richiesta})
    if not j.get("ok"):
        raise RuntimeError(j.get("errore") or "registrazione non riuscita")
    finite: set[str] = set()
    for v, e in zip(gruppo, j.get("esiti", [])):
        if e.get("ok"):
            finite.add(v["chiave"])
            stato.caricati.pop(v["sha256"], None)
            stato.conta("doppioni" if e.get("duplicato") else ("foto importate" if v["tipo"] == "foto" else "allegati importati"))
            if not e.get("duplicato"):
                print(f"  + {e.get('titolo') or v['nome']}  [{e.get('fascicolo')}]")
        elif e.get("riprova"):
            print(f"  ! {v['nome']}: {e.get('errore')} (riprovo al prossimo avvio)")
        else:
            stato.errori[v["chiave"]] = str(e.get("errore"))
            finite.add(v["chiave"])
            print(f"  x {v['nome']}: {e.get('errore')}")
    stato.salva()
    return finite


# ---------------------------------------------------------------- posta iCloud

def cartelle_imap(m: imaplib.IMAP4_SSL) -> list[str]:
    tipo, righe = m.list()
    nomi = []
    for riga in righe or []:
        s = riga.decode("utf-8", "replace") if isinstance(riga, bytes) else str(riga)
        x = re.match(r'\((?P<flag>[^)]*)\) (?:"[^"]*"|NIL) (?P<nome>.+)$', s)
        if not x:
            continue
        flag = {f.lower() for f in x.group("flag").split()}
        nome = x.group("nome").strip().strip('"')
        if flag & CARTELLE_ESCLUSE_FLAG or nome.lower() in CARTELLE_ESCLUSE_NOME:
            continue
        nomi.append(nome)
    # Prima la posta in arrivo, poi le altre (inviata e archivi compresi).
    return sorted(nomi, key=lambda n: (n.upper() != "INBOX", n.lower()))


def testo_email(msg) -> str:
    try:
        corpo = msg.get_body(preferencelist=("plain", "html"))
        testo = corpo.get_content() if corpo else ""
        if corpo is not None and corpo.get_content_type() == "text/html":
            testo = re.sub(r"<[^>]+>", " ", re.sub(r"(?is)<(script|style).*?</\1>", " ", testo))
        return re.sub(r"[ \t]+", " ", re.sub(r"\s*\n\s*", "\n", testo)).strip()[:40000]
    except Exception:  # noqa: BLE001 - email malformate: si importa comunque l'allegato
        return ""


def allegati(msg):
    for parte in msg.walk():
        if parte.is_multipart():
            continue
        nome = parte.get_filename()
        if not nome and parte.get_content_disposition() != "attachment":
            continue
        dati = parte.get_payload(decode=True)
        if not dati:
            continue
        nome = (nome or "allegato").strip().replace("\r", "").replace("\n", "")
        mime = parte.get_content_type().lower()
        if FILE_DA_IGNORARE.match(nome):
            continue
        if mime.startswith("image/") and len(dati) < IMMAGINE_MIN_BYTE:
            continue
        yield nome, mime, dati


def comando_posta(args) -> None:
    archivio, stato = Archivio(Sessione()), Stato()
    utente = args.utente or input("Indirizzo iCloud (es. nome@icloud.com): ").strip()
    password = os.environ.get("ICLOUD_PASSWORD_APP") or getpass.getpass(
        "Password per app di iCloud (account.apple.com > Accesso e sicurezza > Password per app): ")
    m = imaplib.IMAP4_SSL(IMAP_HOST, 993)
    try:
        m.login(utente, password.strip())
    except imaplib.IMAP4.error:
        sys.exit("iCloud ha rifiutato l'accesso: serve una password per app (non la password Apple).")
    letti = 0
    try:
        for cartella in cartelle_imap(m):
            tipo, _ = m.select('"' + cartella.replace('"', '\\"') + '"', readonly=True)
            if tipo != "OK":
                continue
            validita = (m.response("UIDVALIDITY")[1] or [b"0"])[0]
            validita = validita.decode() if isinstance(validita, bytes) else str(validita)
            tipo, dati = m.uid("search", None, "ALL")
            uids = [u.decode() for u in (dati[0] or b"").split()]
            da_fare = [u for u in uids if f"posta|{cartella}|{validita}|{u}" not in stato.fatti
                       and f"posta|{cartella}|{validita}|{u}" not in stato.errori]
            print(f"\n{cartella}: {len(uids)} messaggi, {len(da_fare)} da guardare")
            for uid in da_fare:
                if args.max and letti >= args.max:
                    print(f"\nFermo dopo {args.max} messaggi (--max). Rilancia per continuare.")
                    return
                chiave = f"posta|{cartella}|{validita}|{uid}"
                tipo, dati = m.uid("fetch", uid, "(BODY.PEEK[])")   # PEEK: il messaggio non diventa «letto»
                grezzo = next((x[1] for x in dati or [] if isinstance(x, tuple)), None)
                letti += 1
                if not grezzo:
                    stato.errori[chiave] = "messaggio non leggibile"
                    continue
                msg = email.message_from_bytes(grezzo, policy=email.policy.default)
                trovati = list(allegati(msg))
                if trovati:
                    try:
                        data = email.utils.parsedate_to_datetime(str(msg["date"])).isoformat()
                    except (TypeError, ValueError):
                        data = datetime.now(timezone.utc).isoformat()
                    info = {"oggetto": str(msg["subject"] or ""), "mittente": str(msg["from"] or ""),
                            "destinatari": ", ".join(str(x) for x in (msg["to"], msg["cc"]) if x),
                            "data": data, "message_id": str(msg["message-id"] or "").strip("<> ") or None,
                            "corpo": testo_email(msg), "cartella": cartella}
                    voci = []
                    for i, (nome, mime, byte) in enumerate(trovati):
                        sha, md5 = impronte(byte)
                        voci.append({"chiave": f"{chiave}|{i}", "sorgente": byte, "nome": nome, "mime": mime,
                                     "dimensione": len(byte), "sha256": sha, "md5": md5, "tipo": "email", "email": info})
                    print(f"[{data[:10]}] {info['oggetto'][:70]} ({len(voci)} allegati)")
                    finite = invia(archivio, stato, voci)
                    if len(finite) < len(voci):
                        continue   # qualcosa da riprovare: il messaggio resta da fare
                stato.fatti.add(chiave)
                stato.conta("email guardate")
                stato.salva(subito=False)
    except QuotaFinita:
        print("\nGoogle ha finito la quota giornaliera dello script: rilancia domani, riparte da dove si è fermato.")
    finally:
        stato.salva()
        try:
            m.logout()
        except Exception:  # noqa: BLE001
            pass
    riepilogo(stato)


# ---------------------------------------------------------------- foto iCloud (cartella già scaricata)

def comando_foto(args) -> None:
    radice = Path(args.cartella).expanduser()
    if not radice.is_dir():
        sys.exit(f"Cartella non trovata: {radice}")
    archivio, stato = Archivio(Sessione()), Stato()
    files = [p for p in radice.rglob("*") if p.is_file() and p.suffix.lower() in ESTENSIONI_FOTO]
    files.sort(key=lambda p: p.stat().st_mtime)   # dal più vecchio (icloudpd mette la data dello scatto)
    da_fare = []
    for p in files:
        st = p.stat()
        chiave = f"foto|{p.relative_to(radice).as_posix()}|{st.st_size}"
        if chiave not in stato.fatti and chiave not in stato.errori:
            da_fare.append((p, st, chiave))
    print(f"{len(files)} foto e video nella cartella, {len(da_fare)} da importare")
    if args.max:
        da_fare = da_fare[:args.max]
    try:
        for i in range(0, len(da_fare), LOTTO_MAX_VOCI):
            voci = []
            for p, st, chiave in da_fare[i:i + LOTTO_MAX_VOCI]:
                sha, md5 = impronte(p)
                ext = p.suffix.lower()
                voci.append({"chiave": chiave, "sorgente": str(p), "nome": p.name, "dimensione": st.st_size,
                             "mime": MIME_EXTRA.get(ext) or mimetypes.guess_type(p.name)[0] or "application/octet-stream",
                             "sha256": sha, "md5": md5, "tipo": "foto",
                             "data": datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat()})
            print(f"\nFoto {i + 1}-{i + len(voci)} di {len(da_fare)}")
            # Le «riprova» restano da fare: le ritrova l'avvio successivo.
            stato.fatti |= invia(archivio, stato, voci) - set(stato.errori)
            stato.salva()
    except QuotaFinita:
        print("\nGoogle ha finito la quota giornaliera dello script: rilancia domani, riparte da dove si è fermato.")
    finally:
        stato.salva()
    riepilogo(stato)


# ---------------------------------------------------------------- varie

def riepilogo(stato: Stato) -> None:
    print("\nFinora:", ", ".join(f"{k} {v}" for k, v in sorted(stato.conteggi.items())) or "niente")
    if stato.errori:
        print(f"File non importati: {len(stato.errori)} (vedi  python icloud_import.py stato)")


def comando_stato(_args) -> None:
    stato = Stato()
    riepilogo(stato)
    for chiave, errore in list(stato.errori.items())[:50]:
        print(" -", chiave, "→", errore)
    if stato.caricati:
        print(f"File grandi caricati e non ancora registrati: {len(stato.caricati)} (si completano al prossimo avvio)")


def comando_esci(_args) -> None:
    if FILE_SESSIONE.exists():
        FILE_SESSIONE.unlink()
    print("Login dimenticato su questo PC.")


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description="Importa posta e foto iCloud nell'Archivio personale.")
    sub = ap.add_subparsers(dest="comando", required=True)
    sub.add_parser("accedi").set_defaults(fn=lambda a: Sessione.accedi())
    p = sub.add_parser("posta")
    p.add_argument("--utente", help="indirizzo iCloud")
    p.add_argument("--max", type=int, default=0, help="fermati dopo N messaggi (per provare)")
    p.set_defaults(fn=comando_posta)
    f = sub.add_parser("foto")
    f.add_argument("cartella", help="cartella con le foto scaricate da iCloud")
    f.add_argument("--max", type=int, default=0, help="fermati dopo N file (per provare)")
    f.set_defaults(fn=comando_foto)
    sub.add_parser("stato").set_defaults(fn=comando_stato)
    sub.add_parser("esci").set_defaults(fn=comando_esci)
    a = ap.parse_args(argv)
    a.fn(a)


if __name__ == "__main__":
    main()
