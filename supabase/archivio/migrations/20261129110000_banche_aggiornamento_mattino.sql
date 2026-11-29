-- BANCHE passo 2: ogni mattina alle 6:40 (ora di Roma d'inverno, 5:40 UTC) pg_cron chiama la funzione `banche-collega`
-- per aggiornare saldi e movimenti. La chiamata porta un segreto casuale creato qui nel Vault (nessuno lo scrive o lo
-- legge a mano): la funzione lo confronta leggendolo con `banche_token_cron()`, eseguibile solo con la chiave di servizio.
-- Solo aggiunte (estensioni pg_cron e pg_net, un segreto nel Vault, una funzione, un lavoro pianificato).
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'banche_cron') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'banche_cron', 'Segreto della chiamata del mattino a banche-collega');
  end if;
end $$;

create or replace function banche_token_cron()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'banche_cron' limit 1;
$$;
revoke execute on function banche_token_cron() from public, anon, authenticated;
grant execute on function banche_token_cron() to service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'banche-mattino') then
    perform cron.unschedule('banche-mattino');
  end if;
  perform cron.schedule('banche-mattino', '40 5 * * *', $job$
    select net.http_post(
      url := 'https://tkcwvjzjkfhcuebrjvsp.supabase.co/functions/v1/banche-collega',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-banche-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'banche_cron' limit 1)),
      body := '{"azione":"notturno"}'::jsonb,
      timeout_milliseconds := 120000
    );
  $job$);
end $$;
