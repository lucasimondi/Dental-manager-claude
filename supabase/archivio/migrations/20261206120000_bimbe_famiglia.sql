-- BIMBE-FAMIGLIA (PO 2026-12-06: accesso «famiglia» solo per Bimbe; entrano la mamma e le bimbe con un account
-- proprio; possono leggere e modificare). Luca resta l'unico proprietario dell'archivio.
--  * famiglia_accessi: le email ammesse (le scrive solo Luca dall'app). «Togli» = tolto_il, mai cancellazioni.
--  * e_famiglia_bimbe(): vero solo per un account con email confermata, presente nella lista e non tolto.
--  * registrazioni: oltre a Luca, solo le email della lista attiva (prima: solo Luca).
--  * mie_cose: un account famiglia legge, aggiunge e modifica SOLO le schede con ambito 'bimbe'. Nessuna cancellazione,
--    nessun altro ambito, nessun'altra tabella: documenti, Drive, agenda, banche restano solo di Luca.
-- ROLLBACK (solo se serve):
--   drop policy if exists famiglia_bimbe_leggi on mie_cose; drop policy if exists famiglia_bimbe_aggiungi on mie_cose;
--   drop policy if exists famiglia_bimbe_modifica on mie_cose; drop function if exists chi_sono();
--   ripristinare archivio_blocca_registrazioni() di 20261013090000 (il trigger archivio_solo_proprietario resta: blocca
--   tutti tranne Luca); drop function if exists e_famiglia_bimbe();
--   drop table if exists famiglia_accessi;  (gli account famiglia restano in auth.users ma non vedono più nulla)

create table if not exists famiglia_accessi (
  email       text primary key check (email = lower(btrim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  nome        text check (nome is null or length(btrim(nome)) between 1 and 80),
  ruolo       text not null default 'adulto' check (ruolo in ('adulto', 'bimba')),
  aggiunto_il timestamptz not null default now(),
  tolto_il    timestamptz
);

alter table famiglia_accessi enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'famiglia_accessi' and policyname = 'proprietario') then
    create policy proprietario on famiglia_accessi for all to authenticated
      using ((select e_proprietario())) with check ((select e_proprietario()));
  end if;
end $$;
revoke all on famiglia_accessi from anon;
revoke truncate, references, trigger on famiglia_accessi from authenticated;

-- Un account famiglia: email confermata, la stessa del token, nella lista e non tolta.
create or replace function e_famiglia_bimbe() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from auth.users u
      join public.famiglia_accessi f on f.email = lower(u.email)
     where u.id = auth.uid()
       and lower(u.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
       and u.email_confirmed_at is not null
       and f.tolto_il is null
  )
$$;
revoke all on function e_famiglia_bimbe() from public, anon;
grant execute on function e_famiglia_bimbe() to authenticated;

-- Chi è l'account collegato: 'proprietario', 'famiglia' o null. Serve solo all'app per scegliere cosa mostrare;
-- i dati li protegge la RLS.
create or replace function chi_sono() returns text
language sql stable set search_path = public as $$
  select case when e_proprietario() then 'proprietario' when e_famiglia_bimbe() then 'famiglia' end
$$;
revoke all on function chi_sono() from public, anon;
grant execute on function chi_sono() to authenticated;

-- Registrazioni: Luca, più le sole email della lista famiglia attiva.
create or replace function archivio_blocca_registrazioni() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if lower(coalesce(new.email, '')) <> 'luca.simondi@gmail.com'
     and not exists (
       select 1 from public.famiglia_accessi f
        where f.email = lower(btrim(coalesce(new.email, ''))) and f.tolto_il is null
     ) then
    raise exception 'Archivio personale: registrazioni chiuse' using errcode = '42501';
  end if;
  return new;
end $$;
-- In produzione il trigger di 20261013090000 non era mai stato creato (verificato il 2026-12-06: nessun trigger su
-- auth.users): lo si crea qui, così con le registrazioni aperte in Supabase Auth entrano solo Luca e la lista.
drop trigger if exists archivio_solo_proprietario on auth.users;
create trigger archivio_solo_proprietario
  before insert or update of email on auth.users
  for each row execute function archivio_blocca_registrazioni();

-- Bimbe: lettura, aggiunta e modifica delle sole schede 'bimbe' (le policy si sommano a «proprietario»).
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mie_cose' and policyname = 'famiglia_bimbe_leggi') then
    create policy famiglia_bimbe_leggi on mie_cose for select to authenticated
      using (ambito = 'bimbe' and (select e_famiglia_bimbe()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mie_cose' and policyname = 'famiglia_bimbe_aggiungi') then
    create policy famiglia_bimbe_aggiungi on mie_cose for insert to authenticated
      with check (ambito = 'bimbe' and (select e_famiglia_bimbe()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mie_cose' and policyname = 'famiglia_bimbe_modifica') then
    create policy famiglia_bimbe_modifica on mie_cose for update to authenticated
      using (ambito = 'bimbe' and (select e_famiglia_bimbe()))
      with check (ambito = 'bimbe' and (select e_famiglia_bimbe()));
  end if;
end $$;
