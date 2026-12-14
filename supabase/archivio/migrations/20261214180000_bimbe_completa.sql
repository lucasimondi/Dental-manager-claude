-- BIMBE-COMPLETA (PO 2026-12-14: "Completiamo app e poi pensiamo agli accessi"; mockup «Bimbe nell'agenda», tavole
-- 6–11; risposte PO: tutte e 6 insieme, «Solo allegati Bimbe», agenda della mamma solo con impegni delle bimbe,
-- spese «Metà, modificabile»).
--  * famiglia_io(): ruolo ('adulto' | 'bimba') e nome dell'account famiglia collegato; null per gli altri.
--  * bimbe_spese: spese condivise Luca / mamma (quota di Luca 0–100, di solito 50) e pareggi. Le vedono e scrivono
--    Luca e gli account famiglia «adulto»; le bimbe no. Mai cancellazioni: «Archivia» = archiviata_il.
--  * bimbe_documenti: documenti delle bimbe (carta d'identità, passaporto, tessere: numero, scadenza, fronte/retro)
--    e visite con referti. Ogni riga appartiene alla scheda di una bimba (mie_cose, ambito 'bimbe'). Li vedono e
--    scrivono Luca e tutti gli account famiglia. Mai cancellazioni.
--  * bucket privato `bimbe`: i file (foto e PDF) stanno nella cartella della scheda: `<id scheda>/<file>`. Lettura e
--    caricamento per Luca e gli account famiglia, solo dentro la cartella di una scheda 'bimbe' esistente. Nessuna
--    modifica, nessuna cancellazione. Gli altri documenti dell'archivio (tabella documenti, Drive) restano solo di Luca.
-- Niente cambia sulle tabelle e sulle policy esistenti.
-- ROLLBACK (solo con conferma PO; i file caricati restano nel bucket finché non si svuota a mano):
--   drop policy if exists bimbe_file_leggi on storage.objects; drop policy if exists bimbe_file_carica on storage.objects;
--   drop table if exists bimbe_documenti; drop table if exists bimbe_spese;
--   drop function if exists scheda_bimbe(uuid); drop function if exists famiglia_io();
--   (bucket: delete from storage.buckets where id = 'bimbe' solo se vuoto)

-- Ruolo e nome dell'account famiglia collegato (stesse condizioni di e_famiglia_bimbe()).
create or replace function famiglia_io() returns table (ruolo text, nome text)
language sql stable security definer set search_path = '' as $$
  select f.ruolo, f.nome
    from auth.users u
    join public.famiglia_accessi f on f.email = lower(u.email)
   where u.id = auth.uid()
     and lower(u.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
     and u.email_confirmed_at is not null
     and f.tolto_il is null
   limit 1
$$;
revoke all on function famiglia_io() from public, anon;
grant execute on function famiglia_io() to authenticated;

-- Vero se l'id è la scheda (non archiviata) di una bimba.
create or replace function scheda_bimbe(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.mie_cose c where c.id = p and c.ambito = 'bimbe' and c.archiviata_il is null)
$$;
revoke all on function scheda_bimbe(uuid) from public, anon;
grant execute on function scheda_bimbe(uuid) to authenticated;

/* ---------- spese condivise ---------- */

create table if not exists bimbe_spese (
  id            uuid primary key default gen_random_uuid(),
  data          date not null default current_date,
  descrizione   text not null check (length(btrim(descrizione)) between 1 and 160),
  bimba         uuid references mie_cose(id),               -- null = per tutte
  importo       numeric(10, 2) not null check (importo > 0 and importo < 100000),
  pagato_da     text not null check (pagato_da in ('luca', 'mamma')),
  quota_luca    smallint not null default 50 check (quota_luca between 0 and 100),
  tipo          text not null default 'spesa' check (tipo in ('spesa', 'pareggio')),
  note          text check (note is null or length(note) <= 500),
  creato_da     uuid default auth.uid(),
  creato_il     timestamptz not null default now(),
  modificato_il timestamptz not null default now(),
  archiviata_il timestamptz
);
create index if not exists bimbe_spese_data on bimbe_spese (data) where archiviata_il is null;

alter table bimbe_spese enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'bimbe_spese' and policyname = 'proprietario') then
    create policy proprietario on bimbe_spese for all to authenticated
      using ((select e_proprietario())) with check ((select e_proprietario()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'bimbe_spese' and policyname = 'famiglia_adulto') then
    create policy famiglia_adulto on bimbe_spese for all to authenticated
      using ((select e_famiglia_bimbe()) and exists (select 1 from famiglia_io() i where i.ruolo = 'adulto'))
      with check ((select e_famiglia_bimbe()) and exists (select 1 from famiglia_io() i where i.ruolo = 'adulto')
                  and (bimba is null or scheda_bimbe(bimba)));
  end if;
end $$;
revoke all on bimbe_spese from anon;
revoke delete, truncate, references, trigger on bimbe_spese from authenticated;
grant select, insert, update on bimbe_spese to authenticated;

/* ---------- documenti e visite ---------- */

create table if not exists bimbe_documenti (
  id            uuid primary key default gen_random_uuid(),
  bimba         uuid not null references mie_cose(id),
  genere        text not null check (genere in ('documento', 'visita')),
  tipo          text not null check (length(btrim(tipo)) between 1 and 60),
  titolo        text check (titolo is null or length(titolo) <= 160),
  numero        text check (numero is null or length(numero) <= 60),
  data          date,
  scadenza      date,
  luogo         text check (luogo is null or length(luogo) <= 160),
  note          text check (note is null or length(note) <= 1000),
  -- [{ path: '<id scheda>/<nome>', nome, mime, lato: 'fronte'|'retro'|null }], al massimo 12 file
  file          jsonb not null default '[]'::jsonb check (jsonb_typeof(file) = 'array' and jsonb_array_length(file) <= 12),
  creato_da     uuid default auth.uid(),
  creato_il     timestamptz not null default now(),
  modificato_il timestamptz not null default now(),
  archiviato_il timestamptz
);
create index if not exists bimbe_documenti_bimba on bimbe_documenti (bimba) where archiviato_il is null;

alter table bimbe_documenti enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'bimbe_documenti' and policyname = 'proprietario') then
    create policy proprietario on bimbe_documenti for all to authenticated
      using ((select e_proprietario())) with check ((select e_proprietario()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'bimbe_documenti' and policyname = 'famiglia') then
    create policy famiglia on bimbe_documenti for all to authenticated
      using ((select e_famiglia_bimbe()) and scheda_bimbe(bimba))
      with check ((select e_famiglia_bimbe()) and scheda_bimbe(bimba));
  end if;
end $$;
revoke all on bimbe_documenti from anon;
revoke delete, truncate, references, trigger on bimbe_documenti from authenticated;
grant select, insert, update on bimbe_documenti to authenticated;

/* ---------- file (bucket privato) ---------- */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bimbe', 'bimbe', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'bimbe_file_leggi') then
    create policy bimbe_file_leggi on storage.objects for select to authenticated
      using (bucket_id = 'bimbe'
             and ((select public.e_proprietario()) or (select public.e_famiglia_bimbe()))
             and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
             and public.scheda_bimbe(((storage.foldername(name))[1])::uuid));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'bimbe_file_carica') then
    create policy bimbe_file_carica on storage.objects for insert to authenticated
      with check (bucket_id = 'bimbe'
                  and ((select public.e_proprietario()) or (select public.e_famiglia_bimbe()))
                  and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
                  and public.scheda_bimbe(((storage.foldername(name))[1])::uuid));
  end if;
end $$;
