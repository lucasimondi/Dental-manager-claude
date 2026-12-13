-- LA-MIA-VISTA (PO 2026-12-13: "Isa deve vedere bene agende Amira mie studio, però io voglio invece vedere a
-- mio modo" → mockup «Agenda – La mia vista» → "Anche lei deve avere il beauty tasto" → "Si, costruiscila").
-- Preferenze di visualizzazione dell'agenda, una riga per account: linea sottile sì/no, tasto Beauty,
-- viste rapide, filtri all'apertura. Nessun dato clinico o dello studio: solo come ognuno guarda l'agenda.
-- Tabella nuova e additiva; ogni account legge e scrive solo la propria riga. Nessuna tabella esistente
-- e nessuna policy esistente cambia.
-- Non usa user_metadata: updateUser() emette USER_UPDATED, che nell'app ricarica tutti i dati.
-- ROLLBACK (solo con conferma del PO): drop table if exists public.agenda_viste_utente;
create table if not exists public.agenda_viste_utente (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  vista jsonb not null default '{}'::jsonb check (jsonb_typeof(vista) = 'object' and pg_column_size(vista) < 8192),
  updated_at timestamptz not null default now()
);
comment on table public.agenda_viste_utente is 'LA-MIA-VISTA: preferenze di visualizzazione dell''agenda per account (solo la propria riga).';

alter table public.agenda_viste_utente enable row level security;

drop policy if exists agenda_viste_utente_propria on public.agenda_viste_utente;
create policy agenda_viste_utente_propria on public.agenda_viste_utente
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.agenda_viste_utente from anon;
grant select, insert, update on public.agenda_viste_utente to authenticated;
