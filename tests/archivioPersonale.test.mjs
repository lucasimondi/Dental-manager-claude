import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = 'supabase/archivio/migrations';
const leggi = (nome) => readFileSync(`${dir}/${nome}`, 'utf8');
const migrazioni = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const sicurezza = leggi('20261013090000_pol_vita_001_sicurezza_e_cancellazione.sql');

test('le migrazioni dell\'archivio personale non finiscono nella produzione dello studio', () => {
  const produzione = readdirSync('supabase/migrations');
  for (const nome of migrazioni) assert.ok(!produzione.includes(nome), nome);
  for (const nome of produzione) {
    const sql = readFileSync(`supabase/migrations/${nome}`, 'utf8');
    assert.doesNotMatch(sql, /\b(registra_documento|elimina_documento|documenti_soggetti)\b/, nome);
  }
});

test('lo schema di Cowork è la base, seguito dalla migrazione di sicurezza', () => {
  assert.deepEqual(migrazioni, [
    '20261012201509_schema_archivio_documenti.sql',
    '20261013090000_pol_vita_001_sicurezza_e_cancellazione.sql',
    '20261013200000_lotti_importazione.sql',
    '20261015200000_pol_vita_003_personal.sql',
    '20261016090000_pol_vita_006_movimenti.sql',
    '20261016120000_pol_vita_007_catalogazione.sql',
    '20261017120000_pol_vita_013_riserva_e_drive.sql',
    '20261017200000_pol_vita_014_pagamenti_attuali.sql',
    '20261018090000_pol_vita_014_cartelle.sql',
    '20261018100000_pol_vita_015_foto_video.sql',
    '20261018150000_pol_vita_018_stato_suggerimenti_notifiche.sql',
    '20261018200000_pol_vita_022_incassi_studio.sql',
    '20261112100000_pol_vita_030_ricerca_chiedi.sql',
    '20261112110000_pol_vita_030_ricerca_veloce.sql',
    '20261112120000_pol_vita_030_ricerca_indici.sql',
    '20261113090000_pol_vita_031_cartelle_mie.sql',
    '20261113120000_pol_vita_032_tempo.sql',
    '20261113150000_pol_vita_033_scrivania.sql',
    '20261115230000_rinomina_drive.sql',
    '20261116100000_da_fare.sql',
    '20261116120000_pol_vita_034_testo_completo.sql',
    '20261116150000_pol_vita_035_significato.sql',
    '20261116151000_pol_vita_035_significato_esclusi.sql',
    '20261116170000_pol_vita_035_significato_soglia.sql',
    '20261116180000_da_fare_categorie.sql',
    '20261116200000_da_fare_note.sql',
    '20261117120000_documenti_firmati.sql',
    '20261118200000_vettori_coda_veloce.sql',
    '20261118210000_legal_schede.sql',
    '20261118230000_pratiche_workflow.sql',
    '20261119200000_pratiche_consulenti.sql',
    '20261120100000_concordato.sql',
    '20261120120000_concordato_ipocatastale.sql',
    '20261122150000_pol_vita_ordina_piano.sql',
    '20261122200000_pol_vita_ordina_esecuzione.sql',
    '20261125120000_miei_dati.sql',
    '20261125150000_mie_cose.sql',
    '20261126100000_rubrica.sql',
    '20261128100000_spesa_regali.sql',
    '20261128120000_banche.sql',
    '20261128130000_banche_da_fare.sql',
    '20261129100000_regali_da_smistare.sql',
    '20261129120000_regali_scheda.sql',
    '20261129140000_regali_etichette.sql',
    '20261130100000_ricerca_mio.sql',
    '20261205120000_mie_cose_bimbe.sql',
    '20261206120000_bimbe_famiglia.sql',
    '20261214120000_connettore_personal.sql',
    '20261214180000_bimbe_completa.sql', // BIMBE-COMPLETA
    '20261214190000_password_mie.sql',
  ]);
});

test('il proprietario richiede un utente reale con email confermata', () => {
  assert.match(sicurezza, /u\.id = auth\.uid\(\)/);
  assert.match(sicurezza, /email_confirmed_at is not null/);
  assert.match(sicurezza, /before insert or update of email on auth\.users/);
});

test('anon non ha accesso e authenticated non può svuotare le tabelle', () => {
  assert.match(sicurezza, /revoke all on all tables in schema public from anon;/);
  assert.match(sicurezza, /revoke truncate, references, trigger on all tables in schema public from authenticated;/);
  assert.match(sicurezza, /revoke execute on all functions in schema public from public, anon;/);
  assert.match(sicurezza, /revoke execute on function registra_documento\(jsonb\) from public, anon, authenticated;/);
});

test('la cancellazione è definitiva e restituisce i file Drive da cancellare', () => {
  for (const fn of ['elimina_documento', 'elimina_pratica']) {
    assert.match(sicurezza, new RegExp(`function ${fn}\\(p_id uuid\\) returns jsonb\\s+language plpgsql security invoker`));
  }
  assert.match(sicurezza, /'drive_file_ids'/);
  assert.match(sicurezza, /delete from log_elaborazione/);
  assert.doesNotMatch(sicurezza, /\b(eliminato_il|deleted_at|cestino)\b/);
});

test('registra_documento non fallisce senza azione_richiesta', () => {
  assert.match(sicurezza, /v_azione boolean := coalesce\(\(p->>'azione_richiesta'\) = 'true', false\);/);
});
