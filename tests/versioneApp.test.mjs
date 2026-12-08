// AGGIORNAMENTO-AVVISO (PO 2026-12-08): l'avviso «Nuova versione disponibile» non dipende più solo dal service worker.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { versioneCaricata, versioneOnline, ceVersioneNuova, caricaVersioneNuova } from '../src/lib/versioneApp.js';

const pagina = (main) => `<!doctype html><script type="module" crossorigin src="/assets/react-x.js"></script><script type="module" crossorigin src="/assets/${main}"></script>`;
const risposta = (testo, ok = true) => async () => ({ ok, text: async () => testo });
const doc = (src) => ({ querySelector: (sel) => (src && sel.includes('/assets/main-') ? { getAttribute: () => src } : null) });

test('legge il file principale caricato dalla pagina; niente in sviluppo', () => {
  assert.equal(versioneCaricata(doc('/assets/main-CqcLvSBQ.js')), '/assets/main-CqcLvSBQ.js');
  assert.equal(versioneCaricata(doc(null)), null);
});

test('chiede la pagina senza cache e con un parametro che salta anche la cache del service worker', async () => {
  let chiesto;
  const online = await versioneOnline(async (url, opz) => { chiesto = { url, opz }; return { ok: true, text: async () => pagina('main-NUOVA_1.js') }; });
  assert.equal(online, '/assets/main-NUOVA_1.js');
  assert.match(chiesto.url, /^\/\?v=\d+$/);
  assert.equal(chiesto.opz.cache, 'no-store');
});

test('versione nuova solo se il sito pubblica un file principale diverso', async () => {
  assert.equal(await ceVersioneNuova({ caricata: '/assets/main-VECCHIA.js', fetchFn: risposta(pagina('main-NUOVA.js')) }), true);
  assert.equal(await ceVersioneNuova({ caricata: '/assets/main-UGUALE.js', fetchFn: risposta(pagina('main-UGUALE.js')) }), false);
});

test('mai un falso avviso: offline, errore del sito, pagina strana o sviluppo', async () => {
  assert.equal(await ceVersioneNuova({ caricata: '/assets/main-A.js', fetchFn: async () => { throw new Error('offline'); } }), false);
  assert.equal(await ceVersioneNuova({ caricata: '/assets/main-A.js', fetchFn: risposta('errore', false) }), false);
  assert.equal(await ceVersioneNuova({ caricata: '/assets/main-A.js', fetchFn: risposta('<html>manutenzione</html>') }), false);
  assert.equal(await ceVersioneNuova({ caricata: null, fetchFn: risposta(pagina('main-B.js')) }), false);
});

test('aggiorna togliendo solo il service worker dello Studio, poi ricarica', async () => {
  const fatti = [];
  const reg = (scope) => ({ scope, unregister: async () => { fatti.push(`via ${scope}`); return true; } });
  const win = (trovato) => ({
    location: { origin: 'https://www.esempio.it', reload: () => fatti.push('ricarica') },
    navigator: { serviceWorker: { getRegistration: async (s) => { fatti.push(`cerca ${s}`); return trovato; } } },
  });
  await caricaVersioneNuova({ win: win(reg('https://www.esempio.it/')) });
  assert.deepEqual(fatti, ['cerca /', 'via https://www.esempio.it/', 'ricarica']);
  fatti.length = 0;
  // Personal (/personal/) tiene il suo service worker con le notifiche.
  await caricaVersioneNuova({ win: win(reg('https://www.esempio.it/personal/')) });
  assert.deepEqual(fatti, ['cerca /', 'ricarica']);
  fatti.length = 0;
  await caricaVersioneNuova({ win: { location: { origin: 'x', reload: () => fatti.push('ricarica') }, navigator: {} } });
  assert.deepEqual(fatti, ['ricarica']);
});

test('App: controllo all\'avvio, ogni 5 minuti e al ritorno sull\'app; avviso con tasto «Aggiorna ora»', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /import \{ ceVersioneNuova, caricaVersioneNuova \} from '\.\/lib\/versioneApp\.js'/);
  assert.match(app, /setTimeout\(controllaVersione, 15 \* 1000\)/);
  assert.match(app, /setInterval\(controllaVersione, 5 \* 60 \* 1000\)/);
  assert.match(app, /const check = \(\) => \{[\s\S]*?controllaVersione\(\);/);
  assert.match(app, /setUpdateReady\(\(attuale\) => attuale \|\| aggiornaOra\)/);
  assert.match(app, /'Aggiorna ora'/);
  assert.match(app, /clearInterval\(versioneTimer\)/);
});
