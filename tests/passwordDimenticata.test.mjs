import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const login = readFileSync(new URL('../src/components/LoginScreen.jsx', import.meta.url), 'utf8');
const nuova = readFileSync(new URL('../src/components/NuovaPasswordScreen.jsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const client = readFileSync(new URL('../src/lib/supabase.js', import.meta.url), 'utf8');

test('il login ha il tasto «Password dimenticata?» che manda il link di recupero', () => {
  assert.match(login, /Password dimenticata\?/);
  assert.match(login, /resetPasswordForEmail\(email\.trim\(\), \{\s*redirectTo: window\.location\.origin \+ window\.location\.pathname/);
  // Messaggio neutro: non rivela se l'email esiste.
  assert.match(login, /Se \{email\.trim\(\)\} è registrata/);
});

test('il link dell\'email apre la scelta della nuova password', () => {
  assert.match(client, /export const arrivoDaRecuperoPassword[\s\S]*type=recovery/);
  assert.ok(client.indexOf('arrivoDaRecuperoPassword') < client.indexOf('createClient(SUPABASE_URL'), 'letto prima che il client consumi l\'indirizzo');
  assert.match(app, /_event === 'PASSWORD_RECOVERY'\) setRecuperoPassword\(true\)/);
  assert.match(app, /if \(recuperoPassword && session\) return <NuovaPasswordScreen/);
  assert.match(nuova, /supabase\.auth\.updateUser\(\{ password \}\)/);
});

test('controllo della nuova password', async () => {
  const src = nuova.match(/export const PASSWORD_MIN = \d+;[\s\S]*?\n}\n/)[0].replace(/export /g, '');
  const controlla = new Function(`${src}; return controllaNuovaPassword;`)();
  assert.match(controlla('corta', 'corta'), /almeno 8/);
  assert.match(controlla('lunghissima1', 'lunghissima2'), /non coincidono/);
  assert.equal(controlla('lunghissima1', 'lunghissima1'), '');
});
