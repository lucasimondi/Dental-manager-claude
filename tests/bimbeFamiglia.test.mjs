// BIMBE-FAMIGLIA (PO 2026-12-06): la mamma e le bimbe entrano in «Bimbe» con un account proprio.
// Solo dati di esempio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chiSono, emailPulita, emailValida, erroreRegistrazione, rigaAccesso } from '../personal/src/lib/famiglia.js';

const SQL = readFileSync('supabase/archivio/migrations/20261206120000_bimbe_famiglia.sql', 'utf8');
const policy = (nome) => SQL.match(new RegExp(`create policy ${nome} on mie_cose[\\s\\S]*?;`))?.[0] || '';

test('email: pulita e controllata', () => {
  assert.equal(emailPulita('  Mamma.Prova@Esempio.IT '), 'mamma.prova@esempio.it');
  assert.ok(emailValida('bimba@esempio.it'));
  assert.ok(!emailValida('bimba@esempio'));
  assert.ok(!emailValida(''));
});

test('riga di accesso: email minuscola, ruolo ammesso, riattiva le email tolte', () => {
  assert.deepEqual(rigaAccesso({ email: ' A@B.IT ', nome: '  Prima   bimba ', ruolo: 'bimba' }), { email: 'a@b.it', nome: 'Prima bimba', ruolo: 'bimba', tolto_il: null });
  assert.equal(rigaAccesso({ email: 'a@b.it', ruolo: 'admin' }).ruolo, 'adulto');
  assert.equal(rigaAccesso({ email: 'a@b.it' }).nome, null);
  assert.throws(() => rigaAccesso({ email: 'non-una-email' }), /Email non valida/);
});

test('chi sono: ruoli, account senza accesso, errori, migration non ancora applicata', async () => {
  const db = (risposta) => ({ rpc: async (nome) => { assert.equal(nome, 'chi_sono'); if (risposta instanceof Error) throw risposta; return risposta; } });
  assert.equal(await chiSono(db({ data: 'proprietario', error: null })), 'proprietario');
  assert.equal(await chiSono(db({ data: 'famiglia', error: null })), 'famiglia');
  assert.equal(await chiSono(db({ data: null, error: null })), 'nessuno');
  assert.equal(await chiSono(db({ data: 'altro', error: null })), 'nessuno');
  assert.equal(await chiSono(db({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.chi_sono' } })), 'proprietario');
  assert.equal(await chiSono(db({ data: null, error: { code: '42501', message: 'permission denied for function chi_sono' } })), 'errore');
  assert.equal(await chiSono(db(new Error('rete'))), 'errore');
});

test('messaggi di registrazione', () => {
  assert.match(erroreRegistrazione('Database error saving new user'), /non è abilitata/);
  assert.match(erroreRegistrazione('Signups not allowed for this instance'), /registrazioni sono chiuse/);
  assert.match(erroreRegistrazione('User already registered'), /già un accesso/);
});

test('migration: lista famiglia solo del proprietario, mai cancellazioni', () => {
  assert.match(SQL, /create table if not exists famiglia_accessi/);
  assert.match(SQL, /ruolo in \('adulto', 'bimba'\)/);
  assert.match(SQL, /create policy proprietario on famiglia_accessi for all to authenticated\s+using \(\(select e_proprietario\(\)\)\) with check \(\(select e_proprietario\(\)\)\)/);
  assert.match(SQL, /revoke all on famiglia_accessi from anon/);
  assert.doesNotMatch(SQL, /\bdelete from\b|for delete/i);
});

test('migration: account famiglia = email confermata, uguale al token, in lista e non tolta', () => {
  const f = SQL.match(/create or replace function e_famiglia_bimbe\(\)[\s\S]*?\$\$;/)[0];
  assert.match(f, /security definer set search_path = ''/);
  assert.match(f, /u\.id = auth\.uid\(\)/);
  assert.match(f, /lower\(u\.email\) = lower\(coalesce\(auth\.jwt\(\) ->> 'email', ''\)\)/);
  assert.match(f, /u\.email_confirmed_at is not null/);
  assert.match(f, /f\.tolto_il is null/);
  assert.match(SQL, /revoke all on function e_famiglia_bimbe\(\) from public, anon/);
  assert.match(SQL, /revoke all on function chi_sono\(\) from public, anon/);
});

test('migration: registrazioni aperte solo a Luca e alla lista attiva', () => {
  const f = SQL.match(/create or replace function archivio_blocca_registrazioni\(\)[\s\S]*?end \$\$;/)[0];
  assert.match(f, /<> 'luca\.simondi@gmail\.com'/);
  assert.match(f, /from public\.famiglia_accessi f[\s\S]*f\.tolto_il is null/);
  assert.match(f, /registrazioni chiuse/);
  assert.match(SQL, /create trigger archivio_solo_proprietario\s+before insert or update of email on auth\.users\s+for each row execute function archivio_blocca_registrazioni\(\);/);
});

test('migration: la famiglia tocca solo le schede bimbe, senza cancellare', () => {
  assert.match(policy('famiglia_bimbe_leggi'), /for select to authenticated\s+using \(ambito = 'bimbe' and \(select e_famiglia_bimbe\(\)\)\)/);
  assert.match(policy('famiglia_bimbe_aggiungi'), /for insert to authenticated\s+with check \(ambito = 'bimbe' and \(select e_famiglia_bimbe\(\)\)\)/);
  const m = policy('famiglia_bimbe_modifica');
  assert.match(m, /for update to authenticated/);
  assert.match(m, /using \(ambito = 'bimbe' and \(select e_famiglia_bimbe\(\)\)\)\s+with check \(ambito = 'bimbe' and \(select e_famiglia_bimbe\(\)\)\)/);
  assert.doesNotMatch(SQL, /for (all|delete)[^;]*e_famiglia_bimbe/);
  // Nessun'altra tabella si apre alla famiglia.
  assert.deepEqual([...SQL.matchAll(/create policy (\w+) on (\w+)/g)].filter(([, , t]) => t !== 'famiglia_accessi').map(([, , t]) => t), ['mie_cose', 'mie_cose', 'mie_cose']);
});

test('app: la famiglia vede solo Bimbe, senza documenti, e Luca gestisce la lista', () => {
  const app = readFileSync('personal/src/App.jsx', 'utf8');
  assert.match(app, /if \(ruolo === 'famiglia'\) return <AppSola id="bimbe" famiglia \/>;/);
  assert.ok(app.indexOf("ruolo === 'famiglia'") < app.indexOf('appCosaDaIndirizzo()) return'), 'famiglia prima di ogni altro indirizzo');
  assert.match(app, /ruolo === 'nessuno'\) return <SenzaAccesso/);
  const cose = readFileSync('personal/src/cose/AppCose.jsx', 'utf8');
  assert.match(cose, /\{famiglia \? <p className="pp-md-mancano">I documenti/);
  assert.match(cose, /\{idAmbito === 'bimbe' && !famiglia && <AccessoFamiglia ctx=\{ctx\} \/>\}/);
  const accesso = readFileSync('personal/src/Accesso.jsx', 'utf8');
  assert.match(accesso, /auth\.signUp\(/);
  assert.match(accesso, /\{bimbe && modo === 'entra' &&/);
});
