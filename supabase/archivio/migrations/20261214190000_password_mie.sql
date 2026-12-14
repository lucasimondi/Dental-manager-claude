-- PASSWORD-MIE (PO 2026-12-14: "possiamo prendere le password di google password e inserirle in password mie su
-- poliedra?" → mockup «Password Personal» approvato: "Costruisci").
-- Le password di Luca, importate dal CSV di Google Password Manager o scritte a mano, nell'app Password di Personal.
--  * password e note solo cifrate nel browser con la chiave della Cassaforte di Banche (AES-GCM, dato aggiuntivo
--    'password:<id>'): in `segreto` e in `storico` c'è solo { v, iv, cipher }. Nome, sito e utente in chiaro per l'elenco.
--  * mai cancellazioni: «Archivia» = archiviato_il; le versioni precedenti restano in `storico` (cifrate).
--  * solo Luca (e_proprietario()); nessun accesso famiglia; il connettore Claude/ChatGPT non la espone.
-- ROLLBACK (solo se serve): drop table if exists password_mie;
create table if not exists password_mie (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(btrim(nome)) between 1 and 200),
  sito          text not null default '' check (length(sito) <= 500),
  utente        text not null default '' check (length(utente) <= 320),
  segreto       jsonb not null check (jsonb_typeof(segreto) = 'object' and segreto ? 'iv' and segreto ? 'cipher' and length(segreto::text) < 20000),
  storico       jsonb not null default '[]'::jsonb check (jsonb_typeof(storico) = 'array' and jsonb_array_length(storico) <= 20 and length(storico::text) < 200000),
  origine       text not null default 'manuale' check (origine in ('manuale', 'google')),
  creato_il     timestamptz not null default now(),
  modificato_il timestamptz not null default now(),
  archiviato_il timestamptz
);
create index if not exists password_mie_nome_idx on password_mie (lower(nome));

alter table password_mie enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'password_mie' and policyname = 'proprietario_legge') then
    create policy proprietario_legge on password_mie for select to authenticated using ((select e_proprietario()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'password_mie' and policyname = 'proprietario_aggiunge') then
    create policy proprietario_aggiunge on password_mie for insert to authenticated with check ((select e_proprietario()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'password_mie' and policyname = 'proprietario_modifica') then
    create policy proprietario_modifica on password_mie for update to authenticated
      using ((select e_proprietario())) with check ((select e_proprietario()));
  end if;
end $$;

revoke all on password_mie from public, anon, authenticated;
grant select, insert on password_mie to authenticated;
grant update (nome, sito, utente, segreto, storico, modificato_il, archiviato_il) on password_mie to authenticated;
comment on table password_mie is 'App Password di Personal: password e note cifrate con la Cassaforte. Mai a modelli, connettori o ricerche.';
