-- CONNETTORE-PERSONAL (PO 2026-12-13: "Adesso passiamo a creare il connettore per personal";
-- risposte: leggere e aggiungere, tutto, Claude e ChatGPT).
-- Solo oggetti nuovi, idempotenti: nessuna tabella o policy esistente cambia.
--  1) connettore_clienti: i client OAuth approvati (Claude, ChatGPT) e la risorsa MCP a cui valgono.
--     Leggibile e gestibile solo dal proprietario (e_proprietario): un account di famiglia non passa.
--  2) connettore_grant_attivo(client): true solo se il consenso del chiamante per quel client
--     esiste e non è revocato (Supabase Auth risponde 403 a /user/oauth/grants con token OAuth).
--  3) connettore_richieste: le aggiunte preparate dall'assistente, in attesa di «Conferma».
--     Riga immutabile dopo l'inserimento (tipo, tabella, dati, riepilogo, client, scadenza);
--     si aggiornano solo stato, esito e data della decisione. Nessuna cancellazione dall'API.
-- Rollback: drop table connettore_richieste, connettore_clienti; drop function connettore_grant_attivo(uuid),
-- connettore_richieste_immutabile().

create table if not exists public.connettore_clienti (
  client_id uuid primary key,
  nome text not null check (length(btrim(nome)) between 1 and 80),
  resource_uri text not null check (resource_uri ~ '^https://[^/]+/api/personal-mcp$'),
  attivo boolean not null default true,
  creato_il timestamptz not null default now()
);
alter table public.connettore_clienti enable row level security;
drop policy if exists proprietario on public.connettore_clienti;
create policy proprietario on public.connettore_clienti for all to authenticated
  using ((select public.e_proprietario())) with check ((select public.e_proprietario()));
revoke all on public.connettore_clienti from anon;

create or replace function public.connettore_grant_attivo(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.oauth_consents c
    where c.user_id = auth.uid() and c.client_id = p_client_id and c.revoked_at is null
  );
$$;
revoke all on function public.connettore_grant_attivo(uuid) from public, anon;
grant execute on function public.connettore_grant_attivo(uuid) to authenticated;

create table if not exists public.connettore_richieste (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  tipo text not null check (tipo in ('da_fare','scadenza','spesa','regalo','contatto','promemoria_contatto')),
  tabella text not null check (tabella in ('promemoria_azioni','scadenze','liste_voci','rubrica','rubrica_promemoria')),
  dati jsonb not null check (jsonb_typeof(dati) = 'object' and length(dati::text) <= 20000),
  riepilogo text not null check (length(riepilogo) <= 3000),
  stato text not null default 'in_attesa' check (stato in ('in_attesa','in_corso','eseguita','annullata','errore')),
  esito jsonb,
  creato_il timestamptz not null default now(),
  scade_il timestamptz not null default (now() + interval '10 minutes') check (scade_il <= creato_il + interval '30 minutes'),
  deciso_il timestamptz
);
create index if not exists connettore_richieste_creato_idx on public.connettore_richieste (creato_il desc);
alter table public.connettore_richieste enable row level security;
drop policy if exists proprietario_leggi on public.connettore_richieste;
drop policy if exists proprietario_aggiungi on public.connettore_richieste;
drop policy if exists proprietario_aggiorna on public.connettore_richieste;
create policy proprietario_leggi on public.connettore_richieste for select to authenticated using ((select public.e_proprietario()));
create policy proprietario_aggiungi on public.connettore_richieste for insert to authenticated with check ((select public.e_proprietario()) and stato = 'in_attesa');
create policy proprietario_aggiorna on public.connettore_richieste for update to authenticated using ((select public.e_proprietario())) with check ((select public.e_proprietario()));
revoke all on public.connettore_richieste from anon;
revoke delete on public.connettore_richieste from authenticated;

create or replace function public.connettore_richieste_immutabile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id or new.client_id <> old.client_id or new.tipo <> old.tipo or new.tabella <> old.tabella
     or new.dati <> old.dati or new.riepilogo <> old.riepilogo or new.creato_il <> old.creato_il or new.scade_il <> old.scade_il then
    raise exception 'connettore_richieste: la proposta non si modifica';
  end if;
  -- Una richiesta decisa non torna in attesa.
  if old.stato <> 'in_attesa' and new.stato = 'in_attesa' then
    raise exception 'connettore_richieste: stato non valido';
  end if;
  return new;
end;
$$;
drop trigger if exists connettore_richieste_immutabile on public.connettore_richieste;
create trigger connettore_richieste_immutabile before update on public.connettore_richieste
  for each row execute function public.connettore_richieste_immutabile();
