"""Carica l'AAB di Poliedra PDF nel test interno del Play Store (Google Play Developer API).

Uso in CI: python carica_test_interno.py <pacchetto> <file.aab>
La chiave dell'account di servizio arriva solo dalla variabile PLAY_SERVICE_ACCOUNT_JSON
(segreto GitHub impostato dal PO): mai nel repository, mai stampata.
"""
import json, os, sys

import requests
from google.auth.transport.requests import Request
from google.oauth2 import service_account

API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/'
UPLOAD = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/'


def main(pacchetto, aab):
    info = json.loads(os.environ['PLAY_SERVICE_ACCOUNT_JSON'])
    cred = service_account.Credentials.from_service_account_info(
        info, scopes=['https://www.googleapis.com/auth/androidpublisher'])
    cred.refresh(Request())
    h = {'Authorization': 'Bearer ' + cred.token}

    def ok(r):
        if r.status_code >= 300:
            sys.exit(f'Play API {r.status_code}: {r.text[:500]}')
        return r.json()

    edit = ok(requests.post(f'{API}{pacchetto}/edits', headers=h, timeout=60))['id']
    with open(aab, 'rb') as f:
        bundle = ok(requests.post(f'{UPLOAD}{pacchetto}/edits/{edit}/bundles?uploadType=media',
                                  headers={**h, 'Content-Type': 'application/octet-stream'}, data=f, timeout=600))
    codice = str(bundle['versionCode'])
    print('AAB caricato, versionCode', codice)
    for stato in ('completed', 'draft'):
        r = requests.put(f'{API}{pacchetto}/edits/{edit}/tracks/internal', headers=h, timeout=60,
                         json={'track': 'internal', 'releases': [{'versionCodes': [codice], 'status': stato}]})
        # App mai pubblicata su nessun canale: Google accetta solo bozze finché il PO non avvia a mano il primo test.
        if r.status_code < 300 or 'draft' not in r.text.lower():
            break
    ok(r)
    ok(requests.post(f'{API}{pacchetto}/edits/{edit}:commit', headers=h, timeout=60))
    print('Test interno aggiornato:', stato)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
