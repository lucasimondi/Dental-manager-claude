// PASSWORD-MIE (PO 2026-12-14): CSV di Google letto nel browser, password e note solo cifrate con la Cassaforte,
// mai cancellazioni, mai al connettore né alla ricerca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cifra, decifra, preparaCassaforte } from '../personal/src/lib/cassaforte.js';
import {
  apriStorico, apriTutte, archiviaPassword, chiaveVoce, confronta, cerca, doppie, dominio, forza, genera, linkSito, modificaPassword, nomeDaSito, nuovaPassword, righeCsv, vociDaCsv,
} from '../personal/src/lib/passwordMie.js';
import { LEGGIBILI, SCRIVIBILI } from '../server/personalMcp.js';

const CSV = '﻿name,url,username,password,note\r\n'
  + 'accounts.google.com,https://accounts.google.com/signin,luca@example.com,"pa,ss""1",\r\n'
  + 'Intesa,https://www.intesasanpaolo.com/login,LS123,segreta-1,"riga 1\nriga 2"\r\n'
  + ',https://www.netflix.com/it/login,luca@example.com,nf-pass,\r\n'
  + 'vuota,https://x.it,,,\r\n';

test('CSV di Google: virgolette, virgole, a capo e BOM; nome dal sito se manca', () => {
  assert.deepEqual(righeCsv('a,"b,c"\n"d""e",f'), [['a', 'b,c'], ['d"e', 'f']]);
  const v = vociDaCsv(CSV);
  assert.equal(v.length, 3, 'la riga senza utente né password si salta');
  assert.equal(v[0].password, 'pa,ss"1');
  assert.equal(v[1].note, 'riga 1\nriga 2');
  assert.equal(v[2].nome, 'Netflix');
  assert.throws(() => vociDaCsv('a,b\n1,2'), /Google/);
  assert.equal(nomeDaSito('https://www.bancaditalia.co.uk/x'), 'Bancaditalia');
  assert.equal(dominio('www.Intesa.it/login'), 'intesa.it');
});

test('confronto con quelle già salvate: nuove, cambiate (stesso sito e utente) e uguali', () => {
  const esistenti = [
    { id: 'a', nome: 'Google', sito: 'accounts.google.com', utente: 'Luca@example.com', password: 'pa,ss"1', note: '' },
    { id: 'b', nome: 'Intesa', sito: 'intesasanpaolo.com', utente: 'LS123', password: 'vecchia', note: '' },
  ];
  const c = confronta(vociDaCsv(CSV), esistenti);
  assert.deepEqual(c.uguali.map((x) => x.nome), ['accounts.google.com']);
  assert.deepEqual(c.diverse.map((x) => x.id), ['b']);
  assert.deepEqual(c.nuove.map((x) => x.nome), ['Netflix']);
  assert.equal(chiaveVoce({ sito: 'https://www.x.it/a', utente: ' Me ' }), chiaveVoce({ sito: 'x.it', utente: 'me' }));
  assert.equal(doppie([{ id: 1, sito: 'x.it', utente: 'a' }, { id: 2, sito: 'https://x.it', utente: 'A' }, { id: 3, sito: 'y.it', utente: 'a' }]).length, 2);
  assert.deepEqual(cerca([{ nome: 'Intesa', sito: '', utente: 'ls' }, { nome: 'Poste', sito: '', utente: '', password: 'intesa' }], 'intesa').map((x) => x.nome), ['Intesa'], 'mai cercare nella password');
});

test('generatore e forza; link solo http(s)', () => {
  const g = genera(16);
  assert.equal(g.length, 16);
  assert.notEqual(genera(16), g);
  assert.equal(forza('Abcdefgh12345!xy').livello, 'robusta');
  assert.equal(forza('1234').livello, 'debole');
  assert.equal(linkSito('javascript:alert(1)'), '');
  assert.equal(linkSito('intesa.it'), 'https://intesa.it/');
});

test('cifratura: un blocco di Password non si apre come Banche né su un\'altra voce', async () => {
  const { chiave } = await preparaCassaforte('password di prova lunga', 1000);
  const b = await cifra(chiave, 'x1', { password: 'p' }, 'password');
  assert.deepEqual(await decifra(chiave, 'x1', b, 'password'), { password: 'p' });
  await assert.rejects(decifra(chiave, 'x1', b), /non leggibili/);
  await assert.rejects(decifra(chiave, 'x2', b, 'password'), /non leggibili/);
});

test('database: solo blocchi cifrati, storico alla modifica, archivia invece di cancellare', async () => {
  const { chiave } = await preparaCassaforte('password di prova lunga', 1000);
  const inviati = [];
  const db = { from: (t) => { assert.equal(t, 'password_mie'); const q = {
    insert: (r) => { inviati.push(['insert', r]); return { select: () => ({ single: async () => ({ data: r, error: null }) }) }; },
    update: (r) => { inviati.push(['update', r]); return { eq: () => ({ select: () => ({ single: async () => ({ data: r, error: null }) }) }) }; },
    delete: () => { throw new Error('mai delete'); },
  }; return q; } };
  const r = await nuovaPassword(db, chiave, { nome: 'Intesa', sito: 'intesa.it', utente: 'ls', password: 'segreta-1', note: 'nota privata' }, 'google', () => 'id-1');
  assert.equal(r.id, 'id-1');
  assert.equal(r.origine, 'google');
  assert.deepEqual(Object.keys(r.segreto).sort(), ['cipher', 'iv', 'v']);
  const [aperta] = await apriTutte(chiave, [r]);
  assert.equal(aperta.password, 'segreta-1');
  assert.equal(aperta.note, 'nota privata');
  const m = await modificaPassword(db, chiave, { ...r, storico: [] }, { nome: 'Intesa', sito: 'intesa.it', utente: 'ls', password: 'nuova-2', note: '' });
  assert.equal(m.storico.length, 1);
  assert.equal((await apriStorico(chiave, { id: 'id-1', storico: m.storico }))[0].password, 'segreta-1');
  await archiviaPassword(db, 'id-1');
  assert.ok(inviati.at(-1)[1].archiviato_il);
  assert.doesNotMatch(JSON.stringify(inviati), /segreta-1|nuova-2|nota privata/, 'mai in chiaro verso il database');
  await assert.rejects(nuovaPassword(db, chiave, { nome: ' ', password: 'x' }), /nome/);
});

test('migrazione: solo Luca, niente delete, niente colonne in chiaro per la password', () => {
  const sql = readFileSync('supabase/archivio/migrations/20261214180000_password_mie.sql', 'utf8');
  assert.match(sql, /alter table password_mie enable row level security/);
  assert.match(sql, /revoke all on password_mie from public, anon, authenticated/);
  assert.match(sql, /grant select, insert on password_mie to authenticated/);
  assert.doesNotMatch(sql, /grant[^;]*delete|for delete|for all|delete from|drop table(?! if exists password_mie;)|truncate /i);
  assert.doesNotMatch(sql, /\bpassword\s+text/i);
  assert.match(sql, /e_proprietario\(\)/);
});

test('mai al connettore, alla ricerca o fuori dal browser', () => {
  assert.ok(!LEGGIBILI.has('password_mie') && !SCRIVIBILI.has('password_mie'), 'il connettore non vede le password');
  for (const f of ['personal/src/password/AppPassword.jsx', 'personal/src/lib/passwordMie.js', 'personal/src/lib/useCassaforte.js']) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /localStorage|sessionStorage|indexedDB|console\.(log|info|debug)|fetch\(|esegui\(['"]chat|gemini|anthropic|URL_CARICAMENTO/i, f);
  }
  assert.match(readFileSync('personal/src/banche/AppBanche.jsx', 'utf8'), /useCassaforte\(ctx\.mostra, DURATA\)/, 'Banche: stessa Cassaforte, 60 secondi');
});
